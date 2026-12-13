import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Building2,
  Check,
  Database,
  Download,
  FileCode2,
  FolderGit2,
  GitBranch,
  HardDrive,
  Layers,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  Sparkles,
  Unlock,
  WifiOff,
} from 'lucide-react';
import type {
  CartridgeId,
  EcosystemSnapshot,
  SovereignClientSession,
  WorkspaceSectionId,
  WorldTreeCloudBrainPayload,
  WorldTreeIsolationPolicy,
  WorldTreeLevelId,
  WorldTreeLevelNode,
  WorldTreeRepoOrigin,
} from '../shared/types.ts';

interface WorldTreeCloudBrainPanelProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onSwitchToAuthority?: () => void;
  onNavigateView?: (view: WorkspaceSectionId) => void;
  inExcalibur?: boolean;
  initialTenantId?: string;
  initialNodeId?: string;
}

type SynthesisMode = 'study_guide' | 'qa' | 'architecture_brief' | 'audio_overview';

const LOCAL_MIRROR_PREFIX = 'worldtree_local::';

function formatLockLabel(state: WorldTreeLevelNode['lockState']): { label: string; cls: string } {
  switch (state) {
    case 'EXCALIBUR_SEALED':
      return { label: 'Excalibur Sealed', cls: 'text-rose-400' };
    case 'FENCED':
      return { label: 'Epoch Fenced', cls: 'text-amber-300' };
    default:
      return { label: 'Open', cls: 'text-emerald-400' };
  }
}

function formatHostStatus(status: 'HOSTING' | 'STANDBY' | 'AIR_GAPPED'): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'AIR_GAPPED':
      return { label: 'Air-Gapped Local', cls: 'text-amber-300' };
    case 'STANDBY':
      return { label: 'Standby', cls: 'text-neutral-400' };
    default:
      return { label: 'Local Hosting', cls: 'text-emerald-400' };
  }
}

export function WorldTreeCloudBrainPanel({
  snapshot,
  sovereignSession,
  onRefresh,
  onSwitchToAuthority,
  onNavigateView,
  inExcalibur = false,
  initialTenantId = 'camelot-core',
  initialNodeId,
}: WorldTreeCloudBrainPanelProps) {
  const [payload, setPayload] = useState<WorldTreeCloudBrainPayload | null>(null);
  const [selectedTenantId, setSelectedTenantId] = useState<string>(initialTenantId);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(initialNodeId || '');
  const [isolateNodesToTenant, setIsolateNodesToTenant] = useState<boolean>(true);
  const [selectedLevelId, setSelectedLevelId] = useState<WorldTreeLevelId>('L3');
  const [selectedRepoId, setSelectedRepoId] = useState<string>('');
  const [selectedFileId, setSelectedFileId] = useState<string>('');
  const [checkedSourceIds, setCheckedSourceIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [mirrorUsed, setMirrorUsed] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'warn';
    text: string;
    stepUp?: boolean;
  } | null>(null);

  // Inline Drawers
  const [showTenantDrawer, setShowTenantDrawer] = useState(false);
  const [showMountRepoDrawer, setShowMountRepoDrawer] = useState(false);
  const [showAddSourceDrawer, setShowAddSourceDrawer] = useState(false);
  const [showBranchInput, setShowBranchInput] = useState(false);

  // Forge Tenant Form
  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantOrg, setNewTenantOrg] = useState('');
  const [newTenantPolicy, setNewTenantPolicy] =
    useState<WorldTreeIsolationPolicy>('STRICT_LOCAL');
  const [newTenantRam, setNewTenantRam] = useState(512);
  const [newTenantNodeId, setNewTenantNodeId] = useState('vps-hub-cybertronia');
  const [newTenantPillars, setNewTenantPillars] = useState<CartridgeId[]>([
    'pillar-icm',
    'pillar-excalibur',
    'pillar-vault',
  ]);

  // Mount Repo Form
  const [repoName, setRepoName] = useState('');
  const [repoSlug, setRepoSlug] = useState('');
  const [repoOrigin, setRepoOrigin] = useState<WorldTreeRepoOrigin>('open-notebook');
  const [repoBranch, setRepoBranch] = useState('main');
  const [repoDesc, setRepoDesc] = useState('');
  const [repoUrl, setRepoUrl] = useState('');

  // Add Source Form
  const [srcTitle, setSrcTitle] = useState('');
  const [srcPath, setSrcPath] = useState('');
  const [srcKind, setSrcKind] = useState<'markdown' | 'notebook' | 'manifest' | 'source'>('notebook');
  const [srcContent, setSrcContent] = useState('');

  // Branch Form
  const [branchDraft, setBranchDraft] = useState('');

  // Gemini NotebookLM Synthesis Workbench
  const [synthMode, setSynthMode] = useState<SynthesisMode>('study_guide');
  const [synthPrompt, setSynthPrompt] = useState('');
  const [synthBusy, setSynthBusy] = useState(false);
  const [synthResult, setSynthResult] = useState<{
    model: string;
    mode: string;
    output: string;
    sourcesUsed: Array<{ id: string; path: string; repoSlug: string }>;
  } | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const buildHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  }, [sovereignSession]);

  const fetchWorldTreeState = useCallback(
    async (tenantId: string, nodeId?: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (tenantId) params.set('tenantId', tenantId);
        if (nodeId) params.set('nodeId', nodeId);
        const res = await fetch(`/api/worldtree-brain/state?${params.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as WorldTreeCloudBrainPayload;
        setPayload(data);
        setSelectedTenantId(data.activeTenant.id);
        setSelectedNodeId(data.activeNodeHost.nodeId);
        setMirrorUsed(false);
        try {
          localStorage.setItem(
            `${LOCAL_MIRROR_PREFIX}${data.activeNodeHost.nodeId}::${data.activeTenant.id}`,
            JSON.stringify(data),
          );
        } catch {
          // ignore storage limits
        }
      } catch {
        // Offline local-node mirror fallback
        const key = `${LOCAL_MIRROR_PREFIX}${nodeId || selectedNodeId || 'vps-hub-cybertronia'}::${tenantId}`;
        try {
          const cached = localStorage.getItem(key);
          if (cached) {
            setPayload(JSON.parse(cached) as WorldTreeCloudBrainPayload);
            setMirrorUsed(true);
          }
        } catch {
          // ignore
        }
      } finally {
        setLoading(false);
      }
    },
    [selectedNodeId],
  );

  useEffect(() => {
    void fetchWorldTreeState(selectedTenantId, selectedNodeId || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const activeTenant = payload?.activeTenant ?? null;
  const activeNodeHost = payload?.activeNodeHost ?? null;
  const effectiveAirGapped = payload?.effectiveAirGapped ?? false;

  const activeLevel: WorldTreeLevelNode | null = useMemo(() => {
    if (!activeTenant) return null;
    return activeTenant.levels.find((l) => l.levelId === selectedLevelId) ?? activeTenant.levels[0] ?? null;
  }, [activeTenant, selectedLevelId]);

  const activeRepo = useMemo(() => {
    if (!activeLevel) return null;
    return activeLevel.repositories.find((r) => r.id === selectedRepoId) ?? activeLevel.repositories[0] ?? null;
  }, [activeLevel, selectedRepoId]);

  const activeFile = useMemo(() => {
    if (!activeRepo) return null;
    return activeRepo.files.find((f) => f.id === selectedFileId) ?? activeRepo.files[0] ?? null;
  }, [activeRepo, selectedFileId]);

  const levelFiles = useMemo(() => {
    if (!activeLevel) return [];
    return activeLevel.repositories.flatMap((r) =>
      r.files.map((f) => ({ ...f, repoSlug: r.slug, branch: r.branch })),
    );
  }, [activeLevel]);

  const pillarCartridges = useMemo(
    () => snapshot.cartridges.filter((c) => c.kind === 'pillar'),
    [snapshot.cartridges],
  );

  const boundCartridges = useMemo(() => {
    if (!activeLevel) return [];
    return activeLevel.boundCartridgeIds
      .map((id) => snapshot.cartridges.find((c) => c.id === id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [activeLevel, snapshot.cartridges]);

  const handleSelectTenant = async (nextTenantId: string) => {
    setNotice(null);
    setSynthResult(null);
    setCheckedSourceIds([]);
    await fetchWorldTreeState(nextTenantId, undefined);
  };

  const handleSelectNodeHost = async (nextNodeId: string) => {
    setNotice(null);
    await fetchWorldTreeState(selectedTenantId, nextNodeId);
  };

  const handleForgeTenant = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTenantName.trim()) return;
    setBusyAction('forge_tenant');
    setNotice(null);
    try {
      const res = await fetch('/api/worldtree-brain/tenants', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          name: newTenantName.trim(),
          organization: newTenantOrg.trim() || newTenantName.trim(),
          isolationPolicy: newTenantPolicy,
          primaryNodeId: newTenantNodeId,
          ramQuotaMb: newTenantRam,
          entitledCartridgeIds: newTenantPillars,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          tone: 'warn',
          text: data.error || 'Could not provision World Tree tenant.',
          stepUp: Boolean(data.stepUpRequired),
        });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setSelectedTenantId(data.activeTenant.id);
      setSelectedNodeId(data.activeNodeHost.nodeId);
      setNewTenantName('');
      setNewTenantOrg('');
      setShowTenantDrawer(false);
      setNotice({
        tone: 'ok',
        text: data.receipt?.summary || `Provisioned tenant ${data.activeTenant.name}.`,
      });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchBrain = async (targetBrain: 'open-notebook' | 'notebooklm') => {
    if (!activeTenant || !activeNodeHost) return;
    setBusyAction('brain_switch');
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/brain-switch`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ activeBrain: targetBrain, nodeId: activeNodeHost.nodeId }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Brain switch rejected.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setNotice({
        tone: 'ok',
        text: data.receipt?.summary || `Switched active brain to ${targetBrain}.`,
      });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleLevelCommand = async (
    command: 'sync_level' | 'promote_to_open_notebook' | 'fence_stale_evidence' | 'seal_level' | 'unseal_level',
  ) => {
    if (!activeTenant || !activeLevel || !activeNodeHost) return;
    setBusyAction(`cmd_${command}`);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/levels/${encodeURIComponent(activeLevel.levelId)}/command`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ command, nodeId: activeNodeHost.nodeId }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          tone: 'warn',
          text: data.error || `Command ${command} rejected.`,
          stepUp: Boolean(data.stepUpRequired),
        });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setNotice({
        tone: 'ok',
        text: data.summary || data.receipt?.summary || `Executed ${command}.`,
      });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleMountRepo = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !activeLevel || !activeNodeHost || !repoName.trim()) return;
    setBusyAction('mount_repo');
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            levelId: activeLevel.levelId,
            name: repoName.trim(),
            slug: repoSlug.trim() || undefined,
            origin: repoOrigin,
            branch: repoBranch.trim() || 'main',
            description: repoDesc.trim() || undefined,
            sourceUrl: repoUrl.trim() || undefined,
            nodeId: activeNodeHost.nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          tone: 'warn',
          text: data.error || 'Unable to mount repository.',
          stepUp: Boolean(data.stepUpRequired),
        });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      if (data.repo?.id) setSelectedRepoId(data.repo.id);
      setRepoName('');
      setRepoSlug('');
      setRepoDesc('');
      setRepoUrl('');
      setShowMountRepoDrawer(false);
      setNotice({ tone: 'ok', text: data.receipt?.summary || 'Repository mounted.' });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSwitchOrCreateBranch = async (branchName: string) => {
    if (!activeTenant || !activeRepo || !activeNodeHost || !branchName.trim()) return;
    setBusyAction('branch');
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(activeRepo.id)}/branch`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ branch: branchName.trim(), nodeId: activeNodeHost.nodeId }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Branch update failed.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setBranchDraft('');
      setShowBranchInput(false);
      setNotice({ tone: 'ok', text: data.receipt?.summary || `Checked out ${branchName}.` });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddSource = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTenant || !activeRepo || !activeNodeHost || !srcTitle.trim() || !srcContent.trim()) return;
    setBusyAction('add_source');
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/tenants/${encodeURIComponent(activeTenant.id)}/repos/${encodeURIComponent(activeRepo.id)}/sources`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            title: srcTitle.trim(),
            path: srcPath.trim() || undefined,
            kind: srcKind,
            content: srcContent.trim(),
            nodeId: activeNodeHost.nodeId,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Failed to commit source.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      if (data.file?.id) setSelectedFileId(data.file.id);
      setSrcTitle('');
      setSrcPath('');
      setSrcContent('');
      setShowAddSourceDrawer(false);
      setNotice({ tone: 'ok', text: data.receipt?.summary || 'Source committed to branch.' });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleReplicateNode = async () => {
    if (!activeTenant || !activeNodeHost) return;
    setBusyAction('replicate');
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/nodes/${encodeURIComponent(activeNodeHost.nodeId)}/replicate`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ tenantId: activeTenant.id }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Replication failed.' });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      try {
        localStorage.setItem(
          `${LOCAL_MIRROR_PREFIX}${activeNodeHost.nodeId}::${activeTenant.id}`,
          JSON.stringify(data),
        );
      } catch {
        // ignore
      }
      setNotice({ tone: 'ok', text: data.receipt?.summary || 'Tenant replicated to local node.' });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateNodeHostStatus = async (nextStatus: 'HOSTING' | 'STANDBY' | 'AIR_GAPPED') => {
    if (!activeTenant || !activeNodeHost) return;
    setBusyAction(`host_${nextStatus}`);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/nodes/${encodeURIComponent(activeNodeHost.nodeId)}/host`,
        {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({ hostStatus: nextStatus, tenantId: activeTenant.id }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          tone: 'warn',
          text: data.error || 'Node local host update denied.',
          stepUp: Boolean(data.stepUpRequired),
        });
        return;
      }
      setPayload(data as WorldTreeCloudBrainPayload);
      setNotice({
        tone: 'ok',
        text: data.receipt?.summary || `Node host set to ${nextStatus}.`,
      });
      await onRefresh();
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportNodeBundle = async () => {
    if (!activeTenant || !activeNodeHost) return;
    setBusyAction('export_bundle');
    setNotice(null);
    try {
      const res = await fetch(
        `/api/worldtree-brain/nodes/${encodeURIComponent(activeNodeHost.nodeId)}/bundle?tenantId=${encodeURIComponent(activeTenant.id)}`,
      );
      const bundle = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: bundle.error || 'Bundle export failed.' });
        return;
      }
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `worldtree-${activeNodeHost.nodeId}-${activeTenant.slug}.bundle.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice({
        tone: 'ok',
        text: `Exported standalone local-node World Tree bundle (SHA-256 ${String(bundle.sha256 || '').slice(0, 12)}…) for ${activeNodeHost.nodeName}.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunSynthesis = async () => {
    if (!activeTenant || !activeLevel || !activeNodeHost) return;
    setSynthBusy(true);
    setNotice(null);
    setAudioUrl(null);
    try {
      const res = await fetch('/api/worldtree-brain/synthesize', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          tenantId: activeTenant.id,
          nodeId: activeNodeHost.nodeId,
          levelId: activeLevel.levelId,
          mode: synthMode,
          prompt: synthPrompt.trim(),
          sourceIds: checkedSourceIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Synthesis failed.' });
        return;
      }
      setSynthResult({
        model: data.model,
        mode: data.mode,
        output: data.output,
        sourcesUsed: data.sourcesUsed || [],
      });
      setNotice({
        tone: 'ok',
        text: `Synthesized ${synthMode.replace('_', ' ')} via ${data.model} from ${data.sourcesUsed?.length ?? 0} sources.`,
      });
      await onRefresh();
    } finally {
      setSynthBusy(false);
    }
  };

  const handleGenerateAudioBriefing = async () => {
    if (!synthResult?.output) return;
    setAudioBusy(true);
    setNotice(null);
    try {
      const lines = synthResult.output
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.includes(':'))
        .slice(0, 8)
        .map((line) => {
          const idx = line.indexOf(':');
          const speaker = line.slice(0, idx).trim();
          const text = line.slice(idx + 1).trim();
          return {
            speaker: speaker.toLowerCase().includes('anya') ? 'Anya' : 'Merlin',
            text,
          };
        })
        .filter((t) => t.text.length > 0);

      if (lines.length === 0) {
        setNotice({ tone: 'warn', text: 'Run Audio Overview Script mode first to generate dual-host lines.' });
        return;
      }

      const res = await fetch('/api/voice/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turns: lines,
          speakers: [
            { speaker: 'Merlin', voiceName: 'Charon' },
            { speaker: 'Anya', voiceName: 'Aoede' },
          ],
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setNotice({ tone: 'warn', text: errData.error || 'Audio briefing TTS failed.' });
        return;
      }
      const data = await res.json();
      if (data.audioBase64) {
        const bin = atob(data.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        setAudioUrl(URL.createObjectURL(blob));
        setNotice({ tone: 'ok', text: 'Dual-host Audio Overview ready for playback.' });
      }
    } finally {
      setAudioBusy(false);
    }
  };

  if (loading && !payload) {
    return (
      <div className="border border-white/10 bg-[#0d1219] p-8 flex items-center gap-3 text-sm text-neutral-300">
        <Loader2 className="w-4 h-4 animate-spin text-[#d4af37]" />
        Loading Multi-Tenant World Tree Cloud-Brain &amp; Local Node Hosts…
      </div>
    );
  }

  if (!payload || !activeTenant || !activeNodeHost || !activeLevel) {
    return (
      <div className="border border-rose-500/30 bg-rose-950/20 p-6 text-sm text-rose-200 space-y-3">
        <div>World Tree Cloud-Brain state is currently unavailable.</div>
        <button
          type="button"
          onClick={() => void fetchWorldTreeState(selectedTenantId, selectedNodeId || undefined)}
          className="px-3.5 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-white cursor-pointer"
        >
          Retry Sync
        </button>
      </div>
    );
  }

  const hostStatusInfo = formatHostStatus(activeNodeHost.hostStatus);
  const replicatedEpoch = activeNodeHost.replicatedEpochs[activeTenant.id];
  const isTenantHostedOnNode = activeNodeHost.hostedTenantIds.includes(activeTenant.id);

  return (
    <div className="space-y-6">
      {/* Top Bar: Tenant Switcher + Per-Node Local Hosting Control Strip */}
      <section className="border border-white/10 bg-[#0d1219] divide-y divide-white/10">
        <div className="p-4 lg:p-5 flex flex-wrap items-center justify-between gap-4">
          {/* Tenant Selector Zone */}
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-[#d4af37]">
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Tenant</span>
            </div>
            <select
              aria-label="Active World Tree Tenant"
              value={activeTenant.id}
              onChange={(e) => void handleSelectTenant(e.target.value)}
              className="bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
            >
              {payload.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.slug})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-neutral-400 tabular-nums">
              <span
                className={
                  activeTenant.isolationPolicy === 'AIR_GAPPED'
                    ? 'text-amber-300'
                    : activeTenant.isolationPolicy === 'STRICT_LOCAL'
                      ? 'text-emerald-400'
                      : 'text-sky-300'
                }
              >
                {activeTenant.isolationPolicy.replace('_', ' ')}
              </span>
              <span aria-hidden="true">·</span>
              <span>Quota {activeTenant.ramQuotaMb} MB</span>
              <span aria-hidden="true">·</span>
              <span>Epoch {activeTenant.authorityEpoch}</span>
              <span aria-hidden="true">·</span>
              <span>{activeTenant.repoCount} Repos</span>
            </div>
            <button
              type="button"
              onClick={() => setShowTenantDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#d4af37] hover:bg-[#d4af37]/20 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Tenant
            </button>
          </div>

          {/* Per-Node Local Host Zone with Tenant Boundary Isolation Filter */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
              <HardDrive className="w-4 h-4 shrink-0" />
              <span>Local Host Node</span>
            </div>
            {(() => {
              const inBoundaryHosts = payload.nodeHosts.filter((nh) =>
                nh.hostedTenantIds.includes(activeTenant.id),
              );
              const visibleHosts =
                isolateNodesToTenant && inBoundaryHosts.length > 0
                  ? inBoundaryHosts.some((nh) => nh.nodeId === activeNodeHost.nodeId)
                    ? inBoundaryHosts
                    : [activeNodeHost, ...inBoundaryHosts]
                  : payload.nodeHosts;
              return (
                <>
                  <select
                    aria-label="Target Local Host Node"
                    value={activeNodeHost.nodeId}
                    onChange={(e) => void handleSelectNodeHost(e.target.value)}
                    className="bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-emerald-400 cursor-pointer"
                  >
                    {visibleHosts.map((nh) => {
                      const member = nh.hostedTenantIds.includes(activeTenant.id);
                      return (
                        <option key={nh.nodeId} value={nh.nodeId}>
                          {nh.nodeName} ({nh.nodeIp}:{nh.localPort}){member ? '' : ' [External]'}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={() => setIsolateNodesToTenant((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                      isolateNodesToTenant
                        ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-300'
                        : 'border-white/15 bg-[#080b10] text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Lock className="w-3 h-3 shrink-0" />
                    {isolateNodesToTenant
                      ? `Isolated (${inBoundaryHosts.length}/${payload.nodeHosts.length})`
                      : `All Nodes (${payload.nodeHosts.length})`}
                  </button>
                </>
              );
            })()}
            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
              <span className={hostStatusInfo.cls}>{hostStatusInfo.label}</span>
              <span className="text-neutral-600">·</span>
              <span className="text-neutral-300">{activeNodeHost.localEndpoint}</span>
            </div>
          </div>
        </div>

        {/* Local Node Hosting Action Strip */}
        <div className="px-4 lg:px-5 py-3 bg-[#0a0e15] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-neutral-400 tabular-nums">
            <span>
              Replica:{' '}
              <strong className={isTenantHostedOnNode ? 'text-emerald-400' : 'text-amber-300'}>
                {isTenantHostedOnNode
                  ? `Hosted (Epoch ${replicatedEpoch ?? activeTenant.authorityEpoch})`
                  : 'Not Yet Replicated on Node'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Sync: {activeNodeHost.syncMode.replace(/_/g, ' ')}</span>
            <span aria-hidden="true">·</span>
            <span>Local Store: {activeNodeHost.storageUsedMb} MB</span>
            <span aria-hidden="true">·</span>
            <span>Hosted Tenants: {activeNodeHost.hostedTenantIds.length}</span>
            {mirrorUsed && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 inline-flex items-center gap-1">
                  <WifiOff className="w-3 h-3" /> Offline Local Mirror
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleReplicateNode()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#192334] text-white border border-white/15 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${busyAction === 'replicate' ? 'animate-spin' : ''}`} />
              Replicate to Node
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                void handleUpdateNodeHostStatus(
                  activeNodeHost.hostStatus === 'AIR_GAPPED' ? 'HOSTING' : 'AIR_GAPPED',
                )
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                activeNodeHost.hostStatus === 'AIR_GAPPED'
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-white/15 bg-[#121924] text-neutral-200 hover:border-amber-400/40'
              }`}
            >
              {activeNodeHost.hostStatus === 'AIR_GAPPED' ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Exit Air-Gap
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                  Air-Gap Node
                </>
              )}
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleExportNodeBundle()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#192334] text-neutral-100 border border-white/15 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#d4af37]" />
              Export Local Bundle
            </button>
          </div>
        </div>

        {/* Inline Forge New Tenant Drawer */}
        {showTenantDrawer && (
          <form onSubmit={handleForgeTenant} className="p-5 bg-[#080b10] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Forge Isolated World Tree Tenant</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Provisions a clean 7-level World Tree (L1–L7) with isolated repositories and local node host binding. Requires Excalibur Bio-Auth lease.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTenantDrawer(false)}
                className="text-xs text-neutral-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-neutral-400">Tenant Name</span>
                <input
                  type="text"
                  required
                  value={newTenantName}
                  onChange={(e) => setNewTenantName(e.target.value)}
                  placeholder="Acme Research Lab"
                  className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-neutral-400">Organization</span>
                <input
                  type="text"
                  value={newTenantOrg}
                  onChange={(e) => setNewTenantOrg(e.target.value)}
                  placeholder="Acme Corp"
                  className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-neutral-400">Isolation Policy</span>
                <select
                  value={newTenantPolicy}
                  onChange={(e) => setNewTenantPolicy(e.target.value as WorldTreeIsolationPolicy)}
                  className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="HYBRID_NOTEBOOKLM">Hybrid Twin-Brain</option>
                  <option value="STRICT_LOCAL">Strict Local First</option>
                  <option value="AIR_GAPPED">Air-Gapped Local Only</option>
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-neutral-400">Primary Local Host Node</span>
                <select
                  value={newTenantNodeId}
                  onChange={(e) => setNewTenantNodeId(e.target.value)}
                  className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                >
                  {payload.nodeHosts.map((nh) => (
                    <option key={nh.nodeId} value={nh.nodeId}>
                      {nh.nodeName} (:{nh.localPort})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-neutral-400">RAM Quota (MB)</span>
                <input
                  type="number"
                  min={128}
                  max={2048}
                  step={64}
                  value={newTenantRam}
                  onChange={(e) => setNewTenantRam(Number(e.target.value))}
                  className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono tabular-nums focus:outline-none focus:border-[#d4af37]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-neutral-400">Entitled Pillar Cartridges:</span>
                {pillarCartridges.map((pc) => {
                  const checked = Boolean(pc.pinned) || newTenantPillars.includes(pc.id);
                  return (
                    <label
                      key={pc.id}
                      className="inline-flex items-center gap-1.5 text-neutral-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={Boolean(pc.pinned)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewTenantPillars((prev) => Array.from(new Set([...prev, pc.id])));
                          } else {
                            setNewTenantPillars((prev) => prev.filter((id) => id !== pc.id));
                          }
                        }}
                        className="accent-[#d4af37]"
                      />
                      <span>
                        {pc.slotCode} {pc.name}
                      </span>
                    </label>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={busyAction === 'forge_tenant'}
                className="px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'forge_tenant' ? 'Provisioning…' : 'Provision Tenant'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Notice / Excalibur Step-Up Banner */}
      {notice && (
        <div
          className={`px-4 py-3 border text-xs flex flex-wrap items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-950/25 text-emerald-200'
              : 'border-amber-500/40 bg-amber-950/25 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.tone === 'ok' ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {notice.stepUp && onSwitchToAuthority && (
              <button
                type="button"
                onClick={onSwitchToAuthority}
                className="px-3 py-1.5 text-xs font-semibold bg-[#d4af37] text-[#080b10] hover:bg-[#e1be4d] cursor-pointer whitespace-nowrap"
              >
                Step-Up in Excalibur Gate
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

      {/* Main Split: 7-Level Interactive World Tree Spine (Left) + Level Repository Interface (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Interactive 7-Level World Tree Topology Spine */}
        <aside className="xl:col-span-4 border border-white/10 bg-[#0d1219] overflow-hidden">
          {/* Twin-Brain Architectural Conduit Header */}
          <div className="px-4 py-3.5 border-b border-white/10 bg-[#0a0e15] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-white">
                7-Level World Tree Spine
              </h2>
              <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                {activeTenant.sourceCount} Sources
              </span>
            </div>

            {/* Clean SVG Twin-Brain Architecture Schematic */}
            <svg
              viewBox="0 0 320 42"
              className="w-full h-10"
              aria-label="Twin-Brain World Tree Conduits linking Gemini NotebookLM and Open-Notebooks"
            >
              <line
                x1="78"
                y1="21"
                x2="160"
                y2="21"
                stroke={effectiveAirGapped ? '#475569' : '#38bdf8'}
                strokeWidth="1.5"
                strokeDasharray={effectiveAirGapped ? '3 3' : undefined}
              />
              <line x1="160" y1="21" x2="242" y2="21" stroke="#10b981" strokeWidth="1.5" />
              <line x1="160" y1="21" x2="160" y2="40" stroke="#d4af37" strokeWidth="1.5" />
              <rect
                x="4"
                y="7"
                width="104"
                height="28"
                fill="#080b10"
                stroke={activeTenant.activeBrain === 'notebooklm' && !effectiveAirGapped ? '#38bdf8' : '#334155'}
                strokeWidth="1"
              />
              <text x="56" y="19" textAnchor="middle" fill="#38bdf8" fontSize="8" fontFamily="monospace">
                MIND 1 · NOTEBOOKLM
              </text>
              <text x="56" y="29" textAnchor="middle" fill="#94a3b8" fontSize="7" fontFamily="monospace">
                {effectiveAirGapped ? 'AIR-GAPPED' : 'AUTHORITY: FALSE'}
              </text>

              <circle cx="160" cy="21" r="7" fill="#0d1219" stroke="#d4af37" strokeWidth="1.5" />
              <circle cx="160" cy="21" r="2.5" fill="#d4af37" />

              <rect
                x="212"
                y="7"
                width="104"
                height="28"
                fill="#080b10"
                stroke={activeTenant.activeBrain === 'open-notebook' ? '#10b981' : '#334155'}
                strokeWidth="1"
              />
              <text x="264" y="19" textAnchor="middle" fill="#10b981" fontSize="8" fontFamily="monospace">
                MIND 2 · OPEN-NB
              </text>
              <text x="264" y="29" textAnchor="middle" fill="#94a3b8" fontSize="7" fontFamily="monospace">
                LOCAL SOVEREIGN
              </text>
            </svg>
          </div>

          {/* Interactive L7 -> L1 Clickable Strata */}
          <div className="divide-y divide-white/10" role="tablist" aria-label="World Tree Interactive Levels">
            {activeTenant.levels.map((lvl) => {
              const isSelected = lvl.levelId === activeLevel.levelId;
              const lockMeta = formatLockLabel(lvl.lockState);
              const fileTotal = lvl.repositories.reduce((sum, r) => sum + r.files.length, 0);
              return (
                <button
                  key={lvl.levelId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSelectedLevelId(lvl.levelId);
                    setSelectedRepoId(lvl.repositories[0]?.id ?? '');
                    setSelectedFileId(lvl.repositories[0]?.files[0]?.id ?? '');
                    setCheckedSourceIds([]);
                    setSynthResult(null);
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#121924] text-white'
                      : 'bg-[#0d1219] text-neutral-300 hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isSelected ? 'text-[#d4af37]' : 'text-neutral-400'
                        }`}
                      >
                        {lvl.levelId}
                      </span>
                      <span className="text-xs font-medium truncate text-white">{lvl.name}</span>
                    </div>
                    <span className={`text-[11px] font-mono shrink-0 ${lockMeta.cls}`}>
                      {lockMeta.label}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-neutral-500 tabular-nums">
                    <span>{lvl.stratum}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lvl.mind}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lvl.repositories.length} repos / {fileTotal} files</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT: Active Level Repository & Cloud-Brain Workbench */}
        <section className="xl:col-span-8 space-y-5 min-w-0">
          {/* Active Level Command Header & Bound Pillar Cartridges */}
          <div className="border border-white/10 bg-[#0d1219] divide-y divide-white/10">
            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-neutral-400">
                    <span className="text-[#d4af37] font-semibold">{activeLevel.levelId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeLevel.stratum} Stratum</span>
                    <span aria-hidden="true">·</span>
                    <span>Guardian: {activeLevel.guardianKnight}</span>
                    <span aria-hidden="true">·</span>
                    <span className={formatLockLabel(activeLevel.lockState).cls}>
                      {formatLockLabel(activeLevel.lockState).label}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">
                    {activeLevel.name}
                  </h3>
                  <p className="text-xs text-neutral-400">{activeLevel.subtitle}</p>
                </div>

                {/* Active Brain Segmented Toggle */}
                <div className="flex items-center gap-1 p-1 bg-[#080b10] border border-white/10 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSwitchBrain('open-notebook')}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      activeTenant.activeBrain === 'open-notebook'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-neutral-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Open-Notebooks
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null || effectiveAirGapped}
                    onClick={() => void handleSwitchBrain('notebooklm')}
                    title={
                      effectiveAirGapped
                        ? 'Blocked while Air-Gapped Local Mode is active'
                        : 'Route cognition to Gemini NotebookLM'
                    }
                    className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      activeTenant.activeBrain === 'notebooklm' && !effectiveAirGapped
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                        : 'text-neutral-400 hover:text-white border border-transparent'
                    }`}
                  >
                    Gemini NotebookLM
                  </button>
                </div>
              </div>

              {/* Excalibur Level Command Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleLevelCommand('sync_level')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#192334] text-white border border-white/15 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
                    Sync Level
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleLevelCommand('promote_to_open_notebook')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#192334] text-white border border-white/15 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-sky-300" />
                    Promote to Open-Notebooks
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleLevelCommand('fence_stale_evidence')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#192334] text-white border border-white/15 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-300" />
                    Fence Stale
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void handleLevelCommand(
                        activeLevel.lockState === 'EXCALIBUR_SEALED' ? 'unseal_level' : 'seal_level',
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      activeLevel.lockState === 'EXCALIBUR_SEALED'
                        ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37] hover:bg-[#d4af37]/25'
                        : 'border-rose-500/40 bg-rose-950/30 text-rose-200 hover:bg-rose-950/50'
                    }`}
                  >
                    {activeLevel.lockState === 'EXCALIBUR_SEALED' ? (
                      <>
                        <Unlock className="w-3.5 h-3.5" />
                        Unseal {activeLevel.levelId}
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Excalibur Seal {activeLevel.levelId}
                      </>
                    )}
                  </button>
                </div>

                <div className="text-[11px] font-mono text-neutral-400">
                  {sovereignSession ? (
                    <span className="text-emerald-400">
                      Excalibur Lease Active · {sovereignSession.operator}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <span>Excalibur Sealed</span>
                      {onSwitchToAuthority && (
                        <button
                          type="button"
                          onClick={onSwitchToAuthority}
                          className="text-[#d4af37] hover:underline cursor-pointer"
                        >
                          {inExcalibur ? 'Bio-Auth Gate →' : 'Open Excalibur →'}
                        </button>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Bound Pillar Cartridges Strip */}
            <div className="px-5 py-3 bg-[#0a0e15] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-mono text-neutral-400">
                  <Layers className="w-3.5 h-3.5 text-[#d4af37]" />
                  Bound Cartridges:
                </span>
                {boundCartridges.map((cart) => (
                  <div
                    key={cart.id}
                    className="inline-flex items-center gap-2 font-mono text-xs text-neutral-200"
                  >
                    <span className="text-[#d4af37]">{cart.slotCode || cart.code}</span>
                    <span>{cart.name}</span>
                    <span
                      className={
                        cart.status === 'ACTIVE' ? 'text-emerald-400' : 'text-neutral-500'
                      }
                    >
                      ({cart.pinned ? 'Pinned' : cart.status === 'ACTIVE' ? 'Mounted' : 'Standby'})
                    </span>
                    {onNavigateView && cart.targetView && cart.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => onNavigateView(cart.targetView!)}
                        className="text-sky-300 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        Open
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Git / Repository Browser & Source Inspector */}
          <div className="border border-white/10 bg-[#0d1219] divide-y divide-white/10">
            <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-[#0a0e15]">
              <div className="flex flex-wrap items-center gap-2">
                {activeLevel.repositories.map((repo) => {
                  const isCurrent = repo.id === activeRepo?.id;
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      onClick={() => {
                        setSelectedRepoId(repo.id);
                        setSelectedFileId(repo.files[0]?.id ?? '');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                        isCurrent
                          ? 'bg-[#121924] text-white border-[#d4af37]/50'
                          : 'bg-[#080b10] text-neutral-400 border-white/10 hover:text-white'
                      }`}
                    >
                      <FolderGit2 className="w-3.5 h-3.5 text-[#d4af37]" />
                      {repo.slug}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowMountRepoDrawer((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] hover:bg-[#192334] text-white whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                Mount Repository
              </button>
            </div>

            {/* Inline Mount Repository Form */}
            {showMountRepoDrawer && (
              <form onSubmit={handleMountRepo} className="p-4 bg-[#080b10] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Mount Repository onto {activeLevel.levelId} ({activeTenant.name})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMountRepoDrawer(false)}
                    className="text-xs text-neutral-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value)}
                    placeholder="Repository name"
                    className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  />
                  <input
                    type="text"
                    value={repoSlug}
                    onChange={(e) => setRepoSlug(e.target.value)}
                    placeholder="org/repo-slug (optional)"
                    className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                  <select
                    value={repoOrigin}
                    onChange={(e) => setRepoOrigin(e.target.value as WorldTreeRepoOrigin)}
                    className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="open-notebook">Open-Notebook (Mind 2)</option>
                    <option value="notebooklm">Gemini NotebookLM (Mind 1)</option>
                    <option value="github">GitHub Repository</option>
                    <option value="local-icm">Local ICM Context Shelf</option>
                  </select>
                  <input
                    type="text"
                    value={repoBranch}
                    onChange={(e) => setRepoBranch(e.target.value)}
                    placeholder="Branch (main)"
                    className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={repoDesc}
                    onChange={(e) => setRepoDesc(e.target.value)}
                    placeholder="Short repository description"
                    className="sm:col-span-2 bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  />
                  <input
                    type="url"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="Source URL (optional)"
                    className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busyAction === 'mount_repo'}
                    className="px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-50"
                  >
                    Mount to {activeLevel.levelId}
                  </button>
                </div>
              </form>
            )}

            {activeRepo ? (
              <div className="divide-y divide-white/10">
                {/* Repo Metadata & Branch Toolbar */}
                <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-white">{activeRepo.name}</div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono text-neutral-400 tabular-nums">
                      <span>{activeRepo.origin}</span>
                      <span aria-hidden="true">·</span>
                      <span>commit {activeRepo.commitHash}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-400">{activeRepo.syncState}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{activeRepo.notebookRef}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5 bg-[#080b10] border border-white/15 px-2.5 py-1 text-xs font-mono">
                      <GitBranch className="w-3.5 h-3.5 text-[#d4af37]" />
                      <select
                        aria-label="Active Git Branch"
                        value={activeRepo.branch}
                        onChange={(e) => void handleSwitchOrCreateBranch(e.target.value)}
                        className="bg-transparent text-white focus:outline-none cursor-pointer"
                      >
                        {activeRepo.branches.map((br) => (
                          <option key={br} value={br} className="bg-[#080b10]">
                            {br}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBranchInput((v) => !v)}
                      className="px-2.5 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] text-neutral-200 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      New Branch
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddSourceDrawer((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#d4af37] hover:bg-[#d4af37]/20 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Source
                    </button>
                  </div>
                </div>

                {showBranchInput && (
                  <div className="px-4 py-3 bg-[#080b10] flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={branchDraft}
                      onChange={(e) => setBranchDraft(e.target.value)}
                      placeholder="feature/notebook-research"
                      className="flex-1 min-w-[200px] bg-[#0d1219] border border-white/15 px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSwitchOrCreateBranch(branchDraft)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                    >
                      Create &amp; Checkout
                    </button>
                  </div>
                )}

                {showAddSourceDrawer && (
                  <form onSubmit={handleAddSource} className="p-4 bg-[#080b10] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">
                        Commit New Source / Open-Notebook Note to {activeRepo.slug}@{activeRepo.branch}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddSourceDrawer(false)}
                        className="text-xs text-neutral-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        value={srcTitle}
                        onChange={(e) => setSrcTitle(e.target.value)}
                        placeholder="Document title"
                        className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                      />
                      <input
                        type="text"
                        value={srcPath}
                        onChange={(e) => setSrcPath(e.target.value)}
                        placeholder="sources/spec.md (optional)"
                        className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                      />
                      <select
                        value={srcKind}
                        onChange={(e) =>
                          setSrcKind(e.target.value as 'markdown' | 'notebook' | 'manifest' | 'source')
                        }
                        className="bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                      >
                        <option value="notebook">Open-Notebook Capsule</option>
                        <option value="markdown">Markdown Source</option>
                        <option value="manifest">Policy / Manifest</option>
                        <option value="source">Code / Reference Source</option>
                      </select>
                    </div>
                    <textarea
                      required
                      rows={4}
                      value={srcContent}
                      onChange={(e) => setSrcContent(e.target.value)}
                      placeholder="Write sovereign notes, architecture findings, or source excerpts..."
                      className="w-full bg-[#0d1219] border border-white/15 p-3 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busyAction === 'add_source'}
                        className="px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-50"
                      >
                        Commit to Branch
                      </button>
                    </div>
                  </form>
                )}

                {/* Two-Pane File Tree + Document Viewer */}
                <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-white/10">
                  <div className="md:col-span-5 divide-y divide-white/10 bg-[#0a0e15]">
                    {activeRepo.files.map((file) => {
                      const selected = file.id === activeFile?.id;
                      const isChecked = checkedSourceIds.includes(file.id);
                      return (
                        <div
                          key={file.id}
                          className={`flex items-center gap-2.5 px-3.5 py-2.5 transition-colors ${
                            selected ? 'bg-[#121924]' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Include ${file.path} in NotebookLM synthesis`}
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCheckedSourceIds((prev) => Array.from(new Set([...prev, file.id])));
                              } else {
                                setCheckedSourceIds((prev) => prev.filter((id) => id !== file.id));
                              }
                            }}
                            className="accent-[#d4af37] shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => setSelectedFileId(file.id)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-mono text-white truncate">
                              <FileCode2 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                              <span className="truncate">{file.path}</span>
                            </div>
                            <div className="text-[11px] text-neutral-500 truncate mt-0.5 tabular-nums">
                              {file.title} · {file.sizeBytes} B
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="md:col-span-7 p-4 bg-[#080b10] min-h-[210px]">
                    {activeFile ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                          <div className="text-xs font-mono text-white">{activeFile.path}</div>
                          <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                            {activeFile.kind} · {activeFile.language} · {activeFile.sizeBytes} bytes
                          </div>
                        </div>
                        <pre className="text-xs font-mono text-neutral-200 whitespace-pre-wrap leading-relaxed overflow-x-auto max-h-64">
                          {activeFile.content}
                        </pre>
                      </div>
                    ) : (
                      <div className="text-xs text-neutral-500">Select a file to inspect its contents.</div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 text-xs text-neutral-400">
                No repositories mounted on {activeLevel.levelId} yet. Use Mount Repository above to bind an Open-Notebook or GitHub source.
              </div>
            )}
          </div>

          {/* Open-Notebook ↔ Gemini NotebookLM Synthesis & Audio Overview Workbench */}
          <div className="border border-white/10 bg-[#0d1219] divide-y divide-white/10">
            <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-[#0a0e15]">
              <div>
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#d4af37]" />
                  NotebookLM &amp; Open-Notebook Grounded Synthesis
                </h4>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Synthesize{' '}
                  {checkedSourceIds.length > 0
                    ? `${checkedSourceIds.length} checked sources`
                    : `all ${levelFiles.length} sources on ${activeLevel.levelId}`}{' '}
                  with server-side Gemini (`gemini-4-hydrogen`) or generate a Dual-Host Audio Overview.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#080b10] border border-white/10">
                {(
                  [
                    { id: 'study_guide', label: 'Study Guide' },
                    { id: 'qa', label: 'Cross-Repo Q&A' },
                    { id: 'architecture_brief', label: 'Architecture Brief' },
                    { id: 'audio_overview', label: 'Audio Script' },
                  ] as Array<{ id: SynthesisMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSynthMode(m.id)}
                    className={`px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      synthMode === m.id
                        ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 space-y-3">
              {effectiveAirGapped && (
                <div className="px-3.5 py-2.5 border border-amber-500/35 bg-amber-950/20 text-xs text-amber-200 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Air-Gapped Local Mode is enforced on this tenant/node. External Gemini NotebookLM synthesis is blocked; local Open-Notebooks commits and offline replication remain fully operational.
                  </span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={synthPrompt}
                  onChange={(e) => setSynthPrompt(e.target.value)}
                  placeholder={
                    synthMode === 'qa'
                      ? 'Ask a grounded question across this level’s repositories...'
                      : 'Optional focus directive for Gemini NotebookLM synthesis...'
                  }
                  className="flex-1 bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="button"
                  disabled={synthBusy || effectiveAirGapped}
                  onClick={() => void handleRunSynthesis()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {synthBusy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Synthesizing…
                    </>
                  ) : (
                    <>
                      <Database className="w-3.5 h-3.5" />
                      Run Synthesis
                    </>
                  )}
                </button>
              </div>

              {synthResult && (
                <div className="border border-white/10 bg-[#080b10] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div className="text-xs font-mono text-neutral-400">
                      Model: <span className="text-sky-300">{synthResult.model}</span> · Mode:{' '}
                      <span className="text-white">{synthResult.mode}</span> · Sources:{' '}
                      <span className="tabular-nums">{synthResult.sourcesUsed.length}</span>
                    </div>
                    {synthResult.mode === 'audio_overview' && (
                      <button
                        type="button"
                        disabled={audioBusy}
                        onClick={() => void handleGenerateAudioBriefing()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        {audioBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <AudioLines className="w-3.5 h-3.5" />
                        )}
                        Generate Dual-Host WAV Audio
                      </button>
                    )}
                  </div>
                  {audioUrl && (
                    <audio controls src={audioUrl} className="w-full h-10" />
                  )}
                  <div className="text-xs text-neutral-200 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                    {synthResult.output}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Stratum Recent Audit Trail */}
          <div className="border border-white/10 bg-[#0d1219] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[#d4af37]" />
                Recent {activeLevel.levelId} Stratum Activity ({activeTenant.slug})
              </span>
              <span className="tabular-nums">{activeLevel.recentEvents.length} events</span>
            </div>
            <div className="divide-y divide-white/10 text-xs">
              {activeLevel.recentEvents.slice(0, 4).map((evt) => (
                <div key={evt.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[#d4af37] mr-2">{evt.action}</span>
                    <span className="text-neutral-200">{evt.summary}</span>
                  </div>
                  <div className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
                    {evt.actor} · {evt.nodeId}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
