// 계정 창 (iOS 시트): 로그인 · 회원가입 · 내 계정(로그아웃) · 회원탈퇴
// 판단은 전부 서버가 한다 (비밀번호 검사·중복 가입·잠금). 화면은 서버 message 를 그대로 보여 준다.
import { useEffect, useState } from 'react';

export default function AccountDialog({ mode: initial, user, guest, busy, error, onSignup, onLogin, onLogout, onDelete, onClose }) {
  const [mode, setMode] = useState(initial);           // 'login' | 'signup' | 'manage' | 'delete'
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [merge, setMerge] = useState(true);
  const [confirm, setConfirm] = useState('');
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const n = guest.tasks.length; const m = guest.timer.records.length;
  const hasGuest = n > 0 || m > 0 || !!guest.timer.running;
  const guestLine = `일정 ${n}개 · 타이머 기록 ${m}건${guest.timer.running ? ' · 측정 중 1건' : ''}`;
  const mismatch = mode === 'signup' && pw2 && pw !== pw2;
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'signup') onSignup(email, pw);
    else if (mode === 'login') onLogin(email, pw, hasGuest && merge);
    else if (mode === 'delete') onDelete(pw);
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="dialog account" role="dialog" aria-label="계정" onSubmit={submit}>
        <header className="dialog-head">
          <h3>{{ login: '로그인', signup: '회원가입', manage: '내 계정', delete: '회원탈퇴' }[mode]}</h3>
          <button type="button" className="icon" onClick={onClose} aria-label="닫기" disabled={busy}>×</button>
        </header>

        {(mode === 'login' || mode === 'signup') && (
          <>
            <div className="seg full-seg" role="tablist">
              <button type="button" role="tab" aria-selected={mode === 'login'} className={`seg-btn ${mode === 'login' ? 'on' : ''}`} onClick={() => setMode('login')}>로그인</button>
              <button type="button" role="tab" aria-selected={mode === 'signup'} className={`seg-btn ${mode === 'signup' ? 'on' : ''}`} onClick={() => setMode('signup')}>회원가입</button>
            </div>
            <div className="form-group">
              <label className="field">이메일<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></label>
              <label className="field">비밀번호<input type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={mode === 'signup' ? 8 : undefined}
                value={pw} onChange={(e) => setPw(e.target.value)} placeholder={mode === 'signup' ? '8자 이상' : ''} /></label>
              {mode === 'signup' && (
                <label className="field">비밀번호 확인<input type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
              )}
            </div>
            {mismatch && <p className="field-msg">비밀번호가 서로 다릅니다</p>}

            {mode === 'signup' && (
              <div className={`notice small ${hasGuest ? 'ok' : 'dark-note'}`}>
                {hasGuest ? <>지금 비회원으로 만든 <b>{guestLine}</b>이 새 계정으로 그대로 옮겨집니다.</> : '가입 후 만드는 일정·기록은 계정에 자동 저장됩니다.'}
              </div>
            )}
            {mode === 'login' && hasGuest && (
              <label className="toggle-row">
                <input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} />
                <span>이 브라우저의 비회원 데이터(<b>{guestLine}</b>)를 계정에 합치기<br />
                  <span className="muted small">같은 제목·마감일 일정은 한 번만 남깁니다. 끄면 계정 데이터만 불러옵니다.</span></span>
              </label>
            )}
          </>
        )}

        {mode === 'manage' && (
          <>
            <div className="form-group">
              <div className="kv"><span>이메일</span><b>{user.email}</b></div>
              <div className="kv"><span>가입일</span><span>{user.createdAt.slice(0, 10)}</span></div>
              <div className="kv"><span>저장 위치</span><span>서버 계정 (자동 저장)</span></div>
            </div>
            <div className="row gap dialog-actions">
              <button type="button" className="btn" onClick={onLogout} disabled={busy}>로그아웃</button>
              <span className="spacer" />
              <button type="button" className="btn link-danger" onClick={() => { setMode('delete'); setPw(''); }}>회원탈퇴…</button>
            </div>
          </>
        )}

        {mode === 'delete' && (
          <>
            <div className="notice bad small">
              계정 <b>{user.email}</b>과 서버에 저장된 일정·설정·타이머 기록이 <b>모두 삭제</b>되고, 다른 기기의 로그인도 끊깁니다. 되돌릴 수 없습니다.
              탈퇴 후에는 빈 비회원 상태로 돌아갑니다.
            </div>
            <div className="form-group">
              <label className="field">비밀번호 다시 입력<input type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></label>
              <label className="field"><span>확인을 위해 <b>탈퇴</b> 입력</span><input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
            </div>
          </>
        )}

        {error && <p className="notice bad small" role="alert">{error}</p>}

        {mode !== 'manage' && (
          <footer className="row gap dialog-actions">
            {mode === 'delete' && <button type="button" className="btn" onClick={() => setMode('manage')} disabled={busy}>취소</button>}
            <span className="spacer" />
            <button type="submit" className={`btn ${mode === 'delete' ? 'danger' : 'primary'}`}
              disabled={busy || mismatch || (mode === 'delete' && confirm.trim() !== '탈퇴')}>
              {busy ? '처리 중…' : { login: '로그인', signup: '가입하고 데이터 옮기기', delete: '계정 영구 삭제' }[mode]}
            </button>
          </footer>
        )}
      </form>
    </div>
  );
}
