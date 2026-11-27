// ============================================================================
// krunked FEZ — Sky & Day/Night Palette Catalog
// Rich 4-phase (Dawn / Day / Dusk / Night) color palettes for every biome.
// ZERO DOM, Three.js, Audio, or Math.random() usage.
// ============================================================================

import type { BiomeId, DayPhase } from '../contracts/index.ts';

export interface SkyPhaseColors {
  zenith: string;
  horizon: string;
  ambient: string;
  sun: string;
  shadow: string;
  fog: string;
  water: string;
  waterFoam: string;
  cloudShadow: string;
  cloudShadowOpacity: number;
  starOpacity: number;
  emissiveBoost: number;
}

export interface SkyPalette {
  id: string;
  name: string;
  biome: BiomeId;
  Dawn: SkyPhaseColors;
  Day: SkyPhaseColors;
  Dusk: SkyPhaseColors;
  Night: SkyPhaseColors;
  phases: Readonly<Record<DayPhase, SkyPhaseColors>>;
}

function makeSkyPalette(
  id: string,
  name: string,
  biome: BiomeId,
  phases: Record<DayPhase, SkyPhaseColors>,
): SkyPalette {
  return {
    id,
    name,
    biome,
    Dawn: phases.Dawn,
    Day: phases.Day,
    Dusk: phases.Dusk,
    Night: phases.Night,
    phases,
  };
}

const VILLAGE_SKY = makeSkyPalette('village_sky', 'Village Sunlit Skies', 'village', {
  Dawn: {
    zenith: '#4E67B8',
    horizon: '#FFB58A',
    ambient: '#A38DA8',
    sun: '#FFD099',
    shadow: '#545582',
    fog: '#F5C4A6',
    water: '#5C98B8',
    waterFoam: '#FFEAD6',
    cloudShadow: '#584B78',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.25,
    emissiveBoost: 0.45,
  },
  Day: {
    zenith: '#3896F0',
    horizon: '#B8ECFF',
    ambient: '#98BCE0',
    sun: '#FFF5DA',
    shadow: '#5278A8',
    fog: '#B6E6FF',
    water: '#36B8DE',
    waterFoam: '#F0FFFF',
    cloudShadow: '#3D6EA8',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.0,
    emissiveBoost: 0.08,
  },
  Dusk: {
    zenith: '#3D3178',
    horizon: '#FF7D59',
    ambient: '#9E6A82',
    sun: '#FF9E5E',
    shadow: '#45356B',
    fog: '#E88B72',
    water: '#4E5C94',
    waterFoam: '#FFD4BA',
    cloudShadow: '#3D275C',
    cloudShadowOpacity: 0.16,
    starOpacity: 0.45,
    emissiveBoost: 0.72,
  },
  Night: {
    zenith: '#0B1330',
    horizon: '#203266',
    ambient: '#3A4E85',
    sun: '#9CC0FF',
    shadow: '#141D42',
    fog: '#1A2A57',
    water: '#183061',
    waterFoam: '#79A7DE',
    cloudShadow: '#0A1029',
    cloudShadowOpacity: 0.12,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const NATURE_SKY = makeSkyPalette('nature_sky', 'Coastal Waterfall Skies', 'nature', {
  Dawn: {
    zenith: '#3F7AB5',
    horizon: '#FFCA99',
    ambient: '#8EAAB0',
    sun: '#FFE0A3',
    shadow: '#466985',
    fog: '#F0D4B4',
    water: '#44B5B8',
    waterFoam: '#FFF2DC',
    cloudShadow: '#3F6580',
    cloudShadowOpacity: 0.15,
    starOpacity: 0.2,
    emissiveBoost: 0.4,
  },
  Day: {
    zenith: '#218CE8',
    horizon: '#A8F5F0',
    ambient: '#88CBE0',
    sun: '#FFF9E0',
    shadow: '#3D7A9C',
    fog: '#A6EDE8',
    water: '#24C7D6',
    waterFoam: '#F2FFFF',
    cloudShadow: '#2E789E',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.0,
    emissiveBoost: 0.08,
  },
  Dusk: {
    zenith: '#2F3A7D',
    horizon: '#FF8570',
    ambient: '#8F6C8C',
    sun: '#FFA570',
    shadow: '#3A3A70',
    fog: '#DF9284',
    water: '#3E6899',
    waterFoam: '#FFDFC9',
    cloudShadow: '#332C63',
    cloudShadowOpacity: 0.16,
    starOpacity: 0.5,
    emissiveBoost: 0.75,
  },
  Night: {
    zenith: '#091833',
    horizon: '#1B426B',
    ambient: '#345882',
    sun: '#8CE0FF',
    shadow: '#102447',
    fog: '#16355C',
    water: '#133C63',
    waterFoam: '#75C9E6',
    cloudShadow: '#08152B',
    cloudShadowOpacity: 0.12,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const BELL_SKY = makeSkyPalette('bell_sky', 'Ancient Bell Sanctuary', 'nature', {
  Dawn: {
    zenith: '#5D63AD',
    horizon: '#FFD08A',
    ambient: '#B59B96',
    sun: '#FFDC94',
    shadow: '#5C547D',
    fog: '#F5D09D',
    water: '#5D8AA8',
    waterFoam: '#FFF0CC',
    cloudShadow: '#544675',
    cloudShadowOpacity: 0.15,
    starOpacity: 0.25,
    emissiveBoost: 0.5,
  },
  Day: {
    zenith: '#428CE0',
    horizon: '#D4F0E8',
    ambient: '#A8C4D4',
    sun: '#FFF2C7',
    shadow: '#5C7B9E',
    fog: '#CBEBE2',
    water: '#3CAEC7',
    waterFoam: '#F5FFF8',
    cloudShadow: '#466E94',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.0,
    emissiveBoost: 0.18,
  },
  Dusk: {
    zenith: '#47286E',
    horizon: '#FF6B5E',
    ambient: '#A86278',
    sun: '#FF8D57',
    shadow: '#4A2B5E',
    fog: '#E67A70',
    water: '#574A82',
    waterFoam: '#FFD1B8',
    cloudShadow: '#3D1E52',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.55,
    emissiveBoost: 0.82,
  },
  Night: {
    zenith: '#0E1233',
    horizon: '#2A2F6E',
    ambient: '#49508C',
    sun: '#B5C4FF',
    shadow: '#171B47',
    fog: '#21265C',
    water: '#1C285E',
    waterFoam: '#8CA4E6',
    cloudShadow: '#0B0F2B',
    cloudShadowOpacity: 0.12,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const INDUSTRIAL_SKY = makeSkyPalette('industrial_sky', 'Foundry Smog Skies', 'industrial', {
  Dawn: {
    zenith: '#4B576E',
    horizon: '#E69F6E',
    ambient: '#8F7B72',
    sun: '#FFC285',
    shadow: '#424757',
    fog: '#CFA07E',
    water: '#547378',
    waterFoam: '#EBD3B8',
    cloudShadow: '#3C3F4D',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.2,
    emissiveBoost: 0.55,
  },
  Day: {
    zenith: '#567A8F',
    horizon: '#C9D9CC',
    ambient: '#93A6A1',
    sun: '#FFF0C9',
    shadow: '#4F616B',
    fog: '#BDD1C4',
    water: '#4F8287',
    waterFoam: '#DFEDE8',
    cloudShadow: '#465B66',
    cloudShadowOpacity: 0.22,
    starOpacity: 0.0,
    emissiveBoost: 0.2,
  },
  Dusk: {
    zenith: '#38324D',
    horizon: '#D96B43',
    ambient: '#8C5B54',
    sun: '#FF8547',
    shadow: '#382C3D',
    fog: '#BD6E53',
    water: '#4F4961',
    waterFoam: '#EBC2A4',
    cloudShadow: '#2E2538',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.4,
    emissiveBoost: 0.85,
  },
  Night: {
    zenith: '#10141F',
    horizon: '#283042',
    ambient: '#3D485E',
    sun: '#8FA4C7',
    shadow: '#161B29',
    fog: '#212838',
    water: '#1F2B3D',
    waterFoam: '#6D83A3',
    cloudShadow: '#0C0F1A',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.9,
    emissiveBoost: 1.0,
  },
});

const SEWER_SKY = makeSkyPalette('sewer_sky', 'Verdigris Cistern Mist', 'sewer', {
  Dawn: {
    zenith: '#1E3D35',
    horizon: '#669E76',
    ambient: '#567D68',
    sun: '#B5E8A7',
    shadow: '#1D332B',
    fog: '#558767',
    water: '#429E56',
    waterFoam: '#B8F59C',
    cloudShadow: '#182E26',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.1,
    emissiveBoost: 0.55,
  },
  Day: {
    zenith: '#28574A',
    horizon: '#85C491',
    ambient: '#689C7B',
    sun: '#D4F5BE',
    shadow: '#274A3C',
    fog: '#74B082',
    water: '#4EB85F',
    waterFoam: '#CAFFA8',
    cloudShadow: '#214235',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.0,
    emissiveBoost: 0.35,
  },
  Dusk: {
    zenith: '#1A3033',
    horizon: '#577A5C',
    ambient: '#496656',
    sun: '#9CD18C',
    shadow: '#17292A',
    fog: '#48694F',
    water: '#378249',
    waterFoam: '#9BE089',
    cloudShadow: '#122124',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.25,
    emissiveBoost: 0.78,
  },
  Night: {
    zenith: '#0B1A1C',
    horizon: '#1E3D36',
    ambient: '#2E5449',
    sun: '#6EC29B',
    shadow: '#0E1F21',
    fog: '#19332D',
    water: '#24663D',
    waterFoam: '#74D98E',
    cloudShadow: '#081214',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.5,
    emissiveBoost: 1.0,
  },
});

const LAVA_SKY = makeSkyPalette('lava_sky', 'Volcanic Ember Depths', 'lava', {
  Dawn: {
    zenith: '#381B24',
    horizon: '#C74D2E',
    ambient: '#8A483E',
    sun: '#FF8C4A',
    shadow: '#2E161E',
    fog: '#A84732',
    water: '#FF5A1F',
    waterFoam: '#FFE066',
    cloudShadow: '#291018',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.15,
    emissiveBoost: 0.75,
  },
  Day: {
    zenith: '#4A242B',
    horizon: '#E06838',
    ambient: '#9C5949',
    sun: '#FFAB5E',
    shadow: '#381C23',
    fog: '#C25B36',
    water: '#FF6B24',
    waterFoam: '#FFEB7A',
    cloudShadow: '#33171E',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.0,
    emissiveBoost: 0.65,
  },
  Dusk: {
    zenith: '#29121E',
    horizon: '#B83925',
    ambient: '#783430',
    sun: '#FF6E38',
    shadow: '#24101A',
    fog: '#963428',
    water: '#F54B18',
    waterFoam: '#FFD452',
    cloudShadow: '#1F0C14',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.35,
    emissiveBoost: 0.9,
  },
  Night: {
    zenith: '#140812',
    horizon: '#6B1F1B',
    ambient: '#4F2024',
    sun: '#FF5C2B',
    shadow: '#140810',
    fog: '#541A1A',
    water: '#E63D12',
    waterFoam: '#FFCC47',
    cloudShadow: '#0F050B',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.75,
    emissiveBoost: 1.0,
  },
});

const GRAVEYARD_SKY = makeSkyPalette('graveyard_sky', 'Moonlit Mausoleum Fog', 'graveyard', {
  Dawn: {
    zenith: '#333659',
    horizon: '#9E8CA8',
    ambient: '#6C6985',
    sun: '#D6C4DE',
    shadow: '#2E304D',
    fog: '#8B7D99',
    water: '#464C73',
    waterFoam: '#C4C2DB',
    cloudShadow: '#262842',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.4,
    emissiveBoost: 0.6,
  },
  Day: {
    zenith: '#4C5478',
    horizon: '#B0BDC9',
    ambient: '#7F8AA3',
    sun: '#DEE8F2',
    shadow: '#3E4563',
    fog: '#9EADB8',
    water: '#536285',
    waterFoam: '#D6E2EB',
    cloudShadow: '#363E59',
    cloudShadowOpacity: 0.22,
    starOpacity: 0.1,
    emissiveBoost: 0.35,
  },
  Dusk: {
    zenith: '#252345',
    horizon: '#7C5D85',
    ambient: '#5E4B70',
    sun: '#BF8CC4',
    shadow: '#221E3B',
    fog: '#6C5278',
    water: '#38325E',
    waterFoam: '#B399C7',
    cloudShadow: '#1A1730',
    cloudShadowOpacity: 0.2,
    starOpacity: 0.65,
    emissiveBoost: 0.85,
  },
  Night: {
    zenith: '#0B0C1F',
    horizon: '#27294F',
    ambient: '#3C406E',
    sun: '#A8B5E8',
    shadow: '#11132E',
    fog: '#212345',
    water: '#1B1F42',
    waterFoam: '#7E8EC4',
    cloudShadow: '#080917',
    cloudShadowOpacity: 0.14,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const ZU_SKY = makeSkyPalette('zu_sky', 'Ancient Zu Citadel', 'zu', {
  Dawn: {
    zenith: '#263378',
    horizon: '#F0AE78',
    ambient: '#797EA8',
    sun: '#FFD599',
    shadow: '#2D3469',
    fog: '#D6A285',
    water: '#2F5C99',
    waterFoam: '#FFE5BD',
    cloudShadow: '#232859',
    cloudShadowOpacity: 0.16,
    starOpacity: 0.35,
    emissiveBoost: 0.6,
  },
  Day: {
    zenith: '#1F4FB8',
    horizon: '#8AD9F5',
    ambient: '#74A3D9',
    sun: '#FFF2CC',
    shadow: '#2E528F',
    fog: '#85D0EB',
    water: '#2678B8',
    waterFoam: '#D6F9FF',
    cloudShadow: '#24457D',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.1,
    emissiveBoost: 0.35,
  },
  Dusk: {
    zenith: '#1C1B59',
    horizon: '#D96688',
    ambient: '#75528C',
    sun: '#FF91A4',
    shadow: '#251E54',
    fog: '#B85F84',
    water: '#2F367A',
    waterFoam: '#FFC4D6',
    cloudShadow: '#171547',
    cloudShadowOpacity: 0.16,
    starOpacity: 0.65,
    emissiveBoost: 0.88,
  },
  Night: {
    zenith: '#070B29',
    horizon: '#172666',
    ambient: '#324B96',
    sun: '#75E8FF',
    shadow: '#0E1845',
    fog: '#142259',
    water: '#11255E',
    waterFoam: '#6EEAFF',
    cloudShadow: '#050821',
    cloudShadowOpacity: 0.12,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const OBSERVATORY_SKY = makeSkyPalette('observatory_sky', 'Celestial Observatory', 'zu', {
  Dawn: {
    zenith: '#1E2D6B',
    horizon: '#E3B09A',
    ambient: '#727DA6',
    sun: '#FFE0B8',
    shadow: '#27305C',
    fog: '#C9A49B',
    water: '#2C508A',
    waterFoam: '#FFEBD1',
    cloudShadow: '#1D254D',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.5,
    emissiveBoost: 0.65,
  },
  Day: {
    zenith: '#214A9C',
    horizon: '#A6D6F2',
    ambient: '#7DA2CC',
    sun: '#FFF5D6',
    shadow: '#324D82',
    fog: '#9BCBE8',
    water: '#2D72B0',
    waterFoam: '#E6F8FF',
    cloudShadow: '#274275',
    cloudShadowOpacity: 0.15,
    starOpacity: 0.25,
    emissiveBoost: 0.4,
  },
  Dusk: {
    zenith: '#15184D',
    horizon: '#C7658A',
    ambient: '#694F85',
    sun: '#FF9CB5',
    shadow: '#1D1D4D',
    fog: '#A35A80',
    water: '#262E6E',
    waterFoam: '#FFD1E0',
    cloudShadow: '#12133D',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.8,
    emissiveBoost: 0.9,
  },
  Night: {
    zenith: '#050821',
    horizon: '#142059',
    ambient: '#2F4385',
    sun: '#B0E4FF',
    shadow: '#0B1338',
    fog: '#111B4D',
    water: '#0E1C4D',
    waterFoam: '#8CD8FF',
    cloudShadow: '#04061A',
    cloudShadowOpacity: 0.1,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const CLOCK_SKY = makeSkyPalette('clock_sky', 'Chronometer Spire', 'industrial', {
  Dawn: {
    zenith: '#4A578F',
    horizon: '#F7C988',
    ambient: '#A39285',
    sun: '#FFE099',
    shadow: '#47476B',
    fog: '#E8C28E',
    water: '#4F7794',
    waterFoam: '#FFF2CC',
    cloudShadow: '#3D3B5E',
    cloudShadowOpacity: 0.16,
    starOpacity: 0.25,
    emissiveBoost: 0.5,
  },
  Day: {
    zenith: '#3F7DC7',
    horizon: '#EDE4C5',
    ambient: '#A6B0B8',
    sun: '#FFF5CF',
    shadow: '#546985',
    fog: '#E0D9BC',
    water: '#3E8FA8',
    waterFoam: '#FAF5DF',
    cloudShadow: '#435873',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.0,
    emissiveBoost: 0.2,
  },
  Dusk: {
    zenith: '#3D2E63',
    horizon: '#E8884F',
    ambient: '#966A6B',
    sun: '#FFA55C',
    shadow: '#3D2C52',
    fog: '#D48259',
    water: '#4E4F7A',
    waterFoam: '#FFE0BA',
    cloudShadow: '#332245',
    cloudShadowOpacity: 0.18,
    starOpacity: 0.45,
    emissiveBoost: 0.8,
  },
  Night: {
    zenith: '#0E1129',
    horizon: '#2D3059',
    ambient: '#494E78',
    sun: '#D4C8FF',
    shadow: '#181B3D',
    fog: '#24274A',
    water: '#202952',
    waterFoam: '#A8AEE0',
    cloudShadow: '#0A0D21',
    cloudShadowOpacity: 0.12,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

const MEMORY_SKY = makeSkyPalette('memory_sky', 'Hyper-Prism Memory Core', 'memory', {
  Dawn: {
    zenith: '#181442',
    horizon: '#FF5CB8',
    ambient: '#6C5AA6',
    sun: '#66F5FF',
    shadow: '#211B52',
    fog: '#B5579B',
    water: '#33B8FF',
    waterFoam: '#FFE866',
    cloudShadow: '#16113B',
    cloudShadowOpacity: 0.12,
    starOpacity: 0.75,
    emissiveBoost: 0.9,
  },
  Day: {
    zenith: '#1B2261',
    horizon: '#4AE8FF',
    ambient: '#6588C9',
    sun: '#FFF085',
    shadow: '#253175',
    fog: '#4ACBE6',
    water: '#2EDBFF',
    waterFoam: '#FFFFFF',
    cloudShadow: '#1C2661',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.55,
    emissiveBoost: 0.82,
  },
  Dusk: {
    zenith: '#1A0F3B',
    horizon: '#FF479C',
    ambient: '#6E458F',
    sun: '#FFCC4D',
    shadow: '#24144D',
    fog: '#BD4285',
    water: '#8C42E6',
    waterFoam: '#75F7FF',
    cloudShadow: '#140B30',
    cloudShadowOpacity: 0.14,
    starOpacity: 0.85,
    emissiveBoost: 0.95,
  },
  Night: {
    zenith: '#050514',
    horizon: '#1B164A',
    ambient: '#3A347D',
    sun: '#5CF2FF',
    shadow: '#0D0B2B',
    fog: '#161240',
    water: '#1F2C7A',
    waterFoam: '#FF6EE6',
    cloudShadow: '#03030D',
    cloudShadowOpacity: 0.1,
    starOpacity: 1.0,
    emissiveBoost: 1.0,
  },
});

export const SKIES: Readonly<Record<string, SkyPalette>> = Object.freeze({
  village_sky: VILLAGE_SKY,
  nature_sky: NATURE_SKY,
  bell_sky: BELL_SKY,
  industrial_sky: INDUSTRIAL_SKY,
  sewer_sky: SEWER_SKY,
  lava_sky: LAVA_SKY,
  graveyard_sky: GRAVEYARD_SKY,
  zu_sky: ZU_SKY,
  observatory_sky: OBSERVATORY_SKY,
  clock_sky: CLOCK_SKY,
  memory_sky: MEMORY_SKY,

  // Biome-id aliases for convenient lookup
  village: VILLAGE_SKY,
  nature: NATURE_SKY,
  bell: BELL_SKY,
  industrial: INDUSTRIAL_SKY,
  sewer: SEWER_SKY,
  lava: LAVA_SKY,
  graveyard: GRAVEYARD_SKY,
  zu: ZU_SKY,
  memory: MEMORY_SKY,
});

export function getSkyPalette(skyId: string): SkyPalette {
  return SKIES[skyId] ?? VILLAGE_SKY;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const value = parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(r: number, g: number, b: number): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return (
    '#' +
    cr.toString(16).padStart(2, '0') +
    cg.toString(16).padStart(2, '0') +
    cb.toString(16).padStart(2, '0')
  ).toUpperCase();
}

export function lerpHexColor(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex(ar + (br - ar) * clamped, ag + (bg - ag) * clamped, ab + (bb - ab) * clamped);
}

export function lerpSkyPhaseColors(
  a: SkyPhaseColors,
  b: SkyPhaseColors,
  t: number,
): SkyPhaseColors {
  const c = Math.max(0, Math.min(1, t));
  return {
    zenith: lerpHexColor(a.zenith, b.zenith, c),
    horizon: lerpHexColor(a.horizon, b.horizon, c),
    ambient: lerpHexColor(a.ambient, b.ambient, c),
    sun: lerpHexColor(a.sun, b.sun, c),
    shadow: lerpHexColor(a.shadow, b.shadow, c),
    fog: lerpHexColor(a.fog, b.fog, c),
    water: lerpHexColor(a.water, b.water, c),
    waterFoam: lerpHexColor(a.waterFoam, b.waterFoam, c),
    cloudShadow: lerpHexColor(a.cloudShadow, b.cloudShadow, c),
    cloudShadowOpacity: a.cloudShadowOpacity + (b.cloudShadowOpacity - a.cloudShadowOpacity) * c,
    starOpacity: a.starOpacity + (b.starOpacity - a.starOpacity) * c,
    emissiveBoost: a.emissiveBoost + (b.emissiveBoost - a.emissiveBoost) * c,
  };
}

/**
 * Smoothly blends Dawn / Day / Dusk / Night colors across a 0..1 dayFraction
 * aligned with FEZ's DAY_PHASE_FRACTIONS (0.0 = midnight, 0.25 = 6am, 0.5 = noon, 0.75 = 6pm).
 */
export function sampleSkyColors(skyId: string, dayFraction: number): SkyPhaseColors {
  const pal = getSkyPalette(skyId);
  const f = ((dayFraction % 1) + 1) % 1;

  // Anchors:
  // 0.00..0.125 -> Night
  // 0.125..0.22 -> Night -> Dawn
  // 0.22..0.32  -> Dawn -> Day
  // 0.32..0.72  -> Day
  // 0.72..0.82  -> Day -> Dusk
  // 0.82..0.92  -> Dusk -> Night
  // 0.92..1.00  -> Night
  if (f < 0.125) return pal.Night;
  if (f < 0.22) return lerpSkyPhaseColors(pal.Night, pal.Dawn, (f - 0.125) / 0.095);
  if (f < 0.32) return lerpSkyPhaseColors(pal.Dawn, pal.Day, (f - 0.22) / 0.1);
  if (f < 0.72) return pal.Day;
  if (f < 0.82) return lerpSkyPhaseColors(pal.Day, pal.Dusk, (f - 0.72) / 0.1);
  if (f < 0.92) return lerpSkyPhaseColors(pal.Dusk, pal.Night, (f - 0.82) / 0.1);
  return pal.Night;
}
