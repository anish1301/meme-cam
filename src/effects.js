// Every meme, in the order it is listed. `vanish` ones hide you until you repeat the move.
// `takeover` stays on until you repeat the move, blocks every other meme meanwhile, and has no Play button.
// `face` and `body` ones need your face or outline tracked on every frame while they play.
export const EFFECTS = [
  { id: 'code', name: 'Number code', how: 'Cross your two index fingers to make a plus. Repeat it to turn this off. Nothing else plays while it is on.', takeover: true },
  { id: 'snap', name: 'Thanos snap', how: 'Snap your fingers, facing the camera.', vanish: true },
  { id: 'crows', name: 'Genjutsu crows', how: 'Hold up index and middle fingers pressed together, others folded.', vanish: true },
  // length is for the Play button. With the gesture it lasts as long as the finger is up
  { id: 'chakra', name: 'Sudarshana Chakra', how: 'Raise your index finger to face height, other fingers folded, and keep it up.', length: 8, body: true },
  { id: 'cinema', name: 'Absolute cinema', how: 'Raise both open hands, one on each side of your face.', length: 4.5 },
  { id: 'sixseven', name: '6 7', how: 'Hold both hands out and pump them up and down in turn.', length: 4 },
  { id: 'glasses', name: 'Deal with it', how: 'Make an L with thumb and index finger and rest it under your chin.', length: 5.5, face: true },
  { id: 'continued', name: 'To be continued', how: 'Point sideways and hold it. The picture freezes.', length: 5 },
  { id: 'shock', name: 'Shocked zoom', how: 'Open your mouth wide and raise your eyebrows.', length: 2.4, face: true },
  { id: 'noice', name: 'Noice', how: 'One thumbs up.', length: 2.8 },
  { id: 'thug', name: 'Thug life + Mission passed', how: 'Two thumbs up.', length: 10, face: true },
  { id: 'victory', name: 'Victory royale', how: 'Victory sign with your fingers spread apart.', length: 4.5 },
  { id: 'heart', name: 'I love you 3000', how: 'Make a heart with both hands.', length: 5 },
  { id: 'damage', name: 'Emotional damage', how: 'One thumbs down.', length: 3.6 },
  { id: 'goose', name: 'Peace was never an option', how: 'Victory signs with both hands.', length: 5.5 },
  { id: 'sweat', name: 'Sweating man', how: 'Wipe your brow: hold a flat hand sideways across your forehead for a moment.', length: 7, face: true },
  { id: 'what', name: 'Wait, what?', how: 'Ask "what?" with an open hand: palm turned up, fingers spread. Hold it still. Both hands work too.', length: 5.7, face: true },
];
export const BY_ID = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
