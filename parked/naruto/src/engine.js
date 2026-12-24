import { FaceLandmarker, FilesetResolver, HandLandmarker, ImageSegmenter } from '../vendor/vision_bundle.mjs';
import { Gestures, ModelGestures } from './gestures.js';
import { Poses } from './poses.js';
import { BY_ID } from './effects.js';
import { Fit, difference, store, thumbnail, watch } from './background.js';
import { Renderer } from './renderer.js';
import { DUST, CROWS, KAMUI } from './shaders.js';

const MASK_W = 256, MASK_H = 144;
const SAVE_FRAMES = 24; // averaged together to remove camera noise
const HOLD = 6; // seconds you stay gone before coming back on your own
const RETURN_SPEED = 1.6;
const LENGTH = { snap: DUST.spread + DUST.life, crows: CROWS.spread + CROWS.life, kamui: KAMUI.length };
// Face landmarks around each eye, corner to corner and back
const LIDS = [
  [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
  [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249],
];
const url = (p) => new URL(p, import.meta.url).href;

export class Engine {
  constructor(canvas) {
    this.renderer = new Renderer(canvas);
    this.gestures = new Gestures();
    this.poses = new Poses();
    this.face = null;
    this.mirror = false; // set when the canvas is shown flipped, so words still read correctly
    this.room = null; // saved background: { image, thumb, fit }
    this.saving = null;
    watch((image) => {
      this.room = image && { image, thumb: thumbnail(image), fit: new Fit() };
      this.renderer.useSaved = false; // until it has been checked against the view
      if (image) this.renderer.setFrame(image, this.renderer.saved);
    });
    this.off = new Set(); // memes whose gesture is switched off. Buttons still play them
    this.small = new OffscreenCanvas(MASK_W, MASK_H).getContext('2d', { willReadFrequently: false });
    this.mask = { data: new Uint8Array(MASK_W * MASK_H), w: MASK_W, h: MASK_H };
    this.onHands = null; // while set, hands go to the recorder and gestures do nothing
    this.fx = null;
    this.pending = null;
    this.count = 0;
    this.last = 0;
    this.hint = 'none';
  }

  async init() {
    const model = await fetch(url('gesture-model.json')).then((r) => r.json()).catch(() => null);
    this.trained = !!model;
    if (model) this.gestures = new ModelGestures(model);
    const files = await FilesetResolver.forVisionTasks(url('../vendor/wasm'));
    const make = async (Task, model, options) => {
      const build = (delegate) => Task.createFromOptions(files, {
        baseOptions: { modelAssetPath: url(`../vendor/models/${model}`), delegate }, runningMode: 'VIDEO', ...options,
      });
      try { return await build('GPU'); } catch (e) { console.warn('Meme Cam: GPU unavailable, using CPU', e); return build('CPU'); }
    };
    this.hands = await make(HandLandmarker, 'hand_landmarker.task', { numHands: 2 });
    this.faces = await make(FaceLandmarker, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true });
    this.segmenter = await make(ImageSegmenter, 'selfie_segmenter_landscape.tflite', { outputConfidenceMasks: true, outputCategoryMask: false });
  }

  // Ask for an effect by id. If you are already gone, a vanishing one brings you back instead.
  trigger(name) { if (BY_ID[name]) this.pending = { name }; }

  // Average the next few frames into the saved background. Resolves to null, or the name of a problem.
  saveBackground() {
    if (this.fx || this.saving || this.onHands) return Promise.resolve('busy');
    return new Promise((done) => { this.saving = { done, n: 0, seen: 0 }; });
  }

  collect(source, w, h) {
    const s = this.saving;
    s.ctx ??= new OffscreenCanvas(w, h).getContext('2d');
    s.ctx.globalAlpha = 1 / ++s.n;
    s.ctx.drawImage(source, 0, 0, w, h);
    if (this.face || this.mask.data.reduce((n, v) => n + (v > 128), 0) > this.mask.data.length * 0.03) s.seen++;
    if (s.n < SAVE_FRAMES) return;
    this.saving = null;
    if (s.seen > SAVE_FRAMES / 4) return s.done('person');
    store(s.ctx.canvas).then(() => s.done(null), (e) => { console.error('Meme Cam:', e); s.done('failed'); });
  }

  // 'none', 'ok', or 'changed' when the saved picture no longer matches the view
  get background() { return !this.room ? 'none' : this.renderer.useSaved || this.room.fit.ok === null ? 'ok' : 'changed'; }

  checkRoom(source, w, h) {
    const { image, thumb, fit } = this.room;
    const sameShape = Math.abs(image.width / image.height - w / h) < 0.02;
    this.renderer.useSaved = sameShape ? !!fit.check(difference(thumbnail(source), thumb, this.mask)) : (fit.ok = false);
  }

  findFace(source, now, aspect) {
    const { faceLandmarks: [p], faceBlendshapes: [b] } = this.faces.detectForVideo(source, now);
    if (!p) { if (this.face && now - this.face.seen > 500) this.face = null; return; }
    this.face = {
      seen: now, x: (p[10].x + p[152].x) / 2, y: (p[10].y + p[152].y) / 2, size: Math.abs(p[152].y - p[10].y),
      chin: p[152], eyes: [p[33], p[263]],
      lids: LIDS.map((ids) => {
        const edge = ids.map((i) => p[i]), mid = (edge[0].x + edge[8].x) / 2;
        const i = Math.abs(p[468].x - mid) < Math.abs(p[473].x - mid) ? 468 : 473; // whichever iris is in this eye
        const r = [1, 2, 3, 4].reduce((n, k) => n + Math.hypot((p[i + k].x - p[i].x) * aspect, p[i + k].y - p[i].y), 0) / 4;
        return { edge, iris: { x: p[i].x, y: p[i].y, r } };
      }),
      shapes: Object.fromEntries((b?.categories ?? []).map((c) => [c.categoryName, c.score])),
    };
  }

  // Feed one camera frame. Returns true while an effect is on screen; the result is on the canvas.
  // With drawIdle, plain frames are drawn too.
  process(source, w, h, drawIdle = false) {
    const now = Math.max(performance.now(), this.last + 1);
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.renderer.resize(w, h);

    const r = this.hands.detectForVideo(source, now);
    const seen = r.landmarks.map((image, i) => ({
      id: r.handedness[i]?.[0]?.categoryName ?? i, image, world: r.worldLandmarks[i],
    }));
    // Every frame when something is pinned to the face, now and then to spot expressions, otherwise not at all
    if (this.fx ? BY_ID[this.fx.name].face : this.count % 3 === 1) this.findFace(source, now, w / h);
    if (seen.length || !this.fx) this.palms = seen.map(({ image: p }) => ({ x: (p[0].x + p[9].x * 2) / 3, y: (p[0].y + p[9].y * 2) / 3, size: Math.hypot((p[9].x - p[0].x) * w / h, p[9].y - p[0].y) }));
    const main = this.gestures.update(seen, now, w / h), pose = this.poses.update(seen, this.face, now, w / h);
    const event = [main, pose].find((e) => e && !this.off.has(e.name) && !(e.name === 'crows' && now - this.poses.crossing < 700));
    this.hint = this.gestures.hint;
    if (this.onHands) this.onHands(seen, now, w / h);
    else if (event) this.pending = event;

    const learn = this.count++ % 5 === 0;
    if (this.saving) this.pending = null; // no effects in the middle of a save
    const wanted = this.pending && (!this.fx || this.fx.phase === 'gone'), meme = this.fx?.phase === 'play';
    if (learn || wanted || this.fx || drawIdle) this.renderer.setFrame(source);
    if (learn || wanted || this.saving || (this.fx && (!meme || BY_ID[this.fx.name].body))) this.segment(source, now);
    if (this.saving) this.collect(source, w, h);
    if (this.room && !this.fx && this.count % 15 === 1) this.checkRoom(source, w, h);
    if (learn) this.renderer.learn();

    this.step(dt, source);
    if (this.fx?.phase === 'play') this.renderer.drawMeme(this.fx, { face: this.face, hands: this.palms }, this.mirror);
    else if (this.fx || drawIdle) this.renderer.draw(this.fx);
    return !!this.fx;
  }

  segment(source, now) {
    this.small.drawImage(source, 0, 0, MASK_W, MASK_H);
    this.segmenter.segmentForVideo(this.small.canvas, now, (result) => {
      const src = result.confidenceMasks[0].getAsFloat32Array(), out = this.mask.data;
      let sum = 0;
      // Decay instead of cutting off, so a flickering edge doesn't pop back in
      for (let i = 0; i < out.length; i++) { out[i] = Math.max(src[i] * 255, out[i] * 0.6); sum += out[i]; }
      this.coverage = sum / 255 / out.length;
    });
    this.renderer.setMask(this.mask);
  }

  start(source, name, phase, x, y) {
    if (name === 'kamui' && x === undefined && this.face) ({ x, y } = this.face.lids[0].iris);
    this.renderer.snapshot(source, this.mask, x, y);
    this.fx = { name, phase, t: phase === 'in' ? LENGTH[name] : 0, dir: phase === 'in' ? -1 : 1, grade: 0, held: 0 };
  }

  step(dt, source) {
    const want = this.pending, fx = this.fx;
    this.pending = null;
    if (!fx) {
      if (want && !BY_ID[want.name].vanish) {
        this.renderer.setFrame(source, this.renderer.snapFrame);
        this.fx = { name: want.name, phase: 'play', t: 0 };
      } else if (want && this.coverage > 0.01) this.start(source, want.name, 'out', want.x, want.y);
      return;
    }
    if (fx.phase === 'play') {
      fx.t += dt;
      if (fx.t >= BY_ID[fx.name].length) this.fx = null;
      return;
    }
    if (fx.phase === 'out') {
      fx.t += dt;
      if (fx.t >= LENGTH[fx.name]) { fx.t = LENGTH[fx.name]; fx.phase = 'gone'; }
    } else if (fx.phase === 'gone') {
      fx.held += dt;
      if (want && BY_ID[want.name].vanish) this.start(source, want.name, 'in', want.x, want.y);
      else if (fx.held > HOLD) this.start(source, fx.name, 'in');
    } else {
      fx.t -= dt * RETURN_SPEED;
      if (fx.t <= 0) { this.fx = null; return; }
    }
    // A red flash of genjutsu while the crows are close
    if (this.fx.name === 'crows') this.fx.grade = 0.75 * Math.min(1, this.fx.t / 0.25) * Math.max(0, 1 - this.fx.t / 2.6);
  }
}
