import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  GitBranch,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CognitoAgentRole,
  EcosystemSnapshot,
  ForgeContentItem,
  ForgeSynapseEdge,
  ForgeSynapseNode,
  MerlinDagRun,
  MerlinForgeState,
  RiskTier,
} from '../shared/types.ts';

interface MerlinsForgePanelProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => Promise<void>;
  onSwitchToAuthorityGate: () => void;
}

type ForgeTab = 'agents' | 'content' | 'synapse' | 'nexus' | 'oculus';

const COGNITO_ROLES: Array<{ role: CognitoAgentRole; title: string; summary: string }> = [
  { role: 'Strategos', title: 'Strategic Planning', summary: 'Market analysis & campaign strategies' },
  { role: 'Lexica', title: 'Content Creation', summary: 'Multi-channel brand copy & drafts' },
  { role: 'Visio', title: 'Visual Design', summary: 'Creative direction & campaign assets' },
  { role: 'Optimus', title: 'Campaign Optimization', summary: 'Performance ROI & budget tuning' },
  { role: 'Connecta', title: 'Social Media', summary: 'Cross-channel publishing & engagement' },
  { role: 'Crawler', title: 'SEO Analysis', summary: 'Search structure & semantic indexing' },
  { role: 'Fixer', title: 'Technical Optimization', summary: 'MarTech stack & pipeline repair' },
  { role: 'Insight', title: 'Analytics Agent', summary: 'Nexus telemetry & executive reporting' },
  { role: 'Converse', title: 'Client Communication', summary: 'Partner updates & ticket triage' },
  { role: 'Sentinel', title: 'Error Detection', summary: 'Anomaly & policy drift monitoring' },
  { role: 'NexusLink', title: 'Human Interface', summary: 'Agent-to-operator HITL orchestration' },
];

const HITL_POINT_OPTIONS = [
  'Content Creation',
  'Campaign Launch',
  'Budget Changes',
  'Strategy Changes',
  'Brand Alignment',
  'Client Communications',
  'Escalation Handling',
  'Insight Validation',
  'System Changes',
];

const SYMBOLECT_NODES: Array<{ label: string; subtitle: string }> = [
  { label: 'Human Review', subtitle: 'Oculus HITL Gate' },
  { label: 'Approve', subtitle: 'Excalibur Clearance' },
  { label: 'Reject', subtitle: 'Halt & Revise' },
  { label: 'Edit', subtitle: 'Operator Refinement' },
  { label: 'Performance', subtitle: 'Nexus Telemetry Check' },
];

const QUICK_DIRECTIVES = [
  'Audit the 4-router Bifrost inference mesh and stage a Kickbox Audio L4 mastering launch',
  'Coordinate Strategos, Lexica, and Optimus for an Obsidian Spire campaign with Oculus HITL approval',
  'Verify CAMELOT_OS v1.2 contracts and reconcile Nexus analytics connectors under Sentinel policy',
];

function riskBadgeStyle(risk: RiskTier): string {
  if (risk === 'L5' || risk === 'L4') return 'text-rose-300 border-rose-500/40 bg-rose-950/25';
  if (risk === 'L3' || risk === 'L2') return 'text-[#d4af37] border-[#d4af37]/40 bg-[#d4af37]/10';
  return 'text-emerald-300 border-emerald-500/40 bg-emerald-950/25';
}

export function MerlinsForgePanel({
  snapshot,
  onRefresh,
  onSwitchToAuthorityGate,
}: MerlinsForgePanelProps) {
  const forge: MerlinForgeState = snapshot.merlinForge;
  const [tab, setTab] = useState<ForgeTab>('agents');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Agent Creator form
  const [showCreateAgent, setShowCreateAgent] = useState(false);
  const [agentName, setAgentName] = useState('');
  const [agentRole, setAgentRole] = useState<CognitoAgentRole>('Strategos');
  const [agentDesc, setAgentDesc] = useState('');
  const [agentAutonomy, setAgentAutonomy] =
    useState<MerlinForgeState['globalAutonomy']>('Bounded');
  const [agentHitl, setAgentHitl] = useState<string[]>(['Content Creation', 'Campaign Launch']);
  const [agentPrompt, setAgentPrompt] = useState(
    'You are an Excalibur-governed Cognito agent operating inside Merlin Forge.',
  );
  const [agentTemp, setAgentTemp] = useState(0.45);
  const [agentMaxTokens, setAgentMaxTokens] = useState(1024);

  // Content Workflow state
  const [contentFilter, setContentFilter] = useState<'All' | ForgeContentItem['status']>('All');
  const [selectedContentId, setSelectedContentId] = useState<string | null>(
    forge.contentItems[0]?.id ?? null,
  );
  const [contentTitle, setContentTitle] = useState('');
  const [contentType, setContentType] = useState<ForgeContentItem['contentType']>('Blog Post');
  const [contentAgent, setContentAgent] = useState<CognitoAgentRole>('Lexica');
  const [contentBrief, setContentBrief] = useState('');
  const [generateWithAi, setGenerateWithAi] = useState(true);
  const [editedContentBody, setEditedContentBody] = useState('');

  // Synapse + Merlin DAG state
  const [synNodes, setSynNodes] = useState<ForgeSynapseNode[]>(() => forge.synapseNodes);
  const [synEdges, setSynEdges] = useState<ForgeSynapseEdge[]>(() => forge.synapseEdges);
  const [selectedSynNodeId, setSelectedSynNodeId] = useState<string | null>(
    forge.synapseNodes[0]?.id ?? null,
  );
  const [dagIntent, setDagIntent] = useState('');
  const [selectedDagId, setSelectedDagId] = useState<string | null>(
    snapshot.merlinDags?.[0]?.id ?? null,
  );

  // Nexus Data Sources form
  const [dsName, setDsName] = useState('');
  const [dsProvider, setDsProvider] = useState('Google Search Console');
  const [dsAccountId, setDsAccountId] = useState('');

  // Oculus review edit state
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editingReviewText, setEditingReviewText] = useState('');

  const filteredContent = useMemo(() => {
    if (contentFilter === 'All') return forge.contentItems;
    return forge.contentItems.filter((c) => c.status === contentFilter);
  }, [forge.contentItems, contentFilter]);

  const selectedContent = useMemo(() => {
    const found =
      forge.contentItems.find((c) => c.id === selectedContentId) ?? filteredContent[0] ?? null;
    return found;
  }, [forge.contentItems, selectedContentId, filteredContent]);

  const activeDag: MerlinDagRun | null = useMemo(() => {
    const list = snapshot.merlinDags || [];
    if (list.length === 0) return null;
    return list.find((d) => d.id === selectedDagId) ?? list[0];
  }, [snapshot.merlinDags, selectedDagId]);

  const pendingReviewsCount = forge.oculusReviews.filter((r) => r.status === 'Pending').length;

  const toggleHitlPoint = (point: string) => {
    setAgentHitl((prev) =>
      prev.includes(point) ? prev.filter((p) => p !== point) : [...prev, point],
    );
  };

  const handleCreateAgent = async (e: FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    setBusyKey('create_agent');
    setNotice(null);
    try {
      const res = await fetch('/api/merlin-forge/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: agentName.trim(),
          role: agentRole,
          description: agentDesc.trim(),
          autonomyLevel: agentAutonomy,
          hitlReviewPoints: agentHitl,
          systemPrompt: agentPrompt.trim(),
          temperature: agentTemp,
          maxTokens: agentMaxTokens,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to forge agent.');
      setAgentName('');
      setAgentDesc('');
      setShowCreateAgent(false);
      setNotice({ tone: 'ok', text: data.receipt?.summary || `Forged ${data.agent.name}.` });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Agent creation failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAgentAction = async (
    agentId: string,
    action: 'deploy' | 'pause' | 'draft' | 'test',
  ) => {
    setBusyKey(`${agentId}:${action}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/merlin-forge/agents/${encodeURIComponent(agentId)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Agent action failed.');
      setNotice({
        tone: 'ok',
        text: data.testOutput || data.receipt?.summary || `Updated agent status.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Agent action error.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateContent = async (e: FormEvent) => {
    e.preventDefault();
    if (!contentTitle.trim() || !contentBrief.trim()) return;
    setBusyKey('create_content');
    setNotice(null);
    try {
      const res = await fetch('/api/merlin-forge/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: contentTitle.trim(),
          contentType,
          assignedAgent: contentAgent,
          brief: contentBrief.trim(),
          generateWithAi,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Content creation failed.');
      setContentTitle('');
      setContentBrief('');
      setSelectedContentId(data.item.id);
      setEditedContentBody(data.item.body);
      setNotice({
        tone: 'ok',
        text: `Created "${data.item.title}" and queued Oculus HITL review ${data.review?.id}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Content request error.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleContentStatus = async (
    item: ForgeContentItem,
    status: ForgeContentItem['status'],
  ) => {
    setBusyKey(`cnt:${item.id}:${status}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/merlin-forge/content/${encodeURIComponent(item.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          body: editedContentBody.trim() || item.body,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Status update failed.');
      setNotice({ tone: 'ok', text: data.receipt?.summary || `Marked as ${status}.` });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Content update failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddSynapseNode = (kind: 'agent' | 'symbolect', label: string, subtitle: string) => {
    const newId = `syn_${Date.now().toString(36).slice(-4)}`;
    const idx = synNodes.length;
    const x = Math.min(86, 12 + (idx % 4) * 23);
    const y = Math.min(78, 20 + Math.floor(idx / 4) * 34);
    const nextNode: ForgeSynapseNode = { id: newId, kind, label, subtitle, x, y };
    const nextNodes = [...synNodes, nextNode];
    const nextEdges = [...synEdges];
    const sourceId = selectedSynNodeId || synNodes[synNodes.length - 1]?.id;
    if (sourceId) {
      nextEdges.push({
        id: `edge_${Date.now().toString(36).slice(-4)}`,
        from: sourceId,
        to: newId,
        condition: kind === 'symbolect' ? 'HITL Gate' : 'Handoff',
      });
    }
    setSynNodes(nextNodes);
    setSynEdges(nextEdges);
    setSelectedSynNodeId(newId);
  };

  const handleRemoveSynapseNode = (id: string) => {
    setSynNodes((prev) => prev.filter((n) => n.id !== id));
    setSynEdges((prev) => prev.filter((e) => e.from !== id && e.to !== id));
    if (selectedSynNodeId === id) setSelectedSynNodeId(null);
  };

  const handleSaveSynapse = async () => {
    setBusyKey('save_synapse');
    setNotice(null);
    try {
      const res = await fetch('/api/merlin-forge/synapse', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodes: synNodes, edges: synEdges }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save Synapse graph.');
      setNotice({ tone: 'ok', text: data.receipt?.summary || 'Synapse topology saved.' });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCompileDag = async (e: FormEvent) => {
    e.preventDefault();
    if (!dagIntent.trim()) return;
    setBusyKey('compile_dag');
    setNotice(null);
    try {
      const res = await fetch('/api/merlin/dag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ intent: dagIntent.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Merlin DAG compilation failed.');
      if (data.dag?.id) setSelectedDagId(data.dag.id);
      setDagIntent('');
      setNotice({
        tone: 'ok',
        text: `Merlin compiled ${data.dag?.nodes?.length || 0}-stage execution DAG (${data.dag?.id}).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'DAG compilation failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePromoteDagNode = async (dagId: string, nodeId: string) => {
    setBusyKey(`promote:${dagId}:${nodeId}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/merlin/dag/${encodeURIComponent(dagId)}/promote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Promotion failed.');
      setNotice({
        tone: 'ok',
        text: `Promoted ${nodeId} to Excalibur Mission ${data.mission?.id} (${data.mission?.riskTier}).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Promotion failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddDataSource = async (e: FormEvent) => {
    e.preventDefault();
    if (!dsName.trim() || !dsAccountId.trim()) return;
    setBusyKey('add_ds');
    setNotice(null);
    try {
      const res = await fetch('/api/merlin-forge/data-sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: dsName.trim(),
          provider: dsProvider.trim(),
          accountId: dsAccountId.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add data source.');
      setDsName('');
      setDsAccountId('');
      setNotice({ tone: 'ok', text: data.receipt?.summary || 'Connected Nexus data source.' });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Add source failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleDataSource = async (id: string, mode: 'toggle' | 'sync') => {
    setBusyKey(`ds:${id}:${mode}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/merlin-forge/data-sources/${encodeURIComponent(id)}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Nexus action failed.');
      setNotice({ tone: 'ok', text: data.receipt?.summary || 'Updated data source.' });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Nexus error.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleAutonomyChange = async (globalAutonomy: MerlinForgeState['globalAutonomy']) => {
    setBusyKey('autonomy');
    setNotice(null);
    try {
      const res = await fetch('/api/merlin-forge/oculus/autonomy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ globalAutonomy }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Autonomy update failed.');
      setNotice({ tone: 'ok', text: data.receipt?.summary || `Autonomy set to ${globalAutonomy}.` });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Autonomy update failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleOculusDecision = async (
    reviewId: string,
    decision: 'approve' | 'reject' | 'edit' | 'escalate',
    draftExcerpt?: string,
  ) => {
    setBusyKey(`ocr:${reviewId}:${decision}`);
    setNotice(null);
    try {
      const res = await fetch(`/api/merlin-forge/oculus/${encodeURIComponent(reviewId)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, draftExcerpt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Oculus decision failed.');
      setEditingReviewId(null);
      setNotice({ tone: 'ok', text: data.receipt?.summary || `Recorded ${decision}.` });
      await onRefresh();
    } catch (err) {
      setNotice({ tone: 'warn', text: err instanceof Error ? err.message : 'Oculus action failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Merlin's Forge Header & Pillar Navigation */}
      <section className="border border-[#d4af37]/30 bg-[#0d1219] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.24em] text-[#d4af37]">
              Excalibur Exclusive · Merlin&apos;s Forge (Cognito · Synapse · Nexus · Oculus)
            </div>
            <h2 className="font-display text-2xl font-semibold text-white mt-1">
              Merlin&apos;s Forge — Sovereign Agency &amp; Workflow Foundry
            </h2>
            <p className="text-xs text-neutral-400 mt-1 max-w-3xl leading-relaxed">
              Integrated exclusively inside Excalibur Command Center. Forge specialized 11-role
              Cognito agents, orchestrate AI-human Content Workflows, design Synapse &amp; Merlin
              DAG graphs, govern Nexus data connectors, and clear Oculus HITL reviews directly into
              Excalibur leases.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('agents');
                setShowCreateAgent(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Agent
            </button>
          </div>
        </div>

        {/* 5 Forge Pillar Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {(
            [
              {
                id: 'agents',
                label: 'Agent Foundry',
                meta: `${forge.agents.length} Agents`,
                icon: Bot,
              },
              {
                id: 'content',
                label: 'Content Workflow',
                meta: `${forge.contentItems.length} Pipeline`,
                icon: FileText,
              },
              {
                id: 'synapse',
                label: 'Synapse & DAG',
                meta: `${synNodes.length} Nodes · ${snapshot.merlinDags.length} DAGs`,
                icon: GitBranch,
              },
              {
                id: 'nexus',
                label: 'Nexus Sources',
                meta: `${forge.dataSources.filter((d) => d.status === 'Connected').length}/${forge.dataSources.length} Live`,
                icon: Database,
              },
              {
                id: 'oculus',
                label: 'Oculus Oversight',
                meta: `${pendingReviewsCount} Pending`,
                icon: Eye,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`p-3 text-left border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#141e2c] border-[#d4af37] text-white'
                    : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-neutral-200 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#d4af37]' : 'text-neutral-500'}`} />
                  <span className="truncate">{item.label}</span>
                </div>
                <div className="mt-1 font-mono text-[10px] text-neutral-500 tabular-nums">
                  {item.meta}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {notice && (
        <div
          className={`px-4 py-3 text-xs font-mono border ${
            notice.tone === 'ok'
              ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-950/30 border-rose-500/35 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: COGNITO AGENT FOUNDRY */}
      {tab === 'agents' && (
        <div className="space-y-6">
          {showCreateAgent && (
            <form
              onSubmit={handleCreateAgent}
              className="border border-[#d4af37]/40 bg-[#0d1219] p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-white">
                    Forge New Cognito Agent
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Select one of the 11 specialized Cognito roles, autonomy ceiling, and HITL gates.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateAgent(false)}
                  className="text-xs font-mono text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {COGNITO_ROLES.map((r) => {
                  const active = agentRole === r.role;
                  return (
                    <button
                      key={r.role}
                      type="button"
                      onClick={() => setAgentRole(r.role)}
                      className={`p-2.5 text-left border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#16202e] border-[#d4af37] text-white'
                          : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-semibold">{r.role}</div>
                      <div className="text-[10px] text-neutral-500 truncate">{r.title}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1">
                    Agent Name
                  </label>
                  <input
                    type="text"
                    required
                    value={agentName}
                    onChange={(e) => setAgentName(e.target.value)}
                    placeholder="e.g. Strategos Growth Lead"
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1">
                    Autonomy Level
                  </label>
                  <select
                    value={agentAutonomy}
                    onChange={(e) =>
                      setAgentAutonomy(e.target.value as MerlinForgeState['globalAutonomy'])
                    }
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="Supervised">Supervised (All Actions HITL)</option>
                    <option value="Bounded">Bounded (Key Gates HITL)</option>
                    <option value="Autonomous-HITL">Autonomous with Escalation</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1">
                      Temp ({agentTemp})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={agentTemp}
                      onChange={(e) => setAgentTemp(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-[#080b10] border border-white/15 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1">
                      Max Tokens
                    </label>
                    <input
                      type="number"
                      min={128}
                      max={8192}
                      step={128}
                      value={agentMaxTokens}
                      onChange={(e) => setAgentMaxTokens(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-[#080b10] border border-white/15 text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1">
                    Purpose &amp; Scope
                  </label>
                  <input
                    type="text"
                    value={agentDesc}
                    onChange={(e) => setAgentDesc(e.target.value)}
                    placeholder="Describe what this agent executes inside Excalibur..."
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1">
                    System Prompt
                  </label>
                  <input
                    type="text"
                    value={agentPrompt}
                    onChange={(e) => setAgentPrompt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase text-neutral-400 mb-2">
                  HITL Review Points
                </div>
                <div className="flex flex-wrap gap-2">
                  {HITL_POINT_OPTIONS.map((pt) => {
                    const checked = agentHitl.includes(pt);
                    return (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => toggleHitlPoint(pt)}
                        className={`px-2.5 py-1 text-[11px] border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#16202e] border-[#d4af37] text-white'
                            : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {pt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyKey === 'create_agent' || !agentName.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Forge {agentRole} Agent
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {forge.agents.map((agent) => (
              <article
                key={agent.id}
                className="border border-white/10 bg-[#0d1219] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#d4af37]">
                        {agent.role} · {agent.autonomyLevel}
                      </div>
                      <h3 className="font-display text-base font-semibold text-white mt-0.5">
                        {agent.name}
                      </h3>
                    </div>
                    <span
                      className={`font-mono text-[10px] uppercase ${
                        agent.status === 'Active'
                          ? 'text-emerald-400'
                          : agent.status === 'Draft'
                            ? 'text-[#d4af37]'
                            : 'text-neutral-500'
                      }`}
                    >
                      {agent.status}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed">{agent.description}</p>
                  <div className="font-mono text-[11px] text-neutral-500">
                    Model: {agent.model} · HITL: {agent.hitlReviewPoints.join(', ') || 'None'}
                  </div>
                  {agent.lastTestSummary && (
                    <div className="p-2.5 bg-[#080b10] border border-emerald-500/25 text-[11px] text-emerald-200 leading-relaxed">
                      {agent.lastTestSummary}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey === `${agent.id}:test`}
                    onClick={() => void handleAgentAction(agent.id, 'test')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs bg-[#080b10] hover:bg-[#141e2c] text-neutral-200 border border-white/15 cursor-pointer disabled:opacity-40"
                  >
                    <Play className="w-3 h-3 text-[#d4af37]" />
                    {busyKey === `${agent.id}:test` ? 'Testing…' : 'Test'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `${agent.id}:deploy` || busyKey === `${agent.id}:pause`}
                    onClick={() =>
                      void handleAgentAction(agent.id, agent.status === 'Active' ? 'pause' : 'deploy')
                    }
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                      agent.status === 'Active'
                        ? 'bg-[#141c27] hover:bg-[#1f2937] text-neutral-200 border border-white/15'
                        : 'bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10]'
                    }`}
                  >
                    {agent.status === 'Active' ? 'Pause' : 'Deploy'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: CONTENT WORKFLOW (VERTICAL SLICE) */}
      {tab === 'content' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Pipeline List + New Request Composer */}
          <div className="xl:col-span-5 space-y-5">
            <div className="border border-white/10 bg-[#0d1219] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-white">
                  Content Pipeline
                </h3>
                <div className="flex flex-wrap gap-1">
                  {(['All', 'Draft', 'Review', 'Approved', 'Rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setContentFilter(st)}
                      className={`px-2 py-1 text-[11px] font-mono cursor-pointer ${
                        contentFilter === st
                          ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                          : 'bg-[#080b10] text-neutral-400 hover:text-white border border-white/10'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                {filteredContent.map((item) => {
                  const active = selectedContent?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedContentId(item.id);
                        setEditedContentBody(item.body);
                      }}
                      className={`w-full p-3.5 text-left transition-colors cursor-pointer ${
                        active ? 'bg-[#141e2c]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#d4af37]">{item.contentType}</span>
                        <span
                          className={
                            item.status === 'Approved'
                              ? 'text-emerald-400'
                              : item.status === 'Rejected'
                                ? 'text-rose-400'
                                : 'text-neutral-300'
                          }
                        >
                          {item.status}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-white mt-1">{item.title}</div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">
                        Agent: {item.assignedAgent}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={handleCreateContent}
              className="border border-white/10 bg-[#0d1219] p-5 space-y-3"
            >
              <h3 className="font-display text-sm font-semibold text-white">
                New Content Request
              </h3>
              <input
                type="text"
                required
                value={contentTitle}
                onChange={(e) => setContentTitle(e.target.value)}
                placeholder="Content title..."
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={contentType}
                  onChange={(e) =>
                    setContentType(e.target.value as ForgeContentItem['contentType'])
                  }
                  className="px-2.5 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                >
                  <option value="Blog Post">Blog Post</option>
                  <option value="Email">Email</option>
                  <option value="Social Post">Social Post</option>
                  <option value="Campaign Brief">Campaign Brief</option>
                </select>
                <select
                  value={contentAgent}
                  onChange={(e) => setContentAgent(e.target.value as CognitoAgentRole)}
                  className="px-2.5 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                >
                  {COGNITO_ROLES.map((r) => (
                    <option key={r.role} value={r.role}>
                      {r.role}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={contentBrief}
                onChange={(e) => setContentBrief(e.target.value)}
                placeholder="Brief instructions for AI + human review..."
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateWithAi}
                    onChange={(e) => setGenerateWithAi(e.target.checked)}
                    className="accent-[#d4af37]"
                  />
                  Draft with Gemini
                </label>
                <button
                  type="submit"
                  disabled={busyKey === 'create_content'}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-40"
                >
                  {busyKey === 'create_content' ? 'Drafting…' : 'Create Content Request'}
                </button>
              </div>
            </form>
          </div>

          {/* Right: Content Inspector & HITL Approval */}
          <div className="xl:col-span-7 border border-white/10 bg-[#0d1219] p-6 space-y-4">
            {selectedContent ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <div className="font-mono text-xs text-[#d4af37]">
                      {selectedContent.contentType} · {selectedContent.assignedAgent} ·{' '}
                      {selectedContent.id}
                    </div>
                    <h3 className="font-display text-xl font-semibold text-white mt-1">
                      {selectedContent.title}
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-emerald-400">
                    {selectedContent.status}
                  </span>
                </div>

                <div className="text-xs text-neutral-400">
                  <span className="font-mono text-neutral-500">Brief: </span>
                  {selectedContent.brief}
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-neutral-400 mb-1.5">
                    Collaborative Draft Copy
                  </label>
                  <textarea
                    rows={8}
                    value={editedContentBody || selectedContent.body}
                    onChange={(e) => setEditedContentBody(e.target.value)}
                    className="w-full p-3 text-sm bg-[#080b10] border border-white/15 text-neutral-100 leading-relaxed focus:border-[#d4af37] focus:outline-none"
                  />
                </div>

                {selectedContent.receiptHash && (
                  <div className="text-xs font-mono text-emerald-400">
                    Receipt Hash: {selectedContent.receiptHash}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleContentStatus(selectedContent, 'Approved')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Content
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleContentStatus(selectedContent, 'Review')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#141c27] hover:bg-[#1f2937] text-white border border-white/15 cursor-pointer"
                  >
                    Save &amp; Keep in Review
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleContentStatus(selectedContent, 'Rejected')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-300 border border-rose-500/35 hover:bg-rose-950/40 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-sm text-neutral-500">
                Select a content item from the pipeline or create a new request.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SYNAPSE WORKFLOW DESIGNER + MERLIN DAG COMPILER */}
      {tab === 'synapse' && (
        <div className="space-y-6">
          {/* Synapse Visual Workflow Designer */}
          <section className="border border-white/10 bg-[#0d1219] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#d4af37]">
                  Synapse Workflow Engine · Agent &amp; Symbolect Nodes
                </div>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  Interactive Synapse Workflow Canvas
                </h3>
              </div>
              <button
                type="button"
                disabled={busyKey === 'save_synapse'}
                onClick={() => void handleSaveSynapse()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" />
                {busyKey === 'save_synapse' ? 'Saving…' : 'Save Synapse Graph'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Node Palette */}
              <div className="lg:col-span-4 space-y-4">
                <div>
                  <div className="text-[11px] font-mono uppercase text-neutral-400 mb-2">
                    Add Cognito Agent Node
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COGNITO_ROLES.map((r) => (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => handleAddSynapseNode('agent', r.role, r.title)}
                        className="px-2.5 py-1 text-[11px] bg-[#080b10] hover:bg-[#141e2c] text-neutral-200 border border-white/15 cursor-pointer"
                      >
                        + {r.role}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-mono uppercase text-neutral-400 mb-2">
                    Add Symbolect HITL Node
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SYMBOLECT_NODES.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => handleAddSynapseNode('symbolect', s.label, s.subtitle)}
                        className="px-2.5 py-1 text-[11px] bg-[#131915] hover:bg-[#1b2921] text-emerald-300 border border-emerald-500/35 cursor-pointer"
                      >
                        + {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* SVG Synapse Canvas */}
              <div className="lg:col-span-8 border border-white/10 bg-[#080b10] p-4 min-h-[300px] relative overflow-hidden">
                <svg
                  viewBox="0 0 100 90"
                  className="w-full h-[290px]"
                  role="img"
                  aria-label="Synapse Workflow Graph"
                >
                  {synEdges.map((edge) => {
                    const fromNode = synNodes.find((n) => n.id === edge.from);
                    const toNode = synNodes.find((n) => n.id === edge.to);
                    if (!fromNode || !toNode) return null;
                    return (
                      <g key={edge.id}>
                        <line
                          x1={fromNode.x + 8}
                          y1={fromNode.y + 6}
                          x2={toNode.x + 8}
                          y2={toNode.y + 6}
                          stroke="rgba(212,175,55,0.55)"
                          strokeWidth="0.45"
                        />
                      </g>
                    );
                  })}
                  {synNodes.map((node) => {
                    const selected = selectedSynNodeId === node.id;
                    const isSym = node.kind === 'symbolect';
                    return (
                      <g
                        key={node.id}
                        onClick={() => setSelectedSynNodeId(node.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={node.x}
                          y={node.y}
                          width="17"
                          height="12"
                          fill={isSym ? '#0b1915' : '#0f1622'}
                          stroke={selected ? '#d4af37' : isSym ? '#10b981' : 'rgba(255,255,255,0.28)'}
                          strokeWidth={selected ? '0.6' : '0.35'}
                        />
                        <text
                          x={node.x + 8.5}
                          y={node.y + 5.2}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="2.5"
                          fontFamily="JetBrains Mono, monospace"
                          fontWeight="600"
                        >
                          {node.label}
                        </text>
                        <text
                          x={node.x + 8.5}
                          y={node.y + 9.2}
                          textAnchor="middle"
                          fill={isSym ? '#34d399' : '#9ca3af'}
                          fontSize="1.8"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {node.subtitle.slice(0, 18)}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {selectedSynNodeId && (
                  <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-xs font-mono">
                    <span className="text-neutral-400">
                      Selected Node:{' '}
                      <span className="text-white">
                        {synNodes.find((n) => n.id === selectedSynNodeId)?.label}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSynapseNode(selectedSynNodeId)}
                      className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove Node
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Merlin Live Gemini DAG Compiler (Excalibur-Bound) */}
          <section className="border border-white/10 bg-[#0d1219] p-6 space-y-5">
            <div className="border-b border-white/10 pb-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#d4af37]">
                Merlin DAG Compiler · gemini-4-hydrogen Structured Graph
              </div>
              <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                Compile Sovereign Directive &amp; Promote to Excalibur Gate
              </h3>
            </div>

            <form onSubmit={handleCompileDag} className="space-y-3">
              <textarea
                rows={2}
                value={dagIntent}
                onChange={(e) => setDagIntent(e.target.value)}
                placeholder="Describe a multi-stage operation for Merlin to decompose into Knight assignments, risk tiers, and Excalibur proposals..."
                className="w-full p-3 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {QUICK_DIRECTIVES.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setDagIntent(preset)}
                      className="px-2.5 py-1 text-[11px] bg-[#080b10] text-neutral-400 hover:text-white border border-white/10 cursor-pointer"
                    >
                      Directive {idx + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={busyKey === 'compile_dag' || dagIntent.trim().length < 6}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-40"
                >
                  {busyKey === 'compile_dag' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitBranch className="w-3.5 h-3.5" />
                  )}
                  Compile Merlin DAG
                </button>
              </div>
            </form>

            {activeDag && (
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-[#d4af37]">
                    {activeDag.id} · {activeDag.model}
                  </span>
                  <span className="text-neutral-500">Receipt {activeDag.receiptHash}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {activeDag.nodes.map((node) => {
                    const key = `promote:${activeDag.id}:${node.id}`;
                    return (
                      <div
                        key={node.id}
                        className="border border-white/10 bg-[#080b10] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className="text-[#d4af37]">{node.id.toUpperCase()}</span>
                            <span className={`px-1.5 py-0.5 border ${riskBadgeStyle(node.riskTier)}`}>
                              {node.riskTier}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-white">{node.title}</div>
                          <p className="text-[11px] text-neutral-400 leading-relaxed">
                            {node.description}
                          </p>
                          <div className="font-mono text-[10px] text-neutral-500">
                            Knight: {node.assignedKnight}
                          </div>
                        </div>

                        {node.status === 'PROMOTED' && node.promotedMissionId ? (
                          <button
                            type="button"
                            onClick={onSwitchToAuthorityGate}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-mono text-emerald-300 border border-emerald-500/40 bg-emerald-950/25 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {node.promotedMissionId}
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === key}
                            onClick={() => void handlePromoteDagNode(activeDag.id, node.id)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-mono uppercase text-[#d4af37] border border-[#d4af37]/50 hover:bg-[#d4af37] hover:text-[#080b10] cursor-pointer disabled:opacity-40"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Promote to Excalibur
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: NEXUS DATA SOURCES */}
      {tab === 'nexus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {forge.dataSources.map((ds) => {
              const connected = ds.status === 'Connected';
              return (
                <div
                  key={ds.id}
                  className="border border-white/10 bg-[#0d1219] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[#d4af37]">{ds.provider}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          connected ? 'text-emerald-400' : 'text-neutral-500'
                        }`}
                      >
                        {ds.status}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-white">{ds.name}</h3>
                    <div className="font-mono text-xs text-neutral-400 tabular-nums">
                      Account: {ds.accountId} · {ds.recordsSynced.toLocaleString()} records
                    </div>
                    <div className="font-mono text-[11px] text-neutral-500">
                      {ds.lastSyncedAt
                        ? `Last Synced: ${new Date(ds.lastSyncedAt).toLocaleString()}`
                        : 'Never synced'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      disabled={busyKey === `ds:${ds.id}:toggle`}
                      onClick={() => void handleToggleDataSource(ds.id, 'toggle')}
                      className={`flex-1 py-1.5 text-xs font-semibold cursor-pointer ${
                        connected
                          ? 'bg-[#080b10] text-neutral-200 border border-white/15 hover:border-rose-400/50'
                          : 'bg-[#d4af37] text-[#080b10] hover:bg-[#e1be4d]'
                      }`}
                    >
                      {connected ? 'Disconnect' : 'Connect'}
                    </button>
                    {connected && (
                      <button
                        type="button"
                        disabled={busyKey === `ds:${ds.id}:sync`}
                        onClick={() => void handleToggleDataSource(ds.id, 'sync')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-[#141c27] hover:bg-[#1f2937] text-white border border-white/15 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3 text-[#d4af37]" />
                        Sync
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAddDataSource}
            className="lg:col-span-5 border border-white/10 bg-[#0d1219] p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Add Nexus Data Source
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Attach a marketing or analytics connector to the Nexus data lake.
              </p>
            </div>
            <input
              type="text"
              required
              value={dsName}
              onChange={(e) => setDsName(e.target.value)}
              placeholder="Connector Name (e.g. Stripe Commerce)"
              className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
            />
            <input
              type="text"
              required
              value={dsProvider}
              onChange={(e) => setDsProvider(e.target.value)}
              placeholder="Provider"
              className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
            />
            <input
              type="text"
              required
              value={dsAccountId}
              onChange={(e) => setDsAccountId(e.target.value)}
              placeholder="Account ID (e.g. ACCT-90210)"
              className="w-full px-3 py-2 text-xs font-mono bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyKey === 'add_ds'}
              className="w-full py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-40"
            >
              Connect to Nexus Data Lake
            </button>
          </form>
        </div>
      )}

      {/* TAB 5: OCULUS HUMAN OVERSIGHT */}
      {tab === 'oculus' && (
        <div className="space-y-5">
          <section className="border border-white/10 bg-[#0d1219] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#d4af37]">
                Oculus Oversight · Global Autonomy Control
              </div>
              <div className="text-xs text-neutral-400 mt-0.5">
                Active Level: <span className="text-white font-mono">{forge.globalAutonomy}</span> ·{' '}
                {pendingReviewsCount} pending review(s)
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['Supervised', 'Bounded', 'Autonomous-HITL'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  disabled={busyKey === 'autonomy'}
                  onClick={() => void handleAutonomyChange(lvl)}
                  className={`px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                    forge.globalAutonomy === lvl
                      ? 'bg-[#d4af37] border-[#d4af37] text-[#080b10] font-semibold'
                      : 'bg-[#080b10] border-white/15 text-neutral-300 hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </section>

          <div className="space-y-3">
            {forge.oculusReviews.map((rev) => {
              const isEditing = editingReviewId === rev.id;
              return (
                <article
                  key={rev.id}
                  className="border border-white/10 bg-[#0d1219] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-[#d4af37]">{rev.agentRole}</span>
                        <span className="text-neutral-600">·</span>
                        <span
                          className={
                            rev.priority === 'High'
                              ? 'text-rose-400'
                              : rev.priority === 'Medium'
                                ? 'text-[#d4af37]'
                                : 'text-neutral-400'
                          }
                        >
                          {rev.priority} Priority
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-white mt-0.5">
                        {rev.title}
                      </h3>
                    </div>
                    <span
                      className={`font-mono text-xs ${
                        rev.status === 'Approved' || rev.status === 'Escalated'
                          ? 'text-emerald-400'
                          : rev.status === 'Rejected'
                            ? 'text-rose-400'
                            : 'text-[#d4af37]'
                      }`}
                    >
                      {rev.status}
                    </span>
                  </div>

                  <p className="text-xs text-neutral-300">{rev.summary}</p>

                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={editingReviewText}
                        onChange={(e) => setEditingReviewText(e.target.value)}
                        className="w-full p-2.5 text-xs bg-[#080b10] border border-[#d4af37]/50 text-white focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleOculusDecision(rev.id, 'edit', editingReviewText)
                          }
                          className="px-3 py-1.5 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                        >
                          Save Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingReviewId(null)}
                          className="px-3 py-1.5 text-xs text-neutral-400 hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-[#080b10] border border-white/10 text-xs text-neutral-400 leading-relaxed">
                      {rev.draftExcerpt}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {rev.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleOculusDecision(rev.id, 'approve')}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOculusDecision(rev.id, 'escalate')}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer"
                        >
                          Escalate to Excalibur Gate
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReviewId(rev.id);
                            setEditingReviewText(rev.draftExcerpt);
                          }}
                          className="px-3 py-1.5 text-xs bg-[#141c27] hover:bg-[#1f2937] text-neutral-200 border border-white/15 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOculusDecision(rev.id, 'reject')}
                          className="px-3 py-1.5 text-xs text-rose-300 border border-rose-500/35 hover:bg-rose-950/40 cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {rev.promotedMissionId && (
                      <button
                        type="button"
                        onClick={onSwitchToAuthorityGate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-emerald-300 border border-emerald-500/40 bg-emerald-950/25 cursor-pointer"
                      >
                        Excalibur Mission {rev.promotedMissionId}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
