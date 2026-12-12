import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { EcosystemSnapshot, SovereignClientSession } from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { CROWN_FAVICON_IMG } from '../assets/brandAssets.ts';

interface DefenseGridConsolePanelProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onSwitchToAuthorityGate: () => void;
}

type TranscriptKind = 'system' | 'command' | 'bridge' | 'warn' | 'error';

interface TranscriptEntry {
  kind: TranscriptKind;
  text: string;
  stamp: string;
  receiptHash?: string;
  promotedMissionId?: string;
}

interface QuickActionDef {
  label: string;
  command: string;
  intent: string;
  risk: 'low' | 'medium';
  icon: typeof RefreshCw;
}

const QUICK_ACTIONS: QuickActionDef[] = [
  {
    label: 'Refresh Grid',
    command: 'status',
    intent: 'Defense Grid status check from user console',
    risk: 'low',
    icon: RefreshCw,
  },
  {
    label: 'Run Pulse',
    command: 'pulse',
    intent: 'Run Defense Grid AEGIS pulse and summarize vitals, drift, and triage',
    risk: 'low',
    icon: Activity,
  },
  {
    label: 'Sentinel Audit',
    command: 'audit',
    intent: 'Run Sir Sentinel defensive audit and return operator-safe findings',
    risk: 'medium',
    icon: ClipboardCheck,
  },
  {
    label: 'Safe Repair',
    command: 'repair',
    intent: 'Ask Sir Castor for low-risk defensive repair recommendations without destructive actions',
    risk: 'medium',
    icon: CheckCircle2,
  },
];

function nowStamp(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function stateToneClasses(state: 'green' | 'amber' | 'checking' | 'red'): string {
  if (state === 'green') return 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300';
  if (state === 'amber') return 'border-[#d4af37]/45 bg-[#d4af37]/10 text-[#d4af37]';
  if (state === 'checking') return 'border-sky-400/40 bg-sky-950/30 text-sky-300';
  return 'border-rose-500/40 bg-rose-950/30 text-rose-300';
}

function transcriptToneClasses(kind: TranscriptKind): string {
  if (kind === 'error') return 'border-rose-500/35 bg-rose-950/20 text-rose-100';
  if (kind === 'warn') return 'border-[#d4af37]/40 bg-[#d4af37]/10 text-amber-100';
  if (kind === 'bridge') return 'border-emerald-500/30 bg-emerald-950/15 text-neutral-100';
  if (kind === 'command') return 'border-purple-400/35 bg-purple-950/20 text-purple-100';
  return 'border-white/10 bg-[#080b10] text-neutral-300';
}

export function DefenseGridConsolePanel({
  snapshot,
  sovereignSession,
  onRefresh,
  onSwitchToAuthorityGate,
}: DefenseGridConsolePanelProps) {
  const isOnline = useOnlineStatus();
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([
    {
      kind: 'system',
      text: 'Defense Grid console armed. Low-risk commands run directly via Bifrost; lockdown requires typed confirmation and Iron Gate L5 approval.',
      stamp: nowStamp(),
    },
  ]);
  const [consoleInput, setConsoleInput] = useState('status');
  const [dispatching, setDispatching] = useState(false);
  const [lockdownArmed, setLockdownArmed] = useState(false);
  const [lastAction, setLastAction] = useState('awaiting operator');

  const pendingApprovals = useMemo(
    () =>
      snapshot.missions.filter(
        (m) => m.truthState === 'pending_approval' || m.truthState === 'proposal',
      ).length,
    [snapshot.missions],
  );
  const onlineNodes = useMemo(
    () => snapshot.nodes.filter((n) => n.status === 'ACTIVE' || n.status === 'online').length,
    [snapshot.nodes],
  );
  const healthyRouters = useMemo(
    () =>
      snapshot.inferenceRouting.routers.filter(
        (r) => r.status === 'live' || r.status === 'unprobed',
      ).length,
    [snapshot.inferenceRouting.routers],
  );
  const totalRouters = snapshot.inferenceRouting.routers.length;

  const overallGuardState: 'green' | 'amber' | 'checking' = useMemo(() => {
    if (dispatching) return 'checking';
    if (lockdownArmed || transcript.some((entry) => entry.kind === 'error')) return 'amber';
    return 'green';
  }, [dispatching, lockdownArmed, transcript]);

  const guardUnits = useMemo(
    () => [
      {
        id: 'rotel',
        label: 'Rotel Telemetry',
        owner: 'Sir Kronos',
        state: 'green' as const,
        detail: `${snapshot.hypervisor.rssMb} MB / ${snapshot.hypervisor.ramCeilingMb} MB floor · ${onlineNodes}/${snapshot.nodes.length} nodes online.`,
      },
      {
        id: 'sentinel',
        label: 'Sentinel Audit',
        owner: 'Sir Sentinel',
        state: 'green' as const,
        detail: `Integrity audit ready via AEGIS pulse (${snapshot.ledger.length} SHA-256 receipts).`,
      },
      {
        id: 'octavian',
        label: 'Octavian Triage',
        owner: 'Sir Octavian',
        state: (lockdownArmed || !sovereignSession ? 'amber' : 'green') as 'amber' | 'green',
        detail: lockdownArmed
          ? 'Lockdown armed — awaiting typed confirm lockdown for Iron Gate L5.'
          : 'Lockdown is guarded and requires explicit typed confirmation.',
      },
      {
        id: 'castor',
        label: 'Castor Repair',
        owner: 'Sir Castor',
        state: (healthyRouters === totalRouters ? 'green' : 'amber') as 'green' | 'amber',
        detail: `Low-risk repair routes through Bifrost (${healthyRouters}/${totalRouters} routers ready).`,
      },
    ],
    [
      snapshot.hypervisor.rssMb,
      snapshot.hypervisor.ramCeilingMb,
      onlineNodes,
      snapshot.nodes.length,
      snapshot.ledger.length,
      lockdownArmed,
      sovereignSession,
      healthyRouters,
      totalRouters,
    ],
  );

  const appendEntry = (entry: Omit<TranscriptEntry, 'stamp'>) => {
    setTranscript((prev) => [...prev.slice(-23), { ...entry, stamp: nowStamp() }]);
  };

  const dispatchCommand = async (command: string, intent: string) => {
    if (!isOnline) {
      appendEntry({
        kind: 'error',
        text: 'Offline mode: reconnect to dispatch live Defense Grid commands through Bifrost.',
      });
      return;
    }
    setDispatching(true);
    setLastAction(command);
    try {
      const res = await fetch('/api/excalibur/defense-grid/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          intent,
          preferredKnight: command === 'lockdown' ? 'Sir Octavian' : 'Sir Kronos',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        appendEntry({
          kind: 'error',
          text: `Bifrost dispatch failed: ${data.error || `HTTP ${res.status}`}`,
        });
        return;
      }
      appendEntry({
        kind: command === 'lockdown' ? 'warn' : 'bridge',
        text: data.response || 'Defense Grid dispatch accepted.',
        receiptHash: data.receipt?.receiptHash,
        promotedMissionId: data.promotedMission?.id,
      });
      await onRefresh();
    } catch (err) {
      appendEntry({
        kind: 'error',
        text: `Bifrost dispatch failed: ${err instanceof Error ? err.message : 'network error'}`,
      });
    } finally {
      setDispatching(false);
    }
  };

  const runConsoleInput = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || dispatching) return;
    appendEntry({ kind: 'command', text: `> ${trimmed}` });
    setConsoleInput('');

    const normalized = trimmed.toLowerCase();
    if (normalized === 'clear') {
      setTranscript([{ kind: 'system', text: 'Console cleared.', stamp: nowStamp() }]);
      setLastAction('clear');
      return;
    }
    if (normalized === 'help') {
      setLastAction('help');
      appendEntry({
        kind: 'system',
        text: 'Commands: status, pulse, audit, repair, lockdown, confirm lockdown, clear. Any other text dispatches as a guarded Defense Grid operator intent.',
      });
      return;
    }
    if (normalized === 'lockdown') {
      setLockdownArmed(true);
      setLastAction('lockdown armed');
      appendEntry({
        kind: 'warn',
        text: 'Lockdown is high-risk (L5). Type "confirm lockdown" to dispatch Sir Octavian and stage an Iron Gate approval proposal.',
      });
      return;
    }
    if (normalized === 'confirm lockdown') {
      if (!lockdownArmed) {
        appendEntry({
          kind: 'error',
          text: 'Lockdown is not armed. Run "lockdown" first.',
        });
        return;
      }
      setLockdownArmed(false);
      await dispatchCommand(
        'lockdown',
        'Defense Grid high-risk lockdown request from operator console; require Iron Gate approval before execution',
      );
      return;
    }

    const preset = QUICK_ACTIONS.find((a) => a.command === normalized);
    if (preset) {
      await dispatchCommand(preset.command, preset.intent);
      return;
    }
    await dispatchCommand('custom', `Defense Grid operator console command: ${trimmed}`);
  };

  return (
    <div className="space-y-5">
      {/* Top 2-Column Defense Grid Header + Console State (mirrors v0-project-crusade/defense-grid) */}
      <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        {/* Left: Primary Defense Grid Banner & 4 Guard Units */}
        <section className="border border-white/10 bg-[#0d1219]/95 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="h-11 w-11 shrink-0 overflow-hidden border border-[#d4af37]/50 bg-[#080b10]">
                <img
                  src={CROWN_FAVICON_IMG}
                  alt="Camelot-OS Crown Shield Crest"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-wide text-white">
                  Defense Grid Console
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-neutral-400">
                  Operator console for AEGIS pulse, Sentinel audit, Octavian triage, and guarded
                  repair dispatch.
                </p>
              </div>
            </div>

            <div
              className={`border px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap shrink-0 ${stateToneClasses(
                overallGuardState,
              )}`}
            >
              {overallGuardState === 'green'
                ? 'Guard Green'
                : overallGuardState === 'checking'
                  ? 'Dispatching'
                  : 'Guard Amber'}
            </div>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-4">
            {guardUnits.map((unit) => (
              <div
                key={unit.id}
                className="border border-white/10 bg-[#080b10]/90 p-3.5 flex flex-col justify-between"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
                    {unit.owner}
                  </span>
                  <span
                    className={`border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${stateToneClasses(
                      unit.state,
                    )}`}
                  >
                    {unit.state}
                  </span>
                </div>
                <div className="text-sm font-semibold text-white">{unit.label}</div>
                <p className="mt-1.5 text-xs leading-5 text-neutral-400">{unit.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Right: Console State */}
        <aside className="border border-white/10 bg-[#0d1219]/95 p-5 flex flex-col justify-between">
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d4af37]">
              Console State
            </div>
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between border border-white/5 bg-[#080b10]/90 px-3 py-2">
                <span className="text-xs text-neutral-400">Dispatch target</span>
                <span className="font-mono text-xs text-emerald-300">defense_grid</span>
              </div>
              <div className="flex items-center justify-between border border-white/5 bg-[#080b10]/90 px-3 py-2 gap-3">
                <span className="text-xs text-neutral-400 shrink-0">Bridge</span>
                <span className="truncate font-mono text-xs text-sky-300">
                  /api/excalibur/defense-grid/dispatch
                </span>
              </div>
              <div className="flex items-center justify-between border border-white/5 bg-[#080b10]/90 px-3 py-2">
                <span className="text-xs text-neutral-400">Iron Gate</span>
                <button
                  type="button"
                  onClick={onSwitchToAuthorityGate}
                  className="inline-flex items-center gap-1 font-mono text-xs text-[#d4af37] hover:underline cursor-pointer tabular-nums"
                >
                  Epoch {snapshot.hub.authorityEpoch} · {pendingApprovals} pending
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="flex items-center justify-between border border-white/5 bg-[#080b10]/90 px-3 py-2">
                <span className="text-xs text-neutral-400">Last action</span>
                <span className="text-xs font-semibold text-white">{lastAction}</span>
              </div>
            </div>
          </div>

          {lockdownArmed && (
            <div className="mt-4 border border-[#d4af37]/45 bg-[#d4af37]/10 p-3 text-xs leading-5 text-amber-100 flex items-center justify-between gap-3">
              <div>
                Lockdown armed. Type <span className="font-mono font-bold">confirm lockdown</span>{' '}
                to continue.
              </div>
              <button
                type="button"
                onClick={() => {
                  setLockdownArmed(false);
                  appendEntry({ kind: 'system', text: 'Lockdown disarmed by operator.' });
                }}
                className="border border-[#d4af37]/50 px-2.5 py-1 font-mono text-[10px] uppercase text-[#d4af37] hover:bg-[#d4af37]/20 cursor-pointer shrink-0"
              >
                Disarm
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Middle 2-Column Split: Defensive Actions (0.9fr) + User Console (1.1fr) */}
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        {/* Left: Defensive Actions */}
        <section className="border border-white/10 bg-[#0d1219]/95 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h3 className="font-display text-base font-semibold text-white">Defensive Actions</h3>
              <p className="mt-0.5 text-xs text-neutral-400">
                Run low-risk commands immediately. High-risk actions are confirmation-gated.
              </p>
            </div>
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#d4af37]" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.command}
                  type="button"
                  disabled={dispatching}
                  onClick={() => void runConsoleInput(action.command)}
                  className="flex min-h-[5.25rem] items-start justify-between gap-3 border border-white/10 bg-[#080b10]/90 p-4 text-left transition-colors hover:border-emerald-400/45 hover:bg-emerald-950/20 disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    <span className="block text-sm font-semibold text-white">{action.label}</span>
                    <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-500">
                      {action.risk} risk
                    </span>
                  </span>
                  <Icon className="h-5 w-5 shrink-0 text-emerald-400" />
                </button>
              );
            })}

            <button
              type="button"
              disabled={dispatching}
              onClick={() => void runConsoleInput('lockdown')}
              className="flex min-h-[5.25rem] items-start justify-between gap-3 border border-[#d4af37]/40 bg-[#d4af37]/10 p-4 text-left transition-colors hover:bg-[#d4af37]/15 disabled:opacity-50 cursor-pointer"
            >
              <span>
                <span className="block text-sm font-semibold text-amber-100">Arm Lockdown</span>
                <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.14em] text-[#d4af37]">
                  high risk · L5
                </span>
              </span>
              <Lock className="h-5 w-5 shrink-0 text-[#d4af37]" />
            </button>

            <button
              type="button"
              disabled={dispatching}
              onClick={() => void runConsoleInput('help')}
              className="flex min-h-[5.25rem] items-start justify-between gap-3 border border-white/10 bg-[#080b10]/90 p-4 text-left transition-colors hover:border-sky-400/45 hover:bg-sky-950/20 disabled:opacity-50 cursor-pointer"
            >
              <span>
                <span className="block text-sm font-semibold text-white">Command Help</span>
                <span className="mt-1 block font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-500">
                  local
                </span>
              </span>
              <AlertTriangle className="h-5 w-5 shrink-0 text-sky-400" />
            </button>
          </div>
        </section>

        {/* Right: User Console */}
        <section className="border border-white/10 bg-[#0d1219]/95 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3.5">
            <div>
              <h3 className="font-display text-base font-semibold text-white">User Console</h3>
              <p className="mt-0.5 text-xs text-neutral-400">
                Dispatch a Defense Grid intent or run a local console command.
              </p>
            </div>
            <Terminal className="h-4 w-4 shrink-0 text-sky-400" />
          </div>

          <div className="border border-white/10 bg-[#05070a] p-3.5 font-mono flex-1 flex flex-col justify-between">
            <div>
              <div className="mb-2 text-[10px] uppercase tracking-[0.18em] text-neutral-500">
                operator@camelot / defense-grid
              </div>
              <textarea
                value={consoleInput}
                onChange={(e) => setConsoleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void runConsoleInput(consoleInput);
                  }
                }}
                rows={4}
                placeholder="status | pulse | audit | repair | lockdown | confirm lockdown | clear"
                className="w-full resize-none border border-white/10 bg-[#080b10] p-3 text-sm leading-6 text-white placeholder-neutral-600 focus:border-[#d4af37] focus:outline-none"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="font-sans text-xs text-neutral-500">
                Press Enter to run. Shift+Enter adds a line.
              </p>
              <button
                type="button"
                disabled={dispatching || !consoleInput.trim()}
                onClick={() => void runConsoleInput(consoleInput)}
                className="inline-flex items-center gap-2 bg-[#d4af37] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#080b10] transition-colors hover:bg-[#e5c158] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                {dispatching ? 'Dispatching...' : 'Run'}
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Full-Width Console Transcript */}
      <section className="border border-white/10 bg-[#0d1219]/95 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
          <div>
            <h3 className="font-display text-base font-semibold text-white">Console Transcript</h3>
            <p className="mt-0.5 text-xs text-neutral-400">
              Operator commands, Bifrost dispatch acknowledgments, and guardrail warnings.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] tabular-nums text-neutral-500">
              {transcript.length} entries
            </span>
            <button
              type="button"
              onClick={() => void runConsoleInput('clear')}
              className="inline-flex items-center gap-1.5 border border-white/10 bg-[#080b10] px-2.5 py-1 font-mono text-[11px] text-neutral-400 hover:border-white/25 hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>

        <div className="grid max-h-[26rem] gap-2.5 overflow-y-auto pr-1">
          {transcript.map((entry, idx) => (
            <div
              key={`${entry.stamp}-${idx}`}
              className={`border p-3.5 ${transcriptToneClasses(entry.kind)}`}
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.16em]">
                <span className="font-semibold">{entry.kind}</span>
                <span className="tabular-nums opacity-75">
                  {entry.receiptHash ? `Receipt ${entry.receiptHash} · ` : ''}
                  {entry.stamp}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-6">{entry.text}</p>
              {entry.promotedMissionId && (
                <div className="mt-2.5 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={onSwitchToAuthorityGate}
                    className="inline-flex items-center gap-1.5 border border-[#d4af37]/60 bg-[#d4af37]/15 px-3 py-1 font-mono text-[11px] text-[#d4af37] hover:bg-[#d4af37] hover:text-[#080b10] transition-colors cursor-pointer"
                  >
                    Review {entry.promotedMissionId} in Authority Gate
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
