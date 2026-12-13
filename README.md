# 🏁 Neon Road Rush

A fast, arcade-style highway dodger inspired by classic road-runner games, with a fresh neon look.
It runs in any modern browser on **mobile and laptop**, and needs **no build step, no frameworks and no asset files**.
All cars, scenery and effects are drawn in code, and all music and sound effects are made live with the Web Audio API.

## Features

- **7 levels**: Neon City, Sunset Desert, Frost Pass, Jungle Storm, Cyber Grid, Volcano Run, plus **Endless Highway**, which cycles through every zone.
- **6 unlockable cars**, each with its own look and stats (speed, handling, armour).
- **Shop**: permanent upgrades (Magnet, Shield, Nitro, Coin Doubler), consumables (Head Start, Second Chance) and a daily coin reward.
- **Power-ups**: Nitro (smash through traffic), Shield, Coin Magnet, extra Heart.
- **Hazards**: lane-changing cars with blinkers, trucks, bikes, police cars, cones, barriers and oil slicks.
- **Juice**: screen shake, particles, explosions, confetti, headlights, weather (snow, rain, embers), near-miss bonuses and a 1–3 star rating.
- **Audio**: synthwave soundtrack, engine hum that follows your speed, and effects for every action.
- **Progress auto-saves** in the browser (localStorage).

## Controls

| Action | Laptop | Mobile |
| --- | --- | --- |
| Steer | `←` `→` or `A` `D` | Tap the left or right half of the screen, or swipe |
| Pause | `P` or `Esc` | ❚❚ button |
| Start from menu | `Enter` / `Space` | PLAY |

## Run it locally

The game uses JavaScript modules, so open it through a small local web server rather than double-clicking `index.html`:

```bash
# Option 1 – Node.js (any recent version)
npx serve .

# Option 2 – Python
python -m http.server 8000
```

Then open the address shown (for example http://localhost:3000 or http://localhost:8000).
In VS Code you can also use the **Live Server** extension.

To test on your phone, make sure it is on the same Wi-Fi network and open `http://<your-computer-ip>:<port>`.

## Push to GitHub

```bash
cd neon-road-rush
git init
git add .
git commit -m "Neon Road Rush: first version"
git branch -M main
git remote add origin https://github.com/<your-username>/neon-road-rush.git
git push -u origin main
```

(Create the empty `neon-road-rush` repository on github.com first, without a README.)

## Deploy on Vercel

1. Go to https://vercel.com, sign in with GitHub and click **Add New → Project**.
2. Import the `neon-road-rush` repository.
3. Use these settings:
   - **Framework Preset:** `Other`
   - **Build Command:** leave empty
   - **Output Directory:** leave empty (the repository root is served)
4. Click **Deploy**. Every `git push` afterwards redeploys automatically.

On a phone, use your browser's **Add to Home Screen** option to install it like an app. It opens full-screen thanks to `manifest.webmanifest`.

## Project structure

```
neon-road-rush/
├── index.html            # page layout: canvas, HUD and all menu screens
├── css/style.css         # neon UI styling and animations
├── js/
│   ├── main.js           # app start-up, menus, garage, shop, HUD, input, game loop
│   ├── game.js           # gameplay: spawning, physics, collisions, power-ups, drawing the world
│   ├── render.js         # procedural art: cars, trucks, bikes, pickups, obstacles, scenery
│   ├── audio.js          # Web Audio synth: music sequencer, engine and sound effects
│   ├── data.js           # balancing: cars, prices, upgrades, levels and themes
│   └── storage.js        # save and load progress
├── assets/               # app icons
├── manifest.webmanifest  # "install as app" settings
└── vercel.json           # Vercel hosting settings
```

## Easy things to change (good first exercises)

- **Make a level easier or harder:** edit `distance`, `speed`, `density` and `laneChange` in `js/data.js`.
- **Add a new car:** add an entry to `CARS` in `js/data.js`. Try a new `color` with an existing `style`.
- **Change prices:** edit `price` and `cost` in `js/data.js`.
- **Add a new level theme:** copy a level in `LEVELS` and change the colours, `scenery` (`city`, `cactus`, `pine`, `palm`, `grid` or `rock`) and `weather` (`snow`, `rain`, `embers` or `null`).
- **Change the music:** edit `PROG` (chord notes) and `playStep()` in `js/audio.js`.

## About purchases

The shop uses **in-game coins** earned by playing, so no real money is involved.
If you later want to sell coin packs for real money, you'll need a backend. A common setup is:

1. Create products in **Stripe** and use **Stripe Checkout**.
2. Add a Vercel Serverless Function (`/api/checkout.js`) that creates the checkout session.
3. Add a webhook (`/api/stripe-webhook.js`) that verifies the payment and credits coins to a user account stored in a database (for example Vercel Postgres or Supabase).

Never grant purchased coins from browser-only code, because players can edit localStorage.
Also check the payment and app-store rules for any country you publish in.

## Credits

Original game code, graphics and sound, all generated procedurally.
Inspired by classic top-down arcade racers. Contains no third-party characters or trademarks.
