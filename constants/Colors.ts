import { theme } from './theme';

const tintColorDark = theme.mint;

export default {
  light: {
    text: theme.text,
    background: theme.bg,
    tint: tintColorDark,
    tabIconDefault: theme.quiet,
    tabIconSelected: tintColorDark,
  },
  dark: {
    text: theme.text,
    background: theme.bg,
    tint: tintColorDark,
    tabIconDefault: theme.quiet,
    tabIconSelected: tintColorDark,
  },
};