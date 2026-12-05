const MAX_LOGS = 200;
let writeQueue = Promise.resolve();

function isInjectable(url) {
  if (!url) return false;
  return (
    (url.startsWith("http://") || url.startsWith("https://")) &&
    !url.startsWith("https://chrome.google.com/webstore") &&
    !url.startsWith("https://chromewebstore.google.com")
  );
}

async function capturePageHtml(tabId, url) {
  if (!isInjectable(url)) return null;
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => document.documentElement.outerHTML
    });
    return results?.[0]?.result || null;
  } catch {
    return null;
  }
}

function saveVisit(entry) {
  writeQueue = writeQueue.then(async () => {
    const { logs = [] } = await chrome.storage.local.get("logs");
    const last = logs[0];

    if (
      last &&
      last.tabId === entry.tabId &&
      last.url === entry.url &&
      entry.timestamp - last.timestamp < 2000
    ) {
      logs[0] = { ...last, ...entry };
    } else {
      logs.unshift(entry);
    }

    if (logs.length > MAX_LOGS) {
      logs.length = MAX_LOGS;
    }

    await chrome.storage.local.set({ logs });
  });
}

async function handleNavigation(details, delayMs = 0) {
  if (details.frameId !== 0) return;

  if (delayMs > 0) {
    await new Promise((r) => setTimeout(r, delayMs));
  }

  let tab;
  try {
    tab = await chrome.tabs.get(details.tabId);
  } catch {
    return;
  }

  const now = new Date();
  const html = await capturePageHtml(details.tabId, tab.url);

  saveVisit({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    tabId: details.tabId,
    url: tab.url,
    title: tab.title || tab.url,
    date: now.toLocaleDateString(),
    time: now.toLocaleTimeString(),
    timestamp: now.getTime(),
    html
  });
}

chrome.webNavigation.onCompleted.addListener((details) => {
  handleNavigation(details, 0);
});

chrome.webNavigation.onHistoryStateUpdated.addListener((details) => {
  handleNavigation(details, 700);
});

chrome.webNavigation.onReferenceFragmentUpdated.addListener((details) => {
  handleNavigation(details, 300);
});