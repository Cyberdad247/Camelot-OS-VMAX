import {
  Activity,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAssimilationHud } from '../context/AssimilationHudContext.tsx';
import type { EmpireTenantSession, WorkspaceSectionId } from '../shared/types.ts';

interface UnifiedAssimilationHudOverlayProps {
  activeView: WorkspaceSectionId;
  empireSession: EmpireTenantSession | null;
}

const HUD_ENABLED_VIEWS = new Set<WorkspaceSectionId>([
  'empire',
  'icm',
  'knights',
  'citadel3d',
]);

export function UnifiedAssimilationHudOverlay({
  activeView,
  empireSession,
}: UnifiedAssimilationHudOverlayProps) {
  const {
    totalXp,
    level,
    rankTitle,
    rankProgressPct,
    streakCount,
    streakMultiplier,
    streakRemainingSec,
    shieldIntegrityPct,
    audioMuted,
    hudCollapsed,
    libertyRuntime,
    recentEvents,
    toggleAudioMuted,
    toggleHudCollapsed,
    resetStreak,
  } = useAssimilationHud();

  if (!HUD_ENABLED_VIEWS.has(activeView)) {
    return null;
  }

  const effectiveShield = libertyRuntime
    ? Math.round((shieldIntegrityPct * 0.65 + libertyRuntime.shieldIntegrityPct * 0.35))
    : shieldIntegrityPct;

  const shieldStatus =
    effectiveShield >= 80
      ? { label: 'Nominal', colorClass: 'text-emerald-400', barClass: 'bg-emerald-400' }
      : effectiveShield >= 45
        ? { label: 'Strained', colorClass: 'text-amber-300', barClass: 'bg-amber-400' }
        : { label: 'Critical', colorClass: 'text-rose-400', barClass: 'bg-rose-400' };

  const viewTag =
    activeView === 'knights'
      ? 'Sanctum HUD'
      : activeView === 'citadel3d'
        ? 'Citadel 3D HUD'
        : 'Empire Mesh HUD';

  return (
    <aside
      aria-label="Unified Assimilation Protocol HUD"
      className="fixed bottom-16 lg:bottom-4 right-4 z-40 pointer-events-none flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)] sm:max-w-[390px]"
    >
      {/* Floating Combo / XP Feedback Toasts */}
      {recentEvents.length > 0 && (
        <div className="flex flex-col items-end gap-1.5 w-full">
          {recentEvents.map((ev) => (
            <div
              key={ev.id}
              className="pointer-events-none px-3 py-1.5 bg-[#080c14]/92 backdrop-blur-sm border border-[#d4af37]/45 shadow-lg flex items-center justify-between gap-3 text-xs animate-tab-fade-enter"
            >
              <span className="text-neutral-200 truncate max-w-[230px]">{ev.label}</span>
              <span className="font-mono font-semibold tabular-nums text-[#f3d46d] shrink-0">
                +{ev.xpAwarded} XP{ev.multiplier > 1 ? ` · x${ev.multiplier}` : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Main Unified HUD Card */}
      <div className="pointer-events-auto w-full bg-[#070b12]/90 backdrop-blur-md border border-white/15 shadow-2xl text-white">
        {/* Top Bar (always visible) */}
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <Shield className={`w-4 h-4 shrink-0 ${shieldStatus.colorClass}`} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em]">
                <span className="text-[#d4af37] truncate">{viewTag}</span>
                <span className="text-neutral-600" aria-hidden="true">·</span>
                <span className="text-white tabular-nums">
                  Lv.{level} {rankTitle}
                </span>
              </div>
              <div className="font-mono text-[11px] text-neutral-400 tabular-nums truncate">
                {empireSession ? empireSession.tenant.name : 'PWA Shell'} · {totalXp.toLocaleString()} XP
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleAudioMuted}
              aria-label={audioMuted ? 'Unmute audio cues' : 'Mute audio cues'}
              title={audioMuted ? 'Unmute Audio' : 'Mute Audio'}
              className="p-1.5 border border-white/12 bg-[#0c121c] hover:border-white/30 text-neutral-300 hover:text-white transition-colors cursor-pointer"
            >
              {audioMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-neutral-500" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleHudCollapsed}
              aria-expanded={!hudCollapsed}
              aria-label={hudCollapsed ? 'Expand Assimilation HUD' : 'Collapse Assimilation HUD'}
              className="p-1.5 border border-white/12 bg-[#0c121c] hover:border-white/30 text-neutral-300 hover:text-white transition-colors cursor-pointer"
            >
              {hudCollapsed ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Expanded Telemetry & XP Controls */}
        {!hudCollapsed && (
          <div className="p-3.5 space-y-3">
            {/* Shield Telemetry + XP Streak Row */}
            <div className="grid grid-cols-2 gap-3">
              {/* Shield Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                  <span className="text-neutral-400">Shield</span>
                  <span className={shieldStatus.colorClass}>
                    {effectiveShield}% · {shieldStatus.label}
                  </span>
                </div>
                <div className="h-1.5 bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${shieldStatus.barClass}`}
                    style={{ width: `${effectiveShield}%` }}
                  />
                </div>
              </div>

              {/* XP & Streak Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                  <span className="text-neutral-400 flex items-center gap-1">
                    <Flame
                      className={`w-3 h-3 ${
                        streakCount > 0 ? 'text-amber-400' : 'text-neutral-600'
                      }`}
                    />
                    Streak
                  </span>
                  <span className="text-[#f3d46d]">
                    x{streakMultiplier}{' '}
                    {streakRemainingSec > 0 ? `(${streakRemainingSec}s)` : 'Idle'}
                  </span>
                </div>
                <div className="h-1.5 bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#d4af37] transition-all duration-200"
                    style={{ width: `${rankProgressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* OpenLiberty Runtime Metrics Strip */}
            <div className="pt-2.5 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="inline-flex items-center gap-1.5 text-cyan-300">
                  <Cpu className="w-3 h-3" />
                  {libertyRuntime?.serverLabel ?? 'OpenLiberty Runtime'}
                </span>
                <span
                  className={
                    libertyRuntime?.circuitState === 'CLOSED'
                      ? 'text-emerald-400'
                      : libertyRuntime?.circuitState === 'HALF_OPEN'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }
                >
                  {libertyRuntime?.circuitState ?? 'CLOSED'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 font-mono text-[10px] tabular-nums bg-[#05080d] border border-white/8 px-2.5 py-1.5">
                <div>
                  <div className="text-neutral-500">Heap</div>
                  <div className="text-neutral-200">
                    {libertyRuntime ? `${libertyRuntime.heapUsedMb} MB` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">Threads</div>
                  <div className="text-neutral-200">
                    {libertyRuntime
                      ? `${libertyRuntime.threadPoolActive}/${libertyRuntime.threadPoolMax}`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-neutral-500">Throughput</div>
                  <div className="text-cyan-300 flex items-center gap-1">
                    <Activity className="w-2.5 h-2.5" />
                    {libertyRuntime ? `${libertyRuntime.requestsPerSec}/s` : '—'}
                  </div>
                </div>
              </div>
            </div>

            {streakCount > 0 && (
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                <span>{streakCount} chain actions</span>
                <button
                  type="button"
                  onClick={resetStreak}
                  className="text-neutral-400 hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  Reset Streak
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
