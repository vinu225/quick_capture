/**
 * ══════════════════════════════════════════════════════
 *  QuickClip Capture — Popup Controller
 *
 *  Wires up the entire popup UI:
 *   • Tab navigation
 *   • Screenshot capture (tab / fullscreen / area)
 *   • Screen recording (start / pause / resume / stop)
 *   • History list (preview, copy, download, delete)
 *   • Theme toggle with persistence
 *   • Toast notifications
 * ══════════════════════════════════════════════════════
 */

document.addEventListener('DOMContentLoaded', init);

/* ── Globals ── */
let recorder = null;        // ScreenRecorder instance
let recordingBlob = null;   // last completed recording
let expandedHistoryId = null;

/* ══════════════════════ INIT ══════════════════════ */

async function init() {
  recorder = new ScreenRecorder();

  // 1. Restore theme
  await restoreTheme();

  // 2. Wire up tabs
  setupTabs();

  // 3. Wire up capture buttons
  setupCapture();

  // 4. Wire up recording controls
  setupRecording();

  // 5. Wire up history panel
  await loadHistoryPanel();

  // 6. Wire up preview modal
  setupPreviewModal();

  // 7. Wire up theme toggle
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
}

/* ══════════════════════ TABS ══════════════════════ */

function setupTabs() {
  const tabs = document.querySelectorAll('.tab');
  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      // Deactivate all
      tabs.forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));

      // Activate selected
      tab.classList.add('active');
      const panelId = 'panel-' + tab.dataset.panel;
      document.getElementById(panelId).classList.add('active');

      // Refresh history when switching to that tab
      if (tab.dataset.panel === 'history') loadHistoryPanel();
    });
  });
}

/* ══════════════════════ THEME ══════════════════════ */

async function restoreTheme() {
  const theme = await getTheme();
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.classList.remove('dark', 'light');
  document.documentElement.classList.add(theme);
}

async function toggleTheme() {
  const current = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  await saveTheme(next);
}

/* ══════════════════════ CAPTURE ══════════════════════ */

function setupCapture() {
  document.querySelectorAll('.capture-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleCapture(btn.dataset.mode));
  });
}

/**
 * Orchestrates a screenshot capture.
 * @param {'tab'|'fullscreen'|'area'} mode
 */
async function handleCapture(mode) {
  // Disable buttons while capturing
  const buttons = document.querySelectorAll('.capture-btn');
  buttons.forEach((b) => (b.disabled = true));

  try {
    if (mode === 'area') {
      // Area mode: tell content script to show overlay, then close popup
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error('No active tab');
      await chrome.tabs.sendMessage(tab.id, { action: 'INIT_AREA_SELECT' });
      window.close(); // popup must close so user can interact with the page
      return;
    }

    // Tab or Fullscreen: ask background to capture
    const action = mode === 'tab' ? 'CAPTURE_TAB' : 'CAPTURE_FULLSCREEN';
    const response = await chrome.runtime.sendMessage({ action });

    if (!response || !response.success) {
      throw new Error(response?.error || 'Capture failed');
    }

    // Copy to clipboard
    const copied = await copyImageToClipboard(response.dataUrl);
    if (!copied) throw new Error('Clipboard write failed');

    // Save to history
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const entry = createHistoryEntry(
      response.dataUrl,
      mode,
      tab?.title,
      tab?.url
    );
    await saveToHistory(entry);

    toast('Screenshot captured & copied!', 'success');
  } catch (err) {
    toast(err.message || 'Capture failed', 'error');
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

/* ══════════════════════ RECORDING ══════════════════════ */

function setupRecording() {
  const micToggle = document.getElementById('mic-toggle');
  const btnStart = document.getElementById('btn-start-rec');
  const btnPause = document.getElementById('btn-pause-rec');
  const btnStop = document.getElementById('btn-stop-rec');
  const btnDownload = document.getElementById('btn-download-rec');

  // Mic toggle
  micToggle.addEventListener('click', () => {
    const on = micToggle.getAttribute('aria-checked') === 'true';
    micToggle.setAttribute('aria-checked', String(!on));
  });

  // Start
  btnStart.addEventListener('click', async () => {
    const withMic = micToggle.getAttribute('aria-checked') === 'true';
    btnStart.disabled = true;
    btnStart.textContent = '⏳ Starting…';

    await recorder.start({
      withMicrophone: withMic,
      onTick: (sec) => {
        document.getElementById('rec-timer').textContent = formatTime(sec);
      },
      onStop: (blob) => {
        recordingBlob = blob;
        showRecIdle();
        showRecResult(blob);
        toast('Recording saved!', 'success');
        // Update nav dot
        document.getElementById('rec-dot').classList.add('hidden');
      },
      onError: (msg) => {
        toast(msg, 'error');
        showRecIdle();
      },
    });

    // If we got here the recording started (no error thrown)
    if (recorder.state === 'recording') {
      showRecActive();
      document.getElementById('rec-dot').classList.remove('hidden');
      toast('Recording started', 'success');
    } else {
      // User cancelled the dialog
      btnStart.disabled = false;
      btnStart.textContent = '🔴 Start Recording';
    }
  });

  // Pause / Resume
  btnPause.addEventListener('click', () => {
    if (recorder.state === 'recording') {
      recorder.pause();
      btnPause.textContent = '▶️ Resume';
      document.getElementById('rec-label').textContent = 'Paused';
      document.getElementById('rec-pulse').classList.add('paused');
    } else if (recorder.state === 'paused') {
      recorder.resume();
      btnPause.textContent = '⏸️ Pause';
      document.getElementById('rec-label').textContent = 'Recording';
      document.getElementById('rec-pulse').classList.remove('paused');
    }
  });

  // Stop
  btnStop.addEventListener('click', () => {
    recorder.stop();
  });

  // Download
  btnDownload.addEventListener('click', () => {
    if (!recordingBlob) return;
    const url = URL.createObjectURL(recordingBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'quickclip_recording_' + Date.now() + '.webm';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('Recording downloaded!', 'success');
  });
}

/** Show the "idle / ready to record" state. */
function showRecIdle() {
  document.getElementById('rec-status').classList.add('hidden');
  document.getElementById('mic-row').style.display = '';
  document.getElementById('rec-controls').classList.remove('hidden');
  document.getElementById('rec-active-controls').classList.add('hidden');
  const btnStart = document.getElementById('btn-start-rec');
  btnStart.disabled = false;
  btnStart.textContent = '🔴 Start Recording';
}

/** Show the "currently recording" state. */
function showRecActive() {
  document.getElementById('rec-status').classList.remove('hidden');
  document.getElementById('rec-result').classList.add('hidden');
  document.getElementById('mic-row').style.display = 'none';
  document.getElementById('rec-controls').classList.add('hidden');
  document.getElementById('rec-active-controls').classList.remove('hidden');
  document.getElementById('rec-label').textContent = 'Recording';
  document.getElementById('rec-pulse').classList.remove('paused');
  document.getElementById('btn-pause-rec').textContent = '⏸️ Pause';
}

/** Show the download card after a recording finishes. */
function showRecResult(blob) {
  const el = document.getElementById('rec-result');
  el.classList.remove('hidden');
  const sizeMB = (blob.size / 1024 / 1024).toFixed(1);
  document.getElementById('rec-size').textContent = sizeMB + ' MB';
}

/** Format seconds → "MM:SS". */
function formatTime(totalSeconds) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return m + ':' + s;
}

/* ══════════════════════ HISTORY ══════════════════════ */

async function loadHistoryPanel() {
  const list = document.getElementById('history-list');
  const empty = document.getElementById('history-empty');
  const countEl = document.getElementById('history-count');

  const history = await getHistory();

  countEl.textContent = history.length + ' capture' + (history.length !== 1 ? 's' : '') + ' saved locally';

  if (history.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  list.innerHTML = '';

  history.forEach((entry, i) => {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.style.animationDelay = (i * 0.04) + 's';

    const modeLabels = { tab: '🖥️ Tab', fullscreen: '🖼️ Full', area: '✂️ Area' };

    item.innerHTML = `
      <div class="history-row" data-id="${entry.id}">
        <div class="history-thumb"><img src="${entry.dataUrl}" alt="" loading="lazy"/></div>
        <div class="history-meta">
          <span class="history-title">${escHtml(entry.title || 'Untitled')}</span>
          <span class="history-sub">
            <span>${modeLabels[entry.mode] || entry.mode}</span>
            <span>·</span>
            <span>${timeAgo(entry.timestamp)}</span>
          </span>
        </div>
        <svg class="history-expand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>
      </div>
      <div class="history-actions" data-actions-id="${entry.id}">
        <button class="action-btn" data-act="copy" data-id="${entry.id}">📋 Copy</button>
        <button class="action-btn" data-act="download" data-id="${entry.id}">💾 Save</button>
        <button class="action-btn" data-act="preview" data-id="${entry.id}">🔍 Preview</button>
        <button class="action-btn del" data-act="delete" data-id="${entry.id}">🗑️ Delete</button>
      </div>
    `;

    // Toggle expand
    item.querySelector('.history-row').addEventListener('click', () => {
      const actions = item.querySelector('.history-actions');
      const chevron = item.querySelector('.history-expand');
      const isOpen = actions.classList.contains('open');

      // Close any other open one
      document.querySelectorAll('.history-actions.open').forEach((a) => a.classList.remove('open'));
      document.querySelectorAll('.history-expand.open').forEach((c) => c.classList.remove('open'));

      if (!isOpen) {
        actions.classList.add('open');
        chevron.classList.add('open');
        expandedHistoryId = entry.id;
      } else {
        expandedHistoryId = null;
      }
    });

    // Action buttons
    item.querySelectorAll('.action-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleHistoryAction(btn.dataset.act, entry);
      });
    });

    list.appendChild(item);
  });

  // Clear all
  document.getElementById('btn-clear-history').onclick = async () => {
    await clearHistory();
    await loadHistoryPanel();
    toast('History cleared', 'success');
  };
}

/**
 * Handle an action button click on a history item.
 * @param {'copy'|'download'|'preview'|'delete'} action
 * @param {object} entry
 */
async function handleHistoryAction(action, entry) {
  switch (action) {
    case 'copy':
      const ok = await copyImageToClipboard(entry.dataUrl);
      toast(ok ? 'Copied to clipboard!' : 'Copy failed', ok ? 'success' : 'error');
      break;

    case 'download':
      downloadScreenshot(entry.dataUrl, 'quickclip_' + entry.mode + '_' + entry.id + '.png');
      toast('Downloaded!', 'success');
      break;

    case 'preview':
      openPreview(entry);
      break;

    case 'delete':
      await deleteFromHistory(entry.id);
      await loadHistoryPanel();
      toast('Deleted', 'success');
      break;
  }
}

/** Relative time label. */
function timeAgo(ts) {
  const diff = Date.now() - ts;
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
  return new Date(ts).toLocaleDateString();
}

/** Minimal HTML escaping. */
function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

/* ══════════════════════ PREVIEW MODAL ══════════════════════ */

let previewEntry = null;

function setupPreviewModal() {
  document.getElementById('btn-close-preview').addEventListener('click', closePreview);
  document.getElementById('btn-preview-copy').addEventListener('click', async () => {
    if (!previewEntry) return;
    const ok = await copyImageToClipboard(previewEntry.dataUrl);
    toast(ok ? 'Copied!' : 'Copy failed', ok ? 'success' : 'error');
  });
  document.getElementById('btn-preview-dl').addEventListener('click', () => {
    if (!previewEntry) return;
    downloadScreenshot(previewEntry.dataUrl, 'quickclip_' + previewEntry.id + '.png');
    toast('Downloaded!', 'success');
  });
}

function openPreview(entry) {
  previewEntry = entry;
  document.getElementById('preview-img').src = entry.dataUrl;
  document.getElementById('preview-title').textContent = entry.title || 'Preview';
  document.getElementById('preview-meta').textContent = new Date(entry.timestamp).toLocaleString();
  document.getElementById('preview-modal').classList.remove('hidden');
}

function closePreview() {
  document.getElementById('preview-modal').classList.add('hidden');
  previewEntry = null;
}

/* ══════════════════════ TOAST NOTIFICATIONS ══════════════════════ */

/**
 * Show a toast notification.
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 */
function toast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };

  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = (icons[type] || '') + '  ' + message;
  el.addEventListener('click', () => removeToast(el));

  container.appendChild(el);

  // Auto-dismiss after 3s
  setTimeout(() => removeToast(el), 3000);
}

function removeToast(el) {
  el.classList.add('removing');
  setTimeout(() => el.remove(), 350);
}
