# Bizarre Duel

A free JoJo fan card battler: build a 7-card deck, fight the computer, or duel anyone online.
The website and its game server live in this one folder and run together as one free Cloudflare Worker.

```
tools/         build-assets.py: rebuilds src/assets.js (the list of website files) after adding a picture
public/        the website: index.html (menu, deck builder), battle.html (the battle), all card pictures
src/index.js   the game server: multiplayer rooms, Find a match, cheat checks
wrangler.jsonc Cloudflare settings
```

Free game, no money. JoJo names and art belong to Araki / Shueisha, so don't sell it or add ads.

---

Play it at **https://play.bizarreduel.workers.dev**

---

## How multiplayer stays fair

The battle runs on both players' screens in step ("lockstep"). The server is the referee:

- **Server dice.** Every move is sent to the server first. The server stamps it with a fresh random number, and both screens roll that move's dice from it. Nobody can know or pick the dice before their move is locked in.
- **No take-backs.** A player's list of moves can only grow. Editing earlier moves stops the match.
- **Rules check.** Each screen checks the other player's moves against the same rules as the buttons (enough energy, a partner to tag, and so on). A move that breaks them stops the match.
- **Screen check.** After every move, both screens report every card's HP and energy. If they differ, someone edited their game, and the server calls the match off on both screens.
- **Rooms.** Two players per room, roles set by the server, random 5-letter codes. A dropped connection gets 20 seconds to reconnect and carry on.

A cheater can only fool their own screen, and the match is stopped as soon as it shows.

---

## Adding new cards

The server never needs to change for a new card. A card lives in two places:

1. **`public/index.html`**, the `CARDS` list near the top of the script: number, name, stand, picture, colours. This is what the deck builder shows.
2. **`public/battle.html`**, the `F` list (fighter stats: HP, ATK, DEF, SPD, signature move and its cost) and `DECKMAP` (card number > fighter). A brand-new signature move also needs its code in the `sig` object.
3. Put the picture (jpg or webp) in `public/`, then run `python3 tools/build-assets.py` so it's bundled into the Worker.

Easiest way: ask Claude in the JoJo card game project, like the cards so far ("add a card for …"). Claude updates both files. Claude then puts the update live.
