import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  LogOut,
  Pencil,
  Presentation,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { EcosystemSnapshot, SovereignClientSession } from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import {
  getGoogleDriveAccessToken,
  googleDriveLogout,
  googleDriveSignIn,
  initGoogleDriveAuth,
  type GoogleDriveUser,
} from '../services/googleDriveAuth.ts';
import {
  createDriveFolder,
  deleteDriveFilePermanently,
  downloadDriveFileToBrowser,
  DRIVE_DOC_MIME,
  DRIVE_FOLDER_MIME,
  DRIVE_SHEET_MIME,
  DRIVE_SLIDES_MIME,
  DriveAuthExpiredError,
  formatBytes,
  getDriveAbout,
  getDriveFileTextContent,
  isPreviewableTextFile,
  listDriveFiles,
  renameDriveFile,
  trashDriveFile,
  uploadDriveFile,
  type DriveAboutInfo,
  type DriveFileItem,
  type DriveFilterMode,
} from '../services/googleDriveApi.ts';

interface GoogleDriveCartridgeViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onOpenIcmHub: () => void;
}

interface FolderBreadcrumb {
  id: string | null;
  name: string;
}

type ConfirmAction =
  | {
      kind: 'create-folder';
      folderName: string;
      parentName: string;
      parentId: string | null;
    }
  | {
      kind: 'upload-file';
      file: File;
      parentName: string;
      parentId: string | null;
      existingFile: DriveFileItem | null;
    }
  | {
      kind: 'push-icm';
      icmPath: string;
      driveFileName: string;
      content: string;
      parentName: string;
      parentId: string | null;
      existingFile: DriveFileItem | null;
    }
  | {
      kind: 'rename';
      file: DriveFileItem;
      newName: string;
    }
  | {
      kind: 'trash';
      file: DriveFileItem;
    }
  | {
      kind: 'delete-permanent';
      file: DriveFileItem;
    };

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeIcmSlug(name: string): string {
  const base = name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return base || 'drive-document';
}

function OfficialGoogleSignInButton({
  busy,
  label = 'Sign in with Google',
  onClick,
}: {
  busy: boolean;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center justify-center gap-3 px-5 py-2.5 bg-white hover:bg-[#f8f9fa] active:bg-[#eef0f2] text-[#1f1f1f] border border-[#747775] font-sans text-sm font-medium tracking-[0.01em] transition-colors cursor-pointer disabled:opacity-60 shadow-sm"
      style={{ borderRadius: '4px' }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 48 48"
        aria-hidden="true"
        className="shrink-0 block"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{busy ? 'Connecting to Google Drive…' : label}</span>
    </button>
  );
}

function DriveFileIcon({ mimeType }: { mimeType: string }) {
  if (mimeType === DRIVE_FOLDER_MIME) {
    return <Folder className="w-4 h-4 text-[#d4af37] shrink-0" />;
  }
  if (mimeType === DRIVE_DOC_MIME) {
    return <FileText className="w-4 h-4 text-sky-400 shrink-0" />;
  }
  if (mimeType === DRIVE_SHEET_MIME) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />;
  }
  if (mimeType === DRIVE_SLIDES_MIME) {
    return <Presentation className="w-4 h-4 text-amber-400 shrink-0" />;
  }
  if (mimeType.startsWith('text/') || mimeType === 'application/json') {
    return <FileCode2 className="w-4 h-4 text-cyan-300 shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-neutral-400 shrink-0" />;
}

export function GoogleDriveCartridgeView({
  snapshot,
  sovereignSession,
  onRefresh,
  onOpenIcmHub,
}: GoogleDriveCartridgeViewProps) {
  const [user, setUser] = useState<GoogleDriveUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getGoogleDriveAccessToken());
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [about, setAbout] = useState<DriveAboutInfo | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [filter, setFilter] = useState<DriveFilterMode>('all');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [breadcrumbs, setBreadcrumbs] = useState<FolderBreadcrumb[]>([
    { id: 'root', name: 'My Drive' },
  ]);

  // Preview / inspector panel
  const [previewFile, setPreviewFile] = useState<DriveFileItem | null>(null);
  const [previewText, setPreviewText] = useState<string>('');
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Inline creation / rename / ICM sync controls
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [selectedIcmPath, setSelectedIcmPath] = useState<string>(
    snapshot.icmWorkspace.files[0]?.path ?? 'AGENTS.md',
  );

  // Mandatory confirmation modal state for all mutating/destructive operations
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const currentFolder = breadcrumbs[breadcrumbs.length - 1] ?? { id: 'root', name: 'My Drive' };

  useEffect(() => {
    const unsub = initGoogleDriveAuth((nextUser, hasToken) => {
      setUser(nextUser);
      setAccessToken(hasToken ? getGoogleDriveAccessToken() : null);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof DriveAuthExpiredError) {
      setAccessToken(null);
      setNotice({ tone: 'warn', text: err.message });
      return;
    }
    setNotice({
      tone: 'err',
      text: err instanceof Error ? err.message : fallback,
    });
  }, []);

  const loadDriveDirectory = useCallback(
    async (
      token: string,
      opts?: {
        folderId?: string | null;
        search?: string;
        filterMode?: DriveFilterMode;
        appendPageToken?: string;
      },
    ) => {
      setLoadingFiles(true);
      try {
        const targetFolderId = opts?.folderId !== undefined ? opts.folderId : currentFolder.id;
        const targetSearch = opts?.search !== undefined ? opts.search : appliedSearch;
        const targetFilter = opts?.filterMode !== undefined ? opts.filterMode : filter;

        const res = await listDriveFiles(token, {
          folderId: targetFolderId,
          searchQuery: targetSearch,
          filter: targetFilter,
          pageToken: opts?.appendPageToken,
        });

        setFiles((prev) => (opts?.appendPageToken ? [...prev, ...res.files] : res.files));
        setNextPageToken(res.nextPageToken);
      } catch (err) {
        handleApiError(err, 'Failed to load files from Google Drive.');
      } finally {
        setLoadingFiles(false);
      }
    },
    [appliedSearch, currentFolder.id, filter, handleApiError],
  );

  useEffect(() => {
    if (!accessToken) {
      setFiles([]);
      setAbout(null);
      setPreviewFile(null);
      return;
    }

    let cancelled = false;
    void getDriveAbout(accessToken)
      .then((info) => {
        if (!cancelled) setAbout(info);
      })
      .catch((err) => {
        if (!cancelled) handleApiError(err, 'Unable to load Drive account quota.');
      });

    void loadDriveDirectory(accessToken);

    return () => {
      cancelled = true;
    };
  }, [accessToken, currentFolder.id, appliedSearch, filter, loadDriveDirectory, handleApiError]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setNotice(null);
    try {
      const { user: signedInUser, accessToken: token } = await googleDriveSignIn();
      setUser(signedInUser);
      setAccessToken(token);
      setNotice({
        tone: 'ok',
        text: `Connected Google Drive for ${signedInUser.email || signedInUser.displayName || 'your account'} (in-memory session token).`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Google Drive sign-in was cancelled or failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setNotice(null);
    try {
      await googleDriveLogout();
      setAccessToken(null);
      setUser(null);
      setFiles([]);
      setAbout(null);
      setPreviewFile(null);
      setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
      setNotice({
        tone: 'ok',
        text: 'Signed out of Google Drive and cleared the in-memory access token.',
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Sign-out failed.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenFolder = (folder: DriveFileItem) => {
    setAppliedSearch('');
    setSearchInput('');
    if (filter === 'shared') {
      setFilter('all');
    }
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleNavigateBreadcrumb = (index: number) => {
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handlePreviewFile = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setPreviewFile(file);
    setPreviewText('');
    setPreviewNote(null);

    if (!isPreviewableTextFile(file)) {
      setPreviewNote(
        'Binary or non-text file. Use Download to save a local copy or open it directly in Google Drive.',
      );
      return;
    }

    setLoadingPreview(true);
    try {
      const result = await getDriveFileTextContent(accessToken, file);
      setPreviewText(result.text.slice(0, 64000));
      setPreviewNote(
        result.exportedFormat
          ? `Live export: ${result.exportedFormat}`
          : `${result.text.length.toLocaleString()} characters loaded`,
      );
    } catch (err) {
      handleApiError(err, `Unable to preview "${file.name}".`);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleDownloadFile = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setBusyAction(`download-${file.id}`);
    setNotice(null);
    try {
      await downloadDriveFileToBrowser(accessToken, file);
      setNotice({ tone: 'ok', text: `Downloaded "${file.name}" from Google Drive.` });
    } catch (err) {
      handleApiError(err, `Failed to download "${file.name}".`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportToIcm = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setBusyAction(`import-${file.id}`);
    setNotice(null);
    try {
      const { text } = await getDriveFileTextContent(accessToken, file);
      const targetPath = `_shared/drive-${sanitizeIcmSlug(file.name)}.md`;
      const header = `---\nrole: factory\nsource: google-drive\ndriveFileId: ${file.id}\ndriveFileName: ${file.name}\n---\n\n`;
      const content = text.startsWith('---') ? text : `${header}# ${file.name}\n\n${text}`;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sovereignSession?.leaseId) {
        headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
        headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
      }

      const res = await fetch('/api/icm/files', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          path: targetPath,
          content,
          role: 'factory',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      await onRefresh();
      setNotice({
        tone: 'ok',
        text: `Imported "${file.name}" into ICM File Hub at ${targetPath}.`,
      });
    } catch (err) {
      handleApiError(err, `Could not import "${file.name}" into ICM File Hub.`);
    } finally {
      setBusyAction(null);
    }
  };

  const requestCreateFolder = () => {
    const cleaned = newFolderName.trim();
    if (!cleaned) return;
    setPendingConfirm({
      kind: 'create-folder',
      folderName: cleaned,
      parentName: currentFolder.name,
      parentId: currentFolder.id,
    });
  };

  const requestUploadLocalFile = (file: File | null) => {
    if (!file) return;
    const existing =
      files.find((f) => f.mimeType !== DRIVE_FOLDER_MIME && f.name.toLowerCase() === file.name.toLowerCase()) ??
      null;
    setPendingConfirm({
      kind: 'upload-file',
      file,
      parentName: currentFolder.name,
      parentId: currentFolder.id,
      existingFile: existing,
    });
  };

  const requestPushIcmFile = () => {
    const icmFile = snapshot.icmWorkspace.files.find((f) => f.path === selectedIcmPath);
    if (!icmFile) return;
    const driveFileName = icmFile.path.replace(/\//g, '__');
    const existing =
      files.find(
        (f) => f.mimeType !== DRIVE_FOLDER_MIME && f.name.toLowerCase() === driveFileName.toLowerCase(),
      ) ?? null;

    setPendingConfirm({
      kind: 'push-icm',
      icmPath: icmFile.path,
      driveFileName,
      content: icmFile.content,
      parentName: currentFolder.name,
      parentId: currentFolder.id,
      existingFile: existing,
    });
  };

  const requestRename = (file: DriveFileItem) => {
    const trimmed = renameDraft.trim();
    if (!trimmed || trimmed === file.name) {
      setRenamingFileId(null);
      return;
    }
    setPendingConfirm({
      kind: 'rename',
      file,
      newName: trimmed,
    });
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm || !accessToken) return;
    setConfirmBusy(true);
    setNotice(null);
    try {
      if (pendingConfirm.kind === 'create-folder') {
        const created = await createDriveFolder(
          accessToken,
          pendingConfirm.folderName,
          pendingConfirm.parentId,
        );
        setNewFolderName('');
        setShowNewFolder(false);
        setNotice({
          tone: 'ok',
          text: `Created folder "${created.name}" inside ${pendingConfirm.parentName}.`,
        });
      } else if (pendingConfirm.kind === 'upload-file') {
        const uploaded = await uploadDriveFile(accessToken, {
          name: pendingConfirm.file.name,
          content: pendingConfirm.file,
          mimeType: pendingConfirm.file.type || 'application/octet-stream',
          parentId: pendingConfirm.parentId,
          existingFileId: pendingConfirm.existingFile?.id ?? null,
        });
        setNotice({
          tone: 'ok',
          text: pendingConfirm.existingFile
            ? `Overwrote "${uploaded.name}" in Google Drive.`
            : `Uploaded "${uploaded.name}" to ${pendingConfirm.parentName}.`,
        });
      } else if (pendingConfirm.kind === 'push-icm') {
        const synced = await uploadDriveFile(accessToken, {
          name: pendingConfirm.driveFileName,
          content: pendingConfirm.content,
          mimeType: 'text/markdown',
          parentId: pendingConfirm.parentId,
          existingFileId: pendingConfirm.existingFile?.id ?? null,
        });
        setNotice({
          tone: 'ok',
          text: pendingConfirm.existingFile
            ? `Updated "${synced.name}" in Google Drive from ICM file ${pendingConfirm.icmPath}.`
            : `Synced ICM file ${pendingConfirm.icmPath} to Google Drive as "${synced.name}".`,
        });
      } else if (pendingConfirm.kind === 'rename') {
        const updated = await renameDriveFile(
          accessToken,
          pendingConfirm.file.id,
          pendingConfirm.newName,
        );
        setRenamingFileId(null);
        if (previewFile?.id === updated.id) {
          setPreviewFile(updated);
        }
        setNotice({
          tone: 'ok',
          text: `Renamed "${pendingConfirm.file.name}" to "${updated.name}".`,
        });
      } else if (pendingConfirm.kind === 'trash') {
        await trashDriveFile(accessToken, pendingConfirm.file.id);
        if (previewFile?.id === pendingConfirm.file.id) {
          setPreviewFile(null);
        }
        setNotice({
          tone: 'ok',
          text: `Moved "${pendingConfirm.file.name}" to Google Drive Trash.`,
        });
      } else if (pendingConfirm.kind === 'delete-permanent') {
        await deleteDriveFilePermanently(accessToken, pendingConfirm.file.id);
        if (previewFile?.id === pendingConfirm.file.id) {
          setPreviewFile(null);
        }
        setNotice({
          tone: 'ok',
          text: `Permanently deleted "${pendingConfirm.file.name}" from Google Drive.`,
        });
      }

      setPendingConfirm(null);
      await loadDriveDirectory(accessToken);
    } catch (err) {
      setPendingConfirm(null);
      handleApiError(err, 'Google Drive operation failed.');
    } finally {
      setConfirmBusy(false);
    }
  };

  const quotaStats = useMemo(() => {
    const usage = Number(about?.storageQuota?.usage ?? 0);
    const limit = Number(about?.storageQuota?.limit ?? 0);
    const pct = limit > 0 ? Math.min(100, Math.round((usage / limit) * 100)) : 0;
    return {
      usageLabel: formatBytes(usage),
      limitLabel: limit > 0 ? formatBytes(limit) : 'Unlimited',
      pct,
    };
  }, [about]);

  const confirmModalCopy = useMemo(() => {
    if (!pendingConfirm) return null;
    switch (pendingConfirm.kind) {
      case 'create-folder':
        return {
          destructive: false,
          badge: 'CREATE FOLDER',
          title: `Create folder "${pendingConfirm.folderName}"?`,
          detail: `This will create a new folder named "${pendingConfirm.folderName}" inside "${pendingConfirm.parentName}" in your Google Drive.`,
          confirmLabel: 'Create Folder',
        };
      case 'upload-file':
        return {
          destructive: Boolean(pendingConfirm.existingFile),
          badge: pendingConfirm.existingFile ? 'OVERWRITE FILE' : 'UPLOAD FILE',
          title: pendingConfirm.existingFile
            ? `Overwrite existing file "${pendingConfirm.file.name}"?`
            : `Upload "${pendingConfirm.file.name}" to Google Drive?`,
          detail: pendingConfirm.existingFile
            ? `A file named "${pendingConfirm.file.name}" already exists in "${pendingConfirm.parentName}". Confirming will replace its contents (${formatBytes(pendingConfirm.file.size)}).`
            : `This will upload "${pendingConfirm.file.name}" (${formatBytes(pendingConfirm.file.size)}) into "${pendingConfirm.parentName}".`,
          confirmLabel: pendingConfirm.existingFile ? 'Confirm Overwrite' : 'Confirm Upload',
        };
      case 'push-icm':
        return {
          destructive: Boolean(pendingConfirm.existingFile),
          badge: pendingConfirm.existingFile ? 'OVERWRITE DRIVE COPY' : 'SYNC ICM TO DRIVE',
          title: pendingConfirm.existingFile
            ? `Overwrite "${pendingConfirm.driveFileName}" in Google Drive?`
            : `Sync "${pendingConfirm.icmPath}" to Google Drive?`,
          detail: pendingConfirm.existingFile
            ? `This will overwrite the existing Google Drive file "${pendingConfirm.driveFileName}" in "${pendingConfirm.parentName}" with the current ICM Hub Markdown content.`
            : `This will create "${pendingConfirm.driveFileName}" inside "${pendingConfirm.parentName}" using the current ICM Hub Markdown content.`,
          confirmLabel: pendingConfirm.existingFile ? 'Overwrite in Drive' : 'Push to Drive',
        };
      case 'rename':
        return {
          destructive: false,
          badge: 'RENAME ITEM',
          title: `Rename "${pendingConfirm.file.name}"?`,
          detail: `Confirm renaming "${pendingConfirm.file.name}" to "${pendingConfirm.newName}" in Google Drive.`,
          confirmLabel: 'Confirm Rename',
        };
      case 'trash':
        return {
          destructive: true,
          badge: 'MOVE TO TRASH',
          title: `Move "${pendingConfirm.file.name}" to Google Drive Trash?`,
          detail: `This item will be moved to your Google Drive Trash. You can restore it from Drive Trash before Google permanently purges it.`,
          confirmLabel: 'Move to Trash',
        };
      case 'delete-permanent':
        return {
          destructive: true,
          badge: 'PERMANENT DELETE',
          title: `Permanently delete "${pendingConfirm.file.name}"?`,
          detail: `This permanently removes "${pendingConfirm.file.name}" from Google Drive and bypasses Trash. This action cannot be undone.`,
          confirmLabel: 'Delete Permanently',
        };
    }
  }, [pendingConfirm]);

  return (
    <div className="space-y-6">
      <WorkspaceHeaderBanner
        kicker="SLOT-11 · Google Drive Cartridge · Client-Side OAuth"
        title="Google Drive & ICM File Bridge"
        description="Browse, search, preview, upload, and organize files directly in your Google Drive, or bridge Markdown files bidirectionally with the Camelot-OS ICM File-Sharing Hub."
        meta={
          accessToken && user ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-neutral-300 tabular-nums">
              <span className="text-emerald-400">Connected: {user.email || user.displayName}</span>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <span>
                Storage {quotaStats.usageLabel} / {quotaStats.limitLabel} ({quotaStats.pct}%)
              </span>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <span className="text-[#d4af37]">{files.length} items loaded</span>
            </div>
          ) : (
            <div className="text-xs font-mono text-neutral-400">
              In-Memory OAuth Token · Explicit Confirmation Gate on All Drive Changes
            </div>
          )
        }
        actions={
          accessToken ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenIcmHub}
                className="px-3.5 py-2 text-xs font-medium text-neutral-100 bg-[#121924] hover:bg-[#1a2433] border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
              >
                Open ICM Hub
              </button>
              <button
                type="button"
                disabled={loadingFiles}
                onClick={() => void loadDriveDirectory(accessToken)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-100 bg-[#121924] hover:bg-[#1a2433] border border-white/15 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#d4af37] ${loadingFiles ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-200 bg-rose-950/30 hover:bg-rose-950/50 border border-rose-500/35 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : undefined
        }
      />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 text-xs border flex items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              : notice.tone === 'warn'
                ? 'bg-amber-950/30 border-amber-500/35 text-amber-200'
                : 'bg-rose-950/30 border-rose-500/35 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.tone === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Unauthenticated / Token Refresh Gate */}
      {!accessToken ? (
        <section className="border border-white/12 bg-[#0c1118] p-8 sm:p-10">
          <div className="max-w-xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center justify-center w-12 h-12 border border-[#d4af37]/40 bg-[#121924]">
              <HardDrive className="w-6 h-6 text-[#d4af37]" />
            </div>
            <div className="space-y-2">
              <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#d4af37]">
                Google Workspace OAuth 2.0 · Client-Side Only
              </div>
              <h2 className="font-display text-2xl font-semibold text-white">
                {user
                  ? 'Reconnect Your Google Drive Session'
                  : 'Connect Google Drive to Camelot-OS'}
              </h2>
              <p className="text-sm text-neutral-400 leading-relaxed">
                {user
                  ? `Signed in as ${user.email || user.displayName}. Because OAuth access tokens stay strictly in memory and are never written to browser storage, click below to re-authorize Drive access for this tab.`
                  : 'Sign in with your Google account to browse folders, preview Docs and Markdown files, upload documents, and sync files with your ICM File-Sharing Hub.'}
              </p>
            </div>

            <div className="pt-2 flex flex-col items-center gap-3">
              <OfficialGoogleSignInButton
                busy={authBusy || !authReady}
                label={user ? 'Sign in with Google to Reconnect' : 'Sign in with Google'}
                onClick={() => void handleSignIn()}
              />
              {user && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="text-xs text-neutral-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Switch Google Account / Sign Out
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/10 text-left">
              <div className="p-3 bg-[#080b10] border border-white/10 space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-400">
                  Memory-Only Token
                </div>
                <p className="text-xs text-neutral-400">
                  Access tokens stay strictly in browser memory and clear automatically on sign-out.
                </p>
              </div>
              <div className="p-3 bg-[#080b10] border border-white/10 space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#d4af37]">
                  Explicit Confirmations
                </div>
                <p className="text-xs text-neutral-400">
                  Every upload, rename, overwrite, or delete prompts a confirmation dialog first.
                </p>
              </div>
              <div className="p-3 bg-[#080b10] border border-white/10 space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                  ICM Markdown Sync
                </div>
                <p className="text-xs text-neutral-400">
                  Import Drive Docs/Markdown into ICM Hub or push ICM files straight into Drive.
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-5">
          {/* Top Action Toolbar: Search + New Folder + Upload + Push ICM */}
          <section className="border border-white/10 bg-[#0d1219] p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Search Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(searchInput.trim());
                }}
                className="flex items-center gap-2 flex-1 max-w-xl"
              >
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search Google Drive by filename or full text…"
                    className="w-full bg-[#080b10] border border-white/15 pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-medium bg-[#141c27] hover:bg-[#1d2837] text-white border border-white/15 whitespace-nowrap cursor-pointer"
                >
                  Search
                </button>
                {appliedSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      setAppliedSearch('');
                    }}
                    className="px-2.5 py-2 text-xs text-neutral-400 hover:text-white border border-white/10 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </form>

              {/* Drive Mutating Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewFolder((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-100 bg-[#121924] hover:bg-[#1a2433] border border-white/15 whitespace-nowrap cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                  New Folder
                </button>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload File
                </button>
                <input
                  ref={uploadInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    e.target.value = '';
                    requestUploadLocalFile(picked);
                  }}
                />
              </div>
            </div>

            {showNewFolder && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={`New folder inside "${currentFolder.name}"…`}
                  className="flex-1 min-w-[220px] bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!newFolderName.trim()}
                  onClick={requestCreateFolder}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c458] text-[#080b10] cursor-pointer disabled:opacity-40"
                >
                  Review &amp; Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewFolder(false);
                    setNewFolderName('');
                  }}
                  className="px-3 py-2 text-xs text-neutral-400 hover:text-white border border-white/10 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Filter Tabs + Push ICM Hub File Bridge */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Files' },
                    { id: 'folders', label: 'Folders' },
                    { id: 'workspace', label: 'Docs / Sheets / Slides' },
                    { id: 'markdown', label: 'Markdown & Text' },
                    { id: 'shared', label: 'Shared With Me' },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#141d2b] border-[#d4af37]/60 text-white'
                          : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* ICM Hub -> Google Drive Sync Control */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                  ICM Sync:
                </span>
                <select
                  value={selectedIcmPath}
                  onChange={(e) => setSelectedIcmPath(e.target.value)}
                  aria-label="Select ICM Markdown file to push to Google Drive"
                  className="bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white max-w-[230px]"
                >
                  {snapshot.icmWorkspace.files.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={requestPushIcmFile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-200 bg-[#0d1824] hover:bg-[#132336] border border-cyan-500/35 whitespace-nowrap cursor-pointer"
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" />
                  Push to Drive
                </button>
              </div>
            </div>
          </section>

          {/* Breadcrumb Trail */}
          <nav
            aria-label="Google Drive Folder Path"
            className="flex flex-wrap items-center gap-1 text-xs font-mono text-neutral-400 px-1"
          >
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={`${crumb.id ?? 'root'}-${idx}`} className="inline-flex items-center gap-1">
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-neutral-600" />}
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => handleNavigateBreadcrumb(idx)}
                    className={
                      isLast
                        ? 'text-[#d4af37] font-semibold'
                        : 'text-neutral-300 hover:text-white underline underline-offset-2 cursor-pointer'
                    }
                  >
                    {crumb.name}
                  </button>
                </span>
              );
            })}
            {appliedSearch && (
              <span className="ml-2 text-cyan-300">· Searching &ldquo;{appliedSearch}&rdquo;</span>
            )}
          </nav>

          {/* Main 2-Column Workspace: Drive File Table + Inspector / Preview Drawer */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* File List */}
            <section
              className={`${
                previewFile ? 'xl:col-span-7' : 'xl:col-span-12'
              } border border-white/10 bg-[#0d1219] overflow-hidden`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-[#080b10] font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                      <th className="py-2.5 px-4">Name</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell">Modified</th>
                      <th className="py-2.5 px-3 hidden md:table-cell text-right">Size</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-xs">
                    {loadingFiles && files.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-neutral-400 font-mono">
                          Loading Google Drive files…
                        </td>
                      </tr>
                    ) : files.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-12 text-center text-neutral-400">
                          No files matched this folder or filter. Upload a file, create a folder, or clear your search.
                        </td>
                      </tr>
                    ) : (
                      files.map((file) => {
                        const isFolder = file.mimeType === DRIVE_FOLDER_MIME;
                        const isRenaming = renamingFileId === file.id;
                        const canPreview = !isFolder && isPreviewableTextFile(file);
                        const isSelected = previewFile?.id === file.id;

                        return (
                          <tr
                            key={file.id}
                            className={`transition-colors ${
                              isSelected ? 'bg-[#141d2b]' : 'hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-3 px-4 min-w-[200px]">
                              {isRenaming ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={renameDraft}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') requestRename(file);
                                      if (e.key === 'Escape') setRenamingFileId(null);
                                    }}
                                    autoFocus
                                    className="flex-1 bg-[#080b10] border border-[#d4af37] px-2 py-1 text-xs text-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => requestRename(file)}
                                    className="px-2 py-1 text-[11px] font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setRenamingFileId(null)}
                                    className="px-2 py-1 text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isFolder ? handleOpenFolder(file) : void handlePreviewFile(file)
                                  }
                                  className="flex items-center gap-2.5 text-left w-full group cursor-pointer"
                                >
                                  <DriveFileIcon mimeType={file.mimeType} />
                                  <span className="text-neutral-100 group-hover:text-[#d4af37] font-medium truncate max-w-[320px]">
                                    {file.name}
                                  </span>
                                </button>
                              )}
                            </td>

                            <td className="py-3 px-3 hidden sm:table-cell font-mono text-[11px] text-neutral-400 tabular-nums whitespace-nowrap">
                              {file.modifiedTime
                                ? new Date(file.modifiedTime).toLocaleDateString()
                                : '—'}
                            </td>

                            <td className="py-3 px-3 hidden md:table-cell font-mono text-[11px] text-neutral-400 tabular-nums text-right whitespace-nowrap">
                              {isFolder ? 'Folder' : formatBytes(file.size)}
                            </td>

                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                {!isFolder && (
                                  <button
                                    type="button"
                                    title="Inspect & Preview"
                                    onClick={() => void handlePreviewFile(file)}
                                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canPreview && (
                                  <button
                                    type="button"
                                    title="Import into ICM File Hub"
                                    disabled={busyAction === `import-${file.id}`}
                                    onClick={() => void handleImportToIcm(file)}
                                    className="p-1.5 text-cyan-300 hover:text-white hover:bg-cyan-500/20 cursor-pointer disabled:opacity-40"
                                  >
                                    <ArrowDownToLine className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {!isFolder && (
                                  <button
                                    type="button"
                                    title="Download file"
                                    disabled={busyAction === `download-${file.id}`}
                                    onClick={() => void handleDownloadFile(file)}
                                    className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-40"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Rename"
                                  onClick={() => {
                                    setRenamingFileId(file.id);
                                    setRenameDraft(file.name);
                                  }}
                                  className="p-1.5 text-neutral-400 hover:text-[#d4af37] hover:bg-white/10 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Move to Trash"
                                  onClick={() => setPendingConfirm({ kind: 'trash', file })}
                                  className="p-1.5 text-neutral-400 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {nextPageToken && (
                <div className="p-3 border-t border-white/10 bg-[#080b10] text-center">
                  <button
                    type="button"
                    disabled={loadingFiles}
                    onClick={() =>
                      void loadDriveDirectory(accessToken, { appendPageToken: nextPageToken })
                    }
                    className="px-4 py-1.5 text-xs font-medium text-neutral-200 bg-[#141c27] hover:bg-[#1c2736] border border-white/15 cursor-pointer disabled:opacity-50"
                  >
                    {loadingFiles ? 'Loading…' : 'Load More Files'}
                  </button>
                </div>
              )}
            </section>

            {/* Right File Preview & Metadata Inspector */}
            {previewFile && (
              <aside className="xl:col-span-5 border border-white/10 bg-[#0d1219] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <DriveFileIcon mimeType={previewFile.mimeType} />
                      <h3 className="font-display text-base font-semibold text-white truncate">
                        {previewFile.name}
                      </h3>
                    </div>
                    <div className="font-mono text-[11px] text-neutral-400 truncate">
                      {previewFile.mimeType}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close file inspector"
                    onClick={() => setPreviewFile(null)}
                    className="p-1 text-neutral-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums bg-[#080b10] border border-white/10 p-3">
                  <div>
                    <div className="text-[10px] text-neutral-500 uppercase">Size</div>
                    <div className="text-neutral-200 mt-0.5">{formatBytes(previewFile.size)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-neutral-500 uppercase">Modified</div>
                    <div className="text-neutral-200 mt-0.5">
                      {previewFile.modifiedTime
                        ? new Date(previewFile.modifiedTime).toLocaleString()
                        : '—'}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-[10px] text-neutral-500 uppercase">Owner</div>
                    <div className="text-neutral-200 mt-0.5 truncate">
                      {previewFile.owners?.[0]?.emailAddress ||
                        previewFile.owners?.[0]?.displayName ||
                        user?.email ||
                        'My Drive'}
                    </div>
                  </div>
                </div>

                {/* Action Row */}
                <div className="flex flex-wrap items-center gap-2">
                  {isPreviewableTextFile(previewFile) && (
                    <button
                      type="button"
                      disabled={busyAction === `import-${previewFile.id}`}
                      onClick={() => void handleImportToIcm(previewFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c458] text-[#080b10] cursor-pointer disabled:opacity-50"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      Import to ICM Hub
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyAction === `download-${previewFile.id}`}
                    onClick={() => void handleDownloadFile(previewFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                    Download
                  </button>
                  {isSafeHttpsUrl(previewFile.webViewLink) && (
                    <a
                      href={previewFile.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#141c27] hover:bg-[#1e2a3a] text-cyan-200 border border-white/15"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Drive
                    </a>
                  )}
                </div>

                {/* Text / Markdown Preview Body */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                    <span>Content Preview</span>
                    {previewNote && <span className="text-cyan-300">{previewNote}</span>}
                  </div>
                  <div className="bg-[#080b10] border border-white/10 p-3.5 max-h-[340px] overflow-y-auto font-mono text-xs text-neutral-200 whitespace-pre-wrap break-words leading-relaxed">
                    {loadingPreview
                      ? 'Fetching file contents from Google Drive…'
                      : previewText || previewNote || 'No text preview available.'}
                  </div>
                </div>

                {/* Destructive Actions Section */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingConfirm({ kind: 'trash', file: previewFile })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-amber-200 bg-amber-950/25 hover:bg-amber-950/45 border border-amber-500/35 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Move to Trash
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingConfirm({ kind: 'delete-permanent', file: previewFile })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-rose-200 bg-rose-950/25 hover:bg-rose-950/45 border border-rose-500/35 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Delete Permanently
                  </button>
                </div>
              </aside>
            )}
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Modal for ALL Mutating / Destructive Drive Actions */}
      {pendingConfirm && confirmModalCopy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={confirmModalCopy.title}
        >
          <div className="w-full max-w-md border border-white/15 bg-[#0a0f17] text-white shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 bg-[#080b10] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 ${
                    confirmModalCopy.destructive ? 'text-rose-400' : 'text-[#d4af37]'
                  }`}
                />
                <span
                  className={`font-mono text-[10px] uppercase tracking-[0.2em] ${
                    confirmModalCopy.destructive ? 'text-rose-300' : 'text-[#d4af37]'
                  }`}
                >
                  Google Drive Confirmation · {confirmModalCopy.badge}
                </span>
              </div>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                aria-label="Cancel Google Drive action"
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-white">
                {confirmModalCopy.title}
              </h3>
              <p className="text-xs text-neutral-300 leading-relaxed">
                {confirmModalCopy.detail}
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-white/10 bg-[#080b10] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 text-xs text-neutral-300 border border-white/15 hover:text-white cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void executeConfirmedAction()}
                className={`px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  confirmModalCopy.destructive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-[#d4af37] hover:bg-[#e5c458] text-[#080b10]'
                }`}
              >
                {confirmBusy ? 'Applying to Drive…' : confirmModalCopy.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
