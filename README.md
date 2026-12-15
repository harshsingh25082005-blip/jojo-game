# Bizarre Duel

A free JoJo fan card battler: build a 7-card deck, fight the computer, or duel anyone online.
The website and its game server live in this one folder and go online together as one free Cloudflare Worker.

```
tools/         build-assets.py: rebuilds src/assets.js (the list of website files) after adding a picture
public/        the website: index.html (menu, deck builder), battle.html (the battle), all card pictures
src/index.js   the game server: multiplayer rooms, Find a match, cheat checks
wrangler.jsonc Cloudflare settings
```

Free game, no money. JoJo names and art belong to Araki / Shueisha, so don't sell it or add ads.

---

## 1. Try it on your own computer first

1. Install **Node.js** (the "LTS" version) from https://nodejs.org. Restart your computer if the commands below aren't found.
2. Open a terminal **in this folder**
   - Windows: open the folder in File Explorer, click the address bar, type `cmd`, press Enter.
   - Mac: right-click the folder in Finder > Services > New Terminal at Folder.
3. Run these once:
   ```
   npm install
   ```
4. Start the game (Python 3 is needed only if you add or remove a picture: run `python3 tools/build-assets.py` first, so the picture is bundled in):
   ```
   npm run dev
   ```
5. Open **http://localhost:8787** in your browser.
   - To test multiplayer, open a second window (or a private/incognito window, or a different browser) at the same address. In one, choose Start game > Multiplayer > Host a room. In the other, Join a room with the code. Or press **Find a match** in both.
6. Press `Ctrl + C` in the terminal to stop it.

Things worth checking: the title screen, deck builder, Quickplay, 4 Stage Duel, every signature move, and a full online match (both modes) to the end, including Rematch / Back to room.

---

## 2. Put it on the internet (free)

1. Make a free account at https://dash.cloudflare.com/sign-up
2. In the terminal in this folder:
   ```
   npx wrangler login
   ```
   A browser window opens. Click **Allow**.
3. Publish:
   ```
   npm run deploy
   ```
   It prints your game's address, like `https://bizarreduel.<your-name>.workers.dev`. That address already works for everyone, multiplayer included.

The live game is at https://bizarreduel.harshsingh25082005.workers.dev

Every time you change something, run `npm run deploy` again. It replaces the live version in a few seconds.

### Use bizarreduel.com (about $10.50 a year)

1. In the Cloudflare dashboard: **Domain Registration > Register Domains**, search `bizarreduel.com`, and buy it. Cloudflare sells at cost and renews at the same price.
2. Go to **Workers & Pages > bizarreduel > Settings > Domains & Routes > Add > Custom domain**, type `bizarreduel.com`, and save. Do the same for `www.bizarreduel.com` if you like.
3. After a few minutes, https://bizarreduel.com opens the game.

### What's free

Cloudflare's free plan gives 100,000 server requests a day. A whole online match is only a few requests (moves are grouped 20 to 1), so thousands of matches a day stay free. If it's ever exceeded, new rooms fail until midnight UTC; solo play keeps working.

---

## 3. How multiplayer stays fair

The battle runs on both players' screens in step ("lockstep"). The server is the referee:

- **Server dice.** Every move is sent to the server first. The server stamps it with a fresh random number, and both screens roll that move's dice from it. Nobody can know or pick the dice before their move is locked in.
- **No take-backs.** A player's list of moves can only grow. Editing earlier moves stops the match.
- **Rules check.** Each screen checks the other player's moves against the same rules as the buttons (enough energy, a partner to tag, and so on). A move that breaks them stops the match.
- **Screen check.** After every move, both screens report every card's HP and energy. If they differ, someone edited their game, and the server calls the match off on both screens.
- **Rooms.** Two players per room, roles set by the server, random 5-letter codes. A dropped connection gets 20 seconds to reconnect and carry on.

A cheater can only fool their own screen, and the match is stopped as soon as it shows.

---

## 4. Adding new cards

The server never needs to change for a new card. A card lives in two places:

1. **`public/index.html`**, the `CARDS` list near the top of the script: number, name, stand, picture, colours. This is what the deck builder shows.
2. **`public/battle.html`**, the `F` list (fighter stats: HP, ATK, DEF, SPD, signature move and its cost) and `DECKMAP` (card number > fighter). A brand-new signature move also needs its code in the `sig` object.
3. Put the picture (jpg or webp) in `public/`, then run `python3 tools/build-assets.py` so it's bundled into the Worker.

Easiest way: ask Claude in the JoJo card game project, like the cards so far ("add a card for …"). Claude updates both files. Then run `npm run dev` to try it, and `npm run deploy` to put it live.
