export const FONT = 'IBMPlexSansKR';
// 첫날 노선의 분홍이 tripink의 색이다
export const BRAND = '#E32D5B';
const NAVY = '#14213A';
const NIGHT = '#0D131E';
const pick = (colors) => (day) => colors[(day - 1) % colors.length];
const DAYS = [BRAND, '#1F62E0', '#FFB21A', '#078A5E', '#8E3B9E', '#9CC52B', '#A85D32', '#22B1CC'];
// 같은 색을 어두운 지도에서도 보이게 밝힌 것
const NIGHT_DAYS = ['#FF5C85', '#6C9BFF', '#FFC34D', '#35BD8C', '#C583D6', '#B4DB4E', '#DB8F60', '#4CCBE3'];
export const LIGHT = {
    dark: false,
    // 화면과 카드 바탕, 그 위의 글자
    PAPER: '#FFFFFF',
    INK: NAVY,
    SUB: '#5A6679',
    LINK: '#2459D6',
    DANGER: '#C4241F',
    WAITING: '#C5CCD6',
    TRACK: '#E4E8ED',
    RULE: '#E8EBEF',
    // PAPER와 LAND 어디에 놓아도 보이는 조용한 단추 색
    SOFT: '#E9EDF1',
    LAND: '#F2F4F5',
    // 지도 위에 떠 있는 것에만 쓰는 그림자
    LIFT: '0 4px 18px rgba(20, 33, 58, 0.16)',
    MAP: { WATER: '#C9DDE8', PARK: '#DDE9DD', ROAD: '#FFFFFF', ROAD_EDGE: '#DDE3E8', RAIL: '#C3CCD4', BUILDING: '#E3E8EC', TEXT: '#51606C' },
    DAYS,
    dayColor: pick(DAYS),
    // 노랑, 연두, 청록 위에서는 흰 글자가 잘 안 보인다
    dayText: pick(DAYS.map((_, i) => ([2, 5, 7].includes(i) ? NAVY : '#FFFFFF'))),
};
export const DARK = {
    dark: true,
    PAPER: '#171F2E',
    INK: '#EDF1F7',
    SUB: '#A3AEC0',
    LINK: '#8DB2FF',
    DANGER: '#FF8F86',
    WAITING: '#4A566B',
    TRACK: '#2B374C',
    RULE: '#29344A',
    SOFT: '#28334A',
    LAND: NIGHT,
    LIFT: '0 4px 18px rgba(0, 0, 0, 0.5)',
    MAP: { WATER: '#16293D', PARK: '#14241F', ROAD: '#222C3D', ROAD_EDGE: NIGHT, RAIL: '#3A465B', BUILDING: '#151D2B', TEXT: '#95A1B4' },
    DAYS: NIGHT_DAYS,
    dayColor: pick(NIGHT_DAYS),
    dayText: () => NIGHT,
};
