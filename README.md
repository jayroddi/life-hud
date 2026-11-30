# jayroddi.dev // life hud

static life dashboard + obsidian brain graph for https://jayroddi.dev. plain html/css/js, no framework, no build step, no tokens.

- `index.html`, `fui.css`, `fui.js`, `fonts/`
- `data/` kronos.json (life metrics, quotes), brain-layout.json (graph), snaps.json, spotify.json, terminal.json
- `assets/` daily snaps + spotify cover

data files are generated off-site and committed; nothing here calls a private api.
## lightbox rule (2026-11-30): newest at the bottom
- every lightbox is chronological with the newest at the bottom and opens on the newest: 05 snap (counter oldest 1/91 … newest 91/91, ↑ / wheel up / swipe down = earlier, ↓ = later, Home = oldest, End = newest), 08 terminal and 09 quote (lists open scrolled to the bottom, scroll up goes back in time; the terminal stays pinned to the bottom when new posts arrive)
- the snap lightbox frame has a fixed size (92vw × 92vh) and the photo is object-fit contained inside it, so the first snap lays out exactly like every other one (it used to hug the image and rendered tiny before decode)
- the dashboard stage has a thin dashed teal frame (`#stage::after`); quote byline on the 09 card is teal (dash + author) with the gold date
- overlays are sized to the visual viewport and touch targets / small text scale with `--ui` on zoomed-out phone layouts; the snap caption always sits directly under the photo and the up/down arrows are solid teal 44px+ buttons
