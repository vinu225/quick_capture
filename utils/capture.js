/**
 * ── QuickClip Capture — Capture Utilities ──
 * Helpers for downloading screenshots and creating history entries.
 */

/**
 * Trigger a browser download for a data-URL image.
 * @param {string} dataUrl
 * @param {string} [filename]
 */
function downloadScreenshot(dataUrl, filename) {
  const name = filename || 'quickclip_' + Date.now() + '.png';
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Build a standard history entry object.
 * @param {string} dataUrl
 * @param {'tab'|'fullscreen'|'area'} mode
 * @param {string} title - Page title
 * @param {string} url   - Page URL
 * @returns {object}
 */
function createHistoryEntry(dataUrl, mode, title, url) {
  return {
    id: 'qc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    dataUrl,
    timestamp: Date.now(),
    mode,
    title: title || 'Untitled',
    url: url || '',
  };
}
