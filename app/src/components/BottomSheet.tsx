import { type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

export const SHADE = 'rgba(10, 18, 34, 0.45)';

type Props = { title?: string; onClose: () => void; children: ReactNode };

export function BottomSheet({ title, onClose, children }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.screen}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={onClose} style={styles.shade} />
        <Animated.View entering={SlideInDown.duration(260)} style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.grip} />
          {title && (
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
          )}
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const useStyles = themed(({ PAPER, INK, WAITING }) => ({
  screen: { flex: 1 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: SHADE },
  sheet: {
    marginTop: 'auto',
    maxHeight: '85%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: PAPER,
  },
  grip: { alignSelf: 'center', width: 40, height: 4, marginTop: 10, marginBottom: 10, borderRadius: 2, backgroundColor: WAITING },
  title: { marginTop: 6, marginBottom: 6, marginHorizontal: 24, fontSize: 22, lineHeight: 31, fontWeight: '700', letterSpacing: -0.4, color: INK },
}));
