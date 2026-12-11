import { useState } from 'react';
import { ArrowRight, Lock, Radio, RefreshCw, ShieldBan, ShieldCheck } from 'lucide-react';
import type { BifrostRealmStatus, EcosystemSnapshot, PriorityLane } from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

interface BifrostViewProps {
  snapshot: EcosystemSnapshot;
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

export function BifrostView({ snapshot, onRefresh }: BifrostViewProps) {
  const isOnline = useOnlineStatus();
  const [laneFilter, setLaneFilter] = useState<'ALL' | PriorityLane>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  return (
    <div className="space-y-8">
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
    </div>
  );
}
