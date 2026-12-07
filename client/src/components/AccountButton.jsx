// 머리 오른쪽 계정 표시: 비회원이면 "비회원 · 이 브라우저" + 로그인 버튼, 회원이면 이메일 + 저장 상태
const SAVE = { saved: '저장됨', saving: '저장 중…', error: '저장 실패 · 다음 변경 때 다시 시도', idle: '' };

export default function AccountButton({ account, save, onOpen }) {
  if (account.status === 'loading') return <span className="acct-chip muted">계정 확인 중…</span>;
  if (account.status === 'guest') {
    return (
      <span className="acct">
        <span className="acct-chip" title="로그인하지 않아도 모든 기능을 쓸 수 있습니다. 데이터는 이 브라우저에만 저장됩니다.">비회원 · 이 브라우저에 저장</span>
        <button className="btn primary small" onClick={() => onOpen('login')}>로그인 · 가입</button>
      </span>
    );
  }
  return (
    <span className="acct">
      <span className={`save-dot ${save}`} aria-live="polite">{SAVE[save]}</span>
      <button className="btn small acct-btn" onClick={() => onOpen('manage')} title="내 계정">
        <span className="avatar" aria-hidden="true">{account.user.email[0].toUpperCase()}</span>{account.user.email}
      </button>
    </span>
  );
}
