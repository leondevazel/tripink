import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Calendar } from '@/components/Calendar';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { dayOf, formatDate, type Range } from '@/lib/days';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Props = {
  range: Range | null;
  planning: boolean;
  notice: { title: string; text: string; onAdd?: () => void } | null;
  onPick: (day: Date) => void;
  onSearch: () => void;
  onFind?: () => void;
  onBack: () => void;
};

export function DateScreen({ range, planning, notice, onPick, onSearch, onFind, onBack }: Props) {
  const { WAITING, dayColor } = useColors();
  const styles = useStyles();
  const days = range ? dayOf(range.end, range.start) : 0;

  return (
    <SafeAreaView style={styles.screen}>
      <IconButton icon="back" label={t.back} onPress={onBack} />
      <Text accessibilityRole="header" style={styles.title}>
        {planning ? t.pick.planTitle : t.pick.title}
      </Text>

      <View style={styles.trip}>
        <View style={[styles.track, days > 1 && { backgroundColor: dayColor(1) }]} />
        <Station label={t.pick.start} date={range?.start} color={range ? dayColor(1) : WAITING} />
        <Station label={t.pick.end} date={range?.end} color={days > 1 ? dayColor(days) : WAITING} single={days === 1} />
      </View>

      <Calendar range={range} planning={planning} onPick={onPick} />

      <View style={styles.footer}>
        {notice && (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>{notice.title}</Text>
            <Text style={styles.noticeText}>{notice.text}</Text>
            {notice.onAdd && (
              <Text accessibilityRole="button" onPress={notice.onAdd} style={styles.noticeAction}>
                {t.addPhotos}
              </Text>
            )}
          </View>
        )}
        {(!range || notice) && onFind && (
          <View style={styles.find}>
            <WideButton quiet label={t.pick.forgot} onPress={onFind} />
          </View>
        )}
        <WideButton label={range ? t.next : t.pick.first} disabled={!range} onPress={onSearch} />
      </View>
    </SafeAreaView>
  );
}

function Station({ label, date, color, single }: { label: string; date?: Date; color: string; single?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.station}>
      <View style={[styles.ring, { borderColor: color }]} />
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.date, (!date || single) && styles.waiting]}>
        {single ? t.dates.length(1) : date ? formatDate(date) : t.pick.empty}
      </Text>
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, LAND }) => ({
  screen: { flex: 1, backgroundColor: PAPER },
  title: { marginTop: 4, marginHorizontal: 24, fontSize: 28, lineHeight: 38, fontWeight: '700', letterSpacing: -0.7, color: INK },
  trip: { flexDirection: 'row', marginTop: 20, marginBottom: 20, marginHorizontal: 24 },
  track: { position: 'absolute', left: 14, width: '50%', top: 10, height: 8, backgroundColor: LAND },
  station: { width: '50%' },
  ring: { width: 28, height: 28, borderRadius: 14, borderWidth: 6, backgroundColor: PAPER },
  label: { marginTop: 8, fontSize: 13, lineHeight: 18, color: SUB },
  date: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: INK },
  waiting: { fontWeight: '400', color: SUB },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, backgroundColor: PAPER },
  find: { marginBottom: 10 },
  notice: { marginBottom: 14, padding: 16, borderRadius: 16, backgroundColor: LAND },
  noticeTitle: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: INK },
  noticeText: { marginTop: 2, fontSize: 14, lineHeight: 21, color: SUB },
  noticeAction: { alignSelf: 'flex-start', paddingTop: 12, fontSize: 15, lineHeight: 22, fontWeight: '700', color: INK, textDecorationLine: 'underline' },
}));
