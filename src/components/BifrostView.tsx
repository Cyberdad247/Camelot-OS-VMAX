import { useState } from 'react';
import {
  ArrowRight,
  Cpu,
  Lock,
  Power,
  Radio,
  RefreshCw,
  Send,
  Server,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react';
import type {
  BifrostRealmStatus,
  EcosystemSnapshot,
  InferenceRouterId,
  InferenceRouterStatus,
  InferenceRouterStrategy,
  PriorityLane,
  SovereignClientSession,
} from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { BIFROST_CLOUD_RELAY_IMG } from '../assets/camelotMediaAssets.ts';

interface BifrostViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onNavigateToExcalibur: () => void;
  onRefresh: () => Promise<void>;
}

const LANES: Array<'ALL' | PriorityLane> = ['ALL', 'P0', 'P1', 'P2', 'P3', 'P4'];

function statusPresentation(status: BifrostRealmStatus): { label: string; className: string } {
  switch (status) {
    case 'live':
      return { label: 'Live (Local Hub)', className: 'text-emerald-400' };
    case 'simulated':
      return { label: 'Simulated', className: 'text-[#d4af37]' };
    case 'unprobed':
      return { label: 'Unprobed', className: 'text-neutral-400' };
    case 'degraded':
      return { label: 'Degraded', className: 'text-amber-400' };
    case 'quarantined':
      return { label: 'Quarantined', className: 'text-rose-400' };
  }
}

function inferenceStatusPresentation(status: InferenceRouterStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'live':
      return { label: 'Live Upstream', className: 'text-emerald-400' };
    case 'unreachable':
      return { label: 'Unreachable', className: 'text-amber-400' };
    case 'quarantined':
      return { label: 'Quarantined', className: 'text-rose-400' };
    case 'unprobed':
      return { label: 'Unprobed', className: 'text-neutral-400' };
  }
}

const STRATEGIES: Array<{ id: InferenceRouterStrategy; label: string }> = [
  { id: 'priority', label: 'Priority' },
  { id: 'round-robin', label: 'Round Robin' },
  { id: 'context-optimized', label: 'Context Optimized' },
  { id: 'p2c', label: 'P2C' },
  { id: 'context-relay', label: 'Context Relay' },
];

export function BifrostView({
  snapshot,
  sovereignSession,
  onNavigateToExcalibur,
  onRefresh,
}: BifrostViewProps) {
  const isOnline = useOnlineStatus();
  const [laneFilter, setLaneFilter] = useState<'ALL' | PriorityLane>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dispatchPrompt, setDispatchPrompt] = useState(
    'Verify Bifrost inference failover chain health and report active epoch.',
  );
  const [preferredRouter, setPreferredRouter] = useState<'auto' | InferenceRouterId>('auto');

  const visibleRoutes =
    laneFilter === 'ALL'
      ? snapshot.routes
      : snapshot.routes.filter((r) => r.lane === laneFilter);

  const probeRealm = async (id: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/bifrost/realms/${encodeURIComponent(id)}/probe`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || `Probed ${id}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const toggleQuarantine = async (id: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/bifrost/realms/${encodeURIComponent(id)}/quarantine`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || `Updated quarantine gate for ${id}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const toggleRoute = async (id: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/bifrost/routes/${encodeURIComponent(id)}/toggle`, {
        method: 'POST',
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || `Updated route ${id}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleNodeAction = async (id: string, action: 'isolate' | 'reboot' | 'admit') => {
    setBusyId(id);
    setNotice(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sovereignSession?.leaseId) {
        headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
        headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
      }
      const res = await fetch(`/api/nodes/${encodeURIComponent(id)}/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || `Updated node ${id}.`);
        await onRefresh();
      } else {
        setNotice(data.error || 'Node action requires an active Sovereign Lease.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  const probeInference = async (routerId?: InferenceRouterId) => {
    setBusyId(routerId ? `inf-probe-${routerId}` : 'inf-probe-all');
    setNotice(null);
    try {
      const path = routerId
        ? `/api/bifrost/inference/${encodeURIComponent(routerId)}/probe`
        : '/api/bifrost/inference/probe';
      const res = await fetch(path, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || 'Inference probe completed.');
        await onRefresh();
      } else {
        setNotice(data.error || 'Inference probe failed.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const updateInferenceStrategy = async (
    strategy: InferenceRouterStrategy,
    zeroDowntimeFailover?: boolean,
  ) => {
    setBusyId('inf-strategy');
    setNotice(null);
    try {
      const res = await fetch('/api/bifrost/inference/strategy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy, zeroDowntimeFailover }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || `Strategy updated to ${strategy}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const mutateInferenceRouter = async (
    routerId: InferenceRouterId,
    action: 'toggle' | 'quarantine',
  ) => {
    setBusyId(`inf-${action}-${routerId}`);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/bifrost/inference/${encodeURIComponent(routerId)}/${action}`,
        {
          method: 'POST',
          headers: authHeaders(),
        },
      );
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || `Updated ${routerId}.`);
        await onRefresh();
      } else {
        setNotice(data.error || 'Action requires an active Sovereign Lease.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleInferenceDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('inf-dispatch');
    setNotice(null);
    try {
      const res = await fetch('/api/bifrost/inference/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: dispatchPrompt,
          preferredRouter: preferredRouter === 'auto' ? undefined : preferredRouter,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(data.receipt?.summary || 'Dispatched signed inference probe.');
        await onRefresh();
      } else {
        setNotice(data.error || 'Inference dispatch failed.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const inference = snapshot.inferenceRouting;
  const latestDispatch = inference.recentDispatches[0] ?? null;

  return (
    <div className="space-y-8">
      <WorkspaceHeaderBanner
        compact
        backgroundImage={BIFROST_CLOUD_RELAY_IMG}
        kicker="Invisioned Marketing · Bifrost Omni-Router & Realms"
        title="Bifrost Bridge & 4-Router Inference Mesh"
        description="Governed cross-realm discovery, envelope admission under Sir Heimdall, and live failover routing across Bifrost, 9router, bit-router, and Atlas inference."
      />

      {/* Product Owners Header Split (Sir Hermes & Sir Heimdall) */}
      <section className="grid grid-cols-1 md:grid-cols-2 border border-white/10 bg-[#0d0d10] divide-y md:divide-y-0 md:divide-x divide-white/10">
        <div className="p-6 space-y-2">
          <div className="text-xs font-mono text-[#d4af37]">Routing &amp; Discovery Owner</div>
          <h2 className="font-display text-lg font-semibold text-white">Sir Hermes</h2>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Manages Bifrost routing, service discovery, message transformation, deep-link handoffs,
            and priority lanes (P0–P4) across connected realms.
          </p>
        </div>
        <div className="p-6 space-y-2">
          <div className="text-xs font-mono text-emerald-400">Trust Gatekeeper Owner</div>
          <h2 className="font-display text-lg font-semibold text-white">Sir Heimdall</h2>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Enforces identity, envelope integrity (&lt; 8 KiB), quarantine, and audit admission.
            Bifrost transport admission never grants execution authority.
          </p>
        </div>
      </section>

      {notice && (
        <div className="px-4 py-3 border border-white/10 bg-[#121216] text-xs font-mono text-neutral-200">
          {notice}
        </div>
      )}

      {/* Four Canonical Bridge Realms */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-white">Bridge Realms</h3>
          <span className="text-xs font-mono text-neutral-400">
            Simulated and unprobed targets are explicitly labeled
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshot.realms.map((realm) => {
            const st = statusPresentation(realm.status);
            const isBusy = busyId === realm.id;

            return (
              <div
                key={realm.id}
                className="border border-white/10 bg-[#0c0c0f] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-neutral-400">
                        {realm.owner} · Lane {realm.lane}
                      </div>
                      <h4 className="mt-0.5 text-base font-semibold text-white">{realm.name}</h4>
                    </div>
                    <span className={`text-xs font-mono font-medium whitespace-nowrap ${st.className}`}>
                      {st.label}
                    </span>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">{realm.role}</p>

                  <div className="text-xs font-mono text-neutral-400 space-y-1 pt-2 border-t border-white/5">
                    <div>Surface: {realm.endpoint}</div>
                    <div>Transport: {realm.transport}</div>
                    <div className="text-neutral-500">{realm.note}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isBusy || !isOnline}
                    onClick={() => void probeRealm(realm.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/8 hover:bg-white/12 disabled:opacity-40 border border-white/10 rounded transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Probe Realm
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !isOnline}
                    onClick={() => void toggleQuarantine(realm.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer disabled:opacity-40 ${
                      realm.quarantined
                        ? 'text-emerald-300 border-emerald-500/35 hover:bg-emerald-950/40'
                        : 'text-rose-300 border-rose-500/30 hover:bg-rose-950/40'
                    }`}
                  >
                    {realm.quarantined ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Lift Quarantine
                      </>
                    ) : (
                      <>
                        <ShieldBan className="w-3.5 h-3.5" />
                        Quarantine
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Governed Inference Routing Plane (Omni-router, 9router, bit-router, Atlas Inference) */}
      <section className="border border-white/10 bg-[#0c0c0f]">
        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-[#d4af37]" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Governed Inference Routing Plane
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Omni-router · 9router · bit-router · Atlas Inference — live HTTP probes, Ed25519
                bifrost/1 envelopes &amp; zero-downtime failover
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyId === 'inf-strategy' || !isOnline}
              onClick={() =>
                void updateInferenceStrategy(inference.strategy, !inference.zeroDowntimeFailover)
              }
              className="px-3 py-1.5 text-xs font-mono border border-white/15 hover:border-[#d4af37]/60 text-neutral-200 rounded transition-colors cursor-pointer disabled:opacity-40"
            >
              Failover: {inference.zeroDowntimeFailover ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              disabled={busyId === 'inf-probe-all' || !isOnline}
              onClick={() => void probeInference()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#050505] bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 rounded transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {busyId === 'inf-probe-all' ? 'Probing...' : 'Probe All Routers'}
            </button>
          </div>
        </div>

        {/* Strategy Selector Bar */}
        <div className="px-6 py-3 border-b border-white/10 bg-[#08080a] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono text-neutral-400">
            Omni-Combo Strategy · Cooldown {inference.cooldownSeconds}s
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#16161a] border border-white/10 rounded">
            {STRATEGIES.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={busyId === 'inf-strategy' || !isOnline}
                onClick={() => void updateInferenceStrategy(s.id)}
                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                  inference.strategy === s.id
                    ? 'bg-[#d4af37] text-[#050505] font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Inference Router Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10 border-b border-white/10">
          {inference.routers.map((router, idx) => {
            const st = inferenceStatusPresentation(router.status);
            return (
              <div
                key={router.id}
                className={`p-5 flex flex-col justify-between gap-4 ${
                  idx >= 2 ? 'border-t border-white/10' : ''
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-neutral-400">
                        #{router.priority} · {router.assignedKnight} · {router.protocol}
                      </div>
                      <h4 className="mt-0.5 text-sm font-semibold text-white">{router.name}</h4>
                    </div>
                    <div className="text-right font-mono text-xs shrink-0">
                      <div className={`font-medium ${st.className}`}>{st.label}</div>
                      {router.latencyMs !== null && (
                        <div className="text-[11px] text-neutral-500 tabular-nums">
                          {router.latencyMs}ms
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">{router.role}</p>

                  <div className="text-[11px] font-mono text-neutral-400 space-y-1 pt-2 border-t border-white/5">
                    <div className="truncate">Endpoint: {router.endpoint}</div>
                    <div className="text-neutral-500">{router.capabilities.join(' · ')}</div>
                    {router.lastError && (
                      <div className="text-amber-300/90">Last probe: {router.lastError}</div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === `inf-probe-${router.id}` || !isOnline}
                      onClick={() => void probeInference(router.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-white bg-white/8 hover:bg-white/12 disabled:opacity-40 border border-white/10 rounded cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Probe
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `inf-toggle-${router.id}` || !isOnline}
                      onClick={() => void mutateInferenceRouter(router.id, 'toggle')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-neutral-200 border border-white/15 hover:border-[#d4af37]/60 rounded cursor-pointer disabled:opacity-40"
                    >
                      <Power className="w-3 h-3" />
                      {router.enabled ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `inf-quarantine-${router.id}` || !isOnline}
                      onClick={() => void mutateInferenceRouter(router.id, 'quarantine')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono rounded border cursor-pointer disabled:opacity-40 ${
                        router.quarantined
                          ? 'text-emerald-300 border-emerald-500/35'
                          : 'text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {router.quarantined ? 'Admit' : 'Quarantine'}
                    </button>
                  </div>
                  <span className="text-[11px] font-mono text-neutral-500">
                    {router.enabled ? 'In Chain' : 'Paused'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive Signed Failover Dispatch Tester */}
        <div className="p-6 space-y-4">
          <form onSubmit={handleInferenceDispatch} className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <input
              type="text"
              required
              minLength={2}
              value={dispatchPrompt}
              onChange={(e) => setDispatchPrompt(e.target.value)}
              placeholder="Test prompt dispatched across Bifrost inference failover chain..."
              className="lg:col-span-7 bg-[#050505] border border-white/15 px-3 py-2 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#d4af37]"
            />
            <select
              value={preferredRouter}
              onChange={(e) => setPreferredRouter(e.target.value as 'auto' | InferenceRouterId)}
              aria-label="Preferred Inference Router"
              className="lg:col-span-2 bg-[#050505] border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
            >
              <option value="auto">Auto ({inference.strategy})</option>
              <option value="omni-router">Prefer Omni-router</option>
              <option value="9router">Prefer 9router</option>
              <option value="bit-router">Prefer bit-router</option>
              <option value="atlas-inference">Prefer Atlas Inference</option>
            </select>
            <button
              type="submit"
              disabled={busyId === 'inf-dispatch' || !isOnline}
              className="lg:col-span-3 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-mono font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/15 rounded transition-colors cursor-pointer disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5 text-[#d4af37]" />
              {busyId === 'inf-dispatch' ? 'Dispatching...' : 'Test Signed Failover'}
            </button>
          </form>

          {latestDispatch && (
            <div className="bg-[#050505] border border-white/10 p-4 space-y-3 text-xs font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <span className="text-white">
                  Dispatch {latestDispatch.id} ·{' '}
                  <span
                    className={
                      latestDispatch.mode === 'live_upstream'
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }
                  >
                    {latestDispatch.mode === 'live_upstream'
                      ? `LIVE UPSTREAM (${latestDispatch.selectedRouterId})`
                      : 'GOVERNED FALLBACK (No Live Upstream)'}
                  </span>
                </span>
                <span className="text-neutral-500">
                  Receipt {latestDispatch.receiptHash} · {latestDispatch.envelopeLane}
                </span>
              </div>

              <div className="text-neutral-300">{latestDispatch.responseSummary}</div>

              <div className="space-y-1 pt-1">
                {latestDispatch.attemptedRouters.map((hop, i) => (
                  <div
                    key={`${hop.routerId}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400"
                  >
                    <span>
                      Hop {i + 1}: <strong className="text-white">{hop.routerId}</strong> (
                      {hop.endpoint})
                    </span>
                    <span
                      className={
                        hop.outcome === 'live_ok'
                          ? 'text-emerald-400'
                          : hop.outcome === 'quarantined'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }
                    >
                      {hop.outcome} · {hop.latencyMs}ms · {hop.detail}
                    </span>
                  </div>
                ))}
              </div>

              <div className="text-[11px] text-neutral-500 truncate pt-1 border-t border-white/5">
                Heimdall Signature: {latestDispatch.envelopeSignature}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Source -> Heimdall Gate -> Destination Topology Table */}
      <section className="border border-white/10 bg-[#0c0c0f]">
        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Source → Gate → Destination Topology
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Route mutation requires explicit operator action and emits a signed ledger receipt
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#16161a] border border-white/10 rounded">
            {LANES.map((lane) => (
              <button
                key={lane}
                type="button"
                onClick={() => setLaneFilter(lane)}
                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                  laneFilter === lane
                    ? 'bg-[#d4af37] text-[#050505] font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {lane}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400 font-mono">
              <tr>
                <th className="py-3 px-5 font-medium">Lane</th>
                <th className="py-3 px-5 font-medium">Flow Topology</th>
                <th className="py-3 px-5 font-medium">State</th>
                <th className="py-3 px-5 font-medium text-right">Operator Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {visibleRoutes.map((route) => (
                <tr key={route.id} className="hover:bg-white/[0.03]">
                  <td className="py-3.5 px-5 font-mono text-[#d4af37] font-semibold">
                    {route.lane}
                  </td>
                  <td className="py-3.5 px-5">
                    <div className="flex flex-wrap items-center gap-2 text-neutral-200">
                      <span className="font-medium text-white">{route.source}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-neutral-500" />
                      <span className="inline-flex items-center gap-1 font-mono text-emerald-400">
                        <Lock className="w-3 h-3" />
                        {route.gate}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-neutral-500" />
                      <span className="font-medium text-white">{route.destination}</span>
                    </div>
                    <div className="mt-1 text-[11px] font-mono text-neutral-500">
                      Event {route.lastEventId} ·{' '}
                      {route.requiresApproval ? 'Excalibur Approval Required' : 'Session Scoped'}
                    </div>
                  </td>
                  <td className="py-3.5 px-5 font-mono">
                    <span className={route.enabled ? 'text-emerald-400' : 'text-neutral-500'}>
                      {route.enabled ? 'Admitted' : 'Paused'}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      disabled={busyId === route.id || !isOnline}
                      onClick={() => void toggleRoute(route.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 hover:border-[#d4af37]/60 text-neutral-200 hover:text-white rounded transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      {route.enabled ? 'Pause Route' : 'Admit Route'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edge Node Inventory (Excalibur_cmd-1 Registry · Lease-Gated) */}
      <section className="border border-white/10 bg-[#0c0c0f]">
        <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-[#d4af37]" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Camelot Edge Node Inventory (/api/nodes)
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Unified host &amp; DSP registry · Node isolation/reboot requires an active Excalibur
                Sovereign Lease
              </p>
            </div>
          </div>
          {!sovereignSession && (
            <button
              type="button"
              onClick={onNavigateToExcalibur}
              className="px-3 py-1.5 text-xs font-mono text-[#d4af37] border border-[#d4af37]/40 hover:bg-[#d4af37]/10 rounded transition-colors cursor-pointer"
            >
              Unlock via Excalibur Bio-Auth
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
          {snapshot.nodes.map((node) => {
            const tone =
              node.status === 'ACTIVE' || node.status === 'online'
                ? 'text-emerald-400'
                : node.status === 'isolated' || node.status === 'offline'
                  ? 'text-rose-400'
                  : 'text-[#d4af37]';
            return (
              <div key={node.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span className="text-neutral-400">{node.ip}</span>
                    <span className={`font-semibold uppercase ${tone}`}>{node.status}</span>
                  </div>
                  <h4 className="text-sm font-semibold text-white">{node.name}</h4>
                  <p className="text-xs text-neutral-400 leading-relaxed">{node.role}</p>
                  <div className="text-[11px] font-mono text-neutral-500 tabular-nums pt-1">
                    Load {node.load.toFixed(1)}% · ID {node.id}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/5">
                  <button
                    type="button"
                    disabled={busyId === node.id || !isOnline}
                    onClick={() => void handleNodeAction(node.id, node.status === 'isolated' ? 'admit' : 'isolate')}
                    className="px-2.5 py-1.5 text-xs font-medium border border-white/15 hover:border-rose-500/50 text-neutral-200 rounded transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {node.status === 'isolated' ? 'Admit Node' : 'Isolate'}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === node.id || !isOnline}
                    onClick={() => void handleNodeAction(node.id, 'reboot')}
                    className="px-2.5 py-1.5 text-xs font-medium border border-white/15 hover:border-[#d4af37]/60 text-neutral-200 rounded transition-colors cursor-pointer disabled:opacity-40"
                  >
                    Resync
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
