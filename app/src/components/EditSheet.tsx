import { useState } from 'react';
import { type KeyboardTypeOptions, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SHADE } from '@/components/BottomSheet';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { FONT } from '@/lib/theme';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Props = {
  title: string;
  value: string;
  button?: string;
  hint?: string;
  maxLength: number;
  keyboard?: KeyboardTypeOptions;
  // 비워 두면 지우는 칸인지
  canClear?: boolean;
  // 저장할 모양으로 다듬는다. 쓸 수 없는 값이면 null
  read?: (text: string) => string | null;
  suggestions?: { name: string; detail: string }[];
  onDone: (value: string) => void;
  onClose: () => void;
};

// 글자 하나를 고치는 칸. 키보드에 가려지지 않게 화면 위쪽에 둔다
export function EditSheet(props: Props) {
  const styles = useStyles();
  const { title, value, button = t.save, hint, maxLength, keyboard, canClear, read, suggestions = [], onDone, onClose } = props;
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(value);
  const typed = text.trim();
  const ready = typed ? (read ? read(typed) : typed) : canClear ? '' : null;

  const finish = () => ready !== null && onDone(ready);

  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.close} onPress={onClose} style={styles.shade} />
      <View style={[styles.sheet, { paddingTop: insets.top + 24 }]}>
        <Text style={styles.title}>{title}</Text>
        {hint && <Text style={styles.hint}>{hint}</Text>}
        <TextInput
          autoFocus
          selectTextOnFocus
          accessibilityLabel={title}
          maxLength={maxLength}
          keyboardType={keyboard}
          value={text}
          onChangeText={setText}
          returnKeyType="done"
          onSubmitEditing={finish}
          style={styles.input}
        />
        {suggestions.length > 0 && (
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            style={styles.suggestions}
            contentContainerStyle={styles.chips}>
            {suggestions.map(({ name, detail }) => (
              <Pressable
                key={name + detail}
                accessibilityRole="button"
                onPress={() => setText(name)}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
                <Text style={styles.chipName}>{name}</Text>
                <Text style={styles.chipDetail}>{detail}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        <WideButton label={button} disabled={ready === null} onPress={finish} />
      </View>
    </Modal>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, SOFT, LAND }) => ({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: SHADE },
  sheet: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 14,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    backgroundColor: PAPER,
  },
  title: { marginLeft: 4, fontSize: 22, lineHeight: 31, letterSpacing: -0.4, fontWeight: '700', color: INK },
  hint: { marginTop: -10, marginLeft: 4, fontSize: 14, lineHeight: 21, color: SUB },
  input: {
    height: 56,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: LAND,
    fontFamily: FONT,
    fontSize: 17,
    color: INK,
  },
  suggestions: { flexGrow: 0, marginHorizontal: -20 },
  chips: { gap: 8, paddingHorizontal: 20 },
  chip: { minHeight: 52, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: SOFT },
  pressed: { opacity: 0.6 },
  chipName: { fontSize: 15, lineHeight: 21, fontWeight: '500', color: INK },
  chipDetail: { fontSize: 12, lineHeight: 17, color: SUB },
}));
