import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileText,
  FolderOpen,
  GitMerge,
  HardDrive,
  Layers,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  IcmCheckStatus,
  IcmFormId,
  IcmRole,
  SovereignClientSession,
} from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';

interface IcmWorkspaceHubViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  tenantShareLabel?: string;
  onRefresh: () => Promise<void>;
  onNavigateToExcalibur: () => void;
  onOpenPortfolio: () => void;
  onOpenDrive?: () => void;
}

type IcmTab = 'explorer' | 'sequence' | 'architect' | 'walktest';

const ICM_FORMS: Array<{ id: IcmFormId; label: string; summary: string }> = [
  {
    id: 'pipeline',
    label: 'Pipeline',
    summary: 'Numbered sequence where the same stages run repeatedly and emit a checked deliverable.',
  },
  {
    id: 'record-library',
    label: 'Record Library',
    summary: 'Shelf of same-shaped records (clients, releases, sessions) with one status line each.',
  },
  {
    id: 'knowledge-bundle',
    label: 'Knowledge Bundle',
    summary: 'Linked concept and claim shelves built from research notes with verified sources.',
  },
  {
    id: 'context-map',
    label: 'Context Map',
    summary: 'Organization map connecting teams, processes, and shared data via consumes/produces.',
  },
  {
    id: 'system-map',
    label: 'System Map',
    summary: 'Nouns, verbs, and impact index designed so any agent can edit safely without regressions.',
  },
];

const FOLDER_GROUP_ORDER = [
  { id: 'root', label: 'Root Catalog', match: (p: string) => !p.includes('/') },
  { id: 'shared', label: 'Factory Rules (_shared/)', match: (p: string) => p.startsWith('_shared/') },
  { id: 'stages', label: 'Sequence Stages (stages/)', match: (p: string) => p.startsWith('stages/') },
  { id: 'shelves', label: 'Live Synced Shelves (_shelves/)', match: (p: string) => p.startsWith('_shelves/') },
  {
    id: 'tools',
    label: 'Templates & Tools (_templates/, _tools/)',
    match: (p: string) => p.startsWith('_templates/') || p.startsWith('_tools/'),
  },
  { id: 'archive', label: 'Archive (_archive/)', match: (p: string) => p.startsWith('_archive/') },
];

export function IcmWorkspaceHubView({
  snapshot,
  sovereignSession,
  tenantShareLabel,
  onRefresh,
  onNavigateToExcalibur,
  onOpenPortfolio,
  onOpenDrive,
}: IcmWorkspaceHubViewProps) {
  const icm = snapshot.icmWorkspace;
  const [activeTab, setActiveTab] = useState<IcmTab>('explorer');
  const [selectedPath, setSelectedPath] = useState<string>('AGENTS.md');
  const [fileFilter, setFileFilter] = useState('');
  const [editorContent, setEditorContent] = useState('');
  const [editorDirty, setEditorDirty] = useState(false);

  // New file inline form
  const [showNewFile, setShowNewFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('_shared/new-policy.md');
  const [newFileRole, setNewFileRole] = useState<IcmRole>('factory');

  // Stage check reasons keyed by stage id
  const [checkReasons, setCheckReasons] = useState<Record<string, string>>({});

  // Build Mode Wizard state
  const [architectMode, setArchitectMode] = useState<'build' | 'restructure'>('build');
  const [buildName, setBuildName] = useState(icm.workspaceName);
  const [buildForm, setBuildForm] = useState<IcmFormId>(icm.form);
  const [buildUnit, setBuildUnit] = useState('Client Delivery Run');
  const [buildBrandRule, setBuildBrandRule] = useState('');
  const [buildStages, setBuildStages] = useState<
    Array<{ title: string; oneJob: string; excaliburRequired: boolean }>
  >([
    {
      title: 'Intake Scope',
      oneJob: 'Capture client goal, budget band, and constraints in one brief.',
      excaliburRequired: false,
    },
    {
      title: 'Brand Voice Draft',
      oneJob: 'Draft proposal strictly constrained by _shared/brand-voice.md.',
      excaliburRequired: false,
    },
    {
      title: 'Excalibur Check',
      oneJob: 'Require Excalibur Bio-Auth sign-off before releasing externally.',
      excaliburRequired: true,
    },
    {
      title: 'Ship Release',
      oneJob: 'Publish approved artifact and record cryptographic receipt.',
      excaliburRequired: false,
    },
  ]);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
    needsBioAuth?: boolean;
  } | null>(null);

  const selectedFile = useMemo(
    () => icm.files.find((f) => f.path === selectedPath) ?? icm.files[0] ?? null,
    [icm.files, selectedPath],
  );

  // Sync editor when selecting a different file
  useEffect(() => {
    if (selectedFile) {
      setEditorContent(selectedFile.content);
      setEditorDirty(false);
    }
  }, [selectedFile?.path, selectedFile?.updatedAt]);

  const filteredFiles = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    if (!q) return icm.files;
    return icm.files.filter(
      (f) =>
        f.path.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.role.toLowerCase().includes(q),
    );
  }, [icm.files, fileFilter]);

  const agentsFile = icm.files.find((f) => f.path === 'AGENTS.md');
  const walkTest = icm.latestWalkTest;
  const passedStages = icm.stages.filter((s) => s.checkStatus === 'pass').length;

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  const openFile = (filePath: string) => {
    setSelectedPath(filePath);
    setActiveTab('explorer');
  };

  const handleSaveFile = async () => {
    if (!selectedFile) return;
    setBusy('save-file');
    setNotice(null);
    try {
      const res = await fetch('/api/icm/files', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          path: selectedFile.path,
          content: editorContent,
          role: selectedFile.role,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setEditorDirty(false);
      setNotice({
        tone: 'ok',
        text: `Saved ${selectedFile.path} — Walk Test refreshed (${data.icmWorkspace.latestWalkTest?.passed ?? 0}/${data.icmWorkspace.latestWalkTest?.total ?? 8} passing).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to save file.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFilePath.trim();
    if (!clean) return;
    setBusy('create-file');
    setNotice(null);
    try {
      const starter = `---\nrole: ${newFileRole}\n---\n# ${clean.replace(/^.*\//, '').replace(/\.md$/i, '')}\n\nOne job: Describe the single purpose of this Markdown file.\n`;
      const res = await fetch('/api/icm/files', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ path: clean, content: starter, role: newFileRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSelectedPath(data.file.path);
      setShowNewFile(false);
      setNotice({ tone: 'ok', text: `Created ${data.file.path} inside the ICM workspace.` });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to create file.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleStageCheck = async (stageId: string, status: IcmCheckStatus) => {
    setBusy(`check-${stageId}-${status}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/icm/stages/${encodeURIComponent(stageId)}/check`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          status,
          reason: checkReasons[stageId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          tone: data.requiresBioAuth ? 'warn' : 'err',
          text: data.error || `Stage check blocked (HTTP ${res.status}).`,
          needsBioAuth: Boolean(data.requiresBioAuth),
        });
        return;
      }
      setNotice({
        tone: 'ok',
        text: `Updated ${data.stage.checkPath} -> ${status.toUpperCase()} (receipt logged).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to update stage check.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRunWalkTest = async () => {
    setBusy('walk-test');
    setNotice(null);
    try {
      const res = await fetch('/api/icm/walk-test', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({
        tone: data.walkTest.allPassed ? 'ok' : 'warn',
        text: `Cold-Agent Walk Test ${data.walkTest.runId}: ${data.walkTest.passed}/${data.walkTest.total} invariants passed (peak stage context ${data.walkTest.maxStageTokens} tokens).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Walk Test failed to execute.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleBuildWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('build-workspace');
    setNotice(null);
    try {
      const res = await fetch('/api/icm/build', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          workspaceName: buildName,
          form: buildForm,
          repeatingUnit: buildUnit,
          brandRule: buildBrandRule,
          stages: buildStages,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSelectedPath('AGENTS.md');
      setBuildBrandRule('');
      setNotice({
        tone: 'ok',
        text: `Scaffolded ${buildForm} ICM workspace with ${buildStages.length} numbered stages — Walk Test ${data.walkTest.passed}/${data.walkTest.total} PASS.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Unable to scaffold ICM workspace.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRestructureDecision = async (
    auditId: string,
    status: 'approved' | 'archived' | 'proposed',
  ) => {
    setBusy(`restructure-${auditId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/icm/restructure/${encodeURIComponent(auditId)}`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({
        tone: 'ok',
        text: `Restructure gate updated: "${data.item.legacyArea}" -> ${status.toUpperCase()}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Restructure decision blocked.',
      });
    } finally {
      setBusy(null);
    }
  };

  const liveLineCount = editorContent.split('\n').length;
  const liveTokenEstimate = Math.max(12, Math.ceil(editorContent.length / 4));
  const agentsOverLimit = selectedFile?.path === 'AGENTS.md' && liveLineCount > 60;

  const handleExportShareBundle = () => {
    const payload = {
      schema: 'camelot-icm-share/1',
      workspaceName: icm.workspaceName,
      tailnetShare: tenantShareLabel || 'arch-sovereign.ts.net',
      exportedAt: new Date().toISOString(),
      files: icm.files.map((f) => ({
        path: f.path,
        role: f.role,
        title: f.title,
        content: f.content,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `icm-file-share-${icm.workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeaderBanner
        kicker={
          tenantShareLabel
            ? `Pure File-Sharing ICM Hub · ${tenantShareLabel}`
            : 'Pure File-Sharing ICM Hub · Sovereign Markdown Spine'
        }
        title="ICM File-Sharing Hub"
        description="Dedicated file-sharing ICM backbone for AGENTS.md, shared Markdown folders, stage specs, and context shelves. All empire mesh, knight, watchtower, and compute capabilities run as independent mountable cartridges."
        meta={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-neutral-300 tabular-nums">
            <span className="text-white">{icm.files.length} Shared Files</span>
            <span className="text-neutral-600" aria-hidden="true">·</span>
            <span className={(agentsFile?.lineCount ?? 0) <= 60 ? 'text-emerald-400' : 'text-amber-300'}>
              AGENTS.md {agentsFile?.lineCount ?? 0}/60 lines
            </span>
            <span className="text-neutral-600" aria-hidden="true">·</span>
            <span className="text-cyan-300">
              {passedStages}/{icm.stages.length} Stage Checks Passed
            </span>
            <span className="text-neutral-600" aria-hidden="true">·</span>
            <span className={walkTest?.allPassed ? 'text-emerald-400' : 'text-amber-300'}>
              Walk Test {walkTest ? `${walkTest.passed}/${walkTest.total}` : 'Ready'}
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenDrive && (
              <button
                type="button"
                onClick={onOpenDrive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-cyan-200 bg-[#0d1824] hover:bg-[#132336] border border-cyan-500/35 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5 text-cyan-300" />
                Google Drive Sync
              </button>
            )}
            <button
              type="button"
              onClick={handleExportShareBundle}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-100 bg-[#121924] hover:bg-[#1a2433] border border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#d4af37]" />
              Export Share Bundle
            </button>
            <button
              type="button"
              onClick={() => openFile('_shared/brand-voice.md')}
              className="px-3.5 py-2 text-xs font-medium text-neutral-100 bg-[#121924] hover:bg-[#1a2433] border border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Brand Voice Shelf
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleRunWalkTest()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'walk-test' ? 'animate-spin' : ''}`} />
              Run Walk Test
            </button>
          </div>
        }
      />

      {/* Quiet Single-Elevation KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Active Workspace Form</div>
          <div className="font-display text-lg font-semibold text-white capitalize">
            {icm.form.replace('-', ' ')}
          </div>
          <div className="text-xs font-mono text-neutral-500">Catalog · Sequence · Shelf</div>
        </div>
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Peak Stage Context</div>
          <div className="font-mono text-lg font-semibold text-cyan-300 tabular-nums">
            {(walkTest?.maxStageTokens ?? 0).toLocaleString()} tok
          </div>
          <div className="text-xs font-mono text-neutral-500">Budget ceiling 8,000 tok</div>
        </div>
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Excalibur Authority Gate</div>
          <div className="font-mono text-lg font-semibold text-white">
            {sovereignSession ? 'Lease Active' : 'Sealed (Required)'}
          </div>
          <div className="text-xs font-mono text-[#d4af37]">
            {sovereignSession ? sovereignSession.operator : 'Guards Stage 03 Check'}
          </div>
        </div>
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Sovereign Storage Mode</div>
          <div className="font-mono text-lg font-semibold text-emerald-400">Internal Only</div>
          <div className="text-xs font-mono text-neutral-500">Zero external export</div>
        </div>
      </div>

      {/* Feedback Notice */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 text-xs border flex flex-wrap items-center justify-between gap-3 ${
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
          <div className="flex items-center gap-2">
            {notice.needsBioAuth && (
              <button
                type="button"
                onClick={onNavigateToExcalibur}
                className="px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] whitespace-nowrap cursor-pointer"
              >
                Unlock in Excalibur →
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Clean Segmented Mode Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {(
          [
            { id: 'explorer', label: 'Folder Explorer & AGENTS.md', icon: FolderOpen },
            { id: 'sequence', label: 'Sequence & Excalibur Checks', icon: Layers },
            { id: 'architect', label: 'Build & Restructure Architect', icon: Sparkles },
            { id: 'walktest', label: 'Walk Test & Routing Graph', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-[#8b5cf6]/20 border-[#06b6d4]/60 text-white'
                  : 'bg-[#0d1219] border-white/10 text-neutral-400 hover:text-white hover:border-white/20'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-cyan-300" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Mode Viewport */}
      <div key={activeTab} className="animate-tab-fade-enter">
        {/* MODE 1: LIVE FOLDER EXPLORER & MARKDOWN EDITOR */}
        {activeTab === 'explorer' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Folder Tree */}
            <aside className="xl:col-span-4 bg-[#0d1219] border border-white/10 p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Workspace Folders</h2>
                <button
                  type="button"
                  onClick={() => setShowNewFile((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-cyan-200 border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New File
                </button>
              </div>

              {showNewFile && (
                <form
                  onSubmit={handleCreateFile}
                  className="p-3 bg-[#080b10] border border-white/10 space-y-2.5"
                >
                  <input
                    type="text"
                    value={newFilePath}
                    onChange={(e) => setNewFilePath(e.target.value)}
                    placeholder="_shared/policy.md"
                    className="w-full bg-[#0d1219] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                  <div className="flex items-center gap-2">
                    <select
                      value={newFileRole}
                      onChange={(e) => setNewFileRole(e.target.value as IcmRole)}
                      className="flex-1 bg-[#0d1219] border border-white/15 px-2 py-1.5 text-xs font-mono text-white"
                    >
                      <option value="factory">Factory (_shared/)</option>
                      <option value="contract">Contract (CONTEXT.md)</option>
                      <option value="product">Product (output/ or shelf)</option>
                      <option value="catalog">Catalog</option>
                    </select>
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                    >
                      Create
                    </button>
                  </div>
                </form>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fileFilter}
                  onChange={(e) => setFileFilter(e.target.value)}
                  placeholder="Filter by path, title, or role..."
                  className="w-full bg-[#080b10] border border-white/10 pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-500"
                />
              </div>

              <div className="space-y-4 max-h-[560px] overflow-y-auto pr-1">
                {FOLDER_GROUP_ORDER.map((group) => {
                  const items = filteredFiles.filter((f) => group.match(f.path));
                  if (items.length === 0) return null;
                  return (
                    <div key={group.id} className="space-y-1">
                      <div className="text-[11px] font-mono text-neutral-500 px-2 pb-1 border-b border-white/5">
                        {group.label}
                      </div>
                      {items.map((file) => {
                        const active = selectedFile?.path === file.path;
                        return (
                          <button
                            key={file.path}
                            type="button"
                            onClick={() => setSelectedPath(file.path)}
                            className={`w-full text-left px-2.5 py-2 transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                              active
                                ? 'bg-[#8b5cf6]/20 text-white border border-[#06b6d4]/50'
                                : 'text-neutral-300 hover:bg-white/[0.04] border border-transparent'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-mono text-xs truncate flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                <span className="truncate">{file.path}</span>
                              </div>
                              <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                                {file.role} · {file.lineCount}L · {file.tokenEstimate} tok
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Right Markdown & Contract Editor */}
            <section className="xl:col-span-8 bg-[#0d1219] border border-white/10 p-5 space-y-4">
              {selectedFile ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-white/10">
                    <div className="space-y-1 min-w-0">
                      <div className="font-mono text-xs text-cyan-300 truncate">
                        {selectedFile.path}
                      </div>
                      <h2 className="font-display text-lg font-semibold text-white">
                        {selectedFile.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-400 tabular-nums">
                        <span className="capitalize">Role: {selectedFile.role}</span>
                        <span aria-hidden="true">·</span>
                        <span className={agentsOverLimit ? 'text-rose-400 font-semibold' : ''}>
                          {liveLineCount} lines
                          {selectedFile.path === 'AGENTS.md' ? ' (limit 60)' : ''}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{liveTokenEstimate} tokens</span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedFile.linkedPaths.length} resolved links</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {selectedFile.path === '_shelves/portfolio-projects.md' && (
                        <button
                          type="button"
                          onClick={onOpenPortfolio}
                          className="px-3 py-2 text-xs text-neutral-200 border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] whitespace-nowrap cursor-pointer"
                        >
                          Open Portfolio Pillar →
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy !== null || !editorDirty}
                        onClick={() => void handleSaveFile()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {busy === 'save-file' ? 'Saving...' : 'Save Markdown'}
                      </button>
                    </div>
                  </div>

                  {agentsOverLimit && (
                    <div className="p-3 bg-rose-950/30 border border-rose-500/35 text-xs text-rose-200">
                      Invariant #2 warning: AGENTS.md is {liveLineCount} lines (recommended maximum
                      is 60 lines). Move bulk prose to a shelf under _shared/ and leave a pointer.
                    </div>
                  )}

                  <textarea
                    value={editorContent}
                    onChange={(e) => {
                      setEditorContent(e.target.value);
                      setEditorDirty(true);
                    }}
                    rows={18}
                    spellCheck={false}
                    aria-label={`Markdown editor for ${selectedFile.path}`}
                    className="w-full bg-[#080b10] border border-white/10 p-4 font-mono text-xs text-neutral-100 leading-relaxed focus:outline-none focus:border-[#06b6d4]/60"
                  />

                  {/* Clickable Outbound Links */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-neutral-400">
                      <span className="font-mono text-neutral-500">Resolved links:</span>
                      {selectedFile.linkedPaths.length === 0 ? (
                        <span className="text-neutral-500">None declared in this file</span>
                      ) : (
                        selectedFile.linkedPaths.map((target) => (
                          <button
                            key={target}
                            type="button"
                            onClick={() => setSelectedPath(target)}
                            className="font-mono text-cyan-300 hover:text-white underline underline-offset-2 cursor-pointer"
                          >
                            {target}
                          </button>
                        ))
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                      Updated {new Date(selectedFile.updatedAt).toLocaleTimeString()}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-sm text-neutral-400 py-12 text-center">
                  Select any Markdown file from the folder tree to inspect or edit it.
                </div>
              )}
            </section>
          </div>
        )}

        {/* MODE 2: NUMBERED SEQUENCE & EXCALIBUR-LINKED CHECKS */}
        {activeTab === 'sequence' && (
          <div className="space-y-4">
            <div className="bg-[#0d1219] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Numbered Execution Sequence &amp; Human Checks
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  The one rule: nothing advances until the previous stage&apos;s check.md verdict
                  passes. Failing a stage immediately halts downstream stages.
                </p>
              </div>
              {!sovereignSession && (
                <button
                  type="button"
                  onClick={onNavigateToExcalibur}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] whitespace-nowrap cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Unlock Excalibur Bio-Auth
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {icm.stages.map((stage, idx) => {
                const prevPassed = idx === 0 || icm.stages[idx - 1].checkStatus === 'pass';
                const statusColor =
                  stage.checkStatus === 'pass'
                    ? 'text-emerald-400'
                    : stage.checkStatus === 'fail'
                      ? 'text-rose-400'
                      : 'text-amber-300';

                return (
                  <div
                    key={stage.id}
                    className="bg-[#0d1219] border border-white/10 p-5 space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs text-neutral-400">
                            {stage.folderPath} · {stage.tokenBudgetEstimate.toLocaleString()} tok
                          </div>
                          <h3 className="font-display text-base font-semibold text-white mt-0.5">
                            {stage.title}
                          </h3>
                        </div>
                        <div className={`font-mono text-xs font-semibold uppercase ${statusColor}`}>
                          {stage.checkStatus}
                        </div>
                      </div>

                      <p className="text-xs text-neutral-300 leading-relaxed">{stage.oneJob}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-neutral-400">
                        <button
                          type="button"
                          onClick={() => openFile(stage.contractPath)}
                          className="text-cyan-300 hover:text-white underline underline-offset-2 cursor-pointer"
                        >
                          CONTEXT.md
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => openFile(stage.outputPath)}
                          className="text-cyan-300 hover:text-white underline underline-offset-2 cursor-pointer"
                        >
                          output/
                        </button>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => openFile(stage.checkPath)}
                          className="text-cyan-300 hover:text-white underline underline-offset-2 cursor-pointer"
                        >
                          check.md
                        </button>
                        {stage.excaliburRequired && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#d4af37]">Excalibur Bio-Auth Required</span>
                          </>
                        )}
                      </div>

                      <div className="bg-[#080b10] border border-white/10 p-3 text-xs text-neutral-300 space-y-1">
                        <div className="font-mono text-[11px] text-neutral-500">
                          Current Verdict ({stage.checkedBy || 'Unverified'})
                        </div>
                        <div>{stage.checkReason}</div>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-white/10">
                      <input
                        type="text"
                        value={checkReasons[stage.id] ?? ''}
                        onChange={(e) =>
                          setCheckReasons((prev) => ({ ...prev, [stage.id]: e.target.value }))
                        }
                        placeholder="Optional review note or fail reason for check.md..."
                        className="w-full bg-[#080b10] border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-neutral-500"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy !== null || !prevPassed}
                          onClick={() => void handleStageCheck(stage.id, 'pass')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-35 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve (pass)
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void handleStageCheck(stage.id, 'fail')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-200 border border-rose-500/35 bg-rose-950/25 hover:bg-rose-900/35 disabled:opacity-40 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Flag &amp; Halt (fail)
                        </button>
                        {stage.checkStatus !== 'pending' && (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void handleStageCheck(stage.id, 'pending')}
                            className="px-3 py-1.5 text-xs text-neutral-400 hover:text-white border border-white/10 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MODE 3: BUILD & RESTRUCTURE ARCHITECT */}
        {activeTab === 'architect' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setArchitectMode('build')}
                className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                  architectMode === 'build'
                    ? 'bg-[#d4af37] text-[#080b10] border-[#d4af37] font-semibold'
                    : 'bg-[#0d1219] text-neutral-300 border-white/10 hover:text-white'
                }`}
              >
                Build Mode (Scaffold New ICM Form)
              </button>
              <button
                type="button"
                onClick={() => setArchitectMode('restructure')}
                className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                  architectMode === 'restructure'
                    ? 'bg-[#d4af37] text-[#080b10] border-[#d4af37] font-semibold'
                    : 'bg-[#0d1219] text-neutral-300 border-white/10 hover:text-white'
                }`}
              >
                Restructure Mode (Camelot-OS 5-Pillar Audit)
              </button>
            </div>

            {architectMode === 'build' ? (
              <form
                onSubmit={handleBuildWorkspace}
                className="bg-[#0d1219] border border-white/10 p-5 space-y-5"
              >
                <div className="space-y-1">
                  <h2 className="font-display text-base font-semibold text-white">
                    Scaffold an ICM Workspace from Dialogue
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Pick one of the five official ICM forms, define your repeating unit and numbered
                    stages, and automatically generate a Walk-Test-verified AGENTS.md and stage
                    contracts.
                  </p>
                </div>

                {/* 5 Official ICM Forms */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {ICM_FORMS.map((f) => {
                    const active = buildForm === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setBuildForm(f.id)}
                        className={`p-3 border text-left transition-colors cursor-pointer space-y-1 ${
                          active
                            ? 'bg-[#8b5cf6]/20 border-[#06b6d4] text-white'
                            : 'bg-[#080b10] border-white/10 text-neutral-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold">{f.label}</div>
                        <div className="text-[11px] text-neutral-400 leading-snug">{f.summary}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="space-y-1.5 text-xs">
                    <span className="text-neutral-300 block">Workspace Name</span>
                    <input
                      type="text"
                      value={buildName}
                      onChange={(e) => setBuildName(e.target.value)}
                      required
                      className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-neutral-300 block">Repeating Unit of Work</span>
                    <input
                      type="text"
                      value={buildUnit}
                      onChange={(e) => setBuildUnit(e.target.value)}
                      required
                      placeholder="e.g., Client Proposal, Album Release, Sprint"
                      className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs">
                    <span className="text-neutral-300 block">
                      Optional Brand Opinion Rule (appends to _shared/brand-voice.md)
                    </span>
                    <input
                      type="text"
                      value={buildBrandRule}
                      onChange={(e) => setBuildBrandRule(e.target.value)}
                      placeholder="e.g., Always include measurable ROI in first 3 lines"
                      className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white"
                    />
                  </label>
                </div>

                {/* Editable Stage List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-200">
                      Numbered Stages (2–6 stages)
                    </span>
                    {buildStages.length < 6 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBuildStages((prev) => [
                            ...prev,
                            {
                              title: `Stage ${prev.length + 1}`,
                              oneJob: 'Describe the single transformation this stage owns.',
                              excaliburRequired: false,
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-cyan-300 border border-white/15 hover:bg-white/[0.04] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Stage
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {buildStages.map((st, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-[#080b10] border border-white/10 p-3"
                      >
                        <div className="md:col-span-3 flex items-center gap-2">
                          <span className="font-mono text-xs text-[#d4af37] tabular-nums">
                            {String(idx + 1).padStart(2, '0')}_
                          </span>
                          <input
                            type="text"
                            value={st.title}
                            onChange={(e) =>
                              setBuildStages((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, title: e.target.value } : item,
                                ),
                              )
                            }
                            className="w-full bg-[#0d1219] border border-white/15 px-2.5 py-1.5 text-xs text-white"
                          />
                        </div>
                        <input
                          type="text"
                          value={st.oneJob}
                          onChange={(e) =>
                            setBuildStages((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, oneJob: e.target.value } : item,
                              ),
                            )
                          }
                          className="md:col-span-6 bg-[#0d1219] border border-white/15 px-2.5 py-1.5 text-xs text-white"
                        />
                        <div className="md:col-span-3 flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={st.excaliburRequired}
                              onChange={(e) =>
                                setBuildStages((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, excaliburRequired: e.target.checked }
                                      : item,
                                  ),
                                )
                              }
                              className="accent-[#d4af37]"
                            />
                            <span>Excalibur Gate</span>
                          </label>
                          {buildStages.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBuildStages((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove stage"
                              className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                  }}
                >
                  <Play className="w-3.5 h-3.5" />
                  {busy === 'build-workspace'
                    ? 'Scaffolding Workspace...'
                    : 'Scaffold ICM Folders & Run Walk Test'}
                </button>
              </form>
            ) : (
              <div className="bg-[#0d1219] border border-white/10 p-5 space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display text-base font-semibold text-white">
                    Restructure Mode — 11-Tab to 5-Pillar Migration Audit
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Every legacy subsystem is classified into one of five ICM roles (catalog,
                    contract, factory, product, dead) with live referrers verified before any
                    archive move.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-neutral-400 font-mono">
                        <th className="py-2.5 pr-4 font-normal">Legacy Area</th>
                        <th className="py-2.5 pr-4 font-normal">Target Pillar &amp; Path</th>
                        <th className="py-2.5 pr-4 font-normal">ICM Role</th>
                        <th className="py-2.5 pr-4 font-normal">Live Referrers</th>
                        <th className="py-2.5 pr-4 font-normal">Status</th>
                        <th className="py-2.5 text-right font-normal">Approval Gate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {icm.restructureAudit.map((row) => (
                        <tr key={row.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 pr-4">
                            <div className="font-medium text-white">{row.legacyArea}</div>
                            <div className="text-[11px] text-neutral-400 mt-0.5">{row.note}</div>
                          </td>
                          <td className="py-3 pr-4 font-mono">
                            <div className="text-cyan-300">{row.targetPillar}</div>
                            <div className="text-[11px] text-neutral-500">{row.targetPath}</div>
                          </td>
                          <td className="py-3 pr-4 font-mono capitalize text-neutral-200">
                            {row.role}
                          </td>
                          <td className="py-3 pr-4 font-mono text-neutral-400 tabular-nums">
                            {row.referrers.length === 0
                              ? '0 referrers (safe)'
                              : `${row.referrers.length} (${row.referrers.join(', ')})`}
                          </td>
                          <td className="py-3 pr-4 font-mono uppercase">
                            <span
                              className={
                                row.status === 'approved'
                                  ? 'text-emerald-400'
                                  : row.status === 'archived'
                                    ? 'text-neutral-400'
                                    : 'text-amber-300'
                              }
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-3 text-right whitespace-nowrap space-x-2">
                            {row.status !== 'approved' && row.role !== 'dead' && (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void handleRestructureDecision(row.id, 'approved')}
                                className="px-2.5 py-1 text-xs font-medium text-emerald-200 border border-emerald-500/35 bg-emerald-950/25 hover:bg-emerald-900/35 cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {row.role === 'dead' && row.status !== 'archived' && (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void handleRestructureDecision(row.id, 'archived')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-amber-200 border border-amber-500/35 bg-amber-950/25 hover:bg-amber-900/35 cursor-pointer"
                              >
                                <Archive className="w-3 h-3" />
                                Move to _archive/
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODE 4: COLD-AGENT WALK TEST & INLINE ROUTING GRAPH */}
        {activeTab === 'walktest' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* 8-Invariant Checklist */}
            <div className="xl:col-span-7 bg-[#0d1219] border border-white/10 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Cold-Agent Walk Test (8 Official Invariants)
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Proves any human or AI model with zero prior memory can orient from AGENTS.md,
                    follow every relative path, and inspect status on disk.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleRunWalkTest()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === 'walk-test' ? 'animate-spin' : ''}`} />
                  Re-Run Walk Test
                </button>
              </div>

              {walkTest ? (
                <div className="divide-y divide-white/10 border-t border-white/10">
                  {walkTest.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="py-3 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs font-medium text-white">
                          {chk.status === 'pass' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                          )}
                          <span>
                            Invariant #{chk.invariantNumber} · {chk.name}
                          </span>
                        </div>
                        <div className="text-xs text-neutral-400 pl-6">{chk.detail}</div>
                      </div>
                      {chk.targetPath && (
                        <button
                          type="button"
                          onClick={() => openFile(chk.targetPath!)}
                          className="font-mono text-xs text-cyan-300 hover:text-white underline underline-offset-2 shrink-0 cursor-pointer"
                        >
                          Open File →
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-neutral-400 py-8 text-center">
                  Click Re-Run Walk Test to validate all workspace links and contracts.
                </div>
              )}
            </div>

            {/* Live Routing Graph (Port of _tools/links.py --graph / viz.py) */}
            <div className="xl:col-span-5 bg-[#0d1219] border border-white/10 p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  <GitMerge className="w-4 h-4 text-cyan-300" />
                  Live Workspace Routing Graph
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Click any catalog, stage, or shelf node to inspect it directly in the Editor.
                </p>
              </div>

              {walkTest && (
                <div className="bg-[#080b10] border border-white/10 p-4 space-y-4">
                  {/* Root Catalog Node */}
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => openFile('AGENTS.md')}
                      className="px-4 py-2 border border-[#d4af37]/70 bg-[#d4af37]/15 text-xs font-mono font-semibold text-white hover:bg-[#d4af37]/25 cursor-pointer"
                    >
                      AGENTS.md (Root Catalog · {agentsFile?.lineCount ?? 0} lines)
                    </button>
                  </div>

                  {/* Sequence Row */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono text-neutral-500 text-center">
                      ↓ Numbered Execution Sequence ↓
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {icm.stages.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => openFile(st.contractPath)}
                          className="p-2.5 border border-[#06b6d4]/40 bg-[#8b5cf6]/10 hover:bg-[#8b5cf6]/20 text-left cursor-pointer"
                        >
                          <div className="font-mono text-xs text-white truncate">{st.slug}</div>
                          <div className="font-mono text-[11px] text-neutral-400 mt-0.5">
                            {st.checkStatus} · {st.tokenBudgetEstimate} tok
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Factory & Live Shelves Row */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono text-neutral-500 text-center">
                      ↓ Factory Rules &amp; Live Synced Shelves ↓
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {walkTest.graphNodes
                        .filter((n) => n.id.startsWith('_shared/') || n.id.startsWith('_shelves/'))
                        .map((node) => (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => openFile(node.id)}
                            className="p-2 border border-white/15 bg-[#0d1219] hover:border-white/30 text-left cursor-pointer"
                          >
                            <div className="font-mono text-[11px] text-cyan-200 truncate">
                              {node.id}
                            </div>
                            <div className="font-mono text-[10px] text-neutral-500 capitalize">
                              {node.role} shelf
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-neutral-400 tabular-nums">
                    <span>{walkTest.graphNodes.length} Active Nodes</span>
                    <span>{walkTest.graphEdges.length} Verified Links</span>
                    <span className={walkTest.brokenLinks.length === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {walkTest.brokenLinks.length} Broken
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
