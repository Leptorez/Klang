// Pluggable stream resolver. It only streams for playback: nothing is saved, and DRM is never touched.
import { app } from 'electron';
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import { Readable } from 'stream';

export type Stream = { url: string; headers: Record<string, string>; duration?: number; expires: number };
export interface Resolver { search(query: string): Promise<object[]>; resolve(page: string): Promise<Stream> }

function find(tool: 'yt-dlp' | 'ffmpeg'): string | undefined {
  const exe = process.platform === 'win32' ? `${tool}.exe` : tool;
  const dirs = [path.join(app.getPath('userData'), 'bin'), path.join(process.resourcesPath, 'bin'), ...(process.env.PATH ?? '').split(path.delimiter)];
  return dirs.map(d => path.join(d, exe)).find(f => fs.existsSync(f));
}
export const status = () => ({ ytdlp: !!find('yt-dlp'), ffmpeg: !!find('ffmpeg') });

function friendly(stderr: string) {
  if (/not (made this video )?available in your country|geo.?restrict|blocked it in your/i.test(stderr)) return 'This track is region-locked.';
  if (/private|unavailable|removed|does not exist|404/i.test(stderr)) return 'This track is unavailable.';
  if (/sign in|age|confirm you.re not a bot/i.test(stderr)) return 'The service requires a sign-in for this track.';
  if (/drm/i.test(stderr)) return 'This track is DRM-protected and cannot be played here.';
  return 'Could not load the stream. Update yt-dlp and try again.';
}
function run(args: string[]): Promise<any> {
  const bin = find('yt-dlp');
  if (!bin) return Promise.reject(new Error('yt-dlp is not installed. See Settings.'));
  const ffmpeg = find('ffmpeg');
  return new Promise((ok, fail) => execFile(bin, ['-J', '--no-warnings', ...(ffmpeg ? ['--ffmpeg-location', ffmpeg] : []), ...args],
    { maxBuffer: 20e6, timeout: 45000, windowsHide: true }, (err, out, stderr) => {
      if (err) return fail(new Error(friendly(stderr)));
      try { ok(JSON.parse(out)); } catch { fail(new Error('yt-dlp returned an unreadable answer.')); }
    }));
}
export const ytdlp: Resolver = {
  async search(query) {
    const d = await run(['--flat-playlist', '--', `ytsearch30:${query}`]);
    return d.entries.filter((x: any) => x.duration).map((x: any) => {
      const clean = String(x.title).replace(/\s*[([][^)\]]*(official|lyrics?|visuali[sz]er|4k|hd)[^)\]]*[)\]]/gi, '');
      const pair = /^(.+?)\s+[-–—]\s+(.+)$/.exec(clean);
      return { title: pair ? pair[2] : clean, artist: pair ? pair[1] : String(x.channel ?? x.uploader ?? 'YouTube').replace(/ - Topic$/, ''),
        raw: String(x.title), channel: String(x.channel ?? x.uploader ?? ''), duration: x.duration, art: x.thumbnails?.[0]?.url, url: `https://www.youtube.com/watch?v=${x.id}`, kind: 'stream' };
    });
  },
  async resolve(page) {
    const d = await run(['--no-playlist', '-f', 'bestaudio[protocol^=http][ext=m4a]/bestaudio[protocol^=http]', '--', page]);
    return { url: d.url, headers: d.http_headers ?? {}, duration: d.duration, expires: Date.now() + 30 * 60000 };
  },
};

const cache = new Map<string, Stream>();
const ALLOWED = ['youtube.com', 'www.youtube.com', 'music.youtube.com', 'youtu.be', 'soundcloud.com'];
/** Returns a local address the renderer can play. */
export async function prepare(page: string, resolver: Resolver = ytdlp) {
  if (!ALLOWED.includes(new URL(page).hostname)) throw new Error('Only YouTube and SoundCloud links can be streamed.');
  let s = cache.get(page);
  if (!s || s.expires < Date.now()) cache.set(page, s = await resolver.resolve(page));
  return `/stream?u=${encodeURIComponent(page)}`;
}
export async function proxy(page: string, req: http.IncomingMessage, res: http.ServerResponse) {
  const s = cache.get(page);
  if (!s) { res.writeHead(404).end(); return; }
  const abort = new AbortController(); res.on('close', () => abort.abort());
  try {
    const r = await fetch(s.url, { headers: { ...s.headers, ...(req.headers.range && { Range: req.headers.range }) }, signal: abort.signal });
    if (!r.ok || !r.body) { cache.delete(page); res.writeHead(502).end(); return; }
    const pass = ['content-type', 'content-length', 'content-range', 'accept-ranges'].flatMap(h => r.headers.has(h) ? [[h, r.headers.get(h)!]] : []);
    res.writeHead(r.status, Object.fromEntries(pass));
    Readable.fromWeb(r.body as any).on('error', () => res.destroy()).pipe(res);
  } catch { res.destroy(); }
}
