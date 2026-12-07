// 아래쪽 알림 (iOS 배너 느낌). 되돌리기 같은 버튼 하나를 붙일 수 있다. 6초 뒤 자동으로 사라짐
import { useEffect } from 'react';

export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(onClose, toast.ms ?? 6000);
    return () => clearTimeout(id);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div className={`toast ${toast.tone ?? ''}`} role="status">
      <span>{toast.text}</span>
      {toast.action && <button className="btn small" onClick={() => { toast.action.run(); onClose(); }}>{toast.action.label}</button>}
      <button className="icon" onClick={onClose} aria-label="알림 닫기">×</button>
    </div>
  );
}
