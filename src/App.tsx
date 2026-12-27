import { CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUpToLine, Check, ChevronDown, Clock, CloudLightning, CloudRain, ExternalLink, Flame,
  Heart, Info, Keyboard, KeyRound, Library, Link2, ListMusic, ListPlus, Loader2, Maximize2, Minimize2,
  Moon, MoreHorizontal, Music, PanelRight, Pause, Play, Plus, RotateCcw, RotateCw, Search,
  Settings, SkipBack, SkipForward, SlidersHorizontal, Trash2, TrainFront, Trees, Volume2,
  VolumeX, Waves, Wrench, X,
} from 'lucide-react';
import { setMaster, setSound, stop } from './ambient';
import {
  applyEqGains, applyEqScope, applyNormalize, attachDeck, defaultEq, EQ_LABELS,
  EQ_PRESETS, EqConfig, EqPresetId, EqScope, gateMusicSwitch, isFlatEq, normalizeGains, resumeAudio,
} from './audioEngine';
import { rank, split } from './rank';
import { pickMatch, Wanted, Candidate } from './match';
import { ACTIONS, Bindings, combo, defaults, owner, typing } from './shortcuts';
import './index.css';

type Track = { title: string; artist: string; url: string; kind: 'preview' | 'file' | 'link' | 'stream'; album?: string; duration?: number; art?: string; page?: string };
type StoredConfig = { bindings?: Bindings; globalMedia?: boolean; levels?: Record<string, number>; master?: number; eq?: Partial<EqConfig>; normalize?: boolean };
type Api = {
  search(s: string, q: string): Promise<Track[]>;
  title(u: string): Promise<{ title: string; artist?: string; art?: string }>;
  pickFiles(): Promise<Track[]>;
  keys(): Promise<string[]>;
  saveKeys(k: Record<string, string>): Promise<void>;
  open(u: string): Promise<void>;
  ambience(): Promise<string[]>;
  setAmbience(n: string, path?: string): Promise<boolean>;
  pathFor(f: File): string;
  spotifyTracks(u: string): Promise<{ name: string; list: boolean; tracks: Wanted[] }>;
  getConfig(): Promise<StoredConfig>;
  setConfig(c: object): Promise<void>;
  globalKeys(on: boolean): Promise<string[]>;
  onShortcut(run: (id: string) => void): () => void;
  tools(): Promise<{ ytdlp: boolean; ffmpeg: boolean }>;
  resolve(page: string): Promise<string>;
  setMiniMode(on: boolean): Promise<boolean>;
  getMiniMode(): Promise<boolean>;
};
declare global { interface Window { api: Api } }

const APP_VERSION = '4.0.0';
const KEYS = ['YOUTUBE_KEY', 'SPOTIFY_ID', 'SPOTIFY_SECRET', 'SOUNDCLOUD_ID', 'SOUNDCLOUD_SECRET'];
const source_ = (t: Track) => t.kind === 'stream' ? window.api.resolve(t.url) : Promise.resolve(t.url);
const SERVICES = [['spotify', 'Spotify', ['SPOTIFY_ID', 'SPOTIFY_SECRET']], ['youtube', 'YouTube Music', ['YOUTUBE_KEY']], ['soundcloud', 'SoundCloud', ['SOUNDCLOUD_ID', 'SOUNDCLOUD_SECRET']]] as const;
const AMBIENCE = [['rain', 'Rain', CloudRain], ['storm', 'Storm', CloudLightning], ['train', 'Train on rails', TrainFront], ['park', 'Park with birds', Trees], ['ocean', 'Ocean', Waves], ['fireplace', 'Fireplace', Flame]] as const;
const NAV = [['Search', Search], ['Library', Library], ['Ambience', CloudRain], ['Playlists', ListMusic], ['Settings', Settings]] as const;
const load = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return d; } };
const time = (s?: number) => s && Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '–:––';
const formatCountdown = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const message = (e: unknown) => e instanceof Error ? e.message.replace(/^Error invoking.*?Error: /, '') : String(e);
const fillStyle = (val: number, max: number): CSSProperties => ({ '--fill': `${max > 0 ? Math.min(100, Math.max(0, (val / max) * 100)) : 0}%` } as CSSProperties);

const KlangMark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0 drop-shadow-sm">
    <rect width="32" height="32" rx="8" fill="#1db954" />
    <rect x="6.5" y="12" width="2.6" height="8" rx="1.3" fill="#0b100c" />
    <rect x="10.6" y="8.5" width="2.6" height="15" rx="1.3" fill="#0b100c" />
    <rect x="14.7" y="6" width="2.6" height="20" rx="1.3" fill="#0b100c" />
    <rect x="18.8" y="9.5" width="2.6" height="13" rx="1.3" fill="#0b100c" />
    <rect x="22.9" y="12.5" width="2.6" height="7" rx="1.3" fill="#0b100c" />
  </svg>
);

const EqBars = ({ active, bars = 5 }: { active: boolean; bars?: 3 | 5 }) => (
  <span className={`eq ${active ? 'active' : ''}`} aria-hidden="true">
    {Array.from({ length: bars }).map((_, i) => <span key={i} />)}
  </span>
);

const Art = ({ src, size, className = '' }: { src?: string; size: string; className?: string }) =>
  src
    ? <img src={src} alt="" className={`${size} shrink-0 rounded-lg border border-white/10 object-cover ${className}`} />
    : <div className={`${size} grid shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-[#1e2321] text-[#76807b] ${className}`}><Music size={18} /></div>;

function embed(url: string) {
  const u = new URL(url), h = u.hostname.replace('www.', '');
  if (h === 'open.spotify.com') { const m = u.pathname.match(/(track|album|playlist|episode)\/(\w+)/); return m && `https://open.spotify.com/embed/${m[1]}/${m[2]}`; }
  if (h === 'soundcloud.com') return 'https://w.soundcloud.com/player/?auto_play=true&url=' + encodeURIComponent(u.href);
  if (!['youtube.com', 'music.youtube.com', 'youtu.be'].includes(h)) return null;
  const v = h === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v'), l = u.searchParams.get('list');
  return v || l ? `https://www.youtube.com/embed/${encodeURIComponent(v ?? 'videoseries')}?autoplay=1${l ? '&list=' + encodeURIComponent(l) : ''}` : null;
}

function App() {
  const first = useRef<HTMLAudioElement>(null), second = useRef<HTMLAudioElement>(null), active = useRef(0);
  const deck = useCallback((i = active.current) => (i ? second : first).current, []);
  const [seconds, setSeconds] = useState<Record<string, number>>({});
  const probed = useRef(new Set<string>());
  const [hideEdits, setHideEdits] = useState(() => load('hideEdits', true));
  const [fields, setFields] = useState(() => load('fields', true));
  const [searchHistory, setSearchHistory] = useState<string[]>(() => load('searchHistory', []));
  const [showHistory, setShowHistory] = useState(false);
  const [asked, setAsked] = useState('');
  const [view, setView] = useState('Search');
  const [queue, setQueue] = useState<Track[]>([]);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [pendingPause, setPendingPause] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [library, setLibrary] = useState<Track[]>(() => load('library', []));
  const [lists, setLists] = useState<Record<string, Track[]>>(() => load('lists', {}));
  const [term, setTerm] = useState('');
  const [source, setSource] = useState('preview');
  const [results, setResults] = useState<Track[]>([]);
  const [status, setStatus] = useState('');
  const [streamErrors, setStreamErrors] = useState<Record<string, string>>({});
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [panel, setPanel] = useState(true);
  const [showQueue, setShowQueue] = useState(true);
  const [menu, setMenu] = useState('');
  const [queueMenu, setQueueMenu] = useState<number | null>(null);
  const [bindings, setBindings] = useState<Bindings>(defaults);
  const [globalMedia, setGlobalMedia] = useState(true);
  const [taken, setTaken] = useState<string[]>([]);
  const [recording, setRecording] = useState<{ id: string; i: number }>();
  const [warning, setWarning] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [ambientMuted, setAmbientMuted] = useState(false);
  const [options, setOptions] = useState('');
  const [progress, setProgress] = useState('');
  const [missed, setMissed] = useState<Wanted[]>([]);

  // EQ & Normalizer state (persisted in %APPDATA%\soundroom\config.json)
  const [eq, setEq] = useState<EqConfig>(defaultEq);
  const [normalize, setNormalize] = useState(false);

  // Popovers & Sleep Timer & Mini-Player
  const [ambPopover, setAmbPopover] = useState(false);
  const [eqPopover, setEqPopover] = useState(false);
  const [sleepPopover, setSleepPopover] = useState(false);
  const [sleepEnd, setSleepEnd] = useState<number | null>(null);
  const [sleepLeft, setSleepLeft] = useState(0);
  const [miniMode, setMiniMode] = useState(false);
  const [hoverSeek, setHoverSeek] = useState<{ ratio: number; pct: number } | null>(null);

  const job = useRef(0), main = useRef<HTMLElement>(null), search = useRef<HTMLInputElement>(null), scrolls = useRef<Record<string, number>>({});
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const ambPopoverRef = useRef<HTMLDivElement>(null);
  const eqPopoverRef = useRef<HTMLDivElement>(null);
  const sleepPopoverRef = useRef<HTMLDivElement>(null);
  const handle = useRef<(id: string) => void>(() => {});
  const [have, setHave] = useState<string[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<string[]>([]);
  const [mix, setMix] = useState<Record<string, { volume: number; on: boolean }>>({});
  const [master, setMasterVolume] = useState(0.8);
  const request = useRef(0);
  const playReq = useRef(0);
  const preloadReq = useRef(0);
  const loadingUrlRef = useRef<string | null>(null);
  const wantPlayRef = useRef(true);
  const current = useRef<Track | undefined>(undefined);
  const [tools, setTools] = useState({ ytdlp: false, ffmpeg: false });
  const now: Track | undefined = queue[pos];
  const nowUrl = now?.url ?? '';
  const nowKind = now?.kind ?? '';
  const frame = now?.kind === 'link' ? embed(now.url) : null;
  const services = [...(tools.ytdlp ? [['youtube', 'YouTube (full tracks)'] as const] : []), ...SERVICES.filter(([k, , needs]) => !(k === 'youtube' && tools.ytdlp) && needs.every(n => have.includes(n)))];
  const activeAmbience = AMBIENCE.filter(([id]) => mix[id]?.on);
  const isNowSaved = !!now?.url && library.some(x => x.url === now.url);
  const eqActive = !isFlatEq(eq.gains);
  const nowError = now?.url ? streamErrors[now.url] : undefined;

  const hardStopDeck = useCallback((el: HTMLAudioElement | null) => {
    if (!el) return;
    el.pause();
    el.removeAttribute('src');
    delete el.dataset.url;
    try { el.load(); } catch { /* ignore */ }
  }, []);

  const syncPlaying = useCallback(() => {
    if (loadingUrlRef.current) {
      setPlaying(false);
      return;
    }
    const a = deck();
    const cur = current.current;
    setPlaying(!!(a && cur && cur.kind !== 'link' && a.dataset.url === cur.url && !!a.getAttribute('src') && !a.paused && !a.ended));
  }, [deck]);

  // Attach both <audio> decks to the shared Web Audio graph once on mount
  useEffect(() => {
    if (first.current) attachDeck(first.current);
    if (second.current) attachDeck(second.current);
  }, []);

  // Sync EQ & normalizer settings into the Web Audio engine
  useEffect(() => { applyEqGains(eq.gains); }, [eq.gains]);
  useEffect(() => { applyEqScope(eq.scope); }, [eq.scope]);
  useEffect(() => { applyNormalize(normalize); }, [normalize]);

  useEffect(() => {
    window.api.keys().then(setHave).catch(() => {});
    window.api.ambience().then(setFiles).catch(() => {});
    window.api.tools().then(t => { setTools(t); if (t.ytdlp) setSource('youtube'); }).catch(() => {});
    window.api.getMiniMode?.().then(setMiniMode).catch(() => {});
  }, []);

  useEffect(() => localStorage.setItem('library', JSON.stringify(library)), [library]);
  useEffect(() => localStorage.setItem('lists', JSON.stringify(lists)), [lists]);
  useEffect(() => localStorage.setItem('hideEdits', String(hideEdits)), [hideEdits]);
  useEffect(() => localStorage.setItem('fields', String(fields)), [fields]);
  useEffect(() => localStorage.setItem('searchHistory', JSON.stringify(searchHistory)), [searchHistory]);
  useEffect(() => { for (const a of [deck(0), deck(1)]) if (a) { a.volume = volume; a.muted = muted; } }, [volume, muted, deck]);

  // Dismiss open popovers/menus/history on outside click or Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menu && !(target instanceof Element && target.closest('[data-row-menu]'))) setMenu('');
      if (queueMenu !== null && !(target instanceof Element && target.closest('[data-queue-menu]'))) setQueueMenu(null);
      if (ambPopover && ambPopoverRef.current && !ambPopoverRef.current.contains(target)) setAmbPopover(false);
      if (eqPopover && eqPopoverRef.current && !eqPopoverRef.current.contains(target)) setEqPopover(false);
      if (sleepPopover && sleepPopoverRef.current && !sleepPopoverRef.current.contains(target)) setSleepPopover(false);
      if (showHistory && searchBoxRef.current && !searchBoxRef.current.contains(target)) setShowHistory(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !recording) {
        setMenu('');
        setQueueMenu(null);
        setAmbPopover(false);
        setEqPopover(false);
        setSleepPopover(false);
        setShowHistory(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [menu, queueMenu, ambPopover, eqPopover, sleepPopover, showHistory, recording]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEnd) { setSleepLeft(0); return; }
    const tick = () => {
      const left = Math.max(0, Math.ceil((sleepEnd - Date.now()) / 1000));
      setSleepLeft(left);
      if (left <= 0) {
        setSleepEnd(null);
        playReq.current++;
        preloadReq.current++;
        loadingUrlRef.current = null;
        wantPlayRef.current = false;
        setLoadingTrack(false);
        setPendingPause(false);
        hardStopDeck(deck(0));
        hardStopDeck(deck(1));
        setPlaying(false);
        setAmbientMuted(true);
        setStatus('Sleep timer finished — playback paused.');
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sleepEnd, deck, hardStopDeck]);

  // Keep current ref updated without aborting an in-flight resolve on harmless queue edits
  useEffect(() => { current.current = now; }, [now]);

  // Active track loader keyed strictly on nowUrl + nowKind so re-clicks or queue edits never abort playReq
  useEffect(() => {
    const myReq = ++playReq.current;
    preloadReq.current++;
    loadingUrlRef.current = null;
    wantPlayRef.current = true;
    setPendingPause(false);
    const activeTrack = current.current;
    gateMusicSwitch();

    if (!activeTrack || nowKind === 'link' || !nowUrl) {
      hardStopDeck(deck(0));
      hardStopDeck(deck(1));
      setLoadingTrack(false);
      setPlaying(false);
      setAt(0);
      setLength(0);
      if (activeTrack) setPanel(true);
      return () => { playReq.current++; };
    }

    const curIdx = active.current;
    const otherIdx = 1 - curIdx;
    const curEl = deck(curIdx);
    const otherEl = deck(otherIdx);
    const isReady = (el: HTMLAudioElement | null): el is HTMLAudioElement =>
      !!el && el.dataset.url === nowUrl && !!el.getAttribute('src') && !el.error && el.readyState >= 1;

    setAt(0);

    if (isReady(otherEl)) {
      hardStopDeck(curEl);
      active.current = otherIdx;
      setLoadingTrack(false);
      setLength(Number.isFinite(otherEl.duration) ? otherEl.duration : 0);
      otherEl.currentTime = 0;
      resumeAudio();
      otherEl.play().then(() => { if (myReq === playReq.current) syncPlaying(); }).catch(() => { if (myReq === playReq.current) syncPlaying(); });
      return () => { playReq.current++; };
    }

    if (isReady(curEl)) {
      hardStopDeck(otherEl);
      setLoadingTrack(false);
      setLength(Number.isFinite(curEl.duration) ? curEl.duration : 0);
      curEl.currentTime = 0;
      resumeAudio();
      curEl.play().then(() => { if (myReq === playReq.current) syncPlaying(); }).catch(() => { if (myReq === playReq.current) syncPlaying(); });
      return () => { playReq.current++; };
    }

    // Neither deck holds a ready source for `nowUrl`: hard-stop BOTH decks so old audio stops immediately
    hardStopDeck(curEl);
    hardStopDeck(otherEl);
    setPlaying(false);
    setLength(0);
    setLoadingTrack(true);
    loadingUrlRef.current = nowUrl;

    const a = deck(active.current);
    if (!a) {
      loadingUrlRef.current = null;
      setLoadingTrack(false);
      return () => { playReq.current++; };
    }
    a.dataset.url = nowUrl;
    if (nowKind === 'stream') setStatus('Loading stream…');

    source_(activeTrack)
      .then(src => {
        if (myReq !== playReq.current || current.current?.url !== nowUrl) return;
        loadingUrlRef.current = null;
        setLoadingTrack(false);
        setStatus('');
        setStreamErrors(prev => { if (!(nowUrl in prev)) return prev; const { [nowUrl]: _g, ...rest } = prev; return rest; });
        a.dataset.url = nowUrl;
        a.src = src;
        if (!wantPlayRef.current) {
          setPlaying(false);
          setPendingPause(false);
          return;
        }
        resumeAudio();
        return a.play().then(() => { if (myReq === playReq.current) syncPlaying(); });
      })
      .catch(e => {
        if (myReq !== playReq.current || current.current?.url !== nowUrl || e?.name === 'AbortError') return;
        loadingUrlRef.current = null;
        setLoadingTrack(false);
        setPendingPause(false);
        hardStopDeck(a);
        const msg = message(e);
        setStreamErrors(prev => ({ ...prev, [nowUrl]: msg }));
        setStatus(msg);
        setPlaying(false);
      });

    return () => { playReq.current++; };
  }, [nowUrl, nowKind, deck, hardStopDeck, syncPlaying]);

  // Buffer the next track on the idle deck (with cancellation token so stale resolves never overwrite src)
  useEffect(() => {
    const myPreload = ++preloadReq.current;
    const next = queue[pos + 1];
    const idleIdx = 1 - active.current;
    const idle = deck(idleIdx);
    if (!idle || !next?.url || next.kind === 'link' || next.url === nowUrl) {
      if (idle && active.current !== idleIdx) hardStopDeck(idle);
      return () => { preloadReq.current++; };
    }
    if (idle.dataset.url === next.url && idle.getAttribute('src') && !idle.error) {
      return () => { preloadReq.current++; };
    }
    hardStopDeck(idle);
    idle.dataset.url = next.url;
    source_(next)
      .then(src => {
        if (myPreload !== preloadReq.current) return;
        if (active.current === idleIdx) return;
        if (current.current?.url === next.url) return;
        if (idle.dataset.url !== next.url) return;
        idle.src = src;
      })
      .catch(() => {
        if (myPreload !== preloadReq.current) return;
        if (idle.dataset.url === next.url && !idle.getAttribute('src')) delete idle.dataset.url;
      });
    return () => { preloadReq.current++; };
  }, [queue, pos, nowUrl, deck, hardStopDeck]);

  const shown = rank(results, asked, hideEdits, fields);
  useEffect(() => {
    for (const t of [...results, ...library, ...Object.values(lists).flat(), ...queue]) {
      if (t.kind === 'link' || t.kind === 'stream' || !t.url || probed.current.has(t.url)) continue;
      probed.current.add(t.url);
      const a = new Audio();
      a.preload = 'metadata';
      const done = (s: number) => { setSeconds(m => ({ ...m, [t.url]: s })); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); };
      a.onloadedmetadata = () => done(a.duration);
      a.onerror = () => done(0);
      a.src = t.url;
    }
  }, [results, library, lists, queue]);

  // Load persisted config from %APPDATA%\soundroom\config.json
  useEffect(() => {
    window.api.getConfig().then(c => {
      if (c.bindings) setBindings({ ...defaults(), ...c.bindings });
      setGlobalMedia(c.globalMedia ?? true);
      if (c.master !== undefined) setMasterVolume(c.master);
      if (c.levels) setMix(Object.fromEntries(Object.entries(c.levels).map(([k, v]) => [k, { volume: v, on: false }])));
      if (c.eq) {
        const gains = normalizeGains(c.eq.gains);
        const scope: EqScope = c.eq.scope === 'master' ? 'master' : 'music';
        const preset: EqPresetId = c.eq.preset && ['flat', 'bass', 'vocal', 'night', 'custom'].includes(c.eq.preset) ? c.eq.preset : isFlatEq(gains) ? 'flat' : 'custom';
        setEq({ preset, gains, scope });
      }
      if (typeof c.normalize === 'boolean') setNormalize(c.normalize);
    }).catch(() => {}).finally(() => setLoaded(true));
  }, []);

  // Persist config changes back to %APPDATA%\soundroom\config.json
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => {
      window.api.setConfig({
        bindings,
        globalMedia,
        master,
        levels: Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, v.volume])),
        eq,
        normalize,
      }).catch(() => setStatus('Settings could not be saved.'));
    }, 300);
    return () => clearTimeout(id);
  }, [bindings, globalMedia, master, mix, eq, normalize, loaded]);

  useEffect(() => { if (loaded) window.api.globalKeys(globalMedia).then(setTaken).catch(() => {}); }, [globalMedia, loaded]);
  useEffect(() => { if (Object.values(mix).some(c => c.on)) setMaster(ambientMuted ? 0 : master); }, [ambientMuted, master, mix]);

  const go = (v: string) => { if (main.current) scrolls.current[view] = main.current.scrollTop; setView(v); setStatus(''); setRecording(undefined); setMenu(''); };
  useLayoutEffect(() => { if (main.current) main.current.scrollTop = scrolls.current[view] ?? 0; }, [view]);

  handle.current = id => {
    const a = deck(), seek = (s: number) => { if (a && now && now.kind !== 'link') a.currentTime = Math.max(0, a.currentTime + s); };
    const vol = (d: number) => { setVolume(v => Math.min(1, Math.max(0, v + d))); setMuted(false); };
    const run: Record<string, () => void> = {
      toggle,
      next: () => step(1),
      prev: () => step(-1),
      forward: () => seek(5),
      back: () => seek(-5),
      up: () => vol(0.05),
      down: () => vol(-0.05),
      mute: () => setMuted(m => !m),
      queue: () => setPanel(p => !p),
      ambient: () => setAmbientMuted(m => !m),
      find: () => {
        if (miniMode) void toggleMini(false);
        go('Search');
        requestAnimationFrame(() => { search.current?.focus(); setShowHistory(true); });
      },
    };
    if (run[id]) run[id](); else go(id);
  };
  useEffect(() => window.api.onShortcut?.(id => handle.current(id)), []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const key = combo(e); if (!key) return;
      if (recording) {
        e.preventDefault();
        if (key === 'Escape') { setRecording(undefined); setWarning(''); return; }
        const used = owner(bindings, key);
        if (used && used !== recording.id) return setWarning(`${key} is already used by “${ACTIONS.find(a => a[0] === used)?.[2]}”. Try another or press Esc.`);
        setBindings(b => ({ ...b, [recording.id]: b[recording.id].map((k, i) => i === recording.i ? key : k) }));
        setRecording(undefined);
        setWarning('');
        return;
      }
      if (typing(e.target) && !e.ctrlKey && !e.altKey && !e.metaKey && !key.startsWith('Media')) return;
      const id = owner(bindings, key); if (!id) return;
      e.preventDefault();
      if (e.repeat && !['up', 'down', 'forward', 'back'].includes(id)) return;
      handle.current(id);
    };
    const release = (e: Event) => { if (e.target instanceof HTMLInputElement && ['range', 'checkbox'].includes(e.target.type)) e.target.blur(); };
    window.addEventListener('keydown', down);
    window.addEventListener('pointerup', release);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('pointerup', release); };
  }, [bindings, recording]);

  async function toggleMini(next = !miniMode) {
    try {
      const actual = await window.api.setMiniMode(next);
      setMiniMode(actual);
      setAmbPopover(false);
      setEqPopover(false);
      setSleepPopover(false);
    } catch { /* ignore */ }
  }

  function applyPreset(preset: Exclude<EqPresetId, 'custom'>) {
    setEq(prev => ({ ...prev, preset, gains: [...EQ_PRESETS[preset].gains] }));
  }

  function setBandGain(index: number, value: number) {
    setEq(prev => {
      const gains = [...prev.gains];
      gains[index] = value;
      return { ...prev, preset: isFlatEq(gains) ? 'flat' : 'custom', gains };
    });
  }

  async function retryTrack(t: Track) {
    if (!t.url) return;
    setStreamErrors(prev => { const { [t.url]: _g, ...rest } = prev; return rest; });
    const isCurrent = current.current?.url === t.url;
    if (!isCurrent) {
      const idx = queue.findIndex(q => q.url === t.url);
      if (idx >= 0) setPos(idx);
      else { setQueue(q => [...q, { ...t }]); setPos(queue.length); }
      return;
    }
    const myReq = ++playReq.current;
    preloadReq.current++;
    gateMusicSwitch();
    hardStopDeck(deck(0));
    hardStopDeck(deck(1));
    loadingUrlRef.current = t.url;
    wantPlayRef.current = true;
    setLoadingTrack(true);
    setPendingPause(false);
    setPlaying(false);
    setAt(0);
    setLength(0);
    const a = deck(active.current);
    if (!a) {
      loadingUrlRef.current = null;
      setLoadingTrack(false);
      return;
    }
    a.dataset.url = t.url;
    setStatus('Re-resolving stream…');
    try {
      const src = await source_(t);
      if (myReq !== playReq.current || current.current?.url !== t.url) return;
      loadingUrlRef.current = null;
      setLoadingTrack(false);
      a.dataset.url = t.url;
      a.src = src;
      if (!wantPlayRef.current) {
        setStatus('');
        setPlaying(false);
        setPendingPause(false);
        return;
      }
      resumeAudio();
      await a.play();
      if (myReq !== playReq.current) return;
      setStatus('');
      syncPlaying();
    } catch (e) {
      if (myReq !== playReq.current || current.current?.url !== t.url) return;
      loadingUrlRef.current = null;
      setLoadingTrack(false);
      setPendingPause(false);
      hardStopDeck(a);
      const msg = message(e);
      setStreamErrors(prev => ({ ...prev, [t.url]: msg }));
      setStatus(msg);
      syncPlaying();
    }
  }

  // Queue actions
  function moveQueueItemToTop(i: number) {
    if (i <= 0 || i >= queue.length) return;
    setQueue(q => {
      const next = [...q];
      const [item] = next.splice(i, 1);
      next.unshift(item);
      return next;
    });
    setPos(p => (i === p ? 0 : i > p ? p + 1 : p));
    setQueueMenu(null);
  }

  function removeQueueItem(i: number) {
    if (i < 0 || i >= queue.length) return;
    if (queue.length === 1) {
      clearQueue();
      return;
    }
    setQueue(q => q.filter((_, j) => j !== i));
    setPos(p => {
      if (i < p) return p - 1;
      if (i === p) return Math.min(p, queue.length - 2);
      return p;
    });
    setQueueMenu(null);
  }

  function clearQueue() {
    playReq.current++;
    preloadReq.current++;
    loadingUrlRef.current = null;
    wantPlayRef.current = false;
    setLoadingTrack(false);
    setPendingPause(false);
    gateMusicSwitch();
    hardStopDeck(deck(0));
    hardStopDeck(deck(1));
    setQueue([]);
    setPos(0);
    setPlaying(false);
    setAt(0);
    setLength(0);
    setQueueMenu(null);
    setStatus('Queue cleared.');
  }

  function saveQueueAsPlaylist() {
    if (!queue.length) return;
    let base = 'Queue';
    let target = base;
    let n = 2;
    while (lists[target]) target = `${base} ${n++}`;
    setLists(l => ({ ...l, [target]: queue.map(t => ({ ...t })) }));
    setStatus(`Saved ${queue.length} tracks to playlist “${target}”.`);
  }

  async function matchOnYouTube(item: Track) {
    if (!tools.ytdlp) return setStatus('Install yt-dlp to match tracks (see Settings).');
    const id = ++job.current; setMissed([]); setProgress('Reading Spotify…');
    try {
      const { name, list, tracks } = await window.api.spotifyTracks(item.url);
      const target = `${name} (YouTube)`;
      if (list && id === job.current) setLists(l => ({ ...l, [target]: [] }));
      for (const [i, w] of tracks.entries()) {
        if (id !== job.current) return;
        setProgress(`Matching ${i + 1}/${tracks.length}…`);
        const found = await window.api.search('youtube', `${w.artist} - ${w.title}`).catch(() => []);
        if (id !== job.current) return;
        const hit = pickMatch(w, found as unknown as Candidate[]);
        if (!hit) { setMissed(m => [...m, w]); continue; }
        const t: Track = { title: w.title, artist: w.artist, duration: hit.duration, art: hit.art, url: hit.url, page: w.url, kind: 'stream' };
        if (list) setLists(l => ({ ...l, [target]: [...(l[target] ?? []), t] })); else setQueue(q => [...q, t]);
      }
      setStatus(list ? `Saved to the playlist “${target}”.` : 'Finished. Matches are added to the queue.');
    } catch (e) { if (id === job.current) setStatus(message(e)); }
    if (id === job.current) setProgress('');
  }

  const play = (all: Track[], i: number) => {
    const list = all.map((t): Track => tools.ytdlp && t.kind === 'link' && /youtu\.be\/|watch\?v=|soundcloud\.com\/[^/]+\/[^/?]+$/.test(t.url) && !t.url.includes('list=') ? { ...t, kind: 'stream' } : t);
    const target = list[i];
    if (!target?.url) return;
    const ok = list.filter(t => t.url);
    const nextPos = ok.indexOf(target);

    // Repeat click on the same track while it is still resolving MUST NOT cancel playReq
    if (target.url === current.current?.url && loadingUrlRef.current === target.url) {
      wantPlayRef.current = true;
      setPendingPause(false);
      setQueue(ok.map(t => ({ ...t })));
      setPos(nextPos);
      return;
    }

    // Repeat click on the same track already loaded: replay cleanly from 0:00
    if (target.url === current.current?.url && target.kind !== 'link') {
      const a = deck();
      if (a && a.dataset.url === target.url && a.getAttribute('src') && !a.error) {
        wantPlayRef.current = true;
        setPendingPause(false);
        a.currentTime = 0;
        resumeAudio();
        a.play().then(syncPlaying).catch(() => syncPlaying());
        setQueue(ok.map(t => ({ ...t })));
        setPos(nextPos);
        return;
      }
    }

    setQueue(ok.map(t => ({ ...t })));
    setPos(nextPos);
  };
  const step = (n: number) => { if (queue.length) setPos((pos + n + queue.length) % queue.length); };
  const toggle = () => {
    const a = deck();
    if (!now || now.kind === 'link') return;
    // Never call deck().play() while a new track is resolving/loading or on a mismatched/empty deck
    if (loadingUrlRef.current || !a || a.dataset.url !== now.url || !a.getAttribute('src') || a.error) {
      if (loadingUrlRef.current === now.url) {
        wantPlayRef.current = !wantPlayRef.current;
        setPendingPause(!wantPlayRef.current);
      }
      setPlaying(false);
      return;
    }
    if (a.paused) {
      resumeAudio();
      a.play().then(syncPlaying).catch(() => syncPlaying());
    } else {
      a.pause();
      syncPlaying();
    }
  };
  const add = (t: Track[]) => setLibrary(l => [...l, ...t.filter(x => !l.some(y => y.url === x.url))]);
  const toggleLibrary = (t?: Track) => {
    if (!t?.url) return;
    setLibrary(l => l.some(x => x.url === t.url) ? l.filter(x => x.url !== t.url) : [...l, t]);
  };

  async function doSearch(from = source, overrideTerm?: string) {
    const qText = (overrideTerm ?? term).trim();
    if (!qText) return;
    if (overrideTerm !== undefined) setTerm(overrideTerm);
    setShowHistory(false);
    setSearchHistory(h => [qText, ...h.filter(x => x.toLowerCase() !== qText.toLowerCase())].slice(0, 8));
    const id = ++request.current;
    setStatus('Searching…');
    try {
      const r = await window.api.search(from, fields && split(qText) ? qText.replace(/\s[-–—]\s/, ' ') : qText);
      if (id !== request.current) return;
      setAsked(qText);
      setResults(r);
      setStatus(r.length ? '' : 'No results. Try other words.');
    } catch (e) {
      if (id !== request.current) return;
      setResults([]);
      setStatus(message(e));
    }
  }

  async function importLink() {
    const url = link.trim();
    try { if (!url.startsWith('https://') || !embed(url)) throw new Error(); } catch { return setStatus('Paste a full Spotify, YouTube Music or SoundCloud link.'); }
    const info = await window.api.title(url).catch(() => ({ title: url, artist: undefined, art: undefined }));
    add([{ ...info, artist: info.artist ?? 'Imported link', url, kind: 'link' }]); setLink(''); setStatus('Added to your library.');
  }
  function channel(id: string, vol: number, on: boolean) {
    setMix(m => ({ ...m, [id]: { volume: vol, on } }));
    if (!on) return stop(id);
    setSound(id, vol).catch(e => { setStatus(message(e)); setMix(m => ({ ...m, [id]: { volume: vol, on: false } })); });
  }
  async function choose(id: string, file?: File) {
    try {
      const path = file ? window.api.pathFor(file) : undefined;
      if (!(await window.api.setAmbience(id, path))) return;
      stop(id); setFiles(await window.api.ambience()); channel(id, mix[id]?.volume ?? 0.5, true); setStatus('');
    } catch (e) { setStatus(message(e)); }
  }

  const length_ = (t: Track) => {
    if (t.kind === 'link') return <span className="badge">Embed</span>;
    if (!t.url) return <span className="text-[var(--text-muted)]">No preview</span>;
    const s = seconds[t.url];
    if (t.kind === 'stream') return <span className="tabular text-[var(--text-primary)]">{time(s || t.duration)}</span>;
    if (s === 0) return <span className="text-[var(--text-muted)]">Unavailable</span>;
    if (t.kind === 'file') return <span className="tabular text-[var(--text-primary)]">{time(s)}</span>;
    return <span className="tabular inline-flex items-center gap-1.5" title={t.duration ? `Preview only. Full song: ${time(t.duration)}` : 'Preview only'}>
      <span className="text-[var(--text-primary)]">{s && Number.isFinite(s) ? time(s) : '≈0:30'}</span>
      {t.duration ? <span className="text-[var(--text-muted)]">/ {time(t.duration)}</span> : null}
      <span className="badge">Preview</span></span>;
  };

  const navSubtitle: Record<string, string> = {
    Search: tools.ytdlp ? 'Search full tracks via YouTube or 30s catalog previews' : 'Search 30s previews or configure yt-dlp in Settings',
    Library: `${library.length} ${library.length === 1 ? 'track' : 'tracks'} saved locally`,
    Ambience: activeAmbience.length ? `${activeAmbience.length} active ${activeAmbience.length === 1 ? 'layer' : 'layers'}` : 'Layer real bundled recordings for focus',
    Playlists: `${Object.keys(lists).length} ${Object.keys(lists).length === 1 ? 'playlist' : 'playlists'}`,
    Settings: `Klang v${APP_VERSION} · audio, shortcuts & tools`,
  };

  const table = (rows: Track[], key: string, remove?: (i: number) => void) =>
    rows.length === 0
      ? <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
          <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl border border-white/[0.08] bg-[#181c1a] text-[#76807b]">
            {key === 'search' ? <Search size={19} /> : <Music size={19} />}
          </div>
          <p className="font-bold text-[var(--text-primary)]">{key === 'search' ? 'Start listening' : 'Nothing here yet'}</p>
          <p className="mt-1 max-w-sm text-[12.5px] text-[var(--text-muted)]">
            {key === 'search' ? 'Type a song, artist, or “Artist - Title” above to find tracks.' : 'Save tracks from Search, import a link, or add local audio files.'}
          </p>
        </div>
      : <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.015]">
          <table className="w-full table-fixed text-left">
            <thead className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
              <tr>
                <th className="w-11 py-2.5 pl-3 text-center">#</th>
                <th className="w-14 py-2.5" />
                <th className="py-2.5 pr-3">Title</th>
                <th className="hidden py-2.5 pr-3 md:table-cell">Album</th>
                <th className="w-44 py-2.5 pr-2">Time</th>
                <th className="w-20 py-2.5 pr-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {rows.map((t, i) => {
                const isActive = !!t.url && now?.url === t.url;
                const saved = !!t.url && library.some(x => x.url === t.url);
                const err = t.url ? streamErrors[t.url] : undefined;
                const id = key + i;
                return (
                  <tr
                    key={(t.url || t.page || t.title) + i}
                    className={`group transition-colors ${isActive ? 'bg-[#1db954]/[0.09]' : 'hover:bg-white/[0.04]'}`}
                    onDoubleClick={() => play(rows, i)}
                  >
                    <td className="tabular pl-3 text-center text-[12px] text-[var(--text-muted)]">
                      {isActive && t.kind !== 'link' ? <EqBars active={playing} bars={3} /> : i + 1}
                    </td>
                    <td className="py-2 pr-2">
                      <div className="relative h-10 w-10 overflow-hidden rounded-lg">
                        <Art src={t.art} size="h-10 w-10" />
                        <button
                          disabled={!t.url}
                          aria-label={`Play ${t.title}`}
                          className={`absolute inset-0 grid place-items-center rounded-lg bg-black/60 text-white transition-opacity ${isActive && playing ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}
                          onClick={() => isActive && t.kind !== 'link' ? toggle() : play(rows, i)}
                        >
                          {isActive && playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
                        </button>
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <div className={`truncate font-bold ${isActive ? 'text-[#3cd371]' : 'text-[var(--text-primary)]'}`}>{t.title}</div>
                      <div className="flex items-center gap-1.5 truncate text-[12px] text-[var(--text-secondary)]">
                        <span className="truncate">{t.artist}</span>
                        {t.kind === 'link' && <span className="text-[var(--text-muted)]">· saved link</span>}
                        {t.kind === 'file' && <span className="badge">Local</span>}
                      </div>
                      {err && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-amber-200/90">
                          <span className="truncate max-w-[260px]" title={err}>{err}</span>
                          <button
                            className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 px-2 py-0.5 text-[10.5px] font-bold text-amber-100 hover:bg-amber-400/10"
                            onClick={() => retryTrack(t)}
                          >
                            <RotateCw size={10} /> Retry
                          </button>
                        </div>
                      )}
                      {t.kind === 'link' && t.url.includes('open.spotify.com') && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <button className="pill !px-2.5 !py-1 !text-[11px]" disabled={!!progress} onClick={() => matchOnYouTube(t)}>
                            Match on YouTube
                          </button>
                          <span>Embed plays 30s previews without sign-in</span>
                        </div>
                      )}
                    </td>
                    <td className="hidden truncate pr-3 text-[12.5px] text-[var(--text-muted)] md:table-cell">{t.album ?? '—'}</td>
                    <td className="whitespace-nowrap pr-2 text-[12.5px] text-[var(--text-secondary)]">{length_(t)}</td>
                    <td className="relative pr-2" data-row-menu>
                      <div className="flex items-center justify-end gap-0.5">
                        {t.url && (
                          <button
                            className={`icon !p-1.5 ${saved ? '!text-[#1db954]' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}
                            aria-label={saved ? 'Remove from library' : 'Save to library'}
                            title={saved ? 'Saved in library' : 'Save to library'}
                            onClick={() => toggleLibrary(t)}
                          >
                            <Heart size={15} fill={saved ? 'currentColor' : 'none'} />
                          </button>
                        )}
                        <button
                          className="icon !p-1.5"
                          aria-label="Track options"
                          aria-expanded={menu === id}
                          onClick={() => setMenu(menu === id ? '' : id)}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                      {menu === id && (
                        <div className="popover-in absolute right-2 top-11 z-20 w-52 overflow-hidden rounded-xl border border-white/[0.12] bg-[#1b201e] p-1 shadow-2xl" onClick={() => setMenu('')}>
                          {([
                            ...(t.url ? [
                              ['Add to queue', () => setQueue(q => [...q, { ...t }])],
                              [saved ? 'Remove from library' : 'Save to library', () => toggleLibrary(t)],
                              ...Object.keys(lists).map(k => [`Add to ${k}`, () => setLists(l => ({ ...l, [k]: [...l[k], t] }))]),
                            ] : []),
                            ...(err ? [['Retry / Re-resolve', () => retryTrack(t)]] : []),
                            ...(t.page ? [['Full track in store', () => window.api.open(t.page!)]] : []),
                            ...(remove ? [['Remove', () => remove(i)]] : []),
                          ] as [string, () => void][]).map(([label, run]) => (
                            <button key={label} className="block w-full truncate rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-white/[0.08]" onClick={run}>
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>;

  const importBar = (
    <div className="mb-4 flex gap-2">
      <div className="relative min-w-0 flex-1">
        <Link2 size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          className="w-full !pl-9"
          placeholder="Paste a Spotify, YouTube Music or SoundCloud link"
          value={link}
          onChange={e => setLink(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') importLink(); }}
        />
      </div>
      <button className="pill shrink-0" onClick={importLink}>Import link</button>
    </div>
  );

  const navIndex = NAV.findIndex(([v]) => v === view);

  return (
    <div className="flex h-screen flex-col bg-[var(--bg-base)]" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
      {/* Persistent audio engine decks (never unmounted when toggling Mini-Player) */}
      {[first, second].map((ref, i) => (
        <audio
          key={i}
          ref={ref}
          crossOrigin="anonymous"
          preload="auto"
          onPlay={e => { if (i === active.current && e.currentTarget.dataset.url === current.current?.url) syncPlaying(); }}
          onPlaying={e => { if (i === active.current && e.currentTarget.dataset.url === current.current?.url) syncPlaying(); }}
          onPause={e => { if (i === active.current && e.currentTarget.dataset.url === current.current?.url) syncPlaying(); }}
          onEmptied={e => { if (i === active.current && e.currentTarget.dataset.url === current.current?.url) syncPlaying(); }}
          onTimeUpdate={e => { if (i === active.current && e.currentTarget.dataset.url === current.current?.url) setAt(e.currentTarget.currentTime); }}
          onDurationChange={e => {
            if (i !== active.current || e.currentTarget.dataset.url !== current.current?.url) return;
            setLength(e.currentTarget.duration);
            const d = e.currentTarget.duration;
            if (now?.kind === 'stream') setSeconds(m => ({ ...m, [now.url]: d }));
          }}
          onError={e => {
            if (i !== active.current || !e.currentTarget.getAttribute('src') || e.currentTarget.dataset.url !== current.current?.url) return;
            const cur = current.current;
            const errMsg = 'Stream failed or is region-locked. Click Retry to re-resolve.';
            if (cur?.url) setStreamErrors(prev => ({ ...prev, [cur.url]: errMsg }));
            setStatus(errMsg);
            syncPlaying();
          }}
          onEnded={e => {
            if (i === active.current && e.currentTarget.dataset.url === current.current?.url) {
              if (pos < queue.length - 1) setPos(pos + 1);
              else setPlaying(false);
            }
          }}
        />
      ))}

      {/* Always-on-Top Compact Mini-Player */}
      {miniMode && (
        <div className="app-drag flex h-screen flex-col justify-between border border-white/[0.08] bg-[#101312] px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg">
              <Art src={now?.art} size="h-12 w-12" />
              {now && now.kind !== 'link' && playing && (
                <div className="absolute inset-0 grid place-items-center bg-black/45">
                  <EqBars active bars={3} />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-bold text-[var(--text-primary)]">{now?.title ?? 'Nothing playing'}</div>
              <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                {now ? (now.kind === 'link' ? 'Embedded preview' : now.artist) : 'Klang Mini-Player'}
              </div>
            </div>
            <button
              className="app-no-drag icon !p-1.5"
              aria-label="Return to full player"
              title="Expand Klang"
              onClick={() => toggleMini(false)}
            >
              <Maximize2 size={15} />
            </button>
          </div>

          <div className="app-no-drag flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button className="icon !p-1.5" aria-label="Previous" disabled={!queue.length} onClick={() => step(-1)}>
                <SkipBack size={16} />
              </button>
              <button
                className="grid h-8 w-8 place-items-center rounded-full bg-[#f2f5f3] text-[#09100b] transition hover:scale-105 hover:bg-white disabled:opacity-35"
                aria-label={loadingTrack && !pendingPause ? 'Loading track' : playing ? 'Pause' : 'Play'}
                disabled={!now || now.kind === 'link'}
                onClick={toggle}
              >
                {loadingTrack && !pendingPause
                  ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
                  : playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="translate-x-[1px]" />}
              </button>
              <button className="icon !p-1.5" aria-label="Next" disabled={!queue.length} onClick={() => step(1)}>
                <SkipForward size={16} />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {eqActive && <span className="badge badge-accent !py-[1px] !text-[9px]">EQ</span>}
              <button className="icon !p-1" aria-label="Mute" onClick={() => setMuted(!muted)}>
                {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                className="klang-range always-thumb w-20"
                type="range"
                aria-label="Volume"
                min="0"
                max="1"
                step="0.01"
                value={muted ? 0 : volume}
                style={fillStyle(muted ? 0 : volume, 1)}
                onChange={e => { setVolume(+e.target.value); setMuted(false); }}
              />
            </div>
          </div>
        </div>
      )}
      <div className={miniMode ? 'hidden' : 'flex h-screen flex-col gap-2 p-2'}>
          <div className="flex min-h-0 flex-1 gap-2">
            {/* Sidebar */}
            <nav className="panel flex w-56 shrink-0 flex-col rounded-2xl p-3" aria-label="Main navigation">
              <div className="mb-5 flex items-center gap-2.5 px-2 pt-1">
                <KlangMark size={30} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">Klang</h1>
                    <span className="badge badge-accent !py-[1px] !text-[9px]">v{APP_VERSION}</span>
                  </div>
                  <p className="truncate text-[10.5px] text-[var(--text-muted)]">Music &amp; ambience</p>
                </div>
              </div>

              <div className="relative flex flex-col gap-1">
                <div
                  className="indicator pointer-events-none absolute inset-x-0 top-0 h-10 rounded-xl border border-[#1db954]/25 bg-[#1db954]/[0.11]"
                  style={{ transform: `translateY(${navIndex * 44}px)` }}
                >
                  <div className="absolute left-0 top-2.5 h-5 w-[3px] rounded-r-full bg-[#1db954]" />
                </div>
                {NAV.map(([v, Icon]) => {
                  const isActive = view === v;
                  const badgeCount =
                    v === 'Library' && library.length > 0 ? String(library.length)
                    : v === 'Playlists' && Object.keys(lists).length > 0 ? String(Object.keys(lists).length)
                    : v === 'Ambience' && activeAmbience.length > 0 ? String(activeAmbience.length)
                    : '';
                  return (
                    <button
                      key={v}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-bold transition-colors ${isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]'}`}
                      onClick={() => go(v)}
                    >
                      <Icon size={17} className={isActive ? 'text-[#24c65d]' : 'text-[var(--text-muted)]'} />
                      <span className="flex-1 text-left">{v}</span>
                      {badgeCount && (
                        <span className={`tabular rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${v === 'Ambience' ? 'bg-[#1db954]/20 text-[#46d978]' : 'bg-white/[0.07] text-[var(--text-muted)]'}`}>
                          {badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-auto border-t border-white/[0.07] pt-3">
                <button
                  className="flex w-full items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-2.5 py-2 text-left transition-colors hover:border-white/[0.12] hover:bg-white/[0.05]"
                  onClick={() => go('Settings')}
                  title="Open streaming tools settings"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${tools.ytdlp ? 'bg-[#1db954]' : 'bg-amber-400'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[11.5px] font-bold text-[var(--text-primary)]">
                      {tools.ytdlp ? 'Streaming ready' : 'Previews mode'}
                    </span>
                    <span className="block truncate text-[10.5px] text-[var(--text-muted)]">
                      yt-dlp {tools.ytdlp ? '✓' : '—'} · ffmpeg {tools.ffmpeg ? '✓' : '—'}
                    </span>
                  </span>
                </button>
              </div>
            </nav>

            {/* Main View */}
            <main ref={main} className="content-surface min-w-0 flex-1 overflow-auto rounded-2xl p-6">
              <div key={view} className="view mx-auto max-w-5xl">
                <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">{view}</h2>
                    <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">{navSubtitle[view]}</p>
                  </div>
                  {status && (
                    <div role="status" className={`inline-flex max-w-md items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-bold ${nowError ? 'border-amber-400/30 bg-white/[0.03] text-amber-200' : 'border-[#1db954]/30 bg-[#1db954]/[0.11] text-[#62e28e]'}`}>
                      <span className="truncate">{status}</span>
                      {nowError && now && (
                        <button className="inline-flex shrink-0 items-center gap-1 underline hover:text-white" onClick={() => retryTrack(now)}>
                          <RotateCw size={12} /> Retry
                        </button>
                      )}
                      {now?.page && now.kind === 'stream' && (
                        <button className="inline-flex shrink-0 items-center gap-1 underline hover:text-white" onClick={() => window.api.open(now.page!)}>
                          Open <ExternalLink size={12} />
                        </button>
                      )}
                    </div>
                  )}
                </header>

                {progress && (
                  <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#1db954]/25 bg-[#1db954]/[0.08] px-4 py-2.5 text-[12.5px]">
                    <span className="flex items-center gap-2.5 font-bold text-[#62e28e]">
                      <EqBars active bars={3} />
                      {progress}
                    </span>
                    <button className="pill !py-1 !text-[12px]" onClick={() => { job.current++; setProgress(''); }}>Cancel</button>
                  </div>
                )}

                {/* Muted amber-bordered Not matched banner (no heavy fill) */}
                {missed.length > 0 && (
                  <div className="mb-4 rounded-xl border border-amber-400/25 bg-white/[0.015] px-4 py-2.5 text-[12px] text-[var(--text-secondary)]">
                    <span className="mr-2 font-bold text-amber-200/90">Not matched:</span>
                    {missed.map((w, i) => (
                      <button
                        key={i}
                        className="m-0.5 inline-flex items-center gap-1 rounded-full border border-amber-400/25 bg-transparent px-2.5 py-1 text-[11px] font-bold text-amber-100/90 hover:border-amber-300/45 hover:bg-white/[0.04]"
                        onClick={() => window.api.open(w.url!)}
                      >
                        {w.title} <ExternalLink size={11} />
                      </button>
                    ))}
                  </div>
                )}

                {view === 'Search' && (
                  <>
                    <div className="mb-4 rounded-2xl border border-white/[0.08] bg-[#161a18] p-3 shadow-sm">
                      <div className="relative" ref={searchBoxRef}>
                        <div className="relative flex items-center">
                          <Search size={17} className="pointer-events-none absolute left-3.5 text-[var(--text-muted)]" />
                          <input
                            ref={search}
                            autoFocus
                            className="w-full !rounded-xl !border-white/[0.08] !bg-[#0f1211] !py-2.5 !pl-10 !pr-24 text-[14px]"
                            placeholder="What do you want to play?"
                            value={term}
                            onFocus={() => { if (searchHistory.length) setShowHistory(true); }}
                            onChange={e => setTerm(e.target.value)}
                            onKeyDown={e => { if (e.key === 'Enter') doSearch(); }}
                          />
                          <div className="absolute right-2.5 flex items-center gap-1.5">
                            {term && (
                              <button
                                className="icon !p-1"
                                aria-label="Clear search"
                                onClick={() => { setTerm(''); search.current?.focus(); }}
                              >
                                <X size={14} />
                              </button>
                            )}
                            <kbd className="hidden rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] sm:inline">Ctrl+K</kbd>
                          </div>
                        </div>

                        {showHistory && searchHistory.length > 0 && (
                          <div className="dropdown-in absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-xl border border-white/[0.12] bg-[#171b19] p-1.5 shadow-2xl">
                            <div className="flex items-center justify-between px-2.5 py-1 text-[10.5px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
                              <span className="inline-flex items-center gap-1.5"><Clock size={11} /> Recent searches</span>
                              <button className="hover:text-[var(--text-primary)]" onClick={() => { setSearchHistory([]); setShowHistory(false); }}>Clear</button>
                            </div>
                            {searchHistory.map(qItem => (
                              <div key={qItem} className="group flex items-center rounded-lg hover:bg-white/[0.06]">
                                <button
                                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5 text-left text-[12.5px] text-[var(--text-primary)]"
                                  onClick={() => void doSearch(source, qItem)}
                                >
                                  <Search size={12} className="shrink-0 text-[var(--text-muted)]" />
                                  <span className="truncate">{qItem}</span>
                                </button>
                                <button
                                  className="icon mr-1 !p-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                                  aria-label={`Remove ${qItem} from history`}
                                  onClick={() => setSearchHistory(h => h.filter(x => x !== qItem))}
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                        {services.length > 0 && (
                          <div role="tablist" aria-label="Search source" className="inline-flex flex-wrap gap-1 rounded-xl border border-white/[0.07] bg-[#0f1211] p-1">
                            {[['preview', 'Previews'] as const, ...services].map(([k, label]) => {
                              const selected = source === k;
                              return (
                                <button
                                  key={k}
                                  role="tab"
                                  aria-selected={selected}
                                  className={`rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors ${selected ? 'bg-[#1db954] text-[#09100b] shadow-sm' : 'text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]'}`}
                                  onClick={() => { request.current++; setSource(k); setResults([]); setStatus(''); void doSearch(k); }}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {([['Hide remixes / edits', hideEdits, setHideEdits], ['Match “Artist - Title”', fields, setFields]] as const).map(([label, on, set]) => (
                            <label
                              key={label}
                              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] font-bold transition-colors ${on ? 'border-[#1db954]/35 bg-[#1db954]/[0.11] text-[#6ee395]' : 'border-white/[0.08] bg-[#0f1211] text-[var(--text-secondary)] hover:border-white/[0.14] hover:text-[var(--text-primary)]'}`}
                            >
                              <input type="checkbox" className="sr-only" checked={on} onChange={() => set(!on)} />
                              <span className={`grid h-3.5 w-3.5 place-items-center rounded-[4px] border ${on ? 'border-[#1db954] bg-[#1db954] text-[#09100b]' : 'border-white/25 bg-transparent'}`}>
                                {on && <Check size={10} strokeWidth={3} />}
                              </span>
                              {label}
                            </label>
                          ))}
                          {results.length > 0 && (
                            <span className="tabular ml-1 text-[12px] text-[var(--text-muted)]">
                              {shown.length} of {results.length} shown
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {results.length > 0 && !shown.length
                      ? <div className="rounded-xl border border-white/[0.08] bg-[#161a18] p-6 text-center text-[var(--text-secondary)]">
                          Everything was filtered out. Turn off <span className="font-bold text-[var(--text-primary)]">“Hide remixes / edits”</span> to see all results.
                        </div>
                      : table(shown, 'search')}
                  </>
                )}

                {view === 'Library' && (
                  <>
                    {importBar}
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <button className="pill pill-accent" onClick={() => window.api.pickFiles().then(add).catch(e => setStatus(message(e)))}>
                        <Plus size={15} /> Add local audio files (MP3, FLAC, WAV, OGG, M4A)
                      </button>
                    </div>
                    {table(library, 'library', i => setLibrary(l => l.filter((_, j) => j !== i)))}
                  </>
                )}

                {view === 'Playlists' && (
                  <>
                    {importBar}
                    <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.08] bg-[#161a18] p-3">
                      <input
                        className="min-w-[200px] flex-1 !bg-[#0f1211]"
                        placeholder="New playlist name"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { const n = name.trim(); if (n && !lists[n]) { setLists({ ...lists, [n]: [] }); setName(''); } } }}
                      />
                      <button
                        className="pill pill-accent"
                        onClick={() => { const n = name.trim(); if (n && !lists[n]) { setLists({ ...lists, [n]: [] }); setName(''); } }}
                      >
                        <Plus size={15} /> Create playlist
                      </button>
                      <p className="w-full px-1 text-[11.5px] text-[var(--text-muted)]">
                        Imported links are saved to Library. Use <span className="font-bold text-[var(--text-secondary)]">+</span> on any track to add it to a playlist.
                      </p>
                    </div>
                    {Object.entries(lists).length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center text-[var(--text-muted)]">
                        No playlists yet. Create one above or match a Spotify playlist from Library.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-5">
                        {Object.entries(lists).map(([k, rows]) => (
                          <section key={k} className="rounded-2xl border border-white/[0.08] bg-[#151917] p-4">
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <h3 className="text-[17px] font-bold text-[var(--text-primary)]">{k}</h3>
                                <span className="badge tabular">{rows.length}</span>
                              </div>
                              <button
                                className="pill !px-3 !py-1.5 !text-[11.5px] text-[var(--text-secondary)] hover:!border-red-400/30 hover:!bg-red-500/10 hover:!text-red-300"
                                onClick={() => { const { [k]: _gone, ...rest } = lists; setLists(rest); }}
                              >
                                <Trash2 size={13} /> Delete playlist
                              </button>
                            </div>
                            {table(rows, `list-${k}-`, i => setLists({ ...lists, [k]: rows.filter((_, j) => j !== i) }))}
                          </section>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {view === 'Ambience' && (
                  <>
                    <div className="mb-5 flex flex-wrap items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#161a18] p-4">
                      <button
                        className={ambientMuted ? 'icon !bg-white/[0.08] !text-amber-300' : 'icon !bg-[#1db954]/15 !text-[#3cd371]'}
                        aria-label={ambientMuted ? 'Unmute all ambience' : 'Mute all ambience'}
                        onClick={() => setAmbientMuted(m => !m)}
                      >
                        {ambientMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center justify-between text-[12.5px]">
                          <span className="font-bold text-[var(--text-primary)]">Master ambience volume</span>
                          <span className="tabular font-bold text-[var(--text-secondary)]">
                            {ambientMuted ? 'Muted' : `${Math.round(master * 100)}%`}
                          </span>
                        </div>
                        <input
                          className="klang-range always-thumb w-full"
                          type="range"
                          min="0"
                          max="1"
                          step="0.01"
                          aria-label="Master ambience volume"
                          value={master}
                          style={fillStyle(ambientMuted ? 0 : master, 1)}
                          onChange={e => { setMasterVolume(+e.target.value); setAmbientMuted(false); }}
                        />
                      </div>
                      <span className={`badge tabular ${activeAmbience.length ? 'badge-accent' : ''}`}>
                        {activeAmbience.length} active
                      </span>
                    </div>

                    <div className="grid grid-cols-[repeat(auto-fill,minmax(225px,1fr))] gap-3.5">
                      {AMBIENCE.map(([id, label, Icon]) => {
                        const c = mix[id] ?? { volume: 0.5, on: false };
                        const ready = files.includes(id);
                        return (
                          <div
                            key={id}
                            className={`card rounded-2xl p-4 ${c.on ? 'card-active' : ''}`}
                            onDragOver={e => e.preventDefault()}
                            onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) choose(id, f); }}
                          >
                            <div className="mb-3 flex items-center justify-between">
                              <div className={`grid h-10 w-10 place-items-center rounded-xl border ${c.on ? 'border-[#1db954]/35 bg-[#1db954]/15 text-[#3cd371]' : 'border-white/[0.08] bg-[#111413] text-[var(--text-secondary)]'}`}>
                                <Icon size={20} />
                              </div>
                              <div className="flex items-center gap-1">
                                {ready && (
                                  <button
                                    className="icon !p-1.5"
                                    aria-label={`${label} options`}
                                    onClick={() => setOptions(options === id ? '' : id)}
                                  >
                                    <MoreHorizontal size={16} />
                                  </button>
                                )}
                                <button
                                  className={c.on ? 'green' : 'icon border border-white/[0.08] bg-white/[0.03]'}
                                  disabled={!ready}
                                  aria-label={`${c.on ? 'Mute' : 'Play'} ${label}`}
                                  onClick={() => channel(id, c.volume, !c.on)}
                                >
                                  {c.on ? <Volume2 size={16} /> : <VolumeX size={16} />}
                                </button>
                              </div>
                            </div>

                            <div className="flex items-baseline justify-between gap-2">
                              <b className="truncate text-[14px] text-[var(--text-primary)]">{label}</b>
                              <span className={`tabular text-[11.5px] font-bold ${c.on ? 'text-[#46d978]' : 'text-[var(--text-muted)]'}`}>
                                {ready ? `${Math.round(c.volume * 100)}%` : '—'}
                              </span>
                            </div>
                            <p className="mb-3 text-[11.5px] text-[var(--text-muted)]">
                              {ready ? (c.on ? 'Looping seamlessly' : 'Ready · drop audio to replace') : 'No file added yet'}
                            </p>

                            <input
                              className="klang-range always-thumb w-full"
                              type="range"
                              min="0"
                              max="1"
                              step="0.01"
                              disabled={!ready}
                              aria-label={`${label} volume`}
                              value={c.volume}
                              style={fillStyle(c.volume, 1)}
                              onChange={e => channel(id, +e.target.value, c.on)}
                            />

                            {(!ready || options === id) && (
                              <button className="pill mt-3 w-full !py-1.5 !text-[11.5px]" onClick={() => { setOptions(''); choose(id); }}>
                                Choose custom audio file
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {view === 'Settings' && (
                  <div className="flex max-w-2xl flex-col gap-4 pb-4">
                    {/* Audio & Equalizer card */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#161a18] p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <SlidersHorizontal size={17} className="text-[#24c65d]" />
                          <h3 className="text-[15.5px] font-bold text-[var(--text-primary)]">Equalizer &amp; Audio</h3>
                          {eqActive && <span className="badge badge-accent">{eq.preset}</span>}
                        </div>
                        <button className="pill !px-3 !py-1.5 !text-[11.5px]" onClick={() => applyPreset('flat')}>
                          <RotateCcw size={12} /> Reset Flat
                        </button>
                      </div>

                      <div className="mb-3 flex flex-wrap items-center gap-1.5">
                        {(['flat', 'bass', 'vocal', 'night'] as const).map(pid => (
                          <button
                            key={pid}
                            className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-bold transition-colors ${eq.preset === pid ? 'border-[#1db954]/35 bg-[#1db954]/15 text-[#6ee395]' : 'border-white/[0.08] bg-[#0f1211] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                            onClick={() => applyPreset(pid)}
                          >
                            {EQ_PRESETS[pid].label}
                          </button>
                        ))}
                      </div>

                      <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-[#0f1211] p-1">
                        {([['music', 'Music only'], ['master', 'Master (Music + Ambience)']] as const).map(([s, label]) => (
                          <button
                            key={s}
                            className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold transition-colors ${eq.scope === s ? 'bg-[#1db954] text-[#09100b]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                            onClick={() => setEq(prev => ({ ...prev, scope: s }))}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="mb-4 grid grid-cols-9 gap-1 rounded-xl border border-white/[0.06] bg-[#0f1211] px-2 py-3">
                        {EQ_LABELS.map((freqLabel, i) => (
                          <div key={freqLabel} className="flex flex-col items-center gap-1">
                            <span className="tabular text-[10px] font-bold text-[var(--text-secondary)]">
                              {eq.gains[i] > 0 ? `+${eq.gains[i]}` : eq.gains[i]}
                            </span>
                            <div className="eq-slider-wrap">
                              <input
                                type="range"
                                className="eq-range"
                                min="-12"
                                max="12"
                                step="0.5"
                                aria-label={`${freqLabel} Hz gain`}
                                value={eq.gains[i]}
                                onChange={e => setBandGain(i, +e.target.value)}
                              />
                            </div>
                            <span className="tabular text-[10px] text-[var(--text-muted)]">{freqLabel}</span>
                          </div>
                        ))}
                      </div>

                      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-[#0f1211] px-3.5 py-2.5">
                        <div>
                          <span className="block text-[13px] font-bold text-[var(--text-primary)]">Normalize volume (limiter)</span>
                          <span className="block text-[11.5px] text-[var(--text-muted)]">Smooths loudness jumps between previews, local files, and streams</span>
                        </div>
                        <input type="checkbox" className="h-4 w-4 accent-[#1db954]" checked={normalize} onChange={() => setNormalize(n => !n)} />
                      </label>
                    </section>

                    {/* Streaming tools card */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#161a18] p-5">
                      <div className="mb-3 flex items-center gap-2.5">
                        <Wrench size={17} className="text-[#24c65d]" />
                        <h3 className="text-[15.5px] font-bold text-[var(--text-primary)]">Streaming tools</h3>
                      </div>
                      <div className="mb-3 flex flex-wrap gap-2">
                        <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-bold ${tools.ytdlp ? 'border-[#1db954]/30 bg-[#1db954]/10 text-[#6ee395]' : 'border-amber-400/25 bg-amber-400/10 text-amber-200'}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tools.ytdlp ? 'bg-[#1db954]' : 'bg-amber-400'}`} />
                          yt-dlp: {tools.ytdlp ? 'found' : 'missing'}
                        </span>
                        <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-bold ${tools.ffmpeg ? 'border-[#1db954]/30 bg-[#1db954]/10 text-[#6ee395]' : 'border-amber-400/25 bg-amber-400/10 text-amber-200'}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${tools.ffmpeg ? 'bg-[#1db954]' : 'bg-amber-400'}`} />
                          ffmpeg: {tools.ffmpeg ? 'found' : 'missing'}
                        </span>
                      </div>
                      <p className="select-text rounded-xl border border-white/[0.06] bg-[#0f1211] px-3.5 py-2.5 font-mono text-[11.5px] text-[var(--text-secondary)]">
                        Install: winget install yt-dlp · Update: winget upgrade yt-dlp · then restart Klang.
                      </p>
                      <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
                        Also detected in <code className="text-[var(--text-secondary)]">%APPDATA%\soundroom\bin</code>, <code className="text-[var(--text-secondary)]">resources\bin</code>, and <code className="text-[var(--text-secondary)]">PATH</code>.
                      </p>
                    </section>

                    {/* Keyboard Shortcuts card */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#161a18] p-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Keyboard size={17} className="text-[#24c65d]" />
                          <h3 className="text-[15.5px] font-bold text-[var(--text-primary)]">Keyboard Shortcuts</h3>
                        </div>
                        <button
                          className="pill !px-3 !py-1.5 !text-[11.5px]"
                          onClick={() => { setBindings(defaults()); setRecording(undefined); setWarning(''); }}
                        >
                          <RotateCcw size={12} /> Reset to defaults
                        </button>
                      </div>
                      <p className="mb-3 text-[12px] text-[var(--text-muted)]">
                        Uses physical key codes so shortcuts stay consistent on both Russian and Latin keyboard layouts.
                      </p>

                      <label className="mb-3 flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-[#0f1211] px-3.5 py-2.5">
                        <span className="text-[13px] font-bold text-[var(--text-primary)]">Global media keys</span>
                        <input type="checkbox" className="h-4 w-4 accent-[#1db954]" checked={globalMedia} onChange={() => setGlobalMedia(!globalMedia)} />
                      </label>

                      {globalMedia && taken.length > 0 && (
                        <p className="mb-3 rounded-xl border border-amber-400/25 bg-white/[0.02] px-3 py-2 text-[12px] text-amber-200">
                          Held by another app: {taken.join(', ')}
                        </p>
                      )}
                      {warning && (
                        <p role="alert" className="mb-3 rounded-xl border border-amber-400/30 bg-white/[0.02] px-3 py-2 text-[12px] text-amber-200">
                          {warning}
                        </p>
                      )}

                      <div className="grid gap-4">
                        {['Playback', 'Navigation', 'Ambience'].map(group => (
                          <div key={group}>
                            <h4 className="mb-1.5 text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">{group}</h4>
                            <div className="divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0f1211]">
                              {ACTIONS.filter(a => a[1] === group).map(([id, , label]) => (
                                <div key={id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                                  <span className="text-[12.5px] text-[var(--text-secondary)]">{label}</span>
                                  <span className="flex flex-wrap justify-end gap-1.5">
                                    {bindings[id].map((k, i) => {
                                      const isRec = recording?.id === id && recording.i === i;
                                      return (
                                        <button
                                          key={i}
                                          className={`rounded-md border px-2 py-1 font-mono text-[11px] font-bold transition-colors ${isRec ? 'border-[#1db954] bg-[#1db954]/15 text-[#6ee395]' : 'border-white/[0.1] bg-[#1b201e] text-[var(--text-primary)] hover:border-white/20'}`}
                                          onClick={e => { e.currentTarget.blur(); setWarning(''); setRecording({ id, i }); }}
                                        >
                                          {isRec ? 'Press keys…' : k}
                                        </button>
                                      );
                                    })}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* API keys card */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#161a18] p-5">
                      <div className="mb-3 flex items-center gap-2.5">
                        <KeyRound size={17} className="text-[#24c65d]" />
                        <h3 className="text-[15.5px] font-bold text-[var(--text-primary)]">API keys (optional)</h3>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {KEYS.map(k => (
                          <label key={k} className="flex flex-col gap-1.5 text-[11.5px] text-[var(--text-secondary)]">
                            <span className="flex items-center gap-2 font-bold">
                              {k}
                              {have.includes(k) && <span className="badge badge-accent">saved</span>}
                            </span>
                            <input
                              type="password"
                              className="!bg-[#0f1211]"
                              value={draft[k] ?? ''}
                              onChange={e => setDraft({ ...draft, [k]: e.target.value })}
                            />
                          </label>
                        ))}
                      </div>
                      <button
                        className="pill pill-accent mt-4"
                        onClick={() => window.api.saveKeys(draft).then(() => window.api.keys()).then(k => { setHave(k); setDraft({}); setStatus('Keys saved.'); }).catch(e => { setStatus(message(e)); })}
                      >
                        Save keys
                      </button>
                    </section>

                    {/* About Klang card */}
                    <section className="rounded-2xl border border-white/[0.08] bg-[#161a18] p-5">
                      <div className="mb-3 flex items-center gap-2.5">
                        <Info size={17} className="text-[#24c65d]" />
                        <h3 className="text-[15.5px] font-bold text-[var(--text-primary)]">About</h3>
                      </div>
                      <div className="flex items-start gap-3.5">
                        <KlangMark size={40} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[16px] font-bold text-[var(--text-primary)]">Klang</span>
                            <span className="badge badge-accent">v{APP_VERSION}</span>
                            <span className="badge">formerly Soundroom</span>
                          </div>
                          <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">
                            User config, EQ presets, playlists, shortcuts, and ambience levels remain stored in <code className="text-[var(--text-secondary)]">%APPDATA%\soundroom</code> for seamless upgrades.
                          </p>
                          <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                            Bundled ambience recordings attribution is preserved in <code className="text-[var(--text-secondary)]">resources\ambience\CREDITS.md</code>.
                          </p>
                        </div>
                      </div>
                    </section>
                  </div>
                )}
              </div>
            </main>

            {/* Right Panel: Now Playing + Queue (consistent right padding/gutter) */}
            <aside className={`panel panel-scroll slide flex w-80 shrink-0 flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-2xl p-4 pr-3 ${panel ? '' : 'closed'}`}>
              <div className="flex items-center justify-between pr-0.5">
                <span className="text-[12px] font-bold tracking-wider text-[var(--text-secondary)] uppercase">Now Playing</span>
                <span className="inline-flex items-center gap-2">
                  {now && now.kind !== 'link' && <EqBars active={playing} bars={5} />}
                  {now?.kind === 'link' && <span className="badge">Embed</span>}
                </span>
              </div>

              {now ? (
                <div className="relative mr-0.5 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#181c1a] p-3">
                  {now.art ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-6 bg-cover bg-center opacity-30 blur-2xl"
                      style={{ backgroundImage: `url("${now.art}")` }}
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-60"
                      style={{ background: 'radial-gradient(240px 180px at 50% 20%, rgba(29, 185, 84, 0.16), transparent 72%)' }}
                    />
                  )}

                  <div className="relative">
                    {frame ? (
                      <>
                        <iframe
                          key={now.url}
                          src={frame}
                          title={now.title}
                          allow="autoplay; encrypted-media"
                          referrerPolicy="strict-origin-when-cross-origin"
                          className="h-64 w-full shrink-0 rounded-xl border border-white/10 bg-black"
                        />
                        <button className="pill mt-2.5 w-full !py-1.5 !text-[12px]" onClick={() => window.api.open(now.url)}>
                          Open in browser <ExternalLink size={12} />
                        </button>
                      </>
                    ) : (
                      <Art src={now.art} size="aspect-square w-full shadow-xl" />
                    )}

                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[16px] font-bold leading-snug text-[var(--text-primary)]">{now.title}</div>
                        <div className="truncate text-[12.5px] text-[var(--text-secondary)]">{now.artist}</div>
                        {now.album && <div className="truncate text-[11.5px] text-[var(--text-muted)]">{now.album}</div>}
                      </div>
                      {now.url && (
                        <button
                          className={`icon shrink-0 ${isNowSaved ? '!text-[#1db954]' : ''}`}
                          aria-label={isNowSaved ? 'Remove from library' : 'Save to library'}
                          onClick={() => toggleLibrary(now)}
                        >
                          <Heart size={17} fill={isNowSaved ? 'currentColor' : 'none'} />
                        </button>
                      )}
                    </div>

                    {nowError && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-black/35 px-2.5 py-2 text-[11px] text-amber-200">
                        <span className="truncate" title={nowError}>{nowError}</span>
                        <button
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/30 px-2 py-0.5 font-bold hover:bg-amber-400/15"
                          onClick={() => retryTrack(now)}
                        >
                          <RotateCw size={10} /> Retry
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="relative mr-0.5 overflow-hidden rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ background: 'radial-gradient(200px 120px at 50% 0%, rgba(29, 185, 84, 0.1), transparent 70%)' }}
                  />
                  <div className="relative flex flex-col items-center">
                    <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.08] bg-[#181c1a]">
                      <EqBars active={false} bars={5} />
                    </div>
                    <p className="text-[13.5px] font-bold text-[var(--text-primary)]">Nothing playing</p>
                    <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">
                      Pick a track from Search or Library to see artwork and live status here.
                    </p>
                  </div>
                </div>
              )}

              {/* Queue with quick actions */}
              <div className="mt-1 flex min-h-0 flex-1 flex-col pr-0.5">
                <div className="mb-2 flex items-center justify-between gap-1">
                  <button
                    className="flex items-center gap-1.5 rounded-lg px-1 py-1 text-[12px] font-bold tracking-wider text-[var(--text-secondary)] uppercase hover:text-[var(--text-primary)]"
                    onClick={() => setShowQueue(!showQueue)}
                  >
                    <span className="tabular">Queue ({queue.length})</span>
                    <ChevronDown size={14} className={`transition-transform ${showQueue ? '' : '-rotate-90'}`} />
                  </button>
                  {queue.length > 0 && (
                    <div className="flex items-center gap-0.5">
                      <button
                        className="icon !p-1"
                        title="Save queue as playlist"
                        aria-label="Save queue as playlist"
                        onClick={saveQueueAsPlaylist}
                      >
                        <ListPlus size={14} />
                      </button>
                      <button
                        className="icon !p-1 hover:!text-red-300"
                        title="Clear queue"
                        aria-label="Clear queue"
                        onClick={clearQueue}
                      >
                        <Trash2 size={13.5} />
                      </button>
                    </div>
                  )}
                </div>

                <div className={`slide flex flex-col gap-1 p-0.5 ${showQueue ? '' : 'closed'}`}>
                  {queue.length === 0 ? (
                    <p className="rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-4 text-center text-[11.5px] text-[var(--text-muted)]">
                      Queue is empty
                    </p>
                  ) : (
                    queue.map((t, i) => {
                      const isCurrent = i === pos;
                      return (
                        <div
                          key={(t.url || t.title) + '-' + i}
                          data-queue-menu
                          className={`group relative flex shrink-0 items-center gap-2 rounded-xl border p-1.5 transition-colors ${isCurrent ? 'border-[#1db954]/28 bg-[#1db954]/[0.09]' : 'border-transparent hover:bg-white/[0.05]'}`}
                        >
                          <button
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            onClick={() => setPos(i)}
                          >
                            {/* Cleanly clipped mini-cover with centered active indicator */}
                            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg">
                              <Art src={t.art} size="h-9 w-9" className="!rounded-lg" />
                              {isCurrent && t.kind !== 'link' && (
                                <div className="absolute inset-[1px] grid place-items-center rounded-[7px] bg-black/55">
                                  <EqBars active={playing} bars={3} />
                                </div>
                              )}
                            </div>
                            <span className="min-w-0 flex-1">
                              <span className={`block truncate text-[12.5px] font-bold ${isCurrent ? 'text-[#3cd371]' : 'text-[var(--text-primary)]'}`}>{t.title}</span>
                              <span className="block truncate text-[11px] text-[var(--text-muted)]">{t.artist}</span>
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <span className="tabular text-[10.5px] text-[var(--text-muted)] group-hover:hidden">
                              {t.kind === 'link' ? 'Embed' : time(seconds[t.url] || t.duration)}
                            </span>
                            {i > 0 && (
                              <button
                                className="icon hidden !p-1 group-hover:grid"
                                title="Move to top"
                                aria-label="Move to top"
                                onClick={() => moveQueueItemToTop(i)}
                              >
                                <ArrowUpToLine size={13} />
                              </button>
                            )}
                            <button
                              className="icon hidden !p-1 hover:!text-red-300 group-hover:grid"
                              title="Remove from queue"
                              aria-label="Remove from queue"
                              onClick={() => removeQueueItem(i)}
                            >
                              <X size={13} />
                            </button>
                            <button
                              className="icon !p-1"
                              aria-label="Queue item menu"
                              onClick={() => setQueueMenu(queueMenu === i ? null : i)}
                            >
                              <MoreHorizontal size={13} />
                            </button>
                          </div>

                          {queueMenu === i && (
                            <div className="popover-in absolute right-1 top-11 z-20 w-44 overflow-hidden rounded-xl border border-white/[0.12] bg-[#1b201e] p-1 shadow-2xl">
                              {i > 0 && (
                                <button className="block w-full rounded-lg px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-white/[0.08]" onClick={() => moveQueueItemToTop(i)}>
                                  Move to top
                                </button>
                              )}
                              <button className="block w-full rounded-lg px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-white/[0.08]" onClick={() => removeQueueItem(i)}>
                                Remove
                              </button>
                              <button className="block w-full rounded-lg px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-white/[0.08]" onClick={() => { setQueueMenu(null); saveQueueAsPlaylist(); }}>
                                Save as playlist
                              </button>
                              <button className="block w-full rounded-lg px-3 py-1.5 text-left text-[12px] text-red-300 hover:bg-red-500/10" onClick={clearQueue}>
                                Clear queue
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </aside>
          </div>

          {/* Bottom Player Bar */}
          <footer className="panel grid grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)_minmax(0,1.25fr)] items-center gap-3 rounded-2xl bg-[var(--bg-player)] px-4 py-2.5">
            {/* Left: Current track + quick library toggle */}
            <div className="flex min-w-0 items-center gap-3">
              <Art src={now?.art} size="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-bold text-[var(--text-primary)]">{now?.title ?? 'Nothing playing'}</div>
                <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                  {now ? (now.kind === 'link' ? 'Use the player on the right' : now.artist) : 'Ready when you are'}
                </div>
              </div>
              {now?.url && (
                <button
                  className={`icon shrink-0 ${isNowSaved ? '!text-[#1db954]' : ''}`}
                  aria-label={isNowSaved ? 'Remove from library' : 'Save to library'}
                  title={isNowSaved ? 'Saved in library' : 'Save to library'}
                  onClick={() => toggleLibrary(now)}
                >
                  <Heart size={16} fill={isNowSaved ? 'currentColor' : 'none'} />
                </button>
              )}
            </div>

            {/* Center: Transport + custom scrubber with hover preview */}
            <div className="flex flex-col items-center">
              <div className="mb-1 flex items-center justify-center gap-3">
                <button className="icon !p-1.5" aria-label="Previous" disabled={!queue.length} onClick={() => step(-1)}>
                  <SkipBack size={18} />
                </button>
                <button
                  className="grid h-9 w-9 place-items-center rounded-full bg-[#f2f5f3] text-[#09100b] shadow-sm transition hover:scale-105 hover:bg-white disabled:opacity-35 disabled:hover:scale-100"
                  aria-label={loadingTrack && !pendingPause ? 'Loading track' : playing ? 'Pause' : 'Play'}
                  disabled={!now || now.kind === 'link'}
                  onClick={toggle}
                >
                  {loadingTrack && !pendingPause
                    ? <Loader2 size={17} className="animate-spin motion-reduce:animate-none" />
                    : playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="translate-x-[1px]" />}
                </button>
                <button className="icon !p-1.5" aria-label="Next" disabled={!queue.length} onClick={() => step(1)}>
                  <SkipForward size={18} />
                </button>
              </div>

              <div className="flex w-full max-w-xl items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                <span className="tabular w-9 text-right">{time(at) === '–:––' ? '0:00' : time(at)}</span>
                <div
                  className="relative flex flex-1 items-center"
                  onMouseMove={e => {
                    if (!length) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
                    setHoverSeek({ ratio, pct: ratio * 100 });
                  }}
                  onMouseLeave={() => setHoverSeek(null)}
                >
                  {hoverSeek && length > 0 && (
                    <div
                      className="tabular pointer-events-none absolute -top-7 z-10 -translate-x-1/2 rounded-md border border-white/15 bg-[#1d2220] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--text-primary)] shadow-lg"
                      style={{ left: `${hoverSeek.pct}%` }}
                    >
                      {time(hoverSeek.ratio * length)}
                    </div>
                  )}
                  <input
                    className="klang-range w-full"
                    type="range"
                    aria-label="Seek"
                    min="0"
                    max={length || 0}
                    step="0.1"
                    disabled={!now || now.kind === 'link' || !length}
                    value={at}
                    style={fillStyle(at, length)}
                    onChange={e => { if (deck()) deck()!.currentTime = +e.target.value; }}
                  />
                </div>
                <span className="tabular w-9">{time(length)}</span>
              </div>
            </div>

            {/* Right: EQ popover + Ambience mixer popover + Sleep timer + Mini-Player + Panel + Volume */}
            <div className="flex items-center justify-end gap-1">
              {/* Compact EQ button & popover */}
              <div className="relative" ref={eqPopoverRef}>
                <button
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1.5 text-[11px] font-bold transition-colors ${eqActive || normalize ? 'border-[#1db954]/35 bg-[#1db954]/12 text-[#5ce088]' : 'border-white/[0.08] bg-white/[0.03] text-[var(--text-secondary)] hover:border-white/[0.14] hover:text-[var(--text-primary)]'}`}
                  aria-label="Equalizer"
                  aria-expanded={eqPopover}
                  title="9-band Equalizer & Normalizer"
                  onClick={() => { setEqPopover(o => !o); setAmbPopover(false); setSleepPopover(false); }}
                >
                  <SlidersHorizontal size={13} />
                  <span>EQ</span>
                  {eqActive && <span className="h-1.5 w-1.5 rounded-full bg-[#1db954]" />}
                </button>

                {eqPopover && (
                  <div className="popover-in absolute bottom-11 right-0 z-30 w-[348px] rounded-2xl border border-white/[0.12] bg-[#161a18] p-4 shadow-2xl">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[var(--text-primary)]">Equalizer (9-band)</span>
                      <button className="pill !px-2.5 !py-1 !text-[10.5px]" onClick={() => applyPreset('flat')}>
                        <RotateCcw size={10} /> Reset
                      </button>
                    </div>

                    <div className="mb-2.5 flex flex-wrap gap-1">
                      {(['flat', 'bass', 'vocal', 'night'] as const).map(pid => (
                        <button
                          key={pid}
                          className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold transition-colors ${eq.preset === pid ? 'border-[#1db954]/35 bg-[#1db954]/15 text-[#6ee395]' : 'border-white/[0.08] bg-[#0f1211] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                          onClick={() => applyPreset(pid)}
                        >
                          {EQ_PRESETS[pid].label}
                        </button>
                      ))}
                    </div>

                    <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-[#0f1211] p-1">
                      {([['music', 'Music only'], ['master', 'Master']] as const).map(([s, label]) => (
                        <button
                          key={s}
                          className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition-colors ${eq.scope === s ? 'bg-[#1db954] text-[#09100b]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                          onClick={() => setEq(prev => ({ ...prev, scope: s }))}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="mb-2.5 grid grid-cols-9 gap-0.5 rounded-xl border border-white/[0.06] bg-[#0f1211] px-1.5 py-2.5">
                      {EQ_LABELS.map((freqLabel, i) => (
                        <div key={freqLabel} className="flex flex-col items-center gap-0.5">
                          <span className="tabular text-[9.5px] font-bold text-[var(--text-secondary)]">
                            {eq.gains[i] > 0 ? `+${eq.gains[i]}` : eq.gains[i]}
                          </span>
                          <div className="eq-slider-wrap">
                            <input
                              type="range"
                              className="eq-range"
                              min="-12"
                              max="12"
                              step="0.5"
                              aria-label={`${freqLabel} Hz gain`}
                              value={eq.gains[i]}
                              onChange={e => setBandGain(i, +e.target.value)}
                            />
                          </div>
                          <span className="tabular text-[9.5px] text-[var(--text-muted)]">{freqLabel}</span>
                        </div>
                      ))}
                    </div>

                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.07] bg-[#0f1211] px-3 py-2 text-[11.5px]">
                      <span className="font-bold text-[var(--text-primary)]">Normalize volume</span>
                      <input type="checkbox" className="h-3.5 w-3.5 accent-[#1db954]" checked={normalize} onChange={() => setNormalize(n => !n)} />
                    </label>
                  </div>
                )}
              </div>

              {/* Quick Ambience Mixer popover */}
              <div className="relative" ref={ambPopoverRef}>
                <button
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1.5 text-[11px] font-bold transition-colors ${activeAmbience.length && !ambientMuted ? 'border-[#1db954]/35 bg-[#1db954]/12 text-[#5ce088]' : 'border-white/[0.08] bg-white/[0.03] text-[var(--text-secondary)] hover:border-white/[0.14] hover:text-[var(--text-primary)]'}`}
                  aria-label="Ambience mixer"
                  aria-expanded={ambPopover}
                  onClick={() => { setAmbPopover(o => !o); setEqPopover(false); setSleepPopover(false); }}
                  title="Quick Ambience mixer"
                >
                  <CloudRain size={13} />
                  <span className="tabular">{activeAmbience.length}</span>
                </button>

                {ambPopover && (
                  <div className="popover-in absolute bottom-11 right-0 z-30 w-80 rounded-2xl border border-white/[0.12] bg-[#161a18] p-3.5 shadow-2xl">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-[12.5px] font-bold text-[var(--text-primary)]">Ambience Mixer</span>
                      <button
                        className={`pill !px-2.5 !py-1 !text-[10.5px] ${ambientMuted ? '!border-amber-400/30 !bg-amber-400/10 !text-amber-200' : ''}`}
                        onClick={() => setAmbientMuted(m => !m)}
                      >
                        {ambientMuted ? 'Unmute' : 'Mute all'}
                      </button>
                    </div>

                    <div className="mb-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#101312] px-2.5 py-1.5">
                      <Volume2 size={14} className="shrink-0 text-[var(--text-muted)]" />
                      <input
                        className="klang-range always-thumb flex-1"
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        aria-label="Master ambience volume"
                        value={master}
                        style={fillStyle(ambientMuted ? 0 : master, 1)}
                        onChange={e => { setMasterVolume(+e.target.value); setAmbientMuted(false); }}
                      />
                      <span className="tabular w-8 text-right text-[11px] font-bold text-[var(--text-secondary)]">
                        {ambientMuted ? 'Off' : `${Math.round(master * 100)}%`}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      {AMBIENCE.map(([id, label, Icon]) => {
                        const c = mix[id] ?? { volume: 0.5, on: false };
                        const ready = files.includes(id);
                        return (
                          <div key={id} className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 transition-colors ${c.on ? 'border-[#1db954]/25 bg-[#1db954]/[0.07]' : 'border-transparent hover:bg-white/[0.04]'}`}>
                            <button
                              disabled={!ready}
                              className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border transition-colors ${c.on ? 'border-[#1db954]/40 bg-[#1db954]/20 text-[#46d978]' : 'border-white/[0.08] bg-[#101312] text-[var(--text-muted)]'}`}
                              aria-label={`${c.on ? 'Turn off' : 'Turn on'} ${label}`}
                              onClick={() => channel(id, c.volume, !c.on)}
                            >
                              <Icon size={13} />
                            </button>
                            <span className={`w-24 truncate text-[11.5px] font-bold ${c.on ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>{label}</span>
                            <input
                              className="klang-range flex-1"
                              type="range"
                              min="0"
                              max="1"
                              step="0.01"
                              disabled={!ready}
                              aria-label={`${label} volume`}
                              value={c.volume}
                              style={fillStyle(c.on ? c.volume : 0, 1)}
                              onChange={e => channel(id, +e.target.value, true)}
                            />
                            <span className="tabular w-8 text-right text-[10.5px] text-[var(--text-muted)]">
                              {ready ? `${Math.round(c.volume * 100)}%` : '—'}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      className="pill mt-3 w-full !py-1.5 !text-[11.5px]"
                      onClick={() => { setAmbPopover(false); go('Ambience'); }}
                    >
                      Open full Ambience tab
                    </button>
                  </div>
                )}
              </div>

              {/* Sleep timer */}
              <div className="relative" ref={sleepPopoverRef}>
                <button
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-1.5 text-[11px] font-bold transition-colors ${sleepEnd ? 'border-[#1db954]/35 bg-[#1db954]/12 text-[#5ce088]' : 'border-transparent text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]'}`}
                  aria-label="Sleep timer"
                  aria-expanded={sleepPopover}
                  title="Sleep timer"
                  onClick={() => { setSleepPopover(o => !o); setAmbPopover(false); setEqPopover(false); }}
                >
                  <Moon size={14} />
                  {sleepEnd && <span className="tabular text-[10.5px]">{formatCountdown(sleepLeft)}</span>}
                </button>

                {sleepPopover && (
                  <div className="popover-in absolute bottom-11 right-0 z-30 w-44 rounded-2xl border border-white/[0.12] bg-[#161a18] p-2 shadow-2xl">
                    <div className="px-2 pb-1.5 pt-0.5 text-[11px] font-bold tracking-wider text-[var(--text-muted)] uppercase">Sleep timer</div>
                    {[15, 30, 60].map(mins => (
                      <button
                        key={mins}
                        className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-bold text-[var(--text-primary)] hover:bg-white/[0.08]"
                        onClick={() => { setSleepEnd(Date.now() + mins * 60000); setSleepPopover(false); setStatus(`Sleep timer set for ${mins} min.`); }}
                      >
                        {mins} minutes
                      </button>
                    ))}
                    {sleepEnd && (
                      <button
                        className="mt-1 block w-full rounded-lg border-t border-white/[0.08] px-2.5 py-1.5 pt-2 text-left text-[12px] font-bold text-amber-200 hover:bg-white/[0.06]"
                        onClick={() => { setSleepEnd(null); setSleepPopover(false); setStatus('Sleep timer canceled.'); }}
                      >
                        Cancel timer
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                className="icon !p-1.5"
                aria-label="Mini-Player"
                title="Compact Always-on-Top Mini-Player"
                onClick={() => void toggleMini(true)}
              >
                <Minimize2 size={15} />
              </button>

              <button
                className={`icon !p-1.5 ${panel ? '!bg-white/[0.06] !text-[#3cd371]' : ''}`}
                aria-label="Toggle Now Playing"
                title="Toggle Now Playing & Queue"
                onClick={() => setPanel(!panel)}
              >
                <PanelRight size={16} />
              </button>

              <button className="icon !p-1.5" aria-label="Mute" onClick={() => setMuted(!muted)}>
                {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>

              <input
                className="klang-range w-20"
                type="range"
                aria-label="Volume"
                min="0"
                max="1"
                step="0.01"
                value={muted ? 0 : volume}
                style={fillStyle(muted ? 0 : volume, 1)}
                onChange={e => { setVolume(+e.target.value); setMuted(false); }}
              />
            </div>
          </footer>
        </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
