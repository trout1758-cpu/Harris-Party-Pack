// Forgotten Island — the music: our own quiet tunes, played by shared/music.js.
//   lobby   "Before the Tide"   a slow rocking figure, like a boat at its rope
//   island  "Slack Water"       long soft chords with a few drops of melody
//   rising  "Slack Water" a shade darker, for when the water is high
(function () {
  'use strict';
  const rest = '. . . . . . . . . . . . . . . .';
  MUSIC.define({
    lobby: {
      bpm: 58, swing: 0, vol: 0.48, pad: true,
      chords: ['Fmaj7', 'Dm7', 'Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'C'],
      keys: 'x---------------', arp: '0 . . 1 . . 2 . . 1 . . 2 . . .', bass: '0 . . . . . . . . . . . . . . .',
      lead: [rest, 'A4 - - - - - C5 - - - - - . . . .', 'D5 - - - - - - - C5 - - - . . . .', rest, 'E5 - - - - - D5 - - - C5 - - - - -', 'A4 - - - - - - - . . . . . . . .', rest, rest],
    },
    island: {
      bpm: 54, swing: 0, vol: 0.4, pad: true,
      chords: ['Dm7', 'Bbmaj7', 'Fmaj7', 'C', 'Dm7', 'Am7', 'Bbmaj7', 'Fmaj7', 'Gm7', 'Dm7', 'Bbmaj7', 'C'],
      keys: 'x---------------', arp: '0 . . . . . . . 2 . . . . . . .', bass: '0 . . . . . . . . . . . . . . .',
      lead: [rest, 'F5 - - - - - - - D5 - - - - - - -', rest, 'E5 - - - - - - - - - - - . . . .', rest, rest, 'D5 - - - - - F5 - - - - - . . . .', 'C5 - - - - - - - - - - - . . . .', rest, rest, rest, rest],
    },
    rising: {
      bpm: 58, swing: 0, vol: 0.4, pad: true,
      chords: ['Gm7', 'Dm7', 'Bbmaj7', 'Am7', 'Gm7', 'Dm7', 'Am7', 'Dm7'],
      keys: 'x---------------', arp: '0 . . . 2 . . . 1 . . . 2 . . .', bass: '0 . . . . . . . 0 . . . . . . .',
      lead: [rest, 'A4 - - - - - - - F4 - - - - - - -', rest, rest, 'Bb4 - - - - - A4 - - - - - . . . .', rest, rest, rest],
    },
    start: { bpm: 84, notes: [[0, 'pluck', 'F4', 4], [2, 'pluck', 'A4', 4], [4, 'pluck', 'C5', 6], [8, 'keys', ['F4', 'C5', 'E5'], 10]] },
    win: { bpm: 92, notes: [[0, 'pluck', 'C5', 3], [2, 'pluck', 'F5', 3], [4, 'pluck', 'A5', 4], [8, 'keys', ['F4', 'A4', 'C5'], 6], [14, 'keys', ['Bb4', 'D5', 'F5'], 6], [20, 'keys', ['F4', 'C5', 'F5', 'A5'], 14]] },
    lose: { bpm: 60, notes: [[0, 'keys', ['D4', 'F4', 'A4'], 8], [8, 'keys', ['Bb3', 'D4', 'F4'], 8], [16, 'keys', ['A3', 'C4', 'E4'], 14]] },
  });
})();
