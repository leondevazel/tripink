import { useLocalSearchParams, useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { KakaoButton } from '@/components/KakaoButton';
import { Text } from '@/components/Text';
import { currentAccount, finishLogin, openKakaoLogin, waitingTrip } from '@/lib/account';
import { ApiError, paper } from '@/lib/api';
import { bringTrips, startSaving } from '@/lib/sync';
import { findTrip, isMine } from '@/lib/trips';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

// 카카오에서 로그인하면 서버가 travelmap://login?ticket=... 으로 이 화면을 다시 연다
export default function Login() {
  const { INK } = useColors();
  const styles = useStyles();
  const router = useRouter();
  const { trip, ticket, error } = useLocalSearchParams<{ trip?: string; ticket?: string; error?: string }>();
  const used = useRef('');
  const [problem, setProblem] = useState('');
  const working = Boolean(ticket) && !problem;

  useEffect(() => {
    if (!ticket || used.current === ticket) return;
    used.current = ticket;
    enter(ticket).catch((e) => setProblem(e instanceof ApiError ? e.message : t.login.failed));

    async function enter(ticket: string) {
      const tripId = await finishLogin(ticket);
      // 못 가져와도 로그인은 된 것이고, 첫 화면이 다시 가져온다
      await bringTrips().catch(() => {});
      router.dismissTo('/');
      const waiting = tripId && findTrip(tripId);
      if (waiting && isMine(waiting, currentAccount())) {
        startSaving(waiting.id);
        router.push({ pathname: '/trip/[id]', params: { id: waiting.id } });
      }
    }
  }, [ticket, router]);

  function open() {
    setProblem('');
    // 카카오에 갔다 온 뒤에는 주소에 여행이 없어서 적어 둔 것을 본다
    openKakaoLogin(ticket || error ? waitingTrip() : trip).catch(() => setProblem(t.login.noBrowser));
  }

  if (working) {
    return (
      <View style={styles.wait}>
        <ActivityIndicator size="large" color={INK} />
        <Text style={styles.waitText}>{t.login.loading}</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <IconButton icon="back" label={t.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={styles.title}>
          {t.logIn}
        </Text>
        <Text style={styles.text}>{t.login.text}</Text>
        <Text style={styles.sent}>{t.login.sent}</Text>
        {t.login.items.map((item) => (
          <Text key={item} style={styles.item}>
            {item}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        {(problem || error) && (
          <Text accessibilityLiveRegion="polite" style={styles.problem}>
            {problem || t.login.cancelled}
          </Text>
        )}
        <KakaoButton onPress={open} />
        <View>
          <Text style={styles.agree}>{t.login.agree}</Text>
          <View style={styles.links}>
            <Text accessibilityRole="link" onPress={() => openBrowserAsync(paper('terms'))} style={styles.link}>
              {t.settings.terms}
            </Text>
            <Text accessibilityRole="link" onPress={() => openBrowserAsync(paper('privacy'))} style={styles.link}>
              {t.settings.privacy}
            </Text>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, DANGER }) => ({
  screen: { flex: 1, backgroundColor: PAPER },
  body: { paddingHorizontal: 24, paddingBottom: 24 },
  title: { marginTop: 8, fontSize: 32, lineHeight: 43, fontWeight: '700', letterSpacing: -0.8, color: INK },
  text: { marginTop: 12, fontSize: 16, lineHeight: 25, color: SUB },
  sent: { marginTop: 32, marginBottom: 6, fontSize: 15, lineHeight: 22, color: SUB },
  item: { paddingVertical: 5, fontSize: 17, lineHeight: 25, fontWeight: '500', color: INK },
  footer: { paddingHorizontal: 20, paddingBottom: 12, gap: 14 },
  agree: { textAlign: 'center', fontSize: 14, lineHeight: 22, color: SUB },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 20 },
  link: { paddingVertical: 13, fontSize: 14, lineHeight: 22, fontWeight: '500', color: INK, textDecorationLine: 'underline' },
  problem: { textAlign: 'center', fontSize: 15, lineHeight: 22, color: DANGER },
  wait: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, backgroundColor: PAPER },
  waitText: { fontSize: 17, lineHeight: 25, fontWeight: '500', color: INK },
}));
