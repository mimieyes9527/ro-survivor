// 側邊面板：收集設定、發開始／停止給遊戲分頁的 content.js，並顯示回傳的狀態與 log。
const $ = id => document.getElementById(id);
const DEFAULTS = { stopTime: '12:00', stopBag: true, flipOff: true, moveSweep: true,
  hold: 600, delay: 800, jitter: 150, equipMode: 'gs', phase: 'job1', bossMode: false };

function readSettings() {
  return {
    stopTime: $('ro-stop-time').value || '12:00',
    stopBag: $('ro-stop-bag').checked,
    flipOff: $('ro-flip-off').checked,
    moveSweep: $('ro-move-sweep').checked,
    hold: +$('ro-move-hold').value || 600,
    delay: +$('ro-move-delay').value || 800,
    jitter: +$('ro-move-jitter').value || 150,
    equipMode: $('ro-equip-mode').value,
    phase: $('ro-phase').value,
    bossMode: $('ro-boss-mode').checked,
  };
}

function applySettings(s) {
  $('ro-stop-time').value = s.stopTime;
  $('ro-stop-bag').checked = s.stopBag;
  $('ro-flip-off').checked = s.flipOff;
  $('ro-move-sweep').checked = s.moveSweep;
  $('ro-move-hold').value = s.hold;
  $('ro-move-delay').value = s.delay;
  $('ro-move-jitter').value = s.jitter;
  $('ro-equip-mode').value = s.equipMode;
  $('ro-phase').value = s.phase;
  $('ro-boss-mode').checked = s.bossMode;
}

function logLine(time, msg) {
  const div = $('ro-log');
  div.innerHTML = `[${time}] ${msg}<br>` + div.innerHTML;
}

async function gameTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendToGame(msg) {
  const tab = await gameTab();
  if (!tab) return null;
  try {
    return await chrome.tabs.sendMessage(tab.id, msg);
  } catch (e) {
    return null; // content script 不在這個分頁（不是遊戲頁面）
  }
}

async function refreshWarn() {
  const tab = await gameTab();
  const onGame = !!(tab && tab.url && tab.url.includes('ro.hans-webgametw.com'));
  $('ro-warn').style.display = onGame ? 'none' : 'block';
  return onGame;
}

$('ro-start').onclick = async () => {
  const settings = readSettings();
  await chrome.storage.local.set({ roSettings: settings });
  const res = await sendToGame({ type: 'ro-start', settings });
  if (!res) {
    logLine(new Date().toLocaleTimeString('zh-TW'), '開始失敗：目前分頁不是遊戲頁面，請先開 ro.hans-webgametw.com');
    await refreshWarn();
  }
};

$('ro-stop').onclick = async () => {
  await sendToGame({ type: 'ro-stop' });
};

$('ro-canvas-test').onclick = async () => {
  const res = await sendToGame({ type: 'ro-canvas-test' });
  if (!res) logLine(new Date().toLocaleTimeString('zh-TW'), '測試失敗：目前分頁不是遊戲頁面');
};

// 設定一改就即時同步給遊戲分頁（不用重按開始）
for (const id of ['ro-stop-time', 'ro-stop-bag', 'ro-flip-off', 'ro-move-sweep',
                  'ro-move-hold', 'ro-move-delay', 'ro-move-jitter',
                  'ro-equip-mode', 'ro-phase', 'ro-boss-mode']) {
  $(id).addEventListener('change', async () => {
    const settings = readSettings();
    await chrome.storage.local.set({ roSettings: settings });
    await sendToGame({ type: 'ro-settings', settings });
  });
}

// 接收 content.js 回傳的狀態與 log
chrome.runtime.onMessage.addListener(msg => {
  if (msg.type === 'ro-log') logLine(msg.time, msg.msg);
  if (msg.type === 'ro-status') {
    $('ro-status').textContent = msg.status;
    $('ro-stage').textContent = msg.stage || '-';
    $('ro-bag').textContent = msg.bag || '-';
  }
});

// 開面板時：讀回上次設定、問遊戲分頁目前狀態
(async () => {
  const { roSettings } = await chrome.storage.local.get('roSettings');
  applySettings({ ...DEFAULTS, ...(roSettings || {}) });
  await refreshWarn();
  const res = await sendToGame({ type: 'ro-ping' });
  if (res) {
    $('ro-status').textContent = res.status;
    $('ro-stage').textContent = res.stage || '-';
    $('ro-bag').textContent = res.bag || '-';
  }
})();
