from playwright.sync_api import sync_playwright
def lock(kind):
    # same shackle direction; open = shackle lifted
    col={'lock':'#d23b3b','open':'#1f9d55','none':'#e08a00'}[kind]
    sh = '<path d="M7 11V7.5a5 5 0 0 1 10 0V11" fill="none" stroke="%s" stroke-width="2.4" stroke-linecap="round"/>'%col if kind!='open' else '<path d="M7 11V5.5a5 5 0 0 1 10 0V7" fill="none" stroke="%s" stroke-width="2.4" stroke-linecap="round" transform="translate(0,-2.5)"/>'%col
    body='<rect x="4.5" y="10.5" width="15" height="11" rx="2.5" fill="%s"/>'%col
    mark={'lock':'<circle cx="12" cy="16" r="1.8" fill="#fff"/>','open':'<circle cx="12" cy="16" r="1.8" fill="#fff"/>','none':'<rect x="11" y="12.3" width="2" height="4.6" rx="1" fill="#fff"/><circle cx="12" cy="19.2" r="1.1" fill="#fff"/>'}[kind]
    return f'<svg width="20" height="20" viewBox="0 0 24 24">{sh}{body}{mark}</svg>'
rows=[('이 PC','st-me','이 PC','A1B2-C3D4','무인','',False,'off'),
 ('준비됨','st-ok','POS1 여락정식당','7F3K-92QD','무인기기','lock',False,'on'),
 ('원격 중','st-on','마트매입반품PC','K29D-4M7X','무인','open',True,'end'),
 ('준비됨','st-ok','정육점 POS','Q8W2-1ZRT','무인','none',False,'on'),
 ('준비됨','st-ok','사무실 PC','P4N8-6HYU','일반','',False,'on')]
tr=""
for st,cls,name,pid,mode,lk,_,btn in rows:
    b={'off':'<span class="b off">연결</span>','on':'<span class="b">연결</span>','end':'<span class="b end">종료</span>'}[btn]
    tr+=f'<tr><td><span class="{cls}">{st}</span></td><td class="pin">{lock(lk) if lk else ""}</td><td>{name}</td><td class="mono">{pid}</td><td>{mode}</td><td>{b}</td></tr>'
css="""body{margin:0;background:#eef1f6;font-family:'Noto Sans CJK KR',sans-serif;padding:24px;width:1420px;color:#1b2540}
h1{font-size:24px;margin:0 0 14px}.lab{font-weight:800;font-size:18px;color:#16326e;margin:0 0 8px}
.grid{display:grid;grid-template-columns:820px 1fr;gap:24px}.card{background:#fff;border:1.5px solid #7A889E;border-radius:12px;padding:16px}
table{border-collapse:collapse;width:100%;font-size:15px}th{background:#eef2f8;color:#445;font-weight:600;padding:9px 8px;text-align:left;border-bottom:1px solid #d5dbe6}
td{padding:0 8px;height:44px;border-bottom:1px solid #e6eaf1}td.pin{width:34px;text-align:center;padding:0}th.pin{text-align:center;padding:9px 0}td.pin svg{vertical-align:middle}
.mono{font-family:monospace;color:#556}.st-ok,.st-me{color:#1f5fd6;font-weight:700}.st-on{color:#1f9d55;font-weight:700}
.b{display:inline-block;background:#1f5fd6;color:#fff;font-size:13px;padding:4px 14px;border-radius:12px}.b.off{background:#b9cdf3}.b.end{background:#e04848}
.leg{margin-top:12px;display:flex;gap:22px;font-size:14px;align-items:center}.leg span{display:flex;gap:6px;align-items:center}
.menu{position:static;flex:none;background:#fff;border:1px solid #b8c1d1;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.18);font-size:14px;width:190px}
.menu div{padding:8px 14px}.menu .hi{background:#e9f0ff}.menu hr{border:0;border-top:1px solid #e3e7ee;margin:2px 0}
.dlg{border:1.5px solid #7A889E;border-radius:12px;background:#fff;padding:18px;margin-bottom:18px}.dlg h3{margin:0 0 6px;font-size:18px}
.dlg p{margin:4px 0 10px;font-size:14px;color:#445;line-height:1.55}.inp{border:1.5px solid #9fb0cc;border-radius:8px;height:38px;display:flex;align-items:center;padding:0 12px;font-size:20px;letter-spacing:6px;color:#223}
.btns{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}.bt{padding:7px 18px;border-radius:16px;font-size:14px;border:1px solid #b6c0d0}.bt.p{background:#1f5fd6;color:#fff;border-color:#1f5fd6}.bt.r{background:#e04848;color:#fff;border-color:#e04848}
.warn{color:#c0392b;font-size:13px;margin-top:6px}.note{margin-top:18px;font-size:14.5px;line-height:1.75;background:#fff;border:1.5px solid #7A889E;border-radius:10px;padding:12px 16px}"""
L=lock
html=f"""<html><head><meta charset='utf-8'><style>{css}</style></head><body>
<h1>등록된 PC 목록 · PIN 잠금 — 시안 v1 (승인 전)</h1>
<div class="grid"><div>
<div class="lab">① 목록: PIN 전용 열(상태와 PC 이름 사이) · 자물쇠 20px</div>
<div class="card" style="position:relative"><table><tr><th>상태</th><th class="pin">PIN</th><th>거래처/PC명</th><th>고정 PC ID</th><th>모드</th><th>연결</th></tr>{tr}</table>

<div class="leg"><span>{L('lock')} 잠김 (연결 때 PIN 입력)</span><span>{L('open')} 풀림 (PIN 확인됨 · 종료/재시작 시 다시 잠김)</span><span>{L('none')} PIN 미설정</span></div>
<div class="leg" style="margin-top:6px;color:#556"><span>· 일반 원격·이 PC: 칸 비움(PIN은 무인·무인기기만) · 상태가 바뀌어도 이름 위치·행 높이 고정</span></div></div>
<div class="note" style="display:flex;gap:18px;align-items:flex-start"><div class="menu"><div>연결</div><div class="hi">PIN 설정</div><div>PIN 변경</div><hr><div>분류 이동</div><div style="color:#c0392b">삭제</div></div><div><b>오른쪽 클릭 메뉴</b>: 무인·무인기기 줄에서만 'PIN 설정/변경'이 보임. PIN은 숫자 6자리 이상.<br>
<b>휴대폰</b>: 같은 위치에 같은 자물쇠, 길게 눌러 같은 메뉴. PIN은 그 PC에 붙는 설정이라 어느 기기에서 연결해도 물어봄.</div></div>
</div><div>
<div class="lab">② 연결할 때 PIN 입력</div>
<div class="dlg"><h3>{L('lock')} POS1 여락정식당</h3><p>이 PC는 PIN으로 잠겨 있습니다. PIN(6자리 이상)을 입력하세요.</p><div class="inp">●●●●●●</div>
<div class="warn">PIN이 맞지 않습니다. (남은 횟수 4회)</div><div class="btns"><span class="bt">취소</span><span class="bt p">확인</span></div></div>
<div class="lab">③ 5회 틀렸을 때</div>
<div class="dlg"><h3>잠시 후 다시 시도하세요</h3><p>PIN을 5회 잘못 입력해 <b>5분 동안</b> 이 PC에 연결할 수 없습니다.<br>시도 기록이 남았습니다.</p><div class="btns"><span class="bt p">확인</span></div></div>
<div class="lab">④ PIN을 잊었을 때 — 삭제는 계정 비밀번호 확인</div>
<div class="dlg"><h3>POS1 여락정식당 삭제</h3><p>삭제하면 PIN도 함께 해제됩니다.<br>본인 확인을 위해 <b>계정 비밀번호</b>를 입력하세요.</p><div class="inp" style="letter-spacing:4px">●●●●●●●●</div>
<div class="btns"><span class="bt">취소</span><span class="bt r">삭제</span></div></div>
</div></div></body></html>"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1470,'height':900}); pg.set_content(html)
    pg.screenshot(path='C92-20261216-PIN잠금-목록-시안v1.png',full_page=True); b.close()
