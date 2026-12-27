// Shared Web Audio graph for Klang: 9-band EQ (Music only / Master),
// optional ReplayGain-like normalizer/limiter, and shared ambience bus.

export const EQ_FREQS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 16000] as const;
export const EQ_LABELS = ['60', '170', '310', '600', '1k', '3k', '6k', '12k', '16k'] as const;
export type EqScope = 'music' | 'master';
export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'night' | 'custom';
export type EqConfig = { preset: EqPresetId; gains: number[]; scope: EqScope };

export const EQ_PRESETS: Record<Exclude<EqPresetId, 'custom'>, { label: string; gains: number[] }> = {
  flat: { label: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { label: 'Bass Boost', gains: [6, 4.5, 2.5, 0.5, 0, 0, 0.5, 1, 1] },
  vocal: { label: 'Vocal', gains: [-2, -1.5, 0, 2, 4, 4.5, 2.5, 0.5, -1] },
  night: { label: 'Night / Ambience', gains: [2.5, 1.5, 0, -1, -1.5, -1, -1.5, -3, -4] },
};

export const defaultEq = (): EqConfig => ({
  preset: 'flat',
  gains: [...EQ_PRESETS.flat.gains],
  scope: 'music',
});

export function isFlatEq(gains: number[]) {
  return gains.every(g => Math.abs(g) < 0.05);
}

export function normalizeGains(raw?: number[]): number[] {
  if (!Array.isArray(raw) || raw.length !== EQ_FREQS.length) return [...EQ_PRESETS.flat.gains];
  return raw.map(v => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.min(12, Math.max(-12, Math.round(n * 2) / 2));
  });
}

let ac: AudioContext | undefined;
let musicIn: GainNode | undefined;
let ambienceMaster: GainNode | undefined;
let comp: DynamicsCompressorNode | undefined;
let makeup: GainNode | undefined;
let filters: BiquadFilterNode[] = [];
const sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

let currentScope: EqScope = 'music';
let currentNormalize = false;
let currentGains: number[] = [...EQ_PRESETS.flat.gains];

function reconnect() {
  if (!ac || !musicIn || !ambienceMaster || !comp || !makeup || !filters.length) return;
  musicIn.disconnect();
  ambienceMaster.disconnect();
  comp.disconnect();
  makeup.disconnect();
  for (const f of filters) f.disconnect();

  // Internal EQ serial chain
  for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1]);
  const eqFirst = filters[0];
  const eqLast = filters[filters.length - 1];

  const eqActive = !isFlatEq(currentGains);

  if (currentScope === 'music') {
    // Ambience bypasses EQ & compressor
    ambienceMaster.connect(ac.destination);

    if (eqActive && currentNormalize) {
      musicIn.connect(eqFirst);
      eqLast.connect(comp);
      comp.connect(makeup);
      makeup.connect(ac.destination);
    } else if (eqActive) {
      musicIn.connect(eqFirst);
      eqLast.connect(ac.destination);
    } else if (currentNormalize) {
      musicIn.connect(comp);
      comp.connect(makeup);
      makeup.connect(ac.destination);
    } else {
      musicIn.connect(ac.destination);
    }
  } else {
    // Master scope: Music + Ambience pass through the shared EQ
    if (currentNormalize) {
      musicIn.connect(comp);
      comp.connect(makeup);
      if (eqActive) {
        makeup.connect(eqFirst);
        ambienceMaster.connect(eqFirst);
        eqLast.connect(ac.destination);
      } else {
        makeup.connect(ac.destination);
        ambienceMaster.connect(ac.destination);
      }
    } else {
      if (eqActive) {
        musicIn.connect(eqFirst);
        ambienceMaster.connect(eqFirst);
        eqLast.connect(ac.destination);
      } else {
        musicIn.connect(ac.destination);
        ambienceMaster.connect(ac.destination);
      }
    }
  }
}

export function ensureAudio() {
  if (!ac) {
    ac = new AudioContext();
    musicIn = ac.createGain();
    musicIn.gain.value = 1;

    ambienceMaster = ac.createGain();
    ambienceMaster.gain.value = 0.8;

    // Gentle ReplayGain-like dynamics limiter / leveler
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.008;
    comp.release.value = 0.18;

    makeup = ac.createGain();
    makeup.gain.value = 1.32; // ~+2.4 dB gentle makeup

    filters = EQ_FREQS.map((freq, i) => {
      const f = ac!.createBiquadFilter();
      f.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
      f.frequency.value = freq;
      f.Q.value = i === 0 || i === EQ_FREQS.length - 1 ? 0.7 : 1.1;
      f.gain.value = currentGains[i] ?? 0;
      return f;
    });

    reconnect();
  }
  void ac.resume().catch(() => {});
  return { ac, musicIn: musicIn!, ambienceMaster: ambienceMaster! };
}

export function attachDeck(el: HTMLAudioElement) {
  if (sources.has(el)) {
    void ac?.resume().catch(() => {});
    return;
  }
  try {
    const { ac: ctx, musicIn: bus } = ensureAudio();
    const src = ctx.createMediaElementSource(el);
    src.connect(bus);
    sources.set(el, src);
  } catch {
    // Already attached or unsupported: leave element on native output
  }
}

export function resumeAudio() {
  if (ac && ac.state === 'suspended') void ac.resume().catch(() => {});
}

export function applyEqGains(gains: number[]) {
  const wasFlat = isFlatEq(currentGains);
  currentGains = normalizeGains(gains);
  const nowFlat = isFlatEq(currentGains);
  if (!ac || !filters.length) return;
  const t = ac.currentTime;
  filters.forEach((f, i) => {
    f.gain.cancelScheduledValues(t);
    f.gain.setTargetAtTime(currentGains[i] ?? 0, t, 0.015);
  });
  // Only rewire the graph when crossing between Flat (bypass) and active EQ
  if (wasFlat !== nowFlat) reconnect();
}

/** Briefly gates the music bus during a hard track switch without affecting ambience layers. */
export function gateMusicSwitch() {
  if (!ac || !musicIn) return;
  const t = ac.currentTime;
  musicIn.gain.cancelScheduledValues(t);
  musicIn.gain.setValueAtTime(0, t);
  musicIn.gain.linearRampToValueAtTime(1, t + 0.035);
}

export function applyEqScope(scope: EqScope) {
  if (currentScope === scope) return;
  currentScope = scope;
  reconnect();
}

export function applyNormalize(enabled: boolean) {
  if (currentNormalize === enabled) return;
  currentNormalize = enabled;
  reconnect();
}
