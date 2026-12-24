// Helper for train.py. Runs recordings through the extension's own code.
//   replay.mjs features rec.json...            -> per-frame model inputs
//   replay.mjs score model.json|rules rec.json... -> gestures fired in each segment
import fs from 'node:fs';
import { HandTracks, windowFeatures } from '../src/features.js';
import { Gestures, ModelGestures } from '../src/gestures.js';

const [mode, ...args] = process.argv.slice(2);
const points = (list) => list.map(([x, y, z]) => ({ x, y, z }));
const load = (path) => {
  const rec = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (rec.version !== 1) throw new Error(`${path} is not a Meme Cam recording`);
  rec.frames.forEach((f) => { f.hands = f.hands.map((h, id) => ({ id, image: points(h.image), world: points(h.world) })); });
  return rec;
};
const model = mode === 'score' && args.shift();
const out = [];
for (const path of args) {
  const { frames, segments } = load(path);
  for (const s of segments) {
    // Start a little early so the detector has some history, as it would in a call
    const span = frames.filter((f) => f.t >= s.start - 500 && f.t <= s.end);
    const row = { label: s.label, start: s.start, end: s.end, seen: span.some((f) => f.t >= s.start && f.hands.length) };
    if (mode === 'features') {
      const tracks = new HandTracks();
      row.frames = [];
      for (const f of span) {
        for (const t of tracks.update(f.hands, f.t, f.aspect)) if (f.t >= s.start) row.frames.push({ t: f.t, id: t.id, x: windowFeatures(t, f.t).map((n) => +n.toFixed(4)) });
      }
    } else {
      const g = model === 'rules' ? new Gestures() : new ModelGestures(JSON.parse(fs.readFileSync(model, 'utf8')));
      row.fired = [];
      for (const f of span) { const e = g.update(f.hands, f.t, f.aspect); if (e && f.t >= s.start) row.fired.push(e.name); }
    }
    out.push(row);
  }
}
process.stdout.write(JSON.stringify(out));
