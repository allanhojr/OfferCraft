// ─── DOM refs ─────────────────────────────────────────────────────────────────

const form              = document.getElementById("offerForm");
const generateBtn       = document.getElementById("generateBtn");
const btnText           = document.getElementById("btnText");
const btnLoading        = document.getElementById("btnLoading");
const formError         = document.getElementById("formError");
const audienceEl        = document.getElementById("audience");
const audienceCounter   = document.getElementById("audienceCounter");
const toneEl            = document.getElementById("tone");
const tonePreviewEl     = document.getElementById("tonePreview");

const emptyState        = document.getElementById("emptyState");
const loadingState      = document.getElementById("loadingState");
const loadingPulse      = document.getElementById("loadingPulse");
const loadingMsg        = document.getElementById("loadingMsg");
const loadingSlowMsg    = document.getElementById("loadingSlowMsg");
const streamingText     = document.getElementById("streamingText");
const outputContent     = document.getElementById("outputContent");
const sectionsContainer = document.getElementById("sectionsContainer");
const modeBadge         = document.getElementById("modeBadge");

const regenBtn          = document.getElementById("regenBtn");
const copyAllBtn        = document.getElementById("copyAllBtn");
const downloadBtn       = document.getElementById("downloadBtn");
const printBtn          = document.getElementById("printBtn");

const historySection    = document.getElementById("historySection");
const historyToggle     = document.getElementById("historyToggle");
const historyChevron    = document.getElementById("historyChevron");
const historyCount      = document.getElementById("historyCount");
const historyList       = document.getElementById("historyList");

document.getElementById("year").textContent = new Date().getFullYear();

// ─── API base ─────────────────────────────────────────────────────────────────

const API_BASE =
  window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? "http://localhost:3000"
    : "";

// ─── Tone preview ─────────────────────────────────────────────────────────────

const TONE_DESCRIPTIONS = {
  bold:          "No fluff. Cuts straight to the value and demands action.",
  urgent:        "Creates FOMO. Every word pushes the reader to act now.",
  professional:  "Credible and polished. Builds trust before the ask.",
  inspirational: "Paints a bigger future. Emotionally driven transformation.",
  casual:        "Like a trusted friend — relaxed but quietly persuasive.",
};

function updateTonePreview(tone) {
  tonePreviewEl.textContent = TONE_DESCRIPTIONS[tone] || "";
}

toneEl.addEventListener("change", () => updateTonePreview(toneEl.value));
updateTonePreview(toneEl.value);

// ─── Character counter ────────────────────────────────────────────────────────

audienceEl.addEventListener("input", () => {
  const len = audienceEl.value.length;
  audienceCounter.textContent = `${len} / 800`;
  audienceCounter.classList.toggle("char-counter--warn", len >= 720);
  audienceCounter.classList.toggle("char-counter--over", len >= 800);
});

// ─── State helpers ─────────────────────────────────────────────────────────────

function showState(state) {
  emptyState.hidden    = state !== "empty";
  loadingState.hidden  = state !== "loading";
  outputContent.hidden = state !== "output";
}

function setLoading(on) {
  generateBtn.disabled = on;
  btnText.hidden    = on;
  btnLoading.hidden = !on;
}

function clearFieldErrors() {
  ["product", "audience", "price"].forEach(id => {
    document.getElementById(id + "-error").textContent = "";
  });
}

function showFieldError(id, msg) {
  document.getElementById(id + "-error").textContent = msg;
}

// ─── Validation ────────────────────────────────────────────────────────────────

function validate(product, audience, price) {
  let ok = true;
  if (!product.trim()) {
    showFieldError("product", "Product name is required."); ok = false;
  } else if (product.trim().length > 200) {
    showFieldError("product", "Max 200 characters."); ok = false;
  }
  if (!audience.trim() || audience.trim().length < 5) {
    showFieldError("audience", "Please describe your audience (at least 5 characters)."); ok = false;
  } else if (audience.trim().length > 800) {
    showFieldError("audience", "Max 800 characters."); ok = false;
  }
  if (!price.trim()) {
    showFieldError("price", "Price is required."); ok = false;
  } else if (price.trim().length > 50) {
    showFieldError("price", "Max 50 characters."); ok = false;
  }
  return ok;
}

// ─── Section progress messages ────────────────────────────────────────────────

const SECTION_MESSAGES = {
  1:  "Crafting headline...",
  2:  "Building core offer...",
  3:  "Identifying pain points...",
  4:  "Writing transformation...",
  5:  "Creating bonuses...",
  6:  "Drafting guarantee...",
  7:  "Building urgency...",
  8:  "Writing call to action...",
  9:  "Creating ad copy...",
  10: "Writing DM script...",
};

let lastSection = 0;

function detectSection(text) {
  for (let i = lastSection + 1; i <= 10; i++) {
    if (new RegExp(`^${i}\\.\\s+[A-Z]`, "m").test(text)) {
      lastSection = i;
      loadingMsg.textContent = SECTION_MESSAGES[i] || "Generating...";
    }
  }
}

// ─── Section parser ────────────────────────────────────────────────────────────

function parseSections(text) {
  const lines    = text.split("\n");
  const sections = [];
  const re       = /^(\d{1,2})\.\s+([A-Z][A-Z\s\(\)]+)$/;
  let current    = null;

  for (const line of lines) {
    const m = line.match(re);
    if (m) {
      if (current) sections.push(current);
      current = { number: m[1], title: m[2].trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) sections.push(current);
  if (!sections.length) {
    sections.push({ number: "", title: "OUTPUT", lines: text.split("\n") });
  }
  return sections.map(s => ({
    number:  s.number,
    title:   s.title,
    content: s.lines.join("\n").trim(),
  }));
}

// ─── Clipboard helper ─────────────────────────────────────────────────────────

function copyToClipboard(text, btn) {
  const orig = btn.textContent;
  const done = () => {
    btn.textContent = "Copied!";
    setTimeout(() => { btn.textContent = orig; }, 2000);
  };
  navigator.clipboard.writeText(text).then(done).catch(() => {
    const ta = Object.assign(document.createElement("textarea"), {
      value: text,
      style: "position:fixed;opacity:0;pointer-events:none;",
    });
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    done();
  });
}

// ─── Get current output (respects inline edits) ───────────────────────────────

function getCurrentOutput() {
  const cards = sectionsContainer.querySelectorAll(".section-card");
  return Array.from(cards).map(card => {
    const title = card.querySelector(".section-title").textContent;
    const body  = card.querySelector(".section-body").textContent;
    return `${title}\n${body}`;
  }).join("\n\n");
}

// ─── Section renderer ─────────────────────────────────────────────────────────

let lastRawOutput = "";

function renderSections(rawText) {
  lastRawOutput = rawText;
  const sections = parseSections(rawText);
  sectionsContainer.innerHTML = "";

  sections.forEach(sec => {
    const card = document.createElement("div");
    card.className = "section-card";

    // ── Header ──
    const header = document.createElement("div");
    header.className = "section-header";

    const titleEl = document.createElement("span");
    titleEl.className = "section-title";
    titleEl.textContent = sec.number ? `${sec.number}. ${sec.title}` : sec.title;

    // Chevron for collapse
    const chevron = document.createElement("span");
    chevron.className = "section-chevron";
    chevron.textContent = "▾";

    // Edit button
    const editBtn = document.createElement("button");
    editBtn.className = "btn-edit-section";
    editBtn.textContent = "Edit";

    // Copy section button
    const copyBtn = document.createElement("button");
    copyBtn.className = "btn-copy-section";
    copyBtn.textContent = "Copy";

    header.appendChild(chevron);
    header.appendChild(titleEl);
    header.appendChild(editBtn);
    header.appendChild(copyBtn);

    // ── Body ──
    const body = document.createElement("pre");
    body.className = "section-body";
    body.textContent = sec.content;

    // ── Collapse / expand on header click (not on buttons) ──
    header.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      card.classList.toggle("collapsed");
      chevron.textContent = card.classList.contains("collapsed") ? "▸" : "▾";
    });

    // ── Inline edit ──
    editBtn.addEventListener("click", () => {
      const editing = body.isContentEditable;
      if (editing) {
        body.contentEditable = "false";
        body.classList.remove("editing");
        editBtn.textContent = "Edit";
      } else {
        // Expand if collapsed
        if (card.classList.contains("collapsed")) {
          card.classList.remove("collapsed");
          chevron.textContent = "▾";
        }
        body.contentEditable = "true";
        body.classList.add("editing");
        editBtn.textContent = "Done";
        body.focus();
        // Place cursor at end
        const range = document.createRange();
        range.selectNodeContents(body);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    });

    // ── Copy section (uses current text, respects edits) ──
    copyBtn.addEventListener("click", () => copyToClipboard(body.textContent, copyBtn));

    card.appendChild(header);
    card.appendChild(body);
    sectionsContainer.appendChild(card);
  });
}

// ─── Toolbar actions ──────────────────────────────────────────────────────────

copyAllBtn.addEventListener("click", () => copyToClipboard(getCurrentOutput(), copyAllBtn));

downloadBtn.addEventListener("click", () => {
  const text = getCurrentOutput();
  if (!text) return;
  const a = Object.assign(document.createElement("a"), {
    href:     URL.createObjectURL(new Blob([text], { type: "text/plain" })),
    download: "offercraft-output.txt",
  });
  a.click();
  URL.revokeObjectURL(a.href);
});

printBtn.addEventListener("click", () => window.print());

regenBtn.addEventListener("click", () => {
  if (form.requestSubmit) { form.requestSubmit(); }
  else { form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })); }
});

// ─── Scroll to output on mobile ───────────────────────────────────────────────

function scrollToOutput() {
  if (window.innerWidth <= 900) {
    document.querySelector(".panel-output").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// ─── History ──────────────────────────────────────────────────────────────────

const HISTORY_KEY = "offercraft_history";
const HISTORY_MAX = 10;

function getHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
  catch { return []; }
}

function saveHistory(arr) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(arr)); } catch {}
}

function addToHistory(inputs, output) {
  const arr = getHistory();
  arr.unshift({ id: Date.now(), createdAt: new Date().toISOString(), inputs, output });
  if (arr.length > HISTORY_MAX) arr.length = HISTORY_MAX;
  saveHistory(arr);
  renderHistory();
}

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (s < 60)   return "just now";
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function loadHistoryItem(item) {
  document.getElementById("product").value = item.inputs.product;
  audienceEl.value = item.inputs.audience;
  document.getElementById("price").value   = item.inputs.price;
  toneEl.value = item.inputs.tone;

  // Sync UI
  audienceEl.dispatchEvent(new Event("input"));
  updateTonePreview(item.inputs.tone);

  // Render saved output
  renderSections(item.output);
  showState("output");
  modeBadge.hidden = false;
  formError.hidden = true;
  scrollToOutput();
}

function deleteHistoryItem(id) {
  saveHistory(getHistory().filter(i => i.id !== id));
  renderHistory();
}

function renderHistory() {
  const arr = getHistory();
  historySection.hidden = arr.length === 0;
  historyCount.textContent = arr.length;
  historyList.innerHTML = "";

  arr.forEach(item => {
    const row = document.createElement("div");
    row.className = "history-item";
    row.innerHTML = `
      <div class="history-info">
        <span class="history-product">${esc(item.inputs.product)}</span>
        <span class="history-detail">${esc(item.inputs.tone)} · ${esc(item.inputs.price)}</span>
        <span class="history-time">${timeAgo(item.createdAt)}</span>
      </div>
      <div class="history-actions">
        <button class="btn-history-load">Load</button>
        <button class="btn-history-del" title="Remove">✕</button>
      </div>`;

    row.querySelector(".btn-history-load").addEventListener("click", () => loadHistoryItem(item));
    row.querySelector(".btn-history-del").addEventListener("click", () => deleteHistoryItem(item.id));
    historyList.appendChild(row);
  });
}

// History toggle
historyToggle.addEventListener("click", () => {
  const open = !historyList.hidden;
  historyList.hidden = open;
  historyChevron.textContent = open ? "▾" : "▴";
});

// Render on load
renderHistory();

// ─── Streaming fetch ──────────────────────────────────────────────────────────

async function streamGenerate(product, audience, price, tone) {
  const controller = new AbortController();
  const ABORT_AFTER = 60000;
  const abortTimer  = setTimeout(() => controller.abort(), ABORT_AFTER);

  // Slow-response warning (only before stream starts)
  const slowTimer = setTimeout(() => {
    if (!loadingState.classList.contains("is-streaming")) {
      loadingSlowMsg.hidden = false;
    }
  }, 20000);

  let fullText = "";
  lastSection  = 0;

  try {
    const res = await fetch(`${API_BASE}/generate-stream`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ product, audience, price, tone }),
      signal:  controller.signal,
    });

    // Non-2xx before streaming begins → treat as JSON error
    if (!res.ok) {
      let msg = `Request failed (HTTP ${res.status}).`;
      try { const d = await res.json(); msg = d.output || msg; } catch {}
      throw new Error(msg);
    }

    // Switch UI to streaming mode
    loadingState.classList.add("is-streaming");
    streamingText.textContent = "";
    loadingSlowMsg.hidden = true;
    loadingMsg.textContent = "Crafting headline...";

    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let   buffer  = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";

      for (const line of parts) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6).trim();
        if (raw === "[DONE]") continue;

        let parsed;
        try { parsed = JSON.parse(raw); } catch { continue; }

        if (parsed.error) throw new Error(parsed.error);
        if (parsed.text) {
          fullText += parsed.text;
          streamingText.textContent = fullText;
          streamingText.scrollTop   = streamingText.scrollHeight;
          detectSection(fullText);
        }
      }
    }

    return fullText;

  } finally {
    clearTimeout(abortTimer);
    clearTimeout(slowTimer);
    loadingState.classList.remove("is-streaming");
    loadingSlowMsg.hidden = true;
  }
}

// ─── Form submit ───────────────────────────────────────────────────────────────

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearFieldErrors();
  formError.hidden = true;

  const product  = document.getElementById("product").value;
  const audience = audienceEl.value;
  const price    = document.getElementById("price").value;
  const tone     = toneEl.value;

  if (!validate(product, audience, price)) return;

  setLoading(true);
  showState("loading");
  loadingState.classList.remove("is-streaming");
  streamingText.textContent = "";
  loadingMsg.textContent    = "Connecting to AI...";
  loadingSlowMsg.hidden     = true;
  modeBadge.hidden          = true;

  try {
    const output = await streamGenerate(product, audience, price, tone);

    if (!output.trim()) throw new Error("Empty response received.");

    renderSections(output);
    addToHistory({ product, audience, price, tone }, output);
    showState("output");
    modeBadge.hidden = false;
    sectionsContainer.scrollTop = 0;
    scrollToOutput();

  } catch (err) {
    formError.textContent = err.name === "AbortError"
      ? "Request timed out. Please try again."
      : err.message || "Network error. Please check your connection.";
    formError.hidden = false;
    showState("empty");
  } finally {
    setLoading(false);
  }
});
