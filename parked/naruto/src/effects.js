// Every meme, in the order it is listed. `vanish` ones hide you until you repeat the move.
// `face` and `body` ones need your face or outline tracked on every frame while they play.
export const EFFECTS = [
  { id: 'snap', name: 'Thanos snap', how: 'Snap your fingers, facing the camera.', vanish: true },
  { id: 'crows', name: 'Genjutsu crows', how: 'Hold up index and middle fingers pressed together, others folded.', vanish: true, naruto: true },
  { id: 'cinema', name: 'Absolute cinema', how: 'Raise both open hands, one on each side of your face.', length: 4.5 },
  { id: 'sixseven', name: '6 7', how: 'Hold both hands out and pump them up and down in turn.', length: 4 },
  { id: 'glasses', name: 'Deal with it', how: 'Make an L with thumb and index finger and rest it under your chin.', length: 5.5, face: true },
  { id: 'continued', name: 'To be continued', how: 'Point sideways and hold it. The picture freezes.', length: 5 },
  { id: 'shock', name: 'Shocked zoom', how: 'Open your mouth wide and raise your eyebrows.', length: 2.4, face: true },
  { id: 'sharingan', name: 'Sharingan', how: 'Close your eyes for a second, then open them wide.', length: 9, naruto: true, face: true },
  { id: 'clones', name: 'Shadow clones', how: 'Cross two fingers of one hand over two fingers of the other.', length: 7, naruto: true, body: true },
  { id: 'rasengan', name: 'Rasengan', how: 'Hold up one fist, then open your hand and keep it open.', length: 6, naruto: true },
  { id: 'chidori', name: 'Chidori', how: 'Hold one open hand out with the fingers pointing down.', length: 5, naruto: true },
  { id: 'log', name: 'Substitution', how: 'Press your palms together, fingers up.', length: 5, naruto: true, body: true },
  { id: 'kamui', name: 'Kamui', how: 'Point one finger at your eye.', vanish: true, naruto: true },
];
export const BY_ID = Object.fromEntries(EFFECTS.map((e) => [e.id, e]));
