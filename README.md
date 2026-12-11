# jojo-game
it is just a fun game project of one of my favouraite animes- jojo's bizzare adventure.

## JoJo's Bizarre Card Duel

A browser card battle game. Everything is plain HTML, CSS and JavaScript with no build step: open any `index.html` in a browser.

| Folder | What it is |
| --- | --- |
| `menu/` | Title screen and main menu: animated deep-space background, Start game (Quickplay or 4 Stage Duel) and a seven-card deck builder |
| `battle/` | The battle: Quickplay (one vs one) or the 4 Stage Duel (three 2-vs-2 tag stages, then a buffed final), each card with an Attack, a Guard and a signature Stand move |
| `cards/` | The nine single trading cards: Jotaro, Dio, Jonathan, Joseph (flips to old Joseph), Josuke, Giorno, Jolyne, Johnny and Josuke (JoJolion) |

`index.html` at the top of the repo redirects to `menu/`.

### Notes

- The deck you build in the menu is saved in the browser's `localStorage` (key `jojoDeck`); the battle reads it from there or from a `#deck-001-002-...` link.
- The menu's mode links, the deck builder's "Open full card" links and the battle's "Main menu" links still point at the original claude.ai artifact pages, not at the folders in this repo.
- Fonts load from Google Fonts, so they need an internet connection.
