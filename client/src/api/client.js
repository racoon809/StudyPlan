// 서버 호출은 이 파일에서만. 화면 컴포넌트는 fetch 를 직접 쓰지 않는다.
// 모든 함수는 { http, body } 를 돌려주고, 판단은 body.status 로 한다.
// 서버에 닿지도 못한 경우(서버 꺼짐 등)는 NETWORK_ERROR 로 통일한다.

async function post(url, payload, signal) {
  try {
    const res = await fetch(url, {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    let body;
    try { body = await res.json(); } catch { body = { status: 'NETWORK_ERROR', message: `서버 응답을 읽을 수 없습니다 (HTTP ${res.status})` }; }
    return { http: res.status, body };
  } catch (e) {
    if (e.name === 'AbortError') return { http: 0, body: { status: 'CANCELLED' } };
    return { http: 0, body: { status: 'NETWORK_ERROR', message: `서버에 연결할 수 없습니다. server 폴더에서 npm start 했는지 확인하세요. (${e.message})` } };
  }
}

// mock 시나리오를 고른 경우에만 mode/mock 을 보낸다. 아니면 서버의 LLM_MODE(.env)를 따른다.
// replay: 앞서 실제 호출로 저장한 응답을 재생 (없으면 실제 호출 후 저장). 그 외 시나리오는 mock.
const runOptions = ({ scenario }) => {
  if (!scenario) return {};
  if (scenario === 'replay') return { mode: 'replay' };
  return { mode: 'mock', ...(scenario !== 'default' && { mock: scenario }) };
};

// 계정·데이터 API 는 상태 코드가 의미를 가진다 (401 = 로그인 필요, 409 = 이미 가입 등) → http 도 같이 돌려준다
async function send(method, url, payload) {
  try {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    const body = res.status === 204 ? {} : await res.json().catch(() => ({ message: `서버 응답을 읽을 수 없습니다 (HTTP ${res.status})` }));
    return { http: res.status, ok: res.ok, body };
  } catch (e) {
    return { http: 0, ok: false, body: { status: 'NETWORK_ERROR', message: `서버에 연결할 수 없습니다 (${e.message})` } };
  }
}

export const account = {
  me: () => send('GET', '/api/auth/me'),
  signup: (email, password, guest) => send('POST', '/api/auth/signup', { email, password, guest }),
  login: (email, password, guest, mergeGuest) => send('POST', '/api/auth/login', { email, password, guest, mergeGuest }),
  logout: () => send('POST', '/api/auth/logout'),
  remove: (password) => send('DELETE', '/api/auth/account', { password }),
  load: () => send('GET', '/api/data'),
  save: (data) => send('PUT', '/api/data', { data }),
  // 페이지를 닫는 순간용: keepalive 요청은 탭이 닫혀도 브라우저가 끝까지 보낸다 (본문 64KB 이하만 보장)
  saveOnExit: (data) => {
    try {
      const body = JSON.stringify({ data });
      fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body, keepalive: body.length < 60_000 });
    } catch { /* 닫히는 중이라 할 수 있는 게 없음 */ }
  },
};

export const api = {
  parse: (text, today, opts = {}) => post('/api/parse', { text, today, options: runOptions(opts) }),
  check: (tasks, settings) => post('/api/check', { tasks, settings }),
  plan: (tasks, settings, { promptVersion, validate, scenario }, signal) =>
    post('/api/plan', { tasks, settings, options: { promptVersion, validate, ...runOptions({ scenario }) } }, signal),
  health: async () => {
    try { return await (await fetch('/api/health')).json(); } catch { return null; }
  },
};
