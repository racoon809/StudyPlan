// 테스트 공용 도구: 고정 시드 난수, 과제 생성기, 완전 탐색 오라클
import fs from 'node:fs';
import { addDays } from '../src/utils/date.js';

export const TODAY = '2026-11-24';

export function loadDemo(name) {
  return JSON.parse(fs.readFileSync(new URL(`../../data/${name}`, import.meta.url)));
}

export function task(id, deadline, estimatedHours, extra = {}) {
  return { id, title: `과제 ${id}`, type: 'assignment', deadline, estimatedHours, importance: 3, ...extra };
}

export function settings(extra = {}) {
  return { today: TODAY, dailyHours: 4, overrides: {}, ...extra };
}

export const day = (n) => addDays(TODAY, n); // day(0)=오늘, day(1)=내일

// 재현 가능한 난수 (mulberry32). 같은 시드 → 같은 테스트 데이터
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  return { next, int };
}

// ── 완전 탐색 오라클 ───────────────────────────────────────
// EDF 와 전혀 다른 방법(가능한 배정을 전부 시도)으로 "규칙을 지키는 계획이 하나라도 존재하는가"를 판정.
// 작은 입력에서만 사용. 단위는 0.5시간 = 1.
//   caps[k]  : 오늘+k 일의 가용 단위
//   items[i] : { need: 필요 단위, lastIdx: 공부 가능한 마지막 날 인덱스(마감 전날) }
//   minUnits : 세션 최소 길이(단위). 1 = 제약 없음(0.5시간). 전제 조건 위반 실험용
export function existsPlan(caps, items, minUnits = 1) {
  const left = caps.slice();
  const place = (i, d, remain) => {
    if (i === items.length) return true;
    if (remain === 0) return place(i + 1, 0, i + 1 < items.length ? items[i + 1].need : 0);
    if (d > items[i].lastIdx || d >= left.length) return false;
    for (let a = Math.min(remain, left[d]); a >= 0; a--) {
      if (a > 0 && a < minUnits) continue;
      left[d] -= a;
      if (place(i, d + 1, remain - a)) { left[d] += a; return true; }
      left[d] += a;
    }
    return false;
  };
  return items.length === 0 || place(0, 0, items[0].need);
}
