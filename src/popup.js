import { EFFECTS } from './effects.js';
import { COUNTDOWN, PROBLEMS } from './background.js';

const $ = (id) => document.getElementById(id);
const saved = await chrome.storage.local.get({ enabled: true, off: [], sound: true });
const off = new Set(saved.off);
$('enabled').checked = saved.enabled;
$('enabled').onchange = () => chrome.storage.local.set({ enabled: $('enabled').checked });
$('sound').checked = saved.sound;
$('sound').onchange = () => chrome.storage.local.set({ sound: $('sound').checked });
$('studio').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('src/studio.html') });
const NO_CAMERA = 'No camera running yet. Open the studio, or turn your camera on in Meet. If Meet was already open, reload it.';

$('room').onclick = async () => {
  $('room').disabled = true;
  for (let n = COUNTDOWN; n > 0; n--) {
    $('note').textContent = `Step fully out of view for 8 seconds. Saving in ${n}…`;
    await new Promise((done) => setTimeout(done, 1000));
  }
  const r = await chrome.runtime.sendMessage({ type: 'save-background' }).catch(() => null);
  $('note').textContent = !r?.ok ? NO_CAMERA : r.problem ? PROBLEMS[r.problem] : 'Background saved. You can come back.';
  $('room').disabled = false;
};

const save = () => chrome.storage.local.set({ off: [...off] });
const check = (label, on, change) => {
  const el = document.createElement('label'), box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: on });
  box.onchange = () => change(box.checked);
  el.append(box, label);
  return { el, box };
};

for (const [title, group] of [['All gestures', EFFECTS]]) {
  const boxes = [];
  const sync = () => { const n = boxes.filter((b) => b.checked).length; all.box.checked = n > 0; all.box.indeterminate = n > 0 && n < boxes.length; };
  const all = check(title, true, (on) => {
    group.forEach(({ id }, i) => { boxes[i].checked = on; on ? off.delete(id) : off.add(id); });
    sync();
    save();
  });
  const top = document.createElement('li');
  top.className = 'group';
  top.append(all.el);
  $('list').append(top);
  for (const { id, name, how, takeover } of group) {
    const row = document.createElement('li');
    const { el, box } = check(name, !off.has(id), (on) => { on ? off.delete(id) : off.add(id); sync(); save(); });
    boxes.push(box);
    el.title = how;
    const play = Object.assign(document.createElement('button'), { textContent: 'Play' });
    play.setAttribute('aria-label', `Play ${name}`);
    play.dataset.fx = id;
    play.onclick = async () => {
      const r = await chrome.runtime.sendMessage({ type: 'trigger', name: id }).catch(() => null);
      $('note').textContent = !r?.ok ? NO_CAMERA : r.blocked ? 'Number code is on, so nothing else can play. Make a plus again, or untick it here.' : how;
    };
    row.append(el);
    if (!takeover) row.append(play);
    $('list').append(row);
  }
  sync();
}
