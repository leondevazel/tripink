import { FlatList, Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { dayOf, formatDate, type Range, startOfDay, toKey } from '@/lib/days';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

const MONTHS = 120;
const AHEAD = 24;
const CELL = 54;
const NAME = 40;
const SPACE = 20;

type Props = { range: Range | null; planning?: boolean; onPick: (day: Date) => void };

// 고른 기간이 하루마다 색이 바뀌는 노선으로 이어진다. 이 색은 지도에서도 같은 날을 뜻한다
export function Calendar({ range, planning = false, onPick }: Props) {
  const styles = useStyles();
  const today = startOfDay(new Date());
  // 다녀온 여행은 이번 달에서 위로, 계획은 아래로 이어진다. 이미 떠난 여행도 계획할 수 있게 지난달부터 보여준다
  const months = Array.from(
    { length: planning ? AHEAD : MONTHS },
    (_, i) => new Date(today.getFullYear(), today.getMonth() + (planning ? i - 1 : -i), 1)
  );
  const offsets = months.reduce((sums, month) => [...sums, sums[sums.length - 1] + heightOf(month)], [0]);
  // 날짜를 고르고 돌아왔을 때 그 달부터 보여준다
  const shown = toKey((planning ? range?.start : range?.end) ?? today).slice(0, 7);
  const picked = months.findIndex((month) => toKey(month).startsWith(shown));

  return (
    <View style={styles.calendar}>
      <View style={styles.week}>
        {t.dates.week.map((name) => (
          <Text key={name} style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      <FlatList
        inverted={!planning}
        data={months}
        keyExtractor={toKey}
        getItemLayout={(_, index) => ({ index, offset: offsets[index], length: heightOf(months[index]) })}
        initialScrollIndex={Math.max(picked, 0)}
        initialNumToRender={2}
        windowSize={5}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => <Month first={item} today={today} range={range} planning={planning} onPick={onPick} />}
      />
    </View>
  );
}

const daysIn = (month: Date) => new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
const heightOf = (month: Date) => SPACE + NAME + Math.ceil((month.getDay() + daysIn(month)) / 7) * CELL;

function Month({ first, today, range, planning, onPick }: { first: Date; today: Date } & Props) {
  const styles = useStyles();
  const [year, month] = [first.getFullYear(), first.getMonth()];
  const length = range ? dayOf(range.end, range.start) : 0;

  return (
    <View style={styles.month}>
      <Text accessibilityRole="header" style={styles.monthName}>
        {t.dates.month(first)}
      </Text>
      <View style={styles.days}>
        {Array.from({ length: first.getDay() }, (_, i) => (
          <View key={`blank${i}`} style={styles.cell} />
        ))}
        {Array.from({ length: daysIn(first) }, (_, i) => {
          const date = new Date(year, month, i + 1);
          const day = range ? dayOf(date, range.start) : 0;
          return (
            <Day
              key={i}
              date={date}
              day={day >= 1 && day <= length ? day : null}
              length={length}
              future={!planning && date > today}
              today={date.getTime() === today.getTime()}
              onPress={() => onPick(date)}
            />
          );
        })}
      </View>
    </View>
  );
}

type DayProps = {
  date: Date;
  day: number | null;
  length: number;
  future: boolean;
  today: boolean;
  onPress: () => void;
};

function Day({ date, day, length, future, today, onPress }: DayProps) {
  const { dayColor } = useColors();
  const styles = useStyles();
  const end = day === 1 || day === length;
  const name = length === 1 ? t.dates.length(1) : day === 1 ? t.pick.start : day === length ? t.pick.end : t.day(day ?? 1);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={day ? `${formatDate(date)}, ${name}` : formatDate(date)}
      accessibilityState={{ selected: day !== null, disabled: future }}
      disabled={future}
      onPress={onPress}
      style={styles.cell}>
      {day !== null && day > 1 && <View style={[styles.track, styles.before, { backgroundColor: dayColor(day - 1) }]} />}
      {day !== null && day < length && <View style={[styles.track, styles.after, { backgroundColor: dayColor(day) }]} />}
      <View style={[styles.station, day !== null && (end ? styles.end : styles.middle), day !== null && { borderColor: dayColor(day) }]}>
        <Text style={[styles.number, future && styles.future, day !== null && styles.picked]}>{date.getDate()}</Text>
      </View>
      {today && day === null && <View style={styles.today} />}
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, WAITING }) => ({
  calendar: { flex: 1 },
  week: { flexDirection: 'row', paddingHorizontal: 12, paddingBottom: 4 },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', fontSize: 13, lineHeight: 18, color: SUB },
  month: { paddingHorizontal: 12, paddingTop: SPACE },
  monthName: { height: NAME, marginLeft: 12, fontSize: 18, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3, color: INK },
  days: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: CELL, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', top: 23, height: 8, width: '51%' },
  before: { left: 0 },
  after: { right: 0 },
  station: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  end: { borderWidth: 5, backgroundColor: PAPER },
  middle: { width: 34, height: 34, borderWidth: 3, backgroundColor: PAPER },
  number: { fontSize: 16, lineHeight: 22, color: INK },
  picked: { fontWeight: '700' },
  future: { color: WAITING },
  today: { position: 'absolute', bottom: 7, width: 5, height: 5, borderRadius: 3, backgroundColor: INK },
}));
