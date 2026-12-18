/**
 * Colour themes ("backgrounds") the person can pick in Settings. Pure data, no React.
 * 'system' follows the phone's light / dark setting; every other key is a fixed look.
 */
const LIGHT = { dark: false, bg: '#F3F6FB', card: '#FFFFFF', text: '#14213D', dim: '#55607A', line: '#E2E8F2', accent: '#007AFF', soft: '#E5F0FF', water: '#1E9BE8', ok: '#1E9E4A', warn: '#B86E00', danger: '#D62F2F', chip: '#E8EDF6', track: '#DDE5F0' };
const DARK = { dark: true, bg: '#0B1220', card: '#16203A', text: '#F2F5FB', dim: '#A5B0C6', line: '#2A3656', accent: '#0A84FF', soft: '#1B2A4A', water: '#47B8FF', ok: '#3DD16F', warn: '#FFC247', danger: '#FF6B6B', chip: '#222F50', track: '#2A3656' };

export const THEMES = [
  { key: 'system', label: 'Match my phone', colors: null },
  { key: 'light', label: 'Light', colors: LIGHT },
  { key: 'dark', label: 'Dark', colors: DARK },
  { key: 'mint', label: 'Mint', colors: { ...LIGHT, bg: '#EAF7F0', line: '#D3EBDD', accent: '#0E9F6E', soft: '#D8F2E5', chip: '#DDF0E6', track: '#CBE6D6' } },
  { key: 'sand', label: 'Sand', colors: { ...LIGHT, bg: '#F8F1E7', card: '#FFFCF7', line: '#EBDFCD', accent: '#C2670A', soft: '#FBE9D0', chip: '#F1E6D4', track: '#E8DAC4' } },
  { key: 'lavender', label: 'Lavender', colors: { ...LIGHT, bg: '#F1EEFA', line: '#E0DAF2', accent: '#6D4AE0', soft: '#E6E0FA', chip: '#E7E2F6', track: '#D9D2EE' } },
  { key: 'rose', label: 'Rose', colors: { ...LIGHT, bg: '#FBEFF1', line: '#F0D9DE', accent: '#D6336C', soft: '#FADCE5', chip: '#F4E2E6', track: '#EBCFD6' } },
  { key: 'forest', label: 'Forest night', colors: { ...DARK, bg: '#0A1712', card: '#12261D', line: '#1F3D2F', accent: '#34C98A', soft: '#173828', chip: '#1B3328', track: '#1F3D2F' } },
  { key: 'amoled', label: 'Black', colors: { ...DARK, bg: '#000000', card: '#111111', line: '#222222', soft: '#16233A', chip: '#1A1A1A', track: '#262626' } },
];

export const DEFAULT_THEME = 'system';
export const isTheme = (k) => THEMES.some((t) => t.key === k);

/** The colours for a saved theme key; 'system' (or anything unknown) follows the phone's scheme ('dark' / 'light'). */
export function resolveTheme(key, scheme) {
  const found = THEMES.find((t) => t.key === key);
  if (found && found.colors) return found.colors;
  return scheme === 'dark' ? DARK : LIGHT;
}
