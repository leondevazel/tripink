import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Alert, ScrollView, Share, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/IconButton';
import { MenuRow } from '@/components/MenuRow';
import { Text } from '@/components/Text';
import { Toggle } from '@/components/Toggle';
import { WideButton } from '@/components/WideButton';
import { api, API_URL, ApiError } from '@/lib/api';
import { hasOpenStop } from '@/lib/stops';
import { setVisibility } from '@/lib/sync';
import type { Trip } from '@/lib/trips';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

export function ShareSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { SUB } = useColors();
  const styles = useStyles();
  const router = useRouter();
  // 서버가 대답할 때까지는 누른 쪽으로 보여준다
  const [wanted, setWanted] = useState<boolean | null>(null);
  const link = `${API_URL}/t/${trip.shareCode}`;
  const open = trip.visibility !== 'private';
  const hidden = trip.stops?.filter((stop) => stop.isPrivate).length ?? 0;

  function send() {
    // 몇 번 보냈는지 세는 것뿐이라 실패해도 그냥 둔다
    api('POST', `/trips/${trip.serverId}/shared`).catch(() => {});
    Share.share({ message: link });
  }

  async function change(visible: boolean) {
    setWanted(visible);
    try {
      await setVisibility(trip.id, visible ? 'link' : 'private');
    } catch (error) {
      Alert.alert(t.sharing.failed, error instanceof ApiError ? error.message : t.tryLater);
    }
    setWanted(null);
  }

  return (
    <BottomSheet title={t.share} onClose={onClose}>
      <ScrollView>
        <MenuRow
          label={t.sharing.open}
          hint={open ? t.sharing.openHint : t.sharing.closedHint}
          right={<Toggle label={t.sharing.open} value={wanted ?? open} disabled={wanted !== null} onChange={change} />}
        />
        {open && (
          <View style={styles.body}>
            {/* 카톡에 링크를 붙였을 때 뜨는 그림을 그대로 보여준다 */}
            <View style={styles.preview}>
              <Image source={`${link}/cover.jpg`} contentFit="cover" transition={200} style={styles.cover} />
              <Text numberOfLines={1} style={styles.name}>
                {trip.title}
              </Text>
              <Text numberOfLines={1} style={styles.site}>
                {API_URL?.replace(/^https?:\/\//, '')}
              </Text>
            </View>
            {hidden > 0 && <Text style={styles.hidden}>{t.sharing.hidden(hidden)}</Text>}
            <View style={styles.row}>
              <View style={styles.look}>
                <WideButton quiet label={t.sharing.preview} onPress={() => openBrowserAsync(`${link}#mine`)} />
              </View>
              <View style={styles.send}>
                <WideButton label={t.sharing.send} onPress={send} />
              </View>
            </View>
          </View>
        )}
        {hasOpenStop(trip) && (
          <MenuRow
            label={t.sharing.poster}
            hint={t.sharing.posterHint}
            right={<Icon name="next" size={20} color={SUB} />}
            onPress={() => {
              onClose();
              router.push({ pathname: '/trip/[id]/poster', params: { id: trip.id } });
            }}
          />
        )}
      </ScrollView>
    </BottomSheet>
  );
}

const useStyles = themed(({ INK, SUB, SOFT, LAND }) => ({
  body: { paddingTop: 8, paddingBottom: 8, paddingHorizontal: 20 },
  preview: { paddingBottom: 14, borderRadius: 16, overflow: 'hidden', backgroundColor: LAND },
  cover: { width: '100%', aspectRatio: 1200 / 630, backgroundColor: SOFT },
  name: { marginTop: 12, marginHorizontal: 16, fontSize: 17, lineHeight: 24, fontWeight: '700', color: INK },
  site: { marginHorizontal: 16, fontSize: 14, lineHeight: 20, color: SUB },
  hidden: { marginTop: 12, marginHorizontal: 4, fontSize: 14, lineHeight: 21, color: SUB },
  row: { flexDirection: 'row', gap: 10, marginTop: 14 },
  look: { flex: 2 },
  send: { flex: 3 },
}));
