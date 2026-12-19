import { useCallback, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  FilePlus2,
  Flame,
  FolderSync,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  getCurrentGoogleDriveUser,
  getGoogleDriveAccessToken,
  googleDriveSignIn,
  type GoogleDriveUser,
} from '../services/googleDriveAuth.ts';
import { WorldTreeMarkdownView, type CitedSourceRef } from './WorldTreeMarkdownView.tsx';

export type SkillsStudioTab = 'grill' | 'apple' | 'import';

interface GrillTranscriptEntry {
  role: 'griller' | 'user';
  branch?: string;
  text: string;
}

interface ResolvedDecision {
  branch: string;
  decision: string;
  rationale: string;
}

interface GrillTurnData {
  branchTitle: string;
  question: string;
  rationale: string;
  recommendedOption: string;
  options: string[];
  newlyResolved: ResolvedDecision | null;
  remainingBranches: string[];
  citationIndices: number[];
}

interface AppleCritiquePillar {
  pillar: string;
  posture: string;
  observation: string;
  concreteChanges: string[];
  citationIndices: number[];
}

interface AppleCritiqueResult {
  model: string;
  targetScope: string;
  executiveSummary: string;
  pillars: AppleCritiquePillar[];
  topPriorities: string[];
  markdownReport: string;
  sourcesUsed: CitedSourceRef[];
}

interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
}

interface SkillsNotebookStudioProps {
  tenantId: string;
  nodeId: string;
  sourceIds: string[];
  skillsRepoId: string;
  skillsSourceCount: number;
  airGapped: boolean;
  buildHeaders: () => Record<string, string>;
  onJumpToCitation: (citationRef: CitedSourceRef) => void;
  onSaveSkillNote: (title: string, content: string, targetRepoId?: string) => Promise<boolean>;
  onFocusSkillsNotebook: () => void;
}

const SCOPE_PRESETS = [
  'Entire Camelot-OS UI',
  'Sword & Stone Gate',
  'Bifrost Bridge Carousel',
  'Camelot Castle Workspace',
  'Custom Topic',
] as const;

function getPostureTone(posture: string): string {
  const normalized = posture.toLowerCase();
  if (normalized.includes('strong') || normalized.includes('aligned')) {
    return 'text-emerald-300';
  }
  if (normalized.includes('priority') || normalized.includes('fix') || normalized.includes('critical')) {
    return 'text-rose-300';
  }
  return 'text-amber-300';
}

export function SkillsNotebookStudio({
  tenantId,
  nodeId,
  sourceIds,
  skillsRepoId,
  skillsSourceCount,
  airGapped,
  buildHeaders,
  onJumpToCitation,
  onSaveSkillNote,
  onFocusSkillsNotebook,
}: SkillsNotebookStudioProps) {
  const [activeTab, setActiveTab] = useState<SkillsStudioTab>('grill');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // --- Grill With Me State ---
  const [grillPreset, setGrillPreset] = useState<(typeof SCOPE_PRESETS)[number]>(
    'Entire Camelot-OS UI',
  );
  const [grillCustomFocus, setGrillCustomFocus] = useState('');
  const [grillBusy, setGrillBusy] = useState(false);
  const [grillTranscript, setGrillTranscript] = useState<GrillTranscriptEntry[]>([]);
  const [resolvedDecisions, setResolvedDecisions] = useState<ResolvedDecision[]>([]);
  const [currentTurn, setCurrentTurn] = useState<GrillTurnData | null>(null);
  const [grillSources, setGrillSources] = useState<CitedSourceRef[]>([]);
  const [grillReply, setGrillReply] = useState('');
  const [ledgerExpanded, setLedgerExpanded] = useState(true);
  const [verdictMarkdown, setVerdictMarkdown] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  // --- Apple Design Skill Critique State ---
  const [critiquePreset, setCritiquePreset] = useState<(typeof SCOPE_PRESETS)[number]>(
    'Entire Camelot-OS UI',
  );
  const [critiqueCustomSpec, setCritiqueCustomSpec] = useState('');
  const [critiqueBusy, setCritiqueBusy] = useState(false);
  const [critiqueResult, setCritiqueResult] = useState<AppleCritiqueResult | null>(null);

  // --- Drive & Paste Importer State ---
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [pasteSaving, setPasteSaving] = useState(false);

  const [driveUser, setDriveUser] = useState<GoogleDriveUser | null>(() =>
    getCurrentGoogleDriveUser(),
  );
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveImportingId, setDriveImportingId] = useState<string | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');

  const resolvedFocusArea =
    grillPreset === 'Custom Topic'
      ? grillCustomFocus.trim() || 'Camelot-OS Architecture & UX'
      : grillPreset;

  const resolvedCritiqueScope =
    critiquePreset === 'Custom Topic'
      ? 'Custom Camelot-OS UI Brief'
      : critiquePreset;

  const runGrillTurn = useCallback(
    async (userAnswer?: string) => {
      if (airGapped) return;
      setGrillBusy(true);
      setErrorMsg(null);
      setStatusMsg(null);
      setVerdictMarkdown(null);

      const nextTranscript: GrillTranscriptEntry[] = userAnswer
        ? [
            ...grillTranscript,
            {
              role: 'user',
              branch: currentTurn?.branchTitle,
              text: userAnswer,
            },
          ]
        : grillTranscript;

      try {
        const res = await fetch('/api/worldtree-brain/skills/grill', {
          method: 'POST',
          headers: buildHeaders(),
          body: JSON.stringify({
            tenantId,
            nodeId,
            sourceIds,
            focusArea: resolvedFocusArea,
            transcript: nextTranscript,
            resolvedDecisions,
            compileVerdict: false,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || 'Grill With Me turn failed.');
          return;
        }
        const turn = data.turn as GrillTurnData;
        const used = (data.sourcesUsed || []) as CitedSourceRef[];
        setCurrentTurn(turn);
        setGrillSources(used);
        setGrillReply('');
        setGrillTranscript([
          ...nextTranscript,
          {
            role: 'griller',
            branch: turn.branchTitle,
            text: `${turn.branchTitle}: ${turn.question}`,
          },
        ]);
        if (turn.newlyResolved) {
          setResolvedDecisions((prev) => {
            const exists = prev.some(
              (d) =>
                d.branch.toLowerCase() === turn.newlyResolved!.branch.toLowerCase() &&
                d.decision.toLowerCase() === turn.newlyResolved!.decision.toLowerCase(),
            );
            return exists ? prev : [...prev, turn.newlyResolved!];
          });
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Grill With Me request failed.');
      } finally {
        setGrillBusy(false);
      }
    },
    [
      airGapped,
      buildHeaders,
      currentTurn?.branchTitle,
      grillTranscript,
      nodeId,
      resolvedDecisions,
      resolvedFocusArea,
      sourceIds,
      tenantId,
    ],
  );

  const handleCompileVerdict = async () => {
    if (airGapped) return;
    setGrillBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/worldtree-brain/skills/grill', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          tenantId,
          nodeId,
          sourceIds,
          focusArea: resolvedFocusArea,
          transcript: grillTranscript,
          resolvedDecisions,
          compileVerdict: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not compile Grill With Me verdict.');
        return;
      }
      setVerdictMarkdown(data.verdictMarkdown || '');
      setGrillSources((data.sourcesUsed || []) as CitedSourceRef[]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verdict compilation failed.');
    } finally {
      setGrillBusy(false);
    }
  };

  const handleResetGrill = () => {
    setGrillTranscript([]);
    setResolvedDecisions([]);
    setCurrentTurn(null);
    setVerdictMarkdown(null);
    setGrillReply('');
    setErrorMsg(null);
    setStatusMsg(null);
  };

  const handleRunAppleCritique = async () => {
    if (airGapped) return;
    setCritiqueBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/worldtree-brain/skills/critique', {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({
          tenantId,
          nodeId,
          sourceIds,
          targetScope: resolvedCritiqueScope,
          customSpec: critiqueCustomSpec.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Apple Design Skill critique failed.');
        return;
      }
      setCritiqueResult(data as AppleCritiqueResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Apple Design critique request failed.');
    } finally {
      setCritiqueBusy(false);
    }
  };

  const handleSaveMarkdownToSkillsNotebook = async (title: string, content: string) => {
    setSavingNote(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const ok = await onSaveSkillNote(title, content, skillsRepoId || undefined);
      if (ok) {
        setStatusMsg(`Saved "${title}" into your NotebookLM Skills Notebook.`);
      }
    } finally {
      setSavingNote(false);
    }
  };

  const handleSavePastedSource = async () => {
    if (!pasteTitle.trim() || !pasteContent.trim()) return;
    setPasteSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const ok = await onSaveSkillNote(
        pasteTitle.trim(),
        pasteContent.trim(),
        skillsRepoId || undefined,
      );
      if (ok) {
        setStatusMsg(`Added "${pasteTitle.trim()}" to NotebookLM Skills Notebook.`);
        setPasteTitle('');
        setPasteContent('');
      }
    } finally {
      setPasteSaving(false);
    }
  };

  const fetchDriveFiles = async (forceAuth = false) => {
    setDriveBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let token = getGoogleDriveAccessToken();
      if (!token || forceAuth) {
        const authResult = await googleDriveSignIn();
        token = authResult.accessToken;
        setDriveUser(authResult.user);
      }

      const query =
        "(mimeType='application/vnd.google-apps.document' or mimeType='text/markdown' or mimeType='text/plain') and trashed=false";
      const params = new URLSearchParams({
        q: query,
        fields: 'files(id,name,mimeType,modifiedTime)',
        pageSize: '20',
        orderBy: 'modifiedTime desc',
      });

      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || `Google Drive API returned HTTP ${res.status}`);
      }
      const files = Array.isArray(data.files) ? (data.files as DriveFileItem[]) : [];
      setDriveFiles(files);
      setStatusMsg(
        files.length > 0
          ? `Loaded ${files.length} NotebookLM / Docs sources from Google Drive.`
          : 'Connected to Google Drive, but no Google Docs, Markdown, or text files were found.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not connect to Google Drive. Check popup permissions and Drive OAuth scopes.',
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleImportDriveFile = async (file: DriveFileItem) => {
    setDriveImportingId(file.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let token = getGoogleDriveAccessToken();
      if (!token) {
        const authResult = await googleDriveSignIn();
        token = authResult.accessToken;
        setDriveUser(authResult.user);
      }

      const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
      const url = isGoogleDoc
        ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
        : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`Could not read "${file.name}" from Google Drive (HTTP ${res.status}).`);
      }
      const text = (await res.text()).trim();
      if (!text) {
        throw new Error(`"${file.name}" appears empty.`);
      }

      const cleanTitle = file.name.replace(/\.(md|markdown|txt)$/i, '').trim() || file.name;
      const body = `# ${cleanTitle}\n\n> Imported from Google Drive (${isGoogleDoc ? 'Google Doc' : file.mimeType})\n\n${text}`;
      const ok = await onSaveSkillNote(cleanTitle, body, skillsRepoId || undefined);
      if (ok) {
        setStatusMsg(`Imported "${cleanTitle}" into your NotebookLM Skills Notebook.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive file import failed.');
    } finally {
      setDriveImportingId(null);
    }
  };

  const filteredDriveFiles = driveSearch.trim()
    ? driveFiles.filter((f) => f.name.toLowerCase().includes(driveSearch.trim().toLowerCase()))
    : driveFiles;

  const handleCitationIndexClick = (citationIndex: number, sources: CitedSourceRef[]) => {
    const found = sources.find((s) => s.citationIndex === citationIndex);
    if (found) onJumpToCitation(found);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Skills Notebook Header & Segmented Switch */}
      <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0 bg-[#0b1018]/90">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onFocusSkillsNotebook}
            className="inline-flex items-center gap-1.5 text-left group cursor-pointer min-w-0"
            title="Select all NotebookLM Skills Notebook sources"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
            <span className="text-xs font-semibold text-white group-hover:text-[#e5c158] transition-colors truncate">
              NotebookLM Skills
            </span>
            <span className="text-[11px] font-mono text-neutral-400 tabular-nums shrink-0">
              · {skillsSourceCount}
            </span>
          </button>
          <button
            type="button"
            onClick={onFocusSkillsNotebook}
            className="text-[11px] font-medium text-[#d4af37] hover:text-[#e5c158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Focus Skills
          </button>
        </div>

        {/* Apple-style Segmented Control */}
        <div
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/10"
          role="tablist"
          aria-label="Skills Notebook Modes"
        >
          {(
            [
              { id: 'grill', label: 'Grill Me', icon: Flame },
              { id: 'apple', label: 'Apple HIG', icon: Layers },
              { id: 'import', label: 'Drive & Paste', icon: FolderSync },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer active:scale-[0.98] ${
                  active
                    ? 'bg-[#d4af37] text-[#080b10] font-semibold shadow-sm'
                    : 'text-neutral-300 hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {airGapped && activeTab !== 'import' && (
          <div className="px-3 py-2 rounded-lg border border-amber-400/30 bg-amber-950/25 text-[11px] text-amber-200 leading-relaxed">
            Air-Gapped Local Mode is active. Cloud Gemini execution is paused; Drive/Paste import and local reading remain available.
          </div>
        )}

        {errorMsg && (
          <div className="px-3 py-2 rounded-lg border border-rose-400/35 bg-rose-950/30 text-[11px] text-rose-200 flex items-start gap-2 leading-relaxed">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
            <span className="flex-1 min-w-0">{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="px-3 py-2 rounded-lg border border-emerald-400/30 bg-emerald-950/25 text-[11px] text-emerald-200 flex items-start gap-2 leading-relaxed">
            <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />
            <span className="flex-1 min-w-0">{statusMsg}</span>
          </div>
        )}
      </div>

      {/* TAB 1: GRILL WITH ME */}
      {activeTab === 'grill' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* Scope Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="grill-scope-select"
                className="text-[11px] font-medium text-neutral-400"
              >
                Interview Focus
              </label>
              {grillTranscript.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetGrill}
                  className="inline-flex items-center gap-1 text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <select
              id="grill-scope-select"
              value={grillPreset}
              onChange={(e) =>
                setGrillPreset(e.target.value as (typeof SCOPE_PRESETS)[number])
              }
              className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
            >
              {SCOPE_PRESETS.map((scope) => (
                <option key={scope} value={scope}>
                  {scope}
                </option>
              ))}
            </select>

            {grillPreset === 'Custom Topic' && (
              <input
                type="text"
                value={grillCustomFocus}
                onChange={(e) => setGrillCustomFocus(e.target.value)}
                placeholder="e.g., Bifrost Bridge sigil telemetry & auth handoff"
                className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
              />
            )}

            {!currentTurn && !verdictMarkdown && (
              <button
                type="button"
                disabled={grillBusy || airGapped}
                onClick={() => void runGrillTurn()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-all cursor-pointer active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {grillBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Flame className="w-3.5 h-3.5" />
                )}
                {grillBusy ? 'Probing Skills Notebook…' : 'Start Grill With Me Session'}
              </button>
            )}
          </div>

          {/* Active Interview Turn */}
          {grillBusy && !currentTurn && (
            <div className="py-8 text-center space-y-2 text-xs text-neutral-400">
              <Loader2 className="w-5 h-5 animate-spin text-[#d4af37] mx-auto" />
              <div>Opening adversarial design interview from your Skills Notebook…</div>
            </div>
          )}

          {currentTurn && !verdictMarkdown && (
            <div className="space-y-3.5 pb-3 border-b border-white/10">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#d4af37]">
                  <span className="truncate">{currentTurn.branchTitle}</span>
                  <span className="text-neutral-500 tabular-nums shrink-0">
                    Turn {Math.max(1, Math.ceil(grillTranscript.length / 2))}
                  </span>
                </div>
                <p className="text-[13px] font-medium text-white leading-relaxed">
                  {currentTurn.question}
                </p>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  {currentTurn.rationale}
                </p>

                {currentTurn.citationIndices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {currentTurn.citationIndices.map((idx) => {
                      const ref = grillSources.find((s) => s.citationIndex === idx);
                      return (
                        <button
                          key={`turn-cit-${idx}`}
                          type="button"
                          onClick={() => handleCitationIndexClick(idx, grillSources)}
                          title={ref ? `${ref.title} (${ref.path})` : `Source ${idx}`}
                          className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-[#d4af37]/12 text-[#e5c158] border border-[#d4af37]/30 hover:bg-[#d4af37]/20 transition-colors cursor-pointer tabular-nums"
                        >
                          Source {idx}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Clickable Stance Options */}
              {currentTurn.options.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-neutral-400">
                    Choose a stance or type your own answer
                  </div>
                  {currentTurn.options.map((opt, idx) => {
                    const isRec =
                      currentTurn.recommendedOption &&
                      opt.toLowerCase().trim() ===
                        currentTurn.recommendedOption.toLowerCase().trim();
                    return (
                      <button
                        key={`opt-${idx}`}
                        type="button"
                        disabled={grillBusy || airGapped}
                        onClick={() => void runGrillTurn(opt)}
                        className={`w-full text-left px-3 py-2.5 rounded-xl border text-xs transition-all cursor-pointer active:scale-[0.985] disabled:opacity-45 ${
                          isRec
                            ? 'border-[#d4af37]/45 bg-[#d4af37]/10 text-white hover:bg-[#d4af37]/18'
                            : 'border-white/10 bg-white/[0.03] text-neutral-200 hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="leading-snug">{opt}</span>
                          {isRec && (
                            <span className="text-[10px] font-mono uppercase tracking-wider text-[#e5c158] shrink-0">
                              Recommended
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Custom Answer Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={grillReply}
                  onChange={(e) => setGrillReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && grillReply.trim() && !grillBusy && !airGapped) {
                      e.preventDefault();
                      void runGrillTurn(grillReply.trim());
                    }
                  }}
                  placeholder="Write a custom decision or challenge back…"
                  className="flex-1 min-w-0 rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
                />
                <button
                  type="button"
                  disabled={grillBusy || airGapped || !grillReply.trim()}
                  onClick={() => void runGrillTurn(grillReply.trim())}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
                >
                  {grillBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Probe
                </button>
              </div>

              <button
                type="button"
                disabled={grillBusy || airGapped}
                onClick={() => void handleCompileVerdict()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[#d4af37]/35 bg-[#d4af37]/10 hover:bg-[#d4af37]/20 text-[#e5c158] transition-colors cursor-pointer disabled:opacity-45"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Compile Design Verdict
              </button>
            </div>
          )}

          {/* Compiled Verdict View */}
          {verdictMarkdown && (
            <div className="space-y-3 pb-3 border-b border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#e5c158]">
                  Design Verdict &amp; Spec
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() =>
                      void handleSaveMarkdownToSkillsNotebook(
                        `Grill Verdict · ${resolvedFocusArea}`,
                        verdictMarkdown,
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] cursor-pointer whitespace-nowrap disabled:opacity-45"
                  >
                    <Save className="w-3 h-3" />
                    {savingNote ? 'Saving…' : 'Save to Notebook'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerdictMarkdown(null)}
                    className="px-2 py-1 rounded-lg text-[11px] text-neutral-300 hover:text-white border border-white/15 cursor-pointer"
                  >
                    Continue
                  </button>
                </div>
              </div>

              <WorldTreeMarkdownView
                markdown={verdictMarkdown}
                citations={grillSources}
                onClickCitation={(idx) => handleCitationIndexClick(idx, grillSources)}
                compact
              />
            </div>
          )}

          {/* Decision Tree Ledger */}
          {(resolvedDecisions.length > 0 || (currentTurn?.remainingBranches.length ?? 0) > 0) && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setLedgerExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-neutral-400 hover:text-white cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  {ledgerExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  Decision Tree Ledger
                </span>
                <span className="tabular-nums">
                  {resolvedDecisions.length} locked · {currentTurn?.remainingBranches.length ?? 0} open
                </span>
              </button>

              {ledgerExpanded && (
                <div className="space-y-2.5 pt-1">
                  {resolvedDecisions.map((item, idx) => (
                    <div
                      key={`dec-${idx}`}
                      className="pl-3 border-l-2 border-emerald-400/50 space-y-0.5"
                    >
                      <div className="text-[11px] font-medium text-emerald-300">
                        {item.branch}
                      </div>
                      <div className="text-xs text-white">{item.decision}</div>
                      {item.rationale && (
                        <div className="text-[11px] text-neutral-400">{item.rationale}</div>
                      )}
                    </div>
                  ))}

                  {currentTurn && currentTurn.remainingBranches.length > 0 && (
                    <div className="pt-1 space-y-1">
                      <div className="text-[11px] font-mono text-neutral-500">
                        Next open branches
                      </div>
                      <ul className="space-y-1 text-xs text-neutral-300">
                        {currentTurn.remainingBranches.map((branch, idx) => (
                          <li key={`open-${idx}`} className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#d4af37]/70 shrink-0" />
                            <span className="truncate">{branch}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Grounding intro when idle */}
          {!currentTurn && !verdictMarkdown && !grillBusy && (
            <div className="pt-2 border-t border-white/10 space-y-2 text-xs text-neutral-400 leading-relaxed">
              <div className="text-neutral-200 font-medium">
                Adversarial Design Interrogation
              </div>
              <p>
                Walk down every ambiguous branch of your Camelot-OS UX or architecture one sharp question at a time, grounded directly in your checked NotebookLM Skills sources.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: APPLE DESIGN HIG CRITIQUE */}
      {activeTab === 'apple' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          <div className="space-y-2.5">
            <label
              htmlFor="apple-scope-select"
              className="block text-[11px] font-medium text-neutral-400"
            >
              Apple Human Interface Guidelines Target
            </label>
            <select
              id="apple-scope-select"
              value={critiquePreset}
              onChange={(e) =>
                setCritiquePreset(e.target.value as (typeof SCOPE_PRESETS)[number])
              }
              className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37] cursor-pointer"
            >
              {SCOPE_PRESETS.map((scope) => (
                <option key={scope} value={scope}>
                  {scope}
                </option>
              ))}
            </select>

            <textarea
              rows={3}
              value={critiqueCustomSpec}
              onChange={(e) => setCritiqueCustomSpec(e.target.value)}
              placeholder="Optional: paste a component description, layout question, or interaction concern to audit…"
              className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37] resize-none"
            />

            <button
              type="button"
              disabled={critiqueBusy || airGapped}
              onClick={() => void handleRunAppleCritique()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-all cursor-pointer active:scale-[0.985] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {critiqueBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Layers className="w-3.5 h-3.5" />
              )}
              {critiqueBusy ? 'Running Apple HIG Critique…' : 'Run Apple Design Critique'}
            </button>
          </div>

          {critiqueBusy && (
            <div className="py-8 text-center space-y-2 text-xs text-neutral-400">
              <Loader2 className="w-5 h-5 animate-spin text-[#d4af37] mx-auto" />
              <div>Auditing Clarity, Deference, Vibrancy, Typography &amp; Motion…</div>
            </div>
          )}

          {critiqueResult && !critiqueBusy && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {critiqueResult.targetScope}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                    {critiqueResult.model} · {critiqueResult.sourcesUsed.length} cited sources
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={() =>
                    void handleSaveMarkdownToSkillsNotebook(
                      `Apple HIG Audit · ${critiqueResult.targetScope}`,
                      critiqueResult.markdownReport,
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[#d4af37]/40 bg-[#d4af37]/12 text-[#e5c158] hover:bg-[#d4af37]/20 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
                >
                  <Save className="w-3 h-3" />
                  {savingNote ? 'Saving…' : 'Save Audit'}
                </button>
              </div>

              <p className="text-xs text-neutral-200 leading-relaxed">
                {critiqueResult.executiveSummary}
              </p>

              {critiqueResult.topPriorities.length > 0 && (
                <div className="space-y-1.5 pb-3 border-b border-white/10">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#d4af37]">
                    Highest-Impact Priorities
                  </div>
                  <ol className="space-y-1.5 list-decimal pl-4 text-xs text-neutral-200 leading-relaxed">
                    {critiqueResult.topPriorities.map((p, idx) => (
                      <li key={`prio-${idx}`}>{p}</li>
                    ))}
                  </ol>
                </div>
              )}

              {/* 5 HIG Pillars — clean hairline cadence without nested boxes */}
              <div className="divide-y divide-white/10">
                {critiqueResult.pillars.map((item, idx) => (
                  <div key={`pillar-${idx}`} className="py-3 first:pt-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        {item.pillar}
                      </span>
                      <span
                        className={`text-[11px] font-mono font-medium ${getPostureTone(
                          item.posture,
                        )}`}
                      >
                        {item.posture}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      {item.observation}
                    </p>
                    {item.concreteChanges.length > 0 && (
                      <ul className="space-y-1 pl-3.5 list-disc text-[11px] text-neutral-400 leading-relaxed">
                        {item.concreteChanges.map((change, cIdx) => (
                          <li key={`chg-${cIdx}`}>{change}</li>
                        ))}
                      </ul>
                    )}
                    {item.citationIndices.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {item.citationIndices.map((cIdx) => (
                          <button
                            key={`p-cit-${idx}-${cIdx}`}
                            type="button"
                            onClick={() =>
                              handleCitationIndexClick(cIdx, critiqueResult.sourcesUsed)
                            }
                            className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#d4af37]/12 text-[#e5c158] border border-[#d4af37]/30 hover:bg-[#d4af37]/20 cursor-pointer tabular-nums"
                          >
                            Source {cIdx}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!critiqueResult && !critiqueBusy && (
            <div className="pt-2 border-t border-white/10 space-y-2 text-xs text-neutral-400 leading-relaxed">
              <div className="text-neutral-200 font-medium">
                Apple Human Interface Guidelines Review
              </div>
              <p>
                Evaluates Clarity, Deference, Depth &amp; Vibrancy, Typography, and Ergonomics against your NotebookLM Skills sources and produces concrete refinement actions.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GOOGLE DRIVE & PASTE IMPORT */}
      {activeTab === 'import' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5">
          {/* Google Drive NotebookLM Import */}
          <div className="space-y-2.5 pb-4 border-b border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span className="text-xs font-semibold text-white">
                  Google Drive Sources
                </span>
              </div>
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => void fetchDriveFiles(driveFiles.length === 0)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border border-[#38bdf8]/40 bg-[#38bdf8]/10 hover:bg-[#38bdf8]/20 text-sky-200 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45"
              >
                {driveBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                {driveFiles.length > 0 ? 'Refresh' : 'Connect Drive'}
              </button>
            </div>

            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Import Google Docs, Markdown skill files, or NotebookLM exports directly from your Google Drive into this Skills Notebook.
              {driveUser?.email && (
                <span className="block mt-1 font-mono text-sky-300/90">
                  Signed in as {driveUser.email}
                </span>
              )}
            </p>

            {driveFiles.length > 0 && (
              <div className="space-y-2">
                <input
                  type="search"
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  placeholder="Filter Drive files…"
                  className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#38bdf8]"
                />
                <div className="max-h-56 overflow-y-auto divide-y divide-white/10 rounded-xl border border-white/10 bg-[#080b10]">
                  {filteredDriveFiles.map((file) => {
                    const importing = driveImportingId === file.id;
                    return (
                      <div
                        key={file.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs text-neutral-200 truncate">{file.name}</div>
                          <div className="text-[10px] font-mono text-neutral-500 truncate">
                            {file.mimeType === 'application/vnd.google-apps.document'
                              ? 'Google Doc'
                              : file.mimeType}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(driveImportingId)}
                          onClick={() => void handleImportDriveFile(file)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#e5c158] hover:bg-[#d4af37]/25 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
                        >
                          {importing ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ArrowRight className="w-3 h-3" />
                          )}
                          {importing ? 'Importing…' : 'Import'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Direct Paste from NotebookLM */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <FilePlus2 className="w-3.5 h-3.5 text-[#d4af37]" />
              <span className="text-xs font-semibold text-white">
                Paste NotebookLM Skill or Note
              </span>
            </div>
            <input
              type="text"
              value={pasteTitle}
              onChange={(e) => setPasteTitle(e.target.value)}
              placeholder="Skill or source title (e.g., Spatial HIG Checklist)"
              className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
            />
            <textarea
              rows={6}
              value={pasteContent}
              onChange={(e) => setPasteContent(e.target.value)}
              placeholder="Paste Markdown, skill instructions, or NotebookLM notes here…"
              className="w-full rounded-lg bg-[#080b10] border border-white/15 px-3 py-2 text-xs font-mono text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37] resize-y"
            />
            <button
              type="button"
              disabled={pasteSaving || !pasteTitle.trim() || !pasteContent.trim()}
              onClick={() => void handleSavePastedSource()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-all cursor-pointer active:scale-[0.985] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {pasteSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {pasteSaving ? 'Saving to Skills Notebook…' : 'Save to Skills Notebook'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
