import { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  Lock,
  Power,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  XCircle,
  Zap,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  RiskTier,
  ShadowEffect,
  SovereignClientSession,
} from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { ColabMcpGpuPanel } from './ColabMcpGpuPanel.tsx';

interface VpsControlPlaneViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onNavigateToExcalibur: () => void;
  onRefresh: () => Promise<void>;
}

type ControlTab = 'colab' | 'shadow' | 'epoch' | 'crystal' | 'harness' | 'cli';

const CLI_QUICK_COMMANDS = [
  'help',
  'status',
  'icm status',
  'icm walk',
  'artex status',
  'artex step',
  'artex findings',
  'artex gate',
  'skills stats',
  'skills search security',
  'colab status',
  'colab probe',
  'colab launch a100',
  'colab stop',
  'epoch verify',
  'harness run',
  'cgroup audit',
  'shadow ls',
  'bifrost probe',
  'ledger verify',
  'kba hitl',
  'epoch bump',
];

interface SignedEnvelopeResponse {
  schema_version: 'bifrost/1';
  lane: string;
  routing: {
    tenant_id: string;
    workspace_id: string;
    mission_id: string;
    target: string;
    correlation_id: string;
    idempotency_key?: string;
  };
  payload_hash: string;
  issued_at: string;
  integrity: {
    signer: string;
    signer_public_key: string;
    signature: string;
  };
}

export function VpsControlPlaneView({
  snapshot,
  sovereignSession,
  onNavigateToExcalibur,
  onRefresh,
}: VpsControlPlaneViewProps) {
  const [activeTab, setActiveTab] = useState<ControlTab>('colab');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Shadow Subspace forms
  const [sessionTitle, setSessionTitle] = useState('');
  const [sandboxEngine, setSandboxEngine] = useState<
    'Wasmtime WASI Pill' | 'Firecracker MicroVM (Simulated)'
  >('Wasmtime WASI Pill');
  const [targetSessionId, setTargetSessionId] = useState<string>(
    snapshot.shadowSessions.find((s) => s.status === 'ACTIVE')?.id ?? '',
  );
  const [effectKind, setEffectKind] = useState<ShadowEffect['kind']>('vfs_diff');
  const [effectRisk, setEffectRisk] = useState<RiskTier>('L3');
  const [effectSummary, setEffectSummary] = useState('');

  // Authority Epoch verification & promotion
  const [epochVerifyState, setEpochVerifyState] = useState<{
    valid: boolean;
    verifiedAt: string;
    signatureLengthBytes: number;
  } | null>(null);
  const [promoteBrain, setPromoteBrain] = useState<'open-notebook' | 'notebooklm'>('open-notebook');
  const [promoteMode, setPromoteMode] = useState<'PLANNED' | 'FAILOVER'>('PLANNED');
  const [promoteReason, setPromoteReason] = useState('');

  // Bifrost bifrost/1 Ed25519 Envelope signer/verifier
  const [envLane, setEnvLane] = useState('P1_ACTIONABLE');
  const [envTarget, setEnvTarget] = useState('multivoice-router:/api/bridge/query');
  const [envPayload, setEnvPayload] = useState('{"intent":"sync_voice_route","priority":"high"}');
  const [signedEnvelope, setSignedEnvelope] = useState<SignedEnvelopeResponse | null>(null);
  const [envelopeVerifyResult, setEnvelopeVerifyResult] = useState<{
    valid: boolean;
    reason: string;
    mode: 'intact' | 'tampered';
  } | null>(null);

  // Sovereign CLI console state
  const [cliCommand, setCliCommand] = useState('status');

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  const activeShadowSessions = snapshot.shadowSessions.filter((s) => s.status === 'ACTIVE');
  const resolvedTargetSession =
    activeShadowSessions.find((s) => s.id === targetSessionId)?.id ??
    activeShadowSessions[0]?.id ??
    '';

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-session');
    setFeedback(null);
    try {
      const res = await fetch('/api/bifrost/shadow/sessions', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          title: sessionTitle,
          sandboxEngine,
          allowR6: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSessionTitle('');
      setTargetSessionId(data.session.id);
      setFeedback({
        kind: 'ok',
        text: `Created Shadow Subspace session ${data.session.id} (${data.session.sandboxEngine}, ALLOW_R6=0).`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to create shadow session.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleProposeEffect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedTargetSession) return;
    setBusyId('propose-effect');
    setFeedback(null);
    try {
      const res = await fetch(`/api/bifrost/shadow/sessions/${resolvedTargetSession}/effects`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          kind: effectKind,
          riskTier: effectRisk,
          summary: effectSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setEffectSummary('');
      setFeedback({
        kind: 'ok',
        text: `Proposed ${data.effect.kind} effect ${data.effect.id} (${data.effect.riskTier}) in ${resolvedTargetSession}.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to propose shadow effect.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleShadowEffectAction = async (
    sessionId: string,
    effectId: string,
    action: 'approve' | 'deny',
  ) => {
    setBusyId(`${sessionId}:${effectId}:${action}`);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/bifrost/shadow/sessions/${sessionId}/effects/${effectId}/${action}`,
        {
          method: 'POST',
          headers: authHeaders(),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setFeedback({
        kind: 'ok',
        text: `${action === 'approve' ? 'Approved' : 'Denied'} Shadow effect ${effectId} in ${sessionId}.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Shadow effect action failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSealSession = async (sessionId: string) => {
    setBusyId(`seal:${sessionId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/bifrost/shadow/sessions/${sessionId}/seal`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setFeedback({
        kind: 'ok',
        text: `Sealed Shadow session ${sessionId} and recorded SHA-256 ledger receipt.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to seal Shadow session.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyEpoch = async () => {
    setBusyId('verify-epoch');
    setFeedback(null);
    try {
      const res = await fetch('/api/epoch/verify');
      const data = await res.json();
      setEpochVerifyState({
        valid: Boolean(data.valid),
        verifiedAt: data.verifiedAt,
        signatureLengthBytes: data.signatureLengthBytes,
      });
      setFeedback({
        kind: data.valid ? 'ok' : 'err',
        text: data.valid
          ? `Ed25519 signature VERIFIED for Epoch ${data.epoch} (${data.signatureLengthBytes}-byte signature).`
          : 'Authority Epoch certificate signature verification failed.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Epoch verification failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePromoteEpoch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('promote-epoch');
    setFeedback(null);
    try {
      const res = await fetch('/api/epoch/promote', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          activeBrain: promoteBrain,
          promotionMode: promoteMode,
          reason: promoteReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setPromoteReason('');
      setEpochVerifyState({
        valid: Boolean(data.verified),
        verifiedAt: new Date().toISOString(),
        signatureLengthBytes: 64,
      });
      setFeedback({
        kind: 'ok',
        text: `Signed and promoted authority-epoch/1 certificate for Epoch ${data.authorityEpoch} (${promoteMode} -> ${promoteBrain}).`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Epoch promotion failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSignEnvelope = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('sign-envelope');
    setFeedback(null);
    setEnvelopeVerifyResult(null);
    try {
      const res = await fetch('/api/bifrost/envelopes/sign', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          lane: envLane,
          target: envTarget,
          payload: envPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSignedEnvelope(data.envelope);
      setFeedback({
        kind: 'ok',
        text: `Issued Ed25519-signed bifrost/1 envelope (${data.envelope.lane}) -> ${data.envelope.routing.target}.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Envelope signing failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyEnvelope = async (tamper: boolean) => {
    if (!signedEnvelope) return;
    setBusyId(tamper ? 'verify-tampered' : 'verify-intact');
    try {
      const payloadToVerify = tamper
        ? {
            ...signedEnvelope,
            payload_hash: `sha256:${'f'.repeat(64)}`,
          }
        : signedEnvelope;
      const res = await fetch('/api/bifrost/envelopes/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ envelope: payloadToVerify }),
      });
      const data = await res.json();
      setEnvelopeVerifyResult({
        valid: Boolean(data.valid),
        reason: data.reason,
        mode: tamper ? 'tampered' : 'intact',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAspect = async (aspectId: string) => {
    setBusyId(`aspect:${aspectId}`);
    setFeedback(null);
    try {
      const res = await fetch(`/api/vps/aspects/${aspectId}/toggle`, {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setFeedback({
        kind: 'ok',
        text: `${data.aspect.systemdUnit} transitioned to ${data.aspect.status}.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Aspect toggle failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRunHarness = async () => {
    setBusyId('run-harness');
    setFeedback(null);
    try {
      const res = await fetch('/api/harness/run', { method: 'POST', headers: authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setFeedback({
        kind: data.report.passed === data.report.total ? 'ok' : 'err',
        text: `CAMELOT_OS v1.2 Harness ${data.report.runId} completed: ${data.report.passed}/${data.report.total} checks PASSED.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Contract harness run failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRunCliCommand = async (cmdOverride?: string) => {
    const command = (cmdOverride ?? cliCommand).trim();
    if (!command) return;
    setBusyId('cli-exec');
    setFeedback(null);
    try {
      const res = await fetch('/api/cli/execute', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ command }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          kind: 'err',
          text: data.error || `Command failed (HTTP ${res.status}).`,
        });
      } else {
        setFeedback({
          kind: 'ok',
          text: `Executed "${command}" (receipt ${data.receipt?.receiptHash || 'logged'}).`,
        });
      }
      await onRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'CLI execution failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const enabledAspectCount = snapshot.vpsAspects.filter((a) => a.enabled).length;
  const cert = snapshot.authorityCertificate;

  return (
    <div className="space-y-8">
      {/* Header & Top Metrics */}
      <section className="space-y-5">
        <WorkspaceHeaderBanner
          compact
          kicker="Invisioned Marketing · Camelot-VPS Control Plane"
          title="Colab MCP Cloud GPUs, Shadow Subspace & Ed25519 Epoch"
          description="Orchestrate NVIDIA cloud GPUs included in your Gemini plan via Google Colab MCP, monitor Cybertronia Vmax Hypervisor cgroups, verify v1.2 invariants, and govern Shadow Subspace micro-VMs."
          actions={
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className={sovereignSession ? 'text-emerald-400' : 'text-amber-300'}>
                {sovereignSession
                  ? `Lease Active · ${sovereignSession.operator}`
                  : 'Vault Sealed (Read-Only / L1–L3)'}
              </span>
              {!sovereignSession && (
                <button
                  type="button"
                  onClick={onNavigateToExcalibur}
                  className="px-3.5 py-2 bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Step-Up Bio-Auth
                </button>
              )}
            </div>
          }
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0c0c0f] border border-white/10 p-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Authority Certificate
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-white tabular-nums">
              Epoch #{cert.epoch}
            </div>
            <div className="mt-1 text-xs font-mono text-emerald-400">
              {cert.schemaVersion} · Ed25519
            </div>
          </div>

          <div className="bg-[#0c0c0f] border border-white/10 p-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Shadow Subspace
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-white tabular-nums">
              {activeShadowSessions.length} Active
            </div>
            <div className="mt-1 text-xs font-mono text-neutral-400">
              CAMELOT_SHADOW_ALLOW_R6=0
            </div>
          </div>

          <div className="bg-[#0c0c0f] border border-white/10 p-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Singularity Aspects
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-white tabular-nums">
              {enabledAspectCount} / {snapshot.vpsAspects.length}
            </div>
            <div className="mt-1 text-xs font-mono text-neutral-400">
              vps-hub-cartridge-v1.json
            </div>
          </div>

          <div className="bg-[#0c0c0f] border border-white/10 p-4">
            <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Integration Crystal
            </div>
            <div className="mt-2 font-mono text-xl font-semibold text-white tabular-nums">
              {snapshot.integrationCrystal.length} Repos
            </div>
            <div className="mt-1 text-xs font-mono text-[#d4af37]">
              authority: none (enforced)
            </div>
          </div>
        </div>
      </section>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 border text-xs font-mono flex items-center justify-between gap-4 ${
            feedback.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
              : 'border-rose-500/30 bg-rose-950/20 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-neutral-400 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {(
          [
            { id: 'colab', label: 'Colab MCP Cloud GPU', icon: Zap },
            { id: 'shadow', label: 'Shadow Subspace (shadowd)', icon: Terminal },
            { id: 'epoch', label: 'Ed25519 Epoch & Envelopes', icon: KeyRound },
            { id: 'crystal', label: 'VPS Aspects & Crystal', icon: Cpu },
            { id: 'harness', label: 'Contract Harness (v1.2)', icon: ShieldCheck },
            { id: 'cli', label: 'Sovereign CLI & Hypervisor', icon: Terminal },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-xs font-mono flex items-center gap-2 rounded transition-colors cursor-pointer ${
                active
                  ? 'bg-white/10 text-white border border-white/20'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#d4af37]' : 'text-neutral-500'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div key={activeTab} className="animate-tab-fade-enter">
        {/* TAB 0: GOOGLE COLAB MCP CLOUD GPU ORCHESTRATOR */}
        {activeTab === 'colab' && snapshot.colabMcp && (
          <ColabMcpGpuPanel
            colabMcp={snapshot.colabMcp}
            onRefresh={onRefresh}
            onFeedback={setFeedback}
          />
        )}

      {/* TAB 1: SHADOW SUBSPACE */}
      {activeTab === 'shadow' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleCreateSession}
              className="bg-[#0c0c0f] border border-white/10 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  Spawn Shadow Session
                </h2>
                <span className="text-[11px] font-mono text-emerald-400">ALLOW_R6=0</span>
              </div>
              <p className="text-xs text-neutral-400">
                All browser actions proxy through <code className="font-mono text-neutral-300">/api/bifrost/shadow/*</code>. Untrusted evaluations stay strictly isolated from live binding truth.
              </p>

              <div className="space-y-1.5">
                <label htmlFor="shadow-title" className="block text-xs font-mono text-neutral-400">
                  Session Title
                </label>
                <input
                  id="shadow-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={140}
                  value={sessionTitle}
                  onChange={(e) => setSessionTitle(e.target.value)}
                  placeholder="e.g., Evaluate jcode AST patch in WASI Pill"
                  className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="shadow-engine" className="block text-xs font-mono text-neutral-400">
                  Sandbox Engine
                </label>
                <select
                  id="shadow-engine"
                  value={sandboxEngine}
                  onChange={(e) =>
                    setSandboxEngine(
                      e.target.value as 'Wasmtime WASI Pill' | 'Firecracker MicroVM (Simulated)',
                    )
                  }
                  className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="Wasmtime WASI Pill">Wasmtime WASI Pill (Trusted Pill)</option>
                  <option value="Firecracker MicroVM (Simulated)">
                    Firecracker MicroVM (Untrusted Evaluation)
                  </option>
                </select>
              </div>

              <button
                type="submit"
                disabled={busyId === 'create-session'}
                className="w-full py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-50 text-[#050505] rounded transition-colors cursor-pointer"
              >
                {busyId === 'create-session' ? 'Spawning...' : 'Create Shadow Session'}
              </button>
            </form>

            <form
              onSubmit={handleProposeEffect}
              className="bg-[#0c0c0f] border border-white/10 p-5 space-y-4"
            >
              <h2 className="font-display text-base font-semibold text-white">
                Propose Shadow Effect
              </h2>

              <div className="space-y-1.5">
                <label htmlFor="eff-session" className="block text-xs font-mono text-neutral-400">
                  Target Active Session
                </label>
                <select
                  id="eff-session"
                  value={resolvedTargetSession}
                  onChange={(e) => setTargetSessionId(e.target.value)}
                  className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                >
                  {activeShadowSessions.length === 0 ? (
                    <option value="">No active sessions</option>
                  ) : (
                    activeShadowSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} — {s.title}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="eff-kind" className="block text-xs font-mono text-neutral-400">
                    Effect Kind
                  </label>
                  <select
                    id="eff-kind"
                    value={effectKind}
                    onChange={(e) => setEffectKind(e.target.value as ShadowEffect['kind'])}
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="vfs_diff">vfs_diff</option>
                    <option value="wasm_pill">wasm_pill</option>
                    <option value="policy_probe">policy_probe</option>
                    <option value="net_egress">net_egress</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="eff-tier" className="block text-xs font-mono text-neutral-400">
                    Risk Tier
                  </label>
                  <select
                    id="eff-tier"
                    value={effectRisk}
                    onChange={(e) => setEffectRisk(e.target.value as RiskTier)}
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    {(['L1', 'L2', 'L3', 'L4', 'L5'] as RiskTier[]).map((tier) => (
                      <option key={tier} value={tier}>
                        {tier} {tier === 'L4' || tier === 'L5' ? '(Bio-Auth)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="eff-summary" className="block text-xs font-mono text-neutral-400">
                  Effect Manifest Summary
                </label>
                <textarea
                  id="eff-summary"
                  required
                  minLength={4}
                  maxLength={240}
                  rows={2}
                  value={effectSummary}
                  onChange={(e) => setEffectSummary(e.target.value)}
                  placeholder="Describe bounded dry-run mutation or policy check..."
                  className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <button
                type="submit"
                disabled={!resolvedTargetSession || busyId === 'propose-effect'}
                className="w-full py-2 text-xs font-mono font-medium bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white rounded transition-colors cursor-pointer"
              >
                {busyId === 'propose-effect' ? 'Submitting...' : 'Submit Shadow Effect'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {snapshot.shadowSessions.map((session) => (
              <div
                key={session.id}
                className="bg-[#0c0c0f] border border-white/10 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <div className="flex items-center gap-2.5 text-xs font-mono">
                      <span className="text-[#d4af37]">{session.id}</span>
                      <span className="text-neutral-600">·</span>
                      <span className="text-neutral-300">{session.sandboxEngine}</span>
                      <span className="text-neutral-600">·</span>
                      <span
                        className={
                          session.status === 'ACTIVE' ? 'text-emerald-400' : 'text-neutral-500'
                        }
                      >
                        {session.status}
                      </span>
                    </div>
                    <h3 className="text-base font-medium text-white mt-1">{session.title}</h3>
                  </div>

                  {session.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={busyId === `seal:${session.id}`}
                      onClick={() => void handleSealSession(session.id)}
                      className="px-3 py-1.5 text-xs font-mono border border-white/15 hover:border-[#d4af37]/60 text-neutral-200 hover:text-white flex items-center gap-1.5 rounded cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#d4af37]" />
                      Seal Session
                    </button>
                  )}
                </div>

                {session.effects.length === 0 ? (
                  <div className="text-xs font-mono text-neutral-500 py-2">
                    No effects proposed in this shadow session yet.
                  </div>
                ) : (
                  <div className="divide-y divide-white/10">
                    {session.effects.map((eff) => (
                      <div
                        key={eff.id}
                        className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                            <span className="text-white">{eff.id}</span>
                            <span className="text-neutral-500">{eff.kind}</span>
                            <span
                              className={
                                eff.riskTier === 'L4' || eff.riskTier === 'L5'
                                  ? 'text-amber-300'
                                  : 'text-neutral-400'
                              }
                            >
                              {eff.riskTier}
                            </span>
                            <span className="text-neutral-600">digest:{eff.manifestDigest}</span>
                          </div>
                          <p className="text-sm text-neutral-300">{eff.summary}</p>
                          {eff.decidedBy && (
                            <div className="text-[11px] font-mono text-neutral-500">
                              {eff.status} by {eff.decidedBy}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {eff.status === 'PENDING' && session.status === 'ACTIVE' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === `${session.id}:${eff.id}:approve`}
                                onClick={() =>
                                  void handleShadowEffectAction(session.id, eff.id, 'approve')
                                }
                                className="px-2.5 py-1 text-xs font-mono bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `${session.id}:${eff.id}:deny`}
                                onClick={() =>
                                  void handleShadowEffectAction(session.id, eff.id, 'deny')
                                }
                                className="px-2.5 py-1 text-xs font-mono bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded cursor-pointer"
                              >
                                Deny
                              </button>
                            </>
                          ) : (
                            <span
                              className={`text-xs font-mono ${
                                eff.status === 'APPROVED'
                                  ? 'text-emerald-400'
                                  : eff.status === 'DENIED'
                                    ? 'text-rose-400'
                                    : 'text-neutral-500'
                              }`}
                            >
                              {eff.status}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: SIGNED AUTHORITY EPOCH & BIFROST ENVELOPES */}
      {activeTab === 'epoch' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Live Certificate */}
            <div className="lg:col-span-7 bg-[#0c0c0f] border border-white/10 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="text-xs font-mono text-[#d4af37]">
                    contracts/authority-epoch.schema.json
                  </div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Signed Authority Epoch Certificate (Epoch #{cert.epoch})
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={busyId === 'verify-epoch'}
                  onClick={() => void handleVerifyEpoch()}
                  className="px-3.5 py-2 text-xs font-mono font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {busyId === 'verify-epoch' ? 'Verifying...' : 'Verify Ed25519 Signature'}
                </button>
              </div>

              {epochVerifyState && (
                <div
                  className={`p-3 border text-xs font-mono flex items-center gap-2 ${
                    epochVerifyState.valid
                      ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-950/20 text-rose-300'
                  }`}
                >
                  {epochVerifyState.valid ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {epochVerifyState.valid
                      ? `VALID Ed25519 (${epochVerifyState.signatureLengthBytes} bytes) · Verified at ${new Date(epochVerifyState.verifiedAt).toLocaleTimeString()}`
                      : 'INVALID Ed25519 signature'}
                  </span>
                </div>
              )}

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div className="bg-[#050505] border border-white/10 p-3">
                  <dt className="text-neutral-500">certificateId</dt>
                  <dd className="text-neutral-200 mt-1 break-all">{cert.certificateId}</dd>
                </div>
                <div className="bg-[#050505] border border-white/10 p-3">
                  <dt className="text-neutral-500">activeBrain · promotionMode</dt>
                  <dd className="text-white mt-1">
                    {cert.activeBrain} · <span className="text-[#d4af37]">{cert.promotionMode}</span>
                  </dd>
                </div>
                <div className="bg-[#050505] border border-white/10 p-3 sm:col-span-2">
                  <dt className="text-neutral-500">stateDigest (SHA-256)</dt>
                  <dd className="text-neutral-200 mt-1 break-all">{cert.stateDigest}</dd>
                </div>
                <div className="bg-[#050505] border border-white/10 p-3 sm:col-span-2">
                  <dt className="text-neutral-500">signerPublicKey (32-byte Ed25519)</dt>
                  <dd className="text-emerald-300 mt-1 break-all">{cert.signerPublicKey}</dd>
                </div>
                <div className="bg-[#050505] border border-white/10 p-3 sm:col-span-2">
                  <dt className="text-neutral-500">signature (64-byte Ed25519)</dt>
                  <dd className="text-neutral-300 mt-1 break-all">{cert.signature}</dd>
                </div>
              </dl>
              <p className="text-xs text-neutral-400">Reason: {cert.reason}</p>
            </div>

            {/* Promote Authority Epoch */}
            <form
              onSubmit={handlePromoteEpoch}
              className="lg:col-span-5 bg-[#0c0c0f] border border-white/10 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  Promote Authority Epoch
                </h2>
                <span className="text-[11px] font-mono text-amber-300">Bio-Auth Required</span>
              </div>
              <p className="text-xs text-neutral-400">
                Issues a fresh Ed25519-signed <code className="font-mono text-neutral-300">authority-epoch/1</code> certificate, increments the Authority Epoch, and fences stale external packets.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="promote-brain" className="block text-xs font-mono text-neutral-400">
                    Active Brain
                  </label>
                  <select
                    id="promote-brain"
                    value={promoteBrain}
                    onChange={(e) =>
                      setPromoteBrain(e.target.value as 'open-notebook' | 'notebooklm')
                    }
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="open-notebook">open-notebook</option>
                    <option value="notebooklm">notebooklm</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="promote-mode" className="block text-xs font-mono text-neutral-400">
                    Promotion Mode
                  </label>
                  <select
                    id="promote-mode"
                    value={promoteMode}
                    onChange={(e) => setPromoteMode(e.target.value as 'PLANNED' | 'FAILOVER')}
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="PLANNED">PLANNED</option>
                    <option value="FAILOVER">FAILOVER</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="promote-reason" className="block text-xs font-mono text-neutral-400">
                  Promotion Reason
                </label>
                <input
                  id="promote-reason"
                  type="text"
                  value={promoteReason}
                  onChange={(e) => setPromoteReason(e.target.value)}
                  placeholder="e.g., Planned twin-brain epoch rotation after ledger audit"
                  className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <button
                type="submit"
                disabled={busyId === 'promote-epoch'}
                className="w-full py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-50 text-[#050505] rounded transition-colors cursor-pointer"
              >
                {busyId === 'promote-epoch'
                  ? 'Signing Certificate...'
                  : `Sign & Promote to Epoch #${cert.epoch + 1}`}
              </button>
            </form>
          </div>

          {/* Bifrost bifrost/1 Ed25519 Envelope Signer & Verifier */}
          <div className="bg-[#0c0c0f] border border-white/10 p-5 space-y-4">
            <div className="border-b border-white/10 pb-3">
              <div className="text-xs font-mono text-[#d4af37]">
                contracts/bifrost-envelope.schema.json
              </div>
              <h2 className="font-display text-lg font-semibold text-white">
                Bifrost Ed25519 Signed Envelope Inspector
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleSignEnvelope} className="lg:col-span-5 space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="env-lane" className="block text-xs font-mono text-neutral-400">
                    Priority Lane
                  </label>
                  <select
                    id="env-lane"
                    value={envLane}
                    onChange={(e) => setEnvLane(e.target.value)}
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="P0_CRITICAL">P0_CRITICAL</option>
                    <option value="P1_ACTIONABLE">P1_ACTIONABLE</option>
                    <option value="P2_DIGEST">P2_DIGEST</option>
                    <option value="P3_TELEMETRY">P3_TELEMETRY</option>
                    <option value="P4_RETRY">P4_RETRY</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="env-target" className="block text-xs font-mono text-neutral-400">
                    Destination Target
                  </label>
                  <input
                    id="env-target"
                    type="text"
                    value={envTarget}
                    onChange={(e) => setEnvTarget(e.target.value)}
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="env-payload" className="block text-xs font-mono text-neutral-400">
                    Envelope Payload (&lt; 8 KiB)
                  </label>
                  <textarea
                    id="env-payload"
                    rows={3}
                    value={envPayload}
                    onChange={(e) => setEnvPayload(e.target.value)}
                    className="w-full bg-[#050505] border border-white/15 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyId === 'sign-envelope'}
                  className="w-full py-2 text-xs font-semibold bg-white/10 hover:bg-white/15 text-white rounded transition-colors cursor-pointer"
                >
                  {busyId === 'sign-envelope' ? 'Signing...' : 'Sign bifrost/1 Envelope (Ed25519)'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {signedEnvelope ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === 'verify-intact'}
                        onClick={() => void handleVerifyEnvelope(false)}
                        className="px-3 py-1.5 text-xs font-mono bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 rounded cursor-pointer"
                      >
                        Verify Intact Signature
                      </button>
                      <button
                        type="button"
                        disabled={busyId === 'verify-tampered'}
                        onClick={() => void handleVerifyEnvelope(true)}
                        className="px-3 py-1.5 text-xs font-mono bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Test Tamper Rejection
                      </button>
                    </div>

                    {envelopeVerifyResult && (
                      <div
                        className={`p-3 border text-xs font-mono ${
                          envelopeVerifyResult.valid
                            ? 'border-emerald-500/30 bg-emerald-950/20 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-950/20 text-rose-300'
                        }`}
                      >
                        [{envelopeVerifyResult.mode.toUpperCase()} CHECK] valid=
                        {String(envelopeVerifyResult.valid)} — {envelopeVerifyResult.reason}
                      </div>
                    )}

                    <pre className="bg-[#050505] border border-white/10 p-3 text-[11px] font-mono text-neutral-300 overflow-x-auto max-h-64">
                      {JSON.stringify(signedEnvelope, null, 2)}
                    </pre>
                  </>
                ) : (
                  <div className="h-full min-h-[180px] bg-[#050505] border border-white/10 p-5 flex items-center justify-center text-xs font-mono text-neutral-500">
                    Sign a bifrost/1 envelope to inspect its SHA-256 idempotency key and verify Ed25519 tamper resistance.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VPS ASPECTS & INTEGRATION CRYSTAL */}
      {activeTab === 'crystal' && (
        <div className="space-y-8">
          {/* VPS Hub Singularity Cartridge Aspects */}
          <section className="space-y-4">
            <div className="flex items-end justify-between border-b border-white/10 pb-3">
              <div>
                <div className="text-xs font-mono text-[#d4af37]">
                  cartridges/vps-hub-cartridge-v1.json
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  VPS Hub Singularity Cartridge Aspects
                </h2>
              </div>
              <span className="text-xs font-mono text-neutral-500">
                Toggle requires Sovereign Lease
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {snapshot.vpsAspects.map((aspect) => (
                <div
                  key={aspect.id}
                  className="bg-[#0c0c0f] border border-white/10 p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-neutral-500">{aspect.systemdUnit}</span>
                      <span
                        className={
                          aspect.status === 'HEALTHY'
                            ? 'text-emerald-400'
                            : aspect.status === 'SIMULATED'
                              ? 'text-[#d4af37]'
                              : 'text-neutral-500'
                        }
                      >
                        {aspect.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{aspect.name}</h3>
                    <p className="text-xs text-neutral-400">{aspect.description}</p>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                    <div className="text-[11px] font-mono text-neutral-500">
                      Ports {aspect.ports.join(', ')} · {aspect.healthEndpoint}
                    </div>
                    <button
                      type="button"
                      disabled={busyId === `aspect:${aspect.id}`}
                      onClick={() => void handleToggleAspect(aspect.id)}
                      className="px-2.5 py-1 text-xs font-mono border border-white/15 hover:border-[#d4af37]/60 text-neutral-200 hover:text-white flex items-center gap-1 rounded cursor-pointer shrink-0"
                    >
                      <Power className="w-3 h-3" />
                      {aspect.enabled ? 'Standby' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Integration Crystal Governance Matrix */}
          <section className="space-y-4">
            <div className="border-b border-white/10 pb-3">
              <div className="text-xs font-mono text-[#d4af37]">
                crystal/vps-hub-integration-crystal.json
              </div>
              <h2 className="font-display text-lg font-semibold text-white">
                Integration Crystal Governance Dispositions
              </h2>
            </div>

            <div className="overflow-x-auto bg-[#0c0c0f] border border-white/10">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                    <th className="py-3 px-4">Repository</th>
                    <th className="py-3 px-4">Hub Disposition</th>
                    <th className="py-3 px-4">Authority</th>
                    <th className="py-3 px-4">Binding Requirements</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-xs">
                  {snapshot.integrationCrystal.map((entry) => (
                    <tr key={entry.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono font-medium text-white">{entry.id}</div>
                        <div className="text-neutral-400 mt-0.5">{entry.sourceRole}</div>
                      </td>
                      <td className="py-3 px-4 align-top font-mono text-[#d4af37]">
                        {entry.hubDisposition}
                      </td>
                      <td className="py-3 px-4 align-top font-mono text-rose-300">
                        {entry.authority}
                      </td>
                      <td className="py-3 px-4 align-top font-mono text-neutral-300">
                        {entry.requirements.join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: CAMELOT_OS SADD/LLDD v1.2 CONTRACT HARNESS */}
      {activeTab === 'harness' && (
        <section className="space-y-6">
          <div className="bg-[#0c0c0f] border border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-[#d4af37]">
                CAMELOT_OS · SADD/LLDD v1.2 Verification Harness
              </div>
              <h2 className="font-display text-lg font-semibold text-white mt-1">
                Live Cryptographic &amp; Governance Invariant Proof
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                {snapshot.harnessReport
                  ? `Last run ${snapshot.harnessReport.runId} at ${new Date(snapshot.harnessReport.ranAt).toLocaleTimeString()} · ${snapshot.harnessReport.passed}/${snapshot.harnessReport.total} PASS`
                  : 'Run the live contract harness to verify all six baseline invariants.'}
              </p>
            </div>
            <button
              type="button"
              disabled={busyId === 'run-harness'}
              onClick={() => void handleRunHarness()}
              className="px-4 py-2 text-xs font-semibold uppercase tracking-wider bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-50 text-[#050505] rounded flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {busyId === 'run-harness' ? 'Verifying Contracts...' : 'Run Contract Harness'}
            </button>
          </div>

          <div className="overflow-x-auto bg-[#0c0c0f] border border-white/10">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">Contract ID</th>
                  <th className="py-3 px-4">Invariant</th>
                  <th className="py-3 px-4">Result</th>
                  <th className="py-3 px-4">Runtime Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-xs">
                {(snapshot.harnessReport?.checks || []).map((check) => (
                  <tr key={check.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4 font-mono text-[#d4af37] whitespace-nowrap">
                      {check.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-white">{check.name}</div>
                      <div className="font-mono text-[11px] text-neutral-500 mt-0.5">
                        {check.contractRef}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono whitespace-nowrap">
                      <span
                        className={
                          check.status === 'PASS' ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {check.status} ({check.durationMs}ms)
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-neutral-300">{check.evidence}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 5: BARE-METAL SOVEREIGN CLI & VMAX HYPERVISOR METRICS */}
      {activeTab === 'cli' && (
        <section className="space-y-6">
          {/* Hypervisor Real Telemetry Gauges */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[#0c0c0f] border border-white/10 p-4 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                Cgroup Memory Floor
              </div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                {snapshot.hypervisor?.rssMb ?? snapshot.hub.activeWorkingSetMb} MB
              </div>
              <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#d4af37]"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        4,
                        Math.round(
                          ((snapshot.hypervisor?.rssMb ?? snapshot.hub.activeWorkingSetMb) /
                            (snapshot.hypervisor?.ramCeilingMb ?? 4096)) *
                            100,
                        ),
                      ),
                    )}%`,
                  }}
                />
              </div>
              <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
                Heap {snapshot.hypervisor?.heapUsedMb ?? 0} / {snapshot.hypervisor?.heapTotalMb ?? 0}{' '}
                MB · Ceiling {snapshot.hypervisor?.ramCeilingMb ?? 4096} MB
              </div>
            </div>

            <div className="bg-[#0c0c0f] border border-white/10 p-4 space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                Ouroboros Scheduler
              </div>
              <div className="font-mono text-sm font-semibold text-emerald-400">
                {snapshot.hypervisor?.ouroborosMode ?? 'Bounded Active (4 GB Floor)'}
              </div>
              <div className="text-xs font-mono text-neutral-400 tabular-nums">
                Uptime {snapshot.hypervisor?.uptimeSec ?? snapshot.hub.uptimeSec}s
              </div>
            </div>

            <div className="bg-[#0c0c0f] border border-white/10 p-4 space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                BitNet 1.58b Tier
              </div>
              <div className="font-mono text-sm font-semibold text-[#d4af37]">
                {snapshot.hypervisor?.bitnetState ?? 'Edge Standby (1.58b)'}
              </div>
              <div className="text-xs font-mono text-neutral-400">
                Zero-copy edge quantization
              </div>
            </div>

            <div className="bg-[#0c0c0f] border border-white/10 p-4 space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
                MicroVM Shadow Sessions
              </div>
              <div className="font-mono text-xl font-semibold text-white tabular-nums">
                {snapshot.hypervisor?.activeMicroVmSessions ?? activeShadowSessions.length} Active
              </div>
              <div className="text-xs font-mono text-neutral-400">ALLOW_R6=0 Enforced</div>
            </div>
          </div>

          {/* Allowlisted Sovereign CLI Console */}
          <div className="bg-[#0c0c0f] border border-white/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="text-xs font-mono text-[#d4af37]">
                  Camelot-VPS · Allowlisted Sovereign CLI (Zero Shell Spawning)
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Bare-Metal Hypervisor Command Console
                </h2>
              </div>
              <span className="text-xs font-mono text-neutral-500">
                Every command emits a SHA-256 ledger receipt
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {CLI_QUICK_COMMANDS.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={busyId === 'cli-exec'}
                  onClick={() => {
                    setCliCommand(cmd);
                    void handleRunCliCommand(cmd);
                  }}
                  className="px-2.5 py-1 text-[11px] font-mono border border-white/10 bg-[#050505] hover:border-[#d4af37]/60 text-neutral-300 hover:text-white transition-colors cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleRunCliCommand();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="flex-1 flex items-center bg-[#050505] border border-white/15 px-3 focus-within:border-[#d4af37]">
                <span className="font-mono text-xs text-[#d4af37] mr-2 select-none">
                  camelot@cybertronia:~$
                </span>
                <input
                  type="text"
                  value={cliCommand}
                  onChange={(e) => setCliCommand(e.target.value)}
                  placeholder="Enter allowlisted command (e.g. status, harness run, cgroup audit)..."
                  className="w-full bg-transparent py-2.5 text-xs font-mono text-white placeholder:text-neutral-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'cli-exec' || !cliCommand.trim()}
                className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-50 text-[#050505] transition-colors cursor-pointer shrink-0"
              >
                {busyId === 'cli-exec' ? 'Running...' : 'Execute'}
              </button>
            </form>

            {/* Terminal Output History */}
            <div className="bg-[#050505] border border-white/10 p-4 space-y-4 max-h-96 overflow-y-auto font-mono text-xs">
              {(snapshot.cliHistory || []).length === 0 ? (
                <div className="text-neutral-500">
                  Console ready. Click any quick command above or run &ldquo;help&rdquo; to inspect
                  permitted Camelot-VPS bare-metal commands.
                </div>
              ) : (
                (snapshot.cliHistory || []).map((entry) => (
                  <div key={entry.id} className="space-y-1.5 border-b border-white/5 pb-3 last:border-b-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#d4af37]">
                        $ {entry.command}
                      </span>
                      <span className={entry.ok ? 'text-emerald-400' : 'text-rose-400'}>
                        {entry.ok ? 'OK' : 'REJECTED'} · {entry.actor} · {entry.receiptHash}
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap text-neutral-300 leading-relaxed">
                      {entry.output}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
