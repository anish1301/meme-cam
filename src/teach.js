// Guided recording. Saves finger positions and what you were asked to do, never video.
export const PLAN = {
  intro: 6000, // time to read each set of instructions
  snap: { times: 20, rest: 1100, go: 1600 },
  seal: { times: 15, rest: 1300, go: 2000 },
  other: { each: 5000 },
};
const OTHER = [
  'Talk with your hands', 'Wave', 'Touch your face and hair', 'Thumbs up', 'Peace sign, fingers apart',
  'Pinch, then open your hand slowly', 'Make a fist, then open it, a few times', 'Point at things',
  'Hold up 1, 2, 3, 4, 5 fingers', 'Rest your chin on your hand', 'Pick up and use your phone or a cup', 'Clap, then rub your hands',
];
const $ = (id) => document.getElementById(id);
const round = (p) => p.map(({ x, y, z }) => [x, y, z].map((n) => +n.toFixed(4)));

export async function teach(engine) {
  const frames = [], segments = [];
  let stopped = false, wake = () => {};
  $('stop').onclick = () => { stopped = true; wake(); };
  const wait = (ms) => new Promise((done) => { const t = setTimeout(done, ms); wake = () => { clearTimeout(t); done(); }; if (stopped) wake(); });
  const cue = (text, detail = '', go = false) => { $('cue').textContent = text; $('detail').textContent = detail; $('cue').classList.toggle('go', go); };
  const total = PLAN.snap.times + PLAN.seal.times + OTHER.length;
  const mark = async (label, ms) => {
    const start = performance.now();
    await wait(ms);
    if (!stopped) segments.push({ label, start, end: performance.now() });
    $('bar').value = segments.length / total;
  };

  $('bar').value = 0;
  $('teach').hidden = false;
  engine.onHands = (hands, t, aspect) => frames.push({ t: Math.round(t), aspect: +aspect.toFixed(4), hands: hands.map((h) => ({ image: round(h.image), world: round(h.world) })) });
  try {
    cue('First: snaps', `Snap once each time the text turns yellow. Snap how you naturally would. Switch hands halfway.`);
    await wait(PLAN.intro);
    for (let i = 0; i < PLAN.snap.times && !stopped; i++) {
      cue('Get ready', i === PLAN.snap.times / 2 ? 'Now use your other hand' : `${i + 1} of ${PLAN.snap.times}`);
      await wait(PLAN.snap.rest);
      cue('SNAP!', '', true);
      await mark('snap', PLAN.snap.go);
    }
    if (!stopped) {
      cue('Next: the seal', 'Index and middle fingers up and pressed together, others folded. Raise it when the text turns yellow and hold until it changes.');
      await wait(PLAN.intro);
    }
    for (let i = 0; i < PLAN.seal.times && !stopped; i++) {
      cue('Hand down', i === Math.ceil(PLAN.seal.times / 2) ? 'Now use your other hand' : `${i + 1} of ${PLAN.seal.times}`);
      await wait(PLAN.seal.rest);
      cue('SEAL! Hold it', '', true);
      await mark('seal', PLAN.seal.go);
    }
    if (!stopped) {
      cue('Last: normal movement', 'This teaches it what to ignore. Follow each prompt, but do not snap or make the seal.');
      await wait(PLAN.intro);
    }
    for (const what of OTHER) {
      if (stopped) break;
      cue(what, 'No snaps or seals');
      await mark('other', PLAN.other.each);
    }
  } finally {
    engine.onHands = null;
    $('teach').hidden = true;
  }
  if (stopped) return 'Recording stopped. Nothing was saved.';
  const unseen = segments.filter((s) => s.label !== 'other' && !frames.some((f) => f.t >= s.start && f.t <= s.end && f.hands.length)).length;
  const name = `meme-cam-recording-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  const link = Object.assign(document.createElement('a'), {
    download: name, href: URL.createObjectURL(new Blob([JSON.stringify({ version: 1, frames, segments })], { type: 'application/json' })),
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return `Saved ${name} to your downloads.` + (unseen ? ` Your hand was out of view for ${unseen} tries, so consider recording again.` : ' Next, run the training script.');
}
