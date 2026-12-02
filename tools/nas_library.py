#!/usr/bin/env python3
"""NAS 자료실 도구 (GitHub Actions에서만 실행합니다).

fetch    : 004 게임폴더 아래의 목록을 만들고 파일을 내려받습니다. 읽기만 합니다.
organize : 계획 파일(JSON)대로 폴더를 만들고 파일을 옮깁니다.
           파일은 지우지 않습니다. 같은 이름이 이미 있으면 덮어쓰지 않고 건너뜁니다(Overwrite: F).
export   : 계획 파일의 "export" 목록에 적힌 파일만 내려받습니다. 읽기만 합니다.
read     : 계획 파일의 "read" 목록 폴더 안의 목록과 text 파일 내용을 로그에 출력합니다. 읽기만 합니다.
put      : 계획 파일의 "put" 목록대로 저장소 파일을 NAS 폴더에 올립니다. 같은 이름이 있으면 건너뜁니다(덮어쓰지 않음).
zip      : 계획 파일의 "zip" 목록대로 저장소 폴더를 ZIP 한 개로 묶어 NAS 폴더에 올립니다. 버전은 파일 이름에 적습니다(예: SY 아케이드 C91 완성게임 v1.0.zip). 같은 이름이 있으면 건너뜁니다.
"""
import argparse
import base64
import json
import os
import pathlib
import tempfile
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

ROOT = "004 게임폴더"
DAV = "{DAV:}"
PROPFIND_BODY = (
    b'<?xml version="1.0" encoding="utf-8"?>'
    b'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/></d:prop></d:propfind>'
)


def base_url():
    return os.environ["WEBDAV_URL"].rstrip("/") + "/"


def auth_value():
    raw = f'{os.environ["WEBDAV_USER"]}:{os.environ["WEBDAV_PASS"]}'.encode("utf-8")
    return "Basic " + base64.b64encode(raw).decode("ascii")


def url_for(segments, folder=False):
    url = base_url() + "/".join(urllib.parse.quote(s, safe="") for s in segments)
    return url + "/" if folder else url


def call(method, url, headers=None, body=None):
    req_headers = {"Authorization": auth_value()}
    req_headers.update(headers or {})
    req = urllib.request.Request(url, data=body, method=method, headers=req_headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()


def list_dir(segments):
    status, body = call(
        "PROPFIND",
        url_for(segments, folder=True),
        headers={"Depth": "1", "Content-Type": "application/xml; charset=utf-8"},
        body=PROPFIND_BODY,
    )
    if status not in (200, 207):
        raise SystemExit(f"목록 읽기 실패 {status}: {'/'.join(segments)}")
    target = "/".join(segments)
    entries = []
    for resp in ET.fromstring(body).findall(DAV + "response"):
        href = urllib.parse.unquote(resp.findtext(DAV + "href") or "").rstrip("/")
        if href == target or href.endswith("/" + target):
            continue  # 폴더 자기 자신은 건너뜀
        prop = resp.find(f"{DAV}propstat/{DAV}prop")
        is_dir = prop is not None and prop.find(f"{DAV}resourcetype/{DAV}collection") is not None
        size = prop.findtext(f"{DAV}getcontentlength") if prop is not None else None
        entries.append({"name": href.split("/")[-1], "dir": is_dir, "size": int(size or 0)})
    return entries


def collect(segments, depth=0, max_depth=5):
    found = []
    for entry in list_dir(segments):
        child = segments + [entry["name"]]
        found.append({"path": "/".join(child), "segments": child, "dir": entry["dir"], "size": entry["size"]})
        if entry["dir"] and depth + 1 < max_depth:
            found.extend(collect(child, depth + 1, max_depth))
    return found


def listing_lines(items):
    return [
        ("[폴더] " if it["dir"] else f"[파일 {it['size']:,}바이트] ") + it["path"]
        for it in items
    ]


def fetch(out):
    items = collect([ROOT])
    lines = listing_lines(items)
    (out / "listing.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    total = 0
    for it in items:
        if it["dir"]:
            continue
        status, data = call("GET", url_for(it["segments"]))
        if status != 200:
            print(f"내려받기 실패 {status}: {it['path']}")
            continue
        dest = out / "files" / it["path"]
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        total += len(data)
    print(f"파일 내려받기 완료: {total:,} bytes")


def organize(plan_path, out, dry_run):
    plan = json.loads(pathlib.Path(plan_path).read_text(encoding="utf-8"))
    existing = set()
    if dry_run:
        existing = {it["path"] for it in collect([ROOT]) if not it["dir"]}
    log = []
    for folder in plan.get("folders", []):
        parts = folder.split("/")
        for i in range(1, len(parts) + 1):
            here = parts[:i]
            if dry_run:
                log.append(f"[미리보기] 폴더 확인/만들기: {'/'.join(here)}")
                continue
            status, _ = call("MKCOL", url_for(here, folder=True))
            log.append(f"폴더 {'/'.join(here)} -> {status} (201=새로 만듦, 405=이미 있음)")
    for move in plan.get("moves", []):
        src = move["from"].split("/")
        dst = move["to"].split("/")
        if dry_run:
            state = "있음" if move["from"] in existing else "없음(건너뜀)"
            log.append(f"[미리보기] {state}: {move['from']}  ->  {move['to']}")
            continue
        status, _ = call("MOVE", url_for(src), headers={"Destination": url_for(dst), "Overwrite": "F"})
        log.append(f"이동 {move['from']}  ->  {move['to']} -> {status} (201/204=완료, 412=같은 이름 있음)")
    text = "\n".join(log) + "\n"
    print(text)
    (out / "organize-log.txt").write_text(text, encoding="utf-8")
    if not dry_run:
        lines = listing_lines(collect([ROOT]))
        (out / "listing-after.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
        print("정리 후 목록:")
        print("\n".join(lines))


def export(plan_path, out):
    spec = json.loads(pathlib.Path(plan_path).read_text(encoding="utf-8"))
    for item in spec.get("export", []):
        status, data = call("GET", url_for(item["from"].split("/")))
        if status != 200:
            raise SystemExit(f"내려받기 실패 {status}: {item['from']}")
        target = out / item["to"]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        print(f"받음 {len(data):,}바이트: {item['to']}")


def read_folders(plan_path, out):
    """읽기 전용: 폴더 목록과 작은 text 파일(.txt, .md) 내용을 로그에 출력한다."""
    spec = json.loads(pathlib.Path(plan_path).read_text(encoding="utf-8"))
    chunks = []
    for folder in spec.get("read", []):
        items = collect(folder.split("/"), max_depth=3)
        chunks.append(f"[폴더] {folder}")
        chunks.extend(listing_lines(items))
        for it in items:
            if it["dir"] or not it["path"].lower().endswith((".txt", ".md")):
                continue
            if it["size"] > 200_000:
                chunks.append(f"(큰 파일이라 건너뜀: {it['path']})")
                continue
            status, data = call("GET", url_for(it["segments"]))
            if status != 200:
                chunks.append(f"읽기 실패 {status}: {it['path']}")
                continue
            chunks.append(f"===== 시작: {it['path']} =====")
            chunks.append(data.decode("utf-8", errors="replace").rstrip("\n"))
            chunks.append(f"===== 끝: {it['path']} =====")
    text = "\n".join(chunks) + "\n"
    print(text)
    (out / "read-log.txt").write_text(text, encoding="utf-8")


CONTENT_TYPES = {
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def nfc(text):
    """한글 자모 조합 방식(NFC/NFD)이 달라도 같은 이름으로 비교하도록 맞춘다."""
    return unicodedata.normalize("NFC", text)


def build_zip(src, exclude, dest, wrap=None, extra=()):
    """저장소의 src 폴더를 ZIP 한 개로 묶는다. exclude에 든 맨 위 폴더는 넣지 않는다.
    wrap을 주면 모든 파일을 그 이름의 폴더 안에 넣는다(예: 게임 파일/).
    extra는 ZIP 맨 위에 따로 넣을 파일 목록이다({"from": 저장소 파일, "name": ZIP 안의 이름}).
    웹DAV 동기화가 만드는 빌드(zip -x "시안/*")와 같은 구조로 넣는다."""
    root = pathlib.Path(src)
    prefix = wrap.strip("/") + "/" if wrap else ""
    count = 0
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(root.rglob("*")):
            rel = path.relative_to(root)
            if path.is_dir() or rel.parts[0] in exclude:
                continue
            zf.write(path, prefix + rel.as_posix())
            count += 1
        for item in extra:
            zf.write(item["from"], item["name"])
            count += 1
    return count


def put(plan_path, out):
    """저장소의 파일을 NAS 폴더에 올린다. 같은 이름이 이미 있으면 덮어쓰지 않고 건너뛴다."""
    spec = json.loads(pathlib.Path(plan_path).read_text(encoding="utf-8"))
    log = []
    failed = False
    for folder in spec.get("mkcol", []):
        parts = folder.split("/")
        for i in range(1, len(parts) + 1):
            status, _ = call("MKCOL", url_for(parts[:i], folder=True))
            log.append(f"폴더 {'/'.join(parts[:i])} -> {status} (201=새로 만듦, 405=이미 있음)")
    for item in spec.get("put", []):
        local = pathlib.Path(item["local"])
        data = local.read_bytes()
        segments = item["remote"].split("/")
        parent, name = segments[:-1], segments[-1]
        names = {nfc(e["name"]) for e in list_dir(parent)}
        if nfc(name) in names:
            log.append(f"건너뜀 (이미 있음): {item['remote']}")
            continue
        ctype = CONTENT_TYPES.get(local.suffix.lower(), "application/octet-stream")
        status, _ = call("PUT", url_for(segments), headers={"Content-Type": ctype}, body=data)
        ok = status in (200, 201, 204)
        failed = failed or not ok
        log.append(f"{'올림' if ok else '실패'} {status}: {item['remote']} ({len(data):,}바이트)")
    for item in spec.get("zip", []):
        # 저장소 폴더를 ZIP 한 개로 묶어 올린다. 묶은 파일은 임시 폴더에만 두고 저장소에는 남기지 않는다.
        segments = item["remote"].split("/")
        parent, name = segments[:-1], segments[-1]
        names = {nfc(e["name"]) for e in list_dir(parent)}
        if nfc(name) in names:
            log.append(f"건너뜀 (이미 있음): {item['remote']}")
            continue
        with tempfile.TemporaryDirectory() as tmp:
            zip_path = pathlib.Path(tmp) / "build.zip"
            count = build_zip(item["from"], set(item.get("exclude", [])), zip_path,
                              wrap=item.get("wrap"), extra=item.get("extra", []))
            if count == 0:
                raise SystemExit(f"묶을 파일이 없습니다: {item['from']}")
            data = zip_path.read_bytes()
        status, _ = call("PUT", url_for(segments), headers={"Content-Type": "application/zip"}, body=data)
        ok = status in (200, 201, 204)
        failed = failed or not ok
        log.append(f"{'올림' if ok else '실패'} {status}: {item['remote']} (ZIP {count}개 파일, {len(data):,}바이트)")
    text = "\n".join(log) + "\n"
    print(text)
    (out / "put-log.txt").write_text(text, encoding="utf-8")
    if failed:
        raise SystemExit("일부 파일을 올리지 못했습니다. 위 로그를 확인하세요.")


def main():
    parser = argparse.ArgumentParser(description="NAS 자료실 도구")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_fetch = sub.add_parser("fetch")
    p_fetch.add_argument("--out", required=True)
    p_org = sub.add_parser("organize")
    p_org.add_argument("--plan", required=True)
    p_org.add_argument("--out", required=True)
    p_org.add_argument("--dry-run", action="store_true")
    p_exp = sub.add_parser("export")
    p_exp.add_argument("--plan", required=True)
    p_exp.add_argument("--out", required=True)
    p_read = sub.add_parser("read")
    p_read.add_argument("--plan", required=True)
    p_read.add_argument("--out", required=True)
    p_put = sub.add_parser("put")
    p_put.add_argument("--plan", required=True)
    p_put.add_argument("--out", required=True)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    if args.cmd == "fetch":
        fetch(out)
    elif args.cmd == "export":
        export(args.plan, out)
    elif args.cmd == "read":
        read_folders(args.plan, out)
    elif args.cmd == "put":
        put(args.plan, out)
    else:
        organize(args.plan, out, args.dry_run)


if __name__ == "__main__":
    main()
