# SY Connect 연결 규칙서 v3.4 (CONNECTION_SPEC_v3)

- 작성: 2026-12-14 · Claude (사장님 지시) · 기준 문서: 이 파일 하나. 대화 요약·예전 문서보다 이 문서가 우선.
- 적용 대상: Windows 뷰어(데스크톱), Android 뷰어(viewer.js), 받는 PC(Windows SYSTEM 서비스·사용자 앱, C# SIPSorcery), 운영 서버(사이트 관문 server.py, 중계 remote-support.mjs, TURN).
- 목표: **상용 원격 프로그램(TeamViewer·AnyDesk)처럼 모든 PC·모든 망에서 접속.** 운영 측정 기준 접속 성공률 99% 이상(3단계 목표 99.9%).
- 표기: [현재] 구현 확인됨 · [필수] 이번에 구현 · [다음] 다음 단계.

---

## 0. 원칙 7가지 (절대 규칙)
1. **시도 번호(attempt_id)는 서버만 발급한다.** 클라이언트는 추측해서 먼저 끊거나 재전송하지 않는다. "끊긴 것 같다"면 서버에 새 시도를 **요청**만 한다.
2. **409는 오류가 아니라 동기화 신호다.** 받으면 먼저 상태를 확인하고(3장 표), 확인 전에는 지금 연결을 끊지 않는다.
3. **데스크톱·Android·받는 PC는 같은 판단 규칙(상태 기계)을 쓴다.** OS별로 다른 부분(Android 망 변경 감지, Windows 서비스)은 바깥에 얇게 둔다.
4. **복구는 싼 것부터:** 기다림 → ICE Restart(길만 다시 찾기) → 새 시도 전체 재협상 → 포기.
5. **재시도에는 잠금(동시 1개)·최대 횟수·전체 제한 시간·지터 백오프**가 반드시 있다. 사용자가 닫으면 즉시 멈춘다.
6. **실패마다 단계(stage)와 사유 코드(reason_code)를 기록한다.** 토큰·IP·개인정보는 기록하지 않는다.
7. **서버는 멱등이다.** 같은 요청이 두 번 오면 409가 아니라 처음과 같은 200을 돌려준다.

---

## 1. 모든 PC·모든 망에서 붙기 위한 연결 길 (Transport Ladder)
모든 후보를 **동시에 모으고**(병렬 ICE), 되는 길을 바로 쓴다. 한 길이 막혀도 다른 길로 자동 전환.

| 순위 | 길 | 막히는 환경 | 상태 |
|---|---|---|---|
| 1 | 같은 공유기(LAN) 직접 | — | [현재] |
| 2 | STUN으로 공인 주소 확인 후 P2P(UDP) | 대칭 NAT, 통신사 CGNAT | [현재] |
| 3 | TURN UDP (3479) | UDP 차단 방화벽 | [현재] 안내됨, 할당 성공 여부 현장 대조 필요 |
| 4 | TURN TCP (3479) | 3479 포트 차단 | [현재] 안내됨 |
| 5 | **TURNS (TLS, 443)** | 회사·관공서·병원(443만 허용, DPI) | [필수] NAS 443은 홈페이지·DSM 사용 중 → 별도 IP 또는 앞단 SNI 분기(Claude 확정) |
| 6 | IPv6 ↔ IPv4 | 모바일 IPv6 우선 + 매장 IPv4 공유기 | [다음] TURN 듀얼 스택 |

- 휴대폰(모바일 데이터)과 이중 NAT 감지 시: TURN 후보를 처음부터 함께 준비하고, 재협상 단계에서는 relay 우선.
- TURN 자격 증명은 짧은 수명의 임시 값(HMAC). 서버 시각과 비밀값이 TURN 서버와 일치해야 한다.


## 1-1. 최적 경로 선택 알고리즘 (연결 순서·우선순위)
상용 프로그램 방식: **"먼저 되는 길로 바로 화면을 띄우고, 뒤에서 더 좋은 길을 찾아 끊김 없이 갈아탄다."**
1. 시작(0초): 서버에 시도 요청 → attempt_id 받음 → LAN·STUN·TURN(UDP/TCP/TLS) 후보를 **동시에** 수집(Trickle ICE, 후보가 나오는 즉시 전송).
2. 첫 연결(목표 1초 이내): 가장 먼저 성공한 경로로 즉시 첫 화면 표시. 휴대폰·이중 NAT는 relay가 먼저 붙는 경우가 많으므로 relay를 기다리게 하지 않는다.
3. 경로 점수: 경로마다 RTT·손실률·대역폭을 측정. 점수 = RTT + 손실 가중치. 우선순위 동점이면 host > srflx(P2P) > relay-udp > relay-tcp > relay-tls.
4. 경로 승격(백그라운드): 연결 후에도 P2P 점검을 계속하고, P2P가 relay보다 점수가 좋으면 **화면 중단 없이** 갈아탄다(ICE 재지명). 반대로 P2P가 나빠지면 relay로 내려간다.
5. 망 변경: 2장·5장 표대로 ICE Restart → 같은 1~4 순서 반복.
6. 기록: 선택된 경로 종류·첫 화면까지 걸린 시간·승격 여부를 9장 형식으로 기록 → 환경별 최적 순서를 데이터로 조정.

## 2. PC 환경별 대체 경로 (Fallback)
| 종류 | 1순위 | 실패 시 | 상태 |
|---|---|---|---|
| 화면 캡처 | DXGI(바뀐 부분만) | GDI | [현재] |
| 영상 압축 | 하드웨어 H.264(Media Foundation) | 소프트웨어 H.264 → JPEG | [현재] |
| Windows 화면 | SYSTEM 서비스가 활성 데스크톱 추적(로그인·잠금·UAC) | — | [현재] 현장 통과 |
| 모니터 없음·꺼짐 | 그래픽 드라이버 화면 | 하드웨어 더미 플러그(가상 디스플레이 드라이버는 제외) | [다음] |
| 다중 모니터·배율 | 모니터 배치 읽어 좌표 계산 | — | [현재] |
| 소리 | 시스템 소리 캡처 → Opus | 소리 없이 연결 유지 | [현재] |
| 느린 망 | 적응형 화질(RTT 200ms 초과 시 해상도·fps 낮춤, 오래된 프레임 버림) | — | [필수] |

---

## 3. 상태 정의
- 상태 벡터 S = (A, G, P, D)
  - A: attempt_id (서버 발급, 단조 증가)
  - G: ice_generation (같은 A 안에서 ICE Restart 횟수)
  - P: IDLE / FETCHING_STATE / NEGOTIATING / ICE_CHECKING / ACTIVE / RECOVERING / TERMINATED
  - D: NONE / MEDIA_ONLY / CONTROL_ONLY / FULL_HEALTHY
- 불변식
  1. A_local은 절대 줄지 않는다. A_server < A_local 응답은 늦은 패킷 → 버린다.
  2. 살아 있는 피어 연결은 언제나 최대 1개, 현재 (A, G)에 묶인다.
  3. 사용자 종료 후에는 어떤 콜백도 TERMINATED 이외로 바꿀 수 없다.
- **에폭(epoch):** 상태가 바뀔 때마다 1 증가. 비동기 요청을 보낼 때 epoch를 복사해 두고, 응답 시 다르면 무시.

## 4. 연결 성공·생존 판정
- 연결 성공: **첫 화면(키프레임) 표시 완료 AND 제어 채널 open.** (fps>0 조건 금지 — 정지 화면에서는 영상이 안 올 수 있음)
- 생존 확인: 제어 채널로 ping_interval_ms(1500)마다 ping/pong. ping_miss_limit(3)회 연속 무응답이면 OS 이벤트를 기다리지 않고 RECOVERING.
- 받는 PC도 같은 ping으로 뷰어 이탈을 판단해 SYSTEM 화면 전송·에이전트를 정리한다.

## 5. 상황별 대처표 (10가지)
### A. 409를 받았을 때 (먼저 끊지 않는다. 409 본문의 현재 번호, 없으면 /state 확인)
| # | 내 연결 | 서버 현재 | 원인 | 행동 |
|---|---|---|---|---|
| 1 | 정상 | 내 번호와 같음 | 늦게 온 중복 요청의 409 | **아무것도 안 함**(기록만) |
| 2 | 흔들림/끊김 | 같음 | 내 망만 흔들림 | 피어 유지 + ICE Restart |
| 3 | 무관 | 새 번호 | 상대·서버가 다음 시도로 감 | 기존 피어 안전 정리 → 새 번호로 재협상 |
| 4 | 무관 | 시도 없음/종료 | 세션 만료·종료 | 피어 정리 → 새 시도 요청(사용자 종료면 중단) |
### B. 망 이상 감지 시
| # | 감지 | 서버 현재 | 행동 |
|---|---|---|---|
| 5 | 짧은 끊김(ping 1~2회, disconnected 5초 이내) | 조회 전 | grace_period_ms(5000) 대기 |
| 6 | 망 전환(Wi-Fi↔5G, Android ConnectivityManager) 또는 유예 초과 | 같음 | ICE Restart (G+1) |
| 7 | failed 또는 ICE Restart 실패 | 새 번호 | 정리 → 새 번호로 재협상(모바일은 relay 우선) |
| 8 | failed 또는 ICE Restart 실패 | 시도 없음 | 새 시도 요청 → 백오프 루프 |
### C. 재시도 중
| # | 상황 | 행동 |
|---|---|---|
| 9 | 재시도 중 또 끊김/409 | 잠금으로 새 진입 차단(진행 중 1개만) + 기록 |
| 10 | max_retries(5) 초과 또는 max_duration_ms(180000) 초과 또는 사용자 닫기 | 타이머·피어 모두 정리, TERMINATED, "연결 실패" 표시, 최종 stage·reason 기록 |

백오프: backoff_base_ms(1000) → 2000 → 4000 … backoff_max_ms(8000), 각 단계 ±30% 무작위.
화면 표시: "다시 연결 중 (2/5)".

## 6. 심층 경계 조건 (8가지)
| # | 상황 | 규칙 |
|---|---|---|
| 1 | 양쪽 동시 offer(Glare) | Perfect Negotiation: **받는 PC = impolite(우선)**, 뷰어 = polite(충돌 시 rollback 후 받는 PC offer 수용) |
| 2 | 이전 시도의 ICE 후보가 늦게 도착 | 모든 offer/answer/candidate JSON 본문에 attempt_id·ice_generation 포함, 다르면 버림 |
| 3 | 죽은 피어 이벤트가 새 연결을 깸 | 정리 순서: JS(이벤트 핸들러 null → 트랙 stop → close), C#(이벤트 구독 해제 → 미디어 종료 → Close) |
| 4 | ICE Restart 중 409·시간 초과 | rollback하지 말고 그 피어 폐기 → 상태 확인 후 전체 재협상 |
| 5 | 망 전환 후 소켓이 조용히 죽음 | 4장 ping으로 4.5초 안에 감지 |
| 6 | /state 읽은 직후 상태가 바뀜 | 서버 응답에 state_version 포함, 409 본문에 최신 attempt_id·state_version |
| 7 | 잦은 재시도로 TURN 할당 고갈 | 백오프 준수, 재협상 시 relay 지정으로 STUN 탐색 생략 |
| 8 | 영상은 복구됐는데 제어 채널이 닫힘 | 연결 판정은 "첫 화면 AND 제어 채널 open"(4장) |

---

## 7. 서버 규칙 (Claude 담당)
1. attempt_id는 서버만 발급. 모든 응답에 현재 attempt_id·state_version 포함.
2. 409 본문: `{ reason, current_attempt_id, state_version, next: "new_attempt" | "wait" | "continue" }`. 409마다 한 줄 기록(시각, reason, 받은 번호, 현재 번호, 세션 ID 앞 6자. 토큰·IP 없음).
3. 같은 요청 중복 → 200 "이미 받음"(처음 결과 그대로).
4. 시도 번호는 헤더가 아니라 **JSON 본문**에 (관문이 헤더를 넘기지 않을 수 있음).
5. 세션 만료: /state 조회가 30~60초 끊기면 정리(10초 금지 — 휴대폰 백그라운드·엘리베이터).
6. **배포 규칙:** relay 경로·기능을 바꾸면 같은 배포에서 ① 사이트 관문 허용 목록 ② route-contract CI ③ 운영 /health 핵심 값(attendedSystemReceiver, bootReceiverLease, h264, systemAudio, directRecovery)이 이전과 같은지 확인. 하나라도 다르면 자동 되돌리기.
7. 운영 배포는 Claude가 백업·자동 되돌리기로 수행. 운영 /health와 시험용 컨테이너를 혼동하지 않는다.
8. 실패 기록을 받는 서버 경로를 만들면 관문 허용 목록에도 추가.
9. 설정값(8장)은 서버에서 내려받아 앱 업데이트 없이 조정.

## 8. 설정값 (서버에서 내려받음, 초기값)
```json
{ "ping_interval_ms": 1500, "ping_miss_limit": 3, "grace_period_ms": 5000,
  "backoff_base_ms": 1000, "backoff_max_ms": 8000, "max_retries": 5,
  "max_duration_ms": 180000, "session_expiry_ms": 45000, "rtt_degrade_ms": 200 }
```

## 9. 실패 기록 형식 (개인정보 없음)
- platform: android | desktop | host_windows
- attempt_id, ice_generation, retry_count, epoch
- stage: FETCH_STATE | OFFER_ANSWER | ICE_GATHERING | ICE_CHECKING | ICE_RESTART | HEARTBEAT_TIMEOUT | FIRST_FRAME | CONTROL_CHANNEL
- reason_code: HTTP_409_STALE | HTTP_404_ROUTE | ICE_FAILED | TURN_AUTH | PING_LOST | USER_ABORT | MAX_RETRY_EXCEEDED | SYSTEM_RECEIVER_OFF
- candidate_type(선택된 경로): host | srflx | relay-udp | relay-tcp | relay-tls
- elapsed_ms
- 운영에서 매일 접속 성공률·실패 단계 분포를 집계해 숫자(8장)를 조정.

---

## 10. 합격 기준 (시험 시나리오 — 시험본마다 통과/실패 표 필수)
| # | 시나리오 | 통과 기준 |
|---|---|---|
| 1 | 표준 접속 | 연결 클릭 → 첫 화면 + 마우스 제어 2.5초 이내 |
| 2 | 휴대폰 망 전환 | 원격 중 Wi-Fi 끄기 → 5G, 앱 재시작 없이 5초 안에 자동 복구 |
| 3 | 방화벽 극한 | UDP 전부 차단·TCP 443만 허용 망에서 TURNS로 접속 |
| 4 | 잠금·재부팅 | Win+L, 원격 재부팅 후 로그인 화면 보이고 비밀번호 입력 가능 |
| 5 | UAC | 관리자 권한 팝업에서 화면 유지·클릭 가능 |
| 6 | 정지 화면 30분 | 끊기지 않고 마우스 움직이면 즉시 반응 |
| 7 | 연타·지연 500ms | 409 반복 없이 한 번에 정상 연결 |
| 8 | 강제 종료 후 재접속 | 앱 강제 종료 1초 뒤 재실행해도 이전 세션 충돌 없이 연결 |
| 9 | 대표 환경 | Win10·Win11·오래된 POS·듀얼 모니터(배율 다름)·회사 방화벽·LTE/5G 각각 접속 |
| 10 | 상용 비교 | 같은 PC·망에서 TeamViewer/AnyDesk와 fps·클릭 반응·글자 선명도·데이터 사용량 숫자 비교 |

- 3장 대처표 1~10, 6장 경계 1~8은 **각각 자동 시험(CI)**으로 만든다. 서버 응답을 흉내 내서 순서를 재현(예: "정상 연결 중 늦은 409 → 끊지 않음"). 하나라도 실패하면 NAS 시험용 게시 금지.

## 11. 역할
- GPT: 뷰어(데스크톱·Android 공통 상태 기계), 받는 PC(C#) 대칭 구현, 자동 시험, 시험본 보고(위 표).
- Claude: 서버 규칙(7장), TURN(UDP/TCP/TLS 443), 운영 배포·되돌리기, 운영 로그 대조, 이 문서 관리.
- 사장님: 현장 시험(10장 1~9), 승인.

## 12. 현재 확인된 운영 사실 (2026-12-14 23:5x)
- 운영 relay 12-14 14:16 교체 후 /health attendedSystemReceiver=false (설정 파일은 true) → 새 코드 미반영, 수정 중. 집 PC "승인 200 후 영상 시간 초과"와 관련 가능성 큼.
- 관문 허용 목록에 없는 relay 경로 6개(recording-owner-login, registered-pc-catalog, registered-pc-catalog-erasure, catalog-connected, managed-pos-state, enable-otp) → 92.0.70 사용 여부 확인 후 추가.
- relay 409 반환 지점 31곳, 409 기록 없음 → 7장 2번으로 해결.
- TURN: 3479 UDP·TCP 안내, TURN 컨테이너 12-10부터 실행, 최근 2시간 할당 성공 기록 0건(첫 401은 정상) → 집 PC 시험 시각에 대조.

---

## 13. 제품 요건 (운영·안전장치) — v3.2 추가 (사장님 승인 2026-12-15)
| 번호 | 항목 | 요구 기준·합격 조건 |
|---|---|---|
| 13-1 | 받는 PC 절전 방지 | 무인 원격이 켜진 PC는 서비스 실행 중 시스템 절전 진입 차단(SetThreadExecutionState 등). 환경설정에 켜기/끄기(무인 PC 기본 켬). 모니터 끄기는 허용. |
| 13-2 | 서비스 비정상 종료 자동 복구 | 설치 시 Windows 서비스 복구 옵션 자동 등록(실패 시 1분 뒤 재시작, 재시도 포함). 기존 0.5초 에이전트 재기동 규칙과 함께. |
| 13-3 | 클립보드 크기 제한 | 큰 그림·긴 텍스트가 제어·영상 채널을 막지 않도록 상한 설정 또는 별도 채널·조각 전송. |
| 13-4 | 무인 자동 업데이트 | Windows 받는 PC: 대기 중 새 버전 감지 → 사용자 개입 없이 업데이트 → 서비스 재기동(서명·해시 확인 필수). Android: 업데이트 확인 주소가 404 없이 최신 배포와 연결. |
| 13-5 | 중계 서버 예비 경로 구조 | 지금은 NAS 1대여도 중계·TURN 주소를 목록(배열)으로 받아 순서대로 우회할 수 있게 구조를 열어 둔다. |
| 13-6 | DTLS 암호 지문 확인 | 화면은 DTLS-SRTP로 양 끝에서만 풀린다(중계 서버에서 볼 수 없음). SDP a=fingerprint와 실제 DTLS 인증서 지문 일치 검증을 끄지 않는다(SIPSorcery 설정 포함). 시그널링은 HTTPS + 서버 인증 토큰으로만. |
보고 형식: 항목마다 [있음/일부/없음] + 근거(파일·함수 위치) + 없으면 넣을 방법.

---

## 14. 미디어 규칙과 품질 계측 — v3.3 추가
### 14-1. 첫 화면 1초 시간 예산 (목표, 실측으로 조정)
| 구간 | 목표 | 누적 | 넘으면 확인 |
|---|---|---|---|
| 시그널링(/state + offer/answer) | 150ms | 150 | 관문 경유 지연, keep-alive |
| ICE 후보 수집·경로 확정 | 250ms | 400 | Trickle ICE, 모바일·이중 NAT는 150ms에 relay 동시 |
| DTLS + 제어 채널 open | 200ms | 600 | UDP 손실(DTLS 재전송 1초) → TURN 경로 |
| 받는 PC 즉시 키프레임 | 50ms | 650 | 제어 채널 open 즉시 뷰어가 force_idr 요청 |
| 첫 프레임 전송·디코딩·표시 | 200ms | 850 | 첫 키프레임 크기, 지터 버퍼 0 |

### 14-2. 받는 PC(C#) 인코더·전송
- Media Foundation H.264: 저지연 모드 켬(CODECAPI_AVLowLatencyMode), B-프레임 0, 선행 분석 없음. 호환을 위해 Constrained Baseline 우선(안 되면 Main). x264는 쓰지 않음(GPL).
- 키프레임 즉시 생성: 연결 직후, 뷰어 요청(force_idr·PLI·FIR), 데스크톱 전환(로그인·UAC) 때.
- 시작은 가볍게: 첫 1.5초 1.2Mbps·해상도 0.75배(첫 키프레임 약 35KB 이하) → RTT<100ms·손실<1%면 목표(4~8Mbps, 원본 해상도)로 2~3초에 걸쳐 올림.
- 화질 자동 조절은 **C#에서 직접 구현**(SIPSorcery에는 브라우저의 GCC·degradationPreference가 없음): 뷰어의 RTCP 수신 보고와 1.5초 ping RTT·손실을 보고 판단. 원칙: 반응 속도 우선(망이 느리면 해상도·화질부터 낮추고 fps는 지킴), CPU 부족과 망 부족을 구분해 기록.
- RTP 패킷 크기 1200바이트 이하(H.264 FU-A 분할) — 모바일·VPN MTU 대비.
- 손실 복구: NACK + 키프레임 재요청 먼저. FEC는 H.264 지원이 들쭉날쭉하므로 [다음].
- playout-delay RTP 확장(min 0, max 0, 단위 10ms)은 [다음] — 뷰어 jitterBufferTarget=0을 먼저 적용.

### 14-3. 뷰어(데스크톱·Android 공통)
- 영상 수신 즉시 `receiver.jitterBufferTarget = 0`(ms, 표준), 있으면 `playoutDelayHint = 0`(Chrome 전용, 초 단위). 예외는 무시.
- 1.5초마다 getStats 계측. **누적값이 아니라 직전 계측과의 차이로** 손실률·지터 버퍼 지연 계산(누적값으로 계산하면 오래된 손실이 계속 남음).
- 선택된 경로 종류는 **로컬·원격 후보 둘 다** 기록(어느 쪽이 relay인지 구분).
- 신호등 기준(조정 가능, 서버 설정값):
| 지표 | 정상 | 주의 | 장애 |
|---|---|---|---|
| RTT | <150ms | 150~300 | >300 |
| 손실률(구간) | <1% | 1~5% | >5% |
| 지터 | <30ms | 30~100 | >100 |
| 지터 버퍼 지연(구간) | <20ms | 20~60 | >100 |
- 경로 점수(0~100) = 100 − min(40, RTT/5) − min(40, 손실%×8) − min(20, 버퍼지연/5) → 1-1장 승격·강등 판단에 사용.

### 14-4. 성공한 연결도 기록 (9장에 추가)
t_first_frame_ms(목표 <1000), selected_candidate(local/remote), avg_rtt_ms, avg_loss_pct, avg_jb_delay_ms, 화질 단계 변경 횟수. 매장·통신사별 비교에 사용.
- 상용 프로그램 벤치마크 수치(Parsec 등)는 참고용. 목표는 **같은 PC·망에서 직접 잰 비교값**(10장 10번)으로 정한다.

## 15. TURN 서버 운영 기준 (Claude 담당) — v3.3 추가
| 항목 | 기준 | 이유 |
|---|---|---|
| 인증 | **use-auth-secret + static-auth-secret**(REST API HMAC 임시 자격 증명), fingerprint 켬 | relay가 HMAC 임시 값을 발급하므로. lt-cred-mech 고정 사용자 방식과 혼동 금지 |
| stale-nonce | 600 | 모바일 재인증 왕복 줄임 |
| 수명 | max-allocate-lifetime 3600, channel-lifetime 600 | 비정상 종료 세션의 포트 회수 |
| 보안 | no-loopback-peers, no-multicast-peers, NAS 내부망 대역 denied-peer-ip | TURN을 거쳐 NAS 내부망으로 들어오는 공격 차단. 단, 같은 공유기 안 PC끼리 relay로 붙는 경우를 시험 후 적용 |
| 대역폭 | max-bps 0(무제한) 또는 연결당 15Mbps | 고해상도 스크롤 때 TURN이 패킷을 버리지 않게 |
| 포트 | UDP·TCP 3479 [현재], TLS 443(TURNS) [필수: 별도 IP 또는 SNI 분기] | 1장 연결 길 3~5 |
| 기록 | 할당 성공·실패를 시각과 함께 남김(IP·사용자 정보 마스킹) | 16장 대조 |

## 16. 장애 대조 3단계 (1분 안에 원인 찾기)
1. 서버(t0): attempt_id 발급 시각, 운영 /health 핵심 값(attendedSystemReceiver 등), 409 때 반환한 current_attempt_id.
2. TURN(t0+0.2s): ALLOCATE 성공·CHANNEL_BIND 여부. **401 한 번 뒤 성공이 정상.** 401만 있고 끝나면 HMAC 비밀값 불일치 또는 포트 차단.
3. 뷰어(t0+1s): t_first_frame_ms, 선택 경로(local/remote), 지터 버퍼 지연.

---

## 17. 현장 호환성과 운영 안전 — v3.4 추가 (사장님 승인 2026-12-15)
| 번호 | 항목 | 요구 기준·합격 조건 | 단계 |
|---|---|---|---|
| 17-1 | 백신·보안 프로그램 공존 | 국내 매장·회사 PC의 보안 프로그램(AhnLab V3, 매직라인, 이니텍 등)이 있어도 설치·실행·접속 유지. 대책: 코드 서명 인증서(EV 권장)로 설치본·서비스·업데이트 서명, 국내 백신사 오탐 신고·허용 등록, 대표 백신 설치 PC로 정기 시험. 차단되면 원인(어느 백신, 어떤 동작)을 기록. | 1단계 |
| 17-2 | 지원 Windows 범위 | 지원 범위를 문서로 확정(예: Windows 10·11, 필요 시 7/POSReady). 범위마다 화면 캡처(Win8 미만은 DXGI 없음 → GDI), .NET 런타임, 인코더(하드웨어 없으면 소프트웨어/JPEG) 대체 경로를 명시하고 해당 OS PC로 시험. 범위 밖이면 설치 시 안내. | 1단계 |
| 17-3 | 단계적 배포(조금씩 내보내기) | 새 버전은 일부 PC(예: 5% → 25% → 100%)에만 먼저. 각 단계에서 접속 성공률·첫 화면 시간이 이전 버전보다 나빠지면 자동 중단·되돌리기. 서버 배포도 같은 원칙(배포 직후 /health·관문 경로 비교). | 3단계 |
| 17-4 | 서버 감시·알림 | relay·관문·TURN 생존과 /health 핵심 값, 접속 성공률 급락을 1분 주기로 확인. 이상 시 사장님 휴대폰으로 알림(밤 9시~아침 8시는 소리 없이). | 3단계(0단계에 최소 감시 먼저) |
| 17-5 | 무단 접속 방어 | 연결 번호·PIN 대입 시도 횟수 제한(계정·기기·IP 기준, 실패 누적 시 대기 시간 증가), 무인 PC 접속 시 받는 PC와 소유 계정에 알림, 낯선 기기·지역 접속은 확인 요구, 접속 기록 보존. | 3단계 |
| 17-6 | 고객 지원 도구 | 앱의 "진단 보내기" 한 번으로 최근 연결 기록(9장 형식, 개인정보 없음)과 환경 정보(OS, 백신 종류, 그래픽, 망 종류)를 지원 서버로 전송. 지원자는 해당 PC의 실패 단계와 선택 경로를 바로 확인. | 3단계 |
