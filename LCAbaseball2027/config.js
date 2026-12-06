/* One pack. Each object in player.seasons becomes one card in that pack.
   Add a new season by inserting another object in the array (newest first). */
window.PACK = {
  set: "baseball",
  city: "Frisco, TX",
  storageKey: "cardpack-demo:opened:v1",
  player: {
    slug: "gabriel",
    first: "Gabriel",
    last: "Montanari",
    bats: "L",
    throws: "L",
    gradYear: "2028",
    ht: "5'10\"",
    wt: "185",
    bio: "card #1 in the pack. bio, real stats and highlight reels drop here soon",
    meas: [["60 yd", "—"], ["exit velo", "—"], ["throw velo", "—"], ["pop / home to 1st", "—"]],
    gallery: [
      "img/g-jog.webp",
      "img/g-ready.webp",
      "img/g-batting.webp",
      "img/g-swing.webp",
      "img/g-base.webp",
      "img/g-green.webp",
      "img/g-throw.webp",
      "img/g-run.webp",
      "img/g-follow.webp",
      "img/g-dash.webp",
      "img/g-sprint.webp",
      "img/g-field.webp",
      "img/g-close.webp",
      "img/g-mates.webp",
      "img/g-extra-16.webp",
      "img/g-extra-17.webp",
      "img/g-extra-18.webp",
      "img/g-extra-19.webp",
      "img/g-extra-20.webp",
      "img/g-extra-21.webp",
      "img/g-extra-22.webp"
    ],
    seasons: [
      {
        id: "2027-lca",
        year: "2027",
        label: "2027 season",
        team: "Legacy Christian Academy",
        teamShort: "LCA",
        teamLockup: "Legacy Christian Academy (LCA)",
        city: "Frisco, TX",
        logo: "img/lca-crest.png",
        eagle: "img/lca-eagle.png",
        colors: { primary: "#154734", accent: "#ffb81c" },
        num: "3",
        pos: "1B/OF",
        posLong: "first base / outfield",
        photo: "img/g-hero.webp",
        rarity: "gold",
        serial: "1/1",
        hue: 42,
        kind: "hit",
        stats: [["2025", 24, 71, 26, 6, 2, 18, 9], ["2026", 28, 84, 33, 9, 4, 25, 12]]
      }
      /* Later season example — paste as another object in this array (newest first).
         One pack holds every season card. Fill in the real year and team when known.
         Known for later: green pinstripe Eagles look (#11, and #12 once), and a red travel-ball uniform.
      ,{
        id: "eagles-11",
        year: "20XX",
        label: "20XX season",
        team: "Team Name",
        teamShort: "Eagles",
        teamLockup: "Team Name",
        city: "",
        logo: "",
        eagle: "",
        colors: { primary: "#154734", accent: "#ffb81c" },
        num: "11",
        pos: "1B/OF",
        posLong: "first base / outfield",
        photo: "",
        rarity: "chrome",
        serial: "",
        hue: 140,
        kind: "hit",
        stats: []
      }
      */
    ]
  }
};
