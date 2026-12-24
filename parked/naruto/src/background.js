// The saved picture of your empty room: loading, storing, and checking it still fits the view.
const W = 64, H = 36;
const BAD = 12; // average colour difference (0-255), after allowing for brightness, that means the view changed

const thumb = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
export function thumbnail(source) {
  thumb.drawImage(source, 0, 0, W, H);
  return thumb.getImageData(0, 0, W, H).data;
}

// Compares only what is visible around you. Returns null if there is too little to judge.
export function difference(live, saved, mask) {
  const use = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mx = Math.floor((x + 0.5) / W * mask.w), my = Math.floor((y + 0.5) / H * mask.h);
    if (mask.data[my * mask.w + mx] < 20) use.push((y * W + x) * 4);
  }
  if (use.length < W * H * 0.08) return null;
  let total = 0;
  for (let c = 0; c < 3; c++) {
    let a = 0, b = 0;
    for (const i of use) { a += live[i + c]; b += saved[i + c]; }
    const gain = Math.max(0.5, Math.min(2, (a + 1) / (b + 1)));
    for (const i of use) total += Math.abs(live[i + c] - Math.min(255, saved[i + c] * gain));
  }
  return total / use.length / 3;
}

// Needs a few checks in a row to change its mind, so walking past doesn't switch it off.
export class Fit {
  constructor() { this.ok = null; this.streak = 0; }
  check(diff) {
    if (diff === null) return this.ok;
    const now = diff < BAD;
    this.streak = now === this.ok ? 0 : this.streak + 1;
    if (this.ok === null || this.streak >= 3) { this.ok = now; this.streak = 0; }
    return this.ok;
  }
}

export async function store(canvas) {
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.95 });
  const image = await new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
  await chrome.storage.local.set({ background: { image, w: canvas.width, h: canvas.height } });
}
export const forget = () => chrome.storage.local.remove('background');

// Calls back with an image, or null, now and whenever it changes (in any tab).
export function watch(callback) {
  const open = async (bg) => {
    if (!bg) return callback(null);
    const img = new Image();
    img.src = bg.image;
    await img.decode();
    callback(img);
  };
  const safe = (bg) => open(bg).catch((e) => { console.warn('Meme Cam: saved background unreadable', e); callback(null); });
  chrome.storage.local.get('background').then((s) => safe(s.background));
  chrome.storage.onChanged.addListener((c) => { if (c.background) safe(c.background.newValue); });
}

export const COUNTDOWN = 5;
export const PROBLEMS = {
  person: 'I could still see someone, so nothing was saved. Step fully out of view and try again.',
  busy: 'An effect is still playing. Try again when it finishes.',
  failed: 'The background could not be saved. Try again.',
};
