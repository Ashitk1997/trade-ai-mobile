import { theme } from './theme';

const tintColorDark = theme.mint;

/** Legacy Expo template helper — defaults to dark evergreen boot palette. */
export default {
  light: {
    text: '#141a17',
    background: '#eff3f0',
    tint: '#2d9b6e',
    tabIconDefault: '#7a8780',
    tabIconSelected: '#2d9b6e',
  },
  dark: {
    text: tintColorDark,
    background: theme.bg,
    tint: tintColorDark,
    tabIconDefault: theme.quiet,
    tabIconSelected: tintColorDark,
  },
};