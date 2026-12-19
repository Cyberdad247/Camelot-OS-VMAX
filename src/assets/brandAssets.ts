import brandLogoImg from './images/brand_invisioned_logo_1797075645019.jpg';
import citadelBgImg from './images/workspace_knights_citadel_1797075644070.jpg';
import crownFaviconImg from './images/camelot_crown_shield_favicon_1797075646546.jpg';
import portfolioSovereignOsImg from './images/portfolio_sovereign_os_1797092214627.jpg';
import portfolioSpatialForgeImg from './images/portfolio_spatial_forge_1797092214257.jpg';
import portfolioAudioEngineImg from './images/portfolio_audio_engine_1797092213675.jpg';
import bifrostSovereignEmpireImg from './images/bifrost_sovereign_empire_1797640243061.jpg';
import bifrostCloudRelayImg from './images/bifrost_cloud_relay_1797640243888.jpg';
import bifrostEdgeBastionImg from './images/bifrost_edge_bastion_1797640244999.jpg';
import castleGreatHallImg from './images/castle_great_hall_1797640245583.jpg';
import worldTreeSanctumImg from './images/world_tree_sanctum_1797640246444.jpg';
import watchtowerRampartImg from './images/watchtower_rampart_1797640246870.jpg';

export const BRAND_LOGO_IMG = brandLogoImg;
export const CITADEL_BG_IMG = citadelBgImg;
export const CROWN_FAVICON_IMG = crownFaviconImg;

export const PORTFOLIO_SOVEREIGN_OS_IMG = portfolioSovereignOsImg;
export const PORTFOLIO_SPATIAL_FORGE_IMG = portfolioSpatialForgeImg;
export const PORTFOLIO_AUDIO_ENGINE_IMG = portfolioAudioEngineImg;

export interface PortfolioImagePreset {
  key: string;
  label: string;
  src: string;
}

export const PORTFOLIO_IMAGE_PRESETS: PortfolioImagePreset[] = [
  {
    key: 'preset:castle-great-hall',
    label: 'Camelot Castle Grand Hall',
    src: castleGreatHallImg,
  },
  {
    key: 'preset:bifrost-sovereign',
    label: 'Sovereign Server Citadel',
    src: bifrostSovereignEmpireImg,
  },
  {
    key: 'preset:bifrost-bridge',
    label: 'Bifrost Cloud Relay Bridge',
    src: bifrostCloudRelayImg,
  },
  {
    key: 'preset:edge-bastion',
    label: 'Edge Field Alpine Bastion',
    src: bifrostEdgeBastionImg,
  },
  {
    key: 'preset:world-tree-sanctum',
    label: 'World Tree Celestial Archive',
    src: worldTreeSanctumImg,
  },
  {
    key: 'preset:watchtower-rampart',
    label: 'Defense Watchtower Rampart',
    src: watchtowerRampartImg,
  },
  {
    key: 'preset:sovereign-os',
    label: 'Sovereign Spire AI Console',
    src: portfolioSovereignOsImg,
  },
  {
    key: 'preset:spatial-forge',
    label: '3D Cyber-Knight Spatial Forge',
    src: portfolioSpatialForgeImg,
  },
  {
    key: 'preset:audio-engine',
    label: 'Kickbox Audio HITL Studio',
    src: portfolioAudioEngineImg,
  },
  {
    key: 'preset:citadel',
    label: 'Knights of the Round Citadel',
    src: citadelBgImg,
  },
  {
    key: 'preset:brand-logo',
    label: 'Invisioned Marketing Emblem',
    src: brandLogoImg,
  },
];

const PRESET_MAP: Record<string, string> = Object.fromEntries(
  PORTFOLIO_IMAGE_PRESETS.map((preset) => [preset.key, preset.src]),
);

export function resolvePortfolioImageUrl(imageUrl: string | undefined | null): string {
  const trimmed = (imageUrl || '').trim();
  if (!trimmed) return portfolioSovereignOsImg;
  if (PRESET_MAP[trimmed]) return PRESET_MAP[trimmed];
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed;
  }
  return portfolioSovereignOsImg;
}
