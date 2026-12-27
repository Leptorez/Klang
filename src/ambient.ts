// Loops real recordings. Routed through the shared Web Audio engine so
// Master EQ applies cleanly to both music and ambience layers.
import { ensureAudio } from './audioEngine';

type Channel = { gain: GainNode; source?: AudioBufferSourceNode; volume: number };
const live = new Map<string, Channel>();

function fade(ac: AudioContext, g: GainNode, to: number, seconds = 0.4) {
  const t = ac.currentTime;
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(g.gain.value, t);
  g.gain.linearRampToValueAtTime(to, t + seconds);
}

/** Blends the end of the recording into its start so the loop point cannot be heard. */
function loopable(ac: AudioContext, b: AudioBuffer) {
  const n = Math.min(Math.floor(b.sampleRate * 2), Math.floor(b.length / 4));
  const out = ac.createBuffer(b.numberOfChannels, b.length - n, b.sampleRate);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const from = b.getChannelData(c), to = out.getChannelData(c);
    to.set(from.subarray(0, out.length));
    for (let i = 0; i < n; i++) {
      const x = (i / n) * Math.PI / 2;
      to[i] = from[i] * Math.sin(x) + from[out.length + i] * Math.cos(x);
    }
  }
  return out;
}

export function stop(name: string) {
  const c = live.get(name); if (!c) return;
  live.delete(name);
  const { ac } = ensureAudio();
  fade(ac, c.gain, 0);
  setTimeout(() => { c.source?.stop(); c.gain.disconnect(); }, 450);
}

export async function setSound(name: string, volume: number) {
  const { ac, ambienceMaster } = ensureAudio();
  const cur = live.get(name);
  if (cur) { cur.volume = volume; if (cur.source) fade(ac, cur.gain, volume, 0.15); return; }
  const channel: Channel = { gain: ac.createGain(), volume };
  channel.gain.gain.value = 0;
  channel.gain.connect(ambienceMaster);
  live.set(name, channel);
  try {
    const r = await fetch(`/ambience?n=${name}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('No audio file for this sound yet.');
    const buffer = loopable(ac, await ac.decodeAudioData(await r.arrayBuffer()));
    if (live.get(name) !== channel) return;
    channel.source = ac.createBufferSource();
    channel.source.buffer = buffer;
    channel.source.loop = true;
    channel.source.connect(channel.gain);
    channel.source.start();
    fade(ac, channel.gain, channel.volume);
  } catch (e) { if (live.get(name) === channel) stop(name); throw e; }
}

export const setMaster = (v: number) => {
  const { ac, ambienceMaster } = ensureAudio();
  fade(ac, ambienceMaster, v, 0.3);
};
