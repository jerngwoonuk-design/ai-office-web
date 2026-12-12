/* AI 비서실 대시보드 — GitHub Pages 정적 페이지.
 *
 * 보안 원칙
 *  - 비밀값은 이 파일에도 config.js 에도 두지 않습니다. (Google 클라이언트 ID 와 relay 주소만)
 *  - 세션 토큰은 sessionStorage 에만 저장하고, 401 을 받으면 즉시 로그아웃합니다.
 */
(function () {
  "use strict";

  // ------------------------------------------------------------- constants
  var CFG = window.AI_OFFICE_CONFIG || {};
  var BASE = String(CFG.RELAY_BASE_URL || "").replace(/\/+$/, "");
  var CLIENT_ID = String(CFG.GOOGLE_CLIENT_ID || "");

  var SESSION_KEY = "ai_office_session";
  var PREFS_KEY = "ai_office_prefs";

  var ORDER_POLL_MS = 25000; // 비서실 지시: 25초 폴링
  var ROOM_SYNC_MS = 28000; // 채팅방: 28초 피드 동기화

  var SUBJECTS = {
    muse: { label: "메타 뮤즈", source: "agent-room", emoji: "🎭" },
    pickle: { label: "피클AI", source: "pickle", emoji: "🥒" },
  };
  var SOURCE_LABELS = { "agent-room": "메타 뮤즈", pickle: "피클AI", web: "나" };

  var DEFAULT_PREFS = { tab: "orders", subject: "muse", mode: "question", turns: 4, viewLimit: 30, lastOrderId: null };

  // ----------------------------------------------------------------- state
  var state = {
    token: "",
    email: "",
    items: [],
    counts: { pending: 0, done: 0 },
    prefs: loadPrefs(),
    orderItemId: null,
    orderTimer: null,
    roomTimer: null,
    sending: false,
    ackedIds: {},
  };

  // --------------------------------------------------------------- helpers
  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function loadPrefs() {
    var prefs = Object.assign({}, DEFAULT_PREFS);
    try {
      var raw = sessionStorage.getItem(PREFS_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        Object.keys(DEFAULT_PREFS).forEach(function (key) {
          if (saved[key] !== undefined && saved[key] !== null) prefs[key] = saved[key];
        });
        if (!SUBJECTS[prefs.subject]) prefs.subject = "muse";
        if ([4, 6, 8].indexOf(Number(prefs.turns)) === -1) prefs.turns = 4;
        if (prefs.mode !== "meeting") prefs.mode = "question";
        prefs.viewLimit = Math.max(10, Math.min(300, Number(prefs.viewLimit) || 30));
      }
    } catch (error) {
      /* 저장된 값이 깨졌으면 기본값을 씁니다 */
    }
    return prefs;
  }

  function savePrefs() {
    try {
      sessionStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
    } catch (error) {
      /* 사파리 프라이빗 모드 등에서 저장이 막힐 수 있습니다 */
    }
  }

  function toast(message) {
    var node = $("toast");
    node.textContent = message;
    node.classList.remove("hidden");
    window.clearTimeout(toast._timer);
    toast._timer = window.setTimeout(function () {
      node.classList.add("hidden");
    }, 2600);
  }

  function timeLabel(iso) {
    if (!iso) return "";
    var date = new Date(iso);
    if (isNaN(date.getTime())) return "";
    var hh = String(date.getHours()).padStart(2, "0");
    var mm = String(date.getMinutes()).padStart(2, "0");
    return hh + ":" + mm;
  }

  function stripMeetingPrefix(text) {
    var value = String(text || "").replace(/^\[자동 회의\s*\d+\s*\/\s*\d+\]\s*/, "");
    return value.split("\n")[0].trim();
  }

  function subjectOf(source) {
    return SUBJECTS.muse.source === source ? SUBJECTS.muse : SUBJECTS.pickle;
  }

  // ------------------------------------------------------------- session
  function readSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.token) return null;
      if (data.expiresAt && new Date(data.expiresAt).getTime() < Date.now()) return null;
      return data;
    } catch (error) {
      return null;
    }
  }

  function saveSession(token, email, expiresAt) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: token, email: email, expiresAt: expiresAt }));
    state.token = token;
    state.email = email;
  }

  function logout(message) {
    sessionStorage.removeItem(SESSION_KEY);
    state.token = "";
    state.email = "";
    state.items = [];
    stopTimers();
    $("app").classList.add("hidden");
    $("gate").classList.remove("hidden");
    $("feed").innerHTML = "";
    if (message) setGateMessage(message, true);
  }

  function setGateMessage(text, isError) {
    var node = $("gate-msg");
    node.textContent = text || "";
    node.className = "gate-msg " + (isError ? "error" : "muted");
  }

  // ------------------------------------------------------------------ api
  function api(path, options) {
    options = options || {};
    var headers = { Accept: "application/json" };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (state.token) headers.Authorization = "Bearer " + state.token;
    return fetch(BASE + path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }).then(function (response) {
      if (response.status === 401) {
        logout("세션이 만료됐어요. 다시 로그인해 주세요.");
        throw new Error("unauthorized");
      }
      return response
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          if (!response.ok) {
            var error = new Error((data && (data.message || data.detail)) || "요청을 처리하지 못했어요.");
            error.status = response.status;
            error.data = data;
            throw error;
          }
          return data;
        });
    });
  }

  // -------------------------------------------------------------- google
  function configReady() {
    var problems = [];
    if (!CLIENT_ID || CLIENT_ID.indexOf("YOUR_") === 0) problems.push("GOOGLE_CLIENT_ID");
    if (!BASE || BASE.indexOf("YOUR-") !== -1 || BASE.indexOf("YOUR_") !== -1) problems.push("RELAY_BASE_URL");
    return problems;
  }

  function showSetupBanner(problems) {
    var banner = $("setup-banner");
    banner.innerHTML = "";
    banner.appendChild(el("span", null, "설정이 아직 비어 있어요: "));
    var strong = el("strong", null, problems.join(", "));
    banner.appendChild(strong);
    banner.appendChild(el("span", null, " — config.js 를 채우고 다시 열어 주세요."));
    banner.classList.remove("hidden");
  }

  function loadGoogleScript() {
    return new Promise(function (resolve, reject) {
      if (window.google && window.google.accounts) return resolve();
      var script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        reject(new Error("Google 로그인 스크립트를 불러오지 못했어요."));
      };
      document.head.appendChild(script);
    });
  }

  function initGoogleButton() {
    loadGoogleScript()
      .then(function () {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: handleCredential,
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        window.google.accounts.id.renderButton($("google-btn"), {
          type: "standard",
          theme: "filled_black",
          size: "large",
          shape: "pill",
          text: "signin_with",
          locale: "ko",
        });
      })
      .catch(function (error) {
        setGateMessage(error.message, true);
      });
  }

  function handleCredential(response) {
    if (!response || !response.credential) {
      setGateMessage("Google 로그인 정보를 받지 못했어요. 다시 시도해 주세요.", true);
      return;
    }
    setGateMessage("확인 중…", false);
    fetch(BASE + "/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential: response.credential }),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            if (!res.ok) {
              var detail = data && data.detail;
              var message =
                (detail && detail.message) ||
                (res.status === 403 ? "허용되지 않은 계정이에요." : "로그인에 실패했어요.");
              throw new Error(message);
            }
            return data;
          });
      })
      .then(function (data) {
        saveSession(data.session_token, data.email, data.expires_at);
        enterApp();
      })
      .catch(function (error) {
        setGateMessage(error.message, true);
      });
  }

  // ----------------------------------------------------------------- app
  function enterApp() {
    $("gate").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("who-email").textContent = state.email || "";
    applyPrefsToUi();
    switchTab(state.prefs.tab);
    syncFeed();
    if (state.prefs.lastOrderId) {
      state.orderItemId = state.prefs.lastOrderId;
      pollOrder(true);
    }
    startRoomTimer();
  }

  function applyPrefsToUi() {
    document.querySelectorAll("#subject-row .subject").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-subject") === state.prefs.subject);
    });
    document.querySelectorAll(".mode").forEach(function (button) {
      var isMeeting = button.id === "mode-meeting";
      button.classList.toggle("active", isMeeting === (state.prefs.mode === "meeting"));
    });
    document.querySelectorAll(".turn").forEach(function (button) {
      button.classList.toggle("active", Number(button.getAttribute("data-turns")) === Number(state.prefs.turns));
    });
    $("turn-pills").classList.toggle("hidden", state.prefs.mode !== "meeting");
    updateComposerHints();
  }

  function updateComposerHints() {
    var subject = SUBJECTS[state.prefs.subject];
    var meeting = state.prefs.mode === "meeting";
    $("order-input").placeholder =
      (meeting ? subject.label + "에게 " + state.prefs.turns + "턴 회의를 시킬 내용…" : subject.label + "에게 한 번 묻기…");
    $("room-input").placeholder = meeting
      ? state.prefs.turns + "턴 자동 회의 주제를 한 줄로…"
      : subject.label + "에게 한 번 묻기…";
    $("mode-hint").textContent = meeting
      ? state.prefs.turns +
        "턴 회의 · " +
        subject.label +
        "가 먼저 답하고, 두 AI가 " +
        (state.prefs.turns - 1) +
        "번 더 주고받습니다."
      : "한 번 묻고 한 번 답합니다. (" + subject.label + " 기준)";
  }

  function switchTab(tab) {
    if (tab !== "orders" && tab !== "room") tab = "orders";
    state.prefs.tab = tab;
    savePrefs();
    document.querySelectorAll(".tab").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-tab") === tab);
    });
    $("tab-orders").classList.toggle("hidden", tab !== "orders");
    $("tab-room").classList.toggle("hidden", tab !== "room");
    if (tab === "room") {
      syncFeed();
      startRoomTimer();
    }
  }

  // --------------------------------------------------------------- orders
  function sendOrder() {
    var text = $("order-input").value.trim();
    if (!text || state.sending) return;
    var subject = SUBJECTS[state.prefs.subject];
    var meeting = state.prefs.mode === "meeting";
    state.sending = true;
    $("order-send").disabled = true;
    var body = meeting
      ? { message: text, meeting_turns: Number(state.prefs.turns) }
      : { message: text, source: subject.source };
    api("/api/muse-chat/send", { method: "POST", body: body })
      .then(function (data) {
        $("order-input").value = "";
        state.orderItemId = data.item.id;
        state.prefs.lastOrderId = data.item.id;
        savePrefs();
        renderOrder(data.item);
        startOrderTimer();
        toast(meeting ? state.prefs.turns + "턴 자동 회의를 시작했어요." : subject.label + "에게 전달했어요.");
      })
      .catch(function (error) {
        toast(error.message || "보내지 못했어요.");
      })
      .finally(function () {
        state.sending = false;
        $("order-send").disabled = false;
      });
  }

  function startOrderTimer() {
    stopOrderTimer();
    state.orderTimer = window.setInterval(function () {
      if (document.hidden) return;
      pollOrder(false);
    }, ORDER_POLL_MS);
  }

  function stopOrderTimer() {
    if (state.orderTimer) window.clearInterval(state.orderTimer);
    state.orderTimer = null;
  }

  function pollOrder(force) {
    if (!state.orderItemId) return;
    api("/api/agent-chat/feed?limit=100")
      .then(function (data) {
        var found = (data.items || []).filter(function (item) {
          return item.id === state.orderItemId;
        })[0];
        if (!found) {
          if (force) $("order-result").classList.add("hidden");
          return;
        }
        renderOrder(found);
        if (found.status === "done") {
          autoAck([found.id]);
          stopOrderTimer();
        }
      })
      .catch(function () {
        /* 폴링 실패는 조용히 넘기고 다음 주기에 다시 시도합니다 */
      });
  }

  function renderOrder(item) {
    var box = $("order-result");
    box.innerHTML = "";
    box.classList.remove("hidden");

    var head = el("div", "result-head");
    var who = el(
      "div",
      "result-who",
      item.meeting_id
        ? "🤝 자동 회의 · " + (item.max_turns || 0) + "턴"
        : (SUBJECTS.muse.source === item.source ? "🎭 메타 뮤즈" : "🥒 피클AI") + "에게"
    );
    head.appendChild(who);
    head.appendChild(el("div", "tiny muted", timeLabel(item.created_at)));
    box.appendChild(head);

    box.appendChild(el("div", "result-q", item.meeting_id ? stripMeetingPrefix(item.message) : item.message));

    if (item.status === "done" && item.reply) {
      box.appendChild(el("div", "result-a", item.reply));
      box.appendChild(el("div", "status-chip", SOURCE_LABELS[item.source] + " 답변 도착 · 자동 확인"));
    } else {
      box.appendChild(el("div", "status-chip waiting", "다음 답변을 기다려요"));
      if (item.meeting_id) box.appendChild(el("div", "tiny muted", "다음 턴은 채팅방에서 이어집니다."));
    }
    box.appendChild(
      el("div", "tiny muted", "id " + item.id + " · " + ORDER_POLL_MS / 1000 + "초마다 확인 중")
    );
  }

  // ----------------------------------------------------------------- room
  function startRoomTimer() {
    if (state.roomTimer) window.clearInterval(state.roomTimer);
    state.roomTimer = window.setInterval(function () {
      if (document.hidden || state.prefs.tab !== "room") return;
      syncFeed();
    }, ROOM_SYNC_MS);
  }

  function stopTimers() {
    stopOrderTimer();
    if (state.roomTimer) window.clearInterval(state.roomTimer);
    state.roomTimer = null;
  }

  function syncFeed() {
    return api("/api/agent-chat/feed?limit=200")
      .then(function (data) {
        state.items = data.items || [];
        state.counts = data.counts || { pending: 0, done: 0 };
        renderCounts();
        renderFeed();
      })
      .catch(function (error) {
        if (error.message !== "unauthorized") renderEmpty("피드를 불러오지 못했어요. 잠시 후 다시 시도합니다.");
      });
  }

  function renderCounts() {
    $("room-counts").textContent = "대기 " + state.counts.pending + " · 완료 " + state.counts.done;
    var badge = $("room-badge");
    if (state.counts.pending > 0) {
      badge.textContent = String(state.counts.pending);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }

  function renderEmpty(text) {
    var feed = $("feed");
    feed.innerHTML = "";
    feed.appendChild(el("div", "feed-empty muted", text || "아직 대화가 없어요.\n아래에서 첫 질문을 보내 보세요."));
  }

  function renderFeed() {
    var feed = $("feed");
    var visible = state.items.slice(-state.prefs.viewLimit);
    feed.innerHTML = "";
    if (!visible.length) {
      renderEmpty();
      return;
    }

    var unacked = [];
    visible.forEach(function (item) {
      if (item.meeting_id && Number(item.turn_index) >= 2) {
        feed.appendChild(relayPill(item));
      } else {
        feed.appendChild(userMessage(item));
      }
      if (item.reply) {
        feed.appendChild(answerMessage(item));
      } else if (item.status === "pending") {
        feed.appendChild(statusChip(item));
      }
      if (item.status === "done" && !item.acked) unacked.push(item.id);
    });

    if (unacked.length) autoAck(unacked);
    feed.scrollTop = feed.scrollHeight;
  }

  function userMessage(item) {
    var wrap = el("div", "msg right");
    var meta = el("div", "msg-meta");
    if (item.meeting_id) {
      meta.appendChild(el("span", "turn-badge", "회의 " + item.turn_index + "/" + item.max_turns));
      meta.appendChild(el("span", null, "주제"));
    } else {
      meta.appendChild(el("span", null, "나 → " + (SOURCE_LABELS[item.source] || "비서")));
    }
    meta.appendChild(el("span", null, timeLabel(item.created_at)));
    wrap.appendChild(meta);
    var text = item.meeting_id ? stripMeetingPrefix(item.message) : item.message;
    wrap.appendChild(el("div", "bubble", text));
    return wrap;
  }

  function answerMessage(item) {
    var isPickle = item.source === "pickle";
    var wrap = el("div", "msg left");
    var meta = el("div", "msg-meta");
    meta.appendChild(el("span", null, isPickle ? "🥒 피클AI" : "🎭 메타 뮤즈"));
    if (item.meeting_id) {
      meta.appendChild(el("span", "turn-badge", "회의 " + item.turn_index + "/" + item.max_turns));
      if (Number(item.turns_left) === 0) meta.appendChild(el("span", null, "마지막 턴"));
    }
    meta.appendChild(el("span", null, timeLabel(item.replied_at || item.created_at)));
    wrap.appendChild(meta);
    wrap.appendChild(el("div", "bubble " + (isPickle ? "mint" : "lav"), item.reply));
    return wrap;
  }

  function relayPill(item) {
    var target = SUBJECTS.muse.source === item.source ? "메타 뮤즈" : "피클AI";
    var label =
      "🤝 회의 " + item.turn_index + "/" + item.max_turns + " · " + target + (item.reply ? " 답변 도착" : "에게 전달 중");
    return el("div", "relay-pill" + (item.reply ? " done" : ""), label);
  }

  function statusChip(item) {
    var target = SUBJECTS.muse.source === item.source ? "메타 뮤즈" : "피클AI";
    var wrap = el("div", "msg " + (item.meeting_id && Number(item.turn_index) >= 2 ? "left" : "right"));
    wrap.appendChild(el("div", "status-chip waiting", target + "의 다음 답변을 기다려요"));
    return wrap;
  }

  function autoAck(ids) {
    var fresh = ids.filter(function (id) {
      return !state.ackedIds[id];
    });
    if (!fresh.length) return;
    fresh.forEach(function (id) {
      state.ackedIds[id] = true;
    });
    api("/api/muse-chat/ack", { method: "POST", body: { ids: fresh } }).catch(function () {
      fresh.forEach(function (id) {
        delete state.ackedIds[id];
      });
    });
  }

  function sendRoomMessage() {
    var input = $("room-input");
    var text = input.value.trim();
    if (!text || state.sending) return;
    var meeting = state.prefs.mode === "meeting";
    var subject = SUBJECTS[state.prefs.subject];
    state.sending = true;
    $("room-send").disabled = true;
    var body = meeting ? { message: text, meeting_turns: Number(state.prefs.turns) } : { message: text, source: subject.source };
    api("/api/muse-chat/send", { method: "POST", body: body })
      .then(function () {
        input.value = "";
        autoResize(input);
        toast(meeting ? state.prefs.turns + "턴 회의를 시작했어요." : subject.label + "에게 전달했어요.");
        return syncFeed();
      })
      .catch(function (error) {
        toast(error.message || "보내지 못했어요.");
      })
      .finally(function () {
        state.sending = false;
        $("room-send").disabled = false;
      });
  }

  function autoResize(textarea) {
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + "px";
  }

  // ---------------------------------------------------------------- events
  function bindEvents() {
    document.querySelectorAll(".tab").forEach(function (button) {
      button.addEventListener("click", function () {
        switchTab(button.getAttribute("data-tab"));
      });
    });

    document.querySelectorAll("#subject-row .subject").forEach(function (button) {
      button.addEventListener("click", function () {
        state.prefs.subject = button.getAttribute("data-subject");
        savePrefs();
        applyPrefsToUi();
      });
    });

    document.querySelectorAll(".mode").forEach(function (button) {
      button.addEventListener("click", function () {
        state.prefs.mode = button.id === "mode-meeting" ? "meeting" : "question";
        if (state.prefs.mode === "meeting" && !state.prefs.turns) state.prefs.turns = 4;
        savePrefs();
        applyPrefsToUi();
      });
    });

    document.querySelectorAll(".turn").forEach(function (button) {
      button.addEventListener("click", function () {
        state.prefs.turns = Number(button.getAttribute("data-turns"));
        savePrefs();
        applyPrefsToUi();
      });
    });

    $("order-send").addEventListener("click", sendOrder);
    $("order-input").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) sendOrder();
    });

    $("room-send").addEventListener("click", sendRoomMessage);
    $("room-input").addEventListener("input", function (event) {
      autoResize(event.target);
    });
    $("room-input").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendRoomMessage();
      }
    });

    $("clean").addEventListener("click", function () {
      var done = state.items
        .filter(function (item) {
          return item.status === "done";
        })
        .map(function (item) {
          return item.id;
        });
      state.prefs.viewLimit = 20;
      savePrefs();
      renderFeed();
      if (done.length) autoAck(done);
      toast("최근 20개만 보이도록 정리했어요.");
    });

    $("rewind").addEventListener("click", function () {
      state.prefs.viewLimit = Math.min(300, state.prefs.viewLimit + 30);
      savePrefs();
      renderFeed();
      toast("이전 대화 " + state.prefs.viewLimit + "개까지 보여요.");
    });

    $("logout").addEventListener("click", function () {
      logout("로그아웃했어요.");
      if (window.google && window.google.accounts) window.google.accounts.id.disableAutoSelect();
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) return;
      if (state.prefs.tab === "room") syncFeed();
      else if (state.orderItemId) pollOrder(false);
    });
  }

  // ------------------------------------------------------------------ boot
  function boot() {
    var problems = configReady();
    if (problems.length) showSetupBanner(problems);

    var session = readSession();
    if (session) {
      state.token = session.token;
      state.email = session.email;
      enterApp();
    } else {
      $("gate").classList.remove("hidden");
      if (!problems.length) initGoogleButton();
      else setGateMessage("config.js 설정을 먼저 채워 주세요.", true);
    }
  }

  bindEvents();
  boot();
})();
