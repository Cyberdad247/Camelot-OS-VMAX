import { clearGoogleDriveAccessToken } from './googleDriveAuth.ts';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const DRIVE_DOC_MIME = 'application/vnd.google-apps.document';
export const DRIVE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
export const DRIVE_SLIDES_MIME = 'application/vnd.google-apps.presentation';

export type DriveFilterMode = 'all' | 'folders' | 'workspace' | 'markdown' | 'shared';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  parents?: string[];
  shared?: boolean;
  starred?: boolean;
  trashed?: boolean;
  owners?: Array<{ displayName?: string; emailAddress?: string }>;
}

export interface DriveAboutInfo {
  user: {
    displayName?: string;
    emailAddress?: string;
    photoLink?: string;
  };
  storageQuota: {
    limit?: string;
    usage?: string;
    usageInDrive?: string;
    usageInDriveTrash?: string;
  };
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearGoogleDriveAccessToken();
    throw new DriveAuthExpiredError();
  }

  if (!response.ok) {
    let detail = `Google Drive API error (HTTP ${response.status})`;
    try {
      const errBody = (await response.json()) as {
        error?: { message?: string };
      };
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // Ignore non-JSON error payloads
    }
    throw new Error(detail);
  }

  return response;
}

export async function getDriveAbout(token: string): Promise<DriveAboutInfo> {
  const params = new URLSearchParams({
    fields: 'user(displayName,emailAddress,photoLink),storageQuota(limit,usage,usageInDrive,usageInDriveTrash)',
  });
  const res = await driveFetch(token, `${DRIVE_API_BASE}/about?${params.toString()}`);
  return (await res.json()) as DriveAboutInfo;
}

export async function listDriveFiles(
  token: string,
  options: {
    folderId?: string | null;
    searchQuery?: string;
    filter?: DriveFilterMode;
    pageSize?: number;
    pageToken?: string;
  } = {},
): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const clauses: string[] = ['trashed = false'];
  const trimmedSearch = options.searchQuery?.trim() ?? '';
  const filter = options.filter ?? 'all';

  if (options.folderId && !trimmedSearch && filter !== 'shared') {
    clauses.push(`'${escapeDriveQueryLiteral(options.folderId)}' in parents`);
  }

  if (trimmedSearch) {
    const escaped = escapeDriveQueryLiteral(trimmedSearch);
    clauses.push(`(name contains '${escaped}' or fullText contains '${escaped}')`);
  }

  if (filter === 'folders') {
    clauses.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
  } else if (filter === 'workspace') {
    clauses.push(
      `(mimeType = '${DRIVE_DOC_MIME}' or mimeType = '${DRIVE_SHEET_MIME}' or mimeType = '${DRIVE_SLIDES_MIME}')`,
    );
  } else if (filter === 'markdown') {
    clauses.push(
      `(name contains '.md' or mimeType = 'text/markdown' or mimeType = 'text/plain' or mimeType = 'application/json')`,
    );
  } else if (filter === 'shared') {
    clauses.push('sharedWithMe = true');
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(options.pageSize ?? 40),
    orderBy: 'folder,modifiedTime desc',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
    fields:
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents,shared,starred,owners(displayName,emailAddress))',
  });

  if (options.pageToken) {
    params.set('pageToken', options.pageToken);
  }

  const res = await driveFetch(token, `${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = (await res.json()) as { files?: DriveFileItem[]; nextPageToken?: string };
  return {
    files: data.files ?? [],
    nextPageToken: data.nextPageToken,
  };
}

export function isPreviewableTextFile(file: DriveFileItem): boolean {
  const mime = file.mimeType.toLowerCase();
  const name = file.name.toLowerCase();
  if (mime === DRIVE_DOC_MIME || mime === DRIVE_SHEET_MIME || mime === DRIVE_SLIDES_MIME) {
    return true;
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/javascript'
  ) {
    return true;
  }
  return /\.(md|markdown|txt|json|yaml|yml|csv|ts|tsx|js|jsx|html|css|toml)$/i.test(name);
}

export async function getDriveFileTextContent(
  token: string,
  file: DriveFileItem,
): Promise<{ text: string; exportedFormat?: string }> {
  if (file.mimeType === DRIVE_DOC_MIME) {
    const res = await driveFetch(
      token,
      `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/markdown')}`,
    ).catch(async () =>
      driveFetch(
        token,
        `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/plain')}`,
      ),
    );
    return { text: await res.text(), exportedFormat: 'Google Doc -> Markdown/Text' };
  }

  if (file.mimeType === DRIVE_SHEET_MIME) {
    const res = await driveFetch(
      token,
      `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/csv')}`,
    );
    return { text: await res.text(), exportedFormat: 'Google Sheet -> CSV' };
  }

  if (file.mimeType === DRIVE_SLIDES_MIME) {
    const res = await driveFetch(
      token,
      `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/plain')}`,
    );
    return { text: await res.text(), exportedFormat: 'Google Slides -> Text' };
  }

  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`,
  );
  return { text: await res.text() };
}

export async function downloadDriveFileToBrowser(
  token: string,
  file: DriveFileItem,
): Promise<void> {
  let url = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  let filename = file.name;

  if (file.mimeType === DRIVE_DOC_MIME) {
    url = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('application/pdf')}`;
    if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf';
  } else if (file.mimeType === DRIVE_SHEET_MIME) {
    url = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('text/csv')}`;
    if (!filename.toLowerCase().endsWith('.csv')) filename += '.csv';
  } else if (file.mimeType === DRIVE_SLIDES_MIME) {
    url = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent('application/pdf')}`;
    if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf';
  }

  const res = await driveFetch(token, url);
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(blobUrl);
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string | null,
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: name.trim(),
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}/files?supportsAllDrives=true&fields=id,name,mimeType,modifiedTime,webViewLink,parents`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metadata),
    },
  );
  return (await res.json()) as DriveFileItem;
}

export async function uploadDriveFile(
  token: string,
  input: {
    name: string;
    content: string | Blob;
    mimeType: string;
    parentId?: string | null;
    existingFileId?: string | null;
  },
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: input.name.trim(),
    mimeType: input.mimeType || 'application/octet-stream',
  };
  if (!input.existingFileId && input.parentId) {
    metadata.parents = [input.parentId];
  }

  const boundary = `camelot_drive_${Date.now().toString(36)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${input.mimeType || 'application/octet-stream'}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([metadataPart, input.content, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const isUpdate = Boolean(input.existingFileId);
  const endpoint = isUpdate
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(input.existingFileId!)}?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`;

  const res = await driveFetch(token, endpoint, {
    method: isUpdate ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: bodyBlob,
  });

  return (await res.json()) as DriveFileItem;
}

export async function renameDriveFile(
  token: string,
  fileId: string,
  newName: string,
): Promise<DriveFileItem> {
  const res = await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim() }),
    },
  );
  return (await res.json()) as DriveFileItem;
}

export async function trashDriveFile(token: string, fileId: string): Promise<void> {
  await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    },
  );
}

export async function deleteDriveFilePermanently(token: string, fileId: string): Promise<void> {
  await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'DELETE',
    },
  );
}

export function formatBytes(raw?: string | number): string {
  const num = typeof raw === 'string' ? Number(raw) : raw;
  if (!num || !Number.isFinite(num) || num <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = num;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}
