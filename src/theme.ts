/** Colors and fonts of the app. Want to change the look? Change it here. */
export const palette = {
  coral: '#F2896F',
  pink: '#F59AAE',
  butter: '#F6CF74',
  pool: '#5FB8DE',
  mint: '#7CCBA2',
} as const;

/**
 * Dayane's version: white background, warm spring colors (coral, pink melon, butter, pool blue, mint)
 * only on the highlights. No cream and no beige anywhere.
 */
export const colors = {
  background: '#FFFFFF', // behind everything
  surface: '#FFF4F6', // lists and fields (a very light pink)
  bar: '#FFFFFF', // bottom bar and panels that slide up
  grape: palette.coral, // big summary cards (the text on them is white)
  dusk: '#E3F3FB', // tips and the income card (a very light pool blue)
  tint: '#FFE6EC', // small squares behind icons (a light pink)
  accent: palette.coral, // buttons and what is selected
  ice: '#2F96CC', // positive values and highlights (pool blue, dark enough to read on white)
  text: '#2E2226', // almost black
  muted: '#8C6F73', // smaller text
  mutedOnGrape: '#FFF4F0', // smaller text over the coral cards
  onHero: '#FFFFFF', // text and bars over the coral cards
  negative: '#E0567A', // money missing (pink melon, dark enough to read)
  line: '#F4E4E6',
  border: '#F0D9DD',
  dark: '#2E2226', // text over colored buttons
} as const;

/** Colors a card can have. Text color chosen so it is readable on each one. */
export const cardColors = [
  { background: palette.pool, text: colors.dark, icon: colors.dark, name: 'Azul piscina' },
  { background: palette.coral, text: colors.dark, icon: colors.dark, name: 'Coral' },
  { background: palette.pink, text: colors.dark, icon: colors.dark, name: 'Rosa melancia' },
  { background: palette.butter, text: colors.dark, icon: colors.dark, name: 'Amarelo manteiga' },
  { background: palette.mint, text: colors.dark, icon: colors.dark, name: 'Verde menta' },
] as const;

export function cardColor(index: number) {
  return cardColors[index] ?? cardColors[1];
}

/** Fonts saved inside the app (app.json → expo-font). The name is the file name. */
export const fonts = {
  title: 'Fraunces-SemiBold',
  regular: 'DMSans-Regular',
  semibold: 'DMSans-SemiBold',
  bold: 'DMSans-Bold',
} as const;
