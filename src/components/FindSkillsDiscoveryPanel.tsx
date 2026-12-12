import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  FolderPlus,
  KeyRound,
  Layers,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  FindSkillsSkillDetail,
  FindSkillsSkillSummary,
  FindSkillsStats,
  SovereignClientSession,
  WorkspaceSectionId,
} from '../shared/types.ts';

interface FindSkillsDiscoveryPanelProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onNavigate: (view: WorkspaceSectionId) => void;
  onJumpToCartridges: () => void;
}

const CATEGORIES = [
  'all',
  'security',
  'coding',
  'ai-ml',
  'automation',
  'devops',
  'data',
  'search',
  'integration',
  'communication',
  'productivity',
  'finance',
  'media',
  'other',
] as const;

const QUICK_QUERIES = ['security', 'mcp', 'automation', 'devops', 'database'];

export function FindSkillsDiscoveryPanel({
  snapshot,
  sovereignSession,
  onRefresh,
  onNavigate,
  onJumpToCartridges,
}: FindSkillsDiscoveryPanelProps) {
  const [stats, setStats] = useState<FindSkillsStats | null>(snapshot.findSkills?.stats ?? null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('security');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [skills, setSkills] = useState<FindSkillsSkillSummary[]>([]);
  const [totalMatches, setTotalMatches] = useState<number>(0);
  const [cacheHit, setCacheHit] = useState<boolean>(false);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<FindSkillsSkillDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [promotingTarget, setPromotingTarget] = useState<'cartridge' | 'icm_shelf' | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'err' | 'auth';
    text: string;
  } | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/findskills/stats');
      const data = await res.json();
      if (res.ok && data.stats) {
        setStats(data.stats as FindSkillsStats);
      }
    } catch {
      // keep existing stats if offline
    }
  }, []);

  const loadSkillDetail = useCallback(async (skillId: string) => {
    setSelectedId(skillId);
    setLoadingDetail(true);
    setDetailError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/findskills/skills/${encodeURIComponent(skillId)}`);
      const data = await res.json();
      if (!res.ok) {
        setDetail(null);
        setDetailError(data.error || 'Could not load skill specification.');
      } else {
        setDetail(data.skill as FindSkillsSkillDetail);
      }
    } catch {
      setDetail(null);
      setDetailError('Network error while inspecting skill detail.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const runBrowse = useCallback(
    async (opts?: { q?: string; cat?: string; src?: string }) => {
      const activeQ = (opts?.q ?? query).trim();
      const activeCat = opts?.cat ?? category;
      const activeSrc = opts?.src ?? sourceFilter;
      setLoadingList(true);
      setListError(null);
      try {
        let url: string;
        if (activeQ) {
          url = `/api/findskills/search?q=${encodeURIComponent(activeQ)}&limit=18`;
        } else {
          const params = new URLSearchParams({ limit: '18' });
          if (activeCat !== 'all') params.set('category', activeCat);
          if (activeSrc !== 'all') params.set('source', activeSrc);
          url = `/api/findskills/skills?${params.toString()}`;
        }
        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          setListError(data.error || 'FindSkills catalog request failed.');
          setSkills([]);
          setTotalMatches(0);
        } else {
          const items = (data.skills ?? []) as FindSkillsSkillSummary[];
          setSkills(items);
          setTotalMatches(typeof data.total === 'number' ? data.total : items.length);
          setCacheHit(Boolean(data.cached));
          if (items.length > 0 && !items.some((s) => s.id === selectedId)) {
            void loadSkillDetail(items[0].id);
          }
        }
      } catch {
        setListError('Unable to reach Camelot-OS FindSkills proxy.');
        setSkills([]);
      } finally {
        setLoadingList(false);
      }
    },
    [query, category, sourceFilter, selectedId, loadSkillDetail],
  );

  useEffect(() => {
    void loadStats();
    void runBrowse({ q: '', cat: 'security', src: 'all' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runBrowse({ q: query });
  };

  const handlePromote = async (target: 'cartridge' | 'icm_shelf') => {
    if (!detail) return;
    setPromotingTarget(target);
    setNotice(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sovereignSession?.leaseId) {
        headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
        headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
      }
      const res = await fetch('/api/findskills/promote', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          skillId: detail.id,
          skillName: detail.name,
          description: detail.description,
          category: detail.category,
          safetyLabel: detail.safetyLabel ?? 'community',
          target,
        }),
      });
      const data = await res.json();
      if (res.status === 403 && data.requiresBioAuth) {
        setNotice({ tone: 'auth', text: data.error });
      } else if (!res.ok) {
        setNotice({ tone: 'err', text: data.error || 'Skill promotion failed.' });
      } else {
        setNotice({
          tone: 'ok',
          text: data.receipt?.summary || `Promoted ${detail.name} -> ${data.record?.targetRef}.`,
        });
        await onRefresh();
      }
    } finally {
      setPromotingTarget(null);
    }
  };

  const promotedList = snapshot.findSkills?.promoted ?? [];

  return (
    <div className="space-y-6 animate-tab-fade-enter">
      {/* Live Catalog Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-white/10 bg-[#0d1219] divide-y sm:divide-y-0 sm:divide-x divide-white/10">
        <div className="p-4">
          <div className="text-xs text-neutral-400">FindSkills Global Index</div>
          <div className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
            {stats ? stats.totalSkills.toLocaleString() : '—'}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
            findskills.org/api/v1 · TTL {snapshot.findSkills?.cacheTtlSeconds ?? 300}s
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-neutral-400">Proxy Cache &amp; Transport</div>
          <div className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
            {cacheHit ? 'Cache Hit' : 'Live Proxy'}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
            6s timeout · {snapshot.findSkills?.apiKeyConfigured ? 'API key bound' : 'Public tier'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-neutral-400">ARTEX Prompt-Injection Audit</div>
          <div className="mt-1 font-mono text-xl font-semibold text-white">
            {snapshot.artex?.promptInjectionShield ? 'Active' : 'Disabled'}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
            Scans SKILL.md before promotion
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-neutral-400">Promoted into Camelot-OS</div>
          <div className="mt-1 font-mono text-xl font-semibold text-[#d4af37] tabular-nums">
            {promotedList.length}
          </div>
          <div className="text-[11px] font-mono text-neutral-500 mt-0.5">
            Excalibur Bio-Auth gated (L3/L4)
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-[#0d1219] border border-white/10 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search live FindSkills catalog (e.g. security, mcp, stripe, postgres)..."
              className="w-full bg-[#080b10] border border-white/15 pl-9 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
            />
          </div>
          <select
            value={category}
            onChange={(e) => {
              const nextCat = e.target.value;
              setCategory(nextCat);
              setQuery('');
              void runBrowse({ q: '', cat: nextCat, src: sourceFilter });
            }}
            aria-label="Filter skills by category"
            className="md:col-span-2 bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs font-mono text-white"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => {
              const nextSrc = e.target.value;
              setSourceFilter(nextSrc);
              setQuery('');
              void runBrowse({ q: '', cat: category, src: nextSrc });
            }}
            aria-label="Filter skills by source"
            className="md:col-span-2 bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs font-mono text-white"
          >
            <option value="all">All Sources</option>
            <option value="github">github</option>
            <option value="clawhub">clawhub</option>
            <option value="manual">manual</option>
          </select>
          <button
            type="submit"
            disabled={loadingList}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            {loadingList ? 'Searching...' : 'Search Index'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-neutral-500 font-mono text-[11px] mr-1">Quick topics:</span>
            {QUICK_QUERIES.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  setQuery(topic);
                  void runBrowse({ q: topic });
                }}
                className="px-2.5 py-1 text-[11px] font-mono bg-[#080b10] hover:bg-[#141d2a] text-neutral-300 border border-white/10 transition-colors cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>
          <div className="font-mono text-[11px] text-neutral-500 tabular-nums">
            Showing {skills.length} of {totalMatches.toLocaleString()} matches
          </div>
        </div>
      </form>

      {notice && (
        <div
          className={`p-3.5 border text-xs flex flex-wrap items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200'
              : notice.tone === 'auth'
                ? 'bg-amber-950/25 border-[#d4af37]/40 text-amber-100'
                : 'bg-rose-950/25 border-rose-500/30 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          {notice.tone === 'auth' && (
            <button
              type="button"
              onClick={() => onNavigate('excalibur')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Unlock Excalibur Bio-Auth
            </button>
          )}
        </div>
      )}

      {/* Master / Detail Discovery Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Live Search Results */}
        <div className="xl:col-span-5 bg-[#0d1219] border border-white/10 flex flex-col">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-xs">
            <span className="font-medium text-neutral-200">Live Catalog Results</span>
            <span className="font-mono text-neutral-500">Read-Only L1 Discovery</span>
          </div>

          {listError ? (
            <div className="p-5 text-xs text-rose-200 space-y-2">
              <div>{listError}</div>
              <button
                type="button"
                onClick={() => void runBrowse()}
                className="px-3 py-1.5 bg-white/10 hover:bg-white/15 text-white cursor-pointer"
              >
                Retry Upstream Proxy
              </button>
            </div>
          ) : loadingList ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-14 bg-[#080b10] border border-white/5" />
              ))}
            </div>
          ) : skills.length === 0 ? (
            <div className="p-6 text-xs text-neutral-400">
              No skills matched your filter. Try a broader keyword or select another category.
            </div>
          ) : (
            <div className="divide-y divide-white/10 max-h-[540px] overflow-y-auto">
              {skills.map((skill) => {
                const active = selectedId === skill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => void loadSkillDetail(skill.id)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      active ? 'bg-[#141d2a]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="text-[#d4af37] truncate">{skill.category}</span>
                      <span className="text-neutral-400 shrink-0">
                        {skill.safetyLabel ??
                          (skill.safetyScore != null ? `safety ${skill.safetyScore}` : 'community')}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-white mt-0.5 truncate">
                      {skill.name}
                    </div>
                    <div className="text-xs text-neutral-400 mt-1 line-clamp-2">
                      {skill.description || 'No description provided in upstream index.'}
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500 mt-1 truncate">
                      {skill.id}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Skill Inspector, ARTEX Audit & Excalibur Promotion */}
        <div className="xl:col-span-7 bg-[#0d1219] border border-white/10 p-5 space-y-5">
          {loadingDetail ? (
            <div className="space-y-3">
              <div className="h-8 bg-[#080b10] border border-white/5" />
              <div className="h-24 bg-[#080b10] border border-white/5" />
              <div className="h-48 bg-[#080b10] border border-white/5" />
            </div>
          ) : detailError ? (
            <div className="text-xs text-rose-200">{detailError}</div>
          ) : detail ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-neutral-400">
                    {detail.category} · Safety: {detail.safetyLabel ?? 'community'} · Quality:{' '}
                    {detail.qualityTier ??
                      (detail.qualityScore != null ? `${detail.qualityScore}/100` : 'unrated')}
                    {detail.freshnessDays != null ? ` · ${detail.freshnessDays}d old` : ''}
                  </div>
                  <h3 className="text-base font-semibold text-white">{detail.name}</h3>
                  <div className="text-xs font-mono text-neutral-500 break-all">{detail.id}</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={promotingTarget !== null}
                    onClick={() => void handlePromote('cartridge')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {promotingTarget === 'cartridge' ? 'Promoting...' : 'Promote to Cartridge'}
                  </button>
                  <button
                    type="button"
                    disabled={promotingTarget !== null}
                    onClick={() => void handlePromote('icm_shelf')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-100 bg-[#141d29] hover:bg-[#1c2838] border border-white/15 disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-[#d4af37]" />
                    {promotingTarget === 'icm_shelf' ? 'Saving...' : 'Save to ICM _shelves/'}
                  </button>
                </div>
              </div>

              {/* ARTEX Prompt-Injection Audit Result */}
              <div
                className={`p-3.5 border text-xs flex items-start gap-2.5 ${
                  detail.promptInjectionFlags.length > 0
                    ? 'bg-amber-950/25 border-amber-500/35 text-amber-100'
                    : 'bg-emerald-950/20 border-emerald-500/25 text-emerald-200'
                }`}
              >
                {detail.promptInjectionFlags.length > 0 ? (
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium">
                    {detail.promptInjectionFlags.length > 0
                      ? `ARTEX Prompt-Injection Scan: ${detail.promptInjectionFlags.length} pattern(s) flagged`
                      : 'ARTEX Prompt-Injection Scan: Clean (no override or shell-pipe directives detected)'}
                  </div>
                  <div className="text-[11px] opacity-85 mt-0.5">
                    {detail.promptInjectionFlags.length > 0
                      ? `Flagged: ${detail.promptInjectionFlags.join(' · ')}. Promotion requires L4 Excalibur Bio-Auth review.`
                      : 'External metadata remains framed as untrusted input until promoted behind Excalibur Bio-Auth.'}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-neutral-300">Description</div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  {detail.description || 'No description provided.'}
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-neutral-300 flex items-center justify-between">
                  <span>Quoted SKILL.md Specification (Read-Only)</span>
                  <span className="font-mono text-[11px] text-neutral-500">
                    {detail.hasSkillMd ? 'SKILL.md available' : 'Metadata only'}
                  </span>
                </div>
                <pre className="p-3.5 bg-[#080b10] border border-white/10 font-mono text-[11px] text-neutral-200 overflow-x-auto whitespace-pre-wrap max-h-72">
                  {detail.skillMd
                    ? detail.skillMd.slice(0, 4000)
                    : 'Upstream index returned metadata only for this entry (configure server-side FINDSKILLS_API_KEY in .env for extended fields).'}
                </pre>
              </div>
            </>
          ) : (
            <div className="text-xs text-neutral-400">
              Select a skill on the left to inspect its SKILL.md specification and run the ARTEX safety scan.
            </div>
          )}
        </div>
      </div>

      {/* Promoted Skills Ledger */}
      {promotedList.length > 0 && (
        <section className="bg-[#0d1219] border border-white/10">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between text-xs">
            <span className="font-medium text-white">
              Promoted External Skills (Excalibur Approved)
            </span>
            <span className="font-mono text-neutral-500 tabular-nums">
              {promotedList.length} adopted
            </span>
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {promotedList.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <span className="text-white font-medium">{item.skillName}</span>
                  <span className="text-neutral-500 font-mono ml-2">
                    {item.category} · {item.targetRef}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px]">
                  <span className="text-emerald-400">{item.promotedBy}</span>
                  <button
                    type="button"
                    onClick={() =>
                      item.target === 'icm_shelf' ? onNavigate('icm') : onJumpToCartridges()
                    }
                    className="text-[#d4af37] hover:underline cursor-pointer"
                  >
                    Open {item.target === 'icm_shelf' ? 'ICM Hub' : 'Cartridge'} →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
