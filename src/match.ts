import { JUNK, normalize } from './rank';
export type Wanted = { title: string; artist: string; duration?: number; url?: string };
export type Candidate = { title: string; artist: string; raw: string; channel: string; duration: number; url: string; art?: string };
/** Returns the cleanest upload of the song, or nothing: a miss is better than the wrong track. */
export function pickMatch(want: Wanted, found: Candidate[]) {
  const original = `${want.artist} ${want.title}`.toLowerCase();
  const banned = [...JUNK, /\blive\b/, /\bcover\b/].filter(j => !j.test(original));
  const words = normalize(want.title.replace(/[([].*?[)\]]|\s-\s.*$/g, '')).split(' ');
  const artist = normalize(want.artist.split(/,|&/)[0]);
  const score = (c: Candidate) => (/ - Topic$/.test(c.channel) ? 50 : 0) + (/official audio/i.test(c.raw) ? 40 : 0)
    + (normalize(c.channel.replace(/ - Topic$/, '')) === artist ? 20 : 0) - (want.duration ? Math.abs(c.duration - want.duration) : 0);
  return found.filter(c => {
    const hay = normalize(`${c.raw} ${c.channel}`);
    return !banned.some(j => j.test(c.raw.toLowerCase())) && words.every(w => hay.includes(w)) && hay.includes(artist)
      && (!want.duration || Math.abs(c.duration - want.duration) <= 30);
  }).sort((a, b) => score(b) - score(a))[0];
}
