export const positionOf = (spot) => [spot.longitude, spot.latitude];
export function boundsOf(spots) {
    const lngs = spots.map((spot) => spot.longitude);
    const lats = spots.map((spot) => spot.latitude);
    return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}
// 두 점 사이를 노선도처럼 가로나 세로로 가다가 45도로 꺾어 잇는다
export function metroLine(points) {
    const line = points.slice(0, 1);
    for (let i = 1; i < points.length; i++) {
        const [x1, y1] = points[i - 1];
        const [x2, y2] = points[i];
        // 지도에서는 위도 1도가 경도 1도보다 길게 그려진다
        const squash = Math.cos((((y1 + y2) / 2) * Math.PI) / 180);
        const dx = x2 - x1;
        const dy = (y2 - y1) / squash;
        const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
        if (diagonal > 0 && Math.abs(dx) !== Math.abs(dy)) {
            line.push([x2 - Math.sign(dx) * diagonal, y2 - Math.sign(dy) * diagonal * squash]);
        }
        line.push([x2, y2]);
    }
    return line;
}
// 확대 정도에 따라 지도에서 놓이는 픽셀 위치. y는 북쪽으로 갈수록 커진다
function pixelOf([lng, latitude], zoom) {
    const world = 512 * 2 ** zoom;
    const lat = (latitude * Math.PI) / 180;
    return {
        x: (lng / 360) * world,
        y: (Math.log(Math.tan(Math.PI / 4 + lat / 2)) / (2 * Math.PI)) * world,
    };
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// 한자리에서 찍은 사진마다 선이 꺾이면 엉켜 보여서, 화면에서 gap 픽셀 넘게 움직였을 때만 잇는다
function skipSmallMoves(points, zoom, gap) {
    const kept = points.slice(0, 1);
    for (const point of points.slice(1)) {
        const moved = distance(pixelOf(positionOf(point), zoom), pixelOf(positionOf(kept[kept.length - 1]), zoom));
        if (moved >= gap)
            kept.push(point);
    }
    const last = points[points.length - 1];
    if (last && kept[kept.length - 1] !== last)
        kept.push(last);
    return kept;
}
// 다녀온 길. 그날의 선은 전날 마지막으로 간 곳에서 출발한다
export function routeOfDay(points, day, zoom, gap) {
    const been = points.filter((p) => !p.planned);
    const today = been.filter((p) => p.day === day);
    if (today.length === 0)
        return [];
    const before = been.filter((p) => p.day < day).slice(-1);
    return metroLine(skipSmallMoves([...before, ...today], zoom, gap).map(positionOf));
}
// 아직 안 간 길. 바로 앞 장소에서 이어지고, 중간에 다녀온 곳이 있으면 거기서 끊긴다
export function plansOfDay(points, day) {
    const runs = [];
    points.forEach((point, i) => {
        if (!point.planned || point.day !== day)
            return;
        const before = points[i - 1];
        if (before?.planned && before.day === day)
            runs[runs.length - 1].push(point);
        else
            runs.push(before ? [before, point] : [point]);
    });
    return runs.map((run) => metroLine(run.map(positionOf)));
}
// 선을 앞에서부터 share(0~1)만큼만 남긴다
export function drawnPart(line, share) {
    if (share <= 0)
        return [];
    if (share >= 1)
        return line;
    const lengths = line.slice(1).map(([x, y], i) => Math.hypot(x - line[i][0], y - line[i][1]));
    let left = share * lengths.reduce((sum, length) => sum + length, 0);
    const part = line.slice(0, 1);
    for (const [i, length] of lengths.entries()) {
        const [[x1, y1], [x2, y2]] = [line[i], line[i + 1]];
        if (left <= length) {
            const t = left / (length || 1);
            return [...part, [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]];
        }
        part.push([x2, y2]);
        left -= length;
    }
    return part;
}
export const middleOf = (line) => drawnPart(line, 0.5).slice(-1)[0];
// 지도에 사진을 전부 띄우면 겹치니까, 화면에서 gap 픽셀 이상 떨어진 것만 앞에서부터 고른다
export function pickCovers(spots, zoom, gap) {
    const picked = [];
    for (const spot of spots) {
        const at = pixelOf(positionOf(spot), zoom);
        if (picked.every((p) => distance(p.at, at) >= gap))
            picked.push({ spot, at });
    }
    return picked.map((p) => p.spot);
}
// 지도 없이 노선만 그릴 때 쓰는 좌표. 여행 전체가 width x height 안에 들어오게 맞춘다
export function sketchRoute(points, width, height, gap) {
    if (points.length === 0)
        return [];
    const all = points.map((point) => pixelOf(positionOf(point), 0));
    const [left, right] = [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x))];
    const [bottom, top] = [Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.y))];
    // 한 동네만 다닌 여행이 지나치게 확대되지 않게 막는다
    const scale = Math.min(width / (right - left || 1e-9), height / (top - bottom || 1e-9), 2 ** 17);
    const draw = (position) => {
        const { x, y } = pixelOf(position, 0);
        return { x: width / 2 + (x - (left + right) / 2) * scale, y: height / 2 - (y - (bottom + top) / 2) * scale };
    };
    const days = [...new Set(points.map((point) => point.day))];
    return days.flatMap((day) => {
        const been = routeOfDay(points, day, Math.log2(scale), gap);
        return [
            ...(been.length > 0 ? [{ day, planned: false, points: been.map(draw) }] : []),
            ...plansOfDay(points, day).map((plan) => ({ day, planned: true, points: plan.map(draw) })),
        ];
    });
}
