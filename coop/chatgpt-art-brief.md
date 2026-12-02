# 다람쥐 탑 등반 그림 제작 지시서 (ChatGPT / Gemini 생성용)

이 문서는 다람쥐 탑 등반(towers.html)에 넣을 그림을 ChatGPT(또는 Gemini)로 만들 때 쓰는 지시서입니다.
생성한 PNG를 대화창에 올려 주시면, Claude가 저장소의 알맞은 폴더에 넣고 게임에 연결합니다.

## 1. 만들 그림 (우선순위 순)

| 순서 | 파일 이름 (저장 위치: arcade/art/towers/) | 내용 | 장수 |
|---|---|---|---|
| 1 | enemy/snake_idle.png | 뱀이 넝쿨에 감겨 머리를 든 대기 자세 | 1 |
| 2 | enemy/snake_strike.png | 뱀이 머리를 앞으로 뻗어 입을 벌린 공격 자세 | 1 |
| 3 | squirrel/act_thrust_01~03.png | 지팡이 찌르기: 당기기 → 찌르기 → 복귀 | 3 |
| 4 | squirrel/act_sweep_01~03.png | 지팡이 휩쓸기: 뒤에서 앞으로 낮게 휘두르기 | 3 |
| 5 | squirrel/act_chop_01~03.png | 지팡이 내려치기: 머리 위로 들었다가 앞으로 내려치기 | 3 |
| 6 | squirrel/act_spin_01~04.png | 지팡이 회전 베기: 몸을 한 바퀴 돌리며 휘두르기 (90도씩 4장) | 4 |
| 7 | squirrel/climb_up_01~04.png, climb_down_01~04.png | 넝쿨을 올라갈 때와 내려갈 때의 자세 | 8 |

1~2번이 먼저입니다. 3~7번은 지금 코드가 회전으로 흉내 내고 있어서, 그림이 오면 그림 프레임으로 바꿉니다.

## 2. 크기와 맞춤 (코드와 맞추는 규칙)

- 다람쥐 그림 칸은 206 x 157 픽셀입니다. 기존 파일 arcade/art/towers/squirrel/idle.png와 같은 캔버스 크기로 만들어 주세요. 발 위치가 기존 그림과 같은 자리에 오도록 합니다.
- 게임 화면에서 다람쥐 몸 높이는 약 94px입니다(그림 칸 0.6배). 곤충, 뱀, 지팡이 효과의 크기는 모두 이 몸 높이를 기준으로 맞춥니다.
  - 뱀 대기 그림: 화면에서 약 100px 높이(몸 높이와 비슷하게). 몸이 굵고 길게, 콘셉트 이미지의 사실적인 뱀 비율을 따릅니다.
  - 뱀 공격 그림: 화면에서 약 58px 높이, 머리 끝이 오른쪽 가장자리에 오도록.
- 배경은 투명 PNG로 받는 것이 가장 좋습니다. 투명 배경을 받을 수 없으면 단색 초록(#00FF00)으로 받으세요. Claude가 초록 배경을 투명하게 바꿉니다.
- 그림 한 장에는 한 가지 동작만 담습니다. 여러 장면을 한 그림에 넣지 마세요.

## 3. 스타일 기준 (사용자가 보낸 콘셉트 이미지 7장)

콘셉트 이미지는 게임 화면 위에 AI로 그린 장면입니다. 글자와 화면 표시(HUD)는 그림에 넣지 않고, 질감과 동작 방향만 참고합니다.

- 솔방울 줄 그네 화면(1장): 동력 게이지, 고도, 도탄 콤보가 있는 새 기능 콘셉트입니다. 이번 그림 작업에는 넣지 않습니다.
- 지팡이 휘두르기 화면(2장): 흰 호 잔상과, 적의 입 쪽에 터지는 노란 충격 불꽃. 내려치기와 휩쓸기 효과의 기준입니다.
- 지팡이 회전 베기 화면(1장): 큰 소용돌이 호, 먼지, 잎 조각. 회전 베기 효과의 기준입니다.
- 지팡이 찌르기 화면(1장): 끝의 초록 구슬과 청록 번개가 뱀 머리로 뻗습니다. 번개는 코드로 그리므로, 그림에는 구슬이 달린 지팡이만 필요합니다.
- 숲 장면(2장): 덩굴 아래의 다람쥐, 입을 벌린 사실적인 뱀, 여우, 독수리, 톱니바퀴 장식이 있는 나무. 배경 톤과 뱀의 질감 기준입니다.

공통 질감: 그림풍의 반사실적 동화 일러스트, 따뜻한 숲 빛, 얇고 어두운 윤곽선, 그림자는 아래쪽에 부드럽게.
금지: 글자, 워터마크(Gemini 별 표시 등), 배경 풍경, 여우나 독수리 같은 다른 캐릭터.

기준 그림으로 함께 올려 주세요: arcade/art/towers/squirrel/idle.png, arcade/art/towers/squirrel/run01.png (다람쥐 질감을 맞추기 위해).

## 4. 프롬프트 (영문, 그대로 복사해서 사용)

공통 머리말 (모든 프롬프트 앞에 붙이기):
> Painterly semi-realistic 3D storybook illustration, warm forest light, thin dark soft outline, soft shadow below the subject. Isolated subject on a flat pure green background (#00FF00). No text, no watermark, no background scenery, no other characters. Keep the same art style as the reference squirrel image.

1) enemy/snake_idle.png
> A realistic green tree snake with darker olive-green bands along its back, coiled around a thick vine, head raised and turned to the right, forked tongue slightly out, thick muscular body, fine scales. Side view. Canvas 300 x 400 px, subject centered at the bottom.

2) enemy/snake_strike.png
> The same realistic green tree snake, head striking forward to the right, jaws wide open showing fangs, body stretched out to the left, slightly curved. Side view. Canvas 420 x 170 px, head at the right edge.

3) squirrel/act_thrust_01~03.png
> The same squirrel from the reference (brown fur, cream belly, big tail), holding a wooden staff with both hands. Frame 1: pulling the staff back near the chest. Frame 2: thrusting the staff straight forward, arms fully extended. Frame 3: returning to guard. Side view facing right. Canvas 206 x 157 px, feet at the same position as the reference.

4) squirrel/act_sweep_01~03.png
> The same squirrel holding a wooden staff horizontally at waist height. Frame 1: staff behind the body. Frame 2: mid-swing low across the front. Frame 3: staff finished on the far side. Side view facing right. Canvas 206 x 157 px.

5) squirrel/act_chop_01~03.png
> The same squirrel holding a wooden staff. Frame 1: staff raised high above the head, arms bent. Frame 2: staff swinging down diagonally in front. Frame 3: staff at the bottom after the strike, feet planted. Side view facing right. Canvas 206 x 157 px.

6) squirrel/act_spin_01~04.png
> The same squirrel holding a wooden staff in front, spinning the body in a full circle. Four frames at 90 degree steps, from a front view to a side view to a back view. Canvas 206 x 157 px, centered.

7) squirrel/climb_up_01~04.png and climb_down_01~04.png
> The same squirrel gripping a thick vine with both paws, side view. Up: alternating paws reaching up, body pulling upward. Down: alternating paws sliding down, head pointing down. Canvas 206 x 157 px.

## 5. 받은 뒤 확인할 것

- 파일 이름과 장수가 위 표와 같은지 확인합니다.
- 배경이 단색 초록인지, 투명인지 말해 주세요. 그에 맞춰 처리합니다.
- 다람쥐 그림은 발 위치가 기존 그림과 같은지 확인합니다(Claude가 게임 안에서 한 번 더 봅니다).
- 권리 기록: 사용한 도구(ChatGPT / Gemini), 날짜, 프롬프트를 함께 알려 주세요. 게임 자산 기록(arcade/game-asset-credits.json)에 적습니다. 생성 도구의 이용 약관을 확인해 주세요. 법률 판단은 Claude가 하지 않습니다.
- 뱀 그림이 들어오면 SNAKE_ENABLED를 켜서 뱀 출현을 다시 엽니다.
