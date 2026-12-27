export type Rankable = { title: string; artist: string; url: string; art?: string };
export const JUNK = [/remix/, /slowed|reverb/, /sped[ -]?up/, /nightcore/, /phonk/, /bootleg/, /mash[ -]?up/, /\bedit\b/, /instrumental/, /karaoke/];
export const normalize = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  .replace(/[([][^)\]]*\b(feat|ft|remaster(ed)?|explicit|clean)\b[^)\]]*[)\]]/g, ' ')
  .replace(/\s-\s.*\bremaster(ed)?\b.*$/, ' ').replace(/\b(feat|ft)\b.*$/, ' ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** "Artist - Title" → both fields; anything else → null. */
export function split(query: string) {
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(query.trim());
  return m ? { artist: normalize(m[1]), title: normalize(m[2]) } : null;
}
function score(t: Rankable, query: string, fields: boolean) {
  const q = normalize(query), title = normalize(t.title), artist = normalize(t.artist), pair = fields ? split(query) : null;
  let s = t.url ? 1000 : 0;
  if (pair) {
    s += artist === pair.artist ? 300 : artist.includes(pair.artist) ? 150 : 0;
    s += title === pair.title ? 300 : title.includes(pair.title) ? 150 : 0;
  } else {
    if (title === q || `${artist} ${title}` === q || `${title} ${artist}` === q) s += 400;
    else if (artist === q) s += 300;
    const words = q.split(' '), hay = `${artist} ${title}`;
    s += 100 * words.filter(w => hay.includes(w)).length / words.length;
  }
  s -= Math.min(t.title.length, 100) + 20 * (t.title.match(/[([|#]/g)?.length ?? 0);
  return s + (t.art ? 10 : 0);
}
export function rank<T extends Rankable>(tracks: T[], query: string, hideEdits: boolean, fields: boolean): T[] {
  const asked = query.toLowerCase();
  const blocked = hideEdits ? JUNK.filter(j => !j.test(asked)) : [];
  const sorted = tracks.filter(t => !blocked.some(j => j.test(`${t.title} ${t.artist}`.toLowerCase())))
    .map(t => ({ t, s: score(t, query, fields) })).sort((a, b) => b.s - a.s);
  const seen = new Set<string>();
  return sorted.map(x => x.t).filter(t => { const k = `${normalize(t.artist)}|${normalize(t.title)}`; return !seen.has(k) && !!seen.add(k); });
}
