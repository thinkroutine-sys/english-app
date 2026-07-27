/* 진행 상황 저장. 브라우저 localStorage 에 자동으로 쌓입니다.
   구조를 바꿀 때는 KEY 의 버전 번호를 올리고 migrate() 에 변환을 추가하세요. */

const KEY = 'egame.v1';

const EMPTY = {
  startedAt: null,      // 최초 학습일 (YYYY-MM-DD)
  xp: 0,
  streak: 0,
  lastStudied: null,    // 마지막 학습일 (YYYY-MM-DD)
  days: {},             // { "1": { stars: 3, doneAt: "2026-07-27" } }
  items: {},            // { "d1-01": { seen: 4, wrong: 1, box: 2, due: "2026-07-30" } }
};

export const today = () => new Date().toISOString().slice(0, 10);

export function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

export function addDays(dateStr, n) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

let state = null;

export function load() {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...structuredClone(EMPTY), ...JSON.parse(raw) } : structuredClone(EMPTY);
  } catch {
    state = structuredClone(EMPTY);
  }
  if (!state.startedAt) state.startedAt = today();
  return state;
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // 저장 공간이 막힌 환경(시크릿 모드 등)에서도 학습은 계속 되게 둡니다.
  }
}

/** 오늘 학습을 시작할 때 한 번 호출. 연속 학습일을 갱신합니다. */
export function touchStreak() {
  const s = load();
  const t = today();
  if (s.lastStudied === t) return s.streak;
  s.streak = s.lastStudied && daysBetween(s.lastStudied, t) === 1 ? s.streak + 1 : 1;
  s.lastStudied = t;
  save();
  return s.streak;
}

export function addXp(n) {
  const s = load();
  s.xp += n;
  save();
  return s.xp;
}

export function completeDay(day, stars) {
  const s = load();
  const prev = s.days[day];
  s.days[day] = { stars: Math.max(stars, prev?.stars ?? 0), doneAt: today() };
  save();
}

export function isDayDone(day) {
  return Boolean(load().days[day]);
}

export function getItem(id) {
  return load().items[id] ?? { seen: 0, wrong: 0, box: 0, due: null };
}

export function setItem(id, patch) {
  const s = load();
  s.items[id] = { ...getItem(id), ...patch };
  save();
}

export function reset() {
  state = structuredClone(EMPTY);
  state.startedAt = today();
  save();
}
