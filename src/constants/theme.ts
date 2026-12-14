/**
 * Flakey mobile design tokens: minimal black and white, with one electric
 * lime accent. The accent is a fill colour (dots, the active tab, "soon"
 * badges) with black on top, never text on white, so it stays legible.
 *
 * Type: Instrument Serif for display, Figtree for everything you read.
 */

const LIME = '#D4FF3A';

export const Colors = {
  light: {
    background: '#FFFFFF',
    card: '#FFFFFF',
    surface: '#F4F4F2',
    text: '#1A1A1A',
    textStrong: '#000000',
    textMuted: '#6E6E6E',
    border: '#E7E7E4',
    primary: '#000000',
    onPrimary: '#FFFFFF',
    accent: LIME,
    onAccent: '#000000',
    tabBar: '#000000',
    tabIcon: '#8C8C8C',
    danger: '#C8321E',
    success: '#2E7D4F',
  },
  dark: {
    background: '#000000',
    card: '#0C0C0C',
    surface: '#171717',
    text: '#EDEDED',
    textStrong: '#FFFFFF',
    textMuted: '#8F8F8F',
    border: '#242424',
    primary: '#FFFFFF',
    onPrimary: '#000000',
    accent: LIME,
    onAccent: '#000000',
    tabBar: '#161616',
    tabIcon: '#7A7A7A',
    danger: '#FF6B52',
    success: '#5BC48A',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

export const Fonts = {
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemiBold: 'Figtree_600SemiBold',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

/** Height of the floating tab bar plus its gap above the home indicator. */
export const TAB_BAR_HEIGHT = 64;
export const TAB_BAR_GAP = 12;
