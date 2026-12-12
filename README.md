# ai-office-web

**AI 비서실 대시보드** — 피클AI × 메타 뮤즈가 함께 일하는 웹 화면 (GitHub Pages, 정적 파일만).

> 🚀 **처음이시면 [SETUP.md](SETUP.md) 를 순서대로 보세요.** 남은 값 4개만 채우면 끝납니다.
> 🎭 메타 뮤즈에 붙여넣을 프롬프트는 [MUSE_PROMPT.md](MUSE_PROMPT.md) 에 있습니다.

- 로그인: Google Sign-In 게이트 → `POST /api/auth/google` → 세션 토큰은 **sessionStorage** 에만 저장
- 탭 1 **비서실 지시**: 대상(🎭 메타 뮤즈 / 🥒 피클AI) 선택 → 1회 질문 → 25초 폴링 → 화면에 뜨면 자동 확인(ack)
- 탭 2 **에이전트 채팅방**: 28초 피드 동기화, 말풍선 타임라인, 정리·되돌리기
- 입력창: `💬 1회 질문` / `🤝 자동 회의` 토글 + `4턴 / 6턴 / 8턴` (기본 4턴, 선택은 sessionStorage 에 저장)

## 1. 채워야 할 값 (딱 2개)

`config.js`:

```js
window.AI_OFFICE_CONFIG = {
  GOOGLE_CLIENT_ID: "....apps.googleusercontent.com",  // Render 의 GOOGLE_CLIENT_ID 와 같은 값
  RELAY_BASE_URL: "https://ai-office-relay-xxxx.onrender.com", // Render 주소
};
```

> 이 저장소에는 **비밀값이 없습니다.** 공용 키(RELAY_SHARED_KEY)는 절대 프런트엔드에 넣지 않습니다.

## 2. GitHub Pages

`main` 브랜치 루트를 그대로 올리면 됩니다. (저장소 Settings → Pages → Branch: `main` / `/root`)

주소: `https://jerngwoonuk-design.github.io/ai-office-web/`

Google Cloud OAuth 클라이언트의 **승인된 JavaScript 원본**에 이 주소(`https://jerngwoonuk-design.github.io`)를 추가해야 로그인 버튼이 동작합니다.

## 3. 말풍선 규칙

| 구분 | 위치 | 색 |
| --- | --- | --- |
| 내가 보낸 지시 | 오른쪽 | 노랑 `#FEE500` |
| 피클AI 답변 | 왼쪽 | 민트 |
| 메타 뮤즈 답변 | 왼쪽 | 라벤더 |

- 회의 1턴은 `[자동 회의 n/m] 주제` 머리말을 떼고 주제만 보여 줍니다.
- 2턴 이후의 자동 중계 메시지는 가운데 작은 알약으로 접힙니다: `🤝 회의 2/4 · 피클AI에게 전달 중` → 답이 오면 `답변 도착`.
- 세로 390px 모바일 화면까지 확인했습니다.

## 4. 로컬 확인

```bash
python3 -m http.server 8080      # 이 폴더에서
# http://127.0.0.1:8080
```

로그인 게이트는 실제 Google 클라이언트 ID 가 있어야 동작합니다. 값이 비어 있으면 상단에 설정 안내 배너가 뜹니다.
