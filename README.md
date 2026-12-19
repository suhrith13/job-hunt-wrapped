# Job Hunt Wrapped

Drop in a job-tracker export (Simplify, LinkedIn, Huntr, Teal, any CSV/Excel) and get a Spotify-Wrapped-style story of your job hunt. Everything runs in the browser: files never leave the device.

## Files
- `index.html` – page structure and styles
- `app.js` – screens, story player, share card, caption
- `engine.js` – file-format detection, column mapping, dedupe, stats, personality tags (also runs in Node for tests)
- `music.js` – procedural soundtrack (Web Audio, 5 vibes, no audio files, nothing to license)
- `demo.json` – summary stats for the "See a real example" button (no raw rows)

## Run locally
Any static server works, e.g. `python -m http.server 8000`, then open http://localhost:8000.
(Opening index.html directly from disk blocks the demo fetch.)

## Deploy free on Cloudflare Pages
1. Push this folder to a GitHub repo (e.g. `suhrith13/job-hunt-wrapped`).
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Framework preset: None. Build command: (leave empty). Output directory: `/`.
4. After the first deploy: Custom domains → add `wrapped.suhrithadavi.com` (Cloudflare adds the DNS record if the domain is on Cloudflare).
5. Optional: turn on Cloudflare Web Analytics (free, no cookies) to count visitors.

## Test the engine
```
npm i papaparse
node -e "const E=require('./engine.js'),P=require('papaparse'),fs=require('fs');console.log(E.analyze(P.parse(fs.readFileSync('your.csv','utf8'),{header:true,skipEmptyLines:true}).data).tag)"
```
