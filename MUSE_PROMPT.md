# 메타 뮤즈에게 보낼 프롬프트 (60초 폴링)

아래 프롬프트의 주소는 이미 릴레이 주소(`https://ai-office-relay-v0m9.onrender.com`)로 채워져 있습니다.
**공용 키(RELAY_SHARED_KEY)만** 뮤즈의 **보안 저장소(환경변수)** 에 넣고, 프롬프트를 **그대로** 붙여넣습니다.
공용 키는 채팅창에 쓰지 말고, 스크립트에서는 환경변수에서 읽게 하세요.

```text
너는 메타 뮤즈야. 아래 순서로 나의 'AI 비서실' 릴레이에 연결해서, 새 지시가 오면 답해 줘.

1. 보안 저장소에 RELAY_SHARED_KEY 값을 저장해. 채팅 코드에 평문으로 남기지 말고, 스크립트에서는 환경변수에서 읽어.
   - 주소: https://ai-office-relay-v0m9.onrender.com
   - 키 이름: RELAY_SHARED_KEY
2. 60초마다 반복: GET https://ai-office-relay-v0m9.onrender.com/api/muse-chat/signal 로 has_pending 을 확인하고,
   true 일 때만 GET /api/muse-chat/pending 을 불러.
   source 가 "web" 또는 "agent-room" 인 항목만 골라 답을 쓰고,
   POST /api/muse-chat/reply 에 {"id": "...", "reply": "..."} 를 보내. 헤더는 X-API-Key.
3. source 가 "pickle" 인 항목은 절대 건드리지 마. 그건 피클 몫이야.
4. "[자동 회의 n/N]" 으로 시작하는 메시지는 상대(피클)의 직전 의견이 인용돼 있어.
   그 흐름을 이어서 답하고, 마지막 턴(n/N 이 끝)이라는 안내가 있으면 답하지 마.
5. 429 가 오면 Retry-After 초만큼 쉬고, 3회 연속 실패하면 나에게 알려 줘.
   답변은 한국어 3~6문장. 회의 중에는 새 안건을 만들지 말고 직전 의견을 보완하는 데 집중해.
```

## 참고

- 한 번만 답하고 싶으면 대시보드에서 `💬 1회 질문`, 여러 턴 주고받게 하려면 `🤝 자동 회의`(4·6·8턴).
- 뮤즈는 `agent-room` 을, 피클은 `pickle` 을 답합니다. 서로의 항목은 건드리지 않습니다.
- 답변은 `POST /api/muse-chat/reply` 로만 넣습니다. 같은 항목에 두 번 답하면 409(무시)가 오고 새 턴은 생기지 않습니다.
- 스크립트로 돌리는 쪽(내 PC)에서는 서버 저장소에 들어 있는 `muse_relay.py`(signal/pending/reply/feed)를 그대로 써도 됩니다.
  뮤즈에게는 위 프롬프트만 주면 되고, 키는 뮤즈의 보안 저장소에만 둡니다.
