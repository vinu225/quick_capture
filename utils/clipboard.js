/**
 * ── QuickClip Capture — Clipboard Utilities ──
 * Copies image data URLs to the system clipboard using the Clipboard API.
 */

/**
 * Copy a base64 data-URL image to the clipboard.
 * Converts to a PNG Blob first because the Clipboard API requires blobs.
 * @param {string} dataUrl - A data:image/png;base64,… string
 */
async function copyImageToClipboard(dataUrl) {
  try {
    const response = await fetch(dataUrl);
    const blob = await response.blob();

    // Ensure the blob is PNG (clipboard requires it)
    const pngBlob =
      blob.type === 'image/png' ? blob : await convertToPng(dataUrl);

    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': pngBlob }),
    ]);
    return true;
  } catch (err) {
    console.error('[QuickClip] Clipboard write failed:', err);
    return false;
  }
}

/**
 * Fallback: redraw the image onto a canvas and export as PNG Blob.
 * @param {string} dataUrl
 * @returns {Promise<Blob>}
 */
function convertToPng(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob((blob) => (blob ? resolve(blob) : reject('Blob failed')), 'image/png');
    };
    img.onerror = () => reject('Image load failed');
    img.src = dataUrl;
  });
}

/**
 * Copy plain text to the clipboard.
 * @param {string} text
 */
async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    console.error('[QuickClip] Text clipboard write failed:', err);
    return false;
  }
}
