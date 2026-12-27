# HANDOFF — Klang (formerly Soundroom)

## Context & Goal
- Public Windows desktop music player **Klang** (formerly **Soundroom**), built on Electron + `electron-builder`, distributed as `.exe` / custom installer.
- Current local workspace: `C:\Users\leptorez\Загрузки\soundroom-desktop-v4\soundroom` (contains `assets`, `dist`, `dist-electron`, `node_modules`, `release`, `src`, `package.json`, `README`).
- Previous Claude session paused due to usage limit while checking Inno Setup dark styling and writing/compiling the custom Windows installer.

## Current State (v3 / v4)
- Real bundled ambience loops via `extraResources` (`assets/ambience/**`) instead of Web Audio synthesis; preserve `CREDITS.md`.
- Local library playback and full-track streaming/matching via `yt-dlp` and `ffmpeg` (no `YOUTUBE_KEY` / backend API keys).
- Smooth tab and side-panel transitions (respecting reduced motion).
- Customizable local/global shortcuts with Russian + Latin letter layout support, conflict warnings, reset, and global media key toggle.
- Spotify import creates a `(YouTube)` playlist copy via `yt-dlp` matching (with progress/cancel and fallback browser link for unmatched tracks); Spotify iframe embed is preview-only and must not auto-play full tracks.

## Pending Work (Installer & Packaging)
- Finish and verify the custom dark-themed Windows installer (Inno Setup or practical wrapper) and wire build script(s) in `package.json` (e.g., `dist:installer`).
- Support optional check/install of `yt-dlp` and `ffmpeg`, Desktop/Start Menu shortcuts, live install log, and clear Windows SmartScreen note for unsigned builds.
- Preserve user config (shortcuts, mixer levels, playlists) across upgrades; uninstall should remove binaries and ask before deleting user data.

## Guardrails for Agent (Gemini Helium)
- Audit existing files and `electron-builder` config before editing.
- Do not break `assets/ambience/**` + `CREDITS.md` packaging, `yt-dlp`/`ffmpeg` resolution, or existing config persistence.
- Report exact file changes, single build command, and verification checklist (fresh install, upgrade, uninstall).