import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Code2,
  ExternalLink,
  FileCode2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  ContextPacket,
  EcosystemSnapshot,
  SearchScope,
  SovereignClientSession,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { WorldTreeCloudBrainPanel } from './WorldTreeCloudBrainPanel.tsx';

interface CloudBrainLedgerViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession?: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onNavigateToExcalibur?: () => void;
  onNavigateView?: (view: WorkspaceSectionId) => void;
}

interface UnifiedSearchHit {
  id: string;
  slug?: string | null;
  docId?: string;
  scopeTag?: 'CANONICAL' | 'CLOUDBRAIN' | 'MEMCASTLE';
  mind: 'NotebookLM' | 'Open-Notebooks' | 'Canonical Docs';
  trustClass: string;
  title: string;
  excerpt: string;
  epoch: number;
  state: string;
}

interface LoadedDoc {
  slug: string;
  docId: string;
  date: string;
  vclHash: string;
  title: string;
  reference: string;
  summary: string;
  invariants: string[];
  htmxSnippet: string;
  htmlFragment: string;
}

const COSINE_SIMILARITY_WGSL = `
struct VectorBuffer { data: array<f32>, };
@group(0) @binding(0) var<storage, read> queryVector : VectorBuffer;
@group(0) @binding(1) var<storage, read> docVectors : VectorBuffer;
@group(0) @binding(2) var<storage, read_write> similarityScores : VectorBuffer;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) global_id : vec3<u32>) {
  let docIndex = global_id.x;
  let dims : u32 = 64u;
  let baseOffset = docIndex * dims;
  var dotProduct : f32 = 0.0;
  var queryNorm : f32 = 0.0;
  var docNorm : f32 = 0.0;
  for (var i : u32 = 0u; i < dims; i = i + 1u) {
    let q = queryVector.data[i];
    let d = docVectors.data[baseOffset + i];
    dotProduct = dotProduct + (q * d);
    queryNorm = queryNorm + (q * q);
    docNorm = docNorm + (d * d);
  }
  let denominator = sqrt(queryNorm) * sqrt(docNorm);
  if (denominator > 0.0) {
    similarityScores.data[docIndex] = dotProduct / denominator;
  } else {
    similarityScores.data[docIndex] = 0.0;
  }
}`;

export function CloudBrainLedgerView({
  snapshot,
  sovereignSession = null,
  onRefresh,
  onNavigateToExcalibur,
  onNavigateView,
}: CloudBrainLedgerViewProps) {
  const isOnline = useOnlineStatus();
  const [subTab, setSubTab] = useState<'worldtree' | 'twinbrain' | 'htmx' | 'notebooks' | 'ledger'>('worldtree');

  // Unified 2-Mind & Canonical Search (POST /api/cloudbrain/search)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [searchHits, setSearchHits] = useState<UnifiedSearchHit[]>([]);
  const [searchHtmlFragment, setSearchHtmlFragment] = useState('');
  const [showRawSearchHtml, setShowRawSearchHtml] = useState(false);

  // Twin-Brain Packet Ingestion & Promotion
  const [pktTitle, setPktTitle] = useState('');
  const [pktSummary, setPktSummary] = useState('');
  const [pktMind, setPktMind] = useState<'NotebookLM' | 'Open-Notebooks'>('NotebookLM');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  // Canonical HTMX Docs (/docs/:doc) + WebMCP (/.well-known/mcp.json, /api/mcp) + Checkpoint 3 (/api/htmx/status)
  const [selectedDocSlug, setSelectedDocSlug] = useState<string>('architecture');
  const [loadedDoc, setLoadedDoc] = useState<LoadedDoc | null>(null);
  const [docVclCheck, setDocVclCheck] = useState<{ valid: boolean; vclHash: string } | null>(null);
  const [showDocHtml, setShowDocHtml] = useState(false);
  const [mcpCommand, setMcpCommand] = useState('//OPTIMIZE');
  const [mcpResult, setMcpResult] = useState<{ output: string; htmlFragment: string } | null>(null);
  const [htmxStatusFragment, setHtmxStatusFragment] = useState<string>('');
  const [webMcpToolsCount, setWebMcpToolsCount] = useState<number | null>(null);
  const [computeProfile, setComputeProfile] = useState<
    'Profile A · WebGPU WGSL Compiled' | 'Profile B · CPU Float32 Fallback' | 'Profile C · Edge / Air-Gapped'
  >('Profile C · Edge / Air-Gapped');

  // Open-Notebooks & Memory Capsule forms
  const [nbName, setNbName] = useState('');
  const [nbDesc, setNbDesc] = useState('');
  const [memTitle, setMemTitle] = useState('');
  const [memNamespace, setMemNamespace] = useState('open-notebooks');
  const [memContent, setMemContent] = useState('');

  // Ledger Verification
  const [chainResult, setChainResult] = useState<{
    valid: boolean;
    checkedCount: number;
    latestHash: string | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const probeCapabilities = async () => {
      // N210 / N211: WebMCP Manifest Assimilation
      try {
        const res = await fetch('/.well-known/mcp.json');
        if (res.ok && active) {
          const manifest = await res.json();
          const tools = manifest?.mcpServers?.['camelot-worldtree-docs']?.tools;
          setWebMcpToolsCount(Array.isArray(tools) ? tools.length : 0);
        }
      } catch {
        if (active) setWebMcpToolsCount(null);
      }

      // N220 / N222 / N225: WebGPU WGSL Cosine Similarity Pipeline Probe
      const gpuNav = navigator as Navigator & {
        gpu?: {
          requestAdapter: () => Promise<{
            requestDevice: () => Promise<{
              createShaderModule: (desc: { code: string }) => unknown;
              createComputePipeline: (desc: unknown) => unknown;
            }>;
          } | null>;
        };
      };

      if (typeof navigator !== 'undefined' && gpuNav.gpu) {
        try {
          const adapter = await gpuNav.gpu.requestAdapter();
          if (adapter) {
            const device = await adapter.requestDevice();
            const shaderModule = device.createShaderModule({ code: COSINE_SIMILARITY_WGSL });
            device.createComputePipeline({
              layout: 'auto',
              compute: { module: shaderModule, entryPoint: 'main' },
            });
            if (active) setComputeProfile('Profile A · WebGPU WGSL Compiled');
            return;
          }
          if (active) setComputeProfile('Profile B · CPU Float32 Fallback');
        } catch {
          if (active) setComputeProfile('Profile B · CPU Float32 Fallback');
        }
      } else if (active) {
        setComputeProfile('Profile C · Edge / Air-Gapped');
      }
    };

    void probeCapabilities();
    return () => {
      active = false;
    };
  }, []);

  const runUnifiedSearch = useCallback(async (q: string, scope: SearchScope) => {
    try {
      const res = await fetch('/api/cloudbrain/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q, scope }),
      });
      if (res.ok) {
        const data = await res.json();
        setSearchHits(data.results || []);
        setSearchHtmlFragment(data.htmlFragment || '');
      }
    } catch {
      // ignore transient offline errors
    }
  }, []);

  const loadCanonicalDoc = useCallback(async (slug: string) => {
    try {
      setDocVclCheck(null);
      const res = await fetch(`/docs/${encodeURIComponent(slug)}`);
      if (res.ok) {
        setLoadedDoc(await res.json());
      }
    } catch {
      // ignore
    }
  }, []);

  const verifyDocVclHash = useCallback(async (slug: string) => {
    try {
      const res = await fetch(`/api/docs/${encodeURIComponent(slug)}/verify`);
      if (res.ok) {
        const data = await res.json();
        setDocVclCheck({ valid: Boolean(data.valid), vclHash: data.vclHash });
      }
    } catch {
      // ignore
    }
  }, []);

  const loadHtmxStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/htmx/status');
      if (res.ok) {
        setHtmxStatusFragment(await res.text());
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void runUnifiedSearch('', searchScope);
    void loadCanonicalDoc(selectedDocSlug);
    void loadHtmxStatus();
  }, [runUnifiedSearch, loadCanonicalDoc, loadHtmxStatus, selectedDocSlug, searchScope]);

  const handleSyncTwinBrain = async () => {
    if (!isOnline) return;
    setBusyId('sync');
    setNotice(null);
    try {
      const res = await fetch('/api/cloudbrain/sync', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setNotice({
          tone: 'ok',
          text: data.receipt?.summary || 'Reconciled NotebookLM and Open-Notebooks.',
        });
        await onRefresh();
        await runUnifiedSearch(searchQuery, searchScope);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBumpEpoch = async () => {
    if (!isOnline) return;
    setBusyId('epoch');
    setNotice(null);
    try {
      const res = await fetch('/api/cloudbrain/epoch/bump', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setNotice({
          tone: 'ok',
          text: `Authority Epoch advanced to Epoch ${data.authorityEpoch}. Earlier external packets are now fenced.`,
        });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleIngestPacket = async (e: FormEvent) => {
    e.preventDefault();
    if (!pktTitle.trim() || !pktSummary.trim() || !isOnline) return;
    setBusyId('ingest');
    setNotice(null);
    try {
      const res = await fetch('/api/cloudbrain/packets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: pktTitle.trim(),
          summary: pktSummary.trim(),
          sourceMind: pktMind,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPktTitle('');
        setPktSummary('');
        setNotice({ tone: 'ok', text: data.receipt?.summary || 'Context packet ingested.' });
        await onRefresh();
        await runUnifiedSearch(searchQuery, searchScope);
      } else {
        setNotice({ tone: 'warn', text: data.error || 'Ingestion rejected.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePacketDecision = async (packet: ContextPacket, decision: 'promote' | 'fence') => {
    if (!isOnline) return;
    setBusyId(packet.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/cloudbrain/packets/${encodeURIComponent(packet.id)}/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice({ tone: 'ok', text: data.receipt?.summary || `Updated ${packet.id}.` });
      } else {
        setNotice({ tone: 'warn', text: data.error || 'Packet fenced by Sentinel.' });
      }
      await onRefresh();
      await runUnifiedSearch(searchQuery, searchScope);
    } finally {
      setBusyId(null);
    }
  };

  const handleRunMcp = async (commandToRun: string) => {
    if (!isOnline || !commandToRun.trim()) return;
    setBusyId('mcp');
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cmd: commandToRun.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setMcpResult({ output: data.output, htmlFragment: data.htmlFragment });
        await onRefresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleStoreMemory = async (e: FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim() || !isOnline) return;
    const res = await fetch('/memory/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: memTitle.trim(),
        namespace: memNamespace.trim() || 'open-notebooks',
        content: memContent.trim(),
      }),
    });
    if (res.ok) {
      setMemTitle('');
      setMemContent('');
      await onRefresh();
      await runUnifiedSearch(searchQuery, searchScope);
    }
  };

  const handleCreateNotebook = async (e: FormEvent) => {
    e.preventDefault();
    if (!nbName.trim() || !isOnline) return;
    const res = await fetch('/api/notebooks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: nbName.trim(), description: nbDesc.trim() }),
    });
    if (res.ok) {
      setNbName('');
      setNbDesc('');
      await onRefresh();
      await runUnifiedSearch(searchQuery, searchScope);
    }
  };

  const handleDeleteNotebook = async (id: string) => {
    if (!isOnline) return;
    const res = await fetch(`/api/notebooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await onRefresh();
      await runUnifiedSearch(searchQuery, searchScope);
    }
  };

  const verifyReceiptChain = async () => {
    const res = await fetch('/api/ledger/verify');
    if (res.ok) {
      setChainResult(await res.json());
    }
  };

  const { twinBrain } = snapshot;

  return (
    <div className="space-y-8">
      <WorkspaceHeaderBanner
        compact
        kicker="Invisioned Marketing · 2-Mind CloudBrain & Provenance Ledger"
        title="Twin-Brain Semantic Memory & SHA-256 Receipt Chain"
        description="Reconcile NotebookLM synthesis packets with sovereign Open-Notebooks memory under strict Epoch fencing and cryptographic provenance verification."
      />

      {/* 2-Mind CloudBrain Architecture Split + Epoch Fencing Control */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border border-white/10 bg-[#0d0d10] divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* Mind 1: NotebookLM */}
        <div className="lg:col-span-4 p-6 space-y-2">
          <div className="text-xs font-mono text-[#d4af37]">
            Mind 1 · {twinBrain.mind1NotebookLM.trustClass}
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            {twinBrain.mind1NotebookLM.name}
          </h2>
          <p className="text-xs text-neutral-300 leading-relaxed">
            External synthesis mind bound via {twinBrain.mind1NotebookLM.provider} v
            {twinBrain.mind1NotebookLM.version}. Produces evidence packets only (authority: false)
            and never self-promotes.
          </p>
          <div className="pt-2 text-[11px] font-mono text-neutral-500 truncate">
            UUID {twinBrain.mind1NotebookLM.cloudbrainUuid}
          </div>
        </div>

        {/* Twin-Brain Epoch Fencing Bridge */}
        <div className="lg:col-span-4 p-6 flex flex-col justify-between gap-4 bg-[#0a0a0d]">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-neutral-400">Twin-Brain Epoch Fence</span>
              <span className="text-emerald-400 tabular-nums">
                Epoch {twinBrain.authorityEpoch}
              </span>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Reconciles CRDT deltas between NotebookLM and Open-Notebooks while rejecting
              stale-epoch external packets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyId === 'sync' || !isOnline}
              onClick={() => void handleSyncTwinBrain()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] rounded transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Reconcile Minds
            </button>
            <button
              type="button"
              disabled={busyId === 'epoch' || !isOnline}
              onClick={() => void handleBumpEpoch()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-200 border border-white/15 hover:border-[#d4af37]/60 disabled:opacity-40 rounded transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Advance Epoch
            </button>
          </div>
        </div>

        {/* Mind 2: Open-Notebooks */}
        <div className="lg:col-span-4 p-6 space-y-2">
          <div className="text-xs font-mono text-emerald-400">
            Mind 2 · {twinBrain.mind2OpenNotebooks.trustClass}
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            {twinBrain.mind2OpenNotebooks.name}
          </h2>
          <p className="text-xs text-neutral-300 leading-relaxed">
            Tenant-scoped local research brain governed by Sentinel and Lady Mnemosyne. Stores
            promoted sovereign truth, notebooks, and WorldTree capsules.
          </p>
          <div className="pt-2 text-[11px] font-mono text-neutral-500 tabular-nums">
            {twinBrain.mind2OpenNotebooks.notebookCount} notebooks ·{' '}
            {twinBrain.mind2OpenNotebooks.capsuleCount} capsules ·{' '}
            {twinBrain.mind2OpenNotebooks.authority}
          </div>
        </div>
      </section>

      {/* Canonical Source Strip (https://htmx-docs.vercel.app/) + Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-1 p-1 bg-[#121216] border border-white/10 rounded overflow-x-auto">
          {(
            [
              { id: 'worldtree', label: '7-Level World Tree Brain' },
              { id: 'twinbrain', label: '2-Mind Sync & Packets' },
              { id: 'htmx', label: 'Canonical HTMX 2-Strand' },
              { id: 'notebooks', label: 'Open-Notebooks & Vault' },
              { id: 'ledger', label: 'Provenance Ledger' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#d4af37] text-[#050505] font-semibold'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <a
          href={twinBrain.canonicalSourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-neutral-300 hover:text-[#d4af37] transition-colors"
        >
          <span>Canonical Source: htmx-docs.vercel.app</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {subTab === 'worldtree' && (
        <WorldTreeCloudBrainPanel
          snapshot={snapshot}
          sovereignSession={sovereignSession}
          onRefresh={onRefresh}
          onSwitchToAuthority={onNavigateToExcalibur}
          onNavigateView={onNavigateView}
        />
      )}

      {notice && (
        <div
          className={`px-4 py-3 border text-xs font-mono ${
            notice.tone === 'warn'
              ? 'border-rose-500/35 bg-rose-950/20 text-rose-200'
              : 'border-white/10 bg-[#121216] text-neutral-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: 2-MIND CONTEXT PACKETS, EPOCH FENCING & UNIFIED SEARCH */}
      {subTab === 'twinbrain' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Ingest Context Packet */}
            <section className="xl:col-span-4 border border-white/10 bg-[#0d0d10] p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Ingest Context Packet
                </h3>
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                  Add external NotebookLM evidence (authority: false) or author a sovereign
                  Open-Notebooks packet directly at Epoch {twinBrain.authorityEpoch}.
                </p>
              </div>

              <form onSubmit={handleIngestPacket} className="space-y-3.5">
                <div>
                  <label htmlFor="pkt-mind" className="block text-xs text-neutral-400 mb-1">
                    Source Mind
                  </label>
                  <select
                    id="pkt-mind"
                    value={pktMind}
                    onChange={(e) =>
                      setPktMind(e.target.value as 'NotebookLM' | 'Open-Notebooks')
                    }
                    className="w-full bg-[#050505] border border-white/15 rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="NotebookLM">Mind 1: NotebookLM (external evidence)</option>
                    <option value="Open-Notebooks">Mind 2: Open-Notebooks (sovereign local)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pkt-title" className="block text-xs text-neutral-400 mb-1">
                    Packet Title
                  </label>
                  <input
                    id="pkt-title"
                    type="text"
                    value={pktTitle}
                    onChange={(e) => setPktTitle(e.target.value)}
                    placeholder="e.g. HTMX Hypermedia Fragment Audit"
                    className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label htmlFor="pkt-summary" className="block text-xs text-neutral-400 mb-1">
                    Evidence Summary
                  </label>
                  <textarea
                    id="pkt-summary"
                    rows={3}
                    value={pktSummary}
                    onChange={(e) => setPktSummary(e.target.value)}
                    placeholder="Concise distillation or contract finding..."
                    className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyId === 'ingest' || !pktTitle.trim() || !pktSummary.trim() || !isOnline}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] text-xs font-semibold rounded transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ingest Context Packet
                </button>
              </form>
            </section>

            {/* Context Packet Promotion & Fencing Queue */}
            <section className="xl:col-span-8 border border-white/10 bg-[#0c0c0f]">
              <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Twin-Brain Context Packets &amp; Promotion Gate
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Packets from stale epochs trigger Sentinel epoch fencing automatically
                  </p>
                </div>
                <span className="text-xs font-mono text-neutral-400 tabular-nums">
                  {snapshot.contextPackets.length} packets
                </span>
              </div>

              <div className="divide-y divide-white/10">
                {snapshot.contextPackets.map((pkt) => {
                  const isStale = pkt.epoch < twinBrain.authorityEpoch;
                  const stateTone =
                    pkt.syncState === 'Promoted' || pkt.syncState === 'Synced'
                      ? 'text-emerald-400'
                      : pkt.syncState === 'Fenced / Rejected'
                        ? 'text-rose-400'
                        : 'text-[#d4af37]';

                  return (
                    <article key={pkt.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-mono text-neutral-400 tabular-nums">
                            {pkt.id} · {pkt.sourceMind} · {pkt.trustClass} · Epoch {pkt.epoch}
                            {isStale ? ' (Stale)' : ''}
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-white">{pkt.title}</h4>
                        </div>
                        <span className={`text-xs font-mono font-medium ${stateTone}`}>
                          {pkt.syncState}
                        </span>
                      </div>

                      <p className="text-xs text-neutral-300 leading-relaxed">{pkt.summary}</p>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/5">
                        <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                          Digest {pkt.digest} · Authority: {pkt.authority ? 'true' : 'false'}
                        </div>

                        {pkt.syncState === 'Pending Fencing' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === pkt.id || !isOnline}
                              onClick={() => void handlePacketDecision(pkt, 'promote')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded transition-colors cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Promote to Open-Notebooks
                            </button>
                            <button
                              type="button"
                              disabled={busyId === pkt.id || !isOnline}
                              onClick={() => void handlePacketDecision(pkt, 'fence')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-300 border border-rose-500/30 hover:bg-rose-950/40 disabled:opacity-40 rounded transition-colors cursor-pointer"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Fence Packet
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Unified 2-Mind & Canonical Search (POST /api/cloudbrain/search) */}
          <section className="border border-white/10 bg-[#0c0c0f] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Unified 2-Mind &amp; Canonical Search
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  POST /api/cloudbrain/search · Strand 2: {computeProfile} · WebMCP:{' '}
                  {webMcpToolsCount !== null ? `${webMcpToolsCount} tools registered` : 'Probing'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRawSearchHtml((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-300 border border-white/15 hover:border-[#d4af37]/60 rounded transition-colors cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-[#d4af37]" />
                {showRawSearchHtml ? 'View Structured Hits' : 'Inspect HTMX HTML Fragment'}
              </button>
            </div>

            {/* Canonical Search Scope Bar (all | canonical | cloudbrain | memcastle) */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'canonical', label: 'Docs (Canonical)' },
                  { id: 'cloudbrain', label: 'Brain (2-Mind)' },
                  { id: 'memcastle', label: 'Vector (MemCastle)' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSearchScope(item.id);
                    void runUnifiedSearch(searchQuery, item.id);
                  }}
                  className={`px-3 py-1 text-xs font-mono rounded border transition-colors cursor-pointer ${
                    searchScope === item.id
                      ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                      : 'border-white/10 bg-[#050505] text-neutral-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runUnifiedSearch(searchQuery, searchScope);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSearchQuery(next);
                    void runUnifiedSearch(next, searchScope);
                  }}
                  placeholder="Search Canonical Docs, NotebookLM packets, Open-Notebooks, and MemCastle capsules..."
                  className="w-full bg-[#050505] border border-white/15 rounded pl-9 pr-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-white rounded transition-colors cursor-pointer"
              >
                Search
              </button>
            </form>

            {showRawSearchHtml ? (
              <pre className="p-4 bg-[#050505] border border-white/10 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
                {searchHtmlFragment}
              </pre>
            ) : (
              <div
                aria-live="polite"
                className="divide-y divide-white/10 border-t border-white/10"
              >
                {searchHits.map((hit) => (
                  <div key={`${hit.mind}_${hit.id}`} className="py-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {hit.slug ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDocSlug(hit.slug!);
                            setSubTab('htmx');
                          }}
                          className="text-sm font-medium text-white hover:text-[#d4af37] text-left transition-colors cursor-pointer"
                        >
                          {hit.title}
                        </button>
                      ) : (
                        <span className="text-sm font-medium text-white">{hit.title}</span>
                      )}
                      <span className="text-xs font-mono text-neutral-400 tabular-nums">
                        <span
                          className={
                            hit.mind === 'NotebookLM'
                              ? 'text-[#d4af37]'
                              : hit.mind === 'Canonical Docs'
                                ? 'text-sky-400'
                                : 'text-emerald-400'
                          }
                        >
                          {hit.scopeTag || hit.mind}
                        </span>{' '}
                        · {hit.state} · Epoch {hit.epoch}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-300 leading-relaxed">{hit.excerpt}</p>
                  </div>
                ))}
                {searchHits.length === 0 && (
                  <div className="py-8 text-center text-xs text-neutral-500">
                    No matching entries for scope &quot;{searchScope}&quot;.
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CANONICAL 2-STRAND HTMX ARCHITECTURE & DOCS FRAGMENT INSPECTOR */}
      {subTab === 'htmx' && (
        <div className="space-y-6">
          {/* Checkpoint 3 Live Validator */}
          <section className="border border-white/10 bg-[#0d0d10] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Checkpoint 3: Canonical HTMX 2-Strand Semantic &amp; A11y Gate
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Aligned with canonical specification at https://htmx-docs.vercel.app/
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-400">
                aria-live=&quot;polite&quot; · Semantic Fragments · Obsidian / Gold / Cinzel
              </span>
            </div>
            <pre className="p-3.5 bg-[#050505] border border-white/10 text-xs font-mono text-neutral-300 overflow-x-auto">
              {htmxStatusFragment || 'Loading /api/htmx/status fragment...'}
            </pre>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Canonical Doc Selector (/docs/:doc) */}
            <aside className="xl:col-span-4 border border-white/10 bg-[#0c0c0f] p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                <FileCode2 className="w-4 h-4 text-[#d4af37]" />
                <span>Hypermedia Fragments (GET /docs/:doc)</span>
              </div>
              <div className="space-y-2">
                {snapshot.canonicalDocs.map((doc) => {
                  const active = selectedDocSlug === doc.slug;
                  return (
                    <button
                      key={doc.slug}
                      type="button"
                      onClick={() => setSelectedDocSlug(doc.slug)}
                      className={`w-full text-left p-3.5 rounded border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d4af37]/60 bg-white/8 text-white'
                          : 'border-white/10 bg-[#050505] text-neutral-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold">{doc.title}</div>
                      <div className="text-[11px] font-mono text-neutral-400 mt-1">
                        /docs/{doc.slug} · {doc.strand}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* WebMCP Symbolect Dispatch (POST /api/mcp) */}
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  <span>WebMCP Dispatch (POST /api/mcp)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['//OPTIMIZE', '//VERIFY_HTMX', '//CLOUDBRAIN_SYNC', '//FENCE_CHECK'].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => {
                        setMcpCommand(cmd);
                        void handleRunMcp(cmd);
                      }}
                      className="px-2.5 py-1 text-[11px] font-mono text-neutral-300 bg-[#141418] hover:bg-white/10 border border-white/10 rounded cursor-pointer"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleRunMcp(mcpCommand);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={mcpCommand}
                    onChange={(e) => setMcpCommand(e.target.value)}
                    className="flex-1 bg-[#050505] border border-white/15 rounded px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'mcp' || !isOnline}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#d4af37] text-[#050505] rounded cursor-pointer disabled:opacity-40"
                  >
                    Run
                  </button>
                </form>
                {mcpResult && (
                  <div className="p-3 bg-[#050505] border border-white/10 space-y-2">
                    <div className="text-xs text-emerald-300">{mcpResult.output}</div>
                    <pre className="text-[11px] font-mono text-neutral-400 overflow-x-auto">
                      {mcpResult.htmlFragment}
                    </pre>
                  </div>
                )}
              </div>
            </aside>

            {/* Canonical Doc Reader */}
            <section className="xl:col-span-8 border border-white/10 bg-[#0c0c0f] p-6 space-y-5">
              {loadedDoc ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                    <div>
                      <div className="text-xs font-mono text-[#d4af37]">
                        {loadedDoc.docId} · VCL {loadedDoc.vclHash} · {loadedDoc.reference}
                      </div>
                      <h3 className="font-display text-xl font-semibold text-white mt-1">
                        {loadedDoc.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void verifyDocVclHash(loadedDoc.slug)}
                        className="px-3 py-1.5 text-xs font-mono text-emerald-300 border border-emerald-500/30 hover:border-emerald-400 rounded cursor-pointer"
                      >
                        {docVclCheck?.valid ? 'VCL Hash Valid' : 'Verify VCL Hash'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDocHtml((prev) => !prev)}
                        className="px-3 py-1.5 text-xs font-mono text-neutral-300 border border-white/15 hover:border-[#d4af37]/60 rounded cursor-pointer"
                      >
                        {showDocHtml ? 'Rendered Spec' : 'Raw HTML Fragment'}
                      </button>
                    </div>
                  </div>

                  {showDocHtml ? (
                    <pre className="p-4 bg-[#050505] border border-white/10 text-xs font-mono text-emerald-300 overflow-x-auto leading-relaxed">
                      {loadedDoc.htmlFragment}
                    </pre>
                  ) : (
                    <div className="space-y-5">
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {loadedDoc.summary}
                      </p>

                      <div className="space-y-2">
                        <div className="text-xs font-mono text-neutral-400">
                          Binding Architectural Invariants
                        </div>
                        <ul className="space-y-2 text-xs text-neutral-300 list-disc list-inside leading-relaxed">
                          {loadedDoc.invariants.map((inv) => (
                            <li key={inv}>{inv}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-mono text-neutral-400">
                          Canonical HTMX Declarative Pattern
                        </div>
                        <pre className="p-4 bg-[#050505] border border-white/10 text-xs font-mono text-[#d4af37] overflow-x-auto leading-relaxed">
                          {loadedDoc.htmxSnippet}
                        </pre>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-xs text-neutral-500">Loading canonical document...</div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: OPEN-NOTEBOOKS SOVEREIGN STORE & WORLDTREE CAPSULES */}
      {subTab === 'notebooks' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <section className="xl:col-span-6 border border-white/10 bg-[#0c0c0f] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display text-base font-semibold text-white">
                  Mind 2: Open-Notebooks Store
                </h3>
              </div>
              <span className="text-xs font-mono text-neutral-400 tabular-nums">
                {snapshot.notebooks.length} notebooks
              </span>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {snapshot.notebooks.map((nb) => (
                <div key={nb.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-white">{nb.name}</div>
                    <p className="text-xs text-neutral-400 mt-0.5">{nb.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => void handleDeleteNotebook(nb.id)}
                    aria-label={`Delete ${nb.name}`}
                    className="p-1 text-neutral-500 hover:text-rose-400 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateNotebook} className="space-y-3">
              <div className="text-xs font-mono text-neutral-400">Create Sovereign Notebook</div>
              <input
                type="text"
                value={nbName}
                onChange={(e) => setNbName(e.target.value)}
                placeholder="Notebook name"
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
              />
              <input
                type="text"
                value={nbDesc}
                onChange={(e) => setNbDesc(e.target.value)}
                placeholder="Scope and purpose"
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white placeholder-neutral-600 focus:outline-none focus:border-[#d4af37]"
              />
              <button
                type="submit"
                disabled={!nbName.trim() || !isOnline}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] text-xs font-semibold rounded transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Notebook
              </button>
            </form>
          </section>

          <section className="xl:col-span-6 border border-white/10 bg-[#0c0c0f] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                WorldTree Memory Capsules
              </h3>
              <span className="text-xs font-mono text-neutral-400 tabular-nums">
                {snapshot.memories.length} capsules
              </span>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10 max-h-[280px] overflow-y-auto">
              {snapshot.memories.map((node) => (
                <div key={node.id} className="py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-white">{node.title}</span>
                    <span className="text-xs font-mono text-[#d4af37]">{node.namespace}</span>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed">{node.content}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleStoreMemory} className="space-y-3">
              <div className="text-xs font-mono text-neutral-400">Index New Memory Capsule</div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="Capsule title"
                  className="col-span-2 bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  value={memNamespace}
                  onChange={(e) => setMemNamespace(e.target.value)}
                  placeholder="Namespace"
                  className="bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs font-mono text-white"
                />
              </div>
              <textarea
                rows={2}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="Knowledge capsule content..."
                className="w-full bg-[#050505] border border-white/15 rounded px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={!memTitle.trim() || !memContent.trim() || !isOnline}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/10 hover:bg-white/15 disabled:opacity-40 text-white text-xs font-medium rounded transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Index Capsule
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 4: PROVENANCE RECEIPT LEDGER */}
      {subTab === 'ledger' && (
        <section className="border border-white/10 bg-[#0c0c0f]">
          <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Provenance Receipt Ledger
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Append-only, tenant-scoped SHA-256 hash chain recording Twin-Brain syncs,
                promotions, and fencing events
              </p>
            </div>
            <div className="flex items-center gap-3">
              {chainResult && (
                <span
                  className={`text-xs font-mono ${
                    chainResult.valid ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {chainResult.valid
                    ? `Chain Valid (${chainResult.checkedCount} receipts)`
                    : 'Hash Chain Tamper Detected'}
                </span>
              )}
              <button
                type="button"
                onClick={() => void verifyReceiptChain()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white border border-white/15 hover:border-emerald-500/60 rounded transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Verify Hash Chain
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="border-b border-white/10 text-neutral-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Seq</th>
                  <th className="py-3 px-4 font-medium">Actor · Tenant</th>
                  <th className="py-3 px-4 font-medium">Summary</th>
                  <th className="py-3 px-4 font-medium">Prev → Receipt Hash</th>
                  <th className="py-3 px-4 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {snapshot.ledger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 px-4 text-neutral-500 tabular-nums">#{entry.sequence}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-white">{entry.actor}</span>
                      <span className="text-neutral-500"> · {entry.tenant}</span>
                    </td>
                    <td className="py-3 px-4 font-sans text-neutral-200">{entry.summary}</td>
                    <td className="py-3 px-4 text-neutral-400 tabular-nums whitespace-nowrap">
                      {entry.prevHash.slice(0, 8)} →{' '}
                      <span className="text-emerald-400">{entry.receiptHash.slice(0, 10)}</span>
                    </td>
                    <td className="py-3 px-4 text-right text-neutral-500 tabular-nums whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleTimeString()} · {entry.durationMs}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
