# HoverTime promo videos

A 30-second promo. The only sound is the app's own: the final-countdown ticks and the 8-bit finish at 0:00, with no music (music is added afterwards in Canva). Storyboard:

1. **0–5.3 s:** HoverTime in a browser tab, with the opening line "HoverTime: a simple, free, floating timer for presenters" on a dark, gently pulsing pill beside it (above it in vertical). The cursor clicks Start, then Float, and the timer pops out into its own window. It clicks the "Workshop slides" tab, then Present, and a turn-and-talk slide fills the screen. The timer stays on top, counting down.
2. **6–18.5 s:** the screen steps back a little so captions fit above it. The slide never changes, and the timer stays in its corner while it shows off. "10 vibes · 14 music tracks": it changes vibe every second, then the song changes twice with its button highlighted. "13 ready-made protocols": the camera moves in on the corner, and the window shows a Card with Most Important Point. "Plus other facilitation tools": the cursor clicks ⋯ to show Pair up, Break, Rotation, Full screen and Hide timer.
3. **18.5–25 s:** all ten vibes in a grid, counting down their last seconds, under the blurb "A free timer that floats over your slides / agenda / screen." (the last word flips). Ticks at 19, 20, 21 and 22 s; all ten reach 0:00 together at 23 s, each with its own finish, over the 8-bit "level complete" sound.
4. **25.5–30 s:** the closing slide: logo, "The no-prep facilitation timer that keeps you and your participants on track.", web address, and "Free · No sign-up · No ads".

The video runs **the real app**. `engine.js` loads copies of `../index.html` into the page and gives each copy:

- a clock the video controls. `performance.now`, `Date`, `requestAnimationFrame`, timers and CSS animations all follow it, so every frame is exact;
- its own settings: vibe, palette and colors;
- a stand-in for Chrome's Float window. The app's own Float code moves its timer panel into an iframe on the video stage, the same way it does in Chrome.

`render.js` serves the repo on a local port, steps `setTime(seconds)` frame by frame in headless Chromium, and pipes the frames to ffmpeg.

## Make a video

Needs Node with Playwright and ffmpeg (both are pre-installed in Claude Code cloud sessions). Fonts come from Google Fonts, so rendering needs network access. Run from the repo root:

```bash
node promo/render.js 169 hovertime-16x9.mp4
```

```bash
node promo/render.js 916 hovertime-9x16.mp4
```

| Format | Size | Notes |
|---|---|---|
| `169` | 1920×1080 | Horizontal |
| `916` | 1080×1920 | Vertical. Content stays out of the top 150 px and bottom 350 px |

To check stills before a full render, add a frame rate and times in seconds. It writes PNGs instead of a video. The clock only runs forward, so the times are sorted.

```bash
node promo/render.js 169 check 30 1.2 2.8 5 12.5 19 24.3 29
```

Each video render also writes `<name>-sound.wav` (the sound alone) and lays it under the video. To make just the sound:

```bash
node promo/render.js sound hovertime-sound.wav
```

## Change it

Near the top of the script in `promo.html`:

- **Timing:** `T_START`, `T_FLOAT`, `T_TAB`, `T_PRESENT`, `T_BACK`, `SWAPS`, `T_MUSIC`/`TRACKS`, `T_CARD`, `T_TOOLS`/`T_MORE`, `T_GRID`, `FLIPS`, `T_ZERO`, `T_OUT`, `T_FIN`. All are multiples of 0.5 s (beats at 120 BPM).
- **The grid's countdown:** grid copies are 1-minute timers (`GRID_LEN`) whose clocks run ahead, so they all hit 0:00 at `T_ZERO`.
- **Vibes and colors:** `VIBES`. Look-alikes get different color settings so each reads on its own: Sand uses Rose, 8-bit uses Warm, Sci-Fi uses Amber. `HERO` sets the vibes shown in the corner, in order (the last one opens a Card). `CAPS` holds the captions. `GRID` sets the order of the ten.
- **The slide and the editor:** the `SLIDE` HTML (designed at 1920×1080) and the editor markup. Keep the bottom-right corner clear for the timer.
- **Layout per format:** `L`. `cams` holds the camera positions (opening, desktop, stepped back for captions; the move-in for the ⋯ menu is `toolsCam`); `caps`, `grid`, `blurb` and `outro` hold the text and grid sizes. `FS` is the Float window's size on the desktop.
- **Sound:** `window.SFX` (tick times, finish time, and the track whose key the 8-bit finish plays in). `renderSound()` in `render.js` plays them through the app's own `AudioEngine.cueClick` and `cueFinaleChip`.
- **Opening line, blurb, closing line, small print:** the `intro`, `blurb` and `outro` blocks in the HTML.

## What's claimed, and why it's safe

- "Free · No sign-up · No ads": the app has no account, payment or ad code. Its own page says the same.
- "Floats over your slides" is the app's own wording. Float needs desktop Chrome or Edge 116+.
- "10 vibes", "14 music tracks", "13 ready-made protocols": counted in `index.html` (the `VIBES` list, the track `list` in module 3, and `PROTOCOLS` without Break). Not "each vibe has its own music": several vibes share a song set.
- Nothing says "works offline" or "no tracking". There's an anonymous, cookie-free visit counter. The video strips that script so renders don't count as visits.
- The slide editor, the slide and `slides.example.com` are made up. Nothing imitates PowerPoint, Keynote, Google Slides or Canva.

## Gotchas

- Set CSS custom properties with `style.setProperty`, not `Object.assign`.
- Hide finished pieces with `display: none`, not `visibility: hidden`.
- The page must be served over http (not `file://`), so the app copies can share the promo page's origin.
- Chromium has a native `documentPictureInPicture`, so the stand-in is installed with `Object.defineProperty`. A plain assignment silently does nothing.
- The canvases render at 2× (`dpr` in `engine.js`) so the zoomed-in timer stays sharp.
- Music plays silently inside the app copies (headless Chromium has no audio output). The sound in the video comes only from `renderSound()`.
