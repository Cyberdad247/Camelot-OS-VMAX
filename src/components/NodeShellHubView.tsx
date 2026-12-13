import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  HardDrive,
  Laptop,
  Lock,
  QrCode,
  Radio,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  AccentThemeId,
  EcosystemSnapshot,
  HardwarePresetDefinition,
  HardwarePresetId,
  NodeShellConfig,
  SignedNodePassport,
  WorkspaceSectionId,
  WorldTreeNodeHost,
} from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';

interface NodeShellHubViewProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => Promise<void>;
  onNavigate: (view: WorkspaceSectionId) => void;
  onOpenNodeWorldTree?: (nodeId: string, tenantId?: string) => void;
}

const SECTION_META: Array<{
  id: WorkspaceSectionId;
  label: string;
  group: string;
  locked?: boolean;
}> = [
  { id: 'icm', label: 'ICM File Hub', group: 'Pure File-Sharing ICM · AGENTS.md · Shelves', locked: true },
  { id: 'empire', label: 'Tailscale Empire Cartridge', group: 'Local OS Node · Bifrost Bridge · Edge' },
  { id: 'knights', label: 'Knight Carousel Cartridge', group: 'Avatar Knight Creation & Selection' },
  { id: 'watchtower', label: 'Defense Watchtower Cartridge', group: 'Tailscale ACL · Sweeps · Lockdown', locked: true },
  { id: 'drive', label: 'Google Drive Cartridge', group: 'Google Drive Explorer · Upload · ICM Sync' },
  { id: 'portfolio', label: 'Portfolio & Admin CMS', group: 'Public Showcase · Payments · SSI' },
  { id: 'forge', label: '3D Knight Forge', group: 'Avatar Knight & Spatial Orbit' },
  { id: 'media', label: 'Creative & Worlds', group: 'Editable Layers · Video · Lyria · Genie 4' },
  { id: 'citadel3d', label: '3D Citadel Game', group: 'Three.js Defender · PBR Studio' },
  {
    id: 'shell',
    label: 'Node Shell & Passport',
    group: 'Customization · Hardware · QR Handoff',
    locked: true,
  },
  { id: 'worldtree', label: 'World Tree', group: 'Citadel · Command Center' },
  { id: 'excalibur', label: 'Excalibur Gate', group: 'Bio-Auth · Authority Chain' },
  { id: 'voice', label: 'Voice & Live Comms', group: 'TTS · Live Voice · Translate · Transcribe' },
  { id: 'bifrost', label: 'Bifrost Bridge', group: 'Realms · 4-Router Mesh' },
  { id: 'vps', label: 'VPS & Colab GPU', group: 'Colab MCP GPU · CLI · Shadow' },
  { id: 'intelligence', label: 'Gemini Intelligence', group: 'Chat · Grounding · Research · Docs · Decisions' },
  { id: 'vault', label: 'Cartridge Vault', group: 'Enterprises · Guild Board · FindSkills' },
  { id: 'kba', label: 'KBA Executive', group: 'HITL · Transcribe · Nanobots' },
  { id: 'cloudbrain', label: '2-Mind CloudBrain', group: 'NotebookLM · Open-Notebooks · HTMX' },
];

const LOCAL_HARDWARE_PRESETS: HardwarePresetDefinition[] = [
  {
    id: 'sovereign-desktop',
    name: 'Sovereign Desktop',
    targetHardware: 'Workstation · Multi-Core GPU · Full HUD',
    ramBudgetMb: 4096,
    compactHud: false,
    summary:
      'Enables the pure ICM File Hub plus all dedicated cartridges: Tailscale Empire, Knight Carousel, Watchtower, Forge, CloudBrain, Voice, and Portfolio.',
    recommendedSections: [
      'icm',
      'empire',
      'knights',
      'watchtower',
      'drive',
      'portfolio',
      'forge',
      'media',
      'citadel3d',
      'shell',
      'worldtree',
      'excalibur',
      'voice',
      'bifrost',
      'vps',
      'intelligence',
      'vault',
      'kba',
      'cloudbrain',
    ],
  },
  {
    id: 's26-ultra-mobile',
    name: 'S26 Ultra Field Terminal',
    targetHardware: 'Samsung Galaxy S26 Ultra · Mobile PWA',
    ramBudgetMb: 2048,
    compactHud: true,
    summary:
      'Thumb-focused ICM File Hub, Tailscale Empire selector, Defense Watchtower, Knight Carousel, Google Drive, Voice Citadel, and Bifrost field dispatch.',
    recommendedSections: ['icm', 'empire', 'watchtower', 'knights', 'drive', 'portfolio', 'forge', 'shell', 'excalibur', 'voice', 'bifrost', 'worldtree'],
  },
  {
    id: 'bare-metal-edge',
    name: 'Bare-Metal 4 GB Edge',
    targetHardware: 'Cybertronia VPS · Cgroup 4 GB Ceiling',
    ramBudgetMb: 1024,
    compactHud: true,
    summary:
      'Lean operational shell focused on VPS Hypervisor Harness, Sovereign CLI, Bifrost failover, and Excalibur.',
    recommendedSections: ['shell', 'forge', 'vps', 'bifrost', 'excalibur', 'cloudbrain'],
  },
  {
    id: 'kickbox-studio',
    name: 'Kickbox Studio Console',
    targetHardware: 'KBA Mastering Suite · DSP Edge Rack',
    ramBudgetMb: 3072,
    compactHud: false,
    summary:
      'Tailored for Kickbox Audio HITL envelopes, Gemini transcription, Multivoice personas, and Excalibur approvals.',
    recommendedSections: ['forge', 'shell', 'kba', 'voice', 'excalibur', 'vault', 'worldtree'],
  },
];

function detectClientHardware() {
  let webglRenderer = 'WebGL2 Standard Pipeline';
  let softwareWebgl = false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        webglRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || webglRenderer);
        softwareWebgl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(webglRenderer);
      }
    } else {
      webglRenderer = 'WebGL Unavailable';
      softwareWebgl = true;
    }
  } catch {
    webglRenderer = 'WebGL Restricted';
  }

  const width = window.innerWidth;
  const viewportClass: 'Desktop' | 'Tablet' | 'Mobile' =
    width < 768 ? 'Mobile' : width < 1100 ? 'Tablet' : 'Desktop';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const pwaStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return {
    cpuCores: navigator.hardwareConcurrency || 4,
    deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    platform: navigator.platform || 'Web Client',
    viewportClass,
    pwaStandalone,
    online: navigator.onLine,
    webglRenderer,
    softwareWebgl,
  };
}

export function NodeShellHubView({
  snapshot,
  onRefresh,
  onNavigate,
  onOpenNodeWorldTree,
}: NodeShellHubViewProps) {
  const [localNodeHosts, setLocalNodeHosts] = useState<WorldTreeNodeHost[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/worldtree-brain/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.nodeHosts)) {
          setLocalNodeHosts(data.nodeHosts as WorldTreeNodeHost[]);
        }
      })
      .catch(() => {
        // ignore transient offline fetch
      });
    return () => {
      active = false;
    };
  }, [snapshot.nodes.length]);
  const [draft, setDraft] = useState<NodeShellConfig>(() => ({
    ...snapshot.nodeShell,
    enabledSections: [...snapshot.nodeShell.enabledSections],
    avatar: { ...snapshot.nodeShell.avatar },
  }));
  const [savingShell, setSavingShell] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [minting, setMinting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [targetHardwareHint, setTargetHardwareHint] = useState('Samsung Galaxy S26 Ultra · PWA');
  const [enrollDeviceName, setEnrollDeviceName] = useState('Galaxy S26 Ultra · Field Node');
  const [passportJsonInput, setPassportJsonInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    reason: string;
    enrolledName?: string;
  } | null>(null);

  useEffect(() => {
    setDraft({
      ...snapshot.nodeShell,
      enabledSections: [...snapshot.nodeShell.enabledSections],
      avatar: { ...snapshot.nodeShell.avatar },
    });
  }, [snapshot.nodeShell.updatedAt, snapshot.nodeShell]);

  const activePassport: SignedNodePassport | null = useMemo(
    () => snapshot.nodePassports[0] ?? null,
    [snapshot.nodePassports],
  );

  const toggleSection = (sectionId: WorkspaceSectionId) => {
    if (sectionId === 'shell') return;
    setDraft((prev) => {
      const exists = prev.enabledSections.includes(sectionId);
      const next = exists
        ? prev.enabledSections.filter((s) => s !== sectionId)
        : [...prev.enabledSections, sectionId];
      return { ...prev, enabledSections: next };
    });
  };

  const handleSaveShell = async (overridePayload?: Record<string, unknown>) => {
    setSavingShell(true);
    setNotice(null);
    try {
      const res = await fetch('/api/node-shell/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(overridePayload ?? draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({
        tone: 'ok',
        text: `Node Shell "${data.nodeShell.nodeLabel}" saved (${data.nodeShell.enabledSections.length} sections active).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Unable to save Node Shell.',
      });
    } finally {
      setSavingShell(false);
    }
  };

  const handleApplyPreset = async (presetId: HardwarePresetId) => {
    await handleSaveShell({ ...draft, applyPresetId: presetId });
  };

  const handleHardwareScan = async () => {
    setScanning(true);
    setNotice(null);
    try {
      const telemetry = detectClientHardware();
      const res = await fetch('/api/node-shell/hardware-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...telemetry,
          deviceLabel: draft.nodeLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({
        tone: 'ok',
        text: `Omni-Edge scan complete: ${telemetry.cpuCores} cores, ${telemetry.viewportClass} -> recommended ${data.report.recommendedPreset}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Hardware scan failed.',
      });
    } finally {
      setScanning(false);
    }
  };

  const handleMintPassport = async () => {
    setMinting(true);
    setNotice(null);
    try {
      const res = await fetch('/api/node-shell/passports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shellConfig: draft,
          targetHardwareHint,
          originUrl: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNotice({
        tone: 'ok',
        text: `Minted Ed25519 Passport ${data.passport.passportId} for ${draft.avatar.name}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Passport minting failed.',
      });
    } finally {
      setMinting(false);
    }
  };

  const handleCopyDeepLink = async (passport: SignedNodePassport) => {
    const fullUrl = `${window.location.origin}${passport.deepLinkPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(passport.passportId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setNotice({ tone: 'warn', text: `Deep-link URL: ${fullUrl}` });
    }
  };

  const handleDownloadPassportJson = (passport: SignedNodePassport) => {
    const exportObj = {
      schemaVersion: passport.schemaVersion,
      passportId: passport.passportId,
      issuedAt: passport.issuedAt,
      authorityEpoch: passport.authorityEpoch,
      targetHardwareHint: passport.targetHardwareHint,
      shellConfig: passport.shellConfig,
      payloadHash: passport.payloadHash,
      signerPublicKey: passport.signerPublicKey,
      signature: passport.signature,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `camelot-passport-${passport.passportId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadActiveIntoVerifier = (tamper = false) => {
    if (!activePassport) return;
    const baseObj = {
      schemaVersion: activePassport.schemaVersion,
      passportId: activePassport.passportId,
      issuedAt: activePassport.issuedAt,
      authorityEpoch: activePassport.authorityEpoch,
      targetHardwareHint: activePassport.targetHardwareHint,
      shellConfig: {
        ...activePassport.shellConfig,
        ownerName: tamper
          ? `${activePassport.shellConfig.ownerName} [TAMPERED]`
          : activePassport.shellConfig.ownerName,
      },
      payloadHash: activePassport.payloadHash,
      signerPublicKey: activePassport.signerPublicKey,
      signature: activePassport.signature,
    };
    setPassportJsonInput(JSON.stringify(baseObj, null, 2));
    setVerifyResult(null);
  };

  const handleVerifyPassport = async (enroll: boolean) => {
    setVerifying(true);
    setVerifyResult(null);
    setNotice(null);
    try {
      const parsed = JSON.parse(passportJsonInput) as Record<string, unknown>;
      const res = await fetch('/api/node-shell/passports/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passport: parsed,
          applyToShell: enroll,
          enrollDevice: enroll
            ? {
                name: enrollDeviceName,
                role: `${draft.avatar.name} · Cross-Hardware Paired Node`,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      setVerifyResult({
        valid: Boolean(data.valid),
        reason: data.reason || 'Verification completed.',
        enrolledName: data.enrolledNode?.name,
      });
      if (res.ok && data.valid) {
        await onRefresh();
      }
    } catch (err) {
      setVerifyResult({
        valid: false,
        reason:
          err instanceof SyntaxError
            ? 'Invalid JSON syntax in Node Passport input.'
            : err instanceof Error
              ? err.message
              : 'Verification request failed.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    setPassportJsonInput(text);
    setVerifyResult(null);
  };

  const scan = snapshot.latestHardwareScan;

  return (
    <div className="space-y-8">
      {/* Header */}
      <WorkspaceHeaderBanner
        kicker="Invisioned Marketing · Omni-Edge Node Shell & Passports"
        title="Customize Node Shell & Pair Hardware"
        description="Tailor your personal PWA sections, apply hardware presets for desktop, S26 Ultra, or 4 GB bare-metal nodes, profile real browser/server telemetry, and mint Ed25519-signed Node Passports so your forged 3D Avatar Knight crosses hardware seamlessly."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('forge')}
              className="flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#141c27]/90 hover:bg-[#1c2736] text-white border border-white/15 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
              Open 3D Knight Forge
            </button>
            <button
              type="button"
              disabled={savingShell}
              onClick={() => void handleSaveShell()}
              className="flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingShell ? 'Syncing…' : 'Save Shell Profile'}
            </button>
          </>
        }
      />

      {notice && (
        <div
          className={`px-4 py-3 text-xs border ${
            notice.tone === 'ok'
              ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-950/30 border-rose-500/35 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Row 1: Modular Shell Customizer + Hardware Presets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Modular Shell & Identity */}
        <section className="xl:col-span-7 border border-white/10 bg-[#0d1219] p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-lg text-white tracking-wide">
                Node Identity &amp; Modular Sections
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Toggle which Omni-Edge and Excalibur hubs appear in your personal PWA navigation.
              </p>
            </div>
            <span className="font-mono text-xs text-[#d4af37] tabular-nums">
              {draft.enabledSections.length}/{SECTION_META.length} Active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Operator Name
              </label>
              <input
                type="text"
                value={draft.ownerName}
                onChange={(e) => setDraft((prev) => ({ ...prev, ownerName: e.target.value }))}
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                maxLength={64}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Node Shell Label
              </label>
              <input
                type="text"
                value={draft.nodeLabel}
                onChange={(e) => setDraft((prev) => ({ ...prev, nodeLabel: e.target.value }))}
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                maxLength={72}
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-mono uppercase tracking-wider text-neutral-400">
                Spire Accent Theme
              </label>
              <select
                value={draft.accentTheme}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    accentTheme: e.target.value as AccentThemeId,
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              >
                <option value="obsidian-gold">Obsidian Gold (Anchored)</option>
                <option value="spire-emerald">Spire Emerald</option>
                <option value="basalt-platinum">Basalt Platinum</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SECTION_META.map((sec) => {
              const enabled = draft.enabledSections.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  disabled={sec.locked}
                  onClick={() => toggleSection(sec.id)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-left border transition-colors ${
                    sec.locked ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                  } ${
                    enabled
                      ? 'bg-[#121a26] border-[#d4af37]/45 text-white'
                      : 'bg-[#080b10] border-white/10 text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium flex items-center gap-2">
                      {sec.label}
                      {sec.locked && <Lock className="w-3 h-3 text-[#d4af37]" />}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">{sec.group}</div>
                  </div>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      enabled ? 'text-emerald-400' : 'text-neutral-600'
                    }`}
                  >
                    {enabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Hardware Presets + Live Omni-Edge Scanner */}
        <section className="xl:col-span-5 border border-white/10 bg-[#0d1219] p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-lg text-white tracking-wide">
                Hardware Presets &amp; Omni-Edge Scan
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                One-click node profiles plus live browser and Cybertronia cgroup telemetry.
              </p>
            </div>
            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleHardwareScan()}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Cpu className="w-3.5 h-3.5 text-[#d4af37]" />
              {scanning ? 'Scanning…' : 'Scan Hardware'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {LOCAL_HARDWARE_PRESETS.map((preset) => {
              const active = draft.hardwarePreset === preset.id;
              const Icon =
                preset.id === 's26-ultra-mobile'
                  ? Smartphone
                  : preset.id === 'bare-metal-edge'
                    ? HardDrive
                    : preset.id === 'kickbox-studio'
                      ? Radio
                      : Laptop;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={savingShell}
                  onClick={() => void handleApplyPreset(preset.id)}
                  className={`p-3.5 text-left border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#141e2c] border-[#d4af37] text-white'
                      : 'bg-[#080b10] border-white/10 text-neutral-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#d4af37]' : 'text-neutral-400'}`} />
                      {preset.name}
                    </span>
                    <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                      {preset.ramBudgetMb} MB
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-neutral-400 leading-relaxed">
                    {preset.summary}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Hardware Scan Report */}
          <div className="border border-white/10 bg-[#080b10] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono uppercase tracking-wider text-neutral-400">
                Latest Hardware Audit
              </span>
              {scan ? (
                <span className="font-mono text-emerald-400 tabular-nums">
                  {scan.server.harnessPassed}/{scan.server.harnessTotal} v1.2 PASS
                </span>
              ) : (
                <span className="font-mono text-neutral-500">Not Scanned Yet</span>
              )}
            </div>
            {scan ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div className="text-neutral-400">
                    CPU / RAM:{' '}
                    <span className="text-white">
                      {scan.client.cpuCores} cores ·{' '}
                      {scan.client.deviceMemoryGb ? `${scan.client.deviceMemoryGb} GB` : 'N/A'}
                    </span>
                  </div>
                  <div className="text-neutral-400">
                    Hub RSS:{' '}
                    <span className="text-white">
                      {scan.server.rssMb} / {scan.server.ramCeilingMb} MB
                    </span>
                  </div>
                  <div className="text-neutral-400">
                    Form Factor: <span className="text-white">{scan.client.viewportClass}</span>
                  </div>
                  <div className="text-neutral-400">
                    PWA Mode:{' '}
                    <span className="text-white">
                      {scan.client.pwaStandalone ? 'Installed' : 'Browser'}
                    </span>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-neutral-500 truncate">
                  GPU: {scan.client.webglRenderer}
                </div>
                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#d4af37]">
                    Recommended: {scan.recommendedPreset}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleApplyPreset(scan.recommendedPreset)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 cursor-pointer"
                  >
                    Apply Recommended
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-neutral-500">
                Click <strong className="text-neutral-300">Scan Hardware</strong> to profile CPU
                cores, WebGL GPU pipeline, standalone PWA state, and live Cybertronia RSS budget.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Cross-Hardware Ed25519 Signed Node Passport Studio */}
      <section className="border border-white/10 bg-[#0d1219] p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#d4af37]">
              Ed25519 Cross-Hardware Handoff · node-passport/1
            </div>
            <h2 className="font-display text-xl text-white tracking-wide mt-0.5">
              Signed Node Passport QR, Deep-Link &amp; Device Enrollment
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={targetHardwareHint}
              onChange={(e) => setTargetHardwareHint(e.target.value)}
              placeholder="Target Hardware Hint"
              className="px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none w-56"
            />
            <button
              type="button"
              disabled={minting}
              onClick={() => void handleMintPassport()}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <QrCode className="w-3.5 h-3.5" />
              {minting ? 'Signing Ed25519…' : 'Mint Signed Passport'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Active Signed QR + Deep-Link + Download Kit */}
          <div className="lg:col-span-6 border border-white/10 bg-[#080b10] p-5 space-y-4">
            {activePassport ? (
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="shrink-0 p-2 bg-[#080b10] border border-[#d4af37]/40">
                  <img
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(activePassport.qrSvg)}`}
                    alt={`Signed Node Passport QR Code for ${activePassport.passportId}`}
                    className="w-40 h-40 block"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-emerald-400">
                      Ed25519 Signed · Epoch {activePassport.authorityEpoch}
                    </span>
                    <span className="font-mono text-[11px] text-neutral-500">
                      {activePassport.passportId}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-white">
                    {activePassport.shellConfig.avatar.name}{' '}
                    <span className="font-mono text-xs text-[#d4af37]">
                      ({activePassport.shellConfig.avatar.callsign})
                    </span>
                  </div>
                  <div className="text-xs text-neutral-400">
                    Target: {activePassport.targetHardwareHint} · Preset:{' '}
                    {activePassport.shellConfig.hardwarePreset}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 break-all">
                    Sig: {activePassport.signature.slice(0, 32)}…
                  </div>
                  <div className="pt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyDeepLink(activePassport)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === activePassport.passportId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#d4af37]" />
                      )}
                      {copiedId === activePassport.passportId ? 'Copied Link' : 'Copy Deep-Link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPassportJson(activePassport)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                      Export JSON
                    </button>
                  </div>
                  {activePassport.claimedDevices.length > 0 && (
                    <div className="pt-1 text-[11px] font-mono text-emerald-400">
                      Paired Devices: {activePassport.claimedDevices.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-2">
                <QrCode className="w-8 h-8 text-[#d4af37] mx-auto opacity-80" />
                <div className="text-sm text-neutral-300">No Node Passport Minted Yet</div>
                <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                  Click <strong className="text-neutral-300">Mint Signed Passport</strong> to sign
                  your current 3D Avatar Knight and modular shell with Cybertronia&apos;s Ed25519
                  keypair.
                </p>
              </div>
            )}
          </div>

          {/* Right: Verify & Enroll Cross-Hardware Device */}
          <div className="lg:col-span-6 border border-white/10 bg-[#080b10] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-white">
                Verify Passport &amp; Enroll Hardware Node
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {activePassport && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleLoadActiveIntoVerifier(false)}
                      className="px-2.5 py-1 text-[11px] bg-[#141c27] hover:bg-[#1e2a3a] text-neutral-200 border border-white/15 cursor-pointer"
                    >
                      Load Signed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadActiveIntoVerifier(true)}
                      className="px-2.5 py-1 text-[11px] bg-[#241318] hover:bg-[#311820] text-rose-200 border border-rose-500/35 cursor-pointer"
                    >
                      Simulate Tamper
                    </button>
                  </>
                )}
                <label className="flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#141c27] hover:bg-[#1e2a3a] text-neutral-200 border border-white/15 cursor-pointer">
                  <Upload className="w-3 h-3 text-[#d4af37]" />
                  Import File
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </div>

            <textarea
              rows={4}
              value={passportJsonInput}
              onChange={(e) => setPassportJsonInput(e.target.value)}
              placeholder='Paste a signed node-passport/1 JSON payload or click "Load Signed" to test cryptographic verification…'
              className="w-full p-2.5 text-[11px] font-mono bg-[#05070a] border border-white/15 text-neutral-200 focus:border-[#d4af37] focus:outline-none"
            />

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                value={enrollDeviceName}
                onChange={(e) => setEnrollDeviceName(e.target.value)}
                placeholder="Hardware device name to enroll"
                className="flex-1 px-3 py-2 text-xs bg-[#05070a] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="button"
                disabled={verifying || !passportJsonInput.trim()}
                onClick={() => void handleVerifyPassport(false)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#141c27] hover:bg-[#1e2a3a] text-white border border-white/15 whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Verify Only
              </button>
              <button
                type="button"
                disabled={verifying || !passportJsonInput.trim()}
                onClick={() => void handleVerifyPassport(true)}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] whitespace-nowrap cursor-pointer disabled:opacity-40"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verify &amp; Enroll Node
              </button>
            </div>

            {verifyResult && (
              <div
                className={`p-3 text-xs border flex items-start gap-2.5 ${
                  verifyResult.valid
                    ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                }`}
              >
                {verifyResult.valid ? (
                  <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold">
                    {verifyResult.valid ? 'PASS · Cryptographic Verification' : 'REJECTED · Integrity Failure'}
                  </div>
                  <div className="mt-0.5 text-[11px] opacity-90">{verifyResult.reason}</div>
                  {verifyResult.enrolledName && (
                    <div className="mt-1 font-mono text-[11px] text-[#d4af37]">
                      Enrolled &ldquo;{verifyResult.enrolledName}&rdquo; into active 3D Node Orbit.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Per-Node Local World Tree Hosting Fleet */}
      <section className="border border-white/10 bg-[#0d1219] divide-y divide-white/10">
        <div className="p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-emerald-400">
              Per-Node Local Hosting · Multi-Tenant World Tree Replicas
            </div>
            <h2 className="font-display text-base font-semibold text-white mt-0.5">
              Locally Hosted World Tree Nodes
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Every enrolled Camelot-OS node runs a dedicated local World Tree endpoint with per-tenant isolation, offline bundle export, and optional Air-Gapped execution.
            </p>
          </div>
          <div className="text-xs font-mono text-neutral-400 tabular-nums">
            {localNodeHosts.length || snapshot.nodes.length} Active Local Hosts
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
          {localNodeHosts.map((nh) => (
            <div key={nh.nodeId} className="p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-neutral-400 tabular-nums">{nh.nodeIp}:{nh.localPort}</span>
                  <span
                    className={
                      nh.hostStatus === 'AIR_GAPPED'
                        ? 'text-amber-300'
                        : nh.hostStatus === 'HOSTING'
                          ? 'text-emerald-400'
                          : 'text-neutral-400'
                    }
                  >
                    {nh.hostStatus.replace('_', ' ')}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">{nh.nodeName}</div>
                  <div className="text-xs text-neutral-400 mt-0.5">{nh.nodeRole}</div>
                </div>
                <div className="text-[11px] font-mono text-neutral-500 space-y-1 tabular-nums">
                  <div>Endpoint: {nh.localEndpoint}</div>
                  <div>
                    Sync: {nh.syncMode.replace(/_/g, ' ')} · Store: {nh.storageUsedMb} MB
                  </div>
                  <div>Tenants: {nh.hostedTenantIds.join(', ') || 'None'}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                {onOpenNodeWorldTree && (
                  <button
                    type="button"
                    onClick={() => onOpenNodeWorldTree(nh.nodeId, nh.hostedTenantIds[0])}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Open Node World Tree
                  </button>
                )}
                <a
                  href={`/api/worldtree-brain/nodes/${encodeURIComponent(nh.nodeId)}/bundle?tenantId=${encodeURIComponent(nh.hostedTenantIds[0] || 'camelot-core')}`}
                  download={`worldtree-${nh.nodeId}.bundle.json`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#1a2433] text-neutral-200 border border-white/15 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#d4af37]" />
                  Bundle
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
