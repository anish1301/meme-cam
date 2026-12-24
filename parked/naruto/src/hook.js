// Main world: hands the call a camera track that Meme Cam can draw on.
// When no effect is playing, the original camera frames pass straight through.
(() => {
  if (!window.MediaStreamTrackProcessor || !window.MediaStreamTrackGenerator) return;
  const original = MediaDevices.prototype.getUserMedia;

  function wrap(source) {
    const data = new MessageChannel(), control = new MessageChannel(), port = data.port1;
    window.postMessage('meme-cam:open', location.origin, [data.port2, control.port2]);

    const output = new MediaStreamTrackGenerator({ kind: 'video' });
    const writer = output.writable.getWriter();
    const reader = new MediaStreamTrackProcessor({ track: source }).readable.getReader();
    const live = new Set();
    let on = false, busy = false, sentAt = 0, active = false, lastTs = -Infinity;

    const write = (frame) => {
      if (frame.timestamp <= lastTs || writer.desiredSize <= 0) return frame.close();
      lastTs = frame.timestamp;
      writer.write(frame).catch(() => frame.close());
    };
    port.onmessage = ({ data: m }) => {
      if (m.type === 'state') { on = m.on; if (!on) active = false; return; }
      busy = false;
      active = on && !!m.bitmap;
      if (!m.bitmap) return;
      if (active) write(new VideoFrame(m.bitmap, { timestamp: m.timestamp }));
      m.bitmap.close();
    };
    const send = async (frame) => {
      busy = true;
      sentAt = performance.now();
      const { timestamp } = frame;
      try {
        const bitmap = await createImageBitmap(frame);
        port.postMessage({ bitmap, timestamp }, [bitmap]);
      } catch { busy = false; }
      frame.close();
    };
    (async () => {
      for (;;) {
        const { done, value: frame } = await reader.read();
        if (done) break;
        // Never freeze the call: if the engine goes quiet, fall back to the plain camera
        if (busy && performance.now() - sentAt > 1500) { busy = false; active = false; }
        if (on && !busy) send(frame.clone());
        if (active) frame.close(); else write(frame);
      }
      close();
      writer.close().catch(() => {});
    })().catch(() => close());

    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      control.port1.postMessage('close');
      port.close();
    }

    // The call app inspects its camera (device id, resolution, name), so answer as the real one
    const dress = (track) => {
      live.add(track);
      const { stop, clone } = track;
      Object.defineProperty(track, 'label', { get: () => source.label });
      for (const k of ['getSettings', 'getCapabilities', 'getConstraints', 'applyConstraints']) {
        if (source[k]) track[k] = (...a) => source[k](...a);
      }
      track.stop = () => {
        stop.call(track);
        live.delete(track);
        if (!live.size) { source.stop(); close(); }
      };
      track.clone = () => dress(clone.call(track));
      return track;
    };
    return dress(output);
  }

  MediaDevices.prototype.getUserMedia = async function getUserMedia(constraints) {
    const stream = await original.call(this, constraints);
    if (!constraints?.video || constraints.video.mandatory?.chromeMediaSource) return stream;
    try {
      const tracks = stream.getVideoTracks().map(wrap);
      return new MediaStream([...stream.getAudioTracks(), ...tracks]);
    } catch (e) {
      console.warn('Meme Cam: using the plain camera', e);
      return stream;
    }
  };
})();
