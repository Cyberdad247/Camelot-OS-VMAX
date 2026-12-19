import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCode2,
  FilePlus2,
  FileText,
  Globe,
  HardDrive,
  Layers,
  Loader2,
  Lock,
  Plus,
  Save,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  SovereignClientSession,
  WorkspaceSectionId,
  WorldTreeCloudBrainPayload,
  WorldTreeLevelId,
  WorldTreeRepoFile,
  WorldTreeRepository,
} from '../shared/types.ts';
import { WorldTreeMarkdownView, type CitedSourceRef } from './WorldTreeMarkdownView.tsx';
import { WorldTreeIngestionModal, type IngestionTab } from './WorldTreeIngestionModal.tsx';
import {
  WorldTreeAudioOverviewPlayer,
  type AudioOverviewTurn,
} from './WorldTreeAudioOverviewPlayer.tsx';
import { SkillsNotebookStudio } from './SkillsNotebookStudio.tsx';

interface WorldTreeViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession?: SovereignClientSession | null;
  onNavigate: (view: WorkspaceSectionId) => void;
  onRefresh?: () => Promise<void>;
  onOpenWorldTreeBrain?: (tenantId?: string, nodeId?: string) => void;
}

type SynthesisMode = 'study_guide' | 'qa' | 'architecture_brief' | 'audio_overview';
type ReaderMode = 'read' | 'split' | 'edit';
type MobilePane = 'sources' | 'reader' | 'studio';
type StudioPaneMode = 'skills' | 'synth';

interface FlattenedSource {
  file: WorldTreeRepoFile;
  repo: WorldTreeRepository;
  levelId: WorldTreeLevelId;
  levelName: string;
}

const LOCAL_MIRROR_PREFIX = 'worldtree_open_notebook_v2::';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getSourceIcon(file: WorldTreeRepoFile) {
  if (file.sourceType === 'url' || file.sourceUrl) return Globe;
  if (file.sourceType === 'document') return FileText;
  if (file.kind === 'notebook') return BookOpen;
  return FileCode2;
}

export function WorldTreeView({
  snapshot,
  sovereignSession,
  onNavigate,
  onRefresh,
}: WorldTreeViewProps) {
  const [payload, setPayload] = useState<WorldTreeCloudBrainPayload | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('camelot-core');
  const [selectedLevelFilter, setSelectedLevelFilter] = useState<'ALL' | WorldTreeLevelId>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [selectedFileId, setSelectedFileId] = useState<string>('');
  const [checkedSourceIds, setCheckedSourceIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [mobilePane, setMobilePane] = useState<MobilePane>('reader');

  // Reader & Live Editor State
  const [readerMode, setReaderMode] = useState<ReaderMode>('read');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftKind, setDraftKind] = useState<WorldTreeRepoFile['kind']>('notebook');
  const [draftContent, setDraftContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [citationFocusBanner, setCitationFocusBanner] = useState<{
    citationIndex: number;
    title: string;
  } | null>(null);

  // Ingestion Modal & New Note
  const [ingestOpen, setIngestOpen] = useState(false);
  const [ingestTab, setIngestTab] = useState<IngestionTab>('text');

  const openIngestionModal = useCallback((tab: IngestionTab) => {
    setIngestTab(tab);
    setIngestOpen(true);
  }, []);

  // Inline Notice Banner
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  // AI Studio Synthesis, Skills Studio & Audio Overview State
  const [studioPaneMode, setStudioPaneMode] = useState<StudioPaneMode>('skills');
  const [synthMode, setSynthMode] = useState<SynthesisMode>('study_guide');
  const [synthPrompt, setSynthPrompt] = useState('');
  const [synthBusy, setSynthBusy] = useState(false);
  const [synthResult, setSynthResult] = useState<{
    model: string;
    mode: string;
    output: string;
    sourcesUsed: CitedSourceRef[];
  } | null>(null);
  const [savingSynthNote, setSavingSynthNote] = useState(false);
  const [copiedSynth, setCopiedSynth] = useState(false);

  const [audioBusy, setAudioBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioTurns, setAudioTurns] = useState<AudioOverviewTurn[]>([]);

  const readerScrollRef = useRef<HTMLDivElement | null>(null);

  const buildHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  }, [sovereignSession]);

  const fetchState = useCallback(async (tenantId: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/worldtree-brain/state?tenantId=${encodeURIComponent(tenantId)}`,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as WorldTreeCloudBrainPayload;
      setPayload(data);
      setSelectedTenantId(data.activeTenant.id);
      try {
        localStorage.setItem(
          `${LOCAL_MIRROR_PREFIX}${data.activeTenant.id}`,
          JSON.stringify(data),
        );
      } catch {
        // ignore quota limits
      }
    } catch {
      try {
        const cached = localStorage.getItem(`${LOCAL_MIRROR_PREFIX}${tenantId}`);
        if (cached) setPayload(JSON.parse(cached) as WorldTreeCloudBrainPayload);
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState(selectedTenantId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.sequence]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const activeTenant = payload?.activeTenant ?? null;
  const activeNodeHost = payload?.activeNodeHost ?? null;
  const effectiveAirGapped = payload?.effectiveAirGapped ?? false;

  // Flatten sources for shelf browsing & citation lookup
  const allSources = useMemo<FlattenedSource[]>(() => {
    if (!activeTenant) return [];
    const list: FlattenedSource[] = [];
    for (const lvl of activeTenant.levels) {
      for (const repo of lvl.repositories) {
        for (const file of repo.files) {
          list.push({
            file,
            repo,
            levelId: lvl.levelId,
            levelName: lvl.name,
          });
        }
      }
    }
    return list;
  }, [activeTenant]);

  const visibleLevels = useMemo(() => {
    if (!activeTenant) return [];
    const levels =
      selectedLevelFilter === 'ALL'
        ? activeTenant.levels
        : activeTenant.levels.filter((l) => l.levelId === selectedLevelFilter);

    const q = searchQuery.trim().toLowerCase();
    return levels
      .map((lvl) => ({
        ...lvl,
        repositories: lvl.repositories
          .map((repo) => ({
            ...repo,
            files: q
              ? repo.files.filter(
                  (f) =>
                    f.title.toLowerCase().includes(q) ||
                    f.path.toLowerCase().includes(q) ||
                    f.content.toLowerCase().includes(q),
                )
              : repo.files,
          }))
          .filter((repo) => repo.files.length > 0 || !q),
      }))
      .filter((lvl) => lvl.repositories.some((r) => r.files.length > 0) || !q);
  }, [activeTenant, selectedLevelFilter, searchQuery]);

  const activeEntry = useMemo<FlattenedSource | null>(() => {
    if (allSources.length === 0) return null;
    if (selectedFileId) {
      const exact = allSources.find((item) => item.file.id === selectedFileId);
      if (exact) return exact;
    }
    if (selectedLevelFilter !== 'ALL') {
      const inLevel = allSources.find((item) => item.levelId === selectedLevelFilter);
      if (inLevel) return inLevel;
    }
    return allSources[0];
  }, [allSources, selectedFileId, selectedLevelFilter]);

  const activeLevelId: WorldTreeLevelId =
    activeEntry?.levelId ??
    (selectedLevelFilter !== 'ALL' ? selectedLevelFilter : 'L2');

  const skillsRepo = useMemo(() => {
    if (!activeTenant) return null;
    for (const lvl of activeTenant.levels) {
      const found = lvl.repositories.find((r) => r.slug.includes('skills-notebook'));
      if (found) return found;
    }
    return null;
  }, [activeTenant]);

  const skillsRepoFileIds = useMemo(
    () => (skillsRepo ? skillsRepo.files.map((f) => f.id) : []),
    [skillsRepo],
  );

  const defaultIngestionRepoId = useMemo(() => {
    if (activeEntry?.repo.id) return activeEntry.repo.id;
    if (skillsRepo?.id) return skillsRepo.id;
    if (!activeTenant) return '';
    const l2 = activeTenant.levels.find((l) => l.levelId === 'L2');
    return l2?.repositories[0]?.id ?? activeTenant.levels[0]?.repositories[0]?.id ?? '';
  }, [activeEntry, skillsRepo, activeTenant]);

  // Sync draft editor buffer when active file changes
  useEffect(() => {
    if (activeEntry) {
      setSelectedRepoId(activeEntry.repo.id);
      setSelectedFileId(activeEntry.file.id);
      setDraftTitle(activeEntry.file.title);
      setDraftKind(activeEntry.file.kind);
      setDraftContent(activeEntry.file.content);
      setConfirmDeleteId(null);
    }
  }, [activeEntry?.file.id]);

  const isDirty = Boolean(
    activeEntry &&
      (draftTitle !== activeEntry.file.title ||
        draftKind !== activeEntry.file.kind ||
        draftContent !== activeEntry.file.content),
  );

  const handleSaveNote = useCallback(async () => {
    if (!activeTenant || !activeEntry || !activeNodeHost || !draftTitle.trim()) return;
    setSavingNote(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(activeEntry.repo.id)}/sources/${encodeURIComponent(activeEntry.file.id)}`,
        {
          method: 'PATCH',
          headers: buildHeaders(),
          body: JSON.stringify({
            title: draftTitle.trim(),
            kind: draftKind,
            content: draftContent,
            nodeId: activeNodeHost.nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Could not save note changes.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setNotice({ tone: 'ok', text: `Saved "${draftTitle.trim()}" to ${activeEntry.repo.slug}.` });
      if (onRefresh) await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Failed saving note.',
      });
    } finally {
      setSavingNote(false);
    }
  }, [
    activeTenant,
    activeEntry,
    activeNodeHost,
    draftTitle,
    draftKind,
    draftContent,
    buildHeaders,
    onRefresh,
  ]);

  // Keyboard Ctrl+S / Cmd+S shortcut in Editor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (readerMode !== 'read' && activeEntry) {
          e.preventDefault();
          void handleSaveNote();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [readerMode, activeEntry, handleSaveNote]);

  const handleCreateBlankNote = async () => {
    if (!activeTenant || !activeNodeHost || !defaultIngestionRepoId) return;
    setNotice(null);
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const title = `Untitled Research Note (${stamp})`;
    const content = `# ${title}\n\nCapture grounded observations, architecture decisions, and references here.\n`;

    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(defaultIngestionRepoId)}/sources`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            title,
            kind: 'notebook',
            content,
            nodeId: activeNodeHost.nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Could not create new note.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      if (data.file?.id) {
        setSelectedFileId(data.file.id);
        setSelectedRepoId(defaultIngestionRepoId);
        setCheckedSourceIds((prev) => Array.from(new Set([...prev, data.file.id])));
      }
      setReaderMode('edit');
      setMobilePane('reader');
      setNotice({ tone: 'ok', text: `Created "${title}" in edit mode.` });
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Error creating note.' });
    }
  };

  const handleDeleteSource = async (entry: FlattenedSource) => {
    if (!activeTenant || !activeNodeHost) return;
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(entry.repo.id)}/sources/${encodeURIComponent(entry.file.id)}?nodeId=${encodeURIComponent(activeNodeHost.nodeId)}`,
        {
          method: 'DELETE',
          headers: buildHeaders(),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Could not delete source.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setCheckedSourceIds((prev) => prev.filter((id) => id !== entry.file.id));
      if (selectedFileId === entry.file.id) {
        setSelectedFileId('');
      }
      setConfirmDeleteId(null);
      setNotice({ tone: 'ok', text: `Removed "${entry.file.title}".` });
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleDownloadActiveMarkdown = () => {
    if (!activeEntry) return;
    const blob = new Blob([draftContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeEntry.file.path.split('/').pop() || `${activeEntry.file.title}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleRunSynthesis = async () => {
    if (!activeTenant || !activeNodeHost) return;
    setSynthBusy(true);
    setNotice(null);
    try {
      const scopedIds =
        checkedSourceIds.length > 0
          ? checkedSourceIds
          : activeEntry
            ? [activeEntry.file.id]
            : [];

      const res = await fetch('/api/worldtree-brain/synthesize', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          tenantId: activeTenant.id,
          nodeId: activeNodeHost.nodeId,
          levelId: activeLevelId,
          mode: synthMode,
          prompt: synthPrompt.trim(),
          sourceIds: scopedIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'AI Studio synthesis failed.' });
        return;
      }
      setSynthResult({
        model: data.model,
        mode: data.mode,
        output: data.output,
        sourcesUsed: data.sourcesUsed || [],
      });
      if (onRefresh) await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Synthesis request failed.' });
    } finally {
      setSynthBusy(false);
    }
  };

  const handleSaveSynthesisAsNote = async () => {
    if (!activeTenant || !activeNodeHost || !synthResult?.output || !defaultIngestionRepoId) return;
    setSavingSynthNote(true);
    setNotice(null);
    try {
      const modeTitleMap: Record<string, string> = {
        study_guide: 'Study Guide',
        qa: 'Q&A Synthesis',
        architecture_brief: 'Architecture Brief',
        audio_overview: 'Audio Briefing Script',
      };
      const title = `${modeTitleMap[synthResult.mode] || 'Notebook Synthesis'} · ${new Date().toLocaleDateString()}`;
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(defaultIngestionRepoId)}/sources`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            title,
            kind: 'notebook',
            content: `# ${title}\n\n${synthResult.output}`,
            nodeId: activeNodeHost.nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Could not save synthesis to library.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      if (data.file?.id) {
        setSelectedFileId(data.file.id);
        setSelectedRepoId(defaultIngestionRepoId);
        setReaderMode('read');
        setMobilePane('reader');
      }
      setNotice({ tone: 'ok', text: `Saved AI synthesis "${title}" into your notebook shelf.` });
    } finally {
      setSavingSynthNote(false);
    }
  };

  const handleGenerateAudioOverview = async () => {
    if (!activeTenant || !activeNodeHost) return;
    setAudioBusy(true);
    setNotice(null);
    try {
      const scopedIds =
        checkedSourceIds.length > 0
          ? checkedSourceIds
          : activeEntry
            ? [activeEntry.file.id]
            : [];

      const res = await fetch('/api/worldtree-brain/audio-overview', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          tenantId: activeTenant.id,
          nodeId: activeNodeHost.nodeId,
          levelId: activeLevelId,
          sourceIds: scopedIds,
          scriptText:
            synthResult?.mode === 'audio_overview' && synthResult.output ? synthResult.output : undefined,
          prompt: synthPrompt.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Audio Overview generation failed.' });
        return;
      }
      if (data.audioBase64) {
        const bin = atob(data.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(URL.createObjectURL(blob));
        setAudioTurns(Array.isArray(data.turns) ? data.turns : []);
        setNotice({ tone: 'ok', text: 'Dual-Host Audio Overview ready for playback.' });
      }
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Audio generation failed.',
      });
    } finally {
      setAudioBusy(false);
    }
  };

  const handleJumpToCitationRef = useCallback((cited: CitedSourceRef) => {
    setSelectedFileId(cited.id);
    setSelectedRepoId(cited.repoId);
    setReaderMode('read');
    setMobilePane('reader');
    setCitationFocusBanner({ citationIndex: cited.citationIndex, title: cited.title });
    if (readerScrollRef.current) {
      readerScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleJumpToCitation = (citationIndex: number) => {
    const cited = synthResult?.sourcesUsed.find((c) => c.citationIndex === citationIndex);
    if (!cited) return;
    handleJumpToCitationRef(cited);
  };

  const handleFocusSkillsNotebook = useCallback(() => {
    if (!skillsRepo) return;
    setSelectedLevelFilter('ALL');
    setSearchQuery('');
    setCheckedSourceIds(skillsRepo.files.map((f) => f.id));
    if (skillsRepo.files[0]) {
      setSelectedRepoId(skillsRepo.id);
      setSelectedFileId(skillsRepo.files[0].id);
      setReaderMode('read');
    }
    setStudioPaneMode('skills');
    setMobilePane('studio');
    setNotice({
      tone: 'ok',
      text: `Focused NotebookLM Skills Notebook (${skillsRepo.files.length} sources checked for Grill With Me & Apple HIG).`,
    });
  }, [skillsRepo]);

  const handleSaveSkillNote = useCallback(
    async (title: string, content: string, targetRepoId?: string): Promise<boolean> => {
      if (!activeTenant || !activeNodeHost) return false;
      const repoId = targetRepoId || skillsRepo?.id || defaultIngestionRepoId;
      if (!repoId) return false;
      try {
        const res = await fetch(
          `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(repoId)}/sources`,
          {
            method: 'POST',
            headers: buildHeaders(),
            body: JSON.stringify({
              title,
              kind: 'notebook',
              content,
              nodeId: activeNodeHost.nodeId,
            }),
          },
        );
        const data = await res.json();
        if (!res.ok) {
          setNotice({ tone: 'warn', text: data.error || 'Could not save to Skills Notebook.' });
          return false;
        }
        setPayload(data as WorldTreeCloudBrainPayload);
        if (data.file?.id) {
          setSelectedFileId(data.file.id);
          setSelectedRepoId(repoId);
          setCheckedSourceIds((prev) => Array.from(new Set([...prev, data.file.id])));
          setReaderMode('read');
        }
        setNotice({ tone: 'ok', text: `Saved "${title}" into your NotebookLM Skills Notebook.` });
        if (onRefresh) await onRefresh();
        return true;
      } catch (err) {
        setNotice({
          tone: 'warn',
          text: err instanceof Error ? err.message : 'Failed saving to Skills Notebook.',
        });
        return false;
      }
    },
    [activeTenant, activeNodeHost, skillsRepo?.id, defaultIngestionRepoId, buildHeaders, onRefresh],
  );

  const handleSwitchTenant = (nextTenantId: string) => {
    setSelectedFileId('');
    setSelectedRepoId('');
    setCheckedSourceIds([]);
    setSynthResult(null);
    setCitationFocusBanner(null);
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioTurns([]);
    void fetchState(nextTenantId);
  };

  if (loading && !payload) {
    return (
      <div className="h-full min-h-[520px] flex items-center justify-center bg-[#080b10] text-sm text-neutral-300 gap-2.5">
        <Loader2 className="w-4 h-4 animate-spin text-[#d4af37]" />
        <span>Loading Open Notebook World Tree Library…</span>
      </div>
    );
  }

  if (!payload || !activeTenant || !activeNodeHost) {
    return (
      <div className="h-full min-h-[420px] flex flex-col items-center justify-center bg-[#080b10] p-8 text-center space-y-3">
        <div className="text-sm text-rose-300">Unable to load World Tree library state.</div>
        <button
          type="button"
          onClick={() => void fetchState(selectedTenantId)}
          className="px-4 py-2 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
        >
          Retry Sync
        </button>
      </div>
    );
  }

  const scopedCount =
    checkedSourceIds.length > 0 ? checkedSourceIds.length : activeEntry ? 1 : allSources.length;
  const sourceScopeLabel =
    checkedSourceIds.length > 0
      ? `${checkedSourceIds.length} selected`
      : activeEntry
        ? activeEntry.file.title
        : `${allSources.length} sources`;

  return (
    <div className="h-full flex flex-col bg-[#080b10] text-[#f5f5f5] overflow-hidden">
      {/* Compact Workspace Toolbar */}
      <header className="shrink-0 px-4 py-2.5 border-b border-white/10 bg-[#0a0e15] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#d4af37] shrink-0" />
            <h1 className="font-display text-sm sm:text-base font-semibold text-white whitespace-nowrap">
              World Tree Open Notebook
            </h1>
          </div>

          <span className="text-neutral-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>

          {/* Tenant Picker */}
          <select
            aria-label="Active Library Tenant"
            value={activeTenant.id}
            onChange={(e) => handleSwitchTenant(e.target.value)}
            className="rounded-lg bg-[#080b10] border border-white/15 px-2.5 py-1 text-xs font-medium text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
          >
            {payload.tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          {/* Stratum Filter */}
          <select
            aria-label="Filter by World Tree Stratum"
            value={selectedLevelFilter}
            onChange={(e) =>
              setSelectedLevelFilter(e.target.value as 'ALL' | WorldTreeLevelId)
            }
            className="rounded-lg bg-[#080b10] border border-white/15 px-2.5 py-1 text-xs font-mono text-neutral-200 focus:outline-none focus:border-[#d4af37] cursor-pointer"
          >
            <option value="ALL">All Strata (L1–L7)</option>
            {activeTenant.levels.map((lvl) => (
              <option key={lvl.levelId} value={lvl.levelId}>
                {lvl.levelId} · {lvl.name}
              </option>
            ))}
          </select>

          {skillsRepo && (
            <button
              type="button"
              onClick={handleFocusSkillsNotebook}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border border-[#d4af37]/45 bg-[#d4af37]/12 hover:bg-[#d4af37]/20 text-[#e5c158] transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
              Skills Notebook ({skillsRepo.files.length})
            </button>
          )}

          {/* Clean Unboxed Metadata */}
          <div className="hidden lg:flex items-center gap-2 text-xs font-mono text-neutral-400 tabular-nums">
            <span
              className={
                effectiveAirGapped
                  ? 'text-amber-300'
                  : activeTenant.isolationPolicy === 'STRICT_LOCAL'
                    ? 'text-emerald-400'
                    : 'text-sky-300'
              }
            >
              {effectiveAirGapped ? 'Air-Gapped Local' : activeTenant.isolationPolicy.replace(/_/g, ' ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>Epoch {activeTenant.authorityEpoch}</span>
            <span aria-hidden="true">·</span>
            <span>{allSources.length} Sources</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-neutral-300">
              <HardDrive className="w-3 h-3 text-[#d4af37]" />
              {activeNodeHost.nodeName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Mobile / Tablet Pane Switcher */}
          <div
            className="flex xl:hidden items-center bg-[#080b10] border border-white/15 p-0.5"
            role="tablist"
            aria-label="Open Notebook Workspace Panes"
          >
            {(
              [
                { id: 'sources', label: 'Sources' },
                { id: 'reader', label: 'Reader' },
                { id: 'studio', label: 'AI Studio' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={mobilePane === p.id}
                onClick={() => setMobilePane(p.id)}
                className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  mobilePane === p.id
                    ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('forge')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-white/15 bg-[#080b10] hover:border-[#d4af37]/50 text-neutral-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
            3D Forge
          </button>
          <button
            type="button"
            onClick={() => onNavigate('excalibur')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-white/15 bg-[#080b10] hover:border-[#d4af37]/50 text-neutral-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-[#d4af37]" />
            Excalibur
          </button>
        </div>
      </header>

      {/* Transient Feedback Notice */}
      {notice && (
        <div
          className={`shrink-0 px-4 py-2 border-b text-xs flex items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-200'
              : 'border-amber-500/35 bg-amber-950/25 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.tone === 'ok' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            )}
            <span className="truncate">{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-neutral-400 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Three-Pane Full-Screen Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)_440px] divide-y xl:divide-y-0 xl:divide-x divide-white/10">
        {/* PANE 1: SOURCES & LIBRARY SHELF */}
        <aside
          aria-label="Sources & Library Shelf"
          className={`min-h-0 flex-col bg-[#0a0e15] ${
            mobilePane === 'sources' ? 'flex' : 'hidden xl:flex'
          }`}
        >
          <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#d4af37]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
                  Sources
                </h2>
                <span className="text-xs font-mono text-neutral-500 tabular-nums">
                  {checkedSourceIds.length}/{allSources.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (checkedSourceIds.length === allSources.length) {
                      setCheckedSourceIds([]);
                    } else {
                      setCheckedSourceIds(allSources.map((s) => s.file.id));
                    }
                  }}
                  className="px-2 py-1 text-[11px] font-mono text-neutral-400 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  {checkedSourceIds.length === allSources.length && allSources.length > 0
                    ? 'Clear'
                    : 'All'}
                </button>
                <button
                  type="button"
                  onClick={() => openIngestionModal('text')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Source
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes & sources…"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#080b10] border border-white/15 text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Quick source ingestion">
              <button
                type="button"
                onClick={() => openIngestionModal('text')}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-[#0d1219] hover:bg-[#121924] hover:border-[#d4af37]/50 text-neutral-200 border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3 h-3 text-[#d4af37] shrink-0" />
                Text
              </button>
              <button
                type="button"
                onClick={() => openIngestionModal('url')}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-[#0d1219] hover:bg-[#121924] hover:border-[#d4af37]/50 text-neutral-200 border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3 h-3 text-[#d4af37] shrink-0" />
                URL
              </button>
              <button
                type="button"
                onClick={() => openIngestionModal('document')}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-[#0d1219] hover:bg-[#121924] hover:border-[#d4af37]/50 text-neutral-200 border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3 h-3 text-[#d4af37] shrink-0" />
                Document
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCreateBlankNote()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0d1219] hover:bg-[#121924] text-neutral-200 border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-[#d4af37]" />
              New Blank Note
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-white/10">
            {visibleLevels.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <div className="text-xs text-neutral-400">
                  No sources match &ldquo;{searchQuery}&rdquo;.
                </div>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-3 py-1.5 text-xs font-medium bg-[#121924] border border-white/15 text-white cursor-pointer"
                >
                  Reset Search
                </button>
              </div>
            ) : (
              visibleLevels.map((lvl) => (
                <div key={lvl.levelId} className="py-2">
                  <div className="px-3.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-400">
                    <span className="truncate">
                      <strong className="text-[#d4af37] mr-1.5">{lvl.levelId}</strong>
                      {lvl.name}
                    </span>
                    {lvl.lockState !== 'OPEN' && (
                      <Lock className="w-3 h-3 text-amber-300 shrink-0" />
                    )}
                  </div>

                  {lvl.repositories.map((repo) => (
                    <div key={repo.id} className="mt-1">
                      <div className="px-3.5 py-1 flex items-center justify-between text-[11px] font-mono text-neutral-500">
                        <span className="truncate">{repo.slug}</span>
                        <span className="tabular-nums shrink-0">{repo.files.length}</span>
                      </div>

                      <div>
                        {repo.files.map((file) => {
                          const isSelected = activeEntry?.file.id === file.id;
                          const isChecked = checkedSourceIds.includes(file.id);
                          const Icon = getSourceIcon(file);

                          return (
                            <div
                              key={file.id}
                              className={`flex items-start gap-2 px-3.5 py-2 transition-colors ${
                                isSelected
                                  ? 'bg-[#121924] text-white'
                                  : 'hover:bg-white/[0.03] text-neutral-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Include ${file.title} in AI Studio`}
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setCheckedSourceIds((prev) =>
                                      Array.from(new Set([...prev, file.id])),
                                    );
                                  } else {
                                    setCheckedSourceIds((prev) =>
                                      prev.filter((id) => id !== file.id),
                                    );
                                  }
                                }}
                                className="mt-0.5 accent-[#d4af37] shrink-0 cursor-pointer"
                              />

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedRepoId(repo.id);
                                  setSelectedFileId(file.id);
                                  setCitationFocusBanner(null);
                                  setMobilePane('reader');
                                }}
                                className="flex-1 min-w-0 text-left cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5">
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isSelected ? 'text-[#d4af37]' : 'text-neutral-500'
                                    }`}
                                  />
                                  <span
                                    className={`text-xs font-medium truncate ${
                                      isSelected ? 'text-[#e5c158]' : 'text-neutral-200'
                                    }`}
                                  >
                                    {file.title}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] font-mono text-neutral-500 truncate tabular-nums">
                                  {file.path} · {formatBytes(file.sizeBytes)}
                                </div>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* PANE 2: NOTEBOOK READER & LIVE NOTE EDITOR */}
        <section
          aria-label="Notebook Reader and Live Editor"
          className={`min-h-0 flex-col bg-[#080b10] ${
            mobilePane === 'reader' ? 'flex' : 'hidden xl:flex'
          }`}
        >
          {activeEntry ? (
            <>
              {/* Reader / Editor Action Header */}
              <div className="shrink-0 px-5 py-3 border-b border-white/10 bg-[#0d1219] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-400 truncate tabular-nums">
                    <span className="text-[#d4af37]">{activeEntry.levelId}</span>
                    <span aria-hidden="true">/</span>
                    <span className="truncate">{activeEntry.repo.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(activeEntry.file.sizeBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortTime(activeEntry.file.updatedAt)}</span>
                  </div>
                  <div className="text-sm font-semibold text-white truncate mt-0.5 flex items-center gap-2">
                    <span className="truncate">{draftTitle || activeEntry.file.title}</span>
                    {isDirty && (
                      <span className="text-[11px] font-mono text-amber-300 shrink-0">
                        Unsaved edits
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Read / Split / Edit Segmented Switch */}
                  <div
                    className="flex items-center bg-[#080b10] border border-white/15 p-0.5"
                    role="tablist"
                    aria-label="Notebook Reader Mode"
                  >
                    {(
                      [
                        { id: 'read', label: 'Read', icon: Eye },
                        { id: 'split', label: 'Split', icon: Layers },
                        { id: 'edit', label: 'Edit', icon: Edit3 },
                      ] as const
                    ).map((m) => {
                      const ModeIcon = m.icon;
                      const active = readerMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setReaderMode(m.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                              : 'text-neutral-400 hover:text-white'
                          } ${m.id === 'split' ? 'hidden md:inline-flex' : ''}`}
                        >
                          <ModeIcon className="w-3.5 h-3.5" />
                          {m.label}
                        </button>
                      );
                    })}
                  </div>

                  {(readerMode !== 'read' || isDirty) && (
                    <button
                      type="button"
                      disabled={savingNote || !isDirty}
                      onClick={() => void handleSaveNote()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {savingNote ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Save
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleDownloadActiveMarkdown}
                    title="Export Markdown"
                    aria-label="Export active note as Markdown"
                    className="p-1.5 text-neutral-300 hover:text-white bg-[#080b10] border border-white/15 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>

                  {confirmDeleteId === activeEntry.file.id ? (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSource(activeEntry)}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer whitespace-nowrap"
                    >
                      Confirm Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeEntry.file.id)}
                      title="Remove source"
                      aria-label="Remove source from shelf"
                      className="p-1.5 text-neutral-400 hover:text-rose-300 bg-[#080b10] border border-white/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Citation Focus Context Banner */}
              {citationFocusBanner && (
                <div className="shrink-0 px-5 py-2 border-b border-[#d4af37]/35 bg-[#d4af37]/10 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#e5c158] font-mono">
                    Focused from Citation [Source {citationFocusBanner.citationIndex}] ·{' '}
                    {citationFocusBanner.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCitationFocusBanner(null)}
                    className="text-neutral-300 hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Main Reader / Editor Surface */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Editor Pane */}
                {(readerMode === 'edit' || readerMode === 'split') && (
                  <div
                    className={`min-h-0 flex flex-col bg-[#080b10] ${
                      readerMode === 'split'
                        ? 'w-1/2 border-r border-white/10'
                        : 'w-full'
                    }`}
                  >
                    <div className="p-3.5 border-b border-white/10 bg-[#0a0e15] grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
                      <input
                        type="text"
                        aria-label="Note title"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder="Note Title"
                        className="sm:col-span-2 bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#d4af37]"
                      />
                      <select
                        aria-label="Note classification"
                        value={draftKind}
                        onChange={(e) =>
                          setDraftKind(e.target.value as WorldTreeRepoFile['kind'])
                        }
                        className="bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-[#d4af37]"
                      >
                        <option value="notebook">Notebook</option>
                        <option value="markdown">Markdown</option>
                        <option value="source">Source</option>
                        <option value="manifest">Manifest</option>
                      </select>
                    </div>
                    <textarea
                      aria-label="Live Markdown Editor"
                      value={draftContent}
                      onChange={(e) => setDraftContent(e.target.value)}
                      className="flex-1 w-full p-5 bg-[#080b10] text-[13px] font-mono text-neutral-100 leading-relaxed resize-none focus:outline-none"
                      placeholder="Write Markdown notes here... (Ctrl/Cmd+S to save)"
                    />
                  </div>
                )}

                {/* Reading Canvas */}
                {(readerMode === 'read' || readerMode === 'split') && (
                  <div
                    ref={readerScrollRef}
                    className={`min-h-0 overflow-y-auto bg-[#080b10] ${
                      readerMode === 'split' ? 'w-1/2' : 'w-full'
                    }`}
                  >
                    <article className="max-w-[72ch] mx-auto px-6 py-7 space-y-5">
                      <div className="pb-4 border-b border-white/10 space-y-2">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-neutral-400 tabular-nums">
                          <span>{activeEntry.levelId} · {activeEntry.levelName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activeEntry.file.path}</span>
                          {activeEntry.file.sourceUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <a
                                href={activeEntry.file.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#38bdf8] hover:underline"
                              >
                                Source URL
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </>
                          )}
                        </div>
                        <h2 className="font-display text-2xl font-semibold text-white tracking-tight">
                          {draftTitle || activeEntry.file.title}
                        </h2>
                      </div>

                      <WorldTreeMarkdownView markdown={draftContent} />
                    </article>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-[#d4af37]" />
              <div className="text-sm font-medium text-white">
                This Open Notebook shelf is empty
              </div>
              <p className="text-xs text-neutral-400 max-w-sm">
                Add a Markdown note, ingest a web URL, or upload a document to begin reading and synthesizing.
              </p>
              <button
                type="button"
                onClick={() => setIngestOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add First Source
              </button>
            </div>
          )}
        </section>

        {/* PANE 3: SKILLS NOTEBOOK STUDIO & AI SYNTHESIS */}
        <aside
          aria-label="Skills Notebook Studio and AI Overview"
          className={`min-h-0 flex-col bg-[#0a0e15] ${
            mobilePane === 'studio' ? 'flex' : 'hidden xl:flex'
          }`}
        >
          <div className="p-3.5 border-b border-white/10 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#d4af37]" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
                  {studioPaneMode === 'skills' ? 'Skills Studio' : 'AI Studio'}
                </h2>
              </div>
              <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                {scopedCount} source{scopedCount === 1 ? '' : 's'} in scope
              </span>
            </div>

            {/* Pane 3 Top Segmented Switch: Skills Studio vs Notebook Synth */}
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#080b10] border border-white/10"
              role="tablist"
              aria-label="Studio Pane Mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={studioPaneMode === 'skills'}
                onClick={() => setStudioPaneMode('skills')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer active:scale-[0.985] ${
                  studioPaneMode === 'skills'
                    ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Skills Studio
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={studioPaneMode === 'synth'}
                onClick={() => setStudioPaneMode('synth')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer active:scale-[0.985] ${
                  studioPaneMode === 'synth'
                    ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Notebook Synth &amp; Audio
              </button>
            </div>
          </div>

          {studioPaneMode === 'skills' ? (
            <SkillsNotebookStudio
              tenantId={activeTenant.id}
              nodeId={activeNodeHost.nodeId}
              sourceIds={
                checkedSourceIds.length > 0
                  ? checkedSourceIds
                  : skillsRepoFileIds.length > 0
                    ? skillsRepoFileIds
                    : activeEntry
                      ? [activeEntry.file.id]
                      : []
              }
              skillsRepoId={skillsRepo?.id ?? defaultIngestionRepoId}
              skillsSourceCount={skillsRepo?.files.length ?? 0}
              airGapped={effectiveAirGapped}
              buildHeaders={buildHeaders}
              onJumpToCitation={handleJumpToCitationRef}
              onSaveSkillNote={handleSaveSkillNote}
              onFocusSkillsNotebook={handleFocusSkillsNotebook}
            />
          ) : (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 border-b border-white/10 shrink-0">
                <WorldTreeAudioOverviewPlayer
                  audioUrl={audioUrl}
                  turns={audioTurns}
                  busy={audioBusy}
                  airGapped={effectiveAirGapped}
                  sourceScopeLabel={sourceScopeLabel}
                  onGenerate={() => void handleGenerateAudioOverview()}
                />
              </div>

              {/* Grounded Synthesis Controls & Output */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0">
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#080b10] border border-white/10">
                {(
                  [
                    { id: 'study_guide', label: 'Guide' },
                    { id: 'qa', label: 'Q&A' },
                    { id: 'architecture_brief', label: 'Brief' },
                    { id: 'audio_overview', label: 'Script' },
                  ] as Array<{ id: SynthesisMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSynthMode(m.id)}
                    className={`px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      synthMode === m.id
                        ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {effectiveAirGapped && (
                <div className="px-3 py-2 border border-amber-500/35 bg-amber-950/20 text-[11px] text-amber-200 leading-relaxed">
                  Air-Gapped Local Mode blocks cloud Gemini synthesis. Local notes and editing remain active.
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={synthPrompt}
                  onChange={(e) => setSynthPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !synthBusy && !effectiveAirGapped) {
                      e.preventDefault();
                      void handleRunSynthesis();
                    }
                  }}
                  placeholder={
                    synthMode === 'qa'
                      ? 'Ask a cited question across checked sources…'
                      : 'Optional synthesis focus prompt…'
                  }
                  className="flex-1 min-w-0 bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="button"
                  disabled={synthBusy || effectiveAirGapped}
                  onClick={() => void handleRunSynthesis()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {synthBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5" />
                  )}
                  Run
                </button>
              </div>
            </div>

            {/* Synthesis Output Stream */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {synthBusy ? (
                <div className="py-10 text-center space-y-2 text-xs text-neutral-400">
                  <Loader2 className="w-5 h-5 animate-spin text-[#d4af37] mx-auto" />
                  <div>Synthesizing grounded response with citations…</div>
                </div>
              ) : synthResult ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 text-[11px] font-mono text-neutral-400 tabular-nums">
                    <span>
                      {synthResult.model} · {synthResult.sourcesUsed.length} cited source
                      {synthResult.sourcesUsed.length === 1 ? '' : 's'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(synthResult.output);
                          setCopiedSynth(true);
                          setTimeout(() => setCopiedSynth(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-white/15 bg-[#080b10] text-neutral-300 hover:text-white cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        {copiedSynth ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        disabled={savingSynthNote}
                        onClick={() => void handleSaveSynthesisAsNote()}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#d4af37]/45 bg-[#d4af37]/15 text-[#e5c158] hover:bg-[#d4af37]/25 cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3 h-3" />
                        {savingSynthNote ? 'Saving…' : 'Save Note'}
                      </button>
                    </div>
                  </div>

                  <WorldTreeMarkdownView
                    markdown={synthResult.output}
                    citations={synthResult.sourcesUsed}
                    onClickCitation={handleJumpToCitation}
                    compact
                  />

                  {synthResult.sourcesUsed.length > 0 && (
                    <div className="pt-3 border-t border-white/10 space-y-1.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                        Grounded Citations
                      </div>
                      {synthResult.sourcesUsed.map((ref) => (
                        <button
                          key={ref.id}
                          type="button"
                          onClick={() => handleJumpToCitation(ref.citationIndex)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs bg-[#080b10] border border-white/10 hover:border-[#d4af37]/50 transition-colors cursor-pointer"
                        >
                          <span className="truncate text-neutral-200">
                            <span className="font-mono text-[#d4af37] mr-1.5 tabular-nums">
                              [Source {ref.citationIndex}]
                            </span>
                            {ref.title}
                          </span>
                          <ArrowRight className="w-3 h-3 text-neutral-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-8 space-y-3 text-xs text-neutral-400 leading-relaxed">
                  <div className="text-neutral-200 font-medium">
                    Notebook Synthesis &amp; Citation Grounding
                  </div>
                  <p>
                    Check sources in the left shelf (or keep your active note focused), choose a
                    mode above, and click <strong className="text-white">Run</strong> to produce a
                    cited study guide, Q&amp;A answer, or architecture brief.
                  </p>
                  <p className="text-neutral-500">
                    Click any <span className="font-mono text-[#d4af37]">[Source N]</span> link in
                    the output to jump directly to that document in the center Reader.
                  </p>
                </div>
              )}
            </div>
          </div>
          </div>
          )}
        </aside>
      </div>

      {/* Unified Source Ingestion Modal */}
      <WorldTreeIngestionModal
        open={ingestOpen}
        initialTab={ingestTab}
        tenantId={activeTenant.id}
        nodeId={activeNodeHost.nodeId}
        levels={activeTenant.levels}
        defaultRepoId={defaultIngestionRepoId}
        airGapped={effectiveAirGapped}
        onClose={() => setIngestOpen(false)}
        onSuccess={(nextPayload, createdFile, repoId) => {
          setPayload(nextPayload as WorldTreeCloudBrainPayload);
          if (createdFile) {
            setSelectedFileId(createdFile.id);
            if (repoId) setSelectedRepoId(repoId);
            setCheckedSourceIds((prev) => Array.from(new Set([...prev, createdFile.id])));
            setReaderMode('read');
            setMobilePane('reader');
            setNotice({ tone: 'ok', text: `Added "${createdFile.title}" to Open Notebook.` });
          }
          if (onRefresh) void onRefresh();
        }}
      />
    </div>
  );
}
