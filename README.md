# QuickClip Capture — Chrome Extension

A modern, production-ready Chrome Extension for capturing screenshots, recording your screen, and managing capture history — all from a sleek popup toolbar.

---

## ✨ Features

| Feature | Details |
|---------|---------|
| **Tab Screenshot** | Capture the visible area of the current tab |
| **Full-Screen Screenshot** | Capture the entire visible viewport |
| **Area Screenshot** | Click-and-drag to select any region on the page |
| **Auto Clipboard** | Every capture is automatically copied to your clipboard |
| **PNG Download** | One-click download of any screenshot |
| **Screen Recording** | Record your screen with start/stop/pause/resume |
| **Microphone Audio** | Optional mic mixing for narration |
| **WebM Export** | Download recordings as `.webm` video files |
| **Capture History** | Locally stored list of recent screenshots (up to 50) |
| **Preview Modal** | Full-size preview with copy & download actions |
| **Dark / Light Mode** | Toggle theme with automatic persistence |
| **Toast Notifications** | Non-intrusive feedback on every action |
| **Keyboard Shortcuts** | `Ctrl+Shift+S` for screenshot, `Ctrl+Shift+R` for recording |

---

## 📁 Project Structure

```
QuickClipCapture/
├── manifest.json          # Chrome Extension Manifest V3
├── popup.html             # Popup UI markup
├── popup.css              # Full stylesheet (dark/light themes, animations)
├── popup.js               # Popup controller (tabs, capture, recording, history)
├── background.js          # Service worker (capture API, cropping, shortcuts)
├── content.js             # Content script (area selection overlay)
├── recorder.js            # ScreenRecorder class (MediaRecorder API wrapper)
│
├── utils/
│   ├── clipboard.js       # Clipboard API helpers
│   ├── capture.js         # Download & history-entry helpers
│   └── storage.js         # chrome.storage.local helpers
│
├── icons/
│   ├── icon16.png         # Toolbar icon (16×16)
│   ├── icon48.png         # Extension management icon (48×48)
│   └── icon128.png        # Chrome Web Store icon (128×128)
│
└── assets/
    └── sounds/            # Reserved for notification sounds
```

---

## 🚀 Setup Instructions

### 1. Clone or download this folder

Make sure you have the complete `QuickClipCapture/` directory on your computer.

### 2. Open Chrome Extensions page

Navigate to:
```
chrome://extensions/
```

### 3. Enable Developer Mode

Toggle the **"Developer mode"** switch in the top-right corner.

### 4. Load the extension

1. Click **"Load unpacked"**
2. Select the `QuickClipCapture/` folder
3. The extension icon will appear in your toolbar

### 5. Pin the extension (recommended)

Click the puzzle-piece icon in Chrome's toolbar and pin **QuickClip Capture** for quick access.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl + Shift + S` | Capture current tab screenshot |
| `Ctrl + Shift + R` | Toggle screen recording |

> **Note:** If shortcuts conflict with other extensions, go to `chrome://extensions/shortcuts` to reassign them.

---

## 🔒 Permissions Explained

| Permission | Why it's needed |
|------------|-----------------|
| `activeTab` | Access the current tab for screenshot capture |
| `scripting` | Inject the area-selection overlay into pages |
| `tabs` | Read tab title and URL for history entries |
| `storage` | Persist capture history and theme preference |
| `desktopCapture` | Enable screen recording |
| `clipboardWrite` | Copy screenshots to the system clipboard |

---

## 🛠️ Technical Details

- **Manifest Version:** V3 (latest Chrome standard)
- **Screenshot API:** `chrome.tabs.captureVisibleTab()` with PNG output
- **Area Cropping:** `OffscreenCanvas` + `createImageBitmap()` in the service worker
- **Clipboard:** `navigator.clipboard.write()` with `ClipboardItem` (PNG blob)
- **Recording:** `MediaRecorder` API with VP9/Opus codec, optional mic mixing via `AudioContext`
- **Storage:** `chrome.storage.local` with a rolling 50-item history cap
- **No build step:** Pure HTML/CSS/JS — load directly into Chrome

---

## 📝 Notes

- The area-select feature closes the popup so you can interact with the page. After selecting, the screenshot is captured, copied, and saved automatically.
- Screen recording requires user permission via the browser's native "Share Screen" dialog.
- If microphone access is denied, recording continues without mic audio (graceful fallback).
- Icons are placeholder PNGs. Replace them with your own 16×16, 48×48, and 128×128 PNG files for a polished look.

---

## 📄 License

MIT — free for personal and commercial use.
