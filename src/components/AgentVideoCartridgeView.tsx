import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clapperboard,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  AgentVideoProject,
  EcosystemSnapshot,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { AgentIntroVideoStudio } from './AgentIntroVideoStudio.tsx';

interface AgentVideoCartridgeViewProps {
  snapshot: EcosystemSnapshot;
  onNavigate: (view: WorkspaceSectionId) => void;
  onRefresh: () => Promise<void>;
}

export function AgentVideoCartridgeView({
  snapshot,
  onNavigate,
  onRefresh,
}: AgentVideoCartridgeViewProps) {
  const cartridge = snapshot.cartridges.find((c) => c.id === 'agent-video-toolkit');
  const isMounted = cartridge?.status === 'ACTIVE';

  const [project, setProject] = useState<AgentVideoProject | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/agent-video/project');
      const data = await res.json();
      if (!res.ok || !data?.project) {
        setError(data?.error || 'Unable to load Agent Video Toolkit project.');
        return;
      }
      setProject(data.project as AgentVideoProject);
    } catch {
      setError('Network error contacting /api/agent-video/project.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isMounted) return;
    void loadProject();
  }, [isMounted, loadProject]);

  if (!isMounted) {
    return (
      <div className="space-y-6">
        <WorkspaceHeaderBanner
          compact
          kicker="CART-VIDEO-07 · Vault-Only Mountable Cartridge"
          title="Agent Video Toolkit — Cartridge Locked"
          description="Programmatic storyboard compiler, transitions, Gemini TTS voiceover, and WebM exporter isolated inside the Sovereign Cartridge Vault."
        />

        <div className="border border-[#d4af37]/30 bg-[#0b1017] p-8 max-w-2xl space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 shrink-0 border border-[#d4af37]/40 bg-[#121924] flex items-center justify-center">
              <Lock className="w-5 h-5 text-[#d4af37]" />
            </div>
            <div className="space-y-2">
              <div className="text-xs font-mono uppercase tracking-[0.18em] text-[#d4af37]">
                {cartridge?.code || 'CART-VIDEO-07'} · Risk {cartridge?.riskTier || 'L4'} ·{' '}
                {cartridge?.ramFootprintMb ?? 112} MB
              </div>
              <h2 className="font-display text-xl font-semibold text-white">
                Unlock Required in Cartridge Vault
              </h2>
              <p className="text-sm text-neutral-300 leading-relaxed">
                This L4 enterprise cartridge starts locked out of the active workspace rack. Issue an
                Excalibur Bio-Auth lease and mount it from the Cartridge Vault to run the Agent
                Video Toolkit.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('vault')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              Unlock in Cartridge Vault
            </button>
            <button
              type="button"
              onClick={() => onNavigate('excalibur')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-white/15 bg-[#121924] hover:border-[#d4af37]/50 text-neutral-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#d4af37]" />
              Authorize Lease in Excalibur
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <WorkspaceHeaderBanner
        compact
        kicker={`${cartridge?.code || 'CART-VIDEO-07'} · ${cartridge?.enterprise || 'DigitalSamba Media'} · Vault Mounted`}
        title="Agent Video Toolkit Cartridge"
        description="Compile scene compositions from a prompt brief, configure programmatic motion & overlays, synthesize Gemini TTS voiceovers, and export WebM reels."
        meta={
          <div className="flex items-center gap-2 text-xs font-mono text-emerald-300">
            <Clapperboard className="w-4 h-4 text-[#d4af37]" />
            <span>ACTIVE · {cartridge?.ramFootprintMb ?? 112} MB</span>
          </div>
        }
      />

      {notice && (
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadProject()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-rose-400/40 bg-rose-950/40 text-white hover:bg-rose-900/40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {loading && !project ? (
        <div className="border border-white/10 bg-[#0b1017] p-10 flex items-center justify-center gap-2.5 text-xs font-mono text-neutral-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#d4af37]" />
          Mounting Agent Video Toolkit workspace...
        </div>
      ) : project ? (
        <AgentIntroVideoStudio
          project={project}
          onProjectChange={setProject}
          onAppliedToIntro={() => {
            setNotice('Saved composition to Agent Video Toolkit cartridge.');
            void onRefresh();
          }}
        />
      ) : null}
    </div>
  );
}
