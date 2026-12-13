import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Activity,
  AudioWaveform,
  Bot,
  CheckCircle2,
  FileAudio,
  Loader2,
  Plus,
  ShieldBan,
  ShieldCheck,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  KbaAudioEnvelope,
  RiskTier,
  SovereignClientSession,
} from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import {
  BIO_KINETIC_SWARM_KNIGHTS,
  KBA_GENESIS_KNIGHTS_JSONLD,
} from '../data/kickboxAvatarArchitecture.ts';

interface KbaExecutiveViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession?: SovereignClientSession | null;
  onNavigateToExcalibur?: () => void;
  onRefresh: () => Promise<void>;
}

const STREAM_TYPES: KbaAudioEnvelope['streamType'][] = [
  'Inbound Mastering',
  'Broadcast Mix',
  'Live Session',
  'Voice Synthesis',
  'Voice Transcript',
];

const KBA_DIVISIONS = [
  'Executive Knights',
  'Streaming & Customer Ops',
  'Property & Asset Logistics',
] as const;

export function KbaExecutiveView({
  snapshot,
  sovereignSession,
  onNavigateToExcalibur,
  onRefresh,
}: KbaExecutiveViewProps) {
  const isOnline = useOnlineStatus();
  const [clientLabel, setClientLabel] = useState('');
  const [streamType, setStreamType] = useState<KbaAudioEnvelope['streamType']>('Inbound Mastering');
  const [assignedKnight, setAssignedKnight] = useState('Malik');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Gemini audio transcription upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadLabel, setUploadLabel] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [transcribing, setTranscribing] = useState(false);

  // camelot-nanobot task queue state
  const [nanobotObjective, setNanobotObjective] = useState('');
  const [nanobotRisk, setNanobotRisk] = useState<RiskTier>('L2');
  const [addingNanobot, setAddingNanobot] = useState(false);

  const kbaKnights = snapshot.knights.filter((k) =>
    KBA_DIVISIONS.includes(k.division as (typeof KBA_DIVISIONS)[number]),
  );

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  const handleRegisterEnvelope = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientLabel.trim() || !isOnline) return;
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/kba/envelopes', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          clientLabel: clientLabel.trim(),
          streamType,
          assignedKnight,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setClientLabel('');
        setStatusMsg({
          kind: 'ok',
          text: data.receipt?.summary || 'Audio evidence envelope registered.',
        });
        await onRefresh();
      } else {
        setStatusMsg({ kind: 'err', text: data.error || 'Could not register envelope.' });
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
        headers: authHeaders(),
        body: JSON.stringify({ verdict }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({ kind: 'ok', text: data.receipt?.summary || `Updated ${id}.` });
        await onRefresh();
      } else {
        setStatusMsg({ kind: 'err', text: data.error || `Failed to update ${id}.` });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleHitlAction = async (id: string, action: 'benchmark' | 'approve_hitl') => {
    if (!isOnline) return;
    setBusyId(`hitl:${id}:${action}`);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/kba/envelopes/${encodeURIComponent(id)}/hitl`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({
          kind: 'ok',
          text: data.receipt?.summary || `HITL updated for ${id}.`,
        });
        await onRefresh();
      } else {
        setStatusMsg({ kind: 'err', text: data.error || `HITL action failed (${res.status}).` });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleTranscribeAudio = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !isOnline) return;
    if (selectedFile.size > 4 * 1024 * 1024) {
      setStatusMsg({ kind: 'err', text: 'Audio file exceeds the 4 MB upload ceiling.' });
      return;
    }
    setTranscribing(true);
    setStatusMsg(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read audio file.'));
        reader.readAsDataURL(selectedFile);
      });
      const res = await fetch('/api/kba/transcribe', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          clientLabel: uploadLabel.trim() || selectedFile.name,
          mimeType: selectedFile.type || 'audio/wav',
          audioBase64: dataUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: data.error || 'Audio transcription failed.' });
        return;
      }
      setUploadLabel('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setStatusMsg({
        kind: 'ok',
        text: `Transcribed "${data.envelope?.clientLabel}" via ${data.model} and sealed digest ${data.envelope?.envelopeDigest}.`,
      });
      await onRefresh();
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to transcribe audio.',
      });
    } finally {
      setTranscribing(false);
    }
  };

  const handleAddNanobot = async (e: FormEvent) => {
    e.preventDefault();
    if (!nanobotObjective.trim() || !isOnline) return;
    setAddingNanobot(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/kba/nanobots', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          objective: nanobotObjective.trim(),
          riskTier: nanobotRisk,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: data.error || 'Failed to enqueue nanobot task.' });
        return;
      }
      setNanobotObjective('');
      setStatusMsg({ kind: 'ok', text: data.receipt?.summary || 'Nanobot task queued.' });
      await onRefresh();
    } finally {
      setAddingNanobot(false);
    }
  };

  const handleAdvanceNanobot = async (taskId: string) => {
    if (!isOnline) return;
    setBusyId(`bot:${taskId}`);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/kba/nanobots/${encodeURIComponent(taskId)}/advance`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({ kind: 'err', text: data.error || 'Failed to advance nanobot task.' });
        return;
      }
      setStatusMsg({ kind: 'ok', text: data.receipt?.summary || `Advanced ${taskId}.` });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Tenant Context Banner */}
      <WorkspaceHeaderBanner
        compact
        kicker="Invisioned Marketing · Enterprise Cartridge · info@kickboxaudio.com"
        title="KBA Executive Suite & Bifrost HITL Pipeline"
        description="Multi-tenant audio mastering envelopes, Gemini audio transcription, Excalibur HITL approval gates, and camelot-nanobot QA automation."
        meta={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-neutral-300">
            <span>{kbaKnights.length} Enterprise Knights</span>
            <span className="text-neutral-600">·</span>
            <span className="text-emerald-400">
              {snapshot.kbaEnvelopes.filter((e) => e.verificationState === 'Verified').length}{' '}
              Verified Envelopes
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
            <span className={sovereignSession ? 'text-emerald-400' : 'text-amber-300'}>
              {sovereignSession
                ? `Excalibur Lease Active (${sovereignSession.operator})`
                : 'Vault Sealed — Step-Up Needed'}
            </span>
            {!sovereignSession && onNavigateToExcalibur && (
              <button
                type="button"
                onClick={onNavigateToExcalibur}
                className="px-3.5 py-2 bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] font-semibold cursor-pointer whitespace-nowrap"
              >
                Unlock Gate
              </button>
            )}
          </div>
        }
      />

      {statusMsg && (
        <div
          aria-live="polite"
          className={`px-4 py-3 border text-xs font-mono flex items-center justify-between gap-4 ${
            statusMsg.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
              : 'border-rose-500/30 bg-rose-950/20 text-rose-200'
          }`}
        >
          <span>{statusMsg.text}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Encrypted Audio Evidence Envelopes + Intake + Gemini Transcription */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 space-y-6">
          {/* Register Manual Envelope */}
          <div className="border border-white/10 bg-[#0d0d10] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AudioWaveform className="w-4 h-4 text-[#d4af37]" />
              <h3 className="font-display text-base font-semibold text-white">
                Register Audio Envelope
              </h3>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Raw audio never enters broad receipts; only tenant-scoped SHA-256 digests and LUFS
              benchmarks are sealed.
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

          {/* Gemini Audio Transcription Intake */}
          <div className="border border-white/10 bg-[#0d0d10] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <FileAudio className="w-4 h-4 text-[#d4af37]" />
              <h3 className="font-display text-base font-semibold text-white">
                Transcribe Audio Clip
              </h3>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Upload a short WAV, MP3, OGG, or M4A studio note (&le; 4 MB) to transcribe via{' '}
              <code className="font-mono text-neutral-300">gemini-3.5-transcribe</code> and register
              a SHA-256 KBA envelope.
            </p>
            <form onSubmit={handleTranscribeAudio} className="space-y-3">
              <input
                type="text"
                value={uploadLabel}
                onChange={(e) => setUploadLabel(e.target.value)}
                placeholder="Optional mastering note label"
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/wav,audio/mpeg,audio/mp3,audio/ogg,audio/webm,audio/flac,audio/mp4,audio/m4a"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-neutral-300 file:mr-3 file:border file:border-white/15 file:bg-[#050505] file:px-3 file:py-1.5 file:text-xs file:font-mono file:text-[#d4af37] hover:file:border-[#d4af37]"
              />
              <button
                type="submit"
                disabled={transcribing || !selectedFile || !isOnline}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 border border-[#d4af37]/60 bg-[#d4af37]/10 hover:bg-[#d4af37] hover:text-[#050505] disabled:opacity-40 text-[#d4af37] text-xs font-semibold rounded transition-colors cursor-pointer"
              >
                {transcribing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Transcribing...
                  </>
                ) : (
                  <>
                    <FileAudio className="w-3.5 h-3.5" />
                    Transcribe Audio
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Evidence Registry + Bifrost HITL Handshake Table */}
        <div className="xl:col-span-8 border border-white/10 bg-[#0c0c0f] flex flex-col">
          <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-white">
              Encrypted Audio Evidence &amp; HITL Handshake Registry
            </h3>
            <span className="text-[11px] font-mono text-neutral-500">
              Approve Handoff requires Excalibur Sovereign Lease
            </span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-neutral-400 font-mono">
                <tr>
                  <th className="py-3 px-4 font-medium">Envelope &amp; Benchmark</th>
                  <th className="py-3 px-4 font-medium">HITL Stage</th>
                  <th className="py-3 px-4 font-medium">State</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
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

                  const stageLabel = env.hitlStage || 'PENDING_BENCHMARK';

                  return (
                    <tr key={env.id} className="hover:bg-white/[0.03] align-top">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-white">{env.clientLabel}</div>
                        <div className="text-neutral-400 font-mono text-[11px] tabular-nums mt-0.5">
                          {env.id} · {env.streamType} · {env.assignedKnight} · {env.envelopeDigest}
                        </div>
                        {env.benchmarkLufs && (
                          <div className="text-[11px] font-mono text-neutral-500 mt-1">
                            {env.benchmarkLufs}
                          </div>
                        )}
                        {env.transcript && (
                          <div className="mt-2 border-l-2 border-[#d4af37]/60 pl-2.5 text-xs text-neutral-300 leading-relaxed">
                            &ldquo;{env.transcript}&rdquo;
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-neutral-300 whitespace-nowrap">
                        {stageLabel}
                      </td>
                      <td className={`py-3.5 px-4 font-mono font-medium whitespace-nowrap ${stateTone}`}>
                        {env.verificationState}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                          {stageLabel !== 'APPROVED_SEALED' && (
                            <button
                              type="button"
                              disabled={busyId === `hitl:${env.id}:benchmark` || !isOnline}
                              onClick={() => void handleHitlAction(env.id, 'benchmark')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-neutral-200 border border-white/15 hover:border-[#d4af37]/60 disabled:opacity-35 rounded cursor-pointer"
                            >
                              <Activity className="w-3 h-3 text-[#d4af37]" />
                              Benchmark
                            </button>
                          )}
                          {stageLabel !== 'APPROVED_SEALED' && (
                            <button
                              type="button"
                              disabled={busyId === `hitl:${env.id}:approve_hitl` || !isOnline}
                              onClick={() => void handleHitlAction(env.id, 'approve_hitl')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-[#d4af37] border border-[#d4af37]/40 hover:bg-[#d4af37]/15 disabled:opacity-35 rounded cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3" />
                              Approve Handoff
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === env.id || !isOnline || env.verificationState === 'Verified'}
                            onClick={() => void handleVerify(env.id, 'verify')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-300 border border-emerald-500/30 hover:bg-emerald-950/40 disabled:opacity-35 rounded transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Verify
                          </button>
                          <button
                            type="button"
                            disabled={busyId === env.id || !isOnline || env.verificationState === 'Quarantined'}
                            onClick={() => void handleVerify(env.id, 'quarantine')}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-300 border border-rose-500/30 hover:bg-rose-950/40 disabled:opacity-35 rounded transition-colors cursor-pointer"
                          >
                            <ShieldBan className="w-3 h-3" />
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

      {/* camelot-nanobot Task Queue */}
      <section className="border border-white/10 bg-[#0c0c0f] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#d4af37]" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                camelot-nanobot Autonomous Task Queue
              </h3>
              <p className="text-xs text-neutral-400">
                Bounded Kickbox Audio QA &amp; mastering agents (L4/L5 sealing requires Sovereign
                Lease)
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-neutral-500 tabular-nums">
            {(snapshot.kbaNanobots || []).length} tasks tracked
          </span>
        </div>

        <form onSubmit={handleAddNanobot} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={nanobotObjective}
            onChange={(e) => setNanobotObjective(e.target.value)}
            placeholder="Assign a camelot-nanobot QA objective (e.g. Validate Room 2 phase correlation & LUFS)..."
            className="md:col-span-8 bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
          />
          <select
            value={nanobotRisk}
            onChange={(e) => setNanobotRisk(e.target.value as RiskTier)}
            className="md:col-span-2 bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
          >
            {(['L1', 'L2', 'L3', 'L4', 'L5'] as RiskTier[]).map((t) => (
              <option key={t} value={t}>
                {t} {t === 'L4' || t === 'L5' ? '(Lease)' : ''}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={addingNanobot || nanobotObjective.trim().length < 4 || !isOnline}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] text-xs font-semibold rounded cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Queue Task
          </button>
        </form>

        <div className="divide-y divide-white/10 border border-white/10 bg-[#050505]">
          {(snapshot.kbaNanobots || []).map((task) => (
            <div
              key={task.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="text-[#d4af37]">{task.id}</span>
                  <span className="text-neutral-500">·</span>
                  <span className="text-neutral-300">{task.agent}</span>
                  <span className="text-neutral-500">·</span>
                  <span className={task.riskTier === 'L4' || task.riskTier === 'L5' ? 'text-rose-400' : 'text-neutral-400'}>
                    {task.riskTier}
                  </span>
                  <span className="text-neutral-500">·</span>
                  <span
                    className={
                      task.status === 'SEALED'
                        ? 'text-emerald-400'
                        : task.status === 'VERIFIED'
                          ? 'text-[#d4af37]'
                          : 'text-neutral-400'
                    }
                  >
                    {task.status}
                  </span>
                </div>
                <p className="text-xs text-neutral-200">{task.objective}</p>
                {task.receiptHash && (
                  <div className="font-mono text-[11px] text-neutral-500">
                    Sealed Receipt: {task.receiptHash}
                  </div>
                )}
              </div>

              {task.status !== 'SEALED' && (
                <button
                  type="button"
                  disabled={busyId === `bot:${task.id}` || !isOnline}
                  onClick={() => void handleAdvanceNanobot(task.id)}
                  className="px-3 py-1.5 text-xs font-mono border border-[#d4af37]/50 text-[#d4af37] hover:bg-[#d4af37]/15 rounded transition-colors cursor-pointer shrink-0"
                >
                  {task.status === 'QUEUED' ? 'Verify Task' : 'Seal Task'}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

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

      {/* Assimilated Core Ten Genesis JSON-LD Registry & Bio-Kinetic Swarm Rings */}
      <section className="border border-white/10 bg-[#0c0c0f] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Kickbox Audio Genesis JSON-LD Knight Registry &amp; Bio-Kinetic Rings
            </h3>
            <p className="text-xs text-neutral-400">
              Assimilated from <code className="font-mono text-neutral-300">Cyberdad247/Kickbox-audio</code>{' '}
              (<code className="font-mono text-neutral-300">core/knights/index.jsonld</code>) · Hermes
              ingress · {BIO_KINETIC_SWARM_KNIGHTS.length} Bio-Kinetic ring units
            </p>
          </div>
          <span className="font-mono text-xs text-[#d4af37] tabular-nums">
            {KBA_GENESIS_KNIGHTS_JSONLD.length} Genesis Artifacts · 512 MB cgroup ceiling
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400 font-mono">
              <tr>
                <th className="py-2.5 px-3 font-medium">Knight ID</th>
                <th className="py-2.5 px-3 font-medium">Genesis Persona</th>
                <th className="py-2.5 px-3 font-medium">Logic Framework</th>
                <th className="py-2.5 px-3 font-medium">Skill Tier</th>
                <th className="py-2.5 px-3 font-medium">Avatar Class</th>
                <th className="py-2.5 px-3 font-medium">Escalation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono text-[11px]">
              {KBA_GENESIS_KNIGHTS_JSONLD.map((gk) => (
                <tr key={gk.knight_id} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-3 text-[#d4af37]">{gk.knight_id}</td>
                  <td className="py-2.5 px-3 font-sans">
                    <span className="font-medium text-white">{gk.name}</span>
                    <span className="text-neutral-500"> · {gk.role}</span>
                  </td>
                  <td className="py-2.5 px-3 text-neutral-300">{gk.logic_framework}</td>
                  <td className="py-2.5 px-3 text-emerald-400">{gk.skill_graph_tier}</td>
                  <td className="py-2.5 px-3 text-sky-300">{gk.avatarClass}</td>
                  <td className="py-2.5 px-3 text-neutral-400">{gk.escalation_high_priority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
