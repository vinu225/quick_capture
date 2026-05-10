/**
 * ── QuickClip Capture — Content Script ──
 *
 * Injected into every page. Responsibilities:
 *  1. Create a drag-to-select overlay when the popup asks for area capture
 *  2. Send the selected rectangle back to the background for cropping
 *  3. Copy the result to the clipboard and show a toast in the page
 */

(() => {
  /* ─── State ─── */
  let overlay = null;
  let selection = null;
  let dimLabel = null;
  let isSelecting = false;
  let startX = 0;
  let startY = 0;

  /* ─── Message Listener ─── */

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.action === 'INIT_AREA_SELECT') {
      createOverlay();
      sendResponse({ ok: true });
      return true;
    }
    if (msg.action === 'CANCEL_AREA_SELECT') {
      removeOverlay();
      sendResponse({ ok: true });
      return true;
    }
    return false;
  });

  /* ─── Overlay Creation ─── */

  function createOverlay() {
    removeOverlay(); // clear any stale one

    overlay = el('div', {
      id: 'qc-overlay',
      style: `
        position:fixed; inset:0; z-index:2147483647;
        background:rgba(0,0,0,0.35); cursor:crosshair;
        backdrop-filter:blur(1px);
        animation:qcFadeIn .2s ease;
      `,
    });

    // Instructions
    const instr = el('div', {
      id: 'qc-instructions',
      style: `
        position:absolute; top:50%; left:50%;
        transform:translate(-50%,-50%);
        display:flex; flex-direction:column; align-items:center; gap:8px;
        color:#fff; font-family:Inter,system-ui,sans-serif;
        font-size:15px; font-weight:500;
        text-shadow:0 2px 8px rgba(0,0,0,.5);
        pointer-events:none;
      `,
    });
    instr.innerHTML = `
      <span style="font-size:28px">🎯</span>
      <span>Click &amp; drag to select an area</span>
      <span style="opacity:.55;font-size:12px">Press <kbd>Esc</kbd> to cancel</span>
    `;
    overlay.appendChild(instr);

    // Selection box
    selection = el('div', {
      id: 'qc-selection',
      style: `
        position:fixed; display:none;
        border:2px solid #3B82F6;
        background:rgba(59,130,246,.07);
        box-shadow:0 0 0 9999px rgba(0,0,0,.45),
                   inset 0 0 0 1px rgba(255,255,255,.12);
        border-radius:2px; pointer-events:none;
        z-index:2147483647;
      `,
    });
    overlay.appendChild(selection);

    // Dimension label
    dimLabel = el('div', {
      id: 'qc-dim',
      style: `
        position:fixed; display:none;
        padding:3px 8px; border-radius:4px;
        background:rgba(0,0,0,.8); color:#93C5FD;
        font-family:monospace; font-size:11px;
        font-weight:600; pointer-events:none;
        z-index:2147483647; white-space:nowrap;
      `,
    });
    overlay.appendChild(dimLabel);

    // Inject animation keyframe
    if (!document.getElementById('qc-style')) {
      const s = document.createElement('style');
      s.id = 'qc-style';
      s.textContent = `
        @keyframes qcFadeIn { from{opacity:0} to{opacity:1} }
        @keyframes qcToastIn { from{opacity:0;transform:translateY(16px) scale(.95)} to{opacity:1;transform:translateY(0) scale(1)} }
      `;
      document.head.appendChild(s);
    }

    document.body.appendChild(overlay);

    overlay.addEventListener('mousedown', onDown);
    overlay.addEventListener('mousemove', onMove);
    overlay.addEventListener('mouseup', onUp);
    document.addEventListener('keydown', onKey);
  }

  function removeOverlay() {
    if (overlay) {
      overlay.removeEventListener('mousedown', onDown);
      overlay.removeEventListener('mousemove', onMove);
      overlay.removeEventListener('mouseup', onUp);
      overlay.remove();
      overlay = null;
      selection = null;
      dimLabel = null;
    }
    document.removeEventListener('keydown', onKey);
    isSelecting = false;
  }

  /* ─── Mouse Handlers ─── */

  function onDown(e) {
    e.preventDefault();
    isSelecting = true;
    startX = e.clientX;
    startY = e.clientY;
    if (selection) {
      selection.style.display = 'block';
      selection.style.left = startX + 'px';
      selection.style.top = startY + 'px';
      selection.style.width = '0';
      selection.style.height = '0';
    }
    const instr = document.getElementById('qc-instructions');
    if (instr) instr.style.display = 'none';
  }

  function onMove(e) {
    if (!isSelecting || !selection || !dimLabel) return;
    e.preventDefault();
    const x = Math.min(e.clientX, startX);
    const y = Math.min(e.clientY, startY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    selection.style.left = x + 'px';
    selection.style.top = y + 'px';
    selection.style.width = w + 'px';
    selection.style.height = h + 'px';
    dimLabel.style.display = 'block';
    dimLabel.style.left = (x + w / 2 - 30) + 'px';
    dimLabel.style.top = (y + h + 8) + 'px';
    dimLabel.textContent = w + ' × ' + h;
  }

  function onUp(e) {
    if (!isSelecting) return;
    e.preventDefault();
    isSelecting = false;

    const rect = {
      x: Math.min(e.clientX, startX),
      y: Math.min(e.clientY, startY),
      width: Math.abs(e.clientX - startX),
      height: Math.abs(e.clientY - startY),
    };

    if (rect.width < 10 || rect.height < 10) {
      removeOverlay();
      return;
    }

    removeOverlay();

    // Small delay so the overlay clears before the capture
    setTimeout(() => {
      chrome.runtime.sendMessage(
        {
          action: 'AREA_SELECTED',
          payload: { ...rect, dpr: window.devicePixelRatio },
        },
        (response) => {
          if (response && response.success && response.dataUrl) {
            // Copy to clipboard in the page context
            copyInPage(response.dataUrl);
            // Save to history
            saveAreaToHistory(response.dataUrl, rect);
            showToast('Area screenshot copied to clipboard!');
          } else {
            showToast('Area capture failed', true);
          }
        }
      );
    }, 120);
  }

  function onKey(e) {
    if (e.key === 'Escape') removeOverlay();
  }

  /* ─── Helpers ─── */

  async function copyInPage(dataUrl) {
    try {
      const r = await fetch(dataUrl);
      const blob = await r.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    } catch (err) {
      console.warn('[QuickClip] clipboard copy in page failed:', err);
    }
  }

  function saveAreaToHistory(dataUrl, rect) {
    const entry = {
      id: 'qc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      dataUrl,
      timestamp: Date.now(),
      mode: 'area',
      title: document.title,
      url: location.href,
    };
    chrome.storage.local.get('qc_history', (res) => {
      const h = res.qc_history || [];
      h.unshift(entry);
      if (h.length > 50) h.length = 50;
      chrome.storage.local.set({ qc_history: h });
    });
  }

  function showToast(message, isError) {
    const t = el('div', {
      style: `
        position:fixed; bottom:24px; right:24px; z-index:2147483647;
        display:flex; align-items:center; gap:10px;
        padding:14px 20px; border-radius:12px;
        background:linear-gradient(135deg,#1e293b,#0f172a);
        color:#e2e8f0; font-family:Inter,system-ui,sans-serif;
        font-size:14px; font-weight:500;
        border:1px solid ${isError ? 'rgba(239,68,68,.35)' : 'rgba(59,130,246,.3)'};
        box-shadow:0 20px 60px rgba(0,0,0,.45),
                   0 0 20px ${isError ? 'rgba(239,68,68,.12)' : 'rgba(59,130,246,.12)'};
        animation:qcToastIn .3s ease both;
      `,
    });
    t.textContent = (isError ? '❌ ' : '✅ ') + message;
    document.body.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity .3s, transform .3s';
      t.style.opacity = '0';
      t.style.transform = 'translateY(12px)';
      setTimeout(() => t.remove(), 350);
    }, 2500);
  }

  /** Tiny element helper. */
  function el(tag, attrs) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'style') e.style.cssText = v;
      else e.setAttribute(k, v);
    }
    return e;
  }
})();
