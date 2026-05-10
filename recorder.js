/**
 * ── QuickClip Capture — Screen Recorder ──
 *
 * Uses navigator.mediaDevices.getDisplayMedia + MediaRecorder API
 * to record the screen (with optional mic audio) and export as WebM.
 *
 * This file is loaded by popup.js — NOT injected into pages.
 */

class ScreenRecorder {
  constructor() {
    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.state = 'idle'; // idle | recording | paused
    this.startTime = 0;
    this.elapsed = 0;
    this.timerInterval = null;
    this.onTick = null;       // callback(seconds)
    this.onStop = null;       // callback(blob)
    this.onError = null;      // callback(errorMsg)
  }

  /**
   * Start recording the screen.
   * @param {object} opts
   * @param {boolean} opts.withMicrophone - mix in mic audio
   * @param {function} opts.onTick        - called every second with elapsed time
   * @param {function} opts.onStop        - called with the final Blob
   * @param {function} opts.onError       - called on any error
   */
  async start({ withMicrophone = false, onTick, onStop, onError } = {}) {
    this.onTick = onTick || (() => {});
    this.onStop = onStop || (() => {});
    this.onError = onError || console.error;

    try {
      // 1. Get display stream
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: true,
      });

      let finalStream = displayStream;

      // 2. Optionally add microphone
      if (withMicrophone) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const ctx = new AudioContext();
          const dest = ctx.createMediaStreamDestination();

          // Mix display + mic audio
          displayStream.getAudioTracks().forEach((track) => {
            ctx.createMediaStreamSource(new MediaStream([track])).connect(dest);
          });
          ctx.createMediaStreamSource(micStream).connect(dest);

          finalStream = new MediaStream([
            ...displayStream.getVideoTracks(),
            ...dest.stream.getAudioTracks(),
          ]);
        } catch (micErr) {
          console.warn('[QuickClip] Mic access denied, continuing without mic.');
        }
      }

      this.stream = finalStream;
      this.chunks = [];

      // 3. Create MediaRecorder
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';

      this.mediaRecorder = new MediaRecorder(finalStream, { mimeType });

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.chunks.push(e.data);
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: 'video/webm' });
        this.cleanup();
        this.onStop(blob);
      };

      // Handle user clicking "stop sharing" in the browser UI
      displayStream.getVideoTracks()[0].addEventListener('ended', () => {
        if (this.state !== 'idle') this.stop();
      });

      // 4. Go!
      this.mediaRecorder.start(1000);
      this.state = 'recording';
      this.startTime = Date.now();
      this.elapsed = 0;
      this.startTimer();
    } catch (err) {
      this.onError(err.message || 'Recording failed');
    }
  }

  /** Stop and finalise the recording. */
  stop() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    this.state = 'idle';
    this.stopTimer();
  }

  /** Pause the recording. */
  pause() {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause();
      this.state = 'paused';
    }
  }

  /** Resume from pause. */
  resume() {
    if (this.mediaRecorder && this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume();
      this.state = 'recording';
    }
  }

  /* ── Internal ── */

  startTimer() {
    this.stopTimer();
    this.timerInterval = setInterval(() => {
      if (this.state === 'recording') {
        this.elapsed++;
        this.onTick(this.elapsed);
      }
    }, 1000);
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  cleanup() {
    this.stopTimer();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
    this.chunks = [];
    this.state = 'idle';
    this.elapsed = 0;
  }
}
