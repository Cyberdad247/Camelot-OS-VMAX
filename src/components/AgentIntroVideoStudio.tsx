import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Loader2,
  Mic,
  Music,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Upload,
  Video,
  Wand2,
} from 'lucide-react';
import type {
  AgentVideoBrandTheme,
  AgentVideoProject,
  AgentVideoScene,
  AgentVideoTransition,
  AgentVideoVoiceName,
} from '../shared/types.ts';
import {
  AgentIntroVideoStage,
  computeTotalDuration,
  resolveSceneAtTime,
  type AgentIntroVideoStageHandle,
} from './AgentIntroVideoStage.tsx';

type ToolkitTab = 'video' | 'design' | 'voiceover';

interface AgentIntroVideoStudioProps {
  project: AgentVideoProject;
  onProjectChange: (nextProject: AgentVideoProject) => void;
  onAppliedToIntro?: () => void;
  compactHeader?: boolean;
}

const TRANSITION_OPTIONS: Array<{ id: AgentVideoTransition; label: string }> = [
  { id: 'light-leak', label: 'Light Leak' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'slide-up', label: 'Slide Up' },
  { id: 'blur-fade', label: 'Blur Fade' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'checkerboard', label: 'Checkerboard' },
];

const THEME_OPTIONS: Array<{ id: AgentVideoBrandTheme; label: string; swatch: string }> = [
  { id: 'sovereign-gold', label: 'Sovereign Gold', swatch: '#d4af37' },
  { id: 'excalibur-cyan', label: 'Excalibur Cyan', swatch: '#22d3ee' },
  { id: 'openliberty-emerald', label: 'OpenLiberty Emerald', swatch: '#10b981' },
];

const VOICE_OPTIONS: AgentVideoVoiceName[] = ['Charon', 'Fenrir', 'Zephyr', 'Kore', 'Puck'];

function formatClock(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const frames = Math.floor((s % 1) * 30);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export function AgentIntroVideoStudio({
  project,
  onProjectChange,
  onAppliedToIntro,
}: AgentIntroVideoStudioProps) {
  const [activeTab, setActiveTab] = useState<ToolkitTab>('video');
  const [playing, setPlaying] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);

  // Brief & Storyboard Compiler (/video)
  const [briefDraft, setBriefDraft] = useState(project.brief);
  const [targetDuration, setTargetDuration] = useState(22);
  const [compiling, setCompiling] = useState(false);

  // Voiceover & Music (/generate-voiceover)
  const [ttsBusy, setTtsBusy] = useState(false);
  const [musicBusy, setMusicBusy] = useState(false);
  const [musicPrompt, setMusicPrompt] = useState(
    'Atmospheric dark obsidian electronic pulse with subtle warm brass swells, cinematic tech intro.',
  );

  // Optional AI B-roll & Custom Video Clip
  const [brollPrompt, setBrollPrompt] = useState(
    'Slow orbital flyover above a dark architectural monolith glowing with warm gold and cyan edge beacons, dramatic mist.',
  );
  const [brollBusy, setBrollBusy] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState(project.customVideoUrl ?? '');

  // Persistence & Export
  const [saving, setSaving] = useState(false);
  const [exportState, setExportState] = useState<{ active: boolean; pct: number; error?: string }>({
    active: false,
    pct: 0,
  });
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const stageRef = useRef<AgentIntroVideoStageHandle | null>(null);
  const totalDurationSec = computeTotalDuration(project.scenes);
  const { scene: currentScene } = resolveSceneAtTime(project.scenes, playheadSec);

  const jumpToScene = (sceneIdx: number) => {
    let offset = 0;
    for (let i = 0; i < sceneIdx && i < project.scenes.length; i++) {
      offset += Math.max(2, project.scenes[i].durationSec);
    }
    setPlayheadSec(offset);
    setActiveSceneIdx(sceneIdx);
  };

  const updateScene = (idx: number, patch: Partial<AgentVideoScene>) => {
    const nextScenes = project.scenes.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onProjectChange({ ...project, scenes: nextScenes });
  };

  const handleCompileStoryboard = async () => {
    setCompiling(true);
    setNotice(null);
    try {
      const res = await fetch('/api/agent-video/compile-storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brief: briefDraft,
          brandTheme: project.brandTheme,
          targetDurationSec: targetDuration,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.project) {
        setNotice({ tone: 'err', text: data.error || 'Storyboard compilation failed.' });
        return;
      }
      onProjectChange(data.project as AgentVideoProject);
      setPlayheadSec(0);
      setActiveSceneIdx(0);
      setPlaying(true);
      setNotice({
        tone: 'ok',
        text: `Compiled ${data.project.scenes.length} Remotion scenes from brief via Gemini.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error compiling Agent Video storyboard.' });
    } finally {
      setCompiling(false);
    }
  };

  const handleGenerateVoiceover = async () => {
    setTtsBusy(true);
    setNotice(null);
    try {
      const combined = project.scenes
        .map((s) => s.voiceoverLine.trim())
        .filter(Boolean)
        .join(' ');
      const res = await fetch('/api/agent-video/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice: project.voiceName,
          script: combined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioDataUrl) {
        setNotice({ tone: 'err', text: data.error || 'Voiceover synthesis failed.' });
        return;
      }
      onProjectChange({
        ...project,
        voiceoverAudioDataUrl: data.audioDataUrl,
      });
      setPlayheadSec(0);
      setPlaying(true);
      setSoundEnabled(true);
      setNotice({
        tone: 'ok',
        text: `Generated ${project.voiceName} voiceover WAV (~${data.durationEstimateSec}s) synced to timeline.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error synthesizing voiceover.' });
    } finally {
      setTtsBusy(false);
    }
  };

  const handleGenerateSoundtrack = async () => {
    setMusicBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/gemini/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: musicPrompt, tier: 'clip' }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioDataUrl) {
        setNotice({ tone: 'err', text: data.error || 'Lyria soundtrack generation failed.' });
        return;
      }
      onProjectChange({
        ...project,
        soundtrackAudioDataUrl: data.audioDataUrl,
      });
      setNotice({ tone: 'ok', text: 'Attached Lyria 3 soundtrack with automatic voice ducking.' });
    } catch {
      setNotice({ tone: 'err', text: 'Network error contacting Lyria music engine.' });
    } finally {
      setMusicBusy(false);
    }
  };

  const handleGenerateBroll = async () => {
    setBrollBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/gemini/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: brollPrompt,
          aspectRatio: '16:9',
          duration: '6s',
          resolution: '720p',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.videoDataUrl) {
        setNotice({ tone: 'err', text: data.error || 'AI B-roll video generation failed.' });
        return;
      }
      setCustomUrlInput(data.videoDataUrl);
      onProjectChange({
        ...project,
        backdropMode: 'custom-video',
        customVideoUrl: data.videoDataUrl,
      });
      setNotice({ tone: 'ok', text: 'Generated Omni 1.2 Flash B-roll composite backdrop.' });
    } catch {
      setNotice({ tone: 'err', text: 'Network error generating Omni video B-roll.' });
    } finally {
      setBrollBusy(false);
    }
  };

  const handleLocalClip = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    setCustomUrlInput(blobUrl);
    onProjectChange({
      ...project,
      backdropMode: 'custom-video',
      customVideoUrl: blobUrl,
    });
    setNotice({ tone: 'ok', text: `Mounted local video clip "${file.name}" into composition.` });
  };

  const handleSaveToIntro = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/agent-video/project', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const data = await res.json();
      if (!res.ok || !data.project) {
        setNotice({ tone: 'err', text: data.error || 'Unable to save Intro Video configuration.' });
        return;
      }
      onProjectChange(data.project as AgentVideoProject);
      setNotice({ tone: 'ok', text: 'Saved & applied programmatic Intro Video to the UI gate.' });
      onAppliedToIntro?.();
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving Intro Video configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const editingScene = project.scenes[activeSceneIdx] ?? project.scenes[0];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* LEFT: Live Programmatic Composition Stage + Scene Timeline Scrubber */}
      <div className="xl:col-span-7 space-y-3">
        <div className="border border-white/15 bg-[#06080d] aspect-video overflow-hidden relative">
          <AgentIntroVideoStage
            stageRef={stageRef}
            project={project}
            mode="studio-preview"
            playing={playing}
            currentTimeSec={playheadSec}
            soundEnabled={soundEnabled}
            onTimeChange={(nextSec, idx) => {
              setPlayheadSec(nextSec);
              setActiveSceneIdx(idx);
            }}
            onPlayingChange={setPlaying}
            onExportProgress={setExportState}
          />
        </div>

        {/* Transport & Scrubber Bar */}
        <div className="border border-white/10 bg-[#0a0e15] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlayheadSec(0);
                  setActiveSceneIdx(0);
                }}
                aria-label="Restart composition"
                className="p-1.5 border border-white/15 bg-[#121924] text-neutral-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs text-neutral-300 tabular-nums ml-1">
                {formatClock(playheadSec)} / {formatClock(totalDurationSec)}
              </span>
            </div>

            <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
              {project.fps} fps · Scene {activeSceneIdx + 1}/{project.scenes.length} ·{' '}
              {currentScene.transition}
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={totalDurationSec}
            step={0.05}
            value={playheadSec}
            onChange={(e) => {
              const val = Number(e.target.value);
              setPlayheadSec(val);
              setPlaying(false);
            }}
            aria-label="Scrub intro video timeline"
            className="w-full accent-[#d4af37] cursor-pointer"
          />

          {/* Scene Timeline Segments */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {project.scenes.map((scene, idx) => {
              const active = idx === activeSceneIdx;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => jumpToScene(idx)}
                  className={`px-2.5 py-1.5 text-left border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#121924] border-[#d4af37]/60 text-white'
                      : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#d4af37] tabular-nums">
                    <span>0{idx + 1}. {scene.type}</span>
                    <span>{scene.durationSec}s</span>
                  </div>
                  <div className="text-xs font-medium truncate mt-0.5">{scene.headline}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Save / Apply & WebM Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border border-white/10 bg-[#0b1017] p-3.5">
          <div className="text-xs text-neutral-400">
            Programmatic composition renders directly as the Intro Bio-Auth UI backdrop.
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportState.active}
              onClick={() => void stageRef.current?.exportWebm()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-white/15 bg-[#121924] hover:bg-[#1a2433] text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {exportState.active ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d4af37]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#d4af37]" />
              )}
              {exportState.active ? `Rendering ${exportState.pct}%` : 'Render .WebM'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveToIntro()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Apply to Intro UI
            </button>
          </div>
        </div>

        {exportState.error && (
          <div className="px-3.5 py-2.5 border border-rose-500/40 bg-rose-950/25 text-xs text-rose-200">
            {exportState.error}
          </div>
        )}
        {notice && (
          <div
            className={`px-3.5 py-2.5 border text-xs ${
              notice.tone === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/25 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        )}
      </div>

      {/* RIGHT: Agent Video Toolkit Pipeline Tabs (/video, /design, /generate-voiceover) */}
      <div className="xl:col-span-5 border border-white/10 bg-[#0b1017] flex flex-col">
        <div
          className="grid grid-cols-3 border-b border-white/10 bg-[#080b10]"
          role="tablist"
          aria-label="Agent Video Toolkit commands"
        >
          {(
            [
              { id: 'video', label: 'Storyboard', icon: Film },
              { id: 'design', label: 'Brand & Visuals', icon: Palette },
              { id: 'voiceover', label: 'Voice & Ducking', icon: Mic },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#d4af37] bg-[#0d1219] text-[#e5c158]'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {activeTab === 'video' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="avt-brief" className="text-xs font-medium text-neutral-200">
                    Video Brief Compiler
                  </label>
                  <select
                    value={targetDuration}
                    onChange={(e) => setTargetDuration(Number(e.target.value))}
                    aria-label="Target intro duration"
                    className="bg-[#080b10] border border-white/15 px-2 py-1 text-xs font-mono text-white"
                  >
                    <option value={16}>16s Fast Intro</option>
                    <option value={22}>22s Standard</option>
                    <option value={30}>30s Showcase</option>
                  </select>
                </div>
                <textarea
                  id="avt-brief"
                  rows={3}
                  value={briefDraft}
                  onChange={(e) => setBriefDraft(e.target.value)}
                  placeholder="Describe your product, hardware nodes, or launch message..."
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="button"
                  disabled={compiling || briefDraft.trim().length < 8}
                  onClick={() => void handleCompileStoryboard()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#121924] hover:bg-[#1a2433] border border-[#d4af37]/50 text-[#e5c158] cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {compiling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {compiling ? 'Compiling 4-Scene Storyboard…' : 'Compile Storyboard with Gemini'}
                </button>
              </div>

              {editingScene && (
                <div className="pt-3 border-t border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white">
                      Editing Scene 0{activeSceneIdx + 1} ({editingScene.type})
                    </span>
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                      {editingScene.durationSec}s
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 text-xs">
                      <span className="text-neutral-400">Kicker</span>
                      <input
                        type="text"
                        value={editingScene.kicker}
                        onChange={(e) => updateScene(activeSceneIdx, { kicker: e.target.value })}
                        className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-neutral-400">Transition</span>
                      <select
                        value={editingScene.transition}
                        onChange={(e) =>
                          updateScene(activeSceneIdx, {
                            transition: e.target.value as AgentVideoTransition,
                          })
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                      >
                        {TRANSITION_OPTIONS.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="text-neutral-400">Headline</span>
                    <input
                      type="text"
                      value={editingScene.headline}
                      onChange={(e) => updateScene(activeSceneIdx, { headline: e.target.value })}
                      className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="text-neutral-400">Subtitle</span>
                    <input
                      type="text"
                      value={editingScene.body}
                      onChange={(e) => updateScene(activeSceneIdx, { body: e.target.value })}
                      className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-2 items-end">
                    <label className="col-span-2 space-y-1 text-xs">
                      <span className="text-neutral-400">Voiceover Narration Line</span>
                      <input
                        type="text"
                        value={editingScene.voiceoverLine}
                        onChange={(e) =>
                          updateScene(activeSceneIdx, { voiceoverLine: e.target.value })
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-neutral-400">Duration (s)</span>
                      <input
                        type="number"
                        min={3}
                        max={12}
                        value={editingScene.durationSec}
                        onChange={(e) =>
                          updateScene(activeSceneIdx, {
                            durationSec: Math.max(3, Math.min(12, Number(e.target.value) || 5)),
                          })
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#d4af37]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'design' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-neutral-200">
                  Composition Title
                </label>
                <input
                  type="text"
                  value={project.title}
                  onChange={(e) => onProjectChange({ ...project, title: e.target.value })}
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-neutral-200">Brand Identity Palette</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {THEME_OPTIONS.map((t) => {
                    const active = project.brandTheme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onProjectChange({ ...project, brandTheme: t.id })}
                        className={`flex items-center justify-between px-3 py-2 text-xs border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#121924] border-[#d4af37]/60 text-white'
                            : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 inline-block shrink-0"
                            style={{ backgroundColor: t.swatch }}
                          />
                          {t.label}
                        </span>
                        <span className="font-mono text-[11px]">{active ? 'Active' : 'Select'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="text-xs font-medium text-neutral-200">Shared Brand Overlays</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      { key: 'showLogoWatermark', label: 'Logo Watermark' },
                      { key: 'showVignette', label: 'Edge Vignette' },
                      { key: 'showCaptions', label: 'Sync Captions' },
                      { key: 'duckMusicOnVoice', label: 'Audio Ducking' },
                    ] as const
                  ).map((item) => {
                    const checked = project[item.key];
                    return (
                      <label
                        key={item.key}
                        className="flex items-center justify-between px-2.5 py-2 border border-white/10 bg-[#080b10] cursor-pointer"
                      >
                        <span className="text-neutral-300">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            onProjectChange({ ...project, [item.key]: e.target.checked })
                          }
                          className="accent-[#d4af37] cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-200">Backdrop Layer</span>
                  <div className="flex items-center gap-1 bg-[#080b10] border border-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onProjectChange({ ...project, backdropMode: 'programmatic' })
                      }
                      className={`px-2 py-1 text-[11px] cursor-pointer ${
                        project.backdropMode === 'programmatic'
                          ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                          : 'text-neutral-400'
                      }`}
                    >
                      Programmatic
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onProjectChange({ ...project, backdropMode: 'custom-video' })
                      }
                      className={`px-2 py-1 text-[11px] cursor-pointer ${
                        project.backdropMode === 'custom-video'
                          ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                          : 'text-neutral-400'
                      }`}
                    >
                      Video Composite
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder="https://example.com/broll.mp4"
                    className="flex-1 min-w-[160px] bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = customUrlInput.trim();
                      onProjectChange({
                        ...project,
                        backdropMode: trimmed ? 'custom-video' : 'programmatic',
                        customVideoUrl: trimmed || undefined,
                      });
                    }}
                    className="px-3 py-1.5 text-xs font-medium bg-[#121924] border border-white/15 text-white hover:border-[#d4af37] cursor-pointer whitespace-nowrap"
                  >
                    Apply URL
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] border border-white/15 text-neutral-200 hover:text-white cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                    Clip
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handleLocalClip}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-1.5 pt-1">
                  <input
                    type="text"
                    value={brollPrompt}
                    onChange={(e) => setBrollPrompt(e.target.value)}
                    className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-[#d4af37]"
                  />
                  <button
                    type="button"
                    disabled={brollBusy}
                    onClick={() => void handleGenerateBroll()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#1a2433] border border-white/15 text-neutral-200 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    {brollBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d4af37]" />
                    ) : (
                      <Video className="w-3.5 h-3.5 text-[#d4af37]" />
                    )}
                    {brollBusy ? 'Rendering Omni 1.2 B-Roll…' : 'Generate AI B-Roll (Omni 1.2 Flash)'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'voiceover' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-neutral-200">Narrator Voice</span>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="text-xs font-mono text-[#d4af37] hover:underline cursor-pointer"
                  >
                    {soundEnabled ? 'Audio Active' : 'Muted'}
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {VOICE_OPTIONS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => onProjectChange({ ...project, voiceName: v })}
                      className={`px-2 py-1.5 text-xs border transition-colors cursor-pointer ${
                        project.voiceName === v
                          ? 'bg-[#d4af37] text-[#080b10] border-[#d4af37] font-semibold'
                          : 'bg-[#080b10] text-neutral-300 border-white/15 hover:text-white'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 border border-white/10 bg-[#080b10] space-y-2">
                <div className="text-[11px] font-mono text-neutral-400">
                  Compiled Narration Script ({project.scenes.length} cues)
                </div>
                <div className="text-xs text-neutral-200 leading-relaxed max-h-24 overflow-y-auto">
                  {project.scenes.map((s) => s.voiceoverLine).filter(Boolean).join(' ')}
                </div>
                <button
                  type="button"
                  disabled={ttsBusy}
                  onClick={() => void handleGenerateVoiceover()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {ttsBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {ttsBusy ? 'Synthesizing Voiceover WAV…' : 'Generate Voiceover (Gemini TTS)'}
                </button>
                {project.voiceoverAudioDataUrl && (
                  <div className="text-[11px] font-mono text-emerald-300">
                    Voiceover WAV track synced to timeline playhead.
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-200">Soundtrack &amp; Auto-Ducking</span>
                  <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                    Vol {Math.round(project.soundtrackVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={project.soundtrackVolume}
                  onChange={(e) =>
                    onProjectChange({ ...project, soundtrackVolume: Number(e.target.value) })
                  }
                  aria-label="Soundtrack volume"
                  className="w-full accent-[#d4af37] cursor-pointer"
                />
                <input
                  type="text"
                  value={musicPrompt}
                  onChange={(e) => setMusicPrompt(e.target.value)}
                  className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="button"
                  disabled={musicBusy}
                  onClick={() => void handleGenerateSoundtrack()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#121924] hover:bg-[#1a2433] border border-white/15 text-white cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {musicBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d4af37]" />
                  ) : (
                    <Music className="w-3.5 h-3.5 text-[#d4af37]" />
                  )}
                  {musicBusy ? 'Composing Lyria 3 Track…' : 'Compose Soundtrack (Lyria 3)'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
