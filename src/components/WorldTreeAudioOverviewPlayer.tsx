import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Download,
  Loader2,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';

export interface AudioOverviewTurn {
  speaker: string;
  text: string;
}

interface WorldTreeAudioOverviewPlayerProps {
  audioUrl: string | null;
  turns: AudioOverviewTurn[];
  busy: boolean;
  airGapped: boolean;
  sourceScopeLabel: string;
  onGenerate: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function WorldTreeAudioOverviewPlayer({
  audioUrl,
  turns,
  busy,
  airGapped,
  sourceScopeLabel,
  onGenerate,
}: WorldTreeAudioOverviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<1 | 1.25 | 1.5>(1);
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  return (
    <section
      aria-label="Audio Overview Briefing Studio"
      className="border border-white/10 bg-[#0a0e15] p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <AudioLines className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
            <span className="truncate">Audio Overview</span>
          </div>
          <div className="text-[11px] font-mono text-neutral-400 truncate mt-0.5">
            Merlin &amp; Anya · {sourceScopeLabel}
          </div>
        </div>
        <button
          type="button"
          disabled={busy || airGapped}
          onClick={onGenerate}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          {busy ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Generating…
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              {audioUrl ? 'Regenerate Audio' : 'Generate Briefing'}
            </>
          )}
        </button>
      </div>

      {audioUrl ? (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <audio
            ref={audioRef}
            src={audioUrl}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
            onEnded={() => setPlaying(false)}
          />

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void togglePlay()}
              aria-label={playing ? 'Pause audio overview' : 'Play audio overview'}
              className="w-8 h-8 flex items-center justify-center bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] shrink-0 cursor-pointer transition-colors"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="flex-1 min-w-0 space-y-1">
              <input
                type="range"
                aria-label="Audio briefing timeline"
                min={0}
                max={duration > 0 ? duration : 1}
                step={0.1}
                value={currentTime}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setCurrentTime(next);
                  if (audioRef.current) audioRef.current.currentTime = next;
                }}
                className="w-full accent-[#d4af37] cursor-pointer h-1.5"
              />
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400 tabular-nums">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setRate((r) => (r === 1 ? 1.25 : r === 1.25 ? 1.5 : 1))}
              className="px-2 py-1 text-[11px] font-mono text-neutral-200 bg-[#080b10] border border-white/15 hover:border-[#d4af37]/50 cursor-pointer tabular-nums shrink-0"
              title="Toggle playback speed"
            >
              {rate}x
            </button>

            <a
              href={audioUrl}
              download="worldtree-audio-overview.wav"
              aria-label="Download audio briefing WAV"
              className="p-1.5 text-neutral-300 hover:text-white bg-[#080b10] border border-white/15 hover:border-white/30 shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          </div>

          {turns.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowTranscript((v) => !v)}
                className="text-[11px] font-mono text-[#d4af37] hover:underline cursor-pointer"
              >
                {showTranscript ? 'Hide Dual-Host Transcript' : `Show Transcript (${turns.length} turns)`}
              </button>
              {showTranscript && (
                <div className="mt-2 max-h-40 overflow-y-auto space-y-2 border-t border-white/10 pt-2 text-xs">
                  {turns.map((turn, idx) => (
                    <div key={`turn-${idx}`} className="leading-relaxed">
                      <span
                        className={`font-mono font-semibold mr-1.5 ${
                          turn.speaker === 'Anya' ? 'text-[#38bdf8]' : 'text-[#e5c158]'
                        }`}
                      >
                        {turn.speaker}:
                      </span>
                      <span className="text-neutral-300">{turn.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="text-[11px] text-neutral-500 leading-relaxed">
          Compiles a Dual-Host dialogue grounded in your selected sources using Gemini 3.8 TTS.
        </div>
      )}
    </section>
  );
}
