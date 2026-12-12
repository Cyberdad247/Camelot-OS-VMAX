import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  CheckCircle2,
  GitBranch,
  KeyRound,
  Lock,
  Network,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import type {
  ArtexRetestOutcome,
  ArtexRuleKind,
  ArtexSeverity,
  EcosystemSnapshot,
  SovereignClientSession,
} from '../shared/types.ts';

interface ArtexEnginePanelProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onSwitchToAuthority: () => void;
}

type ArtexSubTab = 'graphs' | 'findings' | 'traffic' | 'brakes';

function severityTone(sev: ArtexSeverity): string {
  switch (sev) {
    case 'critical':
      return 'text-rose-400';
    case 'high':
      return 'text-amber-300';
    case 'medium':
      return 'text-sky-300';
    case 'low':
      return 'text-emerald-300';
    default:
      return 'text-neutral-400';
  }
}

export function ArtexEnginePanel({
  snapshot,
  sovereignSession,
  onRefresh,
  onSwitchToAuthority,
}: ArtexEnginePanelProps) {
  const artex = snapshot.artex;
  const [subTab, setSubTab] = useState<ArtexSubTab>('graphs');
  const [selectedTaskId, setSelectedTaskId] = useState<string>(artex.tasks[0]?.id ?? '');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(
    artex.assetGraph.find((a) => a.id === 'ast_ep_export')?.id ?? artex.assetGraph[0]?.id ?? null,
  );
  const [selectedExpId, setSelectedExpId] = useState<string | null>(
    artex.explorationGraph[0]?.id ?? null,
  );
  const [selectedFindingId, setSelectedFindingId] = useState<string>(artex.findings[0]?.id ?? '');
  const [selectedTrafficId, setSelectedTrafficId] = useState<string>(
    artex.trafficStore[0]?.id ?? '',
  );

  // Forms
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskGoal, setNewTaskGoal] = useState('');
  const [newTaskScope, setNewTaskScope] = useState('api.staging.invisioned.internal');
  const [ruleKind, setRuleKind] = useState<ArtexRuleKind>('argv_prefix');
  const [rulePattern, setRulePattern] = useState('["ffuf"]');
  const [ruleAction, setRuleAction] = useState<'require_approval' | 'deny' | 'allow'>(
    'require_approval',
  );
  const [ruleDesc, setRuleDesc] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'err' | 'auth';
    text: string;
  } | null>(null);

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  const activeTask =
    artex.tasks.find((t) => t.id === selectedTaskId) ?? artex.tasks[0] ?? null;
  const taskExplorationNodes = useMemo(
    () =>
      activeTask
        ? artex.explorationGraph.filter((n) => n.taskId === activeTask.id)
        : artex.explorationGraph,
    [artex.explorationGraph, activeTask],
  );
  const selectedFinding =
    artex.findings.find((f) => f.id === selectedFindingId) ?? artex.findings[0] ?? null;
  const selectedTraffic =
    artex.trafficStore.find((t) => t.id === selectedTrafficId) ?? artex.trafficStore[0] ?? null;

  const testedAssetsCount = artex.assetGraph.filter((a) => a.tested).length;
  const verifiedFindingsCount = artex.findings.filter((f) => f.status === 'verified').length;
  const pendingApprovalCount = artex.pendingApprovals.filter((a) => a.status === 'pending').length;

  const handleStepTask = async (taskId: string) => {
    setBusyId(`step_${taskId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/artex/tasks/${encodeURIComponent(taskId)}/step`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Unable to advance ARTEX planner loop.' });
      } else {
        setNotice({ tone: 'ok', text: data.summary || 'Advanced ARTEX planner round.' });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !newTaskGoal.trim() || !newTaskScope.trim()) return;
    setBusyId('create_task');
    setNotice(null);
    try {
      const res = await fetch('/api/artex/tasks', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          goal: newTaskGoal.trim(),
          targetScope: newTaskScope.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Scope Gate rejected assessment task.' });
      } else {
        setNewTaskTitle('');
        setNewTaskGoal('');
        if (data.task?.id) setSelectedTaskId(data.task.id);
        setNotice({
          tone: 'ok',
          text: `Launched ${data.task?.id} on authorized scope ${data.task?.targetScope}.`,
        });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyFinding = async (
    findingId: string,
    status: 'verified' | 'false_positive' | 'fixed',
  ) => {
    setBusyId(`verify_${findingId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/artex/findings/${encodeURIComponent(findingId)}/verify`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Failed to update finding status.' });
      } else {
        setNotice({ tone: 'ok', text: data.receipt?.summary || `Updated ${findingId}.` });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRetestFinding = async (findingId: string, outcome: ArtexRetestOutcome) => {
    setBusyId(`retest_${findingId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/artex/findings/${encodeURIComponent(findingId)}/retest`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ outcome }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Retest failed.' });
      } else {
        setNotice({
          tone: 'ok',
          text: data.receipt?.summary || `Retester recorded ${outcome} for ${findingId}.`,
        });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReplayTraffic = async (trafficId: string) => {
    setBusyId(`replay_${trafficId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/artex/traffic/${encodeURIComponent(trafficId)}/replay`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Traffic replay failed.' });
      } else {
        setNotice({ tone: 'ok', text: data.receipt?.summary || `Replayed ${trafficId}.` });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDecideApproval = async (approvalId: string, decision: 'approved' | 'denied') => {
    setBusyId(`aprv_${approvalId}`);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/artex/interception/${encodeURIComponent(approvalId)}/decide`,
        {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({ decision }),
        },
      );
      const data = await res.json();
      if (res.status === 403 && data.requiresBioAuth) {
        setNotice({ tone: 'auth', text: data.error });
      } else if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Interception decision failed.' });
      } else {
        setNotice({ tone: 'ok', text: data.receipt?.summary || `Updated ${approvalId}.` });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleBrake = async (
    field: 'scopeGateEnabled' | 'promptInjectionShield',
    nextValue: boolean,
  ) => {
    setBusyId(`brake_${field}`);
    setNotice(null);
    try {
      const res = await fetch('/api/artex/scope-gate', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ [field]: nextValue }),
      });
      const data = await res.json();
      if (res.status === 403 && data.requiresBioAuth) {
        setNotice({ tone: 'auth', text: data.error });
      } else if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Failed to update safety brake.' });
      } else {
        setNotice({ tone: 'ok', text: data.receipt?.summary || 'Updated ARTEX safety brake.' });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleAddRule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rulePattern.trim()) return;
    setBusyId('add_rule');
    setNotice(null);
    try {
      const res = await fetch('/api/artex/rules', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          kind: ruleKind,
          pattern: rulePattern.trim(),
          action: ruleAction,
          description: ruleDesc.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Could not add interception rule.' });
      } else {
        setRulePattern('');
        setRuleDesc('');
        setNotice({ tone: 'ok', text: data.receipt?.summary || 'Interception rule added.' });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Asset Graph Coverage</div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {testedAssetsCount}/{artex.assetGraph.length}
          </div>
          <div className="text-xs text-neutral-500 font-mono">
            {artex.explorationGraph.length} exploration nodes anchored
          </div>
        </div>
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Evidence-Backed Findings</div>
          <div className="text-2xl font-semibold text-[#d4af37] font-mono tabular-nums">
            {verifiedFindingsCount}/{artex.findings.length}
          </div>
          <div className="text-xs text-neutral-500 font-mono">
            Bound to verbatim HTTP quotes
          </div>
        </div>
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">MITM Recording Proxy</div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {artex.trafficStore.length} captures
          </div>
          <div className="text-xs text-neutral-500 font-mono">
            Port :{artex.engineMeta.proxyPort} · Shield {artex.promptInjectionShield ? 'On' : 'Off'}
          </div>
        </div>
        <div className="bg-[#0d1219] border border-white/10 p-4 space-y-1">
          <div className="text-xs text-neutral-400">Autonomy Brakes</div>
          <div className="text-2xl font-semibold text-white font-mono tabular-nums">
            {artex.scopeGateEnabled ? 'Enforced' : 'Waived'}
          </div>
          <div className="text-xs text-neutral-500 font-mono tabular-nums">
            {pendingApprovalCount} held · {artex.interceptionRules.length} rules
          </div>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="ARTEX Pentest Engine Views"
        >
          {(
            [
              { id: 'graphs', label: 'Dual Graphs & Planner', icon: Network },
              {
                id: 'findings',
                label: `Evidence Findings (${artex.findings.length})`,
                icon: ShieldAlert,
              },
              {
                id: 'traffic',
                label: `MITM Traffic (${artex.trafficStore.length})`,
                icon: GitBranch,
              },
              {
                id: 'brakes',
                label: `Interception & Brakes${pendingApprovalCount > 0 ? ` (${pendingApprovalCount})` : ''}`,
                icon: Lock,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#121924] text-white border-[#d4af37]/50'
                    : 'bg-[#0b1017] text-neutral-400 border-white/10 hover:text-white hover:border-white/20'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#d4af37]' : 'text-neutral-500'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="text-xs font-mono text-neutral-500">
          BaaRai/ARTEX · {artex.engineMeta.license} · Excalibur Bio-Auth{' '}
          <span className={sovereignSession ? 'text-emerald-400' : 'text-amber-300'}>
            {sovereignSession ? 'Unlocked' : 'Sealed'}
          </span>
        </div>
      </div>

      {/* Feedback & Bio-Auth Notice */}
      {notice && (
        <div
          className={`p-3.5 border text-xs flex flex-wrap items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200'
              : notice.tone === 'auth'
                ? 'bg-amber-950/25 border-[#d4af37]/40 text-amber-100'
                : 'bg-rose-950/25 border-rose-500/30 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          {notice.tone === 'auth' && (
            <button
              type="button"
              onClick={onSwitchToAuthority}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Unlock Excalibur Bio-Auth
            </button>
          )}
        </div>
      )}

      {/* TAB 1: DUAL GRAPHS & PLANNER LOOP */}
      {subTab === 'graphs' && (
        <div key="artex-graphs" className="animate-tab-fade-enter space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Left Column: Active Task, Planner Loop & Scoped Launch */}
            <div className="xl:col-span-4 space-y-4">
              <div className="bg-[#0d1219] border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Planner & Frontier Loop</h3>
                  {activeTask && (
                    <span className="text-xs font-mono text-[#d4af37] tabular-nums">
                      Round {activeTask.round} · {activeTask.status}
                    </span>
                  )}
                </div>

                {artex.tasks.length > 1 && (
                  <select
                    value={activeTask?.id ?? ''}
                    onChange={(e) => setSelectedTaskId(e.target.value)}
                    aria-label="Select ARTEX assessment task"
                    className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    {artex.tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id} — {t.title} ({t.status})
                      </option>
                    ))}
                  </select>
                )}

                {activeTask && (
                  <div className="space-y-3">
                    <div>
                      <div className="text-sm font-medium text-white">{activeTask.title}</div>
                      <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                        {activeTask.goal}
                      </p>
                      <div className="text-xs font-mono text-neutral-500 mt-1.5">
                        Scope: {activeTask.targetScope}
                      </div>
                    </div>

                    {/* Turn / Token / Noise Budgets */}
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 font-mono text-xs tabular-nums">
                      <div>
                        <div className="text-neutral-500 text-[11px]">Turns</div>
                        <div className="text-white">
                          {activeTask.turnsUsed}/{activeTask.turnBudget}
                        </div>
                      </div>
                      <div>
                        <div className="text-neutral-500 text-[11px]">Tokens</div>
                        <div className="text-white">
                          {Math.round(activeTask.tokensUsed / 1000)}k/
                          {Math.round(activeTask.tokenBudget / 1000)}k
                        </div>
                      </div>
                      <div>
                        <div className="text-neutral-500 text-[11px]">Noise</div>
                        <div className="text-white">
                          {activeTask.noiseLevelRps}/{activeTask.noiseCapRps} rps
                        </div>
                      </div>
                    </div>

                    {/* Retained Todolist */}
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="text-xs font-medium text-neutral-300">
                        Durable Attack-Chain Todolist
                      </div>
                      {activeTask.todolist.map((td) => (
                        <div
                          key={td.id}
                          className="flex items-start gap-2 text-xs text-neutral-300"
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                              td.done ? 'text-emerald-400' : 'text-neutral-600'
                            }`}
                          />
                          <span className={td.done ? 'line-through text-neutral-500' : ''}>
                            {td.step}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={busyId === `step_${activeTask.id}` || activeTask.status === 'proven'}
                      onClick={() => void handleStepTask(activeTask.id)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {activeTask.status === 'proven'
                        ? 'Goal Proven (Task Complete)'
                        : busyId === `step_${activeTask.id}`
                          ? 'Executing Worker Round...'
                          : 'Advance Planner & Worker Round'}
                    </button>
                  </div>
                )}
              </div>

              {/* New Scoped Assessment Form */}
              <form
                onSubmit={handleCreateTask}
                className="bg-[#0d1219] border border-white/10 p-5 space-y-3"
              >
                <div className="text-sm font-semibold text-white">Launch Scoped Assessment</div>
                <p className="text-xs text-neutral-400">
                  Enforces ARTEX Scope Gate against authorized domains ({artex.allowedScopes.join(', ')}).
                </p>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Task title (e.g. Webhook Replay Verification)"
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
                />
                <input
                  type="text"
                  value={newTaskScope}
                  onChange={(e) => setNewTaskScope(e.target.value)}
                  placeholder="Target host (try prod.invisioned.com to test gate)"
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
                />
                <textarea
                  rows={2}
                  value={newTaskGoal}
                  onChange={(e) => setNewTaskGoal(e.target.value)}
                  placeholder="Verification goal to decompose into intents..."
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="submit"
                  disabled={busyId === 'create_task'}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#141d29] hover:bg-[#1c2838] border border-white/15 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                  {busyId === 'create_task' ? 'Checking Scope Gate...' : 'Create Scoped Task'}
                </button>
              </form>
            </div>

            {/* Right Column: Linked Dual Graphs (Asset Graph <-> Exploration Graph) */}
            <div className="xl:col-span-8 bg-[#0d1219] border border-white/10 p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Linked Dual Graphs — Asset Graph & Exploration Graph
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Click any asset or exploration node to highlight shared{' '}
                    <span className="font-mono text-neutral-300">exploration_anchors</span>.
                  </p>
                </div>
                <div className="text-xs font-mono text-neutral-400 tabular-nums">
                  {artex.assetGraph.length} assets · {taskExplorationNodes.length} exploration nodes
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Shared Asset Graph */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-neutral-300 flex items-center justify-between">
                    <span>Shared Asset Graph (What Exists)</span>
                    <span className="font-mono text-[11px] text-neutral-500">root -&gt; endpoint</span>
                  </div>
                  <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                    {artex.assetGraph.map((asset) => {
                      const isSelected = selectedAssetId === asset.id;
                      const linkedBySelectedExp =
                        selectedExpId !== null &&
                        taskExplorationNodes
                          .find((n) => n.id === selectedExpId)
                          ?.anchoredAssetIds.includes(asset.id);
                      const anchorCount = taskExplorationNodes.filter((n) =>
                        n.anchoredAssetIds.includes(asset.id),
                      ).length;

                      return (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => setSelectedAssetId(asset.id)}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#141d2a] text-white'
                              : linkedBySelectedExp
                                ? 'bg-[#d4af37]/10 text-white'
                                : 'hover:bg-white/[0.03] text-neutral-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-medium truncate">
                              {asset.label}
                            </span>
                            <span
                              className={`text-[11px] font-mono shrink-0 ${
                                asset.tested ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {asset.tested ? 'Tested' : 'Queued'}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono mt-0.5">
                            {asset.kind} · {asset.inScope ? 'In Scope' : 'Excluded'} · {anchorCount}{' '}
                            anchor{anchorCount === 1 ? '' : 's'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Per-Task Exploration Graph */}
                <div className="space-y-2">
                  <div className="text-xs font-medium text-neutral-300 flex items-center justify-between">
                    <span>Exploration Graph (What Was Tried)</span>
                    <span className="font-mono text-[11px] text-neutral-500">
                      goal -&gt; intent -&gt; fact -&gt; finding
                    </span>
                  </div>
                  <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                    {taskExplorationNodes.map((node) => {
                      const isSelected = selectedExpId === node.id;
                      const anchoredToSelectedAsset =
                        selectedAssetId !== null && node.anchoredAssetIds.includes(selectedAssetId);

                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => {
                            setSelectedExpId(node.id);
                            if (node.anchoredAssetIds[0]) {
                              setSelectedAssetId(node.anchoredAssetIds[0]);
                            }
                          }}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#141d2a] text-white'
                              : anchoredToSelectedAsset
                                ? 'bg-[#d4af37]/10 text-white'
                                : 'hover:bg-white/[0.03] text-neutral-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium truncate">{node.label}</span>
                            <span
                              className={`text-[11px] font-mono shrink-0 ${
                                node.kind === 'finding'
                                  ? 'text-amber-300'
                                  : node.status === 'done'
                                    ? 'text-emerald-400'
                                    : 'text-sky-300'
                              }`}
                            >
                              {node.kind} · {node.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-400 mt-1 line-clamp-2">
                            {node.detail}
                          </div>
                          <div className="text-[11px] text-neutral-500 font-mono mt-1">
                            {node.workerName ?? 'Frontier Queue'} · anchor:{' '}
                            {node.anchoredAssetIds.join(', ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Recent Activity Feed */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="text-xs font-medium text-neutral-300">
                  Recent Dual-Graph & Gate Activity
                </div>
                <div className="divide-y divide-white/5 text-xs">
                  {artex.activityLog.slice(0, 5).map((entry) => (
                    <div
                      key={entry.id}
                      className="py-2 flex flex-wrap items-baseline justify-between gap-2"
                    >
                      <div className="text-neutral-200">
                        <span className="font-mono text-[#d4af37] mr-2">{entry.actor}</span>
                        <span>{entry.detail}</span>
                      </div>
                      <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EVIDENCE FINDINGS & RETEST LOOP */}
      {subTab === 'findings' && (
        <div key="artex-findings" className="animate-tab-fade-enter grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 bg-[#0d1219] border border-white/10 divide-y divide-white/10">
            <div className="px-4 py-3 text-xs font-medium text-neutral-300 flex items-center justify-between">
              <span>Evidence-Backed Findings</span>
              <span className="font-mono text-neutral-500 tabular-nums">
                {artex.findings.length} recorded
              </span>
            </div>
            {artex.findings.map((finding) => {
              const active = selectedFinding?.id === finding.id;
              return (
                <button
                  key={finding.id}
                  type="button"
                  onClick={() => setSelectedFindingId(finding.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    active ? 'bg-[#141d2a]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className={severityTone(finding.severity)}>
                      {finding.severity.toUpperCase()} · {finding.poeLevel}
                    </span>
                    <span className="text-neutral-400">{finding.status}</span>
                  </div>
                  <div className="text-sm font-medium text-white mt-1">{finding.title}</div>
                  <div className="text-[11px] font-mono text-neutral-500 mt-1">
                    {finding.id} · asset {finding.assetId} · traffic {finding.trafficId}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="xl:col-span-7 bg-[#0d1219] border border-white/10 p-5 space-y-5">
            {selectedFinding ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-neutral-400">
                      <span className={severityTone(selectedFinding.severity)}>
                        {selectedFinding.severity.toUpperCase()}
                      </span>{' '}
                      · {selectedFinding.poeLevel} · Status: {selectedFinding.status}
                    </div>
                    <h3 className="text-base font-semibold text-white">{selectedFinding.title}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === `verify_${selectedFinding.id}`}
                      onClick={() => void handleVerifyFinding(selectedFinding.id, 'verified')}
                      className="px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors cursor-pointer"
                    >
                      Verify Proof
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTrafficId(selectedFinding.trafficId);
                        setSubTab('traffic');
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#141d29] hover:bg-[#1c2838] border border-white/15 transition-colors cursor-pointer"
                    >
                      Inspect {selectedFinding.trafficId}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-neutral-300">
                    Verbatim HTTP Evidence Quote
                  </div>
                  <pre className="p-3 bg-[#080b10] border border-white/10 font-mono text-xs text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                    {selectedFinding.evidenceQuote}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-neutral-300">Remediation Guidance</div>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {selectedFinding.remediation}
                  </p>
                </div>

                {/* Retester Agent Loop */}
                <div className="pt-4 border-t border-white/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Dedicated Retester Agent Loop
                      </div>
                      <p className="text-xs text-neutral-400">
                        Replays bound traffic while preserving original proof receipts.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        ['Still reproducible', 'Fixed', 'Cannot confirm'] as ArtexRetestOutcome[]
                      ).map((outcome) => (
                        <button
                          key={outcome}
                          type="button"
                          disabled={busyId === `retest_${selectedFinding.id}`}
                          onClick={() => void handleRetestFinding(selectedFinding.id, outcome)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-200 bg-[#080b10] hover:bg-[#141d2a] border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3 text-[#d4af37]" />
                          {outcome}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedFinding.retestHistory.length === 0 ? (
                    <div className="text-xs text-neutral-500 font-mono">
                      No retest runs recorded yet for {selectedFinding.id}.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                      {selectedFinding.retestHistory.map((rt) => (
                        <div key={rt.id} className="px-3.5 py-2.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <span
                              className={
                                rt.outcome === 'Fixed' ? 'text-emerald-400' : 'text-amber-300'
                              }
                            >
                              {rt.outcome}
                            </span>
                            <span className="text-neutral-500 tabular-nums">
                              {rt.actor} · {new Date(rt.testedAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <div className="text-neutral-300">{rt.note}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="text-xs text-neutral-400">Select a finding to inspect evidence.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MITM TRAFFIC & REPLAY */}
      {subTab === 'traffic' && (
        <div key="artex-traffic" className="animate-tab-fade-enter grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-4 bg-[#0d1219] border border-white/10 divide-y divide-white/10">
            <div className="px-4 py-3 text-xs font-medium text-neutral-300 flex items-center justify-between">
              <span>Captured HTTP Exchanges</span>
              <span className="font-mono text-neutral-500">MITM :{artex.engineMeta.proxyPort}</span>
            </div>
            {artex.trafficStore.map((trf) => {
              const active = selectedTraffic?.id === trf.id;
              return (
                <button
                  key={trf.id}
                  type="button"
                  onClick={() => setSelectedTrafficId(trf.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    active ? 'bg-[#141d2a]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs">
                    <span className="text-[#d4af37]">
                      {trf.method} · {trf.statusCode}
                    </span>
                    <span className="text-neutral-500 tabular-nums">{trf.latencyMs}ms</span>
                  </div>
                  <div className="text-xs font-mono text-white truncate mt-1">{trf.url}</div>
                  <div className="text-[11px] font-mono text-neutral-500 mt-1 tabular-nums">
                    {trf.id} · replayed {trf.replayedCount}x ·{' '}
                    {trf.promptInjectionFramed ? 'PI-Framed' : 'Raw'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="xl:col-span-8 bg-[#0d1219] border border-white/10 p-5 space-y-4">
            {selectedTraffic ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-[#d4af37]">
                      {selectedTraffic.id} · {selectedTraffic.method} HTTP {selectedTraffic.statusCode} ·{' '}
                      {selectedTraffic.latencyMs}ms
                    </div>
                    <div className="text-xs font-mono text-white break-all mt-1">
                      {selectedTraffic.url}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `replay_${selectedTraffic.id}`}
                    onClick={() => void handleReplayTraffic(selectedTraffic.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Replay Request ({selectedTraffic.replayedCount}x)
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-neutral-300">Recorded Request</div>
                    <pre className="p-3 bg-[#080b10] border border-white/10 font-mono text-[11px] text-neutral-200 overflow-x-auto whitespace-pre-wrap max-h-72">
                      {selectedTraffic.requestHeaders}
                      {selectedTraffic.requestBody ? `\n\n${selectedTraffic.requestBody}` : ''}
                    </pre>
                  </div>
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-neutral-300 flex items-center justify-between">
                      <span>Recorded Response</span>
                      <span className="font-mono text-[11px] text-emerald-400">
                        {selectedTraffic.promptInjectionFramed
                          ? 'Prompt-Injection Framed'
                          : 'Unframed'}
                      </span>
                    </div>
                    <pre className="p-3 bg-[#080b10] border border-white/10 font-mono text-[11px] text-emerald-200 overflow-x-auto whitespace-pre-wrap max-h-72">
                      {selectedTraffic.responseHeaders}
                      {selectedTraffic.responseBody ? `\n\n${selectedTraffic.responseBody}` : ''}
                    </pre>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-neutral-400">Select an HTTP exchange to inspect.</div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: INTERCEPTION GATE & SCOPE BRAKES */}
      {subTab === 'brakes' && (
        <div key="artex-brakes" className="animate-tab-fade-enter space-y-5">
          {/* Safety Switches */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0d1219] border border-white/10 p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-white">Scope & Target Gate</div>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Refuses targets outside {artex.allowedScopes.join(', ')}. Disabling requires Excalibur Bio-Auth.
                </p>
              </div>
              <button
                type="button"
                disabled={busyId === 'brake_scopeGateEnabled'}
                onClick={() => void handleToggleBrake('scopeGateEnabled', !artex.scopeGateEnabled)}
                className={`px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  artex.scopeGateEnabled
                    ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-950/50'
                    : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                }`}
              >
                {artex.scopeGateEnabled ? 'Enforced' : 'Waived'}
              </button>
            </div>

            <div className="bg-[#0d1219] border border-white/10 p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-white">
                  Prompt-Injection Output Framing
                </div>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Wraps untrusted HTTP response bodies in strict untrusted-data boundaries before planner ingest.
                </p>
              </div>
              <button
                type="button"
                disabled={busyId === 'brake_promptInjectionShield'}
                onClick={() =>
                  void handleToggleBrake('promptInjectionShield', !artex.promptInjectionShield)
                }
                className={`px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  artex.promptInjectionShield
                    ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-950/50'
                    : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                }`}
              >
                {artex.promptInjectionShield ? 'Active' : 'Disabled'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Pending Interception Approvals */}
            <div className="xl:col-span-6 bg-[#0d1219] border border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Held Worker Tool Calls (Interception Gate)
                </h3>
                <span className="text-xs font-mono text-neutral-500 tabular-nums">
                  {pendingApprovalCount} pending
                </span>
              </div>

              <div className="space-y-3">
                {artex.pendingApprovals.map((aprv) => (
                  <div
                    key={aprv.id}
                    className="p-4 bg-[#080b10] border border-white/10 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-[#d4af37]">
                        {aprv.id} · {aprv.riskTier} · {aprv.workerName}
                      </span>
                      <span
                        className={
                          aprv.status === 'approved'
                            ? 'text-emerald-400'
                            : aprv.status === 'denied'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                        }
                      >
                        {aprv.status}
                        {aprv.decidedBy ? ` (${aprv.decidedBy})` : ''}
                      </span>
                    </div>
                    <div className="p-2.5 bg-[#0d1219] border border-white/10 font-mono text-xs text-neutral-200 flex items-center gap-2 overflow-x-auto">
                      <Terminal className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      <span className="whitespace-nowrap">{aprv.commandPreview}</span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500">
                      Target: {aprv.targetHost} · Excalibur Bio-Auth:{' '}
                      {aprv.excaliburRequired ? 'Required to approve' : 'Optional'}
                    </div>
                    {aprv.status === 'pending' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyId === `aprv_${aprv.id}`}
                          onClick={() => void handleDecideApproval(aprv.id, 'approved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Approve Command
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `aprv_${aprv.id}`}
                          onClick={() => void handleDecideApproval(aprv.id, 'denied')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-200 bg-rose-950/30 hover:bg-rose-950/50 border border-rose-500/30 transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Deny
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* argv-prefix & Regex Rules */}
            <div className="xl:col-span-6 bg-[#0d1219] border border-white/10 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">
                argv-Prefix & Regex Interception Rules
              </h3>

              <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={ruleKind}
                  onChange={(e) => setRuleKind(e.target.value as ArtexRuleKind)}
                  aria-label="Interception rule kind"
                  className="sm:col-span-4 bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs font-mono text-white"
                >
                  <option value="argv_prefix">argv_prefix</option>
                  <option value="regex">regex</option>
                  <option value="string">string</option>
                </select>
                <input
                  type="text"
                  value={rulePattern}
                  onChange={(e) => setRulePattern(e.target.value)}
                  placeholder='["git","push"]'
                  className="sm:col-span-5 bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs font-mono text-white"
                />
                <select
                  value={ruleAction}
                  onChange={(e) =>
                    setRuleAction(e.target.value as 'require_approval' | 'deny' | 'allow')
                  }
                  aria-label="Interception rule action"
                  className="sm:col-span-3 bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs font-mono text-white"
                >
                  <option value="require_approval">require_approval</option>
                  <option value="deny">deny</option>
                  <option value="allow">allow</option>
                </select>
                <input
                  type="text"
                  value={ruleDesc}
                  onChange={(e) => setRuleDesc(e.target.value)}
                  placeholder="Rule rationale (optional)"
                  className="sm:col-span-9 bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busyId === 'add_rule'}
                  className="sm:col-span-3 px-3 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors cursor-pointer"
                >
                  Add Rule
                </button>
              </form>

              <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                {artex.interceptionRules.map((rule) => (
                  <div key={rule.id} className="px-3.5 py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono">
                      <span className="text-white">
                        {rule.kind} · <span className="text-[#d4af37]">{rule.pattern}</span>
                      </span>
                      <span
                        className={
                          rule.action === 'deny'
                            ? 'text-rose-400'
                            : rule.action === 'require_approval'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }
                      >
                        {rule.action}
                      </span>
                    </div>
                    <div className="text-neutral-400">{rule.description}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* GPUI Architectural Assimilation Note */}
          <div className="bg-[#0d1219] border border-white/10 p-4 text-xs text-neutral-400 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-neutral-200 font-medium">
                GPUI Assimilation Architecture (zed-industries/gpui):
              </span>{' '}
              {artex.engineMeta.gpuiAssimilationNote}
            </div>
            <span className="font-mono text-[11px] text-neutral-500">
              120 FPS Target · Retained Entity SSE Projection
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
