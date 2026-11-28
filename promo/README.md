# HoverTime promo videos

A 30-second promo with no sound (music is added afterwards in Canva). It shows the timer in a browser, a click on Float, then the Float window staying on top over a slide, an agenda, a class website and a brainstorm board while it counts down. Then all ten vibes appear with one short blurb, then the closing slide.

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

## Change it

Near the top of the script in `promo.html`:

- **Timing:** `T_START`, `T_FLOAT`, `T_AWAY`, `SCENES` (3.5 s each), `T_GRID`, `T_BLURB`, `T_OUT`, `T_FIN`. All are multiples of 0.5 s (beats at 120 BPM).
- **Vibes and colors:** `VIBES`. Look-alikes get different color settings so each reads on its own: Sand uses Rose, 8-bit uses Warm, Sci-Fi uses Amber. `HERO` sets which vibe floats over each screen, and `GRID` sets the order of the ten.
- **Screens under the Float window:** the `SCREENS` HTML (designed at 1920×1080). Keep the bottom-right corner clear for the window.
- **Layout per format:** `L` (browser size and page zoom, Float corner, grid rows, text sizes).
- **Blurb, tagline, small print:** the `blurb` and `outro` blocks in the HTML.

## What's claimed, and why it's safe

- "Free · No sign-up · No ads": the app has no account, payment or ad code. Its own page says the same.
- "Floats over your slides" is the app's own wording. Float needs desktop Chrome or Edge 116+.
- "Ten vibes, built-in music, and cards for your directions": these are in `index.html`.
- Nothing says "works offline" or "no tracking". There's an anonymous, cookie-free visit counter. The video strips that script so renders don't count as visits.
- The slides, agenda, website and board in the background are made-up examples, not real products.

## Gotchas

- Set CSS custom properties with `style.setProperty`, not `Object.assign`.
- Hide finished pieces with `display: none`, not `visibility: hidden`.
- The page must be served over http (not `file://`), so the app copies can share the promo page's origin.
- Chromium has a native `documentPictureInPicture`, so the stand-in is installed with `Object.defineProperty`. A plain assignment silently does nothing.
- Music plays silently inside the app copies (headless Chromium has no audio output). That's harmless; the video is silent.
