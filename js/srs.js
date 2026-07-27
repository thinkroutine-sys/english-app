/* 간이 분산 복습.
   맞히면 상자를 한 칸 올리고 다음 복습을 뒤로 미룹니다. 틀리면 처음으로 되돌립니다. */

import { getItem, setItem, today, addDays, daysBetween } from './storage.js';

export const INTERVALS = [1, 3, 7, 14, 30];

export function grade(id, correct) {
  const it = getItem(id);
  const box = correct ? Math.min(it.box + 1, INTERVALS.length) : 0;
  setItem(id, {
    seen: it.seen + 1,
    wrong: it.wrong + (correct ? 0 : 1),
    box,
    due: addDays(today(), INTERVALS[Math.max(box - 1, 0)]),
  });
}

/** 오늘 복습할 표현들. 밀린 것이 먼저, 그다음 자주 틀린 것 순서. */
export function dueQueue(allExpressions, limit = 10) {
  const t = today();
  return allExpressions
    .map((e) => ({ e, it: getItem(e.id) }))
    .filter(({ it }) => it.seen > 0 && it.due && daysBetween(it.due, t) >= 0)
    .sort((a, b) => daysBetween(b.it.due, t) - daysBetween(a.it.due, t) || b.it.wrong - a.it.wrong)
    .slice(0, limit)
    .map(({ e }) => e);
}

/** 아직 복습일이 안 된 것 중 가장 약한 것들. 복습 큐가 빌 때 채워 넣습니다. */
export function weakest(allExpressions, limit = 10) {
  return allExpressions
    .map((e) => ({ e, it: getItem(e.id) }))
    .filter(({ it }) => it.seen > 0 && it.wrong > 0)
    .sort((a, b) => b.it.wrong - a.it.wrong)
    .slice(0, limit)
    .map(({ e }) => e);
}
