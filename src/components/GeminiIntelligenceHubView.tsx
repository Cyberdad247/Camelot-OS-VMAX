import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Scale,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { EcosystemSnapshot } from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';

type HubTab = 'chat' | 'research' | 'docs' | 'decisions' | 'semantic';

interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  groundingMode?: 'none' | 'search' | 'maps';
  webSources?: Array<{ title: string; uri: string }>;
  mapSources?: Array<{ title: string; uri: string; snippets: string[] }>;
}

interface ResearchStep {
  index: number;
  type: string;
  summary: string;
}

interface SavedResearchReport {
  id: string;
  query: string;
  reportText: string;
  createdAt: string;
}

interface SemanticResult {
  id: string;
  title: string;
  category: string;
  text: string;
  similarity: number;
  matchPercent: number;
}

const CHAT_STORAGE_KEY = 'camelot_gemini_chat_history_v1';
const RESEARCH_STORAGE_KEY = 'camelot_gemini_research_v1';

const SYSTEM_PRESETS: Record<string, string> = {
  architect:
    'You are Merlin, Chief Sovereign Systems Architect of Camelot-OS (Invisioned Marketing). Answer crisply with concrete architectural detail, tradeoffs, and clear next steps.',
  strategist:
    'You are the Executive Portfolio & Growth Strategist for Invisioned Marketing. Deliver sharp positioning, client conversion insights, and measurable execution plans.',
  security:
    'You are Gideon, Independent Security Verifier for Camelot-OS. Focus on threat modeling, zero-trust boundaries, audit evidence, and concrete mitigations.',
};

interface DecisionPreset {
  id: string;
  label: string;
  input: string;
  noulPrompt: string;
  choicePrompt: string;
  choiceOptions: Record<string, string>;
  scorePrompt: string;
  scoreRubric: string[];
}

const DECISION_PRESETS: DecisionPreset[] = [
  {
    id: 'lead_triage',
    label: 'Client Lead Triage',
    input:
      'Enterprise CTO inquiring about an autonomous multi-agent workflow audit and bespoke 3D product configurator. Timeline is 6 weeks, budget $45k, ready to sign NDA this Friday.',
    noulPrompt: 'Is this an enterprise-ready high-intent buyer?',
    choicePrompt: 'Which Camelot-OS service pillar should own this inquiry?',
    choiceOptions: {
      agentic_systems: 'Multi-agent workflows, ICM automation, and AI engineering.',
      creative_3d: '3D product configurators, interactive web, and brand media.',
      security_audit: 'ARTEX pentesting, zero-trust architecture, and compliance.',
      other: 'General inquiry outside primary pillars.',
    },
    scorePrompt: 'Rate deal urgency and strategic fit on the rubric.',
    scoreRubric: [
      'Low fit: exploratory with unclear scope or budget.',
      'Moderate fit: valid need but distant timeline.',
      'Strong fit: clear technical scope and realistic budget.',
      'Priority enterprise deal: urgent timeline, executive sponsor, clear budget.',
    ],
  },
  {
    id: 'mission_gate',
    label: 'Mission Risk Gate',
    input:
      'Proposed automated task will rotate production API credentials, modify firewall rules on Cybertronia Hub, and deploy updated router tables across all 4 Bifrost gateways.',
    noulPrompt: 'Does this action require Excalibur human bio-auth approval before execution?',
    choicePrompt: 'Which risk domain is primarily affected by this proposal?',
    choiceOptions: {
      infrastructure: 'Servers, firewalls, networking, or routing tables.',
      credentials: 'Keys, secrets, leases, or identity material.',
      content_only: 'Read-only summaries, drafts, or portfolio copy.',
      other: 'Other operational domain.',
    },
    scorePrompt: 'Assess blast-radius severity if this proposal misfires.',
    scoreRubric: [
      'Negligible: easily reversible cosmetic effect.',
      'Contained: single non-critical component impacted.',
      'High: multi-service outage or security boundary drift.',
      'Critical: full sovereign control plane or credential compromise.',
    ],
  },
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
  };
  return map[ext] || 'application/octet-stream';
}

interface GeminiIntelligenceHubViewProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => void;
}

export const GeminiIntelligenceHubView: React.FC<GeminiIntelligenceHubViewProps> = ({
  snapshot,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('chat');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // --- 1. Multi-Model Council Chat + Grounding ---
  const [chatModel, setChatModel] = useState('gemini-4-hydrogen');
  const [groundingMode, setGroundingMode] = useState<'none' | 'search' | 'maps'>('none');
  const [systemPreset, setSystemPreset] = useState<keyof typeof SYSTEM_PRESETS>('architect');
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>(() => {
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ChatTurn[]) : [];
    } catch {
      return [];
    }
  });
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatHistory.slice(-30)));
    } catch {
      // ignore quota
    }
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // --- 2. Deep Research Agent ---
  const [researchQuery, setResearchQuery] = useState(
    'Compare modern agentic context engineering patterns (AGENTS.md, MCP servers, and folder-based skill hierarchies) for enterprise software teams in 2026.',
  );
  const [researchFormat, setResearchFormat] = useState<'executive' | 'technical' | 'competitive'>(
    'technical',
  );
  const [researchJobId, setResearchJobId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string>('idle');
  const [researchSteps, setResearchSteps] = useState<ResearchStep[]>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchImages, setResearchImages] = useState<Array<{ mimeType: string; dataUrl: string }>>(
    [],
  );
  const [savedReports, setSavedReports] = useState<SavedResearchReport[]>(() => {
    try {
      const raw = localStorage.getItem(RESEARCH_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedResearchReport[]) : [];
    } catch {
      return [];
    }
  });

  // Poll active Deep Research interaction
  useEffect(() => {
    if (!researchJobId || researchStatus === 'completed' || researchStatus === 'failed') return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`/api/gemini/deep-research/${encodeURIComponent(researchJobId)}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMessage(data.error || 'Failed to poll Deep Research status.');
          setResearchStatus('failed');
          return;
        }
        setResearchStatus(data.status || 'in_progress');
        setResearchSteps(Array.isArray(data.steps) ? data.steps : []);
        if (data.reportText) setResearchReport(data.reportText);
        if (Array.isArray(data.images)) setResearchImages(data.images);

        if (data.status === 'completed' && data.reportText) {
          setSavedReports((prev) => {
            const next = [
              {
                id: researchJobId,
                query: researchQuery,
                reportText: data.reportText,
                createdAt: new Date().toISOString(),
              },
              ...prev.filter((r) => r.id !== researchJobId),
            ].slice(0, 8);
            try {
              localStorage.setItem(RESEARCH_STORAGE_KEY, JSON.stringify(next));
            } catch {
              // ignore
            }
            return next;
          });
          setStatusMessage('Deep Research completed and archived locally.');
          onRefresh();
        } else if (data.status === 'failed') {
          setErrorMessage(data.error || 'Deep Research interaction failed.');
        }
      } catch {
        // transient poll error; retry on next tick
      }
    };

    const timer = window.setInterval(() => void poll(), 5000);
    void poll();
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [researchJobId, researchStatus, researchQuery, onRefresh]);

  // --- 3. Document & File Analyzer ---
  const [docFileName, setDocFileName] = useState('');
  const [docMimeType, setDocMimeType] = useState('application/pdf');
  const [docBase64, setDocBase64] = useState<string | null>(null);
  const [docTask, setDocTask] = useState<'summarize' | 'extract' | 'qa'>('summarize');
  const [docQuestion, setDocQuestion] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docOutput, setDocOutput] = useState('');

  // --- 4. Sort, Score & Decide (gemini-decision-1) ---
  const [decisionInput, setDecisionInput] = useState(DECISION_PRESETS[0].input);
  const [noulPrompt, setNoulPrompt] = useState(DECISION_PRESETS[0].noulPrompt);
  const [choicePrompt, setChoicePrompt] = useState(DECISION_PRESETS[0].choicePrompt);
  const [choiceCriteria, setChoiceCriteria] = useState<Record<string, string>>(
    DECISION_PRESETS[0].choiceOptions,
  );
  const [scorePrompt, setScorePrompt] = useState(DECISION_PRESETS[0].scorePrompt);
  const [scoreRubric, setScoreRubric] = useState<string[]>(DECISION_PRESETS[0].scoreRubric);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionAnswers, setDecisionAnswers] = useState<Record<string, unknown> | null>(null);

  // --- 5. Semantic Search & Match (gemini-embedding-2) ---
  const [semanticQuery, setSemanticQuery] = useState(
    'Zero-trust approval gate and human cryptographic authorization',
  );
  const [semanticImageB64, setSemanticImageB64] = useState<string | null>(null);
  const [semanticImageMime, setSemanticImageMime] = useState('image/png');
  const [customCorpusItems, setCustomCorpusItems] = useState<
    Array<{ id: string; title: string; category: string; text: string }>
  >([]);
  const [newCorpusTitle, setNewCorpusTitle] = useState('');
  const [newCorpusText, setNewCorpusText] = useState('');
  const [semanticBusy, setSemanticBusy] = useState(false);
  const [semanticResults, setSemanticResults] = useState<SemanticResult[]>([]);
  const [embeddingDims, setEmbeddingDims] = useState<number | null>(null);

  // Build unified corpus from live Camelot-OS ecosystem snapshot + custom entries
  const ecosystemCorpus = useMemo(() => {
    const items: Array<{ id: string; title: string; category: string; text: string }> = [
      ...customCorpusItems,
    ];
    for (const k of (snapshot.knights || []).slice(0, 8)) {
      items.push({
        id: `knight_${k.id}`,
        title: `${k.name} — ${k.role}`,
        category: 'Knight',
        text: `${k.description} Capabilities: ${k.capabilities.join(', ')}`,
      });
    }
    for (const c of (snapshot.cartridges || []).slice(0, 8)) {
      items.push({
        id: `cart_${c.id}`,
        title: c.name,
        category: 'Cartridge',
        text: `${c.tagline}. ${c.description}`,
      });
    }
    for (const p of (snapshot.portfolioCms?.projects || []).slice(0, 6)) {
      items.push({
        id: `proj_${p.id}`,
        title: p.title,
        category: 'Portfolio',
        text: `${p.subtitle}. ${p.description}`,
      });
    }
    for (const f of (snapshot.icmWorkspace?.files || []).slice(0, 6)) {
      items.push({
        id: `icm_${f.path}`,
        title: f.title,
        category: 'ICM Doc',
        text: f.content.slice(0, 320),
      });
    }
    return items.slice(0, 32);
  }, [snapshot, customCorpusItems]);

  // --- Handlers ---
  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || chatBusy) return;
    setErrorMessage(null);
    const userTurn: ChatTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...chatHistory, userTurn];
    setChatHistory(nextHistory);
    setChatInput('');
    setChatBusy(true);

    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: chatModel,
          groundingMode,
          systemInstruction: SYSTEM_PRESETS[systemPreset],
          userLocation: groundingMode === 'maps' ? userLocation : null,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Gemini chat request failed.');
        return;
      }
      setChatHistory((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.text || '(No response text returned.)',
          model: data.model,
          groundingMode: data.groundingMode,
          webSources: data.webSources || [],
          mapSources: data.mapSources || [],
        },
      ]);
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/chat.');
    } finally {
      setChatBusy(false);
    }
  };

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Browser geolocation is unavailable in this environment.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        });
        setStatusMessage(
          `Attached coordinates (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}) for Google Maps grounding.`,
        );
      },
      (err) => {
        setErrorMessage(`Geolocation declined: ${err.message}`);
      },
    );
  };

  const handleStartResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setResearchSteps([]);
    setResearchReport('');
    setResearchImages([]);
    setResearchStatus('starting');
    try {
      const res = await fetch('/api/gemini/deep-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: researchQuery, reportFormat: researchFormat }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Failed to start Deep Research.');
        setResearchStatus('idle');
        return;
      }
      setResearchJobId(data.interactionId);
      setResearchStatus(data.status || 'in_progress');
      setStatusMessage('Deep Research agent launched in background. Live step stream polling every 5s.');
    } catch {
      setErrorMessage('Network error contacting /api/gemini/deep-research.');
      setResearchStatus('idle');
    }
  };

  const handleAnalyzeDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docBase64) {
      setErrorMessage('Upload a .pdf, .docx, .xlsx, .pptx, .txt, or .csv file first.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setDocBusy(true);
    try {
      const res = await fetch('/api/gemini/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: docFileName,
          mimeType: docMimeType,
          fileBase64: docBase64,
          task: docTask,
          question: docQuestion,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Document analysis failed.');
        return;
      }
      setDocOutput(data.analysis || '');
      setStatusMessage(`Analyzed "${docFileName}" using gemini-4-hydrogen.`);
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/analyze-doc.');
    } finally {
      setDocBusy(false);
    }
  };

  const handleRunDecisions = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setDecisionBusy(true);
    try {
      const res = await fetch('/api/gemini/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputText: decisionInput,
          questions: {
            yes_no_gate: {
              type: 'noul',
              instructions: noulPrompt,
            },
            category_route: {
              type: 'choice',
              instructions: choicePrompt,
              criteria: choiceCriteria,
            },
            rubric_score: {
              type: 'score',
              instructions: scorePrompt,
              criteria: scoreRubric,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Decision evaluation failed.');
        return;
      }
      setDecisionAnswers(data.answers || null);
      setStatusMessage('Evaluated calibrated noul, choice, and rubric score via gemini-decision-1 (0 output tokens).');
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/decisions.');
    } finally {
      setDecisionBusy(false);
    }
  };

  const handleRunSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSemanticBusy(true);
    try {
      const res = await fetch('/api/gemini/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: semanticQuery,
          queryImageBase64: semanticImageB64 || undefined,
          queryImageMimeType: semanticImageMime,
          corpus: ecosystemCorpus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Semantic search failed.');
        return;
      }
      setSemanticResults(data.results || []);
      setEmbeddingDims(data.dimensions || null);
      setStatusMessage(
        `Ranked ${data.results?.length || 0} ecosystem records using gemini-embedding-2 (${data.dimensions || 0}-dim vectors).`,
      );
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/semantic-search.');
    } finally {
      setSemanticBusy(false);
    }
  };

  const noulAns = decisionAnswers?.yes_no_gate as
    | { type: 'noul'; noul: number; confidence: number }
    | undefined;
  const choiceAns = decisionAnswers?.category_route as
    | { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
    | undefined;
  const scoreAns = decisionAnswers?.rubric_score as
    | {
        type: 'score';
        score: number;
        confidence: number;
        legend: Record<string, string>;
        probabilities: Record<string, number>;
      }
    | undefined;

  const TABS: Array<{ id: HubTab; label: string; caption: string; icon: typeof Brain }> = [
    { id: 'chat', label: 'Council Chat & Grounding', caption: 'Search · Maps · Models', icon: MessageSquare },
    { id: 'research', label: 'Deep Research', caption: 'Autonomous Agent', icon: Globe },
    { id: 'docs', label: 'Docs & Files', caption: 'PDF · DOCX · XLSX · PPTX', icon: FileText },
    { id: 'decisions', label: 'Sort, Score & Decide', caption: 'gemini-decision-1', icon: Scale },
    { id: 'semantic', label: 'Semantic Search', caption: 'gemini-embedding-2', icon: Search },
  ];

  return (
    <div className="space-y-6">
      <WorkspaceHeaderBanner
        compact
        kicker="Vault & Memory · Gemini Sovereign Intelligence Suite"
        title="Gemini Intelligence, Grounding, Research & Decisions"
        description="Multi-model Council Chat with live Google Search & Google Maps grounding, autonomous Deep Research, multi-format Document analysis, calibrated zero-token Decisions API, and multimodal Semantic Search."
      />

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3" role="tablist">
        {TABS.map((tab) => {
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
                setErrorMessage(null);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#121924] text-white border-[#d4af37]/55'
                  : 'bg-[#0a0e15] text-neutral-400 border-white/10 hover:text-white hover:border-white/20'
              }`}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: active ? '#d4af37' : '#737b8a' }} />
              <span>{tab.label}</span>
              <span className="hidden sm:inline font-mono text-[10px] text-neutral-500">
                · {tab.caption}
              </span>
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && (
        <div
          aria-live="polite"
          className="flex items-start gap-3 border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* TAB 1: COUNCIL CHAT + GOOGLE SEARCH & MAPS GROUNDING */}
      {activeTab === 'chat' && (
        <div className="border border-white/10 bg-[#0b1017]/95 flex flex-col">
          {/* Control Strip */}
          <div className="p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={chatModel}
                disabled={groundingMode !== 'none'}
                onChange={(e) => setChatModel(e.target.value)}
                aria-label="Select Gemini Chat Model"
                className="bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-neutral-100 disabled:opacity-60"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Balanced)</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
                <option value="gemini-4-carbon">gemini-4-carbon (Deep Reasoning)</option>
                <option value="gemini-4-neon">gemini-4-neon (Flagship Interactive)</option>
              </select>

              <select
                value={systemPreset}
                onChange={(e) => setSystemPreset(e.target.value as keyof typeof SYSTEM_PRESETS)}
                aria-label="Select Persona Role"
                className="bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-neutral-200"
              >
                <option value="architect">Role: Merlin Architect</option>
                <option value="strategist">Role: Portfolio Strategist</option>
                <option value="security">Role: Gideon Verifier</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex border border-white/15 bg-[#080b10]">
                {(['none', 'search', 'maps'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroundingMode(g)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono cursor-pointer ${
                      groundingMode === g
                        ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {g === 'search' && <Globe className="w-3 h-3" />}
                    {g === 'maps' && <MapPin className="w-3 h-3" />}
                    {g === 'none' ? 'No Grounding' : g === 'search' ? 'Google Search' : 'Google Maps'}
                  </button>
                ))}
              </div>

              {groundingMode === 'maps' && (
                <button
                  type="button"
                  onClick={handleRequestLocation}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono border border-cyan-500/40 bg-cyan-950/30 text-cyan-200 hover:bg-cyan-950/50 cursor-pointer"
                >
                  <MapPin className="w-3 h-3" />
                  {userLocation ? `${userLocation.latitude}, ${userLocation.longitude}` : 'Use My Location'}
                </button>
              )}

              {chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setChatHistory([])}
                  className="p-1.5 text-neutral-500 hover:text-rose-400 cursor-pointer"
                  aria-label="Clear chat history"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Conversation Feed */}
          <div className="p-5 space-y-4 min-h-[360px] max-h-[500px] overflow-y-auto bg-[#070a0f]">
            {chatHistory.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-14 space-y-3">
                <Brain className="w-8 h-8 text-[#d4af37]" />
                <div className="text-sm font-medium text-neutral-200">
                  Multi-Turn Council Chat Ready
                </div>
                <p className="text-xs text-neutral-400 max-w-md">
                  Toggle <strong className="text-neutral-200">Google Search</strong> for live web
                  citations or <strong className="text-neutral-200">Google Maps</strong> for
                  verified place links and reviews.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {[
                    {
                      label: 'Ask with Google Search',
                      mode: 'search' as const,
                      prompt: 'What are the latest advances in open-weight local LLM inference engines this year?',
                    },
                    {
                      label: 'Explore with Google Maps',
                      mode: 'maps' as const,
                      prompt: 'Recommend top specialty coffee shops and coworking spaces near downtown Austin, TX.',
                    },
                  ].map((ex) => (
                    <button
                      key={ex.label}
                      type="button"
                      onClick={() => {
                        setGroundingMode(ex.mode);
                        setChatInput(ex.prompt);
                      }}
                      className="px-3 py-1.5 text-xs border border-white/15 bg-[#121924] text-neutral-300 hover:border-[#d4af37]/50 hover:text-white cursor-pointer"
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-4 border text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'border-white/10 bg-[#0d1219] ml-8 text-neutral-100'
                      : 'border-[#d4af37]/25 bg-[#0f1622] mr-4 text-neutral-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500 mb-2">
                    <span className={msg.role === 'model' ? 'text-[#d4af37]' : ''}>
                      {msg.role === 'user'
                        ? 'OPERATOR'
                        : `${msg.model || 'GEMINI'}${
                            msg.groundingMode && msg.groundingMode !== 'none'
                              ? ` · ${msg.groundingMode.toUpperCase()} GROUNDED`
                              : ''
                          }`}
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap">{msg.text}</div>

                  {/* Web Grounding Citations */}
                  {msg.webSources && msg.webSources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1.5">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                        Verified Web Sources ({msg.webSources.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {msg.webSources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#080b10] border border-white/15 text-cyan-300 hover:border-cyan-400"
                          >
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[220px]">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Google Maps Place Citations */}
                  {msg.mapSources && msg.mapSources.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-white/10 space-y-2">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                        Google Maps Places ({msg.mapSources.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {msg.mapSources.map((place) => (
                          <a
                            key={place.uri}
                            href={place.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="block p-2.5 bg-[#080b10] border border-emerald-500/30 hover:border-emerald-400"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-200">
                              <span className="flex items-center gap-1.5 truncate">
                                <MapPin className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                                {place.title}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </div>
                            {place.snippets[0] && (
                              <p className="mt-1 text-[11px] text-neutral-400 line-clamp-2">
                                “{place.snippets[0]}”
                              </p>
                            )}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Composer */}
          <form onSubmit={handleSendChat} className="p-4 border-t border-white/10 flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                groundingMode === 'search'
                  ? 'Ask a live web question grounded in Google Search…'
                  : groundingMode === 'maps'
                    ? 'Ask about places, neighborhoods, or routes grounded in Google Maps…'
                    : 'Message the Camelot-OS Gemini Council…'
              }
              className="flex-1 bg-[#080b10] border border-white/15 px-3.5 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-50 cursor-pointer"
            >
              {chatBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: DEEP RESEARCH AGENT */}
      {activeTab === 'research' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 space-y-4">
            <form
              onSubmit={handleStartResearch}
              className="border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
                  deep-research-preview-04-2026
                </span>
                <select
                  value={researchFormat}
                  onChange={(e) =>
                    setResearchFormat(e.target.value as 'executive' | 'technical' | 'competitive')
                  }
                  className="bg-[#080b10] border border-white/15 px-2 py-1 text-xs font-mono text-neutral-200"
                >
                  <option value="executive">Executive Brief</option>
                  <option value="technical">Technical Dossier</option>
                  <option value="competitive">Competitive Intel</option>
                </select>
              </div>
              <textarea
                rows={4}
                value={researchQuery}
                onChange={(e) => setResearchQuery(e.target.value)}
                placeholder="Enter a complex multi-source research objective..."
                className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
              />
              <button
                type="submit"
                disabled={researchStatus === 'starting' || researchStatus === 'in_progress'}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
              >
                {researchStatus === 'starting' || researchStatus === 'in_progress' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {researchStatus === 'in_progress'
                  ? 'Autonomous Research Running…'
                  : 'Launch Deep Research Agent'}
              </button>
            </form>

            {/* Live Proof-of-Work Steps */}
            <div className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="uppercase tracking-[0.16em] text-neutral-300">
                  Live Agent Steps
                </span>
                <span className="text-[#d4af37] uppercase">{researchStatus}</span>
              </div>
              {researchSteps.length === 0 ? (
                <div className="text-xs font-mono text-neutral-500 py-3">
                  Search queries, URL inspections, and reasoning summaries stream here once launched.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {researchSteps.map((st) => (
                    <div
                      key={`${st.index}-${st.type}`}
                      className="p-2.5 border border-white/10 bg-[#080b10] text-xs"
                    >
                      <span className="font-mono text-[10px] uppercase text-[#d4af37] mr-2">
                        #{st.index} {st.type}
                      </span>
                      <span className="text-neutral-300">{st.summary}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {savedReports.length > 0 && (
              <div className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-2">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-neutral-400">
                  Archived Local Dossiers ({savedReports.length})
                </span>
                {savedReports.map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setResearchReport(rep.reportText)}
                    className="w-full text-left px-3 py-2 border border-white/10 bg-[#080b10] hover:border-[#d4af37]/50 text-xs text-neutral-200 truncate cursor-pointer"
                  >
                    {rep.query}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="xl:col-span-7 border border-white/10 bg-[#070a0f] p-5 min-h-[420px] max-h-[640px] overflow-y-auto space-y-4">
            {researchReport ? (
              <>
                <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37] border-b border-white/10 pb-2">
                  Synthesized Deep Research Dossier
                </div>
                <pre className="whitespace-pre-wrap text-sm text-neutral-200 font-sans leading-relaxed">
                  {researchReport}
                </pre>
                {researchImages.map((img, i) => (
                  <img
                    key={i}
                    src={img.dataUrl}
                    alt={`Research visualization ${i + 1}`}
                    className="w-full border border-white/15"
                  />
                ))}
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 py-16 space-y-2">
                <Globe className="w-8 h-8 text-neutral-600" />
                <p className="text-xs font-mono max-w-sm">
                  Autonomous multi-step web synthesis appears here once the research agent finishes.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: DOCUMENT & FILE ANALYZER */}
      {activeTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAnalyzeDoc}
            className="lg:col-span-5 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
          >
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
              Document &amp; File Analyzer (gemini-4-hydrogen)
            </div>

            <div className="border border-white/15 bg-[#080b10] p-4 space-y-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#d4af37]/40 bg-[#121924] text-xs text-neutral-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                {docFileName || 'Upload PDF, DOCX, XLSX, PPTX, TXT, CSV'}
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setDocFileName(f.name);
                    setDocMimeType(inferMimeType(f));
                    setDocBase64(await readFileAsBase64(f));
                  }}
                />
              </label>
              {docFileName && (
                <div className="text-[11px] font-mono text-emerald-400">
                  Loaded: {docFileName} ({docMimeType})
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'summarize', label: 'Summarize' },
                  { id: 'extract', label: 'Extract Data' },
                  { id: 'qa', label: 'Ask Q&A' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDocTask(t.id)}
                  className={`px-2.5 py-2 text-xs font-mono border cursor-pointer ${
                    docTask === t.id
                      ? 'bg-[#121924] text-[#d4af37] border-[#d4af37]/60'
                      : 'bg-[#080b10] text-neutral-400 border-white/10'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {docTask === 'qa' && (
              <textarea
                rows={3}
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder="Ask a specific question grounded in this document..."
                className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
              />
            )}

            <button
              type="submit"
              disabled={docBusy || !docBase64}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-50 cursor-pointer"
            >
              {docBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              {docBusy ? 'Analyzing Document…' : 'Run Document Analysis'}
            </button>
          </form>

          <div className="lg:col-span-7 border border-white/10 bg-[#070a0f] p-5 min-h-[360px] max-h-[560px] overflow-y-auto">
            {docOutput ? (
              <pre className="whitespace-pre-wrap text-sm text-neutral-200 font-sans leading-relaxed">
                {docOutput}
              </pre>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 py-14 space-y-2">
                <FileText className="w-8 h-8 text-neutral-600" />
                <p className="text-xs font-mono max-w-sm">
                  Upload any .pdf, .docx, .xlsx, or .pptx file to summarize, extract structured data, or run grounded Q&amp;A.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SORT, SCORE & DECIDE (GEMINI DECISION 1) */}
      {activeTab === 'decisions' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <form
            onSubmit={handleRunDecisions}
            className="xl:col-span-6 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
                gemini-decision-1 · Zero-Token Calibrated Evaluation
              </span>
              <div className="flex gap-1.5">
                {DECISION_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setDecisionInput(p.input);
                      setNoulPrompt(p.noulPrompt);
                      setChoicePrompt(p.choicePrompt);
                      setChoiceCriteria(p.choiceOptions);
                      setScorePrompt(p.scorePrompt);
                      setScoreRubric(p.scoreRubric);
                      setDecisionAnswers(null);
                    }}
                    className="px-2.5 py-1 text-[11px] font-mono border border-white/15 bg-[#121924] text-neutral-300 hover:text-white cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1 text-xs text-neutral-400">
              <span className="font-mono uppercase text-[10px]">Shared Input Payload</span>
              <textarea
                rows={4}
                value={decisionInput}
                onChange={(e) => setDecisionInput(e.target.value)}
                className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-neutral-100"
              />
            </label>

            <div className="space-y-2.5 border-t border-white/10 pt-3">
              <label className="block space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px] text-emerald-400">
                  1. Yes / No Gate (noul)
                </span>
                <input
                  type="text"
                  value={noulPrompt}
                  onChange={(e) => setNoulPrompt(e.target.value)}
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-neutral-100"
                />
              </label>

              <label className="block space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px] text-cyan-400">
                  2. Category Routing (choice)
                </span>
                <input
                  type="text"
                  value={choicePrompt}
                  onChange={(e) => setChoicePrompt(e.target.value)}
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-neutral-100"
                />
              </label>

              <label className="block space-y-1 text-xs text-neutral-400">
                <span className="font-mono uppercase text-[10px] text-[#d4af37]">
                  3. Ordered Rubric Rating (score · {scoreRubric.length} levels)
                </span>
                <input
                  type="text"
                  value={scorePrompt}
                  onChange={(e) => setScorePrompt(e.target.value)}
                  className="w-full bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-neutral-100"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={decisionBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
            >
              {decisionBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Scale className="w-4 h-4" />
              )}
              Evaluate Calibrated Decisions
            </button>
          </form>

          <div className="xl:col-span-6 border border-white/10 bg-[#070a0f] p-5 space-y-4">
            {!decisionAnswers ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 py-16 space-y-2">
                <Scale className="w-8 h-8 text-neutral-600" />
                <p className="text-xs font-mono max-w-sm">
                  Runs all 3 batched questions (noul, choice, score) over your shared input in a single zero-output-token call.
                </p>
              </div>
            ) : (
              <>
                {noulAns && (
                  <div className="border border-emerald-500/30 bg-[#0b1017] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-emerald-400 uppercase">Yes / No Gate (noul)</span>
                      <span className="text-neutral-400 tabular-nums">
                        Confidence: {(noulAns.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-lg font-semibold text-white">
                        {noulAns.noul >= 0.5 ? 'YES' : 'NO'}
                      </span>
                      <span className="font-mono text-sm text-emerald-300 tabular-nums">
                        P(true) = {(noulAns.noul * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${Math.round(noulAns.noul * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {choiceAns && (
                  <div className="border border-cyan-500/30 bg-[#0b1017] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-cyan-400 uppercase">Selected Category (choice)</span>
                      <span className="text-white font-semibold uppercase">{choiceAns.choice}</span>
                    </div>
                    <div className="space-y-1.5">
                      {Object.entries(choiceAns.probabilities || {})
                        .sort(([, a], [, b]) => b - a)
                        .map(([key, prob]) => (
                          <div key={key} className="space-y-0.5 text-xs">
                            <div className="flex justify-between font-mono">
                              <span className="text-neutral-300">{key}</span>
                              <span className="text-cyan-300 tabular-nums">
                                {(prob * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-white/10">
                              <div
                                className="h-full bg-cyan-400"
                                style={{ width: `${Math.round(prob * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {scoreAns && (
                  <div className="border border-[#d4af37]/35 bg-[#0b1017] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#d4af37] uppercase">Ordered Rubric (score)</span>
                      <span className="text-white font-semibold tabular-nums">
                        {scoreAns.score.toFixed(2)} / {Math.max(1, scoreRubric.length - 1)}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {Object.entries(scoreAns.probabilities || {}).map(([lvl, prob]) => (
                        <div key={lvl} className="space-y-0.5 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-300 truncate">
                              [{lvl}] {scoreAns.legend?.[lvl] || scoreRubric[Number(lvl)] || ''}
                            </span>
                            <span className="font-mono text-[#d4af37] shrink-0 tabular-nums">
                              {(prob * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-1.5 bg-white/10">
                            <div
                              className="h-full bg-[#d4af37]"
                              style={{ width: `${Math.round(prob * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: SEMANTIC SEARCH & MATCH (GEMINI EMBEDDING 2) */}
      {activeTab === 'semantic' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5 space-y-4">
            <form
              onSubmit={handleRunSemanticSearch}
              className="border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37]">
                  gemini-embedding-2 · Cosine Match
                </span>
                <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
                  {ecosystemCorpus.length} Indexed Items
                </span>
              </div>

              <textarea
                rows={3}
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="Search Camelot-OS knights, cartridges, projects, and ICM files by meaning..."
                className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-[#d4af37]/60"
              />

              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 border border-white/15 bg-[#080b10] text-xs text-neutral-200 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                  {semanticImageB64 ? 'Image Query Loaded' : 'Or Match by Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setSemanticImageMime(f.type || 'image/png');
                      setSemanticImageB64(await readFileAsBase64(f));
                    }}
                  />
                </label>
                {semanticImageB64 && (
                  <button
                    type="button"
                    onClick={() => setSemanticImageB64(null)}
                    className="text-xs text-neutral-400 hover:text-rose-300 cursor-pointer"
                  >
                    Use Text Query
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={semanticBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
              >
                {semanticBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                Compute Embeddings &amp; Rank
              </button>
            </form>

            {/* Add custom record to semantic corpus */}
            <div className="border border-white/10 bg-[#0b1017]/95 p-4 space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-[0.16em] text-neutral-300">
                Add Custom Note to Semantic Index
              </div>
              <input
                type="text"
                value={newCorpusTitle}
                onChange={(e) => setNewCorpusTitle(e.target.value)}
                placeholder="Note title..."
                className="w-full bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-neutral-100"
              />
              <textarea
                rows={2}
                value={newCorpusText}
                onChange={(e) => setNewCorpusText(e.target.value)}
                placeholder="Note content to compare semantically..."
                className="w-full bg-[#080b10] border border-white/15 px-3 py-1.5 text-xs text-neutral-100"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newCorpusTitle.trim() || !newCorpusText.trim()) return;
                  setCustomCorpusItems((prev) => [
                    {
                      id: `custom_${Date.now().toString(36)}`,
                      title: newCorpusTitle.trim(),
                      category: 'Custom Note',
                      text: newCorpusText.trim(),
                    },
                    ...prev,
                  ]);
                  setNewCorpusTitle('');
                  setNewCorpusText('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/15 bg-[#121924] text-neutral-200 hover:border-[#d4af37]/50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                Add to Index
              </button>
            </div>
          </div>

          <div className="xl:col-span-7 border border-white/10 bg-[#070a0f] p-5 space-y-3 min-h-[380px] max-h-[580px] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-2 text-xs font-mono">
              <span className="uppercase tracking-[0.16em] text-neutral-300">
                Ranked Cosine Similarity Matches
              </span>
              {embeddingDims && (
                <span className="text-[#d4af37] tabular-nums">{embeddingDims}-dim embeddings</span>
              )}
            </div>
            {semanticResults.length === 0 ? (
              <div className="py-16 text-center text-xs font-mono text-neutral-500">
                Run a semantic search to rank Knights, Cartridges, Portfolio Projects, ICM Docs, and custom notes by vector similarity.
              </div>
            ) : (
              <div className="space-y-2.5">
                {semanticResults.slice(0, 12).map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3.5 border border-white/10 bg-[#0b1017] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[10px] text-[#d4af37] tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">
                          {item.title}
                        </span>
                        <span className="font-mono text-[10px] text-neutral-500 uppercase shrink-0">
                          · {item.category}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-emerald-300 tabular-nums shrink-0">
                        {(item.similarity * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1 bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400"
                        style={{ width: `${Math.max(4, item.matchPercent)}%` }}
                      />
                    </div>
                    <p className="text-xs text-neutral-400 line-clamp-2">{item.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
