// Real meme GIFs that play over your face. They come from two places, and neither is in the repo:
// ones picked in the studio (kept in chrome.storage) and the my-memes folder, listed in memes.json
// as { "<meme id>": { "file": "name.gif", "x": 0.5 } }, where x is the part to keep when cropping.
const MAX_H = 400, MAX_FRAMES = 120;
export const MAX_BYTES = 8e6;
const KEY = 'gif:';
const clamp = (n) => Math.max(0, Math.min(1, n));

// Animated or still. Gives { frames: [{ image, until }], length } with times in seconds
async function decode(bytes, type) {
  const d = new ImageDecoder({ data: bytes, type });
  await d.tracks.ready;
  const n = d.tracks.selectedTrack.frameCount, every = Math.ceil(n / MAX_FRAMES), frames = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const { image } = await d.decode({ frameIndex: i });
    length += (image.duration || 100000) / 1e6;
    if (i % every === 0) {
      const k = Math.min(1, MAX_H / image.displayHeight);
      frames.push({ image: await createImageBitmap(image, { resizeWidth: Math.max(1, Math.round(image.displayWidth * k)), resizeHeight: Math.max(1, Math.round(image.displayHeight * k)) }), until: 0 });
    }
    frames.at(-1).until = length;
    image.close();
  }
  d.close();
  return { frames, length };
}

const TYPES = { gif: 'image/gif', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };

export async function saveGif(id, file) {
  if (!Object.values(TYPES).includes(file.type)) return 'Pick a GIF, WebP, PNG or JPG.';
  if (file.size > MAX_BYTES) return 'That file is too big. The limit is 8 MB.';
  const bytes = new Uint8Array(await file.arrayBuffer());
  try { (await decode(bytes, file.type)).frames.forEach((f) => f.image.close()); } catch { return 'That file could not be read.'; }
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  await chrome.storage.local.set({ [KEY + id]: { type: file.type, data: btoa(text) } });
  return null;
}
export const removeGif = (id) => chrome.storage.local.remove(KEY + id);

// Keeps `gifs` (id -> decoded GIF) up to date. onPicked gets the ids picked in the studio.
export async function watchGifs(gifs, onPicked = () => {}) {
  const folder = {}, picked = new Set(), turn = {};
  const set = async (id, saved) => {
    const mine = turn[id] = (turn[id] ?? 0) + 1;
    saved ? picked.add(id) : picked.delete(id);
    onPicked(picked);
    let next = folder[id];
    if (saved) {
      try { next = { ...await decode(Uint8Array.from(atob(saved.data), (ch) => ch.charCodeAt(0)), saved.type), x: 0.5 }; }
      catch (e) { console.warn('Meme Cam: saved GIF unreadable', id, e); }
    }
    if (mine !== turn[id]) return;
    if (next) gifs[id] = next; else delete gifs[id];
  };
  chrome.storage.onChanged.addListener((c) => { for (const k in c) if (k.startsWith(KEY)) set(k.slice(KEY.length), c[k].newValue); });
  const base = new URL('../my-memes/', import.meta.url);
  const list = await fetch(new URL('memes.json', base)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})); // no folder is fine
  await Promise.all(Object.entries(list).map(async ([id, { file, x = 0.5 }]) => {
    try {
      const r = await fetch(new URL(file, base));
      if (!r.ok) throw new Error(`${file} is missing`);
      gifs[id] = folder[id] = { ...await decode(await r.arrayBuffer(), TYPES[file.split('.').pop().toLowerCase()]), x };
    } catch (e) { console.warn('Meme Cam: could not load', file, e); }
  }));
  const all = await chrome.storage.local.get(null);
  await Promise.all(Object.keys(all).filter((k) => k.startsWith(KEY)).map((k) => set(k.slice(KEY.length), all[k])));
}

const NO_FACE = { eyes: [{ x: 0.46, y: 0.4 }, { x: 0.54, y: 0.4 }], top: { x: 0.5, y: 0.22 }, chin: { x: 0.5, y: 0.68 } };
let last = null; // where your face was, in case your hand hides it

// A sticker that covers your head and tilts with it
export function drawGif(c, w, h, t, L, gif, face) {
  if (t < 0.1) last = null;
  const f = last = face ?? last ?? NO_FACE, [a, b] = f.eyes;
  const tall = Math.hypot((f.top.x - f.chin.x) * w, (f.top.y - f.chin.y) * h) * 1.65;
  const now = t % gif.length, { image } = gif.frames.find((x) => now < x.until) ?? gif.frames.at(-1);
  const wide = tall * Math.min(1.15, image.width / image.height), cut = image.height * wide / tall;
  const pop = clamp(t / 0.15) * (1 + 0.12 * Math.max(0, 1 - Math.abs(t - 0.17) / 0.12));
  c.save();
  c.globalAlpha = clamp((L - t) / 0.3);
  c.translate((f.top.x + f.chin.x) / 2 * w, (f.top.y + f.chin.y) / 2 * h - tall * 0.03);
  c.rotate(Math.atan2((b.y - a.y) * h, (b.x - a.x) * w));
  c.scale(pop, pop);
  c.beginPath();
  c.roundRect(-wide / 2, -tall / 2, wide, tall, tall * 0.06);
  c.lineWidth = tall * 0.03;
  c.strokeStyle = '#fff';
  c.stroke();
  c.clip();
  c.drawImage(image, (image.width - cut) * clamp((gif.x * image.width - cut / 2) / Math.max(1, image.width - cut)), 0, cut, image.height, -wide / 2, -tall / 2, wide, tall);
  c.restore();
}
