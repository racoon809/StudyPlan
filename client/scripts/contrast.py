"""라이트/다크 토큰의 글자 대비(WCAG 2.x) 점검. 반투명 바탕은 카드 색 위에 겹친 실제 색으로 계산한다.
실행: python3 client/scripts/contrast.py   (28쌍 × 라이트·다크 = 56쌍, 하나라도 부족하면 종료 코드 1)

기준 (WCAG 1.4.3): 일반 글자 4.5:1, "큰 글자"만 3:1.
  큰 글자 = 24px 이상, 또는 굵게(700) 18.66px(14pt) 이상. 이 화면의 칩·버튼·배지는 12~14px 이라 굵어도 큰 글자가 아니다.
  → 예전에는 '오늘 날짜에 추가' 같은 파란 버튼(12.5px)과 통과·위반 칩(12~12.5px 굵게)을 3:1 로 잘못 검사했음 (멘토 피드백으로 교정).
  지금은 56쌍 모두 글자이므로 모두 4.5:1 로 검사한다.
"""
import re, sys, pathlib
css = (pathlib.Path(__file__).parent.parent / 'src/styles.css').read_text(encoding='utf8')
def block(sel):
    m = re.search(re.escape(sel) + r'\s*\{(.*?)\n\}', css, re.S); return dict(re.findall(r'--([\w-]+):\s*([^;]+);', m.group(1)))
themes = {'light': block(":root, :root[data-theme='light']"), 'dark': block(":root[data-theme='dark']")}
def rgba(v):
    v = v.strip()
    if v.startswith('#'):
        h = v[1:]; h = ''.join(c*2 for c in h) if len(h) == 3 else h
        return [int(h[i:i+2], 16) for i in (0, 2, 4)] + [1.0]
    n = [float(x) for x in re.findall(r'[\d.]+', v)]; return n[:3] + [n[3] if len(n) > 3 else 1.0]
def over(fg, bg):
    a = fg[3]; return [fg[i]*a + bg[i]*(1-a) for i in range(3)] + [1.0]
def lum(c):
    f = lambda x: (x/255)/12.92 if x/255 <= 0.03928 else ((x/255+0.055)/1.055)**2.4
    return 0.2126*f(c[0]) + 0.7152*f(c[1]) + 0.0722*f(c[2])
def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True); return (la+0.05)/(lb+0.05)
# (글자색, 바탕색, 최소 기준, 설명[, 칸 바탕]) — 설명의 px 는 실제 글자 크기 (styles.css)
pairs = [('ink','card',4.5,'본문 14px'),('muted','card',4.5,'보조 글자 12.5px'),('muted','bg',4.5,'바탕 위 보조 글자'),
 ('accent-ink','card',4.5,'링크·파란 글자'),('accent-ink','accent-bg',4.5,'오늘 칩·빈 달력 안내 12~12.5px'),
 ('on-accent','accent-solid',4.5,"파란 버튼 12.5px('오늘 날짜에 추가')"),
 ('ok','ok-bg',4.5,'통과 글자'),('on-solid','ok-solid',4.5,"통과 칩 12px 굵게('2차 통과')"),
 ('bad','bad-bg',4.5,'위반 글자'),('bad','bad-stripe',4.5,'위반 칩 12.5px 굵게(빗금 진한 쪽)'),('on-solid','bad-solid',4.5,'위반 아이콘·삭제 버튼 글자'),
 ('amber','amber-bg',4.5,'시간 부족'),('warn','warn-bg',4.5,'확인 필요(노랑)'),('alt','alt-bg',4.5,'EDF 대안(회색)'),
 ('attempt','attempt-bg',4.5,'특정 시도(보라)'),('t-assignment','t-assignment-bg',4.5,'과제 배지'),('t-exam','t-exam-bg',4.5,'시험 배지'),
 ('t-project','t-project-bg',4.5,'발표 배지'),('t-plan','t-plan-bg',4.5,'AI 계획 칩'),('ink','zero-b',4.5,'0시간 빗금 위 글자'),
 # 캘린더 칸 바탕 위에 겹친 경우 (멘토 피드백 1: 칸 안 글자 가독성)
 ('t-plan','t-plan-bg',4.5,'오늘 칸 위 AI 칩','accent-bg'),('t-assignment','t-assignment-bg',4.5,'오늘 칸 위 과제 배지','accent-bg'),
 ('t-plan','t-plan-bg',4.5,'다른 달 칸 위 AI 칩','card-2'),('t-exam','t-exam-bg',4.5,'다른 달 칸 위 시험 배지','card-2'),
 ('muted','card-2',4.5,'다른 달 날짜 숫자'),('muted','accent-bg',4.5,'오늘 칸 가용 시간'),('t-plan','t-plan-bg',4.5,'0시간 빗금 위 AI 칩','zero-b'),
 ('bad','bad-stripe',4.5,'위반 칸 위 위반 칩 12.5px 굵게','bad-bg')]
assert len(pairs) == 28, len(pairs)
bad = 0
for name, t in themes.items():
    card = rgba(t['card']); print(f'\n[{name}]')
    for fg, bg, need, label, *base in pairs:
        under = over(rgba(t[base[0]]), card) if base else card      # 칸 바탕(있으면) → 그 위에 칩 바탕 → 그 위에 글자
        b = over(rgba(t[bg]), under); f = over(rgba(t[fg]), b); r = ratio(f, b)
        ok = r >= need; bad += not ok
        print(f"  {'OK ' if ok else '부족'} {r:5.2f} (기준 {need})  {label:<30} --{fg} / --{bg}")
    # 구분이 필요한 면: 빗금 두 색, 위반 칸 테두리
    # 파란 버튼에 마우스를 올리면 filter: brightness(1.08) → 그 상태도 4.5 이상인지 (쌍 수에는 넣지 않음)
    hv = [min(255, x * 1.08) for x in rgba(t['accent-solid'])[:3]] + [1.0]
    print(f"     파란 버튼 마우스 올림(밝기 ×1.08) {ratio(rgba(t['on-accent']), hv):.2f}  (참고, 4.5 이상이어야 함)")
    print(f"     빗금 두 색 차이 {ratio(over(rgba(t['zero-a']),card), over(rgba(t['zero-b']),card)):.2f}  (보이기만 하면 됨, 1.1 이상)")
print(f'\n총 {len(pairs) * len(themes)}쌍 중 부족', bad, '건'); sys.exit(1 if bad else 0)
