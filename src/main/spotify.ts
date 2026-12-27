// Reads track names from Spotify's public embed page. This is unofficial and may break if the page changes.
export async function spotifyTracks(link: string) {
  const u = new URL(link), m = /(track|playlist|album)\/(\w+)/.exec(u.pathname);
  if (u.hostname !== 'open.spotify.com' || !m) throw new Error('Not a Spotify track, album or playlist link.');
  const r = await fetch(`https://open.spotify.com/embed/${m[1]}/${m[2]}`, { signal: AbortSignal.timeout(15000) });
  const raw = /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s.exec(await r.text())?.[1];
  const e = raw ? JSON.parse(raw).props?.pageProps?.state?.data?.entity : undefined;
  if (!e) throw new Error('Spotify did not share the track list. Open it in the browser instead.');
  const clean = (s: unknown) => String(s ?? '').replace(/\u00a0/g, ' ');
  const tracks = e.trackList
    ? e.trackList.map((t: any) => ({ title: clean(t.title), artist: clean(t.subtitle), duration: t.duration / 1000, url: `https://open.spotify.com/track/${String(t.uri).split(':').pop()}` }))
    : [{ title: clean(e.name ?? e.title), artist: (e.artists ?? []).map((a: any) => a.name).join(', '), duration: e.duration / 1000 || undefined, url: link }];
  return { name: clean(e.name ?? e.title), list: m[1] !== 'track', tracks };
}
