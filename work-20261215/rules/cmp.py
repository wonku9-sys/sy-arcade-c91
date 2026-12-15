from playwright.sync_api import sync_playwright
R=[
("TeamViewer","무료(개인용)","0","3대","—","—","업무 사용 시 차단"),
("","Remote Access","$24.90 (약 3.5만)","3대","3대","1 (탭 3)","받는 PC 3대 지정"),
("","Business","$50.90 (약 7.1만)","200대","3대","1 (탭 3)",""),
("","Premium","$112.90 (약 15.8만)","300대","사용자 15명","1 (탭 10)",""),
("","Corporate","$229.90 (약 32만)","500대","사용자 30명","3",""),
("AnyDesk","무료(개인용)","0","없음","—","1","주소록 5개, 업무 사용 감지"),
("","Solo","$28.90 (약 4만)","100대","3대","1","1년 선결제"),
("","Standard","$49.90 (약 7만)","500대","사용자 20명","1 (추가 구매)",""),
("","Advanced","$111.90 (약 15.7만)","1,000대","사용자 50명","2",""),
("Splashtop","Solo","$6 (약 8천)","2대","—","—","연 $72"),
("","Pro","$8.25 (약 1.2만)","10대/사용자","—","—","라이선스 추가로 늘림"),
("","Performance","$13 (약 1.8만)","10대/사용자","—","—","240fps 등"),
("Chrome 원격","무료","0","제한 없음","—","1","기능 단순, 구글 계정"),
]
rows=""
for r in R:
    cls=' class="g"' if r[0] else ''
    rows+=f"<tr{cls}><td class='p'>{r[0]}</td>"+"".join(f"<td>{c}</td>" for c in r[1:])+"</tr>"
html=f"""<html><head><meta charset='utf-8'><style>
body{{margin:0;padding:30px 36px;background:#fff;font-family:'Noto Sans CJK KR',sans-serif;color:#1d2433;width:1180px}}
h1{{font-size:26px;margin:0 0 4px}} .sub{{color:#5b6475;font-size:14px;margin-bottom:16px}}
table{{border-collapse:collapse;width:100%;font-size:15px}}
th{{background:#16326e;color:#fff;padding:11px 8px;font-size:15px}}
td{{padding:9px 8px;border-bottom:1px solid #dfe5ef;text-align:center}}
td.p{{font-weight:800;text-align:left;color:#16326e}}
tr.g td{{border-top:2px solid #7A889E}}
td:nth-child(7){{text-align:left;color:#555;font-size:13.5px}}
.box{{margin-top:18px;padding:14px 18px;background:#f3f7ff;border:1.5px solid #7A889E;border-radius:10px;font-size:15px;line-height:1.75}}
.box b{{color:#1f5fe8}}
</style></head><body>
<h1>상용 원격 프로그램 비교 — 대수·동시 접속·가격</h1>
<div class="sub">2026-12 공개 자료 기준 · 월 요금(대부분 1년 결제) · 원화는 1달러≈1,400원 대략 환산 · 리모트뷰는 국내 가격 비공개(문의)라 제외</div>
<table><thead><tr><th>프로그램</th><th>요금제</th><th>월 가격</th><th>무인(받는) PC</th><th>원격 거는 쪽</th><th>동시 원격</th><th>비고</th></tr></thead><tbody>{rows}</tbody></table>
<div class="box">
• <b>공통</b>: 무료는 개인 용도만, 업무 사용은 감지해서 막음. 돈을 받는 기준은 <b>무인 PC 대수</b>와 <b>동시 원격 수</b>.<br>
• <b>PC 1대당 월 비용</b>: TeamViewer Remote Access 약 1.2만 원 · Splashtop Pro 약 1.2천 원 · AnyDesk Solo 약 400원 · TeamViewer Business 약 350원.<br>
• <b>동시 원격</b>: 저가 요금제는 대부분 <b>1개</b>, 2~3개는 월 15만~32만 원대 상위 요금제.
</div></body></html>"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1252,"height":600},device_scale_factor=2)
    pg.set_content(html); pg.wait_for_timeout(300)
    pg.screenshot(path="C92-20261215-상용 원격 비교표 v1.png",full_page=True); b.close()
