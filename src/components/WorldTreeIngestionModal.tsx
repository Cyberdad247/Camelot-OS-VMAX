import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import type { WorldTreeLevelNode, WorldTreeRepoFile } from '../shared/types.ts';

export type IngestionTab = 'text' | 'url' | 'document';

interface WorldTreeIngestionModalProps {
  open: boolean;
  initialTab?: IngestionTab;
  tenantId: string;
  nodeId: string;
  levels: WorldTreeLevelNode[];
  defaultRepoId: string;
  airGapped: boolean;
  onClose: () => void;
  onSuccess: (payload: unknown, createdFile?: WorldTreeRepoFile, targetRepoId?: string) => void;
}

interface ValidationResult {
  valid: boolean;
  message: string;
  warning?: string;
}

const ALLOWED_EXT = ['.md', '.markdown', '.txt', '.json', '.yaml', '.yml', '.csv', '.pdf'];
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_PDF_BYTES = 7 * 1024 * 1024;

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]'
  ) {
    return true;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function slugifyTitle(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'untitled-note'
  );
}

export function WorldTreeIngestionModal({
  open,
  initialTab = 'text',
  tenantId,
  nodeId,
  levels,
  defaultRepoId,
  airGapped,
  onClose,
  onSuccess,
}: WorldTreeIngestionModalProps) {
  const [tab, setTab] = useState<IngestionTab>(initialTab);
  const [targetRepoId, setTargetRepoId] = useState<string>(defaultRepoId);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Text / Markdown fields
  const [textTitle, setTextTitle] = useState('');
  const [textKind, setTextKind] = useState<'notebook' | 'markdown' | 'source'>('notebook');
  const [textBody, setTextBody] = useState('');
  const [textTouched, setTextTouched] = useState(false);

  // URL fields
  const [urlValue, setUrlValue] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [urlTouched, setUrlTouched] = useState(false);

  // Document fields
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docPreview, setDocPreview] = useState<string>('');
  const [dragActive, setDragActive] = useState(false);

  const allRepos = useMemo(
    () =>
      levels.flatMap((lvl) =>
        lvl.repositories.map((repo) => ({
          ...repo,
          levelId: lvl.levelId,
          levelName: lvl.name,
          lockState: lvl.lockState,
        })),
      ),
    [levels],
  );

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setServerError(null);
      setTextTouched(false);
      setUrlTouched(false);
      if (defaultRepoId) setTargetRepoId(defaultRepoId);
      else if (allRepos[0]?.id) setTargetRepoId(allRepos[0].id);
    }
  }, [open, initialTab, defaultRepoId, allRepos.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  const activeRepoId = targetRepoId || allRepos[0]?.id || '';
  const activeRepo = useMemo(
    () => allRepos.find((r) => r.id === activeRepoId) ?? null,
    [allRepos, activeRepoId],
  );

  // Live validation: Text & Markdown
  const textValidation = useMemo<ValidationResult>(() => {
    const trimmedTitle = textTitle.trim();
    const trimmedBody = textBody.trim();
    if (!activeRepoId) {
      return { valid: false, message: 'Select a destination shelf before adding a note.' };
    }
    if (trimmedTitle.length < 2) {
      return { valid: false, message: 'Title must be at least 2 characters.' };
    }
    if (trimmedTitle.length > 120) {
      return { valid: false, message: 'Title cannot exceed 120 characters.' };
    }
    if (trimmedBody.length < 4) {
      return { valid: false, message: 'Markdown content must be at least 4 characters.' };
    }
    if (trimmedBody.length > 32000) {
      return { valid: false, message: 'Note body exceeds the 32,000-character limit.' };
    }
    const duplicate = activeRepo?.files.some(
      (f) => f.title.toLowerCase() === trimmedTitle.toLowerCase(),
    );
    return {
      valid: true,
      message: `Ready to commit as sources/${slugifyTitle(trimmedTitle)}.md`,
      warning: duplicate
        ? 'A note with this title already exists in this shelf (a separate version will be created).'
        : undefined,
    };
  }, [activeRepoId, activeRepo, textTitle, textBody]);

  // Live validation: Public URL
  const urlValidation = useMemo<ValidationResult>(() => {
    if (airGapped) {
      return {
        valid: false,
        message: 'Air-Gapped Local Mode is active. Outbound URL ingestion is blocked.',
      };
    }
    if (!activeRepoId) {
      return { valid: false, message: 'Select a destination shelf.' };
    }
    const raw = urlValue.trim();
    if (!raw) {
      return { valid: false, message: 'Enter a public http:// or https:// URL.' };
    }
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return { valid: false, message: 'Malformed URL. Include https:// or http://.' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, message: 'Only http:// and https:// protocols are supported.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      if (isPrivateOrLocalHost(parsed.hostname)) {
        return { valid: false, message: 'Localhost and private network URLs are blocked.' };
      }
      return { valid: false, message: 'Enter a valid public domain name (e.g. example.com).' };
    }
    if (isPrivateOrLocalHost(parsed.hostname)) {
      return { valid: false, message: 'Private or loopback IP addresses are blocked.' };
    }
    if (urlTitle.trim().length === 1) {
      return { valid: false, message: 'Custom title must be at least 2 characters if provided.' };
    }
    return {
      valid: true,
      message: `Valid public target: ${parsed.hostname}`,
    };
  }, [airGapped, activeRepoId, urlValue, urlTitle]);

  // Live validation: Document Upload
  const documentValidation = useMemo<ValidationResult>(() => {
    if (!activeRepoId) {
      return { valid: false, message: 'Select a destination shelf.' };
    }
    if (!selectedFile) {
      return {
        valid: false,
        message: 'Drop or select a .md, .txt, .json, .yaml, .csv, or .pdf file.',
      };
    }
    const lowerName = selectedFile.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EXT.some((ext) => lowerName.endsWith(ext));
    const isPdf = selectedFile.type === 'application/pdf' || lowerName.endsWith('.pdf');
    if (!hasAllowedExt && !selectedFile.type.startsWith('text/')) {
      return {
        valid: false,
        message: `Unsupported format "${selectedFile.name}". Allowed: .md, .txt, .json, .yaml, .csv, .pdf.`,
      };
    }
    if (selectedFile.size === 0) {
      return { valid: false, message: 'Selected file is empty (0 bytes).' };
    }
    if (isPdf && selectedFile.size > MAX_PDF_BYTES) {
      return { valid: false, message: 'PDF exceeds 7 MB upload ceiling.' };
    }
    if (!isPdf && selectedFile.size > MAX_TEXT_BYTES) {
      return { valid: false, message: 'Text file exceeds 2 MB upload ceiling.' };
    }
    if (isPdf && airGapped) {
      return {
        valid: false,
        message: 'PDF extraction requires cloud Gemini processing and is blocked in Air-Gapped mode.',
      };
    }
    if (docTitle.trim().length > 0 && docTitle.trim().length < 2) {
      return { valid: false, message: 'Source title must be at least 2 characters.' };
    }
    return {
      valid: true,
      message: isPdf
        ? `Ready for Gemini PDF extraction (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
        : `Ready for local text ingestion (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`,
    };
  }, [activeRepoId, selectedFile, docTitle, airGapped]);

  const wordCount = useMemo(() => {
    const trimmed = textBody.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [textBody]);

  if (!open) return null;

  const inspectPickedFile = async (file: File | null) => {
    setSelectedFile(file);
    setDocPreview('');
    setServerError(null);
    if (!file) return;

    if (!docTitle.trim()) {
      setDocTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
    }

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      setDocPreview('PDF binary detected — structured text & headings will be extracted via Gemini 4.');
    } else if (file.size <= MAX_TEXT_BYTES) {
      try {
        const txt = await file.text();
        setDocPreview(txt.slice(0, 260).trim() || '(Empty text payload)');
      } catch {
        setDocPreview('');
      }
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    void inspectPickedFile(file);
  };

  const handleDropFile = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    if (file) void inspectPickedFile(file);
  };

  const handleSubmitText = async (e: FormEvent) => {
    e.preventDefault();
    setTextTouched(true);
    if (!textValidation.valid) return;
    setBusy(true);
    setServerError(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(tenantId)}/repos/${encodeURIComponent(activeRepoId)}/sources`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: textTitle.trim(),
            kind: textKind,
            content: textBody.trim(),
            nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Could not save source note.');
        return;
      }
      setTextTitle('');
      setTextBody('');
      onSuccess(data, data.file, activeRepoId);
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Network error adding source.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitUrl = async (e: FormEvent) => {
    e.preventDefault();
    setUrlTouched(true);
    if (!urlValidation.valid) return;
    setBusy(true);
    setServerError(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(tenantId)}/repos/${encodeURIComponent(activeRepoId)}/ingest-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: urlValue.trim(),
            title: urlTitle.trim() || undefined,
            nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'URL ingestion failed.');
        return;
      }
      setUrlValue('');
      setUrlTitle('');
      onSuccess(data, data.file, activeRepoId);
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Network error fetching URL.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!documentValidation.valid || !selectedFile) return;
    setBusy(true);
    setServerError(null);
    try {
      const isPdf =
        selectedFile.type === 'application/pdf' ||
        selectedFile.name.toLowerCase().endsWith('.pdf');

      const bodyPayload: Record<string, string> = {
        fileName: selectedFile.name,
        mimeType: selectedFile.type || (isPdf ? 'application/pdf' : 'text/plain'),
        title: docTitle.trim() || selectedFile.name,
        nodeId,
      };

      if (isPdf) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read PDF file.'));
          reader.readAsDataURL(selectedFile);
        });
        bodyPayload.base64Data = dataUrl;
      } else {
        bodyPayload.textContent = await selectedFile.text();
      }

      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(tenantId)}/repos/${encodeURIComponent(activeRepoId)}/ingest-document`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || 'Document ingestion failed.');
        return;
      }
      setSelectedFile(null);
      setDocTitle('');
      setDocPreview('');
      onSuccess(data, data.file, activeRepoId);
      onClose();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Document processing failed.');
    } finally {
      setBusy(false);
    }
  };

  const activeValidation =
    tab === 'text' ? textValidation : tab === 'url' ? urlValidation : documentValidation;
  const showInlineInvalid =
    (tab === 'text' && (textTouched || textTitle.length > 0 || textBody.length > 0)) ||
    (tab === 'url' && (urlTouched || urlValue.length > 0)) ||
    (tab === 'document' && selectedFile !== null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingest-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-[#0d1219] border border-white/15 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-[#0a0e15] flex items-center justify-between gap-4">
          <div>
            <h2 id="ingest-modal-title" className="font-display text-base font-semibold text-white">
              Add Source to Open Notebook
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Commit a Markdown note, capture a web URL, or upload a document with live validation.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close ingestion modal"
            className="p-1.5 text-neutral-400 hover:text-white cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Target Repository Selector */}
        <div className="px-5 py-3 border-b border-white/10 bg-[#080b10] flex flex-wrap items-center justify-between gap-3">
          <label className="flex-1 min-w-[220px] flex items-center gap-2.5 text-xs">
            <span className="text-neutral-400 whitespace-nowrap shrink-0">Destination Shelf</span>
            <select
              value={activeRepoId}
              onChange={(e) => setTargetRepoId(e.target.value)}
              className="flex-1 min-w-0 bg-[#0d1219] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
            >
              {allRepos.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.levelId} · {repo.name} ({repo.files.length})
                </option>
              ))}
            </select>
          </label>
          {activeRepo && activeRepo.lockState !== 'OPEN' && (
            <span className="text-[11px] font-mono text-amber-300 whitespace-nowrap">
              {activeRepo.lockState.replace(/_/g, ' ')}
            </span>
          )}
        </div>

        {/* Mode Tabs */}
        <div
          className="px-5 pt-3 border-b border-white/10 flex items-center gap-1 bg-[#0a0e15]"
          role="tablist"
          aria-label="Source ingestion methods"
        >
          {(
            [
              { id: 'text', label: 'Text & Markdown', icon: FileText },
              { id: 'url', label: 'Import URL', icon: Globe },
              { id: 'document', label: 'Upload Document', icon: Upload },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id);
                  setServerError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#d4af37] text-[#e5c158] bg-[#0d1219]'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {serverError && (
            <div className="px-3.5 py-2.5 border border-rose-500/40 bg-rose-950/25 text-xs text-rose-200 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {tab === 'text' && (
            <form onSubmit={handleSubmitText} className="space-y-3.5" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-300">Note Title</span>
                    <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                      {textTitle.trim().length}/120
                    </span>
                  </div>
                  <input
                    type="text"
                    value={textTitle}
                    onChange={(e) => {
                      setTextTitle(e.target.value);
                      setTextTouched(true);
                    }}
                    placeholder="e.g. Q4 Research Architecture Notes"
                    className={`w-full bg-[#080b10] border px-3 py-2 text-xs text-white focus:outline-none ${
                      textTouched && textTitle.trim().length < 2
                        ? 'border-amber-500/60 focus:border-amber-400'
                        : 'border-white/15 focus:border-[#d4af37]'
                    }`}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-neutral-300">Entry Kind</span>
                  <select
                    value={textKind}
                    onChange={(e) =>
                      setTextKind(e.target.value as 'notebook' | 'markdown' | 'source')
                    }
                    className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="notebook">Notebook Entry</option>
                    <option value="markdown">Markdown Note</option>
                    <option value="source">Reference Source</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-300">Markdown Content</span>
                  <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                    {wordCount} words · {textBody.length}/32,000 chars
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={textBody}
                  onChange={(e) => {
                    setTextBody(e.target.value);
                    setTextTouched(true);
                  }}
                  placeholder="# Heading&#10;&#10;Paste research excerpts, system notes, or structured prose..."
                  className={`w-full bg-[#080b10] border px-3 py-2.5 text-xs font-mono text-neutral-100 leading-relaxed focus:outline-none ${
                    textTouched && textBody.trim().length < 4
                      ? 'border-amber-500/60 focus:border-amber-400'
                      : 'border-white/15 focus:border-[#d4af37]'
                  }`}
                />
              </label>

              {/* Live Validation Bar */}
              <div
                aria-live="polite"
                className={`px-3 py-2 border text-xs flex items-start gap-2 ${
                  activeValidation.valid
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                    : showInlineInvalid
                      ? 'border-amber-500/35 bg-amber-950/20 text-amber-200'
                      : 'border-white/10 bg-[#080b10] text-neutral-400'
                }`}
              >
                {activeValidation.valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 min-w-0">
                  <div className="font-mono text-[11px] break-all">{activeValidation.message}</div>
                  {activeValidation.warning && (
                    <div className="text-[11px] text-amber-300">{activeValidation.warning}</div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/15 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !textValidation.valid}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Add Note to Library
                </button>
              </div>
            </form>
          )}

          {tab === 'url' && (
            <form onSubmit={handleSubmitUrl} className="space-y-3.5" noValidate>
              {airGapped && (
                <div className="px-3.5 py-2.5 border border-amber-500/40 bg-amber-950/25 text-xs text-amber-200">
                  Air-Gapped Local Mode is active. Outbound web URL fetching is disabled to preserve zero egress.
                </div>
              )}
              <label className="block space-y-1 text-xs">
                <span className="text-neutral-300">Public Webpage or Documentation URL</span>
                <input
                  type="url"
                  disabled={airGapped}
                  value={urlValue}
                  onChange={(e) => {
                    setUrlValue(e.target.value);
                    setUrlTouched(true);
                  }}
                  placeholder="https://example.com/architecture-guide"
                  className={`w-full bg-[#080b10] border px-3 py-2 text-xs font-mono text-white focus:outline-none disabled:opacity-50 ${
                    urlTouched && !urlValidation.valid
                      ? 'border-amber-500/60 focus:border-amber-400'
                      : 'border-white/15 focus:border-[#d4af37]'
                  }`}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span className="text-neutral-300">Custom Title (Optional)</span>
                <input
                  type="text"
                  disabled={airGapped}
                  value={urlTitle}
                  onChange={(e) => setUrlTitle(e.target.value)}
                  placeholder="Auto-detected from page title if blank"
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37] disabled:opacity-50"
                />
              </label>

              {/* Live URL Validation Bar */}
              <div
                aria-live="polite"
                className={`px-3 py-2 border text-xs flex items-start gap-2 ${
                  urlValidation.valid
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                    : showInlineInvalid
                      ? 'border-amber-500/35 bg-amber-950/20 text-amber-200'
                      : 'border-white/10 bg-[#080b10] text-neutral-400'
                }`}
              >
                {urlValidation.valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                )}
                <span className="font-mono text-[11px]">{urlValidation.message}</span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/15 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !urlValidation.valid}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Fetch &amp; Extract URL
                </button>
              </div>
            </form>
          )}

          {tab === 'document' && (
            <form onSubmit={handleSubmitDocument} className="space-y-3.5" noValidate>
              <label className="block space-y-1 text-xs">
                <span className="text-neutral-300">Source Title</span>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Derived from file name"
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </label>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDropFile}
                className={`block border border-dashed p-6 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[#d4af37] bg-[#d4af37]/10'
                    : 'border-white/25 hover:border-[#d4af37]/60 bg-[#080b10]'
                }`}
              >
                <Upload className="w-6 h-6 text-[#d4af37] mx-auto mb-2" />
                <div className="text-xs font-medium text-white">
                  {selectedFile
                    ? selectedFile.name
                    : 'Drag and drop or click to select .md, .txt, .json, .csv, or .pdf'}
                </div>
                <div className="text-[11px] text-neutral-500 mt-1 tabular-nums">
                  {selectedFile
                    ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB · ${selectedFile.type || 'document'}`
                    : 'Plain text ingests locally (up to 2 MB) · PDF uses Gemini extraction (up to 7 MB)'}
                </div>
                <input
                  type="file"
                  accept=".md,.markdown,.txt,.json,.yaml,.yml,.csv,.pdf,text/plain,text/markdown,application/json,application/pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              {docPreview && (
                <div className="p-3 border border-white/10 bg-[#080b10] space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                    <span>Content Preview</span>
                    <button
                      type="button"
                      onClick={() => void inspectPickedFile(null)}
                      className="text-neutral-400 hover:text-white cursor-pointer"
                    >
                      Clear File
                    </button>
                  </div>
                  <div className="text-xs font-mono text-neutral-300 line-clamp-3 whitespace-pre-wrap">
                    {docPreview}
                  </div>
                </div>
              )}

              {/* Live Document Validation Bar */}
              <div
                aria-live="polite"
                className={`px-3 py-2 border text-xs flex items-start gap-2 ${
                  documentValidation.valid
                    ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
                    : showInlineInvalid
                      ? 'border-amber-500/35 bg-amber-950/20 text-amber-200'
                      : 'border-white/10 bg-[#080b10] text-neutral-400'
                }`}
              >
                {documentValidation.valid ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                )}
                <span className="font-mono text-[11px]">{documentValidation.message}</span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/15 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !documentValidation.valid}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Ingest Document
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
