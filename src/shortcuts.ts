export const ACTIONS = [
  ['toggle', 'Playback', 'Play / pause', ['Space', 'MediaPlayPause']], ['next', 'Playback', 'Next track', ['Alt+ArrowRight', 'MediaTrackNext']],
  ['prev', 'Playback', 'Previous track', ['Alt+ArrowLeft', 'MediaTrackPrevious']], ['forward', 'Playback', 'Seek +5s', ['ArrowRight']],
  ['back', 'Playback', 'Seek −5s', ['ArrowLeft']], ['up', 'Playback', 'Volume +5%', ['ArrowUp']], ['down', 'Playback', 'Volume −5%', ['ArrowDown']],
  ['mute', 'Playback', 'Mute', ['M']], ['find', 'Navigation', 'Focus search', ['Ctrl+F', 'Ctrl+K']],
  ['Search', 'Navigation', 'Search tab', ['1']], ['Library', 'Navigation', 'Library tab', ['2']], ['Ambience', 'Navigation', 'Ambience tab', ['3']],
  ['Playlists', 'Navigation', 'Playlists tab', ['4']], ['Settings', 'Navigation', 'Settings tab', ['5']], ['queue', 'Navigation', 'Toggle queue panel', ['Q']],
  ['ambient', 'Ambience', 'Mute all ambience', ['A']],
] as const;
export type Bindings = Record<string, string[]>;
export const defaults = (): Bindings => Object.fromEntries(ACTIONS.map(a => [a[0], [...a[3]]]));
/** Physical key codes are used for letters and digits, so shortcuts work on any keyboard layout. */
export function combo(e: KeyboardEvent) {
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return '';
  const key = /^(Key|Digit)/.test(e.code) ? e.code.replace(/^(Key|Digit)/, '') : e.key === ' ' ? 'Space' : e.key;
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', key].filter(Boolean).join('+');
}
export const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, select, [contenteditable]');
export const owner = (b: Bindings, key: string) => Object.keys(b).find(id => b[id].includes(key));
