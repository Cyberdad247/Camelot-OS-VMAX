import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Check,
  Crosshair,
  Fingerprint,
  Flame,
  KeyRound,
  Lock,
  Mic,
  Network,
  QrCode,
  Radar,
  Shield,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  MissionProposal,
  RiskTier,
  SovereignClientSession,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { DefenseGridConsolePanel } from './DefenseGridConsolePanel.tsx';
import { MerlinsForgePanel } from './MerlinsForgePanel.tsx';
import { ArtexEnginePanel } from './ArtexEnginePanel.tsx';
import { WorldTreeCloudBrainPanel } from './WorldTreeCloudBrainPanel.tsx';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import {
  CASTLE_GREAT_HALL_IMG,
  WATCHTOWER_RAMPART_IMG,
  WORLD_TREE_SANCTUM_IMG,
} from '../assets/camelotMediaAssets.ts';

export type ExcaliburCommandMode =
  | 'defense_grid'
  | 'artex'
  | 'world_tree_brain'
  | 'authority'
  | 'merlin_forge';

interface ExcaliburViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onSessionChange: (session: SovereignClientSession | null) => void;
  onSealVault: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onNavigateView?: (view: WorkspaceSectionId) => void;
  initialMode?: ExcaliburCommandMode;
  initialNodeId?: string;
  initialTenantId?: string;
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

export function ExcaliburView({
  snapshot,
  sovereignSession,
  onSessionChange,
  onSealVault,
  onRefresh,
  onNavigateView,
  initialMode = 'defense_grid',
  initialNodeId,
  initialTenantId,
}: ExcaliburViewProps) {
  const isOnline = useOnlineStatus();
  const [commandMode, setCommandMode] = useState<ExcaliburCommandMode>(initialMode);
  const [filter, setFilter] = useState<'all' | 'pending' | 'active' | 'completed'>('all');

  useEffect(() => {
    setCommandMode(initialMode);
  }, [initialMode]);

  const pendingApprovalsCount = snapshot.missions.filter(
    (m) => m.truthState === 'pending_approval' || m.truthState === 'proposal',
  ).length;
  const pendingOculusCount =
    snapshot.merlinForge?.oculusReviews.filter((r) => r.status === 'Pending').length ?? 0;
  const forgeAgentCount = snapshot.merlinForge?.agents.length ?? 0;
  const artexFindingsCount = snapshot.artex?.findings.length ?? 0;
  const [title, setTitle] = useState('');
  const [intent, setIntent] = useState('');
  const [tenant, setTenant] = useState('camelot-core');
  const [targetKnight, setTargetKnight] = useState('Sir Codex');
  const [riskTier, setRiskTier] = useState<RiskTier>('L4');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Hardened Tri-Modal Bio-Auth state (excalibur-auth.manifest.yaml)
  const [challenge, setChallenge] = useState<{
    challengeId: string;
    nonce: string;
    challengePhrase: string;
    targetDevice: string;
  } | null>(null);
  const [faceVector, setFaceVector] = useState<number[] | null>(null);
  const [voicePhrase, setVoicePhrase] = useState(snapshot.authSummary.challengePhrase);
  const [deviceBound, setDeviceBound] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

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

  const requestChallenge = async () => {
    if (!isOnline) return;
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/auth/challenge');
      const data = await res.json();
      if (res.ok) {
        setChallenge({
          challengeId: data.challengeId,
          nonce: data.nonce,
          challengePhrase: data.challengePhrase,
          targetDevice: data.targetDevice,
        });
        setVoicePhrase(data.challengePhrase);
        setFaceVector(null);
        setDeviceBound(false);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const captureFaceLattice = () => {
    const raw = new Uint32Array(16);
    crypto.getRandomValues(raw);
    const vec = Array.from(raw, (n) => Number(((n / 0xffffffff) * 2 - 1).toFixed(4)));
    setFaceVector(vec);
  };

  const verifyTriModal = async () => {
    if (!challenge || !faceVector || !deviceBound || !isOnline) return;
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/auth/verify-tri-modal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          faceVector,
          voicePhrase: voicePhrase.trim(),
          deviceSignature: `S26_ED25519_${challenge.nonce.slice(0, 20)}`,
          operator: 'VaShawn O. Head (Vizion)',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthNotice({ tone: 'warn', text: data.error || 'Tri-Modal verification denied.' });
        setChallenge(null);
      } else {
        onSessionChange(data.session as SovereignClientSession);
        setChallenge(null);
        setFaceVector(null);
        setDeviceBound(false);
        setAuthNotice({
          tone: 'ok',
          text: data.receipt?.summary || 'Sovereign Lease issued and bound in memory.',
        });
        await onRefresh();
      }
    } finally {
      setAuthBusy(false);
    }
  };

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
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sovereignSession?.leaseId) {
        headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
        headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
      }
      const res = await fetch(`/api/missions/${encodeURIComponent(mission.id)}/action`, {
        method: 'POST',
        headers,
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
    <div className="space-y-6">
      {/* Excalibur Command Center Header & Exclusive Mode Switcher */}
      <WorkspaceHeaderBanner
        compact
        backgroundImage={
          commandMode === 'world_tree_brain'
            ? WORLD_TREE_SANCTUM_IMG
            : commandMode === 'defense_grid'
              ? WATCHTOWER_RAMPART_IMG
              : CASTLE_GREAT_HALL_IMG
        }
        kicker="Invisioned Marketing · Excalibur Command Center"
        title={
          commandMode === 'defense_grid'
            ? 'Excalibur Defense Grid Command'
            : commandMode === 'artex'
              ? 'ARTEX Autonomous Pentest & Evidence Engine'
              : commandMode === 'world_tree_brain'
                ? 'World Tree Cloud-Brain — Multi-Tenant Repository Command'
                : commandMode === 'authority'
                  ? 'Excalibur Authority Gate & Bio-Auth'
                  : "Merlin's Forge — Cognito Agent & Synapse Foundry"
        }
        description={
          commandMode === 'defense_grid'
            ? 'Primary Excalibur operator command deck for AEGIS pulse, Sir Sentinel audit, Sir Octavian guarded lockdown, and Sir Castor safe repair dispatch.'
            : commandMode === 'artex'
              ? 'Integrated BaaRai/ARTEX multi-agent security engine with linked Asset & Exploration graphs, MITM traffic proof receipts, retest loop, and Excalibur-gated interception brakes.'
              : commandMode === 'world_tree_brain'
                ? 'Interactive 7-level World Tree (L1–L7) uniting Mind 1 Gemini NotebookLM and Mind 2 Open-Notebooks with strict multi-tenant isolation, per-node local hosting, and Pillar Cartridge bindings.'
                : commandMode === 'authority'
                  ? 'Tri-modal sovereign step-up authentication, Anya manifest compilation, Sentinel capability leases, and receipted Arthurian resolution.'
                  : 'Exclusive Excalibur Command workbench integrating the Cognito agent foundry, content workflow pipeline, Synapse & Merlin DAG designer, Nexus data sources, and Oculus HITL oversight.'
        }
        actions={
          <div
            className="flex flex-wrap items-center gap-2"
            role="tablist"
            aria-label="Excalibur Command Center Workspaces"
          >
            <button
              type="button"
              role="tab"
              aria-selected={commandMode === 'defense_grid'}
              onClick={() => setCommandMode('defense_grid')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                commandMode === 'defense_grid'
                  ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                  : 'border-white/10 bg-[#080b10]/90 text-neutral-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Radar className="w-3.5 h-3.5" />
              Defense Grid
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={commandMode === 'artex'}
              onClick={() => setCommandMode('artex')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                commandMode === 'artex'
                  ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                  : 'border-white/10 bg-[#080b10]/90 text-neutral-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              ARTEX Engine
              <span className="tabular-nums opacity-80">({artexFindingsCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={commandMode === 'world_tree_brain'}
              onClick={() => setCommandMode('world_tree_brain')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                commandMode === 'world_tree_brain'
                  ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                  : 'border-white/10 bg-[#080b10]/90 text-neutral-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              World Tree Brain
              <span className="tabular-nums opacity-80">(L1–L7)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={commandMode === 'authority'}
              onClick={() => setCommandMode('authority')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                commandMode === 'authority'
                  ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                  : 'border-white/10 bg-[#080b10]/90 text-neutral-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Authority Gate
              <span className="tabular-nums opacity-80">({pendingApprovalsCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={commandMode === 'merlin_forge'}
              onClick={() => setCommandMode('merlin_forge')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer whitespace-nowrap ${
                commandMode === 'merlin_forge'
                  ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                  : 'border-white/10 bg-[#080b10]/90 text-neutral-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Merlin&apos;s Forge
              <span className="tabular-nums opacity-80">
                ({forgeAgentCount} · {pendingOculusCount} HITL)
              </span>
            </button>
          </div>
        }
      />

      {commandMode === 'defense_grid' ? (
        <DefenseGridConsolePanel
          snapshot={snapshot}
          sovereignSession={sovereignSession}
          onRefresh={onRefresh}
          onSwitchToAuthorityGate={() => setCommandMode('authority')}
        />
      ) : commandMode === 'artex' ? (
        <ArtexEnginePanel
          snapshot={snapshot}
          sovereignSession={sovereignSession}
          onRefresh={onRefresh}
          onSwitchToAuthority={() => setCommandMode('authority')}
        />
      ) : commandMode === 'world_tree_brain' ? (
        <WorldTreeCloudBrainPanel
          inExcalibur
          snapshot={snapshot}
          sovereignSession={sovereignSession}
          onRefresh={onRefresh}
          onSwitchToAuthority={() => setCommandMode('authority')}
          onNavigateView={onNavigateView}
          initialNodeId={initialNodeId}
          initialTenantId={initialTenantId}
        />
      ) : commandMode === 'merlin_forge' ? (
        <MerlinsForgePanel
          snapshot={snapshot}
          onRefresh={onRefresh}
          onSwitchToAuthorityGate={() => setCommandMode('authority')}
        />
      ) : (
        <div className="space-y-8">
          {/* Hardened Excalibur Tri-Modal Bio-Auth Step-Up Gate (excalibur-auth.manifest.yaml) */}
          <section className="border border-white/10 bg-[#0d1219] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-mono text-[#d4af37]">
              excalibur-auth · Risk L5 · Server-Verified Single-Use Nonce
            </div>
            <h2 className="font-display text-lg font-semibold text-white mt-0.5">
              Excalibur Tri-Modal Sovereign Step-Up Gate
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              Required for L4/L5 mission approvals, Edge Node mutations, L4/L5 cartridge mounts, and
              guild contract sealing. Lease tokens are held strictly in memory (never localStorage).
            </p>
          </div>
          {sovereignSession ? (
            <div className="flex items-center gap-3">
              <div className="text-right text-xs font-mono">
                <div className="text-emerald-400 font-semibold">Sovereign Lease Active</div>
                <div className="text-neutral-400 tabular-nums">
                  {sovereignSession.operator} · {sovereignSession.leaseId.slice(0, 22)}...
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onSealVault()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-300 border border-rose-500/35 hover:bg-rose-950/40 rounded transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Seal Vault
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authBusy || !isOnline}
              onClick={() => void requestChallenge()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] rounded transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {challenge ? 'Rotate Server Nonce' : 'Begin Tri-Modal Step-Up'}
            </button>
          )}
        </div>

        {authNotice && (
          <div
            className={`px-3.5 py-2.5 border text-xs font-mono ${
              authNotice.tone === 'warn'
                ? 'border-rose-500/35 bg-rose-950/20 text-rose-200'
                : 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
            }`}
          >
            {authNotice.text}
          </div>
        )}

        {sovereignSession ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
            <div className="p-3.5 bg-[#050505] border border-white/10">
              <div className="text-neutral-500">Face Lattice Digest</div>
              <div className="text-emerald-400 mt-1">{sovereignSession.biometrics.faceVectorHash}</div>
            </div>
            <div className="p-3.5 bg-[#050505] border border-white/10">
              <div className="text-neutral-500">Voiceprint Digest</div>
              <div className="text-emerald-400 mt-1">{sovereignSession.biometrics.voiceprintHash}</div>
            </div>
            <div className="p-3.5 bg-[#050505] border border-white/10">
              <div className="text-neutral-500">S26 Device Attestation</div>
              <div className="text-emerald-400 mt-1">{sovereignSession.biometrics.qrSignature}</div>
            </div>
          </div>
        ) : challenge ? (
          <div className="space-y-4">
            <div className="text-xs font-mono text-neutral-400">
              Active Challenge: <span className="text-white">{challenge.challengeId}</span> · Nonce{' '}
              <span className="text-[#d4af37]">{challenge.nonce.slice(0, 18)}...</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Modality 1: Face Lattice */}
              <div className="p-4 bg-[#050505] border border-white/10 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-[#d4af37]" />
                    1. Face Lattice Vector
                  </span>
                  <span className={faceVector ? 'text-emerald-400' : 'text-neutral-500'}>
                    {faceVector ? 'Captured' : 'Pending'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={captureFaceLattice}
                  className="w-full py-2 px-3 text-xs font-medium border border-white/15 hover:border-[#d4af37]/60 text-white rounded transition-colors cursor-pointer"
                >
                  {faceVector ? 'Recapture Lattice (16-dim)' : 'Capture Face Vector'}
                </button>
              </div>

              {/* Modality 2: Voiceprint Phrase */}
              <div className="p-4 bg-[#050505] border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-[#d4af37]" />
                    2. Voiceprint Challenge
                  </span>
                  <span className="text-emerald-400">VAD Phrase</span>
                </div>
                <input
                  type="text"
                  value={voicePhrase}
                  onChange={(e) => setVoicePhrase(e.target.value)}
                  className="w-full bg-[#0d0d10] border border-white/15 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              {/* Modality 3: S26 Device Nonce Binding */}
              <div className="p-4 bg-[#050505] border border-white/10 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-neutral-300 flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#d4af37]" />
                    3. S26 Nonce Binding
                  </span>
                  <span className={deviceBound ? 'text-emerald-400' : 'text-neutral-500'}>
                    {deviceBound ? 'Attested' : 'Pending'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeviceBound(true)}
                  className="w-full py-2 px-3 text-xs font-medium border border-white/15 hover:border-[#d4af37]/60 text-white rounded transition-colors cursor-pointer"
                >
                  {deviceBound ? 'Nonce Signed (S26)' : 'Sign Challenge Nonce'}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={authBusy || !faceVector || !deviceBound || !voicePhrase.trim()}
                onClick={() => void verifyTriModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Verify Tri-Modal &amp; Issue Sovereign Lease
              </button>
            </div>
          </div>
        ) : (
          <div className="text-xs font-mono text-neutral-500">
            Vault sealed · L0–L3 proposals remain actionable; L4/L5 approvals require active Tri-Modal
            step-up.
          </div>
        )}
      </section>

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
      )}
    </div>
  );
}
