import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import type { EcosystemSnapshot, MissionProposal, RiskTier } from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

interface ExcaliburViewProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => Promise<void>;
}

const DRAFT_STORAGE_KEY = 'camelot_excalibur_proposal_draft';
const RISK_TIERS: RiskTier[] = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'];

function formatTruthState(state: MissionProposal['truthState']): { label: string; tone: string } {
  switch (state) {
    case 'simulated':
      return { label: 'Simulated Fixture', tone: 'text-neutral-400' };
    case 'proposal':
      return { label: 'Proposal', tone: 'text-sky-400' };
    case 'pending_approval':
      return { label: 'Pending Excalibur Approval', tone: 'text-[#d4af37]' };
    case 'leased_running':
      return { label: 'Leased / Running', tone: 'text-emerald-400' };
    case 'verification_pending':
      return { label: 'Gideon Verified · Awaiting Arthur', tone: 'text-emerald-300' };
    case 'receipted_completion':
      return { label: 'Receipted Completion', tone: 'text-emerald-400' };
    case 'denied_revoked':
      return { label: 'Denied / Revoked', tone: 'text-rose-400' };
  }
}

export function ExcaliburView({ snapshot, onRefresh }: ExcaliburViewProps) {
  const isOnline = useOnlineStatus();
  const [filter, setFilter] = useState<'all' | 'pending' | 'active' | 'completed'>('all');
  const [title, setTitle] = useState('');
  const [intent, setIntent] = useState('');
  const [tenant, setTenant] = useState('camelot-core');
  const [targetKnight, setTargetKnight] = useState('Sir Codex');
  const [riskTier, setRiskTier] = useState<RiskTier>('L4');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Hydrate offline draft from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          title?: string;
          intent?: string;
          tenant?: string;
          riskTier?: RiskTier;
        };
        if (parsed.title) setTitle(parsed.title);
        if (parsed.intent) setIntent(parsed.intent);
        if (parsed.tenant) setTenant(parsed.tenant);
        if (parsed.riskTier) setRiskTier(parsed.riskTier);
      }
    } catch {
      // ignore invalid stored draft
    }
  }, []);

  // Persist local draft continuously (offline-resilient)
  useEffect(() => {
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ title, intent, tenant, riskTier }),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [title, intent, tenant, riskTier]);

  const filteredMissions = snapshot.missions.filter((m) => {
    if (filter === 'pending') return m.truthState === 'pending_approval' || m.truthState === 'proposal';
    if (filter === 'active') return m.truthState === 'leased_running' || m.truthState === 'verification_pending';
    if (filter === 'completed') return m.truthState === 'receipted_completion' || m.truthState === 'denied_revoked';
    return true;
  });

  const handleSubmitProposal = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !intent.trim()) return;
    if (!isOnline) {
      setFeedback('Offline mode: draft saved locally. Reconnect to submit to Sentinel & Excalibur.');
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/missions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          intent: intent.trim(),
          tenant,
          targetKnight,
          riskTier,
          cartridge: tenant === 'info@kickboxaudio.com' ? 'kba-audio-vault' : 'core-kernel',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || 'Proposal rejected.');
      } else {
        setTitle('');
        setIntent('');
        localStorage.removeItem(DRAFT_STORAGE_KEY);
        setFeedback(`Proposal ${data.id} compiled (manifest digest ${data.manifestDigest}).`);
        await onRefresh();
      }
    } catch {
      setFeedback('Could not reach Camelot Hub. Your draft remains preserved locally.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMissionAction = async (
    mission: MissionProposal,
    action: 'approve_lease' | 'run_verify' | 'resolve_complete' | 'revoke_deny',
  ) => {
    if (!isOnline) {
      setFeedback('Offline mode cannot issue approvals, leases, or resolutions.');
      return;
    }
    setBusyId(mission.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/missions/${encodeURIComponent(mission.id)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          manifestDigest: mission.manifestDigest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || 'Action denied by authority plane.');
      } else {
        setFeedback(data.receipt?.summary || `Updated ${mission.id}.`);
        await onRefresh();
      }
    } catch {
      setFeedback('Authority plane request failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Anya Intent Proposal Composer */}
        <section className="xl:col-span-4 border border-white/10 bg-[#0d0d10] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Submit Effect Proposal
            </h2>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              Anya compiles intent into an immutable manifest digest. Proposals never execute until
              Sentinel issues a scoped lease and Excalibur binds approval.
            </p>
          </div>

          <form onSubmit={handleSubmitProposal} className="space-y-4">
            <div>
              <label htmlFor="proposal-title" className="block text-xs text-neutral-400 mb-1.5">
                Mission Title
              </label>
              <input
                id="proposal-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deploy KBA billing reconciliation"
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div>
              <label htmlFor="proposal-intent" className="block text-xs text-neutral-400 mb-1.5">
                Intent &amp; Scoped Effect
              </label>
              <textarea
                id="proposal-intent"
                rows={3}
                value={intent}
                onChange={(e) => setIntent(e.target.value)}
                placeholder="Describe exact target, capability scope, and expected artifact..."
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="proposal-tenant" className="block text-xs text-neutral-400 mb-1.5">
                  Tenant Scope
                </label>
                <select
                  id="proposal-tenant"
                  value={tenant}
                  onChange={(e) => setTenant(e.target.value)}
                  className="w-full bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="camelot-core">camelot-core</option>
                  <option value="info@kickboxaudio.com">info@kickboxaudio.com</option>
                </select>
              </div>
              <div>
                <label htmlFor="proposal-tier" className="block text-xs text-neutral-400 mb-1.5">
                  Risk Tier
                </label>
                <select
                  id="proposal-tier"
                  value={riskTier}
                  onChange={(e) => setRiskTier(e.target.value as RiskTier)}
                  className="w-full bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                >
                  {RISK_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="proposal-knight" className="block text-xs text-neutral-400 mb-1.5">
                Target Execution Knight
              </label>
              <select
                id="proposal-knight"
                value={targetKnight}
                onChange={(e) => setTargetKnight(e.target.value)}
                className="w-full bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                {snapshot.knights.map((k) => (
                  <option key={k.id} value={k.name}>
                    {k.name} ({k.division})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || !title.trim() || !intent.trim()}
              className="w-full py-2.5 px-4 bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] font-semibold text-xs rounded transition-colors cursor-pointer"
            >
              {submitting ? 'Compiling Proposal...' : 'Submit Proposal'}
            </button>
          </form>

          {feedback && (
            <div className="p-3 border border-white/10 bg-[#141418] text-xs font-mono text-neutral-200 leading-relaxed">
              {feedback}
            </div>
          )}
        </section>

        {/* Right: Excalibur Approval Queue & State Machine */}
        <section className="xl:col-span-8 border border-white/10 bg-[#0c0c0f] flex flex-col">
          <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Excalibur Command &amp; Authority Gate
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Draft · Classified · Preflight · LeaseIssued · Verifying · Receipted Completion
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#16161a] border border-white/10 rounded">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending Approval' },
                  { id: 'active', label: 'Leased' },
                  { id: 'completed', label: 'Terminal' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#d4af37] text-[#050505]'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-white/10">
            {filteredMissions.length === 0 ? (
              <div className="p-10 text-center text-sm text-neutral-400">
                No missions match the selected filter.
              </div>
            ) : (
              filteredMissions.map((mission) => {
                const truth = formatTruthState(mission.truthState);
                const isBusy = busyId === mission.id;
                const canApprove =
                  mission.state === 'Draft' ||
                  mission.state === 'Classified' ||
                  mission.state === 'Preflight';
                const canVerify = mission.state === 'LeaseIssued' || mission.state === 'Running';
                const canResolve =
                  mission.state === 'Verifying' && mission.gideonVerdict === 'Verified';
                const canRevoke =
                  mission.state !== 'Completed' &&
                  mission.state !== 'Denied' &&
                  mission.state !== 'Revoked';

                return (
                  <article key={mission.id} className="p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono text-neutral-400 tabular-nums">
                          {mission.id} · {mission.tenant} · Risk {mission.riskTier} · Knight{' '}
                          {mission.targetKnight}
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-white">{mission.title}</h3>
                      </div>
                      <div className={`text-xs font-mono font-medium ${truth.tone}`}>
                        {truth.label}
                      </div>
                    </div>

                    <p className="text-sm text-neutral-300 leading-relaxed">{mission.intent}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono text-neutral-400 pt-2 border-t border-white/5">
                      <div>
                        <span className="text-neutral-500">Manifest Digest: </span>
                        <span className="text-neutral-200">{mission.manifestDigest}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500">Sentinel Lease: </span>
                        <span className="text-neutral-200">{mission.leaseId ?? 'Not issued'}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500">VFS Preflight: </span>
                        <span className="text-emerald-400">{mission.vfsPreflight}</span>
                      </div>
                    </div>

                    {mission.receiptHash && (
                      <div className="text-xs font-mono text-emerald-400">
                        Verified Receipt Hash: {mission.receiptHash}
                      </div>
                    )}

                    {/* Operator Authority Controls */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      {canApprove && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() => void handleMissionAction(mission, 'approve_lease')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] rounded transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Approve &amp; Issue Lease
                        </button>
                      )}
                      {canVerify && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() => void handleMissionAction(mission, 'run_verify')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Run Gideon Verification
                        </button>
                      )}
                      {canResolve && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() => void handleMissionAction(mission, 'resolve_complete')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white text-[#050505] hover:bg-neutral-200 disabled:opacity-40 rounded transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Arthur Resolve &amp; Emit Receipt
                        </button>
                      )}
                      {canRevoke && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() => void handleMissionAction(mission, 'revoke_deny')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-300 border border-rose-500/30 hover:bg-rose-950/50 disabled:opacity-40 rounded transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          {mission.leaseId ? 'Revoke Lease' : 'Deny Proposal'}
                        </button>
                      )}
                      {!isOnline && canRevoke && (
                        <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-400">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Authority controls disabled offline
                        </span>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
