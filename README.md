# Looksmaxx

A private, offline-first PWA for tracking appearance goals with consistent progress photos.
It installs to your phone's home screen, opens full-screen and works without a connection.
**Everything stays on your device:** no account, no backend, photos are never uploaded.

Live: **https://kkinnit-o8.github.io/Looxr/**

- **Steps** (in order, each unlocks the next): Clear skin → Tan skin with contour → White teeth
- **Progress tasks** (start any time): Grow brows, Grow lashes, Grow hair
- **Camera** with a face template, a "ghost" of your last photo, and an automatic crop to the
  part of the face each goal is about. Full and cropped photos are both saved.
- **Compare** any two photos side by side or with a before/after slider.
- **Settings**: photo reminder interval per goal ("Photo due" badges), export as .zip or share, reset.

Built with Vite, React, TypeScript, vite-plugin-pwa (Workbox) and Dexie (IndexedDB).

## Setup

Requires Node.js 20.19+ (the current LTS is best).

```bash
npm install
```

## Develop

```bash
npm run dev          # http://localhost:5173/Looxr/
```

The camera only works on `localhost` or over **HTTPS**, so to try it on your phone pick one of these:

1. **Use the deployed site.** Push to `main` and open https://kkinnit-o8.github.io/Looxr/ on your phone. This is the simplest option.
2. **HTTPS tunnel** to your dev server (the dev server already allows these hosts):
   ```bash
   npm run dev
   npx cloudflared tunnel --url http://localhost:5173     # or: ngrok http 5173
   ```
   Open the printed `https://….trycloudflare.com` address **plus `/Looxr/`** on your phone.
3. **Local network with a self-signed certificate.** Your phone and computer must be on the same Wi-Fi:
   ```bash
   npm run dev:phone    # prints https://<your-computer-ip>:5173/Looxr/
   ```
   Your phone will warn that the certificate isn't trusted. On iPhone tap *Show Details → visit this website*. On Android tap *Advanced → Proceed*.

The service worker is disabled in dev mode. Use `npm run build && npm run preview` to test offline and installation.

## Test

```bash
npm test             # Vitest: goal status rules, crop maths, reminders
```

## Build & preview

```bash
npm run build        # type-check + production build into dist/
npm run preview      # serves dist/ at http://localhost:4173/Looxr/ (same sub-path as GitHub Pages)
```

## Deploy (GitHub Pages)

1. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions** (one time).
2. Deploy with one tap, from your phone too: **Actions → Deploy to GitHub Pages → Run workflow**.
   Every push to the default branch (`main`, or whichever branch is default) also deploys automatically.
   [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) installs, tests, builds and deploys.
3. The site appears at `https://<username>.github.io/<repo-name>/`, here https://kkinnit-o8.github.io/Looxr/.
   The URL is also shown on the workflow run.

The base path is set in one place: `BASE_PATH` in [`vite.config.ts`](vite.config.ts) (currently `/Looxr/`).
Change it if you rename the repo, or set it to `/` for a `<username>.github.io` repo. Routing uses the URL hash
(`…/Looxr/#/goal/clear-skin`), so deep links and refreshes never 404 on GitHub Pages.

## Install on a phone

- **iPhone (Safari):** open the site → **Share** → **Add to Home Screen** → Add.
  Note: the home-screen app has its own storage, separate from Safari, so take your photos in the installed app.
- **Android (Chrome):** open the site → **⋮** → **Install app** (or use the install prompt / Settings → Install app).

## Project layout

```
src/
  config/goals.ts         goal names, order, tips, crop region per goal
  config/cropRegions.ts   crop rectangles, normalized 0–1 to the face template (tweak these)
  config/template.ts      face template geometry (oval and guides)
  lib/goalLogic.ts        pure status/unlock rules (+ tests)
  lib/crop.ts             pure screen→frame crop mapping (+ tests)
  lib/reminders.ts        "photo due" rules (+ tests)
  lib/camera.ts           getUserMedia + capture to canvas/JPEG
  lib/db.ts, lib/repo.ts  IndexedDB storage (Dexie) and actions
  screens/                Home, Goal, Camera, Compare, Photo, Settings
scripts/generate-icons.mjs  re-renders the app icons (needs Playwright)
```

## Data & privacy

Goals and photos are stored in IndexedDB on the device. Photos are stored as JPEG Blobs: the full mirrored
photo, the crop and a thumbnail. The app asks the browser for persistent storage (`navigator.storage.persist()`)
so the data isn't cleared when space is low. Uninstalling the app or clearing site data deletes everything, so use
**Settings → Export** for backups now and then.
