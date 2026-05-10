/**
 * ── QuickClip Capture — Storage Utilities ──
 * Manages screenshot history and user preferences via chrome.storage.local.
 * Keeps a rolling window of MAX_HISTORY items to avoid unbounded growth.
 */

const KEYS = {
  HISTORY: 'qc_history',
  THEME: 'qc_theme',
};

const MAX_HISTORY = 50;

/* ── History ── */

/** Retrieve all saved screenshots (newest first). */
async function getHistory() {
  const result = await chrome.storage.local.get(KEYS.HISTORY);
  return result[KEYS.HISTORY] || [];
}

/** Prepend a new screenshot entry and trim to MAX_HISTORY. */
async function saveToHistory(entry) {
  const history = await getHistory();
  history.unshift(entry);
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  await chrome.storage.local.set({ [KEYS.HISTORY]: history });
}

/** Remove a single entry by its id. */
async function deleteFromHistory(id) {
  const history = await getHistory();
  const filtered = history.filter((e) => e.id !== id);
  await chrome.storage.local.set({ [KEYS.HISTORY]: filtered });
}

/** Wipe all history. */
async function clearHistory() {
  await chrome.storage.local.remove(KEYS.HISTORY);
}

/* ── Theme ── */

/** Get stored theme ('dark' | 'light'). Defaults to 'dark'. */
async function getTheme() {
  const result = await chrome.storage.local.get(KEYS.THEME);
  return result[KEYS.THEME] || 'dark';
}

/** Persist theme choice. */
async function saveTheme(theme) {
  await chrome.storage.local.set({ [KEYS.THEME]: theme });
}

/* ── Helpers ── */

/** Generate a short unique id. */
function generateId() {
  return 'qc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}
