import type {
  CamelotPillarId,
  KnightVisualStyle,
  TenantCmsChannelSlug,
  WorkspaceSectionId,
} from '../shared/types.ts';
import bifrostSovereignEmpireImg from './images/bifrost_sovereign_empire_1797640243061.jpg';
import bifrostCloudRelayImg from './images/bifrost_cloud_relay_1797640243888.jpg';
import bifrostEdgeBastionImg from './images/bifrost_edge_bastion_1797640244999.jpg';
import castleGreatHallImg from './images/castle_great_hall_1797640245583.jpg';
import worldTreeSanctumImg from './images/world_tree_sanctum_1797640246444.jpg';
import watchtowerRampartImg from './images/watchtower_rampart_1797640246870.jpg';

// Pre-generated Arthurian medieval-meets-cyberpunk studio assets (client-side only)
export const CAMELOT_CITADEL_INTRO_IMG =
  '/src/assets/images/camelot_citadel_intro_1797189810162.jpg';

export const BIFROST_SOVEREIGN_EMPIRE_IMG = bifrostSovereignEmpireImg;
export const BIFROST_CLOUD_RELAY_IMG = bifrostCloudRelayImg;
export const BIFROST_EDGE_BASTION_IMG = bifrostEdgeBastionImg;
export const CASTLE_GREAT_HALL_IMG = castleGreatHallImg;
export const WORLD_TREE_SANCTUM_IMG = worldTreeSanctumImg;
export const WATCHTOWER_RAMPART_IMG = watchtowerRampartImg;

export function resolveEmpireRealmArtwork(
  channelSlug?: TenantCmsChannelSlug,
  tenantId?: string,
): string {
  if (channelSlug === 'cloud-relay' || tenantId?.includes('vps')) {
    return BIFROST_CLOUD_RELAY_IMG;
  }
  if (channelSlug === 'edge-field' || tenantId?.includes('s26') || tenantId?.includes('edge')) {
    return BIFROST_EDGE_BASTION_IMG;
  }
  return BIFROST_SOVEREIGN_EMPIRE_IMG;
}

export const KNIGHT_STYLE_PORTRAITS = {
  realisticMerlin: '/src/assets/images/knight_realistic_merlin_1797189810046.jpg',
  realisticVeritas: '/src/assets/images/knight_realistic_veritas_1797189813715.jpg',
  hyperAnya: '/src/assets/images/knight_hyper_anya_1797189810443.jpg',
  hyperArthur: '/src/assets/images/knight_hyper_arthur_1797189813081.jpg',
  animeGideon: '/src/assets/images/knight_anime_gideon_1797189812260.jpg',
} as const;

export const KNIGHT_STYLE_THEMES: Record<
  KnightVisualStyle,
  {
    id: KnightVisualStyle;
    label: string;
    subtitle: string;
    lightingNote: string;
    accentHex: string;
    secondaryHex: string;
    frameClass: string;
    imageFilter: string;
  }
> = {
  realistic: {
    id: 'realistic',
    label: 'Realistic',
    subtitle: 'Weathered Forge Steel & Chiaroscuro',
    lightingNote: '35mm Documentary Grain · Warm Torch Rim',
    accentHex: '#d4af37',
    secondaryHex: '#b45309',
    frameClass: 'knight-frame-realistic',
    imageFilter: 'contrast(1.06) saturate(0.92) sepia(0.08)',
  },
  'hyper-realistic': {
    id: 'hyper-realistic',
    label: 'Hyper-Realistic',
    subtitle: 'Cybernetic Damascus & Volumetric HUD',
    lightingNote: '8K PBR Metallic Specular · Cyan Rim',
    accentHex: '#22d3ee',
    secondaryHex: '#d4af37',
    frameClass: 'knight-frame-hyper',
    imageFilter: 'contrast(1.12) saturate(1.08)',
  },
  anime: {
    id: 'anime',
    label: 'Anime',
    subtitle: 'Cel-Shaded Cyber-Chivalric Key Art',
    lightingNote: 'High-Contrast Ink · Kinetic Aura',
    accentHex: '#f59e0b',
    secondaryHex: '#38bdf8',
    frameClass: 'knight-frame-anime',
    imageFilter: 'contrast(1.16) saturate(1.24)',
  },
};

export function resolveKnightPortrait(
  knightId: string,
  archetype: string,
  style: KnightVisualStyle,
  customPortraits?: Partial<Record<KnightVisualStyle, string>>,
): string {
  if (customPortraits?.[style]) {
    return customPortraits[style]!;
  }
  const key = `${knightId} ${archetype}`.toLowerCase();

  if (style === 'anime') {
    if (key.includes('anya') || key.includes('valkyrie')) return KNIGHT_STYLE_PORTRAITS.hyperAnya;
    if (key.includes('arthur')) return KNIGHT_STYLE_PORTRAITS.animeGideon;
    return KNIGHT_STYLE_PORTRAITS.animeGideon;
  }

  if (style === 'hyper-realistic') {
    if (key.includes('anya') || key.includes('valkyrie') || key.includes('royal')) {
      return KNIGHT_STYLE_PORTRAITS.hyperAnya;
    }
    if (key.includes('merlin')) return KNIGHT_STYLE_PORTRAITS.realisticMerlin;
    return KNIGHT_STYLE_PORTRAITS.hyperArthur;
  }

  // Realistic default
  if (key.includes('merlin') || key.includes('archmage')) {
    return KNIGHT_STYLE_PORTRAITS.realisticMerlin;
  }
  if (key.includes('heimdall') || key.includes('veritas') || key.includes('sentinel')) {
    return KNIGHT_STYLE_PORTRAITS.realisticVeritas;
  }
  if (key.includes('anya')) {
    return KNIGHT_STYLE_PORTRAITS.hyperAnya;
  }
  return KNIGHT_STYLE_PORTRAITS.hyperArthur;
}

export interface CamelotPillarDefinition {
  id: CamelotPillarId;
  code: string;
  name: string;
  subtitle: string;
  modules: string[];
  primaryView: WorkspaceSectionId;
  views: WorkspaceSectionId[];
  accentHex: string;
  artworkUrl: string;
}

export const CAMELOT_FIVE_PILLARS: CamelotPillarDefinition[] = [
  {
    id: '01_KERNEL',
    code: '01',
    name: 'Kernel & Authority',
    subtitle: 'Excalibur Gate · Sentinel Policy · Watchtower · VFS',
    modules: ['EXCALIBUR', 'iron_gate', 'watchtower', 'vfs'],
    primaryView: 'excalibur',
    views: ['excalibur', 'watchtower'],
    accentHex: '#d4af37',
    artworkUrl: WATCHTOWER_RAMPART_IMG,
  },
  {
    id: '02_FORGE',
    code: '02',
    name: 'Kinetic Forge',
    subtitle: 'Avatar Knights · 3D Sanctum · World Tree · Media',
    modules: ['KINETIC_ARMORY', 'holotable', 'cartridges', 'world_tree'],
    primaryView: 'knights',
    views: ['knights', 'worldtree', 'forge', 'media', 'citadel3d'],
    accentHex: '#f59e0b',
    artworkUrl: CASTLE_GREAT_HALL_IMG,
  },
  {
    id: '03_VAULT',
    code: '03',
    name: 'Memory & Vault',
    subtitle: 'ICM File Hub · Google Drive · CloudBrain · Provenance',
    modules: ['CLOUD_SYNC', 'PROVENANCE_LEDGER', 'UKG', 'knowledge_vault'],
    primaryView: 'cloudbrain',
    views: ['cloudbrain', 'drive', 'vault', 'intelligence', 'kba', 'portfolio'],
    accentHex: '#10b981',
    artworkUrl: WORLD_TREE_SANCTUM_IMG,
  },
  {
    id: '04_KINETIC',
    code: '04',
    name: 'Multivoice & Edge',
    subtitle: 'OmniVoice Router · Knight Voices · S26 Edge Ops',
    modules: ['multivoice', 'memory_palace', 'squires_rs', 'kickbox'],
    primaryView: 'voice',
    views: ['voice'],
    accentHex: '#22d3ee',
    artworkUrl: BIFROST_EDGE_BASTION_IMG,
  },
  {
    id: '05_INFRASTRUCTURE',
    code: '05',
    name: 'Mesh Infrastructure',
    subtitle: 'Tailscale Local Empire · Bifrost Bridge · VPS Hub',
    modules: ['gateways', 'morgana_bridge', 'portkey', 'tailscale'],
    primaryView: 'empire',
    views: ['empire', 'bifrost', 'vps', 'shell'],
    accentHex: '#38bdf8',
    artworkUrl: BIFROST_CLOUD_RELAY_IMG,
  },
];

export const MEDIA_SLOTS_STORAGE_KEY = 'camelot_os_custom_video_slots_v1';

export interface CustomVideoSlots {
  introUrl?: string;
  tenantVideos: Record<string, string>;
}

export function loadCustomVideoSlots(): CustomVideoSlots {
  if (typeof window === 'undefined') return { tenantVideos: {} };
  try {
    const raw = window.localStorage.getItem(MEDIA_SLOTS_STORAGE_KEY);
    if (!raw) return { tenantVideos: {} };
    const parsed = JSON.parse(raw) as Partial<CustomVideoSlots>;
    return {
      introUrl: typeof parsed.introUrl === 'string' ? parsed.introUrl : undefined,
      tenantVideos:
        parsed.tenantVideos && typeof parsed.tenantVideos === 'object'
          ? parsed.tenantVideos
          : {},
    };
  } catch {
    return { tenantVideos: {} };
  }
}

export function saveCustomVideoSlots(slots: CustomVideoSlots): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEDIA_SLOTS_STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota issues
  }
}
