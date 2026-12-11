import { useState } from 'react';
import type { FormEvent } from 'react';
import { AudioWaveform, CheckCircle2, Plus, ShieldBan } from 'lucide-react';
import type { EcosystemSnapshot, KbaAudioEnvelope } from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

interface KbaExecutiveViewProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => Promise<void>;
}

const STREAM_TYPES: KbaAudioEnvelope['streamType'][] = [
  'Inbound Mastering',
  'Broadcast Mix',
  'Live Session',
  'Voice Synthesis',
];

const KBA_DIVISIONS = [
  'Executive Knights',
  'Streaming & Customer Ops',
  'Property & Asset Logistics',
] as const;

export function KbaExecutiveView({ snapshot, onRefresh }: KbaExecutiveViewProps) {
  const isOnline = useOnlineStatus();
  const [clientLabel, setClientLabel] = useState('');
  const [streamType, setStreamType] = useState<KbaAudioEnvelope['streamType']>('Inbound Mastering');
  const [assignedKnight, setAssignedKnight] = useState('Malik');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const kbaKnights = snapshot.knights.filter((k) =>
    KBA_DIVISIONS.includes(k.division as (typeof KBA_DIVISIONS)[number]),
  );

  const handleRegisterEnvelope = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientLabel.trim() || !isOnline) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/kba/envelopes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientLabel: clientLabel.trim(),
          streamType,
          assignedKnight,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setClientLabel('');
        setStatusMsg(data.receipt?.summary || 'Audio evidence envelope registered.');
        await onRefresh();
      } else {
        setStatusMsg(data.error || 'Could not register envelope.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (id: string, verdict: 'verify' | 'quarantine') => {
    if (!isOnline) return;
    setBusyId(id);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/kba/envelopes/${encodeURIComponent(id)}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verdict }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg(data.receipt?.summary || `Updated ${id}.`);
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Tenant Context Banner */}
      <section className="border border-white/10 bg-[#0d0d10] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-[#d4af37]">
            Enterprise Cartridge · Tenant info@kickboxaudio.com
          </div>
          <h2 className="font-display text-xl font-semibold text-white mt-1">
            KBA Executive Suite
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            Multi-tenant audio processing cartridge bound to Kyber-768 Bifrost transport and
            encrypted evidence envelope verification
          </p>
        </div>
        <div className="text-right font-mono text-xs text-neutral-400 tabular-nums">
          <div>{kbaKnights.length} Enterprise Knights Assigned</div>
          <div className="text-emerald-400 mt-0.5">
            {snapshot.kbaEnvelopes.filter((e) => e.verificationState === 'Verified').length} Verified
            Envelopes
          </div>
        </div>
      </section>

      {statusMsg && (
        <div className="px-4 py-3 border border-white/10 bg-[#121216] text-xs font-mono text-neutral-200">
          {statusMsg}
        </div>
      )}

      {/* Three Operational Divisions */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {KBA_DIVISIONS.map((divName) => {
          const members = kbaKnights.filter((k) => k.division === divName);
          return (
            <div key={divName} className="border border-white/10 bg-[#0c0c0f] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="font-display text-sm font-semibold text-white">{divName}</h3>
                <span className="text-xs font-mono text-neutral-500 tabular-nums">
                  {members.length} units
                </span>
              </div>
              <div className="space-y-3.5">
                {members.map((knight) => (
                  <div key={knight.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{knight.name}</span>
                      <span className="font-mono text-emerald-400">{knight.status}</span>
                    </div>
                    <div className="text-xs text-neutral-400">{knight.role}</div>
                    <p className="text-xs text-neutral-500 leading-relaxed">{knight.description}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </section>

      {/* Encrypted Audio Evidence Envelopes + Intake */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 border border-white/10 bg-[#0d0d10] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AudioWaveform className="w-4 h-4 text-[#d4af37]" />
            <h3 className="font-display text-base font-semibold text-white">
              Register Audio Envelope
            </h3>
          </div>
          <p className="text-xs text-neutral-400 leading-relaxed">
            Raw audio material never enters broad logs or receipts; only tenant-scoped SHA-256
            evidence digests are recorded.
          </p>

          <form onSubmit={handleRegisterEnvelope} className="space-y-3.5">
            <div>
              <label htmlFor="kba-label" className="block text-xs text-neutral-400 mb-1">
                Session / Asset Label
              </label>
              <input
                id="kba-label"
                type="text"
                value={clientLabel}
                onChange={(e) => setClientLabel(e.target.value)}
                placeholder="e.g. Studio A — Client Vocal Stem"
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div>
              <label htmlFor="kba-stream" className="block text-xs text-neutral-400 mb-1">
                Stream Classification
              </label>
              <select
                id="kba-stream"
                value={streamType}
                onChange={(e) => setStreamType(e.target.value as KbaAudioEnvelope['streamType'])}
                className="w-full bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                {STREAM_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="kba-knight" className="block text-xs text-neutral-400 mb-1">
                Assigned Knight
              </label>
              <select
                id="kba-knight"
                value={assignedKnight}
                onChange={(e) => setAssignedKnight(e.target.value)}
                className="w-full bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                {kbaKnights.map((k) => (
                  <option key={k.id} value={k.name}>
                    {k.name} — {k.role}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting || !clientLabel.trim() || !isOnline}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] text-xs font-semibold rounded transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Register Evidence Envelope
            </button>
          </form>
        </div>

        <div className="xl:col-span-8 border border-white/10 bg-[#0c0c0f]">
          <div className="px-6 py-4 border-b border-white/10">
            <h3 className="font-display text-base font-semibold text-white">
              Encrypted Audio Evidence Registry
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400 font-mono">
                <tr>
                  <th className="py-3 px-5 font-medium">Envelope</th>
                  <th className="py-3 px-5 font-medium">Digest</th>
                  <th className="py-3 px-5 font-medium">State</th>
                  <th className="py-3 px-5 font-medium text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {snapshot.kbaEnvelopes.map((env) => {
                  const stateTone =
                    env.verificationState === 'Verified'
                      ? 'text-emerald-400'
                      : env.verificationState === 'Quarantined'
                        ? 'text-rose-400'
                        : env.verificationState === 'Pending Approval'
                          ? 'text-[#d4af37]'
                          : 'text-neutral-400';

                  return (
                    <tr key={env.id} className="hover:bg-white/[0.03]">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-white">{env.clientLabel}</div>
                        <div className="text-neutral-400 font-mono text-[11px] tabular-nums">
                          {env.id} · {env.streamType} · {env.assignedKnight} · {env.durationLabel}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 font-mono text-neutral-300 tabular-nums">
                        {env.envelopeDigest}
                      </td>
                      <td className={`py-3.5 px-5 font-mono font-medium ${stateTone}`}>
                        {env.verificationState}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === env.id || !isOnline || env.verificationState === 'Verified'}
                            onClick={() => void handleVerify(env.id, 'verify')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-300 border border-emerald-500/30 hover:bg-emerald-950/40 disabled:opacity-35 rounded transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={busyId === env.id || !isOnline || env.verificationState === 'Quarantined'}
                            onClick={() => void handleVerify(env.id, 'quarantine')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-300 border border-rose-500/30 hover:bg-rose-950/40 disabled:opacity-35 rounded transition-colors cursor-pointer"
                          >
                            <ShieldBan className="w-3.5 h-3.5" />
                            Quarantine
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
