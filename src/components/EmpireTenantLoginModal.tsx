import { useState } from 'react';
import {
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  Plus,
  Shield,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  CartridgeId,
  EmpireHypervisorMode,
  EmpireTenantDirectoryItem,
  EmpireTenantSession,
} from '../shared/types.ts';

interface EmpireTenantLoginModalProps {
  open: boolean;
  closable: boolean;
  directory: EmpireTenantDirectoryItem[];
  gateSecretRequired: boolean;
  activeTenantId?: string;
  onAuthenticated: (session: EmpireTenantSession, updatedDirectory?: EmpireTenantDirectoryItem[]) => void;
  onClose: () => void;
}

const SELECTABLE_CARTRIDGES: Array<{ id: CartridgeId; label: string; pinned?: boolean }> = [
  { id: 'pillar-icm', label: 'ICM File Hub (Pure File Sharing)', pinned: true },
  { id: 'pillar-watchtower', label: 'Defense Watchtower Cartridge', pinned: true },
  { id: 'pillar-excalibur', label: 'Excalibur Authority Gate', pinned: true },
  { id: 'kba-executive', label: 'Kickbox Audio (Enterprise Cartridge)' },
  { id: '1vizion-rcrds', label: '1VIZION RCRDS (Label Cartridge)' },
  { id: 'digital-factory', label: 'Digital Factory & Midas Cartridge' },
  { id: 'pillar-empire', label: 'Tailscale Hardware Empire Mesh' },
  { id: 'pillar-google-drive', label: 'Google Drive & ICM Bridge' },
  { id: 'pillar-knight-carousel', label: 'Avatar Knight Sanctum' },
  { id: 'pillar-knights', label: '3D Knight Forge & World Tree' },
  { id: 'pillar-vault', label: 'NotebookLM CloudBrain & Vault' },
  { id: 'pillar-compute', label: 'Bifrost & Camelot-VPS Control' },
  { id: 'pillar-voice-citadel', label: 'OmniVoice Citadel Router' },
  { id: 'pillar-portfolio', label: 'Portfolio & Brand CMS' },
];

export function EmpireTenantLoginModal({
  open,
  closable,
  directory,
  gateSecretRequired,
  activeTenantId,
  onAuthenticated,
  onClose,
}: EmpireTenantLoginModalProps) {
  const [mode, setMode] = useState<'login' | 'forge'>('login');
  const [selectedTenantId, setSelectedTenantId] = useState<string>(
    activeTenantId || directory[0]?.tenantId || 'arch-sovereign',
  );
  const [operatorHandle, setOperatorHandle] = useState('Arch-Sovereign');
  const [gateSecret, setGateSecret] = useState('');

  // Forge new hardware empire fields
  const [newName, setNewName] = useState('');
  const [newOrg, setNewOrg] = useState('');
  const [newLocalNode, setNewLocalNode] = useState('');
  const [newEdgeNode, setNewEdgeNode] = useState('');
  const [newHypervisor, setNewHypervisor] = useState<EmpireHypervisorMode>('bare-metal');
  const [allowedCartridges, setAllowedCartridges] = useState<CartridgeId[]>([
    'pillar-icm',
    'pillar-watchtower',
    'pillar-excalibur',
    'pillar-empire',
    'pillar-google-drive',
    'pillar-knight-carousel',
    'pillar-knights',
    'pillar-vault',
    'pillar-compute',
    'kba-executive',
    '1vizion-rcrds',
  ]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const toggleCartridge = (id: CartridgeId, pinned?: boolean) => {
    if (pinned) return;
    setAllowedCartridges((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/empire/tenants/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: selectedTenantId,
          operatorHandle,
          gateSecret: gateSecretRequired ? gateSecret : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onAuthenticated(data.session as EmpireTenantSession);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bifrost handshake failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgeTenant = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/empire/tenants/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName,
          organization: newOrg,
          localNodeName: newLocalNode,
          edgeNodeName: newEdgeNode,
          hypervisorMode: newHypervisor,
          operatorHandle,
          allowedCartridgeIds: allowedCartridges,
          gateSecret: gateSecretRequired ? gateSecret : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onAuthenticated(
        data.session as EmpireTenantSession,
        data.directory as EmpireTenantDirectoryItem[],
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to forge tenant empire.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bifrost Bridge Tailscale Tenant Login"
    >
      <div className="w-full max-w-2xl border border-white/15 bg-[#0a0f17] text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#080b10]">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#d4af37]">
              Bifrost Bridge · Hardware Node Empires &amp; PWA Cartridges
            </div>
            <h2 className="font-display text-lg font-semibold text-white mt-0.5">
              Connect to Hardware Node Empire
            </h2>
          </div>
          {closable && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Bifrost login modal"
              className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-white/10 font-mono text-xs">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2.5 px-4 flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[#121a26] text-[#d4af37] border-b-2 border-[#d4af37]'
                : 'bg-[#080b10] text-neutral-400 hover:text-white'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Hardware Empire Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('forge');
              setError(null);
            }}
            className={`py-2.5 px-4 flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'forge'
                ? 'bg-[#121a26] text-[#d4af37] border-b-2 border-[#d4af37]'
                : 'bg-[#080b10] text-neutral-400 hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Forge Hardware Empire
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="px-3.5 py-2.5 text-xs bg-rose-950/35 border border-rose-500/40 text-rose-200">
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400">
                  Select Hardware Node Empire
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {directory.map((item) => {
                    const selected = selectedTenantId === item.tenantId;
                    return (
                      <button
                        key={item.tenantId}
                        type="button"
                        onClick={() => setSelectedTenantId(item.tenantId)}
                        className={`p-3.5 text-left border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#131c29] border-[#d4af37]/70'
                            : 'bg-[#080b10] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-display text-sm font-semibold text-white">
                              {item.name}
                            </span>
                            <span className="ml-2 font-mono text-[11px] text-cyan-400">
                              {item.tailnetDomain}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-emerald-400 uppercase">
                            {item.allowedCartridgeCount} Cartridges · {item.watchtowerStatus}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-neutral-400">
                          <span className="inline-flex items-center gap-1">
                            <Monitor className="w-3 h-3 text-[#d4af37]" />
                            {item.localNodeName}
                          </span>
                          {item.authorityNodeName && (
                            <span className="inline-flex items-center gap-1">
                              <Shield className="w-3 h-3 text-amber-400" />
                              {item.authorityNodeName}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <GitBranch className="w-3 h-3 text-cyan-400" />
                            {item.bridgeNodeName}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Smartphone className="w-3 h-3 text-emerald-400" />
                            {item.edgeNodeName}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Operator Handle
                  </label>
                  <input
                    type="text"
                    value={operatorHandle}
                    onChange={(e) => setOperatorHandle(e.target.value)}
                    maxLength={48}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                {gateSecretRequired && (
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                      Bifrost Access Code
                    </label>
                    <input
                      type="password"
                      value={gateSecret}
                      onChange={(e) => setGateSecret(e.target.value)}
                      placeholder="EMPIRE_GATE_SECRET"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Hardware Empire Name
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Avalon Rig"
                    maxLength={48}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Hardware Cluster Role
                  </label>
                  <input
                    type="text"
                    value={newOrg}
                    onChange={(e) => setNewOrg(e.target.value)}
                    placeholder="e.g. Studio Rack · Tailscale Mesh"
                    maxLength={64}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Local OS Node Server
                  </label>
                  <input
                    type="text"
                    value={newLocalNode}
                    onChange={(e) => setNewLocalNode(e.target.value)}
                    placeholder="e.g. Cybertronia-Node-02"
                    maxLength={36}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Edge Command Center
                  </label>
                  <input
                    type="text"
                    value={newEdgeNode}
                    onChange={(e) => setNewEdgeNode(e.target.value)}
                    placeholder="e.g. S26 Edge Terminal"
                    maxLength={36}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Hypervisor / Bare-Metal Runtime
                  </label>
                  <select
                    value={newHypervisor}
                    onChange={(e) => setNewHypervisor(e.target.value as EmpireHypervisorMode)}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="bare-metal">Bare-Metal Camelot-OS</option>
                    <option value="proxmox-kvm">Proxmox KVM Hypervisor</option>
                    <option value="nixos-microvm">NixOS MicroVM</option>
                    <option value="docker-cgroup">Docker Cgroup Isolation</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                    Operator Handle
                  </label>
                  <input
                    type="text"
                    value={operatorHandle}
                    onChange={(e) => setOperatorHandle(e.target.value)}
                    maxLength={48}
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                  <Layers className="w-3 h-3 text-[#d4af37]" />
                  Authorized PWA Shell Cartridges
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SELECTABLE_CARTRIDGES.map((cart) => {
                    const active = allowedCartridges.includes(cart.id);
                    return (
                      <button
                        key={cart.id}
                        type="button"
                        disabled={cart.pinned}
                        onClick={() => toggleCartridge(cart.id, cart.pinned)}
                        className={`px-3 py-2 text-left text-xs border flex items-center justify-between transition-colors ${
                          cart.pinned ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                        } ${
                          active
                            ? 'bg-[#121a26] border-[#d4af37]/50 text-white'
                            : 'bg-[#080b10] border-white/10 text-neutral-500 hover:text-neutral-200'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {cart.pinned && <Lock className="w-3 h-3 text-[#d4af37]" />}
                          {cart.label}
                        </span>
                        <span className={`font-mono text-[10px] ${active ? 'text-emerald-400' : 'text-neutral-600'}`}>
                          {active ? 'AUTHORIZED' : 'LOCKED'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#080b10] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-[10px] text-neutral-500">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ed25519 Bifrost Session · Hardware Empire Lease</span>
          </div>
          <div className="flex items-center gap-2">
            {closable && (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs text-neutral-300 border border-white/15 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={busy || (mode === 'forge' && newName.trim().length < 2)}
              onClick={() => void (mode === 'login' ? handleLogin() : handleForgeTenant())}
              className="px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors cursor-pointer disabled:opacity-45"
            >
              {busy
                ? 'Handshaking Bifrost…'
                : mode === 'login'
                  ? 'Mount Hardware Empire'
                  : 'Forge & Mount Empire'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
