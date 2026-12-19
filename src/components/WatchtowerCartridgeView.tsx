import { useState } from 'react';
import {
  ArrowUpRight,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  EmpireTenantProfile,
  EmpireTenantSession,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { WATCHTOWER_RAMPART_IMG } from '../assets/camelotMediaAssets.ts';

interface WatchtowerCartridgeViewProps {
  empireSession: EmpireTenantSession;
  onTenantUpdated: (tenant: EmpireTenantProfile) => void;
  onNavigate: (view: WorkspaceSectionId) => void;
}

export function WatchtowerCartridgeView({
  empireSession,
  onTenantUpdated,
  onNavigate,
}: WatchtowerCartridgeViewProps) {
  const tenant = empireSession.tenant;
  const wt = tenant.watchtower;
  const [busy, setBusy] = useState(false);

  const handleAction = async (action: 'sweep' | 'toggle-lockdown') => {
    setBusy(true);
    try {
      const res = await fetch('/api/empire/tenants/watchtower/sweep', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${empireSession.sessionToken}`,
        },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok && data.tenant) {
        onTenantUpdated(data.tenant as EmpireTenantProfile);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden border border-white/12 bg-[#0a0f16]">
        <img
          src={WATCHTOWER_RAMPART_IMG}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-48 select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070b12]/94 via-[#070b12]/76 to-[#070b12]/42"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b12]/90 via-transparent to-[#070b12]/28"
        />

        <div className="relative z-10 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-emerald-400">
              SLOT-10 Cartridge · Defense Watchtower ({tenant.tailnetDomain})
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide mt-1">
              Zero-Trust Tailscale Watchtower
            </h1>
            <p className="text-xs text-neutral-300 mt-1 max-w-2xl">
              Dedicated perimeter defense cartridge guarding {tenant.name}&apos;s Local OS Node, Bifrost
              Bridge, and Edge Command Center.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAction('sweep')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0c121c]/90 hover:bg-[#152030] text-white border border-white/18 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              {busy ? 'Sweeping…' : 'Run Watchtower Sweep'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAction('toggle-lockdown')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border cursor-pointer disabled:opacity-50 ${
                wt.status === 'LOCKDOWN'
                  ? 'bg-emerald-950/65 border-emerald-500/55 text-emerald-200 hover:bg-emerald-950/80'
                  : 'bg-rose-950/65 border-rose-500/55 text-rose-200 hover:bg-rose-950/80'
              }`}
            >
              {wt.status === 'LOCKDOWN' ? (
                <Unlock className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              {wt.status === 'LOCKDOWN' ? 'Release Lockdown' : 'Seal Lockdown'}
            </button>
          </div>
        </div>
      </header>

      {/* Clean 3-Metric Perimeter Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
        <div className="border border-white/12 bg-[#0c1118] p-4">
          <div className="text-[10px] uppercase tracking-wider text-neutral-500">Perimeter Posture</div>
          <div
            className={`mt-1.5 text-xl font-semibold ${
              wt.status === 'LOCKDOWN' ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {wt.status}
          </div>
          <div className="mt-1 text-[11px] text-neutral-400">
            Zero-Trust Mesh: {wt.zeroTrustMeshVerified ? 'VERIFIED' : 'PENDING'}
          </div>
        </div>

        <div className="border border-white/12 bg-[#0c1118] p-4">
          <div className="text-[10px] uppercase tracking-wider text-neutral-500">Blocked Probes (24h)</div>
          <div className="mt-1.5 text-xl font-semibold text-[#d4af37] tabular-nums">
            {wt.blockedProbes24h}
          </div>
          <div className="mt-1 text-[11px] text-neutral-400">
            {tenant.nodes.length} Tailscale Peers Protected
          </div>
        </div>

        <div className="border border-white/12 bg-[#0c1118] p-4">
          <div className="text-[10px] uppercase tracking-wider text-neutral-500">Tailscale ACL Policy</div>
          <div className="mt-1.5 text-xs text-white leading-relaxed break-words">
            {wt.tailscaleAclPolicy}
          </div>
        </div>
      </div>

      {/* Watchtower Alert Stream */}
      <section className="border border-white/12 bg-[#0c1118] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <h2 className="font-display text-base font-semibold text-white">
              Watchtower Telemetry Feed
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('excalibur')}
            className="inline-flex items-center gap-1 font-mono text-xs text-[#d4af37] hover:underline cursor-pointer"
          >
            Open Excalibur Defense Grid
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-2">
          {wt.alerts.map((alert) => (
            <div
              key={alert.id}
              className="flex items-start justify-between gap-3 bg-[#080b10] border border-white/10 px-4 py-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                {alert.severity === 'CRITICAL' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-mono text-[11px] text-neutral-200">
                    {alert.rule} · <span className="text-neutral-500">{alert.sourceNode}</span>
                  </div>
                  <div className="text-xs text-neutral-400 mt-0.5">{alert.detail}</div>
                </div>
              </div>
              <span className="font-mono text-[10px] text-emerald-400 shrink-0 uppercase">
                {alert.mitigated ? 'MITIGATED' : 'OPEN'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
