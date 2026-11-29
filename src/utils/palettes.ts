import type { ColorPaletteId } from '../types';

export interface PaletteDefinition {
  id: ColorPaletteId;
  badge: string;
  name: string;
  subtitle: string;
  swatches: [string, string, string, string];
}

export const COLOR_PALETTES: PaletteDefinition[] = [
  {
    id: 'indigo',
    badge: '0',
    name: 'Academic Indigo',
    subtitle: 'Default akademiai palette · #1F3264 · #3D67EA',
    swatches: ['#1F3264', '#3D67EA', '#0F9F6E', '#F4F7FB'],
  },
  {
    id: 'crimson',
    badge: '1',
    name: 'Crimson Velvet',
    subtitle: '#541414 · #F36363 · #EF8182 · #D0D0C8',
    swatches: ['#541414', '#F36363', '#EF8182', '#D0D0C8'],
  },
  {
    id: 'maritime',
    badge: '2',
    name: 'Maritime Coral',
    subtitle: '#EE2835 · #ED8171 · #04529D · #3A6963',
    swatches: ['#04529D', '#3A6963', '#ED8171', '#EE2835'],
  },
  {
    id: 'midnight',
    badge: '3',
    name: 'Cyber Midnight',
    subtitle: '#F61C24 · #41D2EF · #03020C · #1D2180',
    swatches: ['#03020C', '#1D2180', '#41D2EF', '#F61C24'],
  },
  {
    id: 'botanical',
    badge: '4',
    name: 'Botanical Forest',
    subtitle: '#EBEBDC · #28694B · #6E6E73 · #FF5F2D',
    swatches: ['#28694B', '#FF5F2D', '#6E6E73', '#EBEBDC'],
  },
];

export function getPaletteById(id: ColorPaletteId): PaletteDefinition {
  return COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0];
}
