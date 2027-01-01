import { FIRST_LABEL, FIRST_VIEW, loadMapStyle } from './mapStyle.js';
import { boundsOf, drawnPart, middleOf, pickCovers, plansOfDay, positionOf, routeOfDay } from './route.js';
import { DARK, LIGHT } from './theme.js';

const DAY_TIME = 900;
const MAX_TIME = 2700;
// 저장소가 준 사진 주소는 1시간 동안만 열린다
const PAGE_LIFE = 50 * 60 * 1000;
// 위쪽은 역 위에 뜨는 사진, 아래쪽은 종이가 올라온 만큼 비운다
const WHOLE = { padding: { top: 108, right: 60, bottom: 72, left: 60 }, maxZoom: 15 };
const PIN_GAP = 96;

const stops = JSON.parse(document.getElementById('stops').textContent);
const days = [...new Set(stops.map((stop) => stop.day))];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const opened = Date.now();
const night = matchMedia('(prefers-color-scheme: dark)');
const colors = night.matches ? DARK : LIGHT;
const { PAPER, dayColor, dayText } = colors;

const count = (name) => navigator.sendBeacon(`${location.pathname}/events/${name}`);
// 앱에서 미리 보러 온 주인과 다시 연 화면은 세지 않는다
if (location.hash === '#mine') history.replaceState(null, '', location.pathname);
else count('share_page_viewed');
function reopen() {
  history.replaceState(null, '', '#mine');
  location.reload();
}
night.addEventListener('change', reopen);
document.querySelector('.make a')?.addEventListener('click', () => count('install_clicked'));

const lines = days
  .flatMap((day) => [
    { day, planned: false, points: routeOfDay(stops, day, 12, 0) },
    ...plansOfDay(stops, day).map((points) => ({ day, planned: true, points })),
  ])
  .filter(({ points }) => points.length > 1);

const collect = (features) => ({ type: 'FeatureCollection', features });
const feature = (type, coordinates, properties) => ({ type: 'Feature', properties, geometry: { type, coordinates } });

const routeUpTo = (drawn) =>
  collect(
    lines
      .map(({ day, planned, points }, i) => ({ day, planned, points: drawnPart(points, drawn - i) }))
      .filter(({ points }) => points.length > 1)
      .reverse()
      .map(({ day, planned, points }) => feature('LineString', points, { day, planned, color: dayColor(day) }))
  );

const marks = collect(
  (days.length > 1 ? days : []).flatMap((day) => {
    const line = lines.find((l) => l.day === day);
    return line ? [feature('Point', middleOf(line.points), { day, color: dayColor(day), text: dayText(day) })] : [];
  })
);

const stations = collect(
  stops.map((stop) => feature('Point', positionOf(stop), { id: stop.id, day: stop.day, color: dayColor(stop.day) }))
);

async function drawMap() {
  const map = new maplibregl.Map({
    container: 'map',
    style: (await loadMapStyle(colors, document.documentElement.lang)).style,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    maxZoom: 18,
    ...(stops.length > 0
      ? { bounds: boundsOf(stops), fitBoundsOptions: WHOLE }
      : { bounds: FIRST_VIEW }),
  });
  map.touchZoomRotate.disableRotation();
  await map.once('load');

  const round = { 'line-cap': 'round', 'line-join': 'round' };
  map.addSource('route', { type: 'geojson', data: collect([]) });
  map.addLayer({ id: 'edge', type: 'line', source: 'route', layout: round, paint: { 'line-color': PAPER, 'line-width': 11 } }, FIRST_LABEL);
  map.addLayer({ id: 'line', type: 'line', source: 'route', filter: ['!', ['get', 'planned']], layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': 7 } }, FIRST_LABEL);
  map.addLayer({ id: 'plan', type: 'line', source: 'route', filter: ['get', 'planned'], layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': 6, 'line-dasharray': [0.01, 1.7] } }, FIRST_LABEL);
  await grow(map);
  addStations(map);
  return map;
}

// 첫째 날부터 노선이 차례로 그려진다
function grow(map) {
  const count = lines.length;
  const time = still ? 0 : Math.min(count * DAY_TIME, MAX_TIME);
  return new Promise((done) => {
    const from = performance.now();
    const step = (now) => {
      const share = time === 0 ? 1 : Math.min((now - from) / time, 1);
      map.getSource('route').setData(routeUpTo(share * count));
      if (share < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

function addStations(map) {
  const font = ['Noto Sans Bold'];
  map.addSource('marks', { type: 'geojson', data: marks });
  map.addLayer({ id: 'marks', type: 'circle', source: 'marks', paint: { 'circle-color': ['get', 'color'], 'circle-radius': 10, 'circle-stroke-color': PAPER, 'circle-stroke-width': 2 } });
  map.addSource('stations', { type: 'geojson', data: stations });
  map.addLayer({ id: 'stations', type: 'circle', source: 'stations', paint: { 'circle-color': PAPER, 'circle-radius': 6, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 4 } });
  if (!map.getStyle().glyphs) return;
  map.addLayer({
    id: 'numbers',
    type: 'symbol',
    source: 'marks',
    layout: { 'text-field': ['to-string', ['get', 'day']], 'text-font': font, 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true },
    paint: { 'text-color': ['get', 'text'] },
  });
}

// 앱의 지도처럼 서로 겹치지 않는 역에만 사진과 이름을 띄운다. 읽고 있는 곳은 꼭 보여준다
function addPins(map) {
  const pins = new Map(
    stops.map((stop) => {
      const pin = document.createElement('div');
      pin.className = 'pin';
      // 아래 글에 같은 이름과 사진이 있어서 읽어주는 기능에는 숨긴다
      pin.setAttribute('aria-hidden', 'true');
      if (stop.photo) pin.append(Object.assign(new Image(), { src: stop.photo, alt: '' }));
      pin.append(Object.assign(document.createElement('span'), { textContent: stop.name }));
      pin.addEventListener('click', (event) => {
        event.stopPropagation();
        goTo(stop.id);
      });
      new maplibregl.Marker({ element: pin, anchor: 'bottom', offset: [0, -11] }).setLngLat(positionOf(stop)).addTo(map);
      return [stop, pin];
    })
  );
  let now;
  const place = () => {
    const picked = pickCovers(now ? [now, ...stops] : stops, map.getZoom(), PIN_GAP);
    for (const [stop, pin] of pins) {
      pin.hidden = !picked.includes(stop);
      pin.classList.toggle('away', now !== undefined && stop.day !== now.day);
    }
  };
  map.on('zoomend', place);
  place();
  return (stop) => {
    now = stop;
    place();
  };
}

const parts = [...document.querySelectorAll('main [data-stop]')];

function goTo(id) {
  const part = parts.find((p) => p.dataset.stop === String(id));
  part?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
  part?.focus({ preventScroll: true });
}

// 글을 읽어 내려가면 지도가 그 장소로 따라간다
function follow(map) {
  const showPin = addPins(map);
  let now = '';
  function show(id) {
    if (id === now) return;
    now = id;
    const stop = stops.find((s) => String(s.id) === id);
    const here = ['==', ['get', 'id'], stop?.id ?? 0];
    const dim = stop ? ['case', ['==', ['get', 'day'], stop.day], 1, 0.3] : 1;
    for (const line of ['line', 'plan']) map.setPaintProperty(line, 'line-opacity', dim);
    map.setPaintProperty('stations', 'circle-radius', ['case', here, 10, 6]);
    map.setPaintProperty('stations', 'circle-color', ['case', here, ['get', 'color'], PAPER]);
    map.setPaintProperty('stations', 'circle-stroke-color', ['case', here, PAPER, ['get', 'color']]);
    showPin(stop);
    const duration = still ? 0 : 700;
    if (stop) map.easeTo({ center: positionOf(stop), zoom: Math.max(map.getZoom(), 13), offset: [0, 20], duration });
    else map.fitBounds(boundsOf(stops), { ...WHOLE, duration });
  }

  let waiting = false;
  function look() {
    waiting = false;
    const main = document.querySelector('main').getBoundingClientRect();
    const beside = main.left > 0;
    const top = beside ? 0 : document.getElementById('map').getBoundingClientRect().bottom;
    const eye = top + (innerHeight - top) * 0.3;
    const passed = scrollY < 40 ? [] : parts.filter((part) => part.getBoundingClientRect().top <= eye);
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    show((atEnd && scrollY > 40 ? parts : passed).at(-1)?.dataset.stop ?? '');
  }
  addEventListener('scroll', () => {
    if (waiting) return;
    waiting = true;
    setTimeout(look, 120);
  }, { passive: true });
  look();

  map.on('click', (event) => {
    const { x, y } = event.point;
    const [found] = map.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]], { layers: ['stations'] });
    if (found) goTo(found.properties.id);
  });
}

const viewer = document.getElementById('viewer');
const pages = viewer.querySelector('.pages');

function openPhoto(link) {
  const group = [...link.parentElement.querySelectorAll('a')];
  const place = viewer.querySelector('.place');
  pages.replaceChildren(
    ...group.map(({ href, firstElementChild }) => {
      const image = new Image();
      image.loading = 'lazy';
      image.alt = firstElementChild.alt;
      image.src = href;
      return image;
    })
  );
  viewer.showModal();
  const count = () => {
    const at = Math.round(pages.scrollLeft / pages.clientWidth);
    place.textContent = group[at] ? `${group[at].firstElementChild.alt} / ${group.length}` : '';
  };
  pages.onscroll = count;
  pages.scrollLeft = group.indexOf(link) * pages.clientWidth;
  count();
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('.photos a');
  if (!link) return;
  event.preventDefault();
  openPhoto(link);
});
viewer.addEventListener('keydown', ({ key }) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[key];
  if (by) pages.scrollBy({ left: by * pages.clientWidth, behavior: still ? 'auto' : 'smooth' });
});
viewer.querySelector('button').addEventListener('click', () => viewer.close());
viewer.addEventListener('close', () => pages.replaceChildren());

addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - opened > PAGE_LIFE) reopen();
});

// 지도를 못 그리는 브라우저에서도 글과 사진은 볼 수 있다
drawMap().then(follow, (error) => {
  console.error(error);
  document.body.classList.add('no-map');
});
