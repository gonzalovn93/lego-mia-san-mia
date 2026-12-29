# ⚽ LEGO Strikers 5v5 — Mia San Mia Edition

A self-contained, **Super Mario Strikers-inspired** LEGO 5v5 arcade soccer game for the browser.
Zero image files, zero audio files, zero runtime dependencies — 100% procedural Canvas 2D visuals and Web Audio synthesis.

## Play

```powershell
npm start            # or double-click start.bat → http://localhost:5173
```

To play on a phone on the same Wi-Fi: `node server.js --host`, then open the printed network URL.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | `WASD` / Arrow keys | Floating joystick (left) |
| Pass (chains charge the ball!) / Switch defender | `Space` | **PASS** |
| Power Shot / **⚡ Hyper Strike** (when Hyper Ready, release in the gold sweet spot!) | Hold & release `J` or `Shift` | **SHOOT** (hold) |
| Sprint · tap **with ball** = **Spin-Deke** · tap **off-ball** = **Big-Hit Body Check** | `K` (also `L` for Deke) | **SPRINT** (DEKE/HIT) |
| Use held **LEGO Power-Up Item** | `Q` / `E` / `I` | **ITEM** |
| Pause / Mute / Skip Replay | `Esc` or `P` / `M` / `Space` | ⏸ / 🔊 / Tap |

## What's Inside
- **8 Selectable Clubs (Home vs. Away):** FC Bayern München, Borussia Dortmund, Real Madrid, FC Barcelona, Manchester City, Liverpool FC, Paris Saint-Germain, and Arsenal FC — each with 5 distinct LEGO minifigures, automatic clash-kit swaps, dynamic stadium theming (fans, LED boards, diamond facade panels, goal horns), and a signature Hyper Strike.
- **Super Mario Strikers Arcade Mode** (plus a **Classic 5v5** toggle):
  - **Ball-Charge Passing Combos:** Chaining passes and one-touch volleys supercharges the ball (`white → cyan → orange → white-hot plasma`) for faster, curvier shots.
  - **Big-Hit Body Checks & Electrified Walls:** Smash opponents on or off the ball into the electrified stadium boards for sparks, brick bursts, hit-stop impact frames, and dizzy stuns. (Checking off-ball opponents grants their team an item!)
  - **Spin-Deke & Ankle Breakers:** Tap `K` with the ball to spin-dodge through incoming tackles for a speed burst + ball charge.
  - **5 LEGO Power-Up Items:** Red Brick Shell (homing), Turbo Stud, Spiky LEGO Trap (*"STEPPED ON A LEGO!"*), Mega Minifig (1.45× unstoppable giant), and Cryo Freeze Bomb.
  - **Signature Hyper Strikes:** Fill your Hyper Meter or grab a golden Hyper Orb, hold Shoot in attack, hit the gold timing zone, and blast the keeper into the net (always counts for 1 goal).
  - **Sudden Death Golden Goal:** Tied after 2 halves? Next goal wins immediately!

## Tests
```powershell
npm run check   # syntax check of every module
npm test        # automated headless Chrome verification (desktop + mobile + Strikers mechanics)
```
