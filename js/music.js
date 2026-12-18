/* こもれびマッチ - オリジナルの森の曲集 */
(function (root) {
  'use strict';

  const PITCH = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  function note(name) { return 12 * (Number(name.slice(-1)) + 1) + PITCH[name.slice(0, -1)]; }

  // 1小節は8つの八分音符。~ は伸ばす音、- は休符。
  function song(bpm, lead, backing, key, bars) {
    return {
      bpm: bpm, lead: lead, backing: backing, key: note(key),
      bars: bars.map(function (bar) {
        const melody = [];
        bar[1].split(' ').forEach(function (name, step) {
          if (name === '~') melody[melody.length - 1].length++;
          else if (name !== '-') melody.push({ step: step, note: note(name), length: 1 });
        });
        return { chord: bar[0].split(' ').map(note), melody: melody };
      })
    };
  }

  root.KMusic = {
    path: song(88, 'wood', 'strings', 'G4', [
      ['G3 B3 D4',  'G4 ~ B4 D5 ~ B4 A4 -'],
      ['D3 F#3 A3', 'A4 ~ D5 ~ F#5 E5 D5 -'],
      ['E3 G3 B3',  'B4 ~ G4 A4 B4 ~ E5 -'],
      ['C3 E3 G3',  'E5 ~ D5 ~ C5 B4 G4 ~'],
      ['G3 B3 D4',  'G4 ~ B4 D5 ~ G5 F#5 -'],
      ['B2 D3 G3',  'D5 ~ B4 ~ A4 G4 B4 -'],
      ['A3 C4 E4',  'C5 B4 A4 ~ E5 ~ D5 C5'],
      ['D3 F#3 A3', 'A4 ~ D5 F#5 ~ E5 D5 ~'],
      ['E3 G3 B3',  '- B4 E5 ~ G5 ~ F#5 E5'],
      ['B2 D3 F#3', 'F#5 ~ D5 ~ B4 ~ A4 -'],
      ['C3 E3 G3',  'G4 A4 C5 ~ E5 D5 C5 -'],
      ['G3 B3 D4',  'B4 ~ G4 ~ D5 ~ ~ -'],
      ['A3 C4 E4',  'E5 ~ C5 B4 A4 ~ C5 -'],
      ['C3 E3 G3',  'G5 ~ E5 ~ D5 C5 G4 -'],
      ['D3 F#3 A3', 'A4 B4 D5 ~ F#5 ~ A4 -'],
      ['G3 B3 D4',  'G4 ~ ~ B4 D5 ~ G4 ~']
    ]),
    spring: song(78, 'flute', 'wood', 'D5', [
      ['D3 F#3 A3', '- A4 D5 ~ ~ F#5 E5 ~'],
      ['A2 E3 C#4', 'C#5 ~ ~ B4 A4 ~ ~ -'],
      ['G3 B3 D4',  'B4 D5 E5 ~ G5 ~ E5 -'],
      ['A2 E3 C#4', 'E5 ~ C#5 ~ B4 A4 ~ -'],
      ['B2 D3 F#3', '- F#4 B4 ~ ~ C#5 D5 ~'],
      ['F#3 A3 C#4','C#5 ~ ~ A4 F#4 ~ ~ -'],
      ['G3 B3 D4',  'B4 D5 E5 ~ F#5 G5 A5 ~'],
      ['D3 F#3 A3', 'F#5 ~ E5 D5 ~ ~ ~ -'],
      ['E3 G3 B3',  'B5 ~ ~ A5 G5 ~ F#5 -'],
      ['G3 B3 D4',  'E5 G5 D5 ~ B4 ~ ~ -'],
      ['F#3 A3 D4', '- F#4 A4 D5 ~ F#5 A5 ~'],
      ['B2 D3 F#3', 'F#5 ~ ~ D5 C#5 B4 ~ -'],
      ['E3 G3 B3',  'G4 ~ B4 E5 ~ ~ F#5 -'],
      ['G3 B3 D4',  'G5 ~ E5 D5 ~ B4 ~ -'],
      ['A2 E3 C#4', 'A4 E5 ~ C#5 ~ B4 C#5 -'],
      ['D3 F#3 A3', 'D5 ~ ~ ~ F#4 A4 ~ -']
    ]),
    valley: song(72, 'strings', 'wood', 'A4', [
      ['A2 E3 C4',  'E4 ~ A4 ~ C5 ~ B4 A4'],
      ['F3 A3 C4',  'G4 ~ F4 ~ ~ A4 C5 -'],
      ['D3 F3 A3',  'A4 ~ D5 ~ C5 ~ A4 G4'],
      ['E3 Ab3 B3', 'Ab4 ~ B4 ~ E4 ~ ~ -'],
      ['A2 E3 C4',  'E4 ~ A4 ~ E5 ~ D5 C5'],
      ['C3 E3 G3',  'G4 C5 ~ E5 ~ G5 ~ -'],
      ['F3 A3 C4',  'A5 ~ ~ G5 F5 ~ E5 -'],
      ['E3 Ab3 B3', 'B4 ~ E5 ~ Ab4 ~ ~ -'],
      ['D3 F3 A3',  'D5 ~ ~ C5 A4 ~ ~ -'],
      ['G3 B3 D4',  'B4 ~ G4 A4 D5 ~ F5 -'],
      ['C3 E3 G3',  'E5 ~ C5 ~ G4 ~ ~ -'],
      ['A2 E3 C4',  'A4 ~ E4 ~ C5 ~ B4 -'],
      ['F3 A3 C4',  'A4 F4 ~ A4 C5 ~ ~ -'],
      ['D3 F3 A3',  'D5 ~ A4 ~ F4 ~ E4 -'],
      ['E3 Ab3 B3', 'E4 ~ Ab4 B4 ~ D5 B4 -'],
      ['A2 E3 C4',  'A4 ~ ~ ~ E4 ~ ~ -']
    ]),
    tree: song(82, 'glass', 'strings', 'F4', [
      ['F3 A3 C4',  '- C5 F5 ~ A5 ~ G5 -'],
      ['C3 E3 G3',  'E5 ~ G5 E5 ~ C5 ~ -'],
      ['D3 F3 A3',  '- A4 D5 ~ F5 ~ E5 -'],
      ['Bb2 F3 D4', 'D5 ~ C5 Bb4 ~ F4 ~ -'],
      ['F3 A3 C4',  'F4 ~ A4 C5 ~ F5 ~ -'],
      ['A2 E3 C4',  'E5 ~ C5 A4 ~ E4 ~ -'],
      ['Bb2 F3 D4', '- F4 Bb4 ~ D5 ~ C5 -'],
      ['C3 E3 G3',  'E5 ~ G5 C6 ~ G5 ~ -'],
      ['D3 F3 A3',  'A5 ~ ~ F5 D5 ~ ~ -'],
      ['A2 E3 C4',  '- A4 C5 E5 ~ C5 A4 -'],
      ['Bb2 F3 D4', 'D5 ~ F5 Bb5 ~ A5 F5 -'],
      ['F3 A3 C4',  'C5 ~ A4 ~ F4 ~ ~ -'],
      ['G3 Bb3 D4', '- D5 G5 ~ Bb5 ~ G5 -'],
      ['Bb2 F3 D4', 'F5 ~ D5 ~ C5 Bb4 ~ -'],
      ['C3 E3 G3',  'G4 E5 ~ G5 ~ E5 C5 -'],
      ['F3 A3 C4',  'F5 ~ ~ C5 A4 ~ F4 -']
    ]),
    dawn: song(98, 'flute', 'strings', 'C5', [
      ['C3 G3 E4',  'E4 G4 C5 ~ E5 D5 C5 -'],
      ['G3 B3 D4',  'B4 ~ G4 D5 ~ E5 D5 -'],
      ['A2 E3 C4',  'C5 E5 A5 ~ G5 E5 C5 -'],
      ['F3 A3 C4',  'A4 ~ C5 ~ F5 ~ E5 D5'],
      ['C3 G3 E4',  'E5 G5 C6 ~ B5 A5 G5 -'],
      ['E3 G3 B3',  'G5 ~ E5 D5 ~ B4 ~ -'],
      ['F3 A3 C4',  'A4 C5 F5 ~ A5 G5 F5 -'],
      ['G3 B3 D4',  'D5 ~ G5 ~ B5 ~ A5 G5'],
      ['A2 E3 C4',  'E5 ~ C5 ~ A4 ~ C5 D5'],
      ['F3 A3 C4',  'F5 ~ E5 C5 ~ A4 ~ -'],
      ['D3 F3 A3',  'A4 D5 F5 ~ E5 F5 A5 -'],
      ['G3 B3 D4',  'G5 ~ ~ D5 B4 ~ D5 -'],
      ['C3 G3 E4',  'E5 G5 C6 ~ G5 ~ E5 -'],
      ['F3 A3 C4',  'F5 ~ A5 C6 ~ A5 F5 -'],
      ['G3 B3 D4',  'G5 A5 B5 ~ D6 B5 G5 -'],
      ['C3 G3 E4',  'C6 ~ G5 E5 C5 ~ ~ -']
    ])
  };
})(typeof self !== 'undefined' ? self : this);
