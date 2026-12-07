// 버전 레지스트리. 새 버전은 여기 한 줄 추가로 끝난다.
import * as parseV1 from './parse.v1.js';
import { priorityPrompts } from './priority.js';
import { planPrompts } from './plan.js';

export const PROMPT_VERSIONS = ['v1', 'v2', 'v3', 'v4'];
export const DEFAULT_VERSION = 'v4';

export function getPrompts(version = DEFAULT_VERSION) {
  if (!PROMPT_VERSIONS.includes(version)) throw new Error(`알 수 없는 프롬프트 버전: ${version}`);
  return { version, priority: priorityPrompts[version], plan: planPrompts[version] };
}

export const parsePrompts = { v1: parseV1 };
