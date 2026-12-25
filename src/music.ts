export type TrackDef = [label: string, notes: number[], noteSeconds: number, baseFreq: number];

export const TRACKS: Record<string, TrackDef> = {
  coffee: ['Coffee Morning', [0, 4, 7, 9, 7, 4, 2, 4], 0.4, 262],
  aleta: ['Aleta Sunrise', [0, 2, 4, 7, 9, 12, 9, 7], 0.3, 294],
  calm: ['Calm Night', [0, 7, 3, 10, 8, 7, 3, 5], 0.7, 220],
  dance: ['Dance Beat', [0, 0, 12, 7, 0, 10, 12, 7], 0.22, 196],
  tizita: ['ትዝታ (Tizita)', [0, 2, 4, 7, 9, 7, 4, 2, 4, 2, 0, 9, 7, 9, 12, 7], 0.34, 262],
  bati: ['ባቲ (Bati)', [0, 4, 5, 7, 11, 12, 11, 7, 5, 7, 5, 4, 0, 4, 7, 5], 0.3, 247],
  ambassel: ['አምባሰል (Ambassel)', [0, 1, 5, 7, 8, 7, 5, 1, 5, 7, 12, 8, 7, 5, 1, 0], 0.36, 262],
  anchihoye: ['አንቺሆዬ (Anchihoye)', [0, 1, 5, 6, 9, 12, 9, 6, 5, 6, 9, 6, 5, 1, 0, 5], 0.27, 277],
};

const cache: Record<string, string> = {};

export function trackUrl(id: string): string {
  if (!TRACKS[id]) return id;
  if (cache[id]) return cache[id];

  const [, notes, noteSeconds, baseFreq] = TRACKS[id];
  const sampleRate = 22050;
  const noteSamples = Math.floor(sampleRate * noteSeconds);
  const totalSamples = noteSamples * notes.length;
  const view = new DataView(new ArrayBuffer(44 + totalSamples * 2));

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  for (let i = 0; i < totalSamples; i++) {
    const noteIndex = Math.floor(i / noteSamples);
    const t = (i % noteSamples) / sampleRate;
    const freq = baseFreq * 2 ** (notes[noteIndex] / 12);
    const env = Math.min(1, t * 80) * Math.exp((-4 * t) / noteSeconds);
    let sample =
      (Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(4 * Math.PI * freq * t)) * env * 0.35;
    sample += Math.sin(2 * Math.PI * (baseFreq / 2) * t) * 0.15 * Math.min(1, t * 80) * Math.exp((-3 * t) / noteSeconds);
    if (id === 'dance') {
      sample += Math.sin(2 * Math.PI * 55 * t) * Math.exp(-25 * t) * 0.6;
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }

  cache[id] = URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
  return cache[id];
}
