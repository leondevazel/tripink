import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';

import { FONT } from '@/lib/theme';

export const Text = ({ style, ...props }: TextProps) => (
  <NativeText maxFontSizeMultiplier={1.3} {...props} style={[styles.text, style]} />
);

const styles = StyleSheet.create({
  text: { fontFamily: FONT, includeFontPadding: false },
});
