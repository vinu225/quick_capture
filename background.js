/**
 * ── QuickClip Capture — Background Service Worker ──
 *
 * Responsibilities:
 *  1. Listen for messages from the popup / content scripts
 *  2. Capture the visible tab via chrome.tabs.captureVisibleTab
 *  3. Crop screenshots for area-select mode
 *  4. Handle keyboard shortcut commands
 *  5. Show badge feedback on successful captures
 */

/* ─── Message Router ─── */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    // ── Tab Screenshot ──
    case 'CAPTURE_TAB':
      captureTab().then(sendResponse);
      return true; // keep the message channel open for async

    // ── Fullscreen Screenshot (same API, full viewport) ──
    case 'CAPTURE_FULLSCREEN':
      captureTab().then(sendResponse);
      return true;

    // ── Area Screenshot: content script sends the rect ──
    case 'AREA_SELECTED':
      handleAreaCapture(message.payload).then(sendResponse);
      return true;

    default:
      return false;
  }
});

/* ─── Keyboard Shortcuts ─── */

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'capture-screenshot') {
    const result = await captureTab();
    if (result.success) {
      // Save to history from the background
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const entry = {
        id: 'qc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        dataUrl: result.dataUrl,
        timestamp: Date.now(),
        mode: 'tab',
        title: tab?.title || 'Untitled',
        url: tab?.url || '',
      };
      const existing = await chrome.storage.local.get('qc_history');
      const history = existing.qc_history || [];
      history.unshift(entry);
      if (history.length > 50) history.length = 50;
      await chrome.storage.local.set({ qc_history: history });

      // Flash a green badge
      showBadge('✓', '#10B981');
    }
  }

  if (command === 'toggle-recording') {
    // Forward to the active tab's content script (recording needs a page context)
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, { action: 'TOGGLE_RECORDING' });
    }
  }
});

/* ─── Install Handler ─── */

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.local.set({ qc_theme: 'dark' });
    console.log('[QuickClip] Extension installed successfully.');
  }
});

/* ─── Core Functions ─── */

/**
 * Capture the currently visible tab as a PNG data URL.
 * @returns {Promise<{success:boolean, dataUrl?:string, error?:string}>}
 */
async function captureTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.windowId) {
      return { success: false, error: 'No active window found.' };
    }
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: 'png',
      quality: 100,
    });
    return { success: true, dataUrl };
  } catch (err) {
    return { success: false, error: err.message || 'Capture failed.' };
  }
}

/**
 * Capture the visible tab then crop to the rectangle the user selected.
 * Uses OffscreenCanvas (available in service workers) for fast cropping.
 * @param {{x:number,y:number,width:number,height:number,dpr:number}} area
 */
async function handleAreaCapture(area) {
  const result = await captureTab();
  if (!result.success) return result;

  try {
    const cropped = await cropImage(
      result.dataUrl,
      Math.round(area.x * area.dpr),
      Math.round(area.y * area.dpr),
      Math.round(area.width * area.dpr),
      Math.round(area.height * area.dpr)
    );
    return { success: true, dataUrl: cropped };
  } catch (err) {
    return { success: false, error: err.message || 'Crop failed.' };
  }
}

/**
 * Crop a data-URL image using OffscreenCanvas + createImageBitmap.
 * @returns {Promise<string>} cropped data URL
 */
async function cropImage(dataUrl, x, y, w, h) {
  const resp = await fetch(dataUrl);
  const blob = await resp.blob();
  const bitmap = await createImageBitmap(blob, x, y, w, h);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  const croppedBlob = await canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('FileReader failed'));
    reader.readAsDataURL(croppedBlob);
  });
}

/**
 * Flash a temporary badge on the extension icon.
 * @param {string} text
 * @param {string} color  hex colour
 */
function showBadge(text, color) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 2000);
}
