import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Globe,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  Auth2OperatorSession,
  EmpireTenantDirectoryItem,
  EmpireTenantProfile,
  ExpressionEngineCustomField,
  ExpressionEngineFieldType,
  ExpressionEngineMemberGroup,
  ExpressionEngineTenantProfile,
  TenantCmsChannelSlug,
  TenantCmsTemplateMode,
} from '../shared/types.ts';

interface ExpressionEngineTenantProfilePanelProps {
  tenantId: string;
  tenantName: string;
  tailnetDomain: string;
  sessionToken?: string;
  gateSecret?: string;
  initialProfile: ExpressionEngineTenantProfile;
  auth2Session?: Auth2OperatorSession | null;
  compact?: boolean;
  onSaved?: (
    updatedTenant: EmpireTenantProfile,
    directory?: EmpireTenantDirectoryItem[],
  ) => void;
  onPortfolioSynced?: () => void;
  onOpenPortfolio?: () => void;
}

type EeTab = 'channel' | 'members' | 'templates' | 'sync';

const ALL_PERMISSIONS = [
  'channel:publish',
  'fields:edit',
  'templates:render',
  'portfolio:sync',
  'auth2:manage',
  'telemetry:sweep',
];

/**
 * Safely interpolates {variable_name} placeholders into plain text without injecting raw HTML.
 */
export function renderExpressionEngineTemplate(
  markup: string,
  variables: Record<string, string>,
  customFields: ExpressionEngineCustomField[],
): string {
  const lookup: Record<string, string> = { ...variables };
  for (const field of customFields) {
    lookup[field.key] = field.value;
    lookup[field.key.replace(/-/g, '_')] = field.value;
  }
  return markup.replace(/\{([a-zA-Z0-9_-]+)\}/g, (_match, key: string) => {
    const val = lookup[key] ?? lookup[key.toLowerCase()];
    return typeof val === 'string' && val.length > 0 ? val : `{${key}}`;
  });
}

export function ExpressionEngineTenantProfilePanel({
  tenantId,
  tenantName,
  tailnetDomain,
  sessionToken,
  gateSecret,
  initialProfile,
  auth2Session,
  compact = false,
  onSaved,
  onPortfolioSynced,
  onOpenPortfolio,
}: ExpressionEngineTenantProfilePanelProps) {
  const [activeTab, setActiveTab] = useState<EeTab>('channel');
  const [profile, setProfile] = useState<ExpressionEngineTenantProfile>(() => ({
    ...initialProfile,
    customFields: initialProfile.customFields.map((f) => ({ ...f })),
    memberGroups: initialProfile.memberGroups.map((g) => ({
      ...g,
      permissions: [...g.permissions],
      members: [...g.members],
    })),
    templateVariables: { ...initialProfile.templateVariables },
    portfolioSync: { ...initialProfile.portfolioSync },
  }));

  const [newMemberInputs, setNewMemberInputs] = useState<Record<string, string>>({});
  const [newVarKey, setNewVarKey] = useState('');
  const [newVarVal, setNewVarVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const renderedPreview = useMemo(
    () =>
      renderExpressionEngineTemplate(
        profile.templateMarkup,
        profile.templateVariables,
        profile.customFields,
      ),
    [profile.templateMarkup, profile.templateVariables, profile.customFields],
  );

  const buildHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }
    return headers;
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/empire/tenants/${encodeURIComponent(tenantId)}/ee-profile`, {
        method: 'PATCH',
        headers: buildHeaders(),
        body: JSON.stringify({
          ...profile,
          gateSecret: gateSecret || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.expressionEngine) {
        setProfile(data.expressionEngine as ExpressionEngineTenantProfile);
      }
      if (data.tenant && onSaved) {
        onSaved(
          data.tenant as EmpireTenantProfile,
          Array.isArray(data.directory)
            ? (data.directory as EmpireTenantDirectoryItem[])
            : undefined,
        );
      }
      setNotice(
        profile.portfolioSync.enabled
          ? `Saved ExpressionEngine profile (${profile.entryId}) and synced to Portfolio Showcase.`
          : `Saved ExpressionEngine profile (${profile.entryId}) for ${tenantName}.`,
      );
      if (profile.portfolioSync.enabled && onPortfolioSynced) {
        onPortfolioSynced();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save ExpressionEngine profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncPortfolioNow = async () => {
    setSyncing(true);
    setError(null);
    setNotice(null);
    try {
      // Save latest draft first, then trigger explicit portfolio sync
      const patchRes = await fetch(
        `/api/empire/tenants/${encodeURIComponent(tenantId)}/ee-profile`,
        {
          method: 'PATCH',
          headers: buildHeaders(),
          body: JSON.stringify({
            ...profile,
            portfolioSync: { ...profile.portfolioSync, enabled: true },
            gateSecret: gateSecret || undefined,
          }),
        },
      );
      if (!patchRes.ok) {
        const errData = await patchRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Could not save profile before syncing.');
      }

      const res = await fetch(
        `/api/empire/tenants/${encodeURIComponent(tenantId)}/ee-sync-portfolio`,
        {
          method: 'POST',
          headers: buildHeaders(),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.expressionEngine) {
        setProfile(data.expressionEngine as ExpressionEngineTenantProfile);
      }
      if (data.tenant && onSaved) {
        onSaved(
          data.tenant as EmpireTenantProfile,
          Array.isArray(data.directory)
            ? (data.directory as EmpireTenantDirectoryItem[])
            : undefined,
        );
      }
      if (onPortfolioSynced) onPortfolioSynced();
      setNotice(`Synced "${profile.siteName}" live into Portfolio Admin & Public Showcase.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sync profile to Portfolio.');
    } finally {
      setSyncing(false);
    }
  };

  const addCustomField = () => {
    const idx = profile.customFields.length + 1;
    setProfile((prev) => ({
      ...prev,
      customFields: [
        ...prev.customFields,
        {
          id: `ee_field_${Date.now().toString(36)}`,
          key: `custom_field_${idx}`,
          label: `Custom Field ${idx}`,
          fieldType: 'text',
          value: '',
          group: 'Profile Attributes',
        },
      ],
    }));
  };

  const updateCustomField = (
    id: string,
    patch: Partial<ExpressionEngineCustomField>,
  ) => {
    setProfile((prev) => ({
      ...prev,
      customFields: prev.customFields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const removeCustomField = (id: string) => {
    setProfile((prev) => ({
      ...prev,
      customFields: prev.customFields.filter((f) => f.id !== id),
    }));
  };

  const toggleGroupPermission = (groupId: string, permission: string) => {
    setProfile((prev) => ({
      ...prev,
      memberGroups: prev.memberGroups.map((g) => {
        if (g.id !== groupId) return g;
        const exists = g.permissions.includes(permission);
        return {
          ...g,
          permissions: exists
            ? g.permissions.filter((p) => p !== permission)
            : [...g.permissions, permission],
        };
      }),
    }));
  };

  const addMemberToGroup = (groupId: string, memberHandle: string) => {
    const clean = memberHandle.trim();
    if (!clean) return;
    setProfile((prev) => ({
      ...prev,
      memberGroups: prev.memberGroups.map((g) =>
        g.id === groupId && !g.members.includes(clean)
          ? { ...g, members: [...g.members, clean] }
          : g,
      ),
    }));
    setNewMemberInputs((prev) => ({ ...prev, [groupId]: '' }));
  };

  const removeMemberFromGroup = (groupId: string, memberHandle: string) => {
    setProfile((prev) => ({
      ...prev,
      memberGroups: prev.memberGroups.map((g) =>
        g.id === groupId
          ? { ...g, members: g.members.filter((m) => m !== memberHandle) }
          : g,
      ),
    }));
  };

  const addTemplateVariable = () => {
    const cleanKey = newVarKey
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!cleanKey) return;
    setProfile((prev) => ({
      ...prev,
      templateVariables: {
        ...prev.templateVariables,
        [cleanKey]: newVarVal.trim(),
      },
    }));
    setNewVarKey('');
    setNewVarVal('');
  };

  const totalMembers = profile.memberGroups.reduce((acc, g) => acc + g.members.length, 0);

  return (
    <div className="border border-white/12 bg-[#0b1017] text-white space-y-5 p-4 sm:p-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-mono text-[#d4af37]">
            ExpressionEngine CMS · {profile.entryId} · {tailnetDomain}
          </div>
          <h3 className="font-display text-lg font-semibold text-white truncate">
            {profile.siteName}
          </h3>
          <div className="text-xs text-neutral-400">
            <span>{profile.channelTitle}</span>
            <span aria-hidden="true"> · </span>
            <span>Status: {profile.publishStatus}</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{profile.customFields.length} Fields</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{totalMembers} Members</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncing || saving}
            onClick={() => void handleSyncPortfolioNow()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-cyan-400/40 bg-[#0d1928] hover:border-cyan-300 text-cyan-100 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5 text-cyan-300" />}
            Sync to Portfolio
          </button>
          <button
            type="button"
            disabled={saving || syncing}
            onClick={() => void handleSaveProfile()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Profile CMS
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="ExpressionEngine Profile Sections">
        {(
          [
            { id: 'channel', label: 'Channel & Custom Fields', icon: Layers },
            { id: 'members', label: 'Member Groups & Roles', icon: Users },
            { id: 'templates', label: 'Templates & Variables', icon: Code2 },
            { id: 'sync', label: 'Portfolio Sync', icon: RefreshCw },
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
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#141d2a] text-white border-[#d4af37]/60'
                  : 'bg-[#080c12] text-neutral-400 border-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: active ? '#d4af37' : '#737b8a' }} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 border border-rose-500/40 bg-rose-950/25 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div aria-live="polite" className="flex items-center justify-between gap-2 border border-emerald-500/40 bg-emerald-950/25 px-3.5 py-2.5 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{notice}</span>
          </div>
          {onOpenPortfolio && (
            <button
              type="button"
              onClick={onOpenPortfolio}
              className="text-xs font-medium underline text-emerald-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              Open Portfolio CMS
            </button>
          )}
        </div>
      )}

      {/* TAB 1: CHANNEL & CUSTOM FIELDS */}
      {activeTab === 'channel' && (
        <div className="space-y-5">
          <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-4`}>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                Profile Site Name
              </label>
              <input
                type="text"
                value={profile.siteName}
                onChange={(e) => setProfile((p) => ({ ...p, siteName: e.target.value }))}
                className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                Channel Assignment
              </label>
              <select
                value={profile.channelSlug}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    channelSlug: e.target.value as TenantCmsChannelSlug,
                  }))
                }
                className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                <option value="bare-metal-sovereign">Bare-Metal Sovereign</option>
                <option value="cloud-relay">Cloud Relay Mesh</option>
                <option value="edge-field">Edge Field Ops</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                Publish Status
              </label>
              <select
                value={profile.publishStatus}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    publishStatus: e.target.value as ExpressionEngineTenantProfile['publishStatus'],
                  }))
                }
                className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                <option value="OPEN">OPEN</option>
                <option value="FEATURED">FEATURED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                Hero Tagline
              </label>
              <input
                type="text"
                value={profile.heroTagline}
                onChange={(e) => setProfile((p) => ({ ...p, heroTagline: e.target.value }))}
                className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                Carousel Layout Template
              </label>
              <select
                value={profile.templateMode}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    templateMode: e.target.value as TenantCmsTemplateMode,
                  }))
                }
                className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                <option value="cinematic-reel">Cinematic Reel</option>
                <option value="telemetry-split">Telemetry Split</option>
                <option value="compact-matrix">Compact Matrix</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono text-neutral-400 mb-1">
              Tenant Profile Bio Summary
            </label>
            <textarea
              rows={2}
              value={profile.bioSummary}
              onChange={(e) => setProfile((p) => ({ ...p, bioSummary: e.target.value }))}
              className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          {/* Dynamic Typed Custom Field Matrix */}
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-mono text-neutral-300">
                Custom Field Groups ({profile.customFields.length})
              </div>
              <button
                type="button"
                onClick={addCustomField}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-white/15 bg-[#111824] hover:border-[#d4af37]/60 text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                Add Custom Field
              </button>
            </div>

            <div className="divide-y divide-white/10 border border-white/10 bg-[#070a0f]">
              {profile.customFields.length === 0 ? (
                <div className="p-4 text-xs text-neutral-400 text-center">
                  No custom fields yet. Click Add Custom Field to define structured tenant metadata.
                </div>
              ) : (
                profile.customFields.map((field) => (
                  <div
                    key={field.id}
                    className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={field.group}
                      onChange={(e) => updateCustomField(field.id, { group: e.target.value })}
                      placeholder="Group"
                      aria-label="Field Group"
                      className="sm:col-span-2 px-2 py-1.5 bg-[#0b1017] border border-white/10 text-xs text-neutral-300 focus:outline-none focus:border-[#d4af37]"
                    />
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => updateCustomField(field.id, { label: e.target.value })}
                      placeholder="Label"
                      aria-label="Field Label"
                      className="sm:col-span-3 px-2 py-1.5 bg-[#0b1017] border border-white/10 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                    />
                    <select
                      value={field.fieldType}
                      onChange={(e) =>
                        updateCustomField(field.id, {
                          fieldType: e.target.value as ExpressionEngineFieldType,
                        })
                      }
                      aria-label="Field Type"
                      className="sm:col-span-2 px-2 py-1.5 bg-[#0b1017] border border-white/10 text-xs font-mono text-neutral-300"
                    >
                      <option value="text">text</option>
                      <option value="metric">metric</option>
                      <option value="status">status</option>
                      <option value="url">url</option>
                    </select>
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) => updateCustomField(field.id, { value: e.target.value })}
                      placeholder="Value"
                      aria-label="Field Value"
                      className="sm:col-span-4 px-2 py-1.5 bg-[#0b1017] border border-white/10 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                    />
                    <button
                      type="button"
                      onClick={() => removeCustomField(field.id)}
                      aria-label={`Remove ${field.label}`}
                      className="sm:col-span-1 justify-self-end p-1.5 text-neutral-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEMBER GROUPS & ROLES */}
      {activeTab === 'members' && (
        <div className="space-y-4">
          {auth2Session && (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-cyan-400/25 bg-[#09121e] px-3.5 py-2.5 text-xs">
              <span className="text-neutral-300">
                Active Auth2 Operator:{' '}
                <strong className="text-white">
                  {auth2Session.operator.email || auth2Session.operator.displayName}
                </strong>{' '}
                · Provider: {auth2Session.provider}
              </span>
              <button
                type="button"
                onClick={() => {
                  const superGroup = profile.memberGroups[0];
                  if (superGroup) {
                    addMemberToGroup(
                      superGroup.id,
                      auth2Session.operator.email || auth2Session.operator.handle,
                    );
                  }
                }}
                className="px-2.5 py-1 text-xs font-medium border border-[#d4af37]/50 text-[#d4af37] hover:bg-[#d4af37]/10 cursor-pointer whitespace-nowrap shrink-0"
              >
                Assign to {profile.memberGroups[0]?.name || 'Super Admin'}
              </button>
            </div>
          )}

          <div className="divide-y divide-white/10 border border-white/10 bg-[#070a0f]">
            {profile.memberGroups.map((group) => (
              <div key={group.id} className="p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {group.name}
                      </span>
                      <span className="text-xs font-mono text-[#d4af37]">
                        · {group.roleLevel}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400 mt-0.5">{group.description}</p>
                  </div>
                  <span className="text-xs font-mono text-neutral-400 tabular-nums">
                    {group.members.length} assigned
                  </span>
                </div>

                {/* Permission Checkboxes */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {ALL_PERMISSIONS.map((perm) => {
                    const enabled = group.permissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => toggleGroupPermission(group.id, perm)}
                        className={`px-2 py-1 text-[11px] font-mono border transition-colors cursor-pointer whitespace-nowrap ${
                          enabled
                            ? 'bg-[#121c29] border-emerald-500/45 text-emerald-300'
                            : 'bg-[#0a0e15] border-white/10 text-neutral-500 hover:text-neutral-300'
                        }`}
                      >
                        {enabled ? '✓ ' : '+ '}
                        {perm}
                      </button>
                    );
                  })}
                </div>

                {/* Members List + Inline Add */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {group.members.map((m) => (
                    <span
                      key={m}
                      className="inline-flex items-center gap-1.5 text-xs font-mono text-neutral-200 border-b border-white/15 pb-0.5"
                    >
                      {m}
                      <button
                        type="button"
                        onClick={() => removeMemberFromGroup(group.id, m)}
                        aria-label={`Remove ${m}`}
                        className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1.5 ml-auto">
                    <input
                      type="text"
                      value={newMemberInputs[group.id] ?? ''}
                      onChange={(e) =>
                        setNewMemberInputs((prev) => ({ ...prev, [group.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addMemberToGroup(group.id, newMemberInputs[group.id] ?? '');
                        }
                      }}
                      placeholder="Add operator handle or email"
                      className="px-2.5 py-1 bg-[#0b1017] border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#d4af37]"
                    />
                    <button
                      type="button"
                      onClick={() => addMemberToGroup(group.id, newMemberInputs[group.id] ?? '')}
                      className="px-2.5 py-1 text-xs font-medium border border-white/15 bg-[#121924] text-neutral-200 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TEMPLATE ENGINE & VARIABLES */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-mono text-neutral-400 mb-1">
              ExpressionEngine Template Markup (Use {'{variable_name}'} tokens)
            </label>
            <textarea
              rows={3}
              value={profile.templateMarkup}
              onChange={(e) => setProfile((p) => ({ ...p, templateMarkup: e.target.value }))}
              className="w-full px-3 py-2 bg-[#070a0f] border border-white/15 font-mono text-xs text-neutral-100 focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          <div className="border border-[#d4af37]/30 bg-[#080c13] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#d4af37]">
              Live Rendered Template Output
            </div>
            <p className="text-sm text-neutral-100 leading-relaxed">{renderedPreview}</p>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="text-xs font-mono text-neutral-300">
              Template Variables ({Object.keys(profile.templateVariables).length})
            </div>

            <div className="divide-y divide-white/10 border border-white/10 bg-[#070a0f]">
              {Object.entries(profile.templateVariables).map(([k, v]) => (
                <div key={k} className="p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <span className="sm:col-span-4 font-mono text-xs text-[#d4af37] truncate">
                    {'{'}
                    {k}
                    {'}'}
                  </span>
                  <input
                    type="text"
                    value={v}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        templateVariables: { ...p.templateVariables, [k]: e.target.value },
                      }))
                    }
                    className="sm:col-span-7 px-2.5 py-1 bg-[#0b1017] border border-white/10 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setProfile((p) => {
                        const next = { ...p.templateVariables };
                        delete next[k];
                        return { ...p, templateVariables: next };
                      })
                    }
                    aria-label={`Delete variable ${k}`}
                    className="sm:col-span-1 justify-self-end p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={newVarKey}
                onChange={(e) => setNewVarKey(e.target.value)}
                placeholder="variable_key"
                className="px-2.5 py-1.5 bg-[#070a0f] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-[#d4af37]"
              />
              <input
                type="text"
                value={newVarVal}
                onChange={(e) => setNewVarVal(e.target.value)}
                placeholder="Rendered value"
                className="flex-1 min-w-[160px] px-2.5 py-1.5 bg-[#070a0f] border border-white/15 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              />
              <button
                type="button"
                onClick={addTemplateVariable}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] text-neutral-200 hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                Add Variable
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PORTFOLIO SHOWCASE SYNC */}
      {activeTab === 'sync' && (
        <div className="space-y-4">
          <div className="border border-white/10 bg-[#070a0f] p-4 space-y-3 text-xs">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.portfolioSync.enabled}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    portfolioSync: { ...p.portfolioSync, enabled: e.target.checked },
                  }))
                }
                className="mt-0.5 accent-[#d4af37]"
              />
              <div>
                <div className="font-medium text-white">Auto-Sync to Portfolio CMS &amp; Public Showcase</div>
                <div className="text-neutral-400">
                  Pushes hero tagline, bio summary, rendered template banner, and custom fields whenever this ExpressionEngine profile is saved.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.portfolioSync.showCustomFieldsOnPublic}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    portfolioSync: {
                      ...p.portfolioSync,
                      showCustomFieldsOnPublic: e.target.checked,
                    },
                  }))
                }
                className="mt-0.5 accent-[#d4af37]"
              />
              <div>
                <div className="font-medium text-white">Expose Custom Fields on Public Showcase</div>
                <div className="text-neutral-400">
                  Displays structured ExpressionEngine custom fields cleanly inside the Public Portfolio profile strip.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.portfolioSync.showMemberGroupsOnPublic}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    portfolioSync: {
                      ...p.portfolioSync,
                      showMemberGroupsOnPublic: e.target.checked,
                    },
                  }))
                }
                className="mt-0.5 accent-[#d4af37]"
              />
              <div>
                <div className="font-medium text-white">Expose Member Role Summary on Public Showcase</div>
                <div className="text-neutral-400">
                  Optionally shows tenant role group names without exposing private email addresses.
                </div>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-neutral-400">
            <span>
              Last Portfolio Sync:{' '}
              {profile.portfolioSync.lastSyncedAt
                ? new Date(profile.portfolioSync.lastSyncedAt).toLocaleString()
                : 'Not yet synced'}
            </span>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncPortfolioNow()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
              Sync Now to Portfolio Showcase
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
