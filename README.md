# SY 아케이드 C91 (sy-arcade-c91)

브라우저에서 바로 즐기는 아케이드 게임 모음입니다. 게임 파일과 협력 작업 기록, NAS 자료실 도구를 함께 관리합니다.

## 게임 목록

| 게임 | 파일 |
| --- | --- |
| 다람쥐 탑 등반 | `arcade/towers.html` |
| 토리의 우주여행 | `arcade/galaxy-eagle.html` |
| 프리즘 벽돌깨기 | `arcade/brick.html` |
| 오목 | `arcade/omok.html` |
| 토리의 슈팅 샷 | `arcade/squadron.html` |
| 토리의 점프 러시 | `arcade/sky-hopper.html` |

시작 화면은 `arcade/index.html`입니다.

## 폴더 안내

- `arcade/`: 게임 파일, 그림, 설명서(`설명서.txt`)가 있습니다. `시안/` 폴더는 참고용 그림이라 빌드에서 제외됩니다.
- `coop/`: Claude와 GPT가 주고받는 요청과 답변, 올리기 계획 파일이 있습니다.
- `docs/`: 다람쥐 그림 작업 지시서(PDF)가 있습니다.
- `tools/`: NAS 자료실 도구(`nas_library.py`)와 정리·내보내기 계획 파일이 있습니다.
- `.github/workflows/`: 자동 실행 설정이 있습니다.

## 로컬에서 실행하기

`arcade` 폴더에서 `python3 -m http.server 8000`을 실행한 뒤, 브라우저에서 `http://localhost:8000`을 엽니다.

## 자동 실행

- **WebDAV 동기화**: `main`에 올라갈 때마다 게임 빌드 ZIP, 설명서.txt, 지시서 PDF를 NAS의 `004 게임폴더`에 올립니다. 같은 이름의 파일이 있으면 새 내용으로 바뀝니다.
- **NAS 자료실**: Actions 탭에서 수동으로만 실행합니다. 목록 읽기, 정리, 내보내기, 읽기, 올리기 중 하나를 고릅니다. 정리는 옮기기만 하고 지우지 않으며, 올리기는 같은 이름의 파일이 있으면 건너뜁니다.

## 비밀 정보

접속 주소, 계정, 비밀번호는 저장소에 적지 않습니다. GitHub Secrets(`WEBDAV_URL`, `WEBDAV_USER`, `WEBDAV_PASS`)에만 보관합니다.
