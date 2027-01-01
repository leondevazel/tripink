import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { MenuRow } from '@/components/MenuRow';
import { Text } from '@/components/Text';
import { signOut, useAccount } from '@/lib/account';
import { ApiError, hasServer, paper } from '@/lib/api';
import { changeSettings, useSettings } from '@/lib/settings';
import { deleteAccount, stopAll } from '@/lib/sync';
import { themed } from '@/lib/useTheme';
import { lang, t } from '@/lib/words';

export default function Settings() {
  const styles = useStyles();
  const router = useRouter();
  const account = useAccount();
  const { look } = useSettings();
  const [deleting, setDeleting] = useState(false);

  const sources = [
    { name: 'OpenStreetMap', text: t.settings.osm, url: 'https://www.openstreetmap.org/copyright' },
    { name: 'OpenMapTiles', text: t.settings.tiles, url: 'https://openmaptiles.org/' },
    { name: 'OpenFreeMap', text: t.settings.maps, url: 'https://openfreemap.org/' },
    { name: 'GeoNames', text: t.settings.cities, url: 'https://www.geonames.org/' },
    { name: 'Wikidata', text: t.settings.places, url: 'https://www.wikidata.org/' },
    { name: 'IBM Plex Sans KR', text: t.settings.font, url: 'https://github.com/IBM/plex' },
  ];

  function confirmSignOut() {
    Alert.alert(t.settings.logOutAsk, t.settings.logOutText, [
      { text: t.cancel },
      { text: t.settings.logOut, onPress: () => stopAll().then(signOut) },
    ]);
  }

  function confirmDelete() {
    Alert.alert(t.settings.removeAsk, t.settings.removeText, [
      { text: t.cancel },
      { text: t.settings.removeAccount, style: 'destructive', onPress: remove },
    ]);
  }

  async function remove() {
    setDeleting(true);
    try {
      await deleteAccount();
      Alert.alert(t.settings.removed);
    } catch (error) {
      Alert.alert(t.settings.removeFailed, error instanceof ApiError ? error.message : t.tryLater);
    }
    setDeleting(false);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <IconButton icon="back" label={t.back} onPress={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={styles.title}>
          {t.home.settings}
        </Text>

        {hasServer && (
          <>
            <Text style={styles.heading}>{t.settings.account}</Text>
            {account?.token ? (
              <>
                <MenuRow label={account.nickname} hint={t.settings.kakaoAccount} />
                <MenuRow label={t.settings.logOut} onPress={confirmSignOut} />
                {deleting ? (
                  <MenuRow label={t.settings.removing} />
                ) : (
                  <MenuRow danger label={t.settings.removeAccount} onPress={confirmDelete} />
                )}
              </>
            ) : (
              <MenuRow label={t.logIn} hint={t.settings.loggedOut} onPress={() => router.push('/login')} />
            )}
          </>
        )}
        <Text style={styles.note}>{hasServer ? t.settings.onlyHere : t.settings.allHere}</Text>

        <Text style={styles.heading}>{t.settings.language}</Text>
        <Choices
          chosen={lang}
          choices={[
            ['ko', '한국어'],
            ['en', 'English'],
          ]}
          onChoose={(lang) => changeSettings({ lang })}
        />

        <Text style={styles.heading}>{t.settings.look}</Text>
        <Choices
          chosen={look}
          choices={[
            [undefined, t.settings.auto],
            ['light', t.settings.light],
            ['dark', t.settings.dark],
          ]}
          onChoose={(look) => changeSettings({ look })}
        />

        {hasServer && (
          <>
            <Text style={styles.heading}>{t.settings.legal}</Text>
            <MenuRow label={t.settings.terms} onPress={() => openBrowserAsync(paper('terms'))} />
            <MenuRow label={t.settings.privacy} onPress={() => openBrowserAsync(paper('privacy'))} />
          </>
        )}

        <Text style={styles.heading}>{t.settings.sources}</Text>
        {sources.map(({ name, text, url }) => (
          <MenuRow key={name} label={name} hint={text} onPress={() => Linking.openURL(url)} />
        ))}
        <Text style={styles.version}>{t.settings.version(Constants.expoConfig?.version)}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

type ChoicesProps<T extends string | undefined> = { chosen: T; choices: [value: T, label: string][]; onChoose: (value: T) => void };

function Choices<T extends string | undefined>({ chosen, choices, onChoose }: ChoicesProps<T>) {
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" style={styles.choices}>
      {choices.map(([value, label]) => (
        <Pressable
          key={label}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === chosen }}
          onPress={() => onChoose(value)}
          style={({ pressed }) => [styles.choice, value === chosen && styles.chosen, pressed && styles.pressed]}>
          <Text style={[styles.choiceText, value === chosen && styles.chosenText]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, SOFT }) => ({
  screen: { flex: 1, backgroundColor: PAPER },
  body: { paddingBottom: 40 },
  title: { marginTop: 4, marginHorizontal: 24, fontSize: 32, lineHeight: 44, fontWeight: '700', letterSpacing: -0.8, color: INK },
  heading: { marginTop: 32, marginBottom: 4, marginHorizontal: 24, fontSize: 15, lineHeight: 22, fontWeight: '700', color: SUB },
  note: { marginTop: 4, marginHorizontal: 24, fontSize: 14, lineHeight: 21, color: SUB },
  choices: { flexDirection: 'row', marginTop: 6, marginHorizontal: 20, padding: 4, borderRadius: 16, backgroundColor: SOFT },
  choice: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderRadius: 12 },
  chosen: { backgroundColor: INK },
  pressed: { opacity: 0.6 },
  choiceText: { textAlign: 'center', fontSize: 15, lineHeight: 21, fontWeight: '500', color: INK },
  chosenText: { fontWeight: '700', color: PAPER },
  version: { marginTop: 32, marginHorizontal: 24, fontSize: 14, lineHeight: 20, color: SUB },
}));
