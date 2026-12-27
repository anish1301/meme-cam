import { FaceLandmarker, FilesetResolver, HandLandmarker, ImageSegmenter } from '../vendor/vision_bundle.mjs';
import { Gestures, ModelGestures } from './gestures.js';
import { Poses } from './poses.js';
import { BY_ID } from './effects.js';
import { Fit, compare, levels, store, thumbnail, watch } from './background.js';
import { Renderer } from './renderer.js';
import { watchGifs } from './gifs.js';
import { DUST, CROWS } from './shaders.js';

const MASK_W = 256, MASK_H = 144;
const SAVE_FRAMES = 24; // averaged together to remove camera noise
const HOLD = 6; // seconds you stay gone before coming back on your own
const CODE_FADE = 0.9; // seconds for the number code to wash in or out
const CODE_REST = 1500; // ms before another plus counts, so one long plus can't switch it twice
const RETURN_SPEED = 1.6;
const LENGTH = { snap: DUST.spread + DUST.life, crows: CROWS.spread + CROWS.life };
const url = (p) => new URL(p, import.meta.url).href;

export class Engine {
  constructor(canvas) {
    this.renderer = new Renderer(canvas);
    this.onPicked = () => {}; // told which memes have a GIF picked in the studio
    watchGifs(this.renderer.gifs, (ids) => this.onPicked(ids)).catch((e) => console.warn('Meme Cam: no GIFs', e));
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
    this.onEffect = null; // called with fx when one starts, and null when it ends
    this.heard = null;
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
  // Returns false if it can't: the number code blocks the rest, and only its gesture can start it.
  trigger(name) {
    if (!BY_ID[name] || BY_ID[name].takeover || this.fx?.phase === 'code') return false;
    this.pending = { name };
    return true;
  }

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
    const now = sameShape && compare(thumbnail(source), thumb, this.mask);
    if (now) {
      const { renderer } = this, k = fit.ok === null ? 1 : 0.3;
      renderer.gain = renderer.gain.map((g, i) => g + (now.gain[i] - g) * k);
    }
    // No verdict (you fill the picture) means trust the saved one: that is when it matters most
    this.renderer.useSaved = sameShape ? fit.check(now ? now.difference : null) ?? true : (fit.ok = false);
  }

  findFace(source, now) {
    const { faceLandmarks: [p], faceBlendshapes: [b] } = this.faces.detectForVideo(source, now);
    if (!p) { if (this.face && now - this.face.seen > 500) this.face = null; return; }
    this.face = {
      seen: now, x: (p[10].x + p[152].x) / 2, y: (p[10].y + p[152].y) / 2, size: Math.abs(p[152].y - p[10].y),
      chin: p[152], eyes: [p[33], p[263]],
      top: p[10], lips: [p[61], p[291]], sides: [p[234], p[454]],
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
    const code = this.fx?.phase === 'code'; // nothing else can play, so skip the work only other memes need
    // Every frame when something is pinned to the face, now and then to spot expressions, otherwise not at all
    if (code ? false : this.fx ? BY_ID[this.fx.name].face || this.renderer.gifs[this.fx.name] : this.count % 3 === 1) this.findFace(source, now);
    if (seen.length || !this.fx) this.palms = seen.map((h) => ({ x: h.image[9].x, y: h.image[9].y, thumb: h.image[4] }));
    const main = this.gestures.update(seen, now, w / h), pose = this.poses.update(seen, this.face, now, w / h);
    this.followFinger(this.poses.finger);
    const event = [main, pose].find((e) => e && !this.off.has(e.name) && !(this.poses.plus && e === main) && (!code || e.name === 'code'));
    if (code && this.off.has('code')) this.fx.dir = -1; // switched off in the popup
    this.hint = this.gestures.hint;
    if (this.onHands) this.onHands(seen, now, w / h);
    else if (event) this.pending = event;

    const learn = this.count++ % 5 === 0 && !code;
    if (this.saving) this.pending = null; // no effects in the middle of a save
    const meme = this.fx?.phase === 'play';
    const wanted = this.pending && (!this.fx || this.fx.phase === 'gone' || (meme && (BY_ID[this.pending.name].vanish || BY_ID[this.pending.name].takeover)));
    if (learn || wanted || this.fx || drawIdle) this.renderer.setFrame(source);
    if (learn || wanted || this.saving || (this.fx && (!meme || BY_ID[this.fx.name].body))) this.segment(source, now);
    if (this.saving) this.collect(source, w, h);
    if (this.room && !this.fx && this.count % 15 === 1) this.checkRoom(source, w, h);
    if (learn) this.renderer.learn();

    if (code && this.count % 10 === 0) this.balance(source);
    this.step(dt, source, now);
    if (this.fx !== this.heard) { this.heard = this.fx; this.onEffect?.(this.fx); } // each run is a new object
    if (this.fx?.phase === 'code') this.renderer.drawCode(this.fx, this.mirror);
    else if (this.fx?.phase === 'play') this.renderer.drawMeme(this.fx, { face: this.face, hands: this.palms, finger: this.finger }, this.mirror);
    else if (this.fx || drawIdle) this.renderer.draw(this.fx);
    return !!this.fx;
  }

  // Smooths the raised finger so the chakra doesn't jitter, and holds its place if tracking blinks
  followFinger(hand) {
    this.fingerUp = !!hand;
    if (!hand) { if (this.fx?.name !== 'chakra') this.finger = null; return; }
    const [wrist, knuckle, tip] = [0, 5, 8].map((i) => hand.image[i]), old = this.finger;
    const elbow = { x: wrist.x + (wrist.x - knuckle.x) * 0.6, y: wrist.y + (wrist.y - knuckle.y) * 0.6 };
    const jump = old ? Math.hypot(tip.x - old.tip.x, tip.y - old.tip.y) : 1;
    const k = Math.min(1, 0.35 + jump * 12); // steady when still, quick when moving
    const ease = (a, b) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    this.finger = old
      ? { tip: ease(old.tip, tip), wrist: ease(old.wrist, wrist), elbow: ease(old.elbow, elbow), size: old.size + (hand.size - old.size) * 0.2, points: hand.image }
      : { tip, wrist, elbow, size: hand.size, points: hand.image };
  }

  segment(source, now) {
    this.small.drawImage(source, 0, 0, MASK_W, MASK_H);
    this.segmenter.segmentForVideo(this.small.canvas, now, (result) => {
      const src = result.confidenceMasks[0].getAsFloat32Array(), out = this.mask.data;
      let sum = 0;
      // During an effect, fade out instead of cutting off, so a flickering edge doesn't pop back in.
      // Otherwise forget at once: remembering you after you lean out hides the background we want to learn.
      const keep = this.fx ? 0.6 : 0;
      for (let i = 0; i < out.length; i++) { out[i] = Math.max(src[i] * 255, out[i] * keep); sum += out[i]; }
      this.coverage = sum / 255 / out.length;
    });
    this.renderer.setMask(this.mask);
  }

  start(source, name, phase, x, y) {
    this.renderer.snapshot(source, this.mask, x, y);
    this.fx = { name, phase, t: phase === 'in' ? LENGTH[name] : 0, dir: phase === 'in' ? -1 : 1, grade: 0, held: 0 };
  }

  startCode(source, now) {
    this.fx = { name: 'code', phase: 'code', t: 0, k: 0, dir: 1, at: now, levels: levels(thumbnail(source), this.mask) ?? [0.1, 0.8] };
  }

  balance(source) {
    const to = levels(thumbnail(source), this.mask);
    if (to) this.fx.levels = this.fx.levels.map((n, i) => n + (to[i] - n) * 0.25);
  }

  step(dt, source, now) {
    const want = this.pending, fx = this.fx;
    this.pending = null;
    if (fx?.phase === 'code') {
      if (want?.name === 'code' && now - fx.at > CODE_REST) { fx.dir *= -1; fx.at = now; }
      fx.t += dt;
      fx.k = Math.min(1, fx.k + fx.dir * dt / CODE_FADE);
      if (fx.k <= 0 && fx.dir < 0) this.fx = null;
      return;
    }
    if (want?.name === 'code' && (!fx || fx.phase === 'play')) return this.startCode(source, now);
    if (!fx) {
      if (want && !BY_ID[want.name].vanish) {
        this.renderer.setFrame(source, this.renderer.snapFrame);
        const { length } = BY_ID[want.name];
        this.fx = { name: want.name, phase: 'play', t: 0, length: want.name === 'chakra' && this.fingerUp ? 2.5 : length };
      } else if (want && this.coverage > 0.01) this.start(source, want.name, 'out', want.x, want.y);
      return;
    }
    if (fx.phase === 'play') {
      // Vanishing always wins, so a meme can never make you miss a snap
      if (want && BY_ID[want.name].vanish && this.coverage > 0.01) return this.start(source, want.name, 'out', want.x, want.y);
      fx.t += dt;
      if (fx.name === 'chakra' && this.fingerUp) fx.length = Math.max(fx.length, fx.t + 1); // stays while the finger does
      if (fx.t >= fx.length) this.fx = null;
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
