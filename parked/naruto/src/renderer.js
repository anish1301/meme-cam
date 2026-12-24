import * as S from './shaders.js';
import { MEMES as CLASSICS } from './memes.js';
import { NARUTO } from './naruto.js';
import { BY_ID } from './effects.js';

const MEMES = { ...CLASSICS, ...NARUTO };
const MAX_CROWS = 170;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL2 is not available');
    this.p = {
      dilate: this.program(S.QUAD_VS, S.DILATE_FS),
      learn: this.program(S.QUAD_VS, S.LEARN_FS),
      drift: this.program(S.QUAD_VS, S.DRIFT_FS),
      composite: this.program(S.QUAD_VS, S.COMPOSITE_FS),
      kamui: this.program(S.QUAD_VS, S.KAMUI_FS),
      clones: this.program(S.QUAD_VS, S.CLONES_FS),
      look: this.program(S.QUAD_VS, S.LOOK_FS),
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
    gl.getExtension('EXT_color_buffer_float');
    this.saved = this.texture();
    this.drift = this.texture(true);
    this.useSaved = false;
    this.plates = [this.texture(true), this.texture(true)];
    this.art = new OffscreenCanvas(2, 2).getContext('2d');
    this.artTex = this.texture();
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
    this.driftSize = [Math.ceil(w / 4), Math.ceil(h / 4)];
    gl.bindTexture(gl.TEXTURE_2D, this.drift);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, ...this.driftSize, 0, gl.RGBA, gl.HALF_FLOAT, null);
    this.target(this.drift, ...this.driftSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.drift);
    gl.generateMipmap(gl.TEXTURE_2D);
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
    if (!this.useSaved) return;
    this.target(this.drift, ...this.driftSize);
    gl.enable(gl.BLEND); // ease towards the new reading so the tint never flickers
    gl.blendColor(0, 0, 0, 0.35);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    this.quad(this.use(this.p.drift, { uFrame: this.frame, uMask: this.grown, uSaved: this.saved }), 1);
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, this.drift);
    gl.generateMipmap(gl.TEXTURE_2D);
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

  // who: { face, hands } in camera space. mirror: the viewer sees the canvas flipped.
  drawMeme({ name, t }, who, mirror) {
    const gl = this.gl, { w, h, art } = this, meme = MEMES[name], { length } = BY_ID[name];
    const look = { zoom: 1, bw: 0, sepia: 0, lines: 0, shake: 0, tint: [1, 1, 1, 0], ...meme.look(t, length, who) };
    this.target(null, w, h);
    gl.disable(gl.BLEND);
    const focus = look.focus ?? who.face ?? { x: 0.5, y: 0.5 };
    let u;
    const base = meme.base?.(t, length);
    if (base === 'hidden') this.composite({ name: 'snap', t: 99, grade: 0 });
    else if (base === 'clones') {
      u = this.use(this.p.clones, { uFrame: this.frame, uMask: this.grown });
      gl.uniform1f(u.uT, t);
      this.quad(u, -1);
    } else {
    u = this.use(this.p.look, { uFrame: meme.freeze ? this.snapFrame : this.frame });
    gl.uniform1f(u.uAspect, w / h);
    gl.uniform2f(u.uFocus, focus.x, focus.y);
    gl.uniform1f(u.uZoom, look.zoom);
    gl.uniform1f(u.uBw, look.bw);
    gl.uniform1f(u.uSepia, look.sepia);
    gl.uniform1f(u.uLines, look.lines);
    gl.uniform1f(u.uShake, look.shake);
    gl.uniform4fv(u.uTint, look.tint);
    gl.uniform1f(u.uT, t);
    this.quad(u, -1);
    }

    if (art.canvas.width !== w || art.canvas.height !== h) Object.assign(art.canvas, { width: w, height: h });
    art.clearRect(0, 0, w, h);
    // Camera position to where the viewer sees it, following the same zoom as LOOK_FS
    const mid = (v) => Math.max(0.5 / look.zoom, Math.min(1 - 0.5 / look.zoom, v));
    const cx = mid(focus.x), cy = mid(focus.y);
    const place = (p) => { const x = (p.x - cx) * look.zoom + 0.5; return { ...p, x: mirror ? 1 - x : x, y: (p.y - cy) * look.zoom + 0.5 }; };
    const flip = (points) => points?.map(place).sort((a, b) => a.x - b.x);
    const eyes = flip(who.face?.eyes);
    meme.draw(art, w, h, t, length, {
      eyes, mirror, face: who.face && place(who.face), hands: flip(who.hands) ?? [], zoom: look.zoom,
      lids: who.face?.lids.map(({ edge, iris }) => ({ edge: edge.map(place), iris: { ...place(iris), r: iris.r * look.zoom } })) ?? [],
    });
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

  // The live picture with you (partly) replaced by the room behind you
  composite(fx) {
    const gl = this.gl, { w, h } = this, aspect = w / h;
    this.target(null, w, h);
    gl.disable(gl.BLEND);
    const u = this.use(fx?.name === 'kamui' ? this.p.kamui : this.p.composite, { uFrame: this.frame, uMask: this.grown, uPlate: this.plates[0], uSaved: this.saved, uDrift: this.drift });
    gl.uniform1i(u.uUseSaved, this.useSaved ? 1 : 0);
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform1i(u.uFx, !fx ? 0 : fx.name === 'snap' ? 1 : 2);
    gl.uniform1f(u.uT, fx ? fx.t : 0);
    gl.uniform1f(u.uGrade, fx ? fx.grade : 0);
    gl.uniform2fv(u.uOrigin, fx ? this.origin : [0, 0]);
    gl.uniform1f(u.uReach, fx ? this.reach : 1);
    this.quad(u, -1);
  }

  // fx: null, or { name, t, dir, grade }
  draw(fx) {
    const gl = this.gl, { w, h } = this, aspect = w / h;
    let u;
    this.composite(fx);
    if (!fx || fx.name === 'kamui') return;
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
