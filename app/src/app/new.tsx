import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { AccessScreen } from '@/components/AccessScreen';
import { DateScreen } from '@/components/DateScreen';
import { SearchScreen } from '@/components/SearchScreen';
import { useAccount } from '@/lib/account';
import { dayOf, formatSpan, fromKey, pickDay, type Range, toKey } from '@/lib/days';
import { located } from '@/lib/photos';
import { startSaving } from '@/lib/sync';
import { saveTrip, type Trip } from '@/lib/trips';
import { type Found, usePhotoSearch } from '@/lib/usePhotoSearch';
import { t } from '@/lib/words';

// 사진첩에서 찾은 여행을 고르면 그 날짜와 도시를 들고 돌아온다
type Params = { plan?: string; start?: string; end?: string; city?: string };

export default function NewTrip() {
  const params = useLocalSearchParams<Params>();
  return <NewTripForm key={`${params.start} ${params.end}`} {...params} />;
}

function NewTripForm({ plan: forPlan, start: foundStart, end: foundEnd, city }: Params) {
  const router = useRouter();
  const account = useAccount();
  const planning = forPlan !== undefined;
  const picked = foundStart && foundEnd ? { start: fromKey(foundStart), end: fromKey(foundEnd) } : null;
  const [range, setRange] = useState<Range | null>(picked);
  const [empty, setEmpty] = useState<Found | null>(null);
  const { start, end } = range ?? { start: new Date(), end: new Date() };
  const search = usePhotoSearch(start, end, finish);

  function make(rest: Pick<Trip, 'photos' | 'limited' | 'total' | 'stops'>) {
    const id = Date.now().toString(36);
    // 찾은 날짜를 하루 이틀 고쳐도 같은 도시다
    const there = city && picked && start <= picked.end && end >= picked.start;
    const title = t.pick.tripName(there ? city : undefined, start, dayOf(end, start));
    saveTrip({ id, title, start: toKey(start), end: toKey(end), ...rest });
    return id;
  }

  function finish(found: Found) {
    if (located(found.photos).length === 0) setEmpty(found);
    else router.replace({ pathname: '/trip/[id]', params: { id: make(found) } });
  }

  // 계획은 서버에 저장하면서 세운다. 로그인하지 않았으면 로그인부터 하고 이 여행으로 돌아온다
  function plan() {
    const id = make({ photos: [], stops: [], limited: false });
    if (account?.token) {
      startSaving(id);
      router.replace({ pathname: '/trip/[id]', params: { id } });
    } else {
      router.replace({ pathname: '/login', params: { trip: id } });
    }
  }

  const find = () => router.push('/find');

  if (search.step === 'access') {
    return (
      <AccessScreen what={t.access.period(formatSpan(start, end))} onContinue={search.ask} onBack={search.stop} />
    );
  }
  if (search.step === 'search') {
    return <SearchScreen start={start} days={dayOf(end, start)} progress={search.progress} onStop={search.stop} />;
  }
  return (
    <DateScreen
      range={range}
      planning={planning}
      notice={empty && noticeFor(empty, search.ask)}
      onPick={(day) => {
        setEmpty(null);
        setRange(pickDay(range, day));
      }}
      onSearch={planning ? plan : search.open}
      onFind={planning ? undefined : find}
      onBack={() => router.back()}
    />
  );
}

function noticeFor({ total, limited }: Found, addPhotos: () => void) {
  const onAdd = limited ? addPhotos : undefined;
  if (total > 0) return { title: t.pick.noLocation(total), text: t.pick.turnOnLocation, onAdd };
  return { title: t.pick.noPhotos, text: limited ? t.pick.limited : t.pick.otherDates, onAdd };
}
