import { app, BrowserWindow, dialog, globalShortcut, ipcMain, nativeTheme, safeStorage, shell } from 'electron';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import { prepare, proxy, status, ytdlp } from './resolver';
import { spotifyTracks } from './spotify';
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling'); // media keys are handled here
// Rename visible app identity to Klang while keeping userData pinned to %APPDATA%\soundroom
// so Soundroom 4.0.0 upgrades preserve config.json, files.json, Local Storage, ambience, keys.json, and bin/.
app.setName('Klang');
app.setAppUserModelId('app.klang.player');
app.setPath('userData', path.join(app.getPath('appData'), 'soundroom'));

const PORT = 47831; // fixed, so the saved library survives restarts
const HOST = `127.0.0.1:${PORT}`;
const data = (f: string) => path.join(app.getPath('userData'), f);
const read = <T>(f: string, fallback: T): T => { try { return JSON.parse(fs.readFileSync(data(f), 'utf8')); } catch { return fallback; } };
const write = (f: string, v: unknown) => fs.writeFileSync(data(f), JSON.stringify(v));
type Keys = Partial<Record<'YOUTUBE_KEY' | 'SPOTIFY_ID' | 'SPOTIFY_SECRET' | 'SOUNDCLOUD_ID' | 'SOUNDCLOUD_SECRET', string>>;

function keys(): Keys {
  const env: Record<string, string> = {};
  for (const file of [data('.env'), path.join(process.cwd(), '.env')])
    try { for (const m of fs.readFileSync(file, 'utf8').matchAll(/^(\w+)=(.+)$/gm)) env[m[1]] = m[2].trim(); } catch { /* optional */ }
  const saved = read<{ enc?: string }>('keys.json', {});
  try { if (saved.enc) Object.assign(env, JSON.parse(safeStorage.decryptString(Buffer.from(saved.enc, 'base64')))); } catch { /* unreadable: ignore */ }
  return env;
}
async function json(url: string, init?: RequestInit): Promise<any> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
async function token(url: string, id?: string, secret?: string): Promise<string> {
  if (!id || !secret) throw new Error('Add this service’s keys in Settings.');
  const t = await json(url, { method: 'POST', body: new URLSearchParams({ grant_type: 'client_credentials' }),
    headers: { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64') } });
  return t.access_token;
}
const q = (o: Record<string, string | number>) => new URLSearchParams(o as Record<string, string>).toString();

async function search(source: string, term: string) {
  const k = keys();
  if (source === 'youtube' && status().ytdlp) return ytdlp.search(term);
  if (source === 'preview') {
    try {
      const d = await json('https://itunes.apple.com/search?' + q({ term, media: 'music', entity: 'song', limit: 50 }));
      const hits = d.results.map((x: any) => ({ title: x.trackName, artist: x.artistName, album: x.collectionName, duration: x.trackTimeMillis / 1000, art: x.artworkUrl100?.replace('100x100', '600x600'), url: x.previewUrl ?? '', page: x.trackViewUrl, kind: 'preview' }));
      if (hits.some((h: any) => h.url)) return hits;
    } catch { /* fall through to Deezer */ }
    const d = await json('https://api.deezer.com/search?' + q({ q: term, limit: 50 }));
    return d.data.map((x: any) => ({ title: x.title, artist: x.artist.name, album: x.album.title, duration: x.duration, art: x.album.cover_medium, url: x.preview ?? '', page: x.link, kind: 'preview' }));
  }
  if (source === 'youtube') {
    if (!k.YOUTUBE_KEY) throw new Error('Add a YouTube API key in Settings.');
    const d = await json('https://www.googleapis.com/youtube/v3/search?' + q({ part: 'snippet', type: 'video', videoCategoryId: '10', videoEmbeddable: 'true', maxResults: 10, q: term, key: k.YOUTUBE_KEY }));
    return d.items.map((x: any) => ({ title: x.snippet.title.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'), artist: x.snippet.channelTitle, art: x.snippet.thumbnails.default.url, url: `https://music.youtube.com/watch?v=${x.id.videoId}`, kind: 'link' }));
  }
  if (source === 'spotify') {
    const t = await token('https://accounts.spotify.com/api/token', k.SPOTIFY_ID, k.SPOTIFY_SECRET);
    const d = await json('https://api.spotify.com/v1/search?' + q({ q: term, type: 'track', limit: 10 }), { headers: { Authorization: `Bearer ${t}` } });
    return d.tracks.items.map((x: any) => ({ title: x.name, artist: x.artists[0].name, album: x.album.name, duration: x.duration_ms / 1000, art: x.album.images[0]?.url, url: x.external_urls.spotify, kind: 'link' }));
  }
  const t = await token('https://secure.soundcloud.com/oauth/token', k.SOUNDCLOUD_ID, k.SOUNDCLOUD_SECRET);
  const d = await json('https://api.soundcloud.com/tracks?' + q({ q: term, access: 'playable', limit: 10 }), { headers: { Authorization: `OAuth ${t}` } });
  return (d.collection ?? d).map((x: any) => ({ title: x.title, artist: x.user.username, duration: x.duration / 1000, art: x.artwork_url, url: x.permalink_url, kind: 'link' }));
}

const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.flac': 'audio/flac', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const CHANNELS = ['rain', 'storm', 'train', 'park', 'ocean', 'fireplace'];
const EXT = ['mp3', 'ogg', 'wav'];
function ambienceFile(n: string): string | undefined {
  if (!CHANNELS.includes(n)) return;
  const bundled = app.isPackaged ? path.join(process.resourcesPath, 'ambience') : path.join(app.getAppPath(), 'assets/ambience');
  for (const dir of [data('ambience'), bundled]) for (const e of EXT) { const f = path.join(dir, `${n}.${e}`); if (fs.existsSync(f)) return f; }
}
async function metadata(file: string, skipCovers: boolean) {
  try { const { parseFile } = await import('music-metadata'); return await parseFile(file, { duration: true, skipCovers }); }
  catch { return undefined; } // unreadable tags: the file name is used instead
}
function serve(req: http.IncomingMessage, res: http.ServerResponse) {
  if (req.headers.host !== HOST) { res.writeHead(403).end(); return; }
  const u = new URL(req.url ?? '/', `http://${HOST}`);
  const root = path.join(__dirname, '../dist');
  if (u.pathname === '/stream') { void proxy(u.searchParams.get('u') ?? '', req, res); return; }
  if (u.pathname === '/cover') {
    const f = read<string[]>('files.json', [])[Number(u.searchParams.get('i'))];
    void metadata(f, false).then(m => { const p = m?.common.picture?.[0]; if (!p) res.writeHead(404).end(); else res.writeHead(200, { 'Content-Type': p.format }).end(Buffer.from(p.data)); });
    return;
  }
  const file = u.pathname === '/ambience' ? ambienceFile(u.searchParams.get('n') ?? '') : u.pathname === '/media' ? read<string[]>('files.json', [])[Number(u.searchParams.get('i'))]
    : path.join(root, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname));
  if (!file || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  const size = fs.statSync(file).size;
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
  const start = range ? Number(range[1]) : 0, end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) { res.writeHead(416).end(); return; }
  res.writeHead(range ? 206 : 200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }) });
  fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

ipcMain.handle('spotifyTracks', (_e, link: string) => spotifyTracks(link));
ipcMain.handle('getConfig', () => read('config.json', {}));
ipcMain.handle('setConfig', (_e, patch: object) => write('config.json', { ...read('config.json', {}), ...patch }));
/** Returns the media keys another program already holds. */
ipcMain.handle('globalKeys', (_e, enabled: boolean) => {
  globalShortcut.unregisterAll();
  if (!enabled) return [];
  return ([['MediaPlayPause', 'toggle'], ['MediaNextTrack', 'next'], ['MediaPreviousTrack', 'prev']] as const)
    .filter(([key, id]) => !globalShortcut.register(key, () => BrowserWindow.getAllWindows()[0]?.webContents.send('shortcut', id))).map(([key]) => key);
});
ipcMain.handle('tools', () => status());
ipcMain.handle('resolve', (_e, page: string) => prepare(page));
ipcMain.handle('search', (_e, source: string, term: string) => search(source, term));
ipcMain.handle('title', async (_e, url: string) => {
  const host = new URL(url).hostname;
  const base = host.includes('spotify') ? 'https://open.spotify.com/oembed' : host.includes('soundcloud') ? 'https://soundcloud.com/oembed' : 'https://www.youtube.com/oembed';
  const d = await json(base + '?' + q({ format: 'json', url: url.replace('music.youtube', 'www.youtube') }));
  return { title: d.title, artist: d.author_name, art: d.thumbnail_url };
});
ipcMain.handle('files', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Audio', extensions: ['mp3', 'flac', 'wav', 'ogg', 'm4a'] }] });
  const all = read<string[]>('files.json', []);
  const picked = await Promise.all(r.filePaths.map(async p => {
    if (!all.includes(p)) all.push(p);
    const i = all.indexOf(p), m = await metadata(p, false), c = m?.common;
    return { title: c?.title ?? path.parse(p).name, artist: c?.artist ?? 'Local file', album: c?.album, duration: m?.format.duration,
      art: c?.picture?.length ? `/cover?i=${i}` : undefined, url: `/media?i=${i}`, kind: 'file' };
  }));
  write('files.json', all);
  return picked;
});
ipcMain.handle('ambience', () => CHANNELS.filter(ambienceFile));
ipcMain.handle('setAmbience', async (_e, n: string, dropped?: string) => {
  if (!CHANNELS.includes(n)) return false;
  const src = dropped || (await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Audio', extensions: EXT }] })).filePaths[0];
  if (!src) return false;
  const ext = path.extname(src).slice(1).toLowerCase();
  if (!EXT.includes(ext)) throw new Error('Choose an MP3, OGG or WAV file.');
  const dir = data('ambience'), tmp = path.join(dir, `${n}.tmp`);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(src, tmp);
  for (const e of EXT) fs.rmSync(path.join(dir, `${n}.${e}`), { force: true });
  fs.renameSync(tmp, path.join(dir, `${n}.${ext}`));
  return true;
});
ipcMain.handle('keys', () => Object.entries(keys()).filter(([, v]) => v).map(([k]) => k)); // names only, never values
ipcMain.handle('saveKeys', (_e, next: Keys) => {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows encryption is unavailable.');
  const filled = Object.fromEntries(Object.entries(next).filter(([, v]) => v?.trim()));
  write('keys.json', { enc: safeStorage.encryptString(JSON.stringify({ ...keys(), ...filled })).toString('base64') });
});
ipcMain.handle('open', (_e, url: string) => { if (url.startsWith('https://')) return shell.openExternal(url); });

let mainWin: BrowserWindow | null = null;
let isMiniMode = false;
let savedBounds: Electron.Rectangle | null = null;

ipcMain.handle('getMiniMode', () => isMiniMode);
ipcMain.handle('setMiniMode', (_e, on: boolean) => {
  const win = mainWin ?? BrowserWindow.getAllWindows()[0];
  if (!win) return false;
  if (on === isMiniMode) return isMiniMode;
  if (on) {
    savedBounds = win.getNormalBounds();
    isMiniMode = true;
    win.setAlwaysOnTop(true, 'floating');
    win.setMinimumSize(320, 118);
    win.setSize(380, 134, true);
  } else {
    isMiniMode = false;
    win.setAlwaysOnTop(false);
    win.setMinimumSize(920, 620);
    if (savedBounds) win.setBounds(savedBounds, true);
    else win.setSize(1280, 800, true);
  }
  return isMiniMode;
});

function createWindow() {
  nativeTheme.themeSource = 'dark';
  const winIcon = [path.join(path.dirname(app.getPath('exe')), 'klang.ico'), path.join(app.getAppPath(), 'installer/klang.ico')].find(p => fs.existsSync(p));
  const win = new BrowserWindow({ width: 1280, height: 800, minWidth: 920, minHeight: 620, title: 'Klang', backgroundColor: '#0d0f0e', autoHideMenuBar: true, ...(winIcon ? { icon: winIcon } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true } });
  mainWin = win;
  win.on('closed', () => { mainWin = null; isMiniMode = false; });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadURL(`http://${HOST}/`);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => BrowserWindow.getAllWindows()[0]?.focus());
  app.whenReady().then(() => http.createServer(serve)
    .on('error', e => { dialog.showErrorBox('Klang could not start', e.message); app.quit(); })
    .listen(PORT, '127.0.0.1', createWindow));
  app.on('window-all-closed', () => app.quit());
}
