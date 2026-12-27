import { Engine } from './engine.js';
import { teach } from './teach.js';
import { COUNTDOWN, PROBLEMS, forget } from './background.js';
import { EFFECTS } from './effects.js';
import { addSound } from './sound.js';
import { removeGif, saveGif } from './gifs.js';

const status = document.getElementById('status');
const say = (text) => { if (status.textContent !== text) status.textContent = text; };
const HINTS = {
  none: 'Show a hand to the camera', hand: 'Hand found', 'snap-ready': 'Ready to snap…', seal: 'Hold the seal…',
};
const PHASES = { out: 'Vanishing…', gone: 'Gone. Repeat a move to come back', in: 'Coming back…', play: 'Playing…', code: 'Number code is on. Make a plus again to turn it off' };

// Put your own GIF over your face for this meme
const pickers = {};
function gifPicker(id) {
  const row = document.createElement('div'), file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/gif,image/webp,image/png,image/jpeg', hidden: true });
  const add = Object.assign(document.createElement('button'), { textContent: 'Add a GIF over my face' });
  const drop = Object.assign(document.createElement('button'), { textContent: 'Remove GIF', hidden: true });
  const note = document.createElement('p');
  row.className = 'gif';
  note.setAttribute('role', 'status');
  add.onclick = () => file.click();
  file.onchange = async () => {
    if (!file.files[0]) return;
    note.textContent = 'Saving…';
    note.textContent = await saveGif(id, file.files[0]).catch((e) => `Could not save it: ${e.message}`) ?? 'Saved. Press Play it now to see it.';
    file.value = '';
  };
  drop.onclick = () => { removeGif(id); note.textContent = ''; };
  pickers[id] = (on) => { add.textContent = on ? 'Change GIF' : 'Add a GIF over my face'; drop.hidden = !on; };
  row.append(add, drop, file, note);
  return row;
}

document.querySelector('.moves').prepend(...EFFECTS.map(({ id, name, how, vanish, takeover }) => {
  const card = document.createElement('section'), play = Object.assign(document.createElement('button'), { textContent: 'Play it now', disabled: true });
  play.dataset.fx = id;
  card.append(Object.assign(document.createElement('h2'), { textContent: name }), Object.assign(document.createElement('p'), { textContent: how }));
  if (!takeover) card.append(play); // gesture only
  if (!vanish && !takeover) card.append(gifPicker(id));
  return card;
}));

// Countdown on screen with beeps, since you'll be out of view. Returns a problem to show, or null.
async function saveRoom(engine) {
  const $ = (id) => document.getElementById(id);
  const audio = new AudioContext();
  const beep = (pitch, ms = 90) => {
    const o = audio.createOscillator(), g = audio.createGain();
    g.gain.value = 0.08;
    o.frequency.value = pitch;
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  };
  let stopped = false, wake = () => {};
  $('stop').onclick = () => { stopped = true; wake(); };
  document.querySelector('.stage').scrollIntoView({ block: 'center' });
  $('teach').hidden = false;
  $('cue').classList.add('go');
  $('detail').textContent = 'Step fully out of view and leave everything else as it is. A high beep means you can come back.';
  for (let n = COUNTDOWN; n > 0 && !stopped; n--) {
    $('cue').textContent = `Step out… ${n}`;
    $('bar').value = 1 - n / COUNTDOWN;
    beep(440);
    await new Promise((done) => { const t = setTimeout(done, 1000); wake = () => { clearTimeout(t); done(); }; });
  }
  let result = null;
  if (!stopped) {
    $('cue').textContent = 'Saving…';
    $('bar').value = 1;
    result = await engine.saveBackground();
    beep(result ? 220 : 880, 350);
  }
  $('teach').hidden = true;
  setTimeout(() => audio.close(), 600);
  return result && PROBLEMS[result];
}

async function main() {
  const engine = new Engine(document.getElementById('view'));
  engine.mirror = true;
  engine.onPicked = (ids) => { for (const id in pickers) pickers[id](ids.has(id)); };
  const setOff = (list = []) => { engine.off = new Set(list); };
  const sound = addSound(engine), soundBox = document.getElementById('sound');
  const setSound = (on) => { sound.on = soundBox.checked = on; };
  soundBox.onchange = () => chrome.storage.local.set({ sound: soundBox.checked });
  chrome.storage.local.get({ off: [], sound: true }).then((s) => { setOff(s.off); setSound(s.sound); });
  chrome.storage.onChanged.addListener((c) => { if (c.off) setOff(c.off.newValue); if (c.sound) setSound(c.sound.newValue); });
  say('Allow camera access to start');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, frameRate: 30 } });
  const video = Object.assign(document.createElement('video'), { srcObject: stream, muted: true, playsInline: true });
  await video.play();
  say('Loading hand and face tracking…');
  await engine.init();

  document.querySelectorAll('[data-fx]').forEach((b) => { b.disabled = false; b.onclick = () => engine.trigger(b.dataset.fx); });
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (m.type === 'save-background') { engine.saveBackground().then((p) => reply({ ok: true, problem: p })); return true; }
    if (m.type !== 'trigger') return;
    reply({ ok: true, blocked: !engine.trigger(m.name) });
  });
  const start = document.getElementById('teach-start'), note = document.getElementById('teach-note');
  const buttons = [start, ...document.querySelectorAll('[data-fx]')];
  start.disabled = false;
  start.onclick = async () => {
    if (engine.fx) return;
    buttons.forEach((b) => { b.disabled = true; });
    document.querySelector('.stage').scrollIntoView({ block: 'center' });
    note.textContent = await teach(engine);
    buttons.forEach((b) => { b.disabled = false; });
  };
  const roomSave = document.getElementById('room-save'), roomNote = document.getElementById('room-note'), roomForget = document.getElementById('room-forget');
  const ROOM = {
    none: roomNote.textContent,
    ok: 'Your saved background is in use, here and in Meet.',
    changed: 'Your saved background does not match this view, so it is not being used. Save it again.',
  };
  let problem = null;
  roomSave.disabled = false;
  buttons.push(roomSave);
  roomForget.onclick = () => { problem = null; forget(); };
  roomSave.onclick = async () => {
    if (engine.fx) { problem = PROBLEMS.busy; return; }
    buttons.forEach((b) => { b.disabled = true; });
    problem = await saveRoom(engine);
    buttons.forEach((b) => { b.disabled = false; });
  };
  const tick = () => {
    video.requestVideoFrameCallback(tick);
    engine.process(video, video.videoWidth, video.videoHeight, true);
    const room = engine.background, line = problem ?? ROOM[room];
    if (roomNote.textContent !== line) roomNote.textContent = line;
    roomForget.hidden = room === 'none';
    say(engine.onHands ? (engine.hint === 'none' ? 'No hand in view' : 'Hand found') : engine.fx ? PHASES[engine.fx.phase] : HINTS[engine.hint]);
  };
  video.requestVideoFrameCallback(tick);
}

main().catch((e) => {
  console.error(e);
  say(e.name === 'NotAllowedError' ? 'Camera access is blocked. Allow it from the address bar, then reload.'
    : e.name === 'NotFoundError' ? 'No camera found. Connect one, then reload.'
    : `Could not start: ${e.message}`);
});
