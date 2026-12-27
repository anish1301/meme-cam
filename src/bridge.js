// Runs in a hidden extension iframe inside the call page. Camera frames come in over a
// MessagePort and, while an effect is playing, finished frames go back the same way.
import { Engine } from './engine.js';
import { addSound } from './sound.js';

let port = null, engine = null, ready = false, enabled = true;

let off = [], sound = null, loud = true;
const setSound = () => { if (sound) sound.on = loud && enabled; };
chrome.storage.local.get({ enabled: true, off: [], sound: true }).then((s) => { enabled = s.enabled; off = s.off; loud = s.sound; setSound(); if (engine) engine.off = new Set(off); announce(); });
chrome.storage.onChanged.addListener((c) => {
  if (c.off) { off = c.off.newValue ?? []; if (engine) engine.off = new Set(off); }
  if (c.enabled) { enabled = c.enabled.newValue; announce(); }
  if (c.sound) loud = c.sound.newValue;
  setSound();
});
const announce = () => port?.postMessage({ type: 'state', on: ready && enabled });

chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (!ready || !enabled) return;
  if (m.type === 'save-background') {
    engine.saveBackground().then((problem) => reply({ ok: true, problem }));
    return true; // reply comes later
  }
  if (m.type !== 'trigger') return;
  reply({ ok: true, blocked: !engine.trigger(m.name) });
});

addEventListener('message', async (e) => {
  if (e.source !== parent || e.data !== 'meme-cam:port' || port) return;
  port = e.ports[0];
  port.onmessage = ({ data: { bitmap, timestamp } }) => {
    const canvas = engine.renderer.canvas;
    let out = null;
    try {
      if (engine.process(bitmap, bitmap.width, bitmap.height)) out = canvas.transferToImageBitmap();
    } catch (err) { console.error('Meme Cam:', err); }
    bitmap.close();
    port.postMessage({ type: 'frame', bitmap: out, timestamp }, out ? [out] : []);
  };
  try {
    engine = new Engine(new OffscreenCanvas(2, 2));
    engine.off = new Set(off);
    sound = addSound(engine);
    setSound();
    await engine.init();
    ready = true;
    announce();
  } catch (err) { console.error('Meme Cam could not start:', err); }
});
