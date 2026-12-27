import * as S from './shaders.js';
import { MEMES as CLASSICS, safeWidth } from './memes.js';
import { THUG } from './thug.js';
import { FUNNY } from './funny.js';
import { drawGif } from './gifs.js';
import { CHAKRA, strength } from './chakra.js';

const MEMES = { ...CLASSICS, ...CHAKRA, ...THUG, ...FUNNY };
const MAX_CROWS = 170;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL2 is not available');
    this.p = {
      dilate: this.program(S.QUAD_VS, S.DILATE_FS),
      learn: this.program(S.QUAD_VS, S.LEARN_FS),
      composite: this.program(S.QUAD_VS, S.COMPOSITE_FS),
      divine: this.program(S.QUAD_VS, S.DIVINE_FS),
      look: this.program(S.QUAD_VS, S.LOOK_FS),
      code: this.program(S.QUAD_VS, S.CODE_FS),
      overlay: this.program(S.QUAD_VS, S.OVERLAY_FS),
      dust: this.program(S.DUST_VS, S.FLAT_FS),
      crow: this.program(S.CROW_VS, S.FLAT_FS),
    };
    this.empty = gl.createVertexArray();
    this.crowVao = gl.createVertexArray();
    gl.bindVertexArray(this.crowVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, S.CROW_MESH, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.crowBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.crowBuf);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(1, 1);
    this.crows = 0;
    this.origin = this.center = [0.5, 0.5]; // both replaced by snapshot()
    this.reach = 1;
    this.fbo = gl.createFramebuffer();
    this.frame = this.texture();
    this.mask = this.texture();
    this.grown = this.texture();
    this.snapFrame = this.texture();
    this.snapMask = this.texture();
    this.saved = this.texture();
    this.gain = [1, 1, 1]; // brightness now compared with when it was saved
    this.useSaved = false;
    this.plates = [this.texture(true), this.texture(true)];
    this.art = new OffscreenCanvas(2, 2).getContext('2d');
    this.artTex = this.texture();
    this.digits = this.texture();
    this.digitSize = 0;
    this.gifs = {}; // meme id -> GIF to play over your face, filled in by watchGifs
    this.w = this.h = 0;
  }

  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  texture(mips) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  use({ p, u }, textures) {
    const gl = this.gl;
    gl.useProgram(p);
    Object.entries(textures).forEach(([name, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(u[name], i);
    });
    return u;
  }

  resize(w, h) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.plates.forEach((t) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.target(t, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
  }

  target(tex, w, h) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, tex ? this.fbo : null);
    if (tex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
  }

  quad(u, flip) {
    const gl = this.gl;
    gl.uniform1f(u.uFlip, flip);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  setFrame(source, tex = this.frame) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  uploadMask({ data, w, h }, tex) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  setMask(mask) {
    const gl = this.gl;
    this.uploadMask(mask, this.mask);
    if (this.grownW !== mask.w) {
      this.grownW = mask.w;
      gl.bindTexture(gl.TEXTURE_2D, this.grown);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mask.w, mask.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    this.target(this.grown, mask.w, mask.h);
    gl.disable(gl.BLEND);
    this.quad(this.use(this.p.dilate, { uMask: this.mask }), 1);
  }

  learn() {
    const gl = this.gl, [prev, next] = this.plates;
    this.target(next, this.w, this.h);
    gl.disable(gl.BLEND);
    this.quad(this.use(this.p.learn, { uFrame: this.frame, uMask: this.grown, uPrev: prev }), 1);
    gl.bindTexture(gl.TEXTURE_2D, next);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.plates = [next, prev];
  }

  // Freeze the person so particles have something to be made of.
  snapshot(source, mask, x, y) {
    this.setFrame(source, this.snapFrame);
    this.uploadMask(mask, this.snapMask);
    const spots = [];
    for (let i = 0; i < mask.data.length; i++) if (mask.data[i] > 150) spots.push(i);
    const data = [];
    let cx = 0, cy = 0;
    for (let i = 0; i < MAX_CROWS && spots.length; i++) {
      const at = spots[Math.random() * spots.length | 0];
      const x = (at % mask.w + 0.5) / mask.w, y = ((at / mask.w | 0) + 0.5) / mask.h;
      cx += x; cy += y;
      data.push(x, y, Math.random(), Math.random());
    }
    this.crows = data.length / 4;
    this.center = this.crows ? [cx / this.crows, cy / this.crows] : [0.5, 0.5];
    this.origin = x === undefined ? this.center : [x, y];
    const aspect = this.w / this.h;
    this.reach = 0.1;
    for (const at of spots) {
      this.reach = Math.max(this.reach, Math.hypot(
        (at % mask.w / mask.w - this.origin[0]) * aspect, (at / mask.w | 0) / mask.h - this.origin[1]));
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.crowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
  }

  // who: { face, hands, finger } in camera space. mirror: the viewer sees the canvas flipped.
  drawMeme({ name, t, length }, who, mirror) {
    const gl = this.gl, { w, h, art } = this, meme = MEMES[name];
    const look = { zoom: 1, bw: 0, sepia: 0, lines: 0, shake: 0, ...meme.look(t, length) };
    const focus = who.face ?? { x: 0.5, y: 0.5 };
    this.target(null, w, h);
    gl.disable(gl.BLEND);
    let u = this.use(this.p.look, { uFrame: meme.freeze ? this.snapFrame : this.frame });
    gl.uniform1f(u.uAspect, w / h);
    gl.uniform2f(u.uFocus, focus.x, focus.y);
    gl.uniform1f(u.uZoom, look.zoom);
    gl.uniform1f(u.uBw, look.bw);
    gl.uniform1f(u.uSepia, look.sepia);
    gl.uniform1f(u.uLines, look.lines);
    gl.uniform1f(u.uShake, look.shake);
    gl.uniform1f(u.uT, t);
    this.quad(u, -1);

    if (art.canvas.width !== w || art.canvas.height !== h) Object.assign(art.canvas, { width: w, height: h });
    art.clearRect(0, 0, w, h);
    if (meme.scene === 'divine') this.divine(t, strength(t, length), who);
    const flip = (points) => points?.map(({ x, y, thumb }) => ({ x: mirror ? 1 - x : x, y, thumb: thumb && { x: mirror ? 1 - thumb.x : thumb.x, y: thumb.y } })).sort((a, b) => a.x - b.x);
    const f = who.face, face = f && {
      eyes: flip(f.eyes), lips: flip(f.lips), top: flip([f.top])[0], chin: flip([f.chin])[0],
      width: Math.hypot((f.sides[0].x - f.sides[1].x) * w / h, f.sides[0].y - f.sides[1].y),
    };
    const gif = this.gifs[name];
    if (gif) drawGif(art, w, h, t, length, gif, face);
    meme.draw(art, w, h, t, length, { face, covered: !!gif, fit: safeWidth(w, h), eyes: flip(f?.eyes), hands: flip(who.hands) ?? [],
      finger: who.finger && { ...flip([who.finger.tip])[0], size: who.finger.size, points: who.finger.points.map((p) => flip([p])[0]) } });
    gl.bindTexture(gl.TEXTURE_2D, this.artTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = this.use(this.p.overlay, { uArt: this.artTex });
    gl.uniform1f(u.uMirror, mirror ? 1 : 0);
    this.quad(u, -1);
  }

  // Draws 0 to 9 side by side, each exactly one cell in size
  makeDigits(cw, ch) {
    const gl = this.gl, c = new OffscreenCanvas(cw * 10, ch).getContext('2d');
    c.fillStyle = '#000';
    c.fillRect(0, 0, cw * 10, ch);
    c.fillStyle = '#fff';
    c.font = `bold ${ch}px Menlo, Consolas, "Courier New", monospace`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 10; i++) c.fillText(i, (i + 0.5) * cw, ch * 0.54, cw);
    gl.bindTexture(gl.TEXTURE_2D, this.digits);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
    this.digitSize = ch;
  }

  drawCode({ t, k, levels }, mirror) {
    const gl = this.gl, { w, h } = this, ch = Math.max(8, Math.round(h / 64)), cw = Math.round(ch * 0.62);
    if (this.digitSize !== ch) this.makeDigits(cw, ch);
    this.target(null, w, h);
    gl.disable(gl.BLEND);
    const u = this.use(this.p.code, { uFrame: this.frame, uMask: this.mask, uDigits: this.digits });
    gl.uniform2f(u.uSize, w, h);
    gl.uniform2f(u.uCell, cw, ch);
    gl.uniform2f(u.uLevels, ...levels);
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uK, k);
    gl.uniform1f(u.uMirror, mirror ? 1 : 0);
    this.quad(u, -1);
  }

  // The live picture with you (partly) replaced by the room behind you
  composite(fx) {
    const gl = this.gl, { w, h } = this, aspect = w / h;
    this.target(null, w, h);
    gl.disable(gl.BLEND);
    const u = this.use(this.p.composite, { uFrame: this.frame, uMask: this.grown, uPlate: this.plates[0], uSaved: this.saved });
    gl.uniform3fv(u.uGain, this.gain);
    gl.uniform1f(u.uRoom, fx && this.useSaved ? Math.min(1, fx.t / 0.7) : 0);
    gl.uniform1i(u.uUseSaved, this.useSaved ? 1 : 0);
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1i(u.uFx, !fx ? 0 : fx.name === 'snap' ? 1 : 2);
    gl.uniform1f(u.uT, fx ? fx.t : 0);
    gl.uniform1f(u.uGrade, fx ? fx.grade : 0);
    gl.uniform2fv(u.uOrigin, fx ? this.origin : [0, 0]);
    gl.uniform1f(u.uReach, fx ? this.reach : 1);
    this.quad(u, -1);
  }

  divine(t, k, { face, finger }) {
    const gl = this.gl, u = this.use(this.p.divine, { uFrame: this.frame, uMask: this.grown });
    gl.uniform1f(u.uAspect, this.w / this.h);
    gl.uniform1f(u.uT, t);
    gl.uniform1f(u.uK, k);
    gl.uniform3f(u.uHead, face?.x ?? 0.5, (face?.y ?? 0.42) - (face?.size ?? 0.34) * 0.1, face?.size ?? 0.34);
    if (finger) {
      const { tip, wrist, elbow, size } = finger;
      gl.uniform3f(u.uTip, tip.x, tip.y, size);
      gl.uniform4f(u.uArm, wrist.x, wrist.y, elbow.x, elbow.y);
    } else gl.uniform3f(u.uTip, 0, 0, 0);
    this.quad(u, -1);
  }

  // fx: null, or { name, t, dir, grade }
  draw(fx) {
    const gl = this.gl, { w, h } = this, aspect = w / h;
    let u;
    this.composite(fx);
    if (!fx) return;
    if (fx.name === 'snap') {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const cell = Math.max(2, h / 360), gx = Math.round(w / cell), gy = Math.round(h / cell);
      u = this.use(this.p.dust, { uFrame: this.snapFrame, uMask: this.snapMask });
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform2fv(u.uOrigin, this.origin);
      gl.uniform1f(u.uReach, this.reach);
      gl.uniform2i(u.uGrid, gx, gy);
      gl.uniform1f(u.uCell, cell);
      gl.uniform1f(u.uT, fx.t);
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.POINTS, 0, gx * gy);
    } else if (this.crows) {
      u = this.use(this.p.crow, {});
      gl.uniform1f(u.uAspect, aspect);
      gl.uniform2fv(u.uCenter, this.center);
      gl.uniform1f(u.uT, fx.t);
      gl.uniform1f(u.uDir, fx.dir);
      gl.bindVertexArray(this.crowVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, S.CROW_MESH.length / 3, this.crows);
    }
  }
}
