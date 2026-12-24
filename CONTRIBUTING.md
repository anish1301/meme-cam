# Contributing to Meme Cam

New memes, moves, sounds and fixes are welcome.

## Pull request rules

1. **Work on a feature branch.** Fork the repo and branch from `develop`, with a name that says what it does, such as `meme/facepalm`, `gif/surprised-cat` or `fix/snap-misfire`.
2. **Open the pull request against `develop`, never `main`.** GitHub picks `main` by default, so change the base branch when you open it. Pull requests against `main` will be asked to switch.
3. **One meme or fix per pull request.**
4. **Run `npm test`** and make sure everything passes.
5. **Try it on your own camera** in the studio, and in Google Meet if you can. Say which you tried.

Maintainers review and merge into `develop`, then move it to `main` once it has been tested.

## Adding a GIF

**Put the link to the GIF in the pull request. Don't commit the file.** If the pull request looks fine, we download the GIF from your link and add it ourselves. `my-memes/` is ignored by git for this reason.

Include:

- **A direct link to the animated file**, ending in `.gif` or `.webp`. On Tenor and Giphy, links ending in `.png` are often a single still picture, so open yours and check that it moves.
- **The page it came from**, so we can see its source.
- **The move that plays it**, and which meme it belongs to (its `id` in `src/effects.js`).
- **The part to keep when it is cropped**, if the face isn't in the middle: `x` from 0 (left) to 1 (right).

GIFs must be under 8 MB. Nothing sexual, hateful, or made to mock a private person. A pull request for a GIF without a working link can't be merged.

## Adding a meme

1. List it in `src/effects.js`.
2. Spot its move in `src/poses.js`. Make sure it can't be confused with an existing move.
3. Draw it in code, as in `src/funny.js`. It must still work without a GIF, because GIFs are not in the repo.
4. Give it a sound in `src/sound.js`, made in code. No recordings or copied tunes. A test fails if a meme has no sound.
5. Add tests in `test/poses.test.js`: the move triggers it, and similar moves don't.
6. Add it to the table in `README.md`.

To see your changes, reload Meme Cam in `chrome://extensions`, then reload the studio.
