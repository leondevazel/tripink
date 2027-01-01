import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { hasServer } from '@/lib/api';
import { BRAND } from '@/lib/theme';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

// what은 어떤 사진을 확인하는지 알려 주는 첫 줄이다
export function AccessScreen({ what, onContinue, onBack }: { what: string; onContinue: () => void; onBack: () => void }) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView style={styles.scroll}>
        <Text accessibilityRole="header" style={styles.title}>
          {t.access.title}
        </Text>
        {[what, hasServer ? t.access.stays : t.access.neverSent, t.access.noGps].map((text) => (
          <View key={text} style={styles.point}>
            <View style={styles.ring} />
            <Text style={styles.text}>{text}</Text>
          </View>
        ))}
      </ScrollView>

      <Text style={styles.help}>{t.access.help}</Text>
      <View style={styles.buttons}>
        <WideButton label={t.access.ok} onPress={onContinue} />
        <WideButton label={t.cancel} quiet onPress={onBack} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = themed(({ PAPER, INK, SUB }) => ({
  screen: { flex: 1, paddingHorizontal: 20, paddingTop: 40, paddingBottom: 24, backgroundColor: PAPER },
  scroll: { flex: 1, marginHorizontal: 4 },
  title: { marginBottom: 32, fontSize: 30, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8, color: INK },
  point: { flexDirection: 'row', gap: 16, marginBottom: 22 },
  ring: { width: 22, height: 22, marginTop: 2, borderRadius: 11, borderWidth: 5, borderColor: BRAND },
  text: { flex: 1, fontSize: 17, lineHeight: 26, fontWeight: '500', color: INK },
  help: { marginVertical: 16, marginHorizontal: 4, fontSize: 15, lineHeight: 23, color: SUB },
  buttons: { gap: 10 },
}));
