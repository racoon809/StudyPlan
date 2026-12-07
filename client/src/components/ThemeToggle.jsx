// 화면 모드 스위치: 시스템 따름 / 라이트 / 다크 (iOS 분할 버튼 모양).
// 규칙은 lib/theme.js. 여기는 고른 값을 저장하고, '시스템'일 때 OS 설정이 바뀌면 따라간다.
import { useEffect, useState } from 'react';
import { loadPref, savePref, resolve, apply, watchSystem, systemIsDark } from '../lib/theme.js';

const OPTS = [['system', '시스템'], ['light', '라이트'], ['dark', '다크']];

export default function ThemeToggle() {
  const [pref, setPref] = useState(loadPref);
  const [sysDark, setSysDark] = useState(systemIsDark);
  useEffect(() => watchSystem(setSysDark), []);
  useEffect(() => { apply(resolve(pref, sysDark)); savePref(pref); }, [pref, sysDark]);

  return (
    <div className="seg theme-seg" role="radiogroup" aria-label="화면 모드">
      {OPTS.map(([id, label]) => (
        <button key={id} role="radio" aria-checked={pref === id} className={`seg-btn ${pref === id ? 'on' : ''}`}
          title={id === 'system' ? `컴퓨터 설정 따름 (지금: ${sysDark ? '다크' : '라이트'})` : undefined}
          onClick={() => setPref(id)}>{label}</button>
      ))}
    </div>
  );
}
