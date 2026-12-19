import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/** Shared touch targets so label text does not sit on the border (especially on Android). */
export const buttonLayout = {
  primary: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    minHeight: 40,
    borderRadius: 999,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  small: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    minHeight: 38,
    borderRadius: 10,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
} satisfies Record<string, ViewStyle>;

export function buttonLabelText(variant: keyof typeof buttonLayout, color: string): TextStyle {
  const sizes: Record<keyof typeof buttonLayout, { fontSize: number; lineHeight: number; fontWeight: TextStyle['fontWeight'] }> =
    {
      primary: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
      chip: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
      tab: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
      small: { fontSize: 11, lineHeight: 16, fontWeight: '700' },
    };
  return {
    color,
    textAlign: 'center',
    ...sizes[variant],
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : null),
  };
}