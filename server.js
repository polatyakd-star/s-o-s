const http = require("http");

const PORT = process.env.PORT || 3000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const state = {
  running: false,
  tokens: [],
  channelId: "",
  messages: [],
  delayMs: 1000,
  tokIdx: 0,
  msgIdx: 0,
  sent: 0,
  lastLog: "beklemede",
  timer: null
};

const HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>dcspm - render</title>
<style>
  * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
  body { margin: 0; background: #121216; color: #e4e4ea; padding: 18px; }
  .wrap { max-width: 860px; margin: 0 auto; display: grid; gap: 12px; }
  .stats { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; background: #18181e; border: 1px solid #2b2b35; border-radius: 6px; padding: 10px 12px; align-items: center; }
  .stat-lbl { font-size: 11px; color: #9a9aa6; text-transform: uppercase; }
  .stat-val { font-size: 14px; font-weight: 600; margin-top: 2px; font-family: Consolas, monospace; }
  .row { display: grid; grid-template-columns: 1fr 1fr 110px; gap: 10px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  label { display: block; font-size: 12px; color: #9a9aa6; margin-bottom: 4px; }
  input, textarea { width: 100%; background: #1e1e24; color: #f0f0f5; border: 1px solid #343440; border-radius: 4px; padding: 8px; font-size: 13px; }
  textarea { height: 210px; resize: vertical; font-family: Consolas, monospace; }
  .btns { display: flex; gap: 8px; }
  button { border: 0; border-radius: 4px; padding: 9px 16px; color: #fff; cursor: pointer; font-weight: 600; font-size: 13px; }
  button:disabled { opacity: 0.45; cursor: default; }
  .start { background: #5865f2; }
  .join { background: #248046; }
  .stop { background: #da373c; }
  .log { height: 170px; background: #0d0d10; border: 1px solid #2b2b35; border-radius: 4px; padding: 8px; font-family: Consolas, monospace; font-size: 12px; overflow-y: auto; white-space: pre-wrap; }
</style>
</head>
<body>
<div class="wrap">
  <div class="stats">
    <div>
      <div class="stat-lbl">durum</div>
      <div id="stRun" class="stat-val">beklemede</div>
    </div>
    <div>
      <div class="stat-lbl">gonderilen</div>
      <div id="stSent" class="stat-val">0</div>
    </div>
    <div>
      <div class="stat-lbl">kota</div>
      <div class="stat-val" style="color:#23a55a">limitsiz (node)</div>
    </div>
  </div>

  <div class="row">
    <div>
      <label>channel id</label>
      <input id="channelId" placeholder="1386032895152672327">
    </div>
    <div>
      <label>invite kodu / linki</label>
      <input id="inviteCode" placeholder="discord.gg/...">
    </div>
    <div>
      <label>delay (ms)</label>
      <input id="delayMs" type="number" value="1000" min="50">
    </div>
  </div>

  <div class="cols">
    <div>
      <label>tokens (satır başına 1)</label>
      <textarea id="tokens" spellcheck="false"></textarea>
    </div>
    <div>
      <label>mesajlar (satır başına 1)</label>
      <textarea id="messages"></textarea>
    </div>
  </div>

  <div class="btns">
    <button id="startBtn" class="start">baslat</button>
    <button id="joinBtn" class="join">join at</button>
    <button id="stopBtn" class="stop">durdur</button>
    <button id="refreshBtn" style="background:#343440">yenile</button>
  </div>

  <div>
    <label>log</label>
    <div id="log" class="log"></div>
  </div>
</div>

<script>
const $ = id => document.getElementById(id);
const logEl = $("log");
let lastSeen = "";
let pollTimer = null;

function setPolling(on) {
  if (on && !pollTimer) pollTimer = setInterval(poll, 2000);
  else if (!on && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}

function addLog(txt) {
  const t = new Date().toLocaleTimeString("tr-TR", { hour12: false });
  logEl.textContent += "[" + t + "] " + txt + "\\n";
  logEl.scrollTop = logEl.scrollHeight;
}

function lines(id) {
  return $(id).value.split(/\\r?\\n/).map(s => s.trim()).filter(Boolean);
}

async function api(path, body) {
  const opt = body ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  } : { method: "GET" };
  const res = await fetch(path, opt);
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

$("refreshBtn").onclick = () => poll();

$("startBtn").onclick = async () => {
  const tokens = lines("tokens");
  const messages = lines("messages");
  const channelId = $("channelId").value.trim();
  const delayMs = parseInt($("delayMs").value, 10) || 1000;
  if (!tokens.length || !messages.length || !channelId) {
    return addLog("eksik alan: channel id, token ve mesaj gerekli.");
  }
  const r = await api("/start", { tokens, channelId, messages, delayMs });
  addLog("[start " + r.status + "] " + JSON.stringify(r.data));
  poll();
};

$("stopBtn").onclick = async () => {
  const r = await api("/stop", {});
  addLog("[stop " + r.status + "] " + JSON.stringify(r.data));
  poll();
};

$("joinBtn").onclick = async () => {
  const tokens = lines("tokens");
  const inviteCode = $("inviteCode").value.trim();
  if (!tokens.length || !inviteCode) {
    return addLog("eksik alan: invite kodu ve token gerekli.");
  }
  $("joinBtn").disabled = true;
  try {
    const r = await api("/join", { tokens, inviteCode });
    addLog("[join " + r.status + "] " + JSON.stringify(r.data));
  } finally {
    $("joinBtn").disabled = false;
  }
  poll();
};

async function poll() {
  try {
    const r = await api("/status");
    const d = r.data;
    $("startBtn").disabled = !!d.running;
    $("stopBtn").disabled = !d.running;
    $("stRun").textContent = d.running ? "calisiyor" : "beklemede";
    $("stRun").style.color = d.running ? "#23a55a" : "#9a9aa6";
    $("stSent").textContent = (d.sent || 0).toLocaleString("tr-TR");
    const line = "[sent:" + (d.sent || 0) + "] " + (d.lastLog || "");
    if (line !== lastSeen && d.lastLog) {
      lastSeen = line;
      addLog(line);
    }
    setPolling(!!d.running);
  } catch (e) {}
}

poll();
</script>
</body>
</html>`;

async function tick() {
  if (!state.running) return;
  const token = state.tokens[state.tokIdx % state.tokens.length];
  const content = state.messages[state.msgIdx % state.messages.length];
  state.tokIdx++;
  state.msgIdx++;

  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${state.channelId}/messages`, {
      method: "POST",
      headers: {
        "Authorization": token,
        "Content-Type": "application/json",
        "User-Agent": UA,
        "Origin": "https://discord.com",
        "Referer": "https://discord.com/channels/@me"
      },
      body: JSON.stringify({ content })
    });
    const txt = await res.text();
    state.sent++;
    const shortTok = token.length > 8 ? token.slice(0, 8) + "..." : token;
    state.lastLog = `[${res.status}] ${shortTok} -> ${txt.slice(0, 140)}`;
  } catch (e) {
    state.lastLog = `[hata] ${e.message}`;
  }

  if (state.running) {
    state.timer = setTimeout(tick, state.delayMs);
  }
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); }
      catch { resolve({}); }
    });
  });
}

function sendJson(res, obj, code = 200) {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    return res.end();
  }

  if (req.url === "/" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(HTML);
  }

  if (req.url === "/status" && req.method === "GET") {
    return sendJson(res, {
      running: state.running,
      sent: state.sent,
      lastLog: state.lastLog
    });
  }

  if (req.url === "/start" && req.method === "POST") {
    const { tokens, channelId, messages, delayMs = 1000 } = await readJson(req);
    if (!tokens?.length || !channelId || !messages?.length) {
      return sendJson(res, { error: "missing tokens, channelId or messages" }, 400);
    }
    if (state.timer) clearTimeout(state.timer);
    state.running = true;
    state.tokens = tokens;
    state.channelId = channelId;
    state.messages = messages;
    state.delayMs = Math.max(50, Number(delayMs) || 1000);
    state.tokIdx = 0;
    state.msgIdx = 0;
    state.sent = 0;
    state.lastLog = "baslatildi";
    state.timer = setTimeout(tick, 50);
    return sendJson(res, { ok: true, status: "running" });
  }

  if (req.url === "/stop" && req.method === "POST") {
    state.running = false;
    if (state.timer) { clearTimeout(state.timer); state.timer = null; }
    state.lastLog = "durduruldu";
    return sendJson(res, { ok: true, status: "stopped" });
  }

  if (req.url === "/join" && req.method === "POST") {
    const { tokens, inviteCode } = await readJson(req);
    if (!tokens?.length || !inviteCode) {
      return sendJson(res, { error: "missing tokens or inviteCode" }, 400);
    }
    const code = inviteCode.replace(/^https?:\/\/(www\.)?(discord\.gg|discord\.com\/invite)\//i, "").trim();
    const results = [];
    for (const token of tokens) {
      const r = await fetch(`https://discord.com/api/v10/invites/${code}`, {
        method: "POST",
        headers: {
          "Authorization": token,
          "Content-Type": "application/json",
          "User-Agent": UA,
          "Origin": "https://discord.com",
          "Referer": "https://discord.com/channels/@me"
        },
        body: "{}"
      });
      const txt = await r.text();
      const shortTok = token.length > 8 ? token.slice(0, 8) + "..." : token;
      results.push(`[${r.status}] ${shortTok} -> ${txt.slice(0, 140)}`);
    }
    return sendJson(res, { results });
  }

  sendJson(res, { error: "not found" }, 404);
});

server.listen(PORT, () => console.log("listening on", PORT));
