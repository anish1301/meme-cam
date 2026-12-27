// The saved picture of your empty room: loading, storing, and checking it still fits the view.
const W = 64, H = 36;
const BAD = 12; // average colour difference (0-255), after allowing for brightness, that means the view changed

const thumb = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
export function thumbnail(source) {
  thumb.drawImage(source, 0, 0, W, H);
  return thumb.getImageData(0, 0, W, H).data;
}

// Compares only what is visible around you: how much brighter each colour is now than in the saved
// picture, and how different the rest is after allowing for that. null if there is too little to judge.
export function compare(live, saved, mask) {
  const use = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mx = Math.floor((x + 0.5) / W * mask.w), my = Math.floor((y + 0.5) / H * mask.h);
    if (mask.data[my * mask.w + mx] < 20) use.push((y * W + x) * 4);
  }
  if (use.length < W * H * 0.08) return null;
  let total = 0;
  const gain = [0, 1, 2].map((c) => {
    // The middle value, so a shadow you cast on part of the wall doesn't darken everything
    const ratios = use.filter((i) => saved[i + c] > 12).map((i) => live[i + c] / saved[i + c]).sort((a, b) => a - b);
    const g = Math.max(0.5, Math.min(2, ratios[ratios.length >> 1] ?? 1));
    for (const i of use) total += Math.abs(live[i + c] - Math.min(255, saved[i + c] * g));
    return g;
  });
  return { gain, difference: total / use.length / 3 };
}

// The darkest and brightest parts of you, 0 to 1, so the number code works in a dim or bright room
export function levels(pixels, mask) {
  const seen = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const mx = Math.floor((x + 0.5) / W * mask.w), my = Math.floor((y + 0.5) / H * mask.h), i = (y * W + x) * 4;
    if (mask.data[my * mask.w + mx] > 150) seen.push((pixels[i] * 0.3 + pixels[i + 1] * 0.59 + pixels[i + 2] * 0.11) / 255);
  }
  if (seen.length < 20) return null;
  seen.sort((a, b) => a - b);
  const lo = seen[Math.floor(seen.length * 0.04)], hi = seen[Math.floor(seen.length * 0.96)];
  return [lo, Math.max(hi, lo + 0.15)];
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
