from playwright.sync_api import sync_playwright
rows=[
("원격 받는 PC 등록 (내 PC 목록 · 전체)","3대 (승인 필요)","10대","100대","1,000대"),
("　└ 무인 PC (승인 없이)","없음","10대","100대","1,000대"),
("　└ 무인기기","없음","3대","100대","1,000대"),
("원격 거는 기기 (동시 로그인)","1대","3대","10대","30대"),
("동시에 하는 원격","1개","1개","3개","10개"),
("PC 1대에 허용할 직원 계정","없음","3명","20명","100명"),
("원격 받는 PC 바꾸기 (교체·포맷)","월 3회","월 10회","제한 없음","제한 없음"),
("연결 번호로 1회 지원","무제한","무제한","무제한","무제한"),
]
tr="".join(f"<tr><th>{r[0]}</th>"+"".join(f"<td>{c}</td>" for c in r[1:])+"</tr>" for r in rows)
html=f"""<html><head><meta charset='utf-8'><style>
body{{margin:0;padding:34px 40px;background:#fff;font-family:'Noto Sans CJK KR',sans-serif;color:#1d2433;width:980px}}
h1{{font-size:27px;margin:0 0 6px}} .sub{{color:#5b6475;font-size:15px;margin-bottom:20px}}
table{{border-collapse:separate;border-spacing:0;width:100%;font-size:17px;border:1.5px solid #7A889E;border-radius:12px;overflow:hidden}}
thead th{{background:#1f5fe8;color:#fff;padding:14px 10px;font-size:18px}}
thead th:first-child{{background:#16326e;text-align:left;padding-left:18px}}
tbody th{{text-align:left;padding:13px 18px;background:#f3f6fb;font-weight:700;border-top:1px solid #d7deea;white-space:nowrap}}
td{{text-align:center;padding:13px 8px;border-top:1px solid #d7deea;border-left:1px solid #e3e8f1}}
tr:last-child td{{color:#0a8a4f;font-weight:700}}
.note{{margin-top:18px;font-size:15px;line-height:1.75;color:#333}}
.note b{{color:#1f5fe8}}
</style></head><body>
<h1>SY Connect 등급별 사용 범위 (초안 v3)</h1>
<div class="sub">2026-12-15 · 숫자는 통합관리자에서 언제든 변경 가능 (계정별 예외도 가능)</div>
<table><thead><tr><th>항목</th><th>무료</th><th>개인</th><th>매장</th><th>사업자</th></tr></thead><tbody>{tr}</tbody></table>
<div class="note">
• <b>한도에 닿으면</b> 새 등록·새 연결만 막고, 이미 하고 있는 원격은 끊지 않습니다. "한도(○대)에 도달" 안내를 보여 줍니다.<br>
• <b>로그인 대수를 넘으면</b> "다른 기기에서 로그아웃하고 여기서 로그인할까요?"로 바로 넘겨받습니다.<br>
• <b>무료</b>는 연결 번호 지원 + 등록 PC 일반 원격(받는 쪽 승인)만. 무인·무인기기는 유료부터.<br>• <b>일반 PC</b>(승인 후 연결)는 따로 한도 없이 '받는 PC 등록 (전체)' 안에서 셉니다.<br>
• <b>보안 제한</b>(로그인 시도·번호 맞추기 시도)은 모든 등급 똑같이 고정입니다.
</div></body></html>"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1060,"height":600},device_scale_factor=2)
    pg.set_content(html); pg.wait_for_timeout(300)
    pg.screenshot(path="C92-20261215-SY Connect 등급별 사용 범위 표 v3.png",full_page=True); b.close()
