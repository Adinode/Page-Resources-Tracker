const statusEl = document.getElementById("status");
const listEl = document.getElementById("list");

function setStatus(msg) {
  statusEl.textContent = msg;
  setTimeout(() => {
    if (statusEl.textContent === msg) statusEl.textContent = "";
  }, 2500);
}

function downloadText(content, filename, mime = "text/html") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: false }, () => {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
}

function makeFilename(title, ext = "html") {
  const clean = (title || "page").replace(/[^a-z0-9]/gi, "_").slice(0, 45);
  return `${clean}_${Date.now()}.${ext}`;
}

async function getActiveTabSource() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url?.startsWith("http")) {
    throw new Error("Cannot read source on this page.");
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => document.documentElement.outerHTML
  });
  if (!results?.[0]?.result) {
    throw new Error("Failed to read page source.");
  }
  return { html: results[0].result, title: tab.title, url: tab.url };
}

document.getElementById("copyCurrent").addEventListener("click", async () => {
  try {
    const { html } = await getActiveTabSource();
    await navigator.clipboard.writeText(html);
    setStatus("Copied live page HTML.");
  } catch (err) {
    setStatus(err.message);
  }
});

document.getElementById("downloadCurrent").addEventListener("click", async () => {
  try {
    const { html, title } = await getActiveTabSource();
    downloadText(html, makeFilename(title));
    setStatus("Downloaded live page HTML.");
  } catch (err) {
    setStatus(err.message);
  }
});

document.getElementById("exportCsv").addEventListener("click", async () => {
  const { logs = [] } = await chrome.storage.local.get("logs");
  const rows = [["Date", "Time", "Title", "URL"]];
  for (const item of logs) {
    rows.push([
      item.date,
      item.time,
      `"${(item.title || "").replace(/"/g, '""')}"`,
      `"${(item.url || "").replace(/"/g, '""')}"`
    ]);
  }
  const csv = rows.map((r) => r.join(",")).join("\n");
  downloadText(csv, `browsing_log_${Date.now()}.csv`, "text/csv");
  setStatus("Exported CSV log.");
});

document.getElementById("clearLogs").addEventListener("click", async () => {
  await chrome.storage.local.set({ logs: [] });
  renderLogs();
  setStatus("Logs cleared.");
});

async function renderLogs() {
  const { logs = [] } = await chrome.storage.local.get("logs");
  listEl.innerHTML = "";

  if (!logs.length) {
    listEl.textContent = "No visits tracked yet.";
    return;
  }

  for (const item of logs) {
    const div = document.createElement("div");
    div.className = "entry";

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = `${item.date} | ${item.time}`;

    const url = document.createElement("div");
    url.className = "url";
    url.textContent = item.url;

    const actions = document.createElement("div");
    actions.className = "actions";

    const copyBtn = document.createElement("button");
    copyBtn.textContent = item.html ? "Copy HTML" : "No HTML";
    copyBtn.disabled = !item.html;
    copyBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(item.html);
      setStatus("Copied saved HTML.");
    });

    const dlBtn = document.createElement("button");
    dlBtn.textContent = "Download HTML";
    dlBtn.disabled = !item.html;
    dlBtn.addEventListener("click", () => {
      downloadText(item.html, makeFilename(item.title));
      setStatus("Downloaded saved HTML.");
    });

    actions.append(copyBtn, dlBtn);
    div.append(meta, url, actions);
    listEl.appendChild(div);
  }
}

renderLogs();