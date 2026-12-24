#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.9"
# dependencies = ["numpy"]
# ///
"""Train the Meme Cam gesture model on your recordings.

    uv run tools/train.py                    # newest recording in ~/Downloads
    uv run tools/train.py a.json b.json      # one or more specific recordings

Needs uv and node. Prints how the built-in rules and the new model do on tries the model has
not seen, then writes src/gesture-model.json. If the model is not better, nothing is written.
"""
import argparse, json, subprocess, sys, tempfile
from pathlib import Path

try:
    import numpy as np
except ImportError:
    sys.exit("This needs numpy. Run it with: uv run tools/train.py")

ROOT = Path(__file__).resolve().parent.parent
FOLDS = 4
STRIDE = 12  # numbers per moment, see features.js


def replay(*args):
    r = subprocess.run(["node", str(ROOT / "tools/replay.mjs"), *map(str, args)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)
    return json.loads(r.stdout)


def find_snap(seg):
    """The snap is where thumb and middle finger spring apart while the middle finger drops."""
    x = seg["x"]
    if not len(x):
        return None
    touch, reach = x[:, 0::STRIDE], x[:, 4::STRIDE]
    score = (touch[:, 0] - touch[:, 1:6].min(1)) + (reach[:, 1:6].max(1) - reach[:, 0])
    best = int(score.argmax())
    return best if score[best] > 0.35 else None


def examples(seg, moment=None):
    """Label each frame 0 nothing, 1 snap, 2 seal. Unclear frames are left out."""
    x, t, ids = seg["x"], seg["t"], seg["id"]
    y = np.full(len(x), -1)
    if seg["label"] == "other":
        y[:] = 0
    elif seg["label"] == "snap" and moment is not None:
        dt, same = t - t[moment], ids == ids[moment]
        y[same & (dt < -200)] = 0
        y[same & (dt >= 0) & (dt <= 100)] = 1
    elif seg["label"] == "seal" and len(x):
        held = (t >= seg["start"] + 900) & (t <= seg["end"] - 100)
        # if both hands are in view, the one with the raised index finger is making the seal
        if held.any():
            hands = np.unique(ids[held])
            hand = max(hands, key=lambda h: np.median(x[held & (ids == h), 3] + x[held & (ids == h), 10]))
            y[held & (ids == hand)] = 2
    keep = y >= 0
    return x[keep], y[keep]


def fit(x, y, seed=0, hidden=24, steps=700):
    rng = np.random.default_rng(seed)
    mean, std = x.mean(0), np.maximum(x.std(0), 0.05)
    z = np.clip((x - mean) / std, -6, 6)
    p = [rng.normal(0, x.shape[1] ** -0.5, (x.shape[1], hidden)), np.zeros(hidden), rng.normal(0, 0.1, (hidden, 3)), np.zeros(3)]
    m, v = [np.zeros_like(a) for a in p], [np.zeros_like(a) for a in p]
    groups = [np.flatnonzero(y == c) for c in range(3)]
    share = [64, 32, 32]
    for i in range(1, steps + 1):
        pick = np.concatenate([rng.choice(g, n) for g, n in zip(groups, share)])
        a = z[pick] + rng.normal(0, 0.15, (len(pick), z.shape[1]))
        h = np.tanh(a @ p[0] + p[1])
        o = h @ p[2] + p[3]
        q = np.exp(o - o.max(1, keepdims=True)); q /= q.sum(1, keepdims=True)
        q[np.arange(len(pick)), y[pick]] -= 1; q /= len(pick)
        b = (q @ p[2].T) * (1 - h * h)
        grads = [a.T @ b + 2e-3 * p[0], b.sum(0), h.T @ q + 2e-3 * p[2], q.sum(0)]
        for k, g in enumerate(grads):
            m[k] = 0.9 * m[k] + 0.1 * g; v[k] = 0.999 * v[k] + 0.001 * g * g
            p[k] = p[k] - 0.01 * (m[k] / (1 - 0.9 ** i)) / (np.sqrt(v[k] / (1 - 0.999 ** i)) + 1e-8)
    r = lambda a: np.round(a, 5).tolist()
    return {"mean": r(mean), "std": r(std), "layers": [{"w": r(p[0]), "b": r(p[1])}, {"w": r(p[2]), "b": r(p[3])}]}


def snap_probability(model, x):
    z = np.clip((x - model["mean"]) / np.array(model["std"]), -6, 6)
    a, b = model["layers"]
    o = np.tanh(z @ np.array(a["w"]) + a["b"]) @ np.array(b["w"]) + b["b"]
    q = np.exp(o - o.max(1, keepdims=True))
    return q[:, 1] / q.sum(1)


def train(segs):
    moments = [find_snap(s) if s["label"] == "snap" else None for s in segs]
    model = None
    for _ in range(2):  # second pass: let the first model settle exactly when each snap happened
        if model:
            for i, (s, at) in enumerate(zip(segs, moments)):
                if at is not None:
                    near = (np.abs(s["t"] - s["t"][at]) <= 120) & (s["id"] == s["id"][at])
                    score = np.where(near, snap_probability(model, s["x"]), -1)
                    moments[i] = int(np.flatnonzero(score >= 0.9 * score.max())[0])
        parts = [examples(s, at) for s, at in zip(segs, moments)]
        x, y = np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts])
        if min(np.bincount(y, minlength=3)) < 10:
            sys.exit("Not enough clear examples of every move. Record again with your hand fully in view.")
        model = fit(x, y)
    return model


def summary(rows):
    s = {}
    for label, name in (("snap", "snap"), ("seal", "crows")):
        tries = [r for r in rows if r["label"] == label]
        s[label] = (sum(name in r["fired"] for r in tries), len(tries))
    s["wrong"] = sum(len([f for f in r["fired"] if f != {"snap": "snap", "seal": "crows"}.get(r["label"])]) for r in rows)
    return s


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("recordings", nargs="*", type=Path)
    ap.add_argument("--out", type=Path, default=ROOT / "src/gesture-model.json")
    ap.add_argument("--force", action="store_true", help="save the model even if it is not better")
    a = ap.parse_args()
    files = a.recordings or sorted((Path.home() / "Downloads").glob("meme-cam-recording-*.json"), key=lambda p: p.stat().st_mtime)[-1:]
    if not files:
        sys.exit("No recording found in Downloads. Open the studio and use Teach my gestures first.")
    print("Using", ", ".join(p.name for p in files))

    segs = replay("features", *files)
    for s in segs:
        s["x"] = np.array([f["x"] for f in s["frames"]], float).reshape(len(s["frames"]), -1)
        s["t"] = np.array([f["t"] for f in s["frames"]], float)
        s["id"] = np.array([f["id"] for f in s["frames"]], int)
    unclear = sum(s["label"] == "snap" and find_snap(s) is None for s in segs)
    if unclear:
        print(f"{unclear} snaps were not clearly visible. They are left out of training but still count as misses below.")

    # Each try is scored by a model that never saw it
    fold, count = [], {}
    for s in segs:
        n = count[s["label"]] = count.get(s["label"], -1) + 1
        fold.append(n % FOLDS)
    rules, learned = replay("score", "rules", *files), [None] * len(segs)
    with tempfile.TemporaryDirectory() as tmp:
        for k in range(FOLDS):
            path = Path(tmp) / f"{k}.json"
            path.write_text(json.dumps(train([s for s, f in zip(segs, fold) if f != k])))
            for i, row in enumerate(replay("score", path, *files)):
                if fold[i] == k:
                    learned[i] = row
    old, new = summary(rules), summary(learned)
    print(f"\n{'':22}{'rules now':>12}{'new model':>12}")
    for key, name in (("snap", "Snaps caught"), ("seal", "Seals caught")):
        print(f"{name:22}{'%d/%d' % old[key]:>12}{'%d/%d' % new[key]:>12}")
    print(f"{'Wrong triggers':22}{old['wrong']:>12}{new['wrong']:>12}\n")

    points = lambda s: s["snap"][0] + s["seal"][0] - 2 * s["wrong"]
    if points(new) <= points(old) and not a.force:
        sys.exit("The new model is not better, so nothing was changed. Try another recording, or pass several at once.")
    a.out.write_text(json.dumps(train(segs)))
    print(f"Saved {a.out}. Now reload Meme Cam in chrome://extensions, and reload Meet.")


if __name__ == "__main__":
    main()
