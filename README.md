# Meme Cam

A Chrome extension that turns you into memes on camera, in its own studio tab or live in Google Meet.

| Meme | Move |
| --- | --- |
| Number code | Cross your two index fingers to make a plus. Repeat it to turn it off |
| Thanos snap | Snap your fingers |
| Genjutsu crows | Index and middle fingers up, pressed together, others folded |
| Sudarshana Chakra | Index finger raised to face height. Lasts while it is up |
| Absolute cinema | Both open hands raised, one each side of your face |
| 6 7 | Both hands out, pumping up and down in turn |
| Deal with it | L shape with thumb and index finger, under your chin |
| To be continued | Point sideways and hold |
| Noice | One thumbs up |
| Thug life + Mission passed | Two thumbs up |
| Victory royale | Victory sign, fingers spread |
| I love you 3000 | Heart with both hands |
| Emotional damage | One thumbs down |
| Peace was never an option | Victory signs with both hands |
| Sweating man | Flat hand sideways across your forehead, as if wiping sweat |
| Wait, what? | Open hand with the palm turned up, held still. One hand or both |
| Shocked zoom | Mouth wide open, eyebrows up |

A snap or the crow seal interrupts any other meme, so vanishing always works.

After a snap or crows, repeat either move to come back, or wait about 6 seconds. The popup can switch each gesture on or off and play any meme.

Number code turns you into a grid of green numbers until you make the plus again. It can only be started with the gesture, and no other meme plays while it is on. If the gesture won't register, untick it in the popup to turn it off.

## Sound

Every meme has its own sound, made in code. Only you hear them: they are not sent to the people in your call. Turn them off in the popup or the studio. Chrome keeps a page silent until you have clicked on it once. On loudspeakers your microphone may pick the sounds up, so use headphones if that matters.

## Your own GIFs

In the studio, **Add a GIF over my face** puts any GIF, WebP, PNG or JPG (up to 8 MB) on a meme. It follows your face, here and in Meet, and stays on this computer. The vanishing memes and Number code can't have one.

You can also put files in a `my-memes` folder and list them in `my-memes/memes.json`, for example `{ "sweat": { "file": "sweat.gif", "x": 0.4 } }`. `x` is the part to keep when a wide picture is cropped, from 0 (left) to 1 (right). Git ignores this folder, because most meme clips belong to someone else.

## Install

1. Open `chrome://extensions` and turn on Developer mode.
2. Click **Load unpacked** and choose this folder.
3. Click the Meme Cam icon, then **Open studio**. Reload any Meet tab that was already open.

All video is processed on your computer, and the extension's pages can't connect to outside servers.

## Save your background

Click **Save my background** in the studio (or the popup during a call) and step out of view. The picture is stored on this computer and used in Meet too. As you vanish the whole picture fades to it, so your shadow goes too. Overall brightness is matched automatically. If your camera moves, Meme Cam stops using it and asks you to save again.

## Teach it your gestures

1. In the studio, click **Start recording** under **Teach my gestures** and follow the prompts (about 3 minutes). It saves finger positions, not video, to your downloads.
2. Run `uv run tools/train.py`. It compares the built-in rules with a model trained on your recording, and saves the model only if it does better.
3. Reload Meme Cam in `chrome://extensions`, then reload Meet.

To combine recordings, list them: `uv run tools/train.py a.json b.json`. To go back to the built-in rules, put `null` in `src/gesture-model.json`.

## Contributing

Open pull requests from a feature branch against `develop`, not `main`. If you are adding a GIF, include its link instead of the file. The full rules are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Code

- `src/gestures.js`: hand gestures. Built-in rules use `TUNING`, the trained model uses `MODEL_TUNING`. Run `npm test`.
- `src/features.js`: what the model sees, shared by the extension and the trainer
- `src/background.js`: the saved background
- `src/teach.js`, `tools/`: recording and training
- `src/shaders.js`, `src/renderer.js`: the effects
- `src/effects.js`: the list of memes. `src/memes.js` draws the non-vanishing ones, `src/chakra.js` the chakra, `src/thug.js` thug life, `src/funny.js` emotional damage, the goose, sweating and wait what, `src/poses.js` spots their moves
- `src/sound.js`: the sounds, one function per meme
- `src/gifs.js`: GIFs over your face
- `src/engine.js`: tracking plus the vanish, gone, return cycle
- `src/hook.js`, `src/content.js`, `src/bridge.js`: the Meet camera
- `parked/`: memes taken out for now. Nothing here is loaded
- `vendor/`: MediaPipe Tasks Vision 1.5.0 and its models (Apache 2.0)
