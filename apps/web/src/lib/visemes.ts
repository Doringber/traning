export type BlendMap = Record<string, number>;

const LETTER_VISEME: Record<string, BlendMap> = {
  a: { jawOpen: 0.72, mouthStretchLeft: 0.28, mouthStretchRight: 0.28 },
  e: { jawOpen: 0.38, mouthStretchLeft: 0.45, mouthStretchRight: 0.45 },
  i: { jawOpen: 0.28, mouthStretchLeft: 0.5, mouthStretchRight: 0.5 },
  o: { jawOpen: 0.55, mouthFunnel: 0.7, mouthPucker: 0.2 },
  u: { jawOpen: 0.28, mouthFunnel: 0.45, mouthPucker: 0.65 },
  m: { jawOpen: 0.04, mouthPressLeft: 0.55, mouthPressRight: 0.55, mouthClose: 0.4 },
  b: { jawOpen: 0.08, mouthPressLeft: 0.5, mouthPressRight: 0.5 },
  p: { jawOpen: 0.08, mouthPressLeft: 0.5, mouthPressRight: 0.5 },
  f: { jawOpen: 0.22, mouthFunnel: 0.25, mouthRollLower: 0.35 },
  v: { jawOpen: 0.22, mouthFunnel: 0.2, mouthRollLower: 0.3 },
  w: { jawOpen: 0.25, mouthPucker: 0.7 },
  s: { jawOpen: 0.18, mouthStretchLeft: 0.35, mouthStretchRight: 0.35 },
  z: { jawOpen: 0.2, mouthStretchLeft: 0.3, mouthStretchRight: 0.3 },
  t: { jawOpen: 0.28, mouthPressLeft: 0.2, mouthPressRight: 0.2 },
  d: { jawOpen: 0.3, mouthPressLeft: 0.18, mouthPressRight: 0.18 },
  k: { jawOpen: 0.4, mouthStretchLeft: 0.15, mouthStretchRight: 0.15 },
  g: { jawOpen: 0.38 },
  l: { jawOpen: 0.32, mouthFunnel: 0.12 },
  r: { jawOpen: 0.3, mouthPucker: 0.25 },
  n: { jawOpen: 0.22 },
  y: { jawOpen: 0.25, mouthStretchLeft: 0.3, mouthStretchRight: 0.3 },
  h: { jawOpen: 0.3 },
  c: { jawOpen: 0.28, mouthStretchLeft: 0.2, mouthStretchRight: 0.2 },
  j: { jawOpen: 0.32, mouthFunnel: 0.2 },
  q: { jawOpen: 0.3, mouthPucker: 0.3 },
  x: { jawOpen: 0.22, mouthStretchLeft: 0.25, mouthStretchRight: 0.25 },
};

export function visemeForWord(word: string, amplitude: number): BlendMap {
  const letter = (word.replace(/[^a-z]/gi, "")[0] || "a").toLowerCase();
  const base = LETTER_VISEME[letter] || { jawOpen: 0.35 };
  const scale = 0.35 + Math.min(1, amplitude) * 0.75;
  const out: BlendMap = {};
  for (const [k, v] of Object.entries(base)) out[k] = Math.min(1, v * scale);
  return out;
}

export function visemeFromAmplitude(amplitude: number): BlendMap {
  const a = Math.max(0, Math.min(1, amplitude));
  return {
    jawOpen: a * 0.7,
    mouthFunnel: a * 0.15,
    mouthStretchLeft: a * 0.12,
    mouthStretchRight: a * 0.12,
  };
}
