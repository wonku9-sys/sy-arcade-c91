from playwright.sync_api import sync_playwright
def screen(state):
    badge={
     'full':'<div class="bd"><span class="dot"></span>조작 가능 · 로그인 화면까지 제어 <span class="sep">|</span> GPU · 1080p · 30fps</div>',
     'mini':'<div class="bd mini"><span class="dot"></span>조작 가능</div>',
     'hover':'<div class="bd"><span class="dot"></span>조작 가능 · 로그인 화면까지 제어 <span class="sep">|</span> GPU · 1080p · 30fps</div><div class="tip">마우스를 올리면 다시 펼쳐짐 · 누르면 연결 정보</div>',
     'view':'<div class="bd mini view"><span class="dot y"></span>보기 전용</div>'}[state]
    icons="".join(f'<div class="ic"><div class="ii"></div><div class="tt">아이콘{i}</div></div>' for i in range(1,9))
    return f"""<div class="scr"><div class="bar"><div class="tab">SY Connect</div></div>
<div class="desk"><div class="icons">{icons}</div>{badge}
<div class="win"><div class="wt">매장 프로그램</div><div class="wb"></div></div></div><div class="task"></div></div>"""
css="""body{margin:0;background:#eef1f6;font-family:'Noto Sans CJK KR',sans-serif;padding:24px;width:1500px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:26px}
.lab{font-weight:800;font-size:19px;color:#16326e;margin:0 0 8px}
.scr{width:720px;height:430px;border:1.5px solid #7A889E;border-radius:10px;overflow:hidden;background:#000;position:relative}
.bar{height:26px;background:#f3f5f8;border-bottom:1px solid #ccd}.tab{font-size:12px;padding:5px 10px;color:#333}
.desk{position:absolute;top:26px;left:0;right:0;bottom:26px;background:linear-gradient(135deg,#0d6ad8,#29a3ff)}
.icons{position:absolute;left:10px;top:44px;display:grid;grid-template-columns:repeat(2,46px);gap:10px}
.ic .ii{width:30px;height:30px;margin:0 auto;border-radius:6px;background:rgba(255,255,255,.85)}.ic .tt{font-size:9px;color:#fff;text-align:center;margin-top:2px}
.win{position:absolute;left:200px;top:90px;width:430px;height:240px;background:#fff;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.3)}
.wt{height:24px;background:#e9edf3;font-size:11px;padding:5px 10px}.wb{margin:14px;height:170px;background:repeating-linear-gradient(#f4f6fa 0 18px,#e6eaf1 18px 20px)}
.task{position:absolute;bottom:0;left:0;right:0;height:26px;background:#1d2433}
.bd{position:absolute;left:8px;top:8px;background:rgba(18,24,38,.62);color:#eef3ff;font-size:12px;padding:5px 10px;border-radius:14px;backdrop-filter:blur(4px);display:flex;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.18)}
.bd.mini{font-size:11px;padding:3px 9px;background:rgba(18,24,38,.42)}
.bd .sep{opacity:.45}
.dot{width:8px;height:8px;border-radius:50%;background:#3ee08f;box-shadow:0 0 0 2px rgba(62,224,143,.25)}.dot.y{background:#ffcf3d}
.tip{position:absolute;left:8px;top:40px;background:#fff;color:#223;font-size:11px;padding:4px 8px;border-radius:6px;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.note{margin-top:20px;font-size:15px;line-height:1.75;color:#222;background:#fff;border:1.5px solid #7A889E;border-radius:10px;padding:14px 18px}"""
html=f"""<html><head><meta charset='utf-8'><style>{css}</style></head><body>
<div style="font-size:24px;font-weight:800;margin-bottom:14px">원격 화면 왼쪽 위 상태 표시 — 시안 v1 (승인 전)</div>
<div class="grid">
<div><div class="lab">① 연결 직후 3초 — 펼침</div>{screen('full')}</div>
<div><div class="lab">② 3초 뒤 — 작게 줄어듦 (평소 모습)</div>{screen('mini')}</div>
<div><div class="lab">③ 마우스를 올리면 다시 펼침 · 누르면 연결 정보 창</div>{screen('hover')}</div>
<div><div class="lab">④ 보기 전용일 때 (노란 점)</div>{screen('view')}</div>
</div>
<div class="note">• 반투명·작은 크기로 화면을 가리지 않음, 위치는 왼쪽 위 고정(상단 도구 막대와 겹치지 않게).<br>
• 문구: "전체 제어" → <b>조작 가능</b>, "SYSTEM 수신" → <b>로그인 화면까지 제어</b>. 화질 요약(GPU·해상도·fps)은 펼칠 때만.<br>
• 초록 점 = 정상 조작, 노란 점 = 보기 전용, 빨간 점 = 연결 불안정(재연결 중).</div></body></html>"""
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1550,"height":900},device_scale_factor=2)
    pg.set_content(html); pg.wait_for_timeout(300); pg.screenshot(path="C92-20261216-원격화면-상태표시-시안v1.png",full_page=True); b.close()
