import sys
from playwright.sync_api import sync_playwright

CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{width:360px;height:780px;background:linear-gradient(180deg,#16233f 0%,#0c1426 45%,#0a1020 100%);
 font-family:'Noto Sans CJK KR','Noto Sans KR',sans-serif;color:#e8eefc;overflow:hidden;position:relative}
.status{height:32px;display:flex;align-items:center;padding:0 14px;font-size:13px;color:#dfe6f5;font-weight:600}
.status .r{margin-left:auto;font-size:11px;opacity:.9}
.hdr{display:flex;align-items:center;padding:0 16px}
.logo{border-radius:9px;background:linear-gradient(135deg,#3d7bff,#1d3fb8);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800}
.title{font-weight:800;margin-left:10px;letter-spacing:-.3px}
.ib{margin-left:auto;display:flex;gap:9px}
.ib div{border-radius:11px;background:#1c2742;display:flex;align-items:center;justify-content:center;color:#c9d4ee}
.card{margin:0 15px;border-radius:18px;background:#1a2440;border:1px solid #2a3758}
.lbl{font-weight:700;color:#dbe3f6}
.inp{border-radius:14px;background:#0d1426;border:1px solid #243150;color:#6f7d9c;display:flex;align-items:center;padding:0 14px}
.btn{border-radius:14px;background:linear-gradient(180deg,#3b82ff,#1f5fe8);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #1846b3}
.recent{display:flex;align-items:center;color:#8a97b6}
.recent b{font-weight:500;color:#c7d1e8}
.mypc{display:flex;align-items:center;padding:0 20px}
.mypc .cnt{margin-left:auto;color:#5fa3ff}
.filter{display:flex;gap:8px;padding:0 15px}
.sel{flex:1;border-radius:16px;background:#0a0f1d;border:1.5px solid #e9eefb;display:flex;align-items:center;padding:0 16px;color:#e8eefc}
.sel:after{content:'⌄';margin-left:auto;color:#cfd8ee}
.cat{border-radius:14px;background:#3a4560;color:#e8eefc;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #252d40}
.grp{padding:0 20px;font-weight:700;color:#cdd6ea}
.row{margin:0 15px 8px;border-radius:18px;background:#1a2238;border:1px solid #2a3452;display:flex;align-items:center;padding:0 14px}
.pcic{width:38px;height:38px;border-radius:10px;background:linear-gradient(180deg,#5d6b80,#3c4658);border:1px solid #74839a;display:flex;align-items:center;justify-content:center;color:#e9eef7;font-size:17px}
.nm{margin-left:12px}
.nm .a{font-weight:800;font-size:15.5px;color:#eef3ff}
.nm .b{font-size:11.5px;margin-top:3px;color:#9aa7c3}
.nm .b .on{color:#4f9bff;font-weight:700}.nm .b .g{color:#4ee0a0;font-weight:700}
.more{margin-left:auto;width:32px;height:32px;border-radius:9px;background:#232c44;color:#cbd5ea;display:flex;align-items:center;justify-content:center;letter-spacing:1px}
.cn{margin-left:10px;width:50px;height:34px;border-radius:12px;background:linear-gradient(180deg,#3b82ff,#1f5fe8);color:#fff;font-weight:800;font-size:13.5px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 0 #1846b3}
.hint{position:absolute;bottom:40px;left:0;right:0;padding:7px 0;background:#0a1020;text-align:center;font-size:11.5px;color:#8d99b5}
.nav{position:absolute;bottom:0;left:0;right:0;height:40px;background:#0f1730;display:flex;justify-content:space-around;align-items:center;color:#cfd8ee;font-size:16px}
.tag{position:absolute;top:7px;left:50%;transform:translateX(-50%);background:#ffcf3d;color:#111;font-weight:800;font-size:11px;padding:3px 8px;border-radius:8px;z-index:5}
.gain{position:absolute;left:8px;right:8px;border:2px dashed #ffcf3d;border-radius:10px;pointer-events:none}
"""

PCS = [("MAIN-SIDE","무인 원격",False),("마트매입반품PC","무인 원격",False),("SERVERPC","무인기기",True),
       ("Home pc","무인기기",True),("POS-01 여락정식당","무인기기",True),("POS-03 정육점포스","무인기기",True),
       ("(예시) 계산대1","무인기기",True),("(예시) 계산대2","무인기기",True),("(예시) 사무실PC","무인 원격",False)]

def rows(h):
    out=[]
    for i,(n,m,dev) in enumerate(PCS):
        if i==4: out.append(f'<div class="grp" style="height:24px;font-size:13px;margin:4px 0 4px">포스</div>')
        mm = f'<span class="g">{m}</span>' if dev else m
        out.append(f'<div class="row" style="height:{h}px"><div class="pcic">▭</div><div class="nm"><div class="a">{n}</div>'
                   f'<div class="b"><span class="on">● 준비됨</span> · {mm} · v92.0.83</div></div><div class="more">···</div><div class="cn">연결</div></div>')
    return "".join(out)

def page(variant):
    s=['<div class="status">4:00<span class="r">5G ▂▄▆ 37%</span></div>']
    if variant=="now":
        s.append('<div class="tag">현재</div>')
        s.append('<div class="hdr" style="height:56px"><div class="logo" style="width:34px;height:34px;font-size:13px">SY</div><div class="title" style="font-size:19px">SY Connect</div>'
                 '<div class="ib"><div style="width:34px;height:34px">⌕</div><div style="width:34px;height:34px">↻</div><div style="width:34px;height:34px">⚙</div></div></div>')
        s.append('<div class="card" style="margin-top:10px;padding:14px"><div class="lbl" style="font-size:14px">연결 번호로 원격</div>'
                 '<div style="display:flex;gap:9px;margin-top:12px"><div class="inp" style="flex:1;height:42px;font-size:14px">연결 번호 또는 PC ID</div><div class="btn" style="width:98px;height:42px;font-size:15px">원격 연결</div></div>'
                 '<div class="recent" style="margin-top:12px;font-size:12px;gap:22px">최근 <b>B93-2L4-J74</b><b>4A3-0L1-15R</b></div></div>')
        s.append('<div class="mypc" style="height:46px;margin-top:10px;font-size:14px">내 PC<span class="cnt" style="font-size:13px">6대 · 온라인 6</span></div>')
        s.append('<div class="filter"><div class="sel" style="height:42px;font-size:14px">전체</div><div class="cat" style="width:70px;height:34px;margin-top:4px;font-size:13px">분류 관리</div></div>')
        s.append('<div class="grp" style="height:30px;margin-top:14px;font-size:13px">내pc</div>')
        s.append(rows(60))
    elif variant=="a":
        s.append('<div class="tag">A안 · 압축형</div>')
        s.append('<div class="hdr" style="height:44px"><div class="logo" style="width:28px;height:28px;font-size:11px">SY</div><div class="title" style="font-size:16.5px">SY Connect</div>'
                 '<div class="ib" style="gap:7px"><div style="width:30px;height:30px">⌕</div><div style="width:30px;height:30px">↻</div><div style="width:30px;height:30px">⚙</div></div></div>')
        s.append('<div class="card" style="margin-top:4px;padding:9px 10px"><div style="display:flex;gap:7px"><div class="inp" style="flex:1;height:36px;font-size:13px">연결 번호 또는 PC ID</div><div class="btn" style="width:84px;height:36px;font-size:13.5px">원격 연결</div></div>'
                 '<div class="recent" style="margin-top:7px;font-size:11px;gap:16px">최근 <b>B93-2L4-J74</b><b>4A3-0L1-15R</b></div></div>')
        s.append('<div class="filter" style="margin-top:8px;align-items:center"><div class="sel" style="height:34px;font-size:13px;border-width:1.2px">전체 · 6대 · 온라인 6</div><div class="cat" style="width:64px;height:30px;font-size:12px">분류 관리</div></div>')
        s.append('<div class="grp" style="height:22px;margin-top:8px;font-size:12.5px">내pc</div>')
        s.append(rows(56))
    else:
        s.append('<div class="tag">B안 · 최소형</div>')
        s.append('<div class="hdr" style="height:42px"><div class="logo" style="width:26px;height:26px;font-size:10px">SY</div><div class="title" style="font-size:16px">SY Connect</div>'
                 '<div class="ib" style="gap:7px"><div style="width:30px;height:30px">⌕</div><div style="width:30px;height:30px">↻</div><div style="width:30px;height:30px">⚙</div></div></div>')
        s.append('<div style="display:flex;gap:7px;margin:2px 15px 0"><div class="inp" style="flex:1;height:36px;font-size:13px;border-radius:12px">연결 번호 또는 PC ID  <span style="margin-left:auto;font-size:11px;color:#8a97b6">최근 ▾</span></div><div class="btn" style="width:80px;height:36px;font-size:13px;border-radius:12px">원격 연결</div></div>')
        s.append('<div class="filter" style="margin-top:8px;align-items:center"><div class="sel" style="height:34px;font-size:13px;border-width:1.2px">전체 · 6대 · 온라인 6</div><div class="cat" style="width:64px;height:30px;font-size:12px">분류 관리</div></div>')
        s.append('<div class="grp" style="height:22px;margin-top:8px;font-size:12.5px">내pc</div>')
        s.append(rows(56))
    s.append('<div class="hint">PC 줄을 누르면 연결 · 길게 누르거나 더보기를 누르면 메뉴</div>')
    s.append('<div class="nav"><span>|||</span><span>○</span><span>‹</span></div>')
    return f"<html><head><meta charset='utf-8'><style>{CSS}</style></head><body>{''.join(s)}</body></html>"

with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(viewport={"width":360,"height":780},device_scale_factor=3)
    for v in ["now","a","b"]:
        pg.set_content(page(v)); pg.wait_for_timeout(300)
        pg.screenshot(path=f"/home/claude/rmd/topbar/{v}.png")
        # where does first row start
        y=pg.evaluate("document.querySelector('.row').getBoundingClientRect().top")
        n=pg.evaluate("[...document.querySelectorAll('.row')].filter(r=>r.getBoundingClientRect().bottom<780-60).length")
        print(v, "list starts", round(y), "visible rows", n)
    b.close()
