import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Flame,
  Hammer,
  Radio,
  Shield,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AvatarKnightSpec,
  BioKineticRing,
  ForgedKnightArmor,
  GenesisKnightJsonLd,
  KickboxArmorArchetypeId,
  KickboxAvatarClass,
  KickboxAvatarState,
  KickboxForgePhase,
} from '../shared/types.ts';
import {
  BIO_KINETIC_SWARM_KNIGHTS,
  KBA_GENESIS_KNIGHTS_JSONLD,
  KICKBOX_AVATAR_CLASSES,
  KNIGHT_ARMOR_ARCHETYPES,
  QUICK_INJECTOR_TERMS,
  computeForgeProvenanceHash,
  isStrictKnightArmorPrompt,
  playAnvilStrike,
  playForgeAcoustic,
  playForgingFanfare,
  playQuenchingHiss,
} from '../data/kickboxAvatarArchitecture.ts';
import { KickboxKnightAvatarHUD } from './KickboxKnightAvatarHUD.tsx';

const STORAGE_ARMORY_KEY = 'sovereign_forged_armory_vault_v1';

type CrucibleTab = 'crucible' | 'worker-hud' | 'swarm-jsonld';

interface KickboxArmorCruciblePanelProps {
  draftSpec: AvatarKnightSpec;
  avatarClass: KickboxAvatarClass;
  avatarState: KickboxAvatarState;
  viseme: number;
  audioClock: number;
  onChangeAvatarClass: (cls: KickboxAvatarClass) => void;
  onChangeAvatarState: (st: KickboxAvatarState) => void;
  onForgePhysicsChange: (heat: number, impactPulse: number) => void;
  onEquipArmorTo3D: (armor: ForgedKnightArmor) => void;
  onLoadGenesisKnight: (knight: GenesisKnightJsonLd) => void;
  onTestVoice?: () => void;
  testingVoice?: boolean;
  onClose: () => void;
}

const AVATAR_STATES: Array<{ id: KickboxAvatarState; label: string }> = [
  { id: 'idle', label: 'Idle' },
  { id: 'listening', label: 'Listening' },
  { id: 'thinking', label: 'Thinking' },
  { id: 'speaking', label: 'Speaking' },
];

const RING_FILTERS: Array<{ id: 'ALL' | BioKineticRing; label: string }> = [
  { id: 'ALL', label: 'All Rings' },
  { id: 'RING_0_HOTPATH', label: 'Ring 0 Hotpath' },
  { id: 'RING_1_CONTEXT_SYNC', label: 'Ring 1 Sync' },
  { id: 'RING_2_COLD_AUDITS', label: 'Ring 2 Audits' },
];

export function KickboxArmorCruciblePanel({
  draftSpec,
  avatarClass,
  avatarState,
  viseme,
  audioClock,
  onChangeAvatarClass,
  onChangeAvatarState,
  onForgePhysicsChange,
  onEquipArmorTo3D,
  onLoadGenesisKnight,
  onTestVoice,
  testingVoice,
  onClose,
}: KickboxArmorCruciblePanelProps) {
  const [activeTab, setActiveTab] = useState<CrucibleTab>('crucible');

  // Armor Crucible Forge state
  const [selectedArchetypeId, setSelectedArchetypeId] = useState<KickboxArmorArchetypeId>(
    draftSpec.archetypeId || 'GOTHIC_OBSIDIAN',
  );
  const selectedArchetype = useMemo(
    () =>
      KNIGHT_ARMOR_ARCHETYPES.find((a) => a.id === selectedArchetypeId) ??
      KNIGHT_ARMOR_ARCHETYPES[0],
    [selectedArchetypeId],
  );
  const [armorPrompt, setArmorPrompt] = useState<string>(selectedArchetype.prompt);
  const [forgePhase, setForgePhase] = useState<KickboxForgePhase>('IDLE');
  const [forgeProgress, setForgeProgress] = useState(0);
  const [crucibleTemp, setCrucibleTemp] = useState(24);
  const [anvilStrikes, setAnvilStrikes] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [forgeNotice, setForgeNotice] = useState<string | null>(null);
  const [forgeHeatVisual, setForgeHeatVisual] = useState(0);

  const [armoryVault, setArmoryVault] = useState<ForgedKnightArmor[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ARMORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as ForgedKnightArmor[];
      }
    } catch {
      // ignore storage failure
    }
    const base = KNIGHT_ARMOR_ARCHETYPES[0];
    return [
      {
        id: 'default-gothic-001',
        archetypeId: base.id,
        title: base.title,
        prompt: base.prompt,
        color: base.color,
        sigil: base.sigil,
        visor: base.visor,
        armorAlloy: base.armorAlloy,
        helmStyle: base.helmStyle,
        coreColor: base.coreColor,
        kineticDef: base.kineticDef,
        elementalRes: base.elementalRes,
        weightKg: base.weightKg,
        enchantment: base.enchantment,
        hash: '0xKBA_EXCALIBUR_01',
        createdAt: new Date().toISOString(),
      },
    ];
  });

  // Swarm & Genesis JSON-LD inspection state
  const [ringFilter, setRingFilter] = useState<'ALL' | BioKineticRing>('ALL');
  const [inspectedGenesis, setInspectedGenesis] = useState<GenesisKnightJsonLd>(
    KBA_GENESIS_KNIGHTS_JSONLD[0],
  );

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const t of timersRef.current) window.clearTimeout(t);
      timersRef.current = [];
      onForgePhysicsChange(0, 0);
    };
  }, [onForgePhysicsChange]);

  const scheduleStep = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  const handleSelectArchetype = (archId: KickboxArmorArchetypeId) => {
    const arch = KNIGHT_ARMOR_ARCHETYPES.find((a) => a.id === archId);
    if (!arch) return;
    setSelectedArchetypeId(arch.id);
    setArmorPrompt(arch.prompt);
    setValidationError(null);
    playForgeAcoustic(460, 0.14);
  };

  const handleInjectTerm = (chip: string) => {
    const cleaned = chip.replace(/^\+\s*/, '');
    setArmorPrompt((prev) => `${prev.trim()}, ${cleaned}`);
    setValidationError(null);
    playForgeAcoustic(640, 0.1);
  };

  const handleRunCrucibleForge = () => {
    if (forgePhase !== 'IDLE') return;
    if (!isStrictKnightArmorPrompt(armorPrompt)) {
      setValidationError(
        'Sovereign Invariant Violation: Prompt must specify Knight armor components (armor, plate, cuirass, pauldrons, helm, visor, gauntlets, or greaves).',
      );
      return;
    }

    setValidationError(null);
    setForgeNotice(null);
    for (const t of timersRef.current) window.clearTimeout(t);
    timersRef.current = [];

    // Phase I: Crucible Ignition
    setForgePhase('CRUCIBLE_IGNITION');
    setForgeProgress(18);
    setCrucibleTemp(1280);
    setAnvilStrikes(0);
    setForgeHeatVisual(0.55);
    onForgePhysicsChange(0.6, 0.2);
    playForgeAcoustic(310, 0.35, 'sawtooth');

    // Phase II: Hammer Tempering (4 Anvil Strikes)
    const strikePitches = [920, 1020, 1120, 1240];
    strikePitches.forEach((pitch, idx) => {
      scheduleStep(() => {
        setForgePhase('HAMMER_TEMPERING');
        setAnvilStrikes(idx + 1);
        setForgeProgress(32 + idx * 12);
        setCrucibleTemp(1340 + idx * 25);
        setForgeHeatVisual(0.75 + idx * 0.04);
        onForgePhysicsChange(0.8, 0.95);
        playAnvilStrike(pitch);
      }, 650 + idx * 420);
    });

    // Phase III: Runic Quenching
    scheduleStep(() => {
      setForgePhase('RUNIC_QUENCHING');
      setForgeProgress(84);
      setCrucibleTemp(210);
      setForgeHeatVisual(0.92);
      onForgePhysicsChange(0.95, 0.35);
      playQuenchingHiss();
    }, 2400);

    // Phase IV: Sovereign Crystallization & Equip to Live 3D Knight
    scheduleStep(() => {
      setForgePhase('CRYSTALLIZATION');
      setForgeProgress(100);
      setCrucibleTemp(42);
      setForgeHeatVisual(0.2);
      onForgePhysicsChange(0.15, 0.4);
      playForgingFanfare();

      const bonusDef = Math.min(99, selectedArchetype.kineticDef + (armorPrompt.length % 3));
      const bonusRes = Math.min(99, selectedArchetype.elementalRes + (armorPrompt.length % 2));
      const forged: ForgedKnightArmor = {
        id: `kba-forge-${Date.now().toString(36)}`,
        archetypeId: selectedArchetype.id,
        title: selectedArchetype.title,
        prompt: armorPrompt.trim(),
        color: selectedArchetype.color,
        sigil: selectedArchetype.sigil,
        visor: selectedArchetype.visor,
        armorAlloy: selectedArchetype.armorAlloy,
        helmStyle: selectedArchetype.helmStyle,
        coreColor: selectedArchetype.coreColor,
        kineticDef: bonusDef,
        elementalRes: bonusRes,
        weightKg: selectedArchetype.weightKg,
        enchantment: selectedArchetype.enchantment,
        hash: computeForgeProvenanceHash(`${selectedArchetype.id}:${armorPrompt}:${Date.now()}`),
        createdAt: new Date().toISOString(),
      };

      setArmoryVault((prev) => {
        const next = [forged, ...prev].slice(0, 12);
        try {
          localStorage.setItem(STORAGE_ARMORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      onEquipArmorTo3D(forged);
      setForgeNotice(
        `Crystallized ${forged.title} (${forged.hash}) and equipped onto live 3D PBR Knight.`,
      );
    }, 3150);

    // Return crucible to cool idle
    scheduleStep(() => {
      setForgePhase('IDLE');
      setForgeHeatVisual(0);
      setCrucibleTemp(24);
      onForgePhysicsChange(0, 0);
    }, 4100);
  };

  const filteredSwarm = useMemo(
    () =>
      ringFilter === 'ALL'
        ? BIO_KINETIC_SWARM_KNIGHTS
        : BIO_KINETIC_SWARM_KNIGHTS.filter((k) => k.targetRing === ringFilter),
    [ringFilter],
  );

  const totalSwarmKb = useMemo(
    () => BIO_KINETIC_SWARM_KNIGHTS.reduce((acc, k) => acc + k.memoryKb, 0),
    [],
  );

  const isForging = forgePhase !== 'IDLE';

  return (
    <aside className="absolute top-3 right-3 bottom-20 z-20 w-[390px] max-w-[calc(100%-1.5rem)] border border-white/15 bg-[#080b10] flex flex-col overflow-hidden">
      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#d4af37]">
            Kickbox Audio · Avatar Knight Architecture
          </div>
          <div className="font-display text-sm font-semibold text-white truncate">
            Crucible Forge, Worker HUD &amp; Genesis JSON-LD
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Kickbox Architecture Drawer"
          className="p-1.5 border border-white/15 text-neutral-400 hover:text-white hover:border-white/30 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tab Strip */}
      <div className="grid grid-cols-3 border-b border-white/10 bg-[#05070a] font-mono text-[10px] uppercase tracking-wider">
        {(
          [
            { id: 'crucible', label: 'Armor Crucible' },
            { id: 'worker-hud', label: 'Worker HUD' },
            { id: 'swarm-jsonld', label: 'Swarm & JSON-LD' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-2.5 px-2 border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-[#d4af37] text-[#d4af37] bg-[#0c1016]'
                : 'border-transparent text-neutral-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {activeTab === 'crucible' && (
          <>
            {/* 6 Armor Archetypes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                <span>6 Kickbox Armor Archetypes</span>
                <span className="tabular-nums text-[#d4af37]">
                  {selectedArchetype.sigil} · {selectedArchetype.visor}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {KNIGHT_ARMOR_ARCHETYPES.map((arch) => {
                  const active = arch.id === selectedArchetypeId;
                  return (
                    <button
                      key={arch.id}
                      type="button"
                      disabled={isForging}
                      onClick={() => handleSelectArchetype(arch.id)}
                      className={`p-2 border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'border-[#d4af37] bg-[#14120c] text-white'
                          : 'border-white/10 bg-[#0c1016] text-neutral-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 shrink-0 border border-white/20"
                          style={{ backgroundColor: arch.color }}
                        />
                        <span className="font-medium text-[11px] truncate">{arch.shortLabel}</span>
                      </div>
                      <div className="mt-1 font-mono text-[9px] text-neutral-400 tabular-nums">
                        DEF {arch.kineticDef}% · WARD {arch.elementalRes}% · {arch.weightKg}kg
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strict Armor Prompt + Quick Injectors */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                <span>Crucible Spec (Strict Armor Invariant)</span>
                <span className="tabular-nums text-neutral-500">{crucibleTemp}°C</span>
              </div>
              <textarea
                rows={3}
                value={armorPrompt}
                onChange={(e) => {
                  setArmorPrompt(e.target.value);
                  setValidationError(null);
                }}
                disabled={isForging}
                className="w-full bg-[#05070a] border border-white/15 px-2.5 py-2 text-[11px] text-neutral-200 focus:outline-none focus:border-[#d4af37] resize-none"
              />
              <div className="flex flex-wrap gap-1">
                {QUICK_INJECTOR_TERMS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={isForging}
                    onClick={() => handleInjectTerm(chip)}
                    className="px-1.5 py-0.5 border border-white/12 bg-[#0c1016] hover:border-[#d4af37]/60 text-[10px] font-mono text-neutral-300 cursor-pointer disabled:opacity-40"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {validationError && (
              <div className="p-2.5 border border-rose-500/40 bg-rose-950/25 font-mono text-[10px] text-rose-200">
                {validationError}
              </div>
            )}

            {/* 4-Phase Crucible Telemetry */}
            {isForging && (
              <div className="p-3 border border-[#d4af37]/50 bg-[#12100a] space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                  <span className="text-[#d4af37] font-semibold flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" />
                    {forgePhase === 'CRUCIBLE_IGNITION' && 'Phase I · Thermal Ignition'}
                    {forgePhase === 'HAMMER_TEMPERING' &&
                      `Phase II · Anvil Tempering (${anvilStrikes}/4)`}
                    {forgePhase === 'RUNIC_QUENCHING' && 'Phase III · Runic Quenching'}
                    {forgePhase === 'CRYSTALLIZATION' && 'Phase IV · Sovereign Crystallization'}
                  </span>
                  <span className="text-sky-300 tabular-nums">{forgeProgress}%</span>
                </div>
                <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#d4af37] transition-all duration-300"
                    style={{ width: `${forgeProgress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] text-neutral-400 tabular-nums">
                  <span>Crucible Temp: {crucibleTemp}°C</span>
                  <span>Web Audio Acoustics Active</span>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={isForging}
              onClick={handleRunCrucibleForge}
              className="w-full py-2.5 px-3 bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-50 text-[#080b10] font-mono text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <Hammer className="w-3.5 h-3.5" />
              {isForging ? 'Forging on 3D Anvil...' : 'Ignite 4-Phase Armor Crucible'}
            </button>

            {forgeNotice && (
              <div className="p-2.5 border border-emerald-500/35 bg-emerald-950/20 font-mono text-[10px] text-emerald-200">
                {forgeNotice}
              </div>
            )}

            {/* Current Equipped Armor Telemetry */}
            <div className="border border-white/10 bg-[#0c1016] p-3 space-y-1.5 font-mono text-[10px]">
              <div className="flex items-center justify-between text-neutral-400">
                <span>EQUIPPED ENCHANTMENT</span>
                <span className="text-[#d4af37]">
                  {draftSpec.enchantment || selectedArchetype.enchantment}
                </span>
              </div>
              <div className="flex items-center justify-between text-neutral-400 tabular-nums">
                <span>KINETIC DEF / ELEMENTAL WARD</span>
                <span className="text-emerald-400">
                  {draftSpec.kineticDef ?? selectedArchetype.kineticDef}% /{' '}
                  {draftSpec.elementalRes ?? selectedArchetype.elementalRes}%
                </span>
              </div>
              <div className="flex items-center justify-between text-neutral-400 tabular-nums">
                <span>SIGIL / VISOR / WEIGHT</span>
                <span className="text-neutral-200">
                  {draftSpec.sigil || selectedArchetype.sigil} ·{' '}
                  {draftSpec.visor || selectedArchetype.visor} ·{' '}
                  {draftSpec.weightKg ?? selectedArchetype.weightKg} kg
                </span>
              </div>
              <div className="flex items-center justify-between text-neutral-500 pt-1 border-t border-white/10">
                <span>PROVENANCE</span>
                <span>{draftSpec.provenanceHash || '0xKBA_EXCALIBUR_01'}</span>
              </div>
            </div>

            {/* Armory Vault History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                <span>Armory Vault ({armoryVault.length} Sealed)</span>
                <span>Click to Equip 3D</span>
              </div>
              <div className="space-y-1.5">
                {armoryVault.map((item) => {
                  const isCurrent = draftSpec.provenanceHash === item.hash;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onEquipArmorTo3D(item);
                        playForgeAcoustic(580, 0.14);
                        setForgeNotice(`Equipped ${item.title} (${item.hash}) onto 3D Knight.`);
                      }}
                      className={`w-full p-2 border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[#d4af37] bg-[#14120c]'
                          : 'border-white/10 bg-[#0c1016] hover:border-white/25'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-white truncate">
                          {item.title}
                        </div>
                        <div className="font-mono text-[9px] text-neutral-400 tabular-nums truncate">
                          DEF {item.kineticDef}% · WARD {item.elementalRes}% · {item.hash}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-[#d4af37] shrink-0">
                        {isCurrent ? 'Equipped' : 'Equip'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'worker-hud' && (
          <>
            <div className="flex justify-center">
              <KickboxKnightAvatarHUD
                avatarClass={avatarClass}
                state={avatarState}
                audioClock={audioClock}
                viseme={viseme}
                forgeHeat={forgeHeatVisual}
                size={196}
              />
            </div>

            {/* 3 Sovereign Worker Avatar Classes */}
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                OffscreenCanvas Worker Persona Class
              </div>
              <div className="space-y-1.5">
                {(Object.keys(KICKBOX_AVATAR_CLASSES) as KickboxAvatarClass[]).map((clsKey) => {
                  const meta = KICKBOX_AVATAR_CLASSES[clsKey];
                  const active = avatarClass === clsKey;
                  return (
                    <button
                      key={clsKey}
                      type="button"
                      onClick={() => {
                        onChangeAvatarClass(clsKey);
                        playForgeAcoustic(540, 0.12);
                      }}
                      className={`w-full p-2.5 border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d4af37] bg-[#14120c]'
                          : 'border-white/10 bg-[#0c1016] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white text-[11px]">{meta.name}</span>
                        <span
                          className="font-mono text-[10px] uppercase"
                          style={{ color: meta.primaryColor }}
                        >
                          {meta.codename}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-neutral-400 leading-relaxed">
                        {meta.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Cognitive / Acoustic States synced to 3D Knight + Worker */}
            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                Live Cognitive State (Synced to 3D Knight &amp; Worker)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {AVATAR_STATES.map((st) => {
                  const active = avatarState === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onChangeAvatarState(st.id)}
                      className={`py-2 px-2.5 border font-mono text-[10px] uppercase tracking-wider cursor-pointer transition-colors ${
                        active
                          ? 'border-[#d4af37] bg-[#d4af37] text-[#080b10] font-semibold'
                          : 'border-white/15 bg-[#0c1016] text-neutral-300 hover:border-white/30'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-neutral-500 leading-relaxed">
                Move your cursor across the viewport for live optic gaze tracking. Selecting{' '}
                <span className="text-neutral-300">Thinking</span> engages the Logarithmic Spiral of
                Thought with 5 Arthurian rune nodes;{' '}
                <span className="text-neutral-300">Speaking</span> drives audio-clock viseme
                modulation on both canvases.
              </p>
            </div>

            {onTestVoice && (
              <button
                type="button"
                disabled={testingVoice}
                onClick={onTestVoice}
                className="w-full py-2 px-3 border border-[#d4af37]/60 bg-[#d4af37]/10 hover:bg-[#d4af37] hover:text-[#080b10] text-[#d4af37] font-mono text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {testingVoice ? 'Synthesizing Voice...' : 'Audition Knight Voice (SLOT-07)'}
              </button>
            )}
          </>
        )}

        {activeTab === 'swarm-jsonld' && (
          <>
            {/* Bio-Kinetic Nanobot Swarm Telemetry */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#d4af37]">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Bio-Kinetic Nanobot Swarm</span>
                </div>
                <span className="font-mono text-[10px] text-neutral-400 tabular-nums">
                  {(totalSwarmKb / 1024).toFixed(1)} MB / 512 MB cgroup
                </span>
              </div>

              <div className="flex flex-wrap gap-1">
                {RING_FILTERS.map((rf) => (
                  <button
                    key={rf.id}
                    type="button"
                    onClick={() => setRingFilter(rf.id)}
                    className={`px-2 py-1 border font-mono text-[9px] uppercase cursor-pointer ${
                      ringFilter === rf.id
                        ? 'border-[#d4af37] bg-[#14120c] text-[#d4af37]'
                        : 'border-white/10 bg-[#0c1016] text-neutral-400 hover:text-white'
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-white/10 border border-white/10 bg-[#05070a]">
                {filteredSwarm.map((unit) => (
                  <div key={unit.id} className="p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 shrink-0"
                          style={{ backgroundColor: unit.accentColor }}
                        />
                        {unit.name}
                      </span>
                      <span className="text-emerald-400 tabular-nums">
                        {unit.status} · {unit.latencyMs}ms
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-400">{unit.role}</div>
                    <div className="flex items-center justify-between font-mono text-[9px] text-neutral-500 tabular-nums">
                      <span>{unit.targetRing}</span>
                      <span>
                        {unit.memoryKb} KB · {unit.evidenceHash}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Core Ten Genesis JSON-LD Knight Registry */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#d4af37]">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Core Ten Genesis JSON-LD Registry</span>
                </div>
                <span className="font-mono text-[10px] text-neutral-500">Hermes Ingress</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {KBA_GENESIS_KNIGHTS_JSONLD.map((gk) => {
                  const selected = inspectedGenesis.knight_id === gk.knight_id;
                  return (
                    <button
                      key={gk.knight_id}
                      type="button"
                      onClick={() => setInspectedGenesis(gk)}
                      className={`p-2 border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#d4af37] bg-[#14120c]'
                          : 'border-white/10 bg-[#0c1016] hover:border-white/25'
                      }`}
                    >
                      <div className="font-mono text-[9px] text-[#d4af37]">{gk.knight_id}</div>
                      <div className="text-[11px] font-medium text-white truncate">{gk.name}</div>
                      <div className="text-[9px] text-neutral-400 truncate">{gk.role}</div>
                    </button>
                  );
                })}
              </div>

              {/* Inspected Genesis Artifact Card */}
              <div className="border border-white/15 bg-[#0c1016] p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] text-[#d4af37]">
                      {inspectedGenesis['@id']}
                    </div>
                    <div className="font-display text-sm font-semibold text-white">
                      {inspectedGenesis.name}
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {inspectedGenesis.role} · {inspectedGenesis.logic_framework} ·{' '}
                      {inspectedGenesis.skill_graph_tier}
                    </div>
                  </div>
                  <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>

                <div className="font-mono text-[10px] text-neutral-400 space-y-0.5">
                  <div>
                    Controls:{' '}
                    <span className="text-neutral-200">
                      {inspectedGenesis.confirmed_controls.join(', ')}
                    </span>
                  </div>
                  <div>
                    Escalation:{' '}
                    <span className="text-neutral-200">
                      {inspectedGenesis.escalation_high_priority}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onLoadGenesisKnight(inspectedGenesis);
                    playForgeAcoustic(620, 0.16);
                  }}
                  className="w-full py-2 px-3 bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] font-mono text-[11px] font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Mount {inspectedGenesis.knight_id} onto 3D Knight
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 font-mono text-[9px] text-neutral-500 pt-1">
              <Radio className="w-3 h-3 text-[#d4af37]" />
              <span>Assimilated from Cyberdad247/Kickbox-audio (core/knights + apps/pwa/hud)</span>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
