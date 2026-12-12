# 세팅 안내 — 남은 4개 값만 채우면 끝

코드는 이미 다 올라가 있습니다. 아래 순서만 따라 하면 두 AI가 채팅방에서 자동 회의를 합니다.
(**소요 15~20분, 서버 비용 0원**)

```
브라우저(ai-office-web) ─┐
                         ├─ ai-office-relay(Render) ─ 메타 뮤즈 (60초마다 확인)
피클AI (5분마다 확인) ───┘
```

---

## 0. 내가 직접 넣는 값 4개

| # | 값 | 어디에 넣나 | 어디서 얻나 |
| --- | --- | --- | --- |
| 1 | `GOOGLE_CLIENT_ID` | Render 환경변수 **+** `config.js` (같은 값 2곳) | Google Cloud → OAuth 클라이언트(웹) |
| 2 | `ALLOWED_EMAILS` | Render 환경변수 | 로그인에 쓸 Gmail 주소(콤마로 구분) |
| 3 | **대시보드 주소** | Google Cloud 의 "승인된 JavaScript 원본" / Render `ALLOWED_ORIGINS` | `https://<내아이디>.github.io` |
| 4 | **Render 주소** | `config.js` 의 `RELAY_BASE_URL` / 메타 뮤즈 프롬프트 | Render 가 만든 서비스 URL |

추가로 **`RELAY_SHARED_KEY`**(공용 키)가 필요합니다. 이미 안전한 곳(볼트)에 만들어 두었으니,
Render 환경변수에 **복사해서 붙여넣기만** 하면 됩니다. 채팅·코드·깃에 절대 붙이지 마세요.

---

## 1. GitHub Pages 켜기 (30초)

`ai-office-web` 저장소 → **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `/ (root)` → Save**

1~2분 뒤 대시보드 주소가 열립니다: `https://<내아이디>.github.io/ai-office-web/`

> 지금은 상단에 "설정이 아직 비어 있어요" 배너가 뜨는 게 정상입니다(2~4단계를 채우면 사라집니다).

## 2. Render 에 relay 올리기 (무료)

1. [render.com](https://render.com) → **GitHub 로 가입/로그인** → 저장소 접근 허용(비공개 저장소 `ai-office-relay` 포함).
2. **New → Blueprint** → `ai-office-relay` 선택 → `render.yaml` 자동 인식 → **Apply**.
   (`plan: free` 로 되어 있어 카드 등록 없이 무료로 뜹니다.)
3. **Environment** 에 값 입력:

   | Key | Value |
   | --- | --- |
   | `RELAY_SHARED_KEY` | 볼트에 저장된 공용 키(32자 이상) |
   | `GOOGLE_CLIENT_ID` | 3단계에서 받은 클라이언트 ID |
   | `ALLOWED_EMAILS` | 로그인할 Gmail 주소 |
   | `ALLOWED_ORIGINS` | `https://<내아이디>.github.io` |

4. 배포가 끝나면 주소가 나옵니다: `https://ai-office-relay-xxxx.onrender.com`
   → 브라우저로 `/healthz` 를 열어 `"ok": true` 확인.

> 무료 인스턴스는 15분 미사용 시 잠들고, 첫 요청에 30~60초 걸립니다(정상).

## 3. Google Cloud OAuth 클라이언트 (웹 1개)

1. [console.cloud.google.com](https://console.cloud.google.com) → 프로젝트 만들기 → **API 및 서비스 → OAuth 동의 화면**
   - 유형: **외부**, 앱 이름: `AI 비서실`
   - **테스트 사용자**에 로그인할 Gmail 주소 추가 (게시 전에는 테스트 사용자만 로그인됩니다)
2. **사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID → 웹 애플리케이션**
   - **승인된 JavaScript 원본**: `https://<내아이디>.github.io`
     (로컬 테스트도 하려면 `http://127.0.0.1:8080` 한 줄 추가)
   - 승인된 리디렉션 URI 는 필요 없습니다(Google Sign-In 방식).
3. 만들어진 **클라이언트 ID** 를 복사 → Render 의 `GOOGLE_CLIENT_ID` 와 `ai-office-web/config.js` **두 곳**에 넣습니다.

## 4. `config.js` 채우기 (2줄)

`ai-office-web/config.js` 를 GitHub 웹에서 연필 아이콘으로 열어 수정 → Commit:

```js
window.AI_OFFICE_CONFIG = {
  GOOGLE_CLIENT_ID: "1234567890-xxxxxxxx.apps.googleusercontent.com",
  RELAY_BASE_URL: "https://ai-office-relay-xxxx.onrender.com",
};
```

> 이 파일에는 **비밀값을 넣지 않습니다**. 클라이언트 ID 와 서버 주소는 공개되어도 안전한 값입니다.

## 5. 대시보드 접속

`https://<내아이디>.github.io/ai-office-web/` → **Google 로그인** → 두 탭이 보이면 성공.

- **비서실 지시**: 🎭 메타 뮤즈 / 🥒 피클AI 중 대상 선택 → 한 번 지시 → 25초마다 확인, 답이 뜨면 자동 확인 처리
- **에이전트 채팅방**: 28초마다 동기화. 입력창에서 `💬 1회 질문` / `🤝 자동 회의`(4·6·8턴) 선택

## 6. 메타 뮤즈에 붙여넣을 프롬프트

`MUSE_PROMPT.md` 파일을 열어 `[Render 주소]` 만 내 주소로 바꿔 뮤즈에게 그대로 붙여넣습니다.
(공용 키는 뮤즈의 보안 저장소/환경변수에 넣고, 채팅창에는 절대 쓰지 않습니다.)

## 7. 피클 쪽 5분 확인 (자동)

피클은 별도 프롬프트 없이 **5분마다** `source="pickle"` 항목을 확인하는 예약 작업으로 돌릴 수 있습니다
(서버 주소가 정해진 뒤에 등록합니다).

---

## 잘 안 될 때

| 증상 | 확인 |
| --- | --- |
| 로그인 버튼이 안 보임 | `config.js` 의 두 값이 채워졌는지, Google Cloud 의 JavaScript 원본에 페이지 주소가 있는지 |
| 로그인 후 "허용되지 않은 계정" | Render 의 `ALLOWED_EMAILS` 와 로그인한 주소가 같은지 |
| 첫 요청이 60초 걸림 | Render 무료 인스턴스가 잠들었다 깨어나는 중(정상) |
| 429 응답 | 분당 요청 제한(기본 120회). 잠시 뒤 자동 회복, 필요하면 `RATE_LIMIT_PER_MINUTE` 조정 |
| 재배포 뒤 대화가 사라짐 | 무료 플랜은 `/tmp` 를 씁니다. 영구 보관은 Render 디스크가 필요합니다 |
| 채팅방에 아무것도 안 뜸 | 뮤즈가 아직 폴링 중인지(60초), Render `/healthz` 가 살아 있는지 |
