// Camera + hand-seal recognition. Exposes window.Vision
(function () {
  const SIZE = 416;
  const V = {
    video: null, stream: null, worker: null, ready: false, camOn: false,
    busy: false, fps: 0, lastMs: 0, frameId: 0,
    current: null,          // {cls, score, box(in video px)} latest top detection
    stableQ: [], history: [], lastSealAt: 0,
    onSeal: null,           // callback(cls)
    error: null, _ratio: 1, _times: [],
  };
  const cv = document.createElement('canvas'); cv.width = SIZE; cv.height = SIZE;
  const cx = cv.getContext('2d', { willReadFrequently: true });

  V.loadModel = function () {
    return new Promise((resolve, reject) => {
      if (V.worker) return resolve();
      const base = new URL('./', location.href).href;
      V.worker = new Worker('detector-worker.js?v=' + (window.BUILD || 1));
      V.worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'ready') { V.ready = true; resolve(); }
        else if (m.type === 'result') handleResult(m);
        else if (m.type === 'error') { V.busy = false; V.error = m.message; console.warn('detector', m.message); if (!V.ready) reject(new Error(m.message)); }
      };
      V.worker.postMessage({ type: 'init', base });
    });
  };

  V.startCamera = async function (videoEl) {
    V.video = videoEl;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-media');
    V.stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    videoEl.srcObject = V.stream;
    videoEl.muted = true; videoEl.playsInline = true;
    await videoEl.play();
    await new Promise(r => videoEl.readyState >= 2 ? r() : videoEl.onloadeddata = r);
    V.camOn = true;
  };

  V.stopCamera = function () {
    if (V.stream) V.stream.getTracks().forEach(t => t.stop());
    V.stream = null; V.camOn = false;
  };

  // called every animation frame; sends a frame when the worker is idle
  V.tick = function () {
    if (!V.ready || !V.camOn || V.busy || !V.video || V.video.readyState < 2) return;
    const vw = V.video.videoWidth, vh = V.video.videoHeight;
    if (!vw) return;
    const r = Math.min(SIZE / vw, SIZE / vh);
    V._ratio = r;
    cx.fillStyle = 'rgb(114,114,114)'; cx.fillRect(0, 0, SIZE, SIZE);
    cx.drawImage(V.video, 0, 0, vw * r, vh * r);
    const data = cx.getImageData(0, 0, SIZE, SIZE).data;
    V.busy = true;
    V.frameId++;
    V.worker.postMessage({ type: 'frame', id: V.frameId, data }, [data.buffer]);
  };

  function handleResult(m) {
    V.busy = false;
    const now = performance.now();
    V._times.push(now); while (V._times.length && now - V._times[0] > 2000) V._times.shift();
    V.fps = V._times.length / 2; V.lastMs = m.ms;
    const top = m.dets[0];
    const vw = V.video ? V.video.videoWidth : 1, vh = V.video ? V.video.videoHeight : 1;
    if (top) {
      const r = V._ratio;
      V.current = { cls: top.cls, score: top.score, box: top.box.map(v => v / r), vw, vh, at: now };
    } else V.current = null;
    feed(top && top.score >= tune.scoreThreshold && SEALS[top.cls] ? top.cls : -1, now);
  }

  // stability filter + history (shared by camera and keyboard input)
  function feed(cls, now) {
    if (cls < 0) { V.stableQ.length = 0; return; }
    V.stableQ.push(cls);
    while (V.stableQ.length > tune.stableFrames) V.stableQ.shift();
    if (V.stableQ.length < tune.stableFrames || V.stableQ.some(c => c !== cls)) return;
    V.register(cls, now);
  }

  V.register = function (cls, now) {
    now = now || performance.now();
    const last = V.history[V.history.length - 1];
    if (last === cls && now - V.lastSealAt < tune.sealTimeout * 1000) { V.lastSealAt = now; return; }
    V.history.push(cls);
    if (V.history.length > 8) V.history.shift();
    V.lastSealAt = now;
    if (V.onSeal) V.onSeal(cls);
  };

  V.update = function () {
    const now = performance.now();
    if (V.history.length && now - V.lastSealAt > tune.sealTimeout * 1000) V.history.length = 0;
  };
  V.clear = function () { V.history.length = 0; V.stableQ.length = 0; };
  V.timeLeft = function () {
    if (!V.history.length) return 0;
    return Math.max(0, 1 - (performance.now() - V.lastSealAt) / (tune.sealTimeout * 1000));
  };

  window.Vision = V;
})();
