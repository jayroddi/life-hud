/* 11 DAILY QUOTE full screen: the Venice Beach mural from the old jayroddi.dev /quotes page.
   one gold star per daily quote, painted on the dark utility box. a star turns teal once this device has opened it
   (localStorage, same key and shape as the old page; nothing leaves the device, and a blocked store just means
   "seen" lasts until the page closes). a gold trail leads to the newest quote's larger star while it is out of view.
   loaded the first time the full screen opens (mural-quote.css + assets/mural/ come with it). */
const IMG_W = 2800, IMG_H = 1867;
const FACE_X = 0.46, FACE_Y = 0.44, OVERSCAN = 1.5;
const STAR_GAP = 72, DARK_CAP = 80;
const READ_KEY = 'codylarae.read';
const IMG_V = '10f1de1c';
/* dark-box star slots on mural.jpg (2800x1867), x,y pairs. precomputed once from the photo with the old page's own
   rule (inside the painted box, off the portrait, on dark pixels), so nothing is measured in the browser */
const SLOTS = [1935,344,2001,338,2021,336,2046,340,2070,338,1755,366,1772,360,1808,367,1816,368,1848,352,1867,352,1900,357,1925,361,1940,356,1966,362,1995,353,2012,360,2043,361,2061,355,1521,388,1537,379,1551,392,1586,386,1610,388,1625,392,1656,383,1676,391,1709,380,1727,377,1751,392,1771,379,1792,384,1818,391,1847,385,1878,381,1890,377,1914,380,1948,387,1964,377,1995,376,2024,387,2031,389,2060,390,1511,401,1527,399,1566,405,1584,405,1603,407,1642,406,1663,413,1685,408,1713,416,1727,406,1752,400,1767,405,1795,404,1829,417,1839,418,1874,418,1891,404,1910,403,1951,401,1965,416,1999,409,2016,409,2031,398,2062,407,902,436,1007,426,1060,435,1557,438,1585,438,1614,431,1637,440,1662,432,1688,426,1710,437,1731,432,1761,426,1779,432,1800,440,1833,428,1851,438,1876,431,1886,423,1928,425,1946,428,1974,438,1992,426,2008,432,2050,440,2065,431,753,465,775,461,797,464,817,455,832,461,869,463,893,449,903,452,933,454,952,460,977,447,1009,464,1032,449,1587,464,1609,466,1638,457,1650,452,1674,462,1709,457,1727,457,1751,449,1772,450,1790,452,1831,466,1845,457,1865,449,1896,454,1927,465,1944,454,1964,452,2001,449,2019,461,2040,462,2068,466,775,485,784,484,816,488,836,471,869,476,886,477,909,490,940,490,954,486,982,480,1016,479,1025,471,1589,472,1607,471,1632,483,1648,480,1677,482,1704,473,1735,477,1748,474,1773,476,1803,488,1816,478,1852,475,1876,474,1890,479,1911,478,1936,487,1971,487,1986,482,2023,474,2047,482,2068,482,767,503,795,505,811,496,832,505,858,503,897,503,921,509,931,511,967,508,988,497,1003,509,1632,494,1646,496,1688,497,1704,497,1728,496,1751,504,1784,506,1797,509,1830,510,1841,495,1869,507,1905,507,1913,506,1939,500,1963,499,1984,504,2023,499,2049,508,2057,503,765,537,800,527,819,537,837,526,863,534,893,526,917,534,944,533,957,524,986,520,1627,522,1652,537,1688,526,1713,528,1736,534,1749,538,1785,523,1809,518,1815,528,1838,532,1865,530,1894,527,1919,527,1950,536,1973,527,1986,529,2009,523,2031,522,2065,526,763,550,801,550,809,560,843,551,865,554,888,547,903,547,936,545,967,542,977,548,1646,550,1684,553,1695,551,1721,555,1758,544,1767,561,1799,552,1814,556,1846,554,1873,553,1894,551,1922,550,1947,543,1978,553,1998,546,2016,547,2042,543,2068,558,754,567,768,583,799,570,826,569,844,573,862,579,885,572,914,566,937,583,959,570,1685,586,1705,569,1726,586,1757,582,1780,583,1796,571,1824,580,1842,570,1875,578,1901,567,1919,581,1934,579,1964,575,1994,579,2009,576,2046,577,2073,578,761,591,791,608,821,602,847,601,854,597,897,596,904,608,941,593,1686,595,1713,605,1731,594,1753,610,1784,591,1792,599,1823,608,1851,602,1869,592,1898,600,1929,607,1954,593,1973,605,2001,598,2023,598,2045,594,2067,607,772,628,788,633,815,622,835,623,872,615,893,614,921,621,1712,619,1729,617,1758,629,1768,622,1798,618,1817,621,1845,615,1866,617,1903,618,1923,630,1953,620,1966,620,1998,633,2010,624,2048,634,2064,632,749,657,777,645,786,648,819,646,842,642,872,645,887,653,904,649,927,639,1710,653,1727,648,1759,641,1778,655,1793,657,1816,655,1855,639,1868,656,1904,648,1924,654,1937,656,1962,650,1985,643,2019,656,2034,648,2068,648,759,682,793,668,816,676,836,679,870,676,898,670,917,663,1706,675,1730,681,1749,664,1779,666,1806,664,1831,664,1850,674,1874,666,1891,663,1919,680,1944,668,1965,663,1988,681,2024,667,2048,671,2058,667,749,699,759,704,800,690,816,695,848,702,872,700,897,700,907,686,1728,697,1753,697,1781,705,1799,702,1819,694,1843,691,1875,695,1893,694,1921,698,1942,705,1977,697,1997,699,2024,696,2043,687,2058,699,775,716,800,712,820,728,847,727,868,711,883,712,1713,711,1737,719,1760,729,1769,728,1804,717,1817,721,1853,714,1868,718,1893,728,1916,713,1947,712,1977,714,1992,716,2025,712,2045,711,2064,712,752,744,761,740,801,750,809,746,849,738,870,746,892,746,1732,749,1762,746,1775,753,1790,736,1832,748,1849,745,1876,747,1897,752,1914,749,1949,747,1965,754,1998,749,2024,740,2040,743,2063,741,752,768,764,763,792,776,812,774,840,759,866,774,891,767,1732,774,1759,765,1767,766,1802,777,1820,760,1844,771,1869,765,1894,760,1929,765,1950,775,1970,760,1994,762,2021,762,2049,769,2056,770,771,797,782,789,814,793,841,791,860,801,878,796,1746,784,1771,801,1799,787,1828,788,1838,800,1881,801,1902,797,1918,800,1945,783,1977,798,1987,789,2019,796,2050,791,2069,801,777,815,784,812,817,811,839,819,863,813,1752,824,1771,825,1809,826,1824,819,1850,824,1872,819,1902,809,1924,816,1948,823,1976,825,1985,822,2013,826,2042,815,2061,813,770,846,792,848,821,837,849,831,870,830,885,843,1754,846,1786,834,1803,830,1815,847,1856,843,1864,839,1895,834,1925,834,1948,838,1971,835,1992,835,2010,839,2035,834,2059,841,765,860,795,871,821,861,836,861,863,870,1734,855,1759,862,1780,872,1805,859,1815,855,1853,863,1878,870,1903,868,1923,864,1939,873,1973,861,1997,869,2016,859,2044,859,2069,871,769,888,795,891,816,884,833,889,869,881,1747,893,1776,881,1795,883,1822,893,1845,888,1882,892,1900,884,1915,882,1934,892,1964,889,1991,878,2014,888,2045,886,2061,895,775,910,794,911,809,913,837,907,863,910,878,915,1743,909,1779,918,1796,909,1825,913,1845,914,1870,917,1887,908,1928,922,1944,911,1976,919,1998,920,2021,906,2044,906,2055,907,762,927,790,929,817,941,836,945,871,943,886,945,1733,937,1757,932,1783,932,1793,937,1827,931,1856,936,1876,932,1890,934,1923,944,1947,946,1975,940,1984,943,2023,941,2043,943,2066,937,760,963,783,969,820,960,835,956,870,968,883,967,1726,959,1751,955,1771,953,1800,957,1826,958,1845,960,1875,965,1903,968,1923,953,1953,967,1963,951,1988,951,2018,957,2045,969,2057,950,772,994,799,974,815,993,843,989,869,988,891,978,1726,983,1758,987,1771,989,1792,983,1818,988,1854,978,1871,974,1887,989,1923,980,1937,986,1973,977,2001,981,2022,989,2039,992,2057,989,766,999,785,1001,824,1016,831,1002,872,1013,890,1007,1734,1007,1743,1013,1771,1001,1797,1007,1828,1012,1858,1001,1863,1012,1906,1009,1918,1008,1945,1004,1962,1014,1984,1018,2008,999,2048,1008,2054,1009,768,1034,788,1034,822,1039,848,1041,863,1030,880,1022,1737,1038,1751,1039,1776,1030,1802,1025,1830,1030,1853,1035,1865,1032,1893,1027,1924,1041,1939,1037,1963,1031,1999,1038,2017,1028,2041,1040,2058,1038,758,1059,801,1048,807,1050,848,1065,859,1058,887,1056,905,1054,1712,1065,1729,1061,1754,1062,1783,1063,1806,1053,1822,1053,1852,1065,1872,1062,1890,1054,1927,1052,1940,1057,1978,1065,1997,1061,2025,1054,2034,1055,777,1079,792,1087,811,1078,837,1084,864,1088,891,1074,903,1074,1708,1087,1726,1082,1754,1072,1772,1072,1792,1080,1816,1081,1854,1076,1862,1084,1904,1086,1929,1083,1949,1083,1970,1070,1987,1071,2020,1083,2034,1083,2066,1081,767,1099,790,1113,825,1105,848,1108,867,1105,878,1111,907,1095,1706,1096,1725,1095,1754,1098,1768,1101,1808,1106,1827,1112,1852,1100,1868,1110,1899,1110,1923,1108,1941,1107,1968,1097,1998,1111,2007,1097,2046,1113,2071,1111,761,1129,798,1123,813,1126,841,1126,857,1137,892,1120,906,1125,929,1137,1710,1124,1735,1131,1760,1124,1785,1132,1805,1121,1825,1123,1854,1122,1864,1122,1906,1127,1927,1137,1951,1131,1975,1132,1999,1120,2007,1125,2030,1121,2063,1132,762,1149,795,1160,822,1162,848,1144,871,1151,878,1156,916,1158,935,1148,1683,1146,1697,1151,1731,1148,1761,1142,1780,1155,1792,1155,1818,1149,1842,1151,1878,1161,1893,1154,1924,1147,1934,1157,1974,1152,1987,1142,2012,1146,2049,1143,2068,1144,767,1171,795,1182,817,1179,840,1183,868,1185,886,1183,914,1174,940,1185,954,1176,1689,1184,1698,1174,1738,1169,1754,1171,1783,1170,1794,1177,1824,1174,1854,1176,1877,1184,1898,1168,1922,1180,1942,1174,1960,1177,1998,1172,2021,1175,2041,1178,2057,1171,765,1207,797,1203,807,1206,833,1197,860,1200,883,1202,913,1205,939,1207,957,1204,1660,1209,1676,1204,1705,1205,1728,1203,1755,1205,1785,1195,1802,1202,1821,1209,1856,1201,1880,1198,1887,1206,1922,1209,1952,1198,1960,1204,2001,1205,2016,1194,2042,1193,2062,1193,760,1227,798,1219,809,1220,841,1229,871,1217,889,1232,921,1214,938,1223,954,1221,979,1228,1640,1229,1654,1226,1680,1232,1703,1221,1720,1222,1752,1225,1782,1225,1792,1220,1832,1220,1840,1225,1873,1221,1903,1220,1919,1227,1936,1227,1975,1224,1999,1215,2013,1220,2034,1232,2060,1230,768,1256,792,1242,823,1249,845,1243,856,1253,885,1247,918,1257,926,1249,960,1250,988,1241,1633,1239,1652,1258,1687,1252,1713,1250,1718,1253,1760,1242,1771,1250,1801,1244,1831,1250,1850,1257,1869,1242,1886,1257,1916,1242,1946,1240,1966,1252,1991,1252,2025,1239,2031,1251,2060,1245,777,1276,799,1274,821,1276,838,1275,860,1277,891,1265,912,1277,929,1267,959,1269,993,1274,1010,1267,1602,1275,1634,1274,1654,1269,1674,1263,1700,1274,1735,1263,1761,1267,1769,1275,1791,1267,1823,1277,1843,1275,1863,1276,1906,1267,1911,1272,1954,1266,1975,1265,1984,1276,2014,1273,2049,1264,2067,1269,763,1302,786,1301,807,1288,843,1289,862,1298,888,1302,917,1294,940,1292,968,1303,986,1296,1002,1300,1025,1295,1584,1303,1615,1299,1629,1304,1665,1287,1680,1291,1698,1301,1729,1296,1751,1305,1766,1301,1806,1295,1822,1304,1850,1305,1865,1300,1894,1302,1914,1291,1941,1292,1976,1305,1990,1288,2022,1291,2031,1305,2054,1300,765,1325,786,1325,821,1314,837,1310,856,1320,897,1319,910,1312,942,1329,955,1326,976,1328,998,1314,1039,1317,1057,1313,1560,1326,1577,1328,1602,1320,1642,1318,1649,1319,1688,1315,1712,1323,1736,1312,1748,1317,1785,1323,1797,1316,1823,1321,1839,1312,1867,1314,1889,1314,1927,1321,1945,1314,1978,1330,1993,1320,2015,1320,2049,1318,2055,1322,774,1346,787,1336,816,1346,842,1344,856,1337,897,1350,918,1346,936,1335,953,1351,978,1339,1013,1341,1032,1351,1054,1351,1074,1337,1538,1335,1569,1352,1578,1341,1609,1336,1624,1339,1656,1346,1685,1350,1708,1344,1721,1336,1756,1342,1775,1334,1802,1350,1826,1342,1857,1352,1873,1347,1903,1337,1911,1335,1935,1345,1959,1352,1991,1353,2012,1335,2038,1342,2059,1354,776,1377,794,1373,815,1364,843,1361,870,1370,895,1373,920,1367,942,1373,959,1371,980,1361,1016,1371,1041,1361,1049,1375,1079,1378,1112,1370,1120,1364,1488,1373,1519,1370,1534,1377,1565,1361,1577,1374,1614,1366,1623,1366,1655,1359,1686,1378,1707,1364,1720,1376,1754,1370,1771,1375,1806,1375,1824,1374,1845,1374,1872,1372,1895,1365,1914,1368,1949,1372,1974,1374,1999,1366,2025,1365,2041,1363,2059,1369,772,1397,797,1383,814,1387,834,1389,859,1402,887,1397,909,1384,936,1395,957,1395,986,1392,1011,1393,1022,1391,1051,1397,1072,1398,1112,1388,1133,1385,1152,1384,1171,1396,1497,1391,1502,1397,1541,1399,1567,1390,1577,1401,1610,1386,1630,1401,1652,1385,1670,1384,1701,1383,1725,1391,1755,1396,1778,1401,1798,1385,1828,1395,1847,1384,1878,1390,1889,1392,1917,1386,1948,1383,1972,1402,1995,1397,2008,1396,2044,1386,1038,1407,1180,1411,1223,1409,1407,1411,1438,1414,1472,1407,1515,1416,1569,1408,1635,1416,1650,1408,1703,1419,1726,1410,1775,1413,1800,1421,1817,1407,1869,1408,1891,1407,1926,1414,1939,1412,1968,1424,1986,1422,2022,1408,2050,1424,2066,1417];
const STAR_PATH = 'M12 1.15 14.1 9.9 22.85 12 14.1 14.1 12 22.85 9.9 14.1 1.15 12 9.9 9.9Z';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const keyOf = q => q.date + '\0' + q.text;
const spoken = iso => { const p = iso.split('-').map(Number); return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))); };
const hashUnit = n => { let x = Math.imul((n + 1) | 0, 374761393); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };

/* seen stars: a set of quote keys in localStorage. every access is guarded, so blocked storage (private modes, in-app browsers) only costs persistence */
function loadSeen() {
  try { const a = JSON.parse(localStorage.getItem(READ_KEY) || '[]'); return new Set(Array.isArray(a) ? a.filter(k => typeof k === 'string') : []); } catch (e) { return new Set(); }
}
function saveSeen(set) { try { localStorage.setItem(READ_KEY, JSON.stringify([...set])); } catch (e) {} }

/* same placement as the old page: oldest first, each star on the dark slot farthest from the others, past the box capacity the rest of the photo */
function spotsFor(list) {
  const slots = []; for (let i = 0; i < SLOTS.length; i += 2) slots.push({ x: SLOTS[i], y: SLOTS[i + 1] });
  const far = (x, y, placed, gap) => { const g2 = gap * gap; for (let i = 0; i < placed.length; i++) { const dx = placed[i].x - x, dy = placed[i].y - y; if (dx * dx + dy * dy < g2) return false; } return true; };
  const hunt = (placed, gap) => {
    let best = null, bs = -1;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]; if (!far(s.x, s.y, placed, gap)) continue;
      let near = 1e9; for (let p = 0; p < placed.length; p++) near = Math.min(near, Math.hypot(placed[p].x - s.x, placed[p].y - s.y));
      const sc = near + (hashUnit(i + 400) - 0.5) * 36; if (sc > bs) { bs = sc; best = s; }
    }
    return best;
  };
  const full = (i, placed) => {
    const g = 1.324717957244746, edge = 0.04;
    for (let k = 0; k < 48; k++) {
      const n = i + k * 97, u = (0.5 + (1 / g) * n) % 1, v = (0.5 + (1 / (g * g)) * n) % 1;
      const x = (edge + u * (1 - edge * 2)) * IMG_W, y = (edge + v * (1 - edge * 2)) * IMG_H;
      if (far(x, y, placed, k < 24 ? STAR_GAP : STAR_GAP * 0.55)) return { x, y };
    }
    const u = (0.5 + (1 / g) * i) % 1, v = (0.5 + (1 / (g * g)) * i) % 1;
    return { x: (edge + u * (1 - edge * 2)) * IMG_W, y: (edge + v * (1 - edge * 2)) * IMG_H };
  };
  const ordered = [...list].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1)), placed = [], map = new Map();
  ordered.forEach((q, i) => {
    let s = null;
    if (i < DARK_CAP) { s = hunt(placed, STAR_GAP) || hunt(placed, STAR_GAP * 0.62); }
    if (!s) s = full(i, placed);
    placed.push(s); map.set(keyOf(q), s);
  });
  return list.map(q => map.get(keyOf(q)));
}

export function create(ctx) {
  const body = ctx.body;
  body.innerHTML =
    '<svg class="mq-defs" width="0" height="0" aria-hidden="true" focusable="false"><symbol id="mq-star" viewBox="0 0 24 24"><path d="' + STAR_PATH + '"/></symbol></svg>' +
    '<div class="mq-vp" id="mq-vp" tabindex="-1" role="group" aria-label="venice beach mural. every star is one daily quote.">' +
      '<div class="mq-stage" id="mq-stage"><picture><source type="image/avif" srcset="assets/mural/mural.avif?v=' + IMG_V + '">' +
      '<img class="mq-img" id="mq-img" src="assets/mural/mural.webp?v=' + IMG_V + '" width="2800" height="1867" decoding="async" draggable="false" alt="Venice Beach mural of a laughing boy in thick black glasses, painted on a dark utility box, with the word Never beside him."></picture>' +
      '<div class="mq-sky" id="mq-sky"></div></div>' +
      '<div class="mq-guide" id="mq-guide" hidden aria-hidden="true"><div class="mq-g mq-gl"><i></i></div>' +
      [0, 1, 2, 3].map(n => '<div class="mq-g"><i style="--n:' + n + '"></i></div>').join('') + '</div>' +
    '</div>' +
    '<div class="mq-card" id="mq-card" hidden><div class="mq-sheet"><article class="mq-inner" id="mq-inner" role="dialog" aria-modal="true" aria-labelledby="mq-q" tabindex="-1"><time id="mq-d"></time><blockquote id="mq-q"></blockquote><p class="mq-by" id="mq-by"></p></article></div></div>';
  const $ = id => body.querySelector('#' + id);
  const vp = $('mq-vp'), stage = $('mq-stage'), img = $('mq-img'), sky = $('mq-sky'), guide = $('mq-guide'), card = $('mq-card'), inner = $('mq-inner');
  const gDots = [...guide.querySelectorAll('.mq-g')], gGlow = gDots[0], gTrail = gDots.slice(1);

  let seen = loadSeen(), list = [], sig = '', todayBtn = null, opener = null;
  let vw = 0, vh = 0, scale = 1, x = 0, y = 0, pinned = true, guideDone = false, kb = false, isOpen = false;
  let glide = 0, vx = 0, vy = 0, tX = 0, tY = 0, tT = 0, openedAt = 0;
  const ptrs = new Map(); let tap = null, moved = false, start = null, pinch = null;

  /* ---------- stars ---------- */
  function paint() {
    const rows = (ctx.quotes() || []).map(q => ({ date: String(q.date || ''), text: String(q.text || '').trim(), author: String(q.author || '').trim() })).filter(q => /^\d{4}-\d{2}-\d{2}$/.test(q.date) && q.text && q.author);
    const s = rows.map(q => keyOf(q) + '\0' + q.author).join('\n');
    if (s === sig && sky.firstChild) return;
    sig = s; list = rows; todayBtn = null;
    const spots = spotsFor(rows);
    sky.innerHTML = rows.map((q, i) => {
      const read = seen.has(keyOf(q)), today = i === 0 && !read;
      const u = hashUnit(i * 7 + q.date.length + q.text.length), v = hashUnit(i * 13 + 5);
      return '<button type="button" class="mq-star' + (read ? ' is-read' : today ? ' is-today' : '') + '" data-i="' + i + '" style="left:' + (spots[i].x / IMG_W * 100).toFixed(3) + '%;top:' + (spots[i].y / IMG_H * 100).toFixed(3) + '%;--d:' + (u * 2.4).toFixed(2) + 's;--dur:' + (0.85 + v * 1.15).toFixed(2) + 's" aria-haspopup="dialog" aria-label="' + esc((i === 0 ? "today's quote, " : 'quote for ') + spoken(q.date) + (read ? ', seen' : '')) + '"><svg class="mq-s" viewBox="0 0 24 24" aria-hidden="true"><use href="#mq-star"/></svg></button>';
    }).join('');
    todayBtn = sky.querySelector('.is-today');
    ctx.count.textContent = rows.length + (rows.length === 1 ? ' QUOTE' : ' QUOTES');
  }
  function markSeen(q, btn) {
    const k = keyOf(q);
    if (!seen.has(k)) { seen.add(k); saveSeen(seen); }
    btn.classList.add('is-read'); btn.classList.remove('is-today');
    btn.setAttribute('aria-label', btn.getAttribute('aria-label').replace(/(, seen)?$/, ', seen'));
    if (todayBtn === btn) todayBtn = null;
    dismissGuide();
  }

  /* ---------- camera ---------- */
  function limits() {
    const cw = vw / IMG_W, ch = vh / IMG_H, min = Math.min(cw, ch), cover = Math.max(cw, ch), max = Math.max(cover * 5, min * 4);
    return { min, max, initial: Math.min(max, Math.max(min, cover * OVERSCAN)) };
  }
  function clamp() {
    const sw = IMG_W * scale, sh = IMG_H * scale;
    x = sw <= vw + 0.5 ? (vw - sw) / 2 : Math.min(0, Math.max(vw - sw, x));
    y = sh <= vh + 0.5 ? (vh - sh) / 2 : Math.min(0, Math.max(vh - sh, y));
  }
  function apply() { stage.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + scale + ')'; updateGuide(); }
  function frame() {
    const L = limits(); scale = L.initial;
    x = vw / 2 - FACE_X * IMG_W * scale; y = vh / 2 - FACE_Y * IMG_H * scale; clamp();
    vp.style.setProperty('--mq-k', scale.toFixed(4));
    apply();
  }
  function hold(pw, ph) {
    const L = limits(), wx = (pw / 2 - x) / scale, wy = (ph / 2 - y) / scale;
    scale = Math.min(L.max, Math.max(L.min, scale)); x = vw / 2 - wx * scale; y = vh / 2 - wy * scale; clamp(); apply();
  }
  function zoomAt(cx, cy, next) {
    const r = vp.getBoundingClientRect(), L = limits(); cx -= r.left; cy -= r.top;
    next = Math.min(L.max, Math.max(L.min, next)); const wx = (cx - x) / scale, wy = (cy - y) / scale;
    scale = next; x = cx - wx * scale; y = cy - wy * scale; clamp(); apply();
  }
  function centerOn(btn) { x = vw / 2 - (parseFloat(btn.style.left) / 100) * IMG_W * scale; y = vh / 2 - (parseFloat(btn.style.top) / 100) * IMG_H * scale; pinned = false; clamp(); apply(); }
  let rafR = 0;
  const ro = new ResizeObserver(() => { if (rafR) return; rafR = requestAnimationFrame(() => { rafR = 0; measure(); }); });
  function measure() {
    const pw = vw, ph = vh; vw = vp.clientWidth; vh = vp.clientHeight;
    if (vw < 2 || vh < 2) return;
    if (pinned || !pw) frame(); else hold(pw, ph);
    reveal();
  }
  function reveal() {
    if (stage.classList.contains('is-ready') || !vw) return;
    const go = () => { stage.classList.add('is-ready'); updateGuide(); };
    if (img.complete && img.naturalWidth) go(); else img.decode ? img.decode().then(go, go) : img.addEventListener('load', go, { once: true });
  }

  /* ---------- the gold trail: four dots from the middle of the screen toward the larger star, a glow at the edge, until the star is in view ---------- */
  function dismissGuide() { if (guideDone) return; guideDone = true; guide.classList.add('is-gone'); setTimeout(() => { if (guideDone) guide.hidden = true; }, 680); }
  function updateGuide() {
    if (guideDone || !todayBtn || !stage.classList.contains('is-ready') || vw < 2) return;
    const px = x + (parseFloat(todayBtn.style.left) / 100) * IMG_W * scale, py = y + (parseFloat(todayBtn.style.top) / 100) * IMG_H * scale, pad = 36;
    if (px >= pad && py >= pad && px <= vw - pad && py <= vh - pad) { dismissGuide(); return; }
    const cx = vw / 2, cy = vh / 2, dx = px - cx, dy = py - cy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    let hit = Infinity;
    if (ux > 1e-4) hit = Math.min(hit, (vw - 20 - cx) / ux); else if (ux < -1e-4) hit = Math.min(hit, (20 - cx) / ux);
    if (uy > 1e-4) hit = Math.min(hit, (vh - 20 - cy) / uy); else if (uy < -1e-4) hit = Math.min(hit, (20 - cy) / uy);
    if (!Number.isFinite(hit) || hit < 8) hit = Math.min(vw, vh) * 0.42;
    [0.52, 0.68, 0.82, 0.95].forEach((f, i) => { gTrail[i].style.transform = 'translate3d(' + (cx + ux * hit * f).toFixed(1) + 'px,' + (cy + uy * hit * f).toFixed(1) + 'px,0)'; });
    gGlow.style.transform = 'translate3d(' + (cx + ux * hit).toFixed(1) + 'px,' + (cy + uy * hit).toFixed(1) + 'px,0)';
    if (guide.hidden) { guide.hidden = false; guide.classList.remove('is-gone'); }
  }

  /* ---------- pan, pinch, wheel, keys ---------- */
  function stopGlide() { if (glide) cancelAnimationFrame(glide); glide = 0; vx = vy = 0; }
  function track(px, py) {
    const n = performance.now(), dt = n - tT;
    if (dt > 0 && dt < 80) { vx = vx * 0.45 + ((px - tX) / dt) * 0.55; vy = vy * 0.45 + ((py - tY) / dt) * 0.55; } else if (dt >= 80) { vx = vy = 0; }
    tX = px; tY = py; tT = n;
  }
  function startGlide() {
    if (performance.now() - tT > 80) vx = vy = 0; /* the finger rested before lifting: no fling */
    if (reduce || Math.hypot(vx, vy) < 0.04) return;
    let last = performance.now();
    const step = now => {
      const dt = Math.min(34, now - last); last = now;
      if (dt <= 0) { glide = requestAnimationFrame(step); return; }
      const px = x, py = y; x += vx * dt; y += vy * dt;
      const d = Math.pow(0.92, dt / 16); vx *= d; vy *= d; clamp();
      if (Math.abs(x - px) > 0.2 && Math.sign(x - px) !== Math.sign(vx)) vx = 0;
      if (Math.abs(x - px) < 0.01) vx = 0; if (Math.abs(y - py) < 0.01) vy = 0;
      apply();
      if (Math.hypot(vx, vy) < 0.012) { glide = 0; return; }
      glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }
  const pts = () => { const a = [...ptrs.values()]; return { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
  vp.addEventListener('pointerdown', e => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || card.hidden === false) return;
    kb = false; vp.classList.remove('kb'); stopGlide();
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { vp.setPointerCapture(e.pointerId); } catch (err) {}
    if (ptrs.size === 1) { moved = false; tap = e.target.closest('.mq-star'); start = { x: e.clientX, y: e.clientY, ox: x, oy: y }; tX = e.clientX; tY = e.clientY; tT = performance.now(); }
    else if (ptrs.size === 2) { pinch = pts(); moved = true; tap = null; pinned = false; vp.classList.add('is-panning'); }
  });
  vp.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) {
      const m = pts(); x += m.x - pinch.x; y += m.y - pinch.y; const f = m.d / pinch.d; pinch = m; zoomAt(m.x, m.y, scale * f); return;
    }
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && dx * dx + dy * dy > (e.pointerType === 'mouse' ? 16 : 64)) { moved = true; tap = null; pinned = false; vp.classList.add('is-panning'); }
    if (!moved) return;
    x = start.ox + dx; y = start.oy + dy; track(e.clientX, e.clientY); clamp(); apply();
  });
  function up(e, cancelled) {
    if (!ptrs.delete(e.pointerId)) return;
    if (ptrs.size >= 1) { const p = [...ptrs.values()][0]; start = { x: p.x, y: p.y, ox: x, oy: y }; pinch = null; moved = true; tap = null; vx = vy = 0; return; }
    const star = tap, wasMoved = moved; tap = null; moved = false; pinch = null; vp.classList.remove('is-panning');
    if (!cancelled && !wasMoved && star) openStar(star); else if (wasMoved && !cancelled) startGlide();
  }
  vp.addEventListener('pointerup', e => up(e, false)); vp.addEventListener('pointercancel', e => up(e, true));
  vp.addEventListener('click', e => { const b = e.target.closest('.mq-star'); if (b && e.detail === 0) openStar(b); }); /* keyboard activation only: pointer taps open on pointerup */
  vp.addEventListener('wheel', e => {
    if (!card.hidden) return;
    e.preventDefault(); stopGlide(); pinned = false;
    let dx = e.deltaX, dy = e.deltaY; if (e.deltaMode === 1) { dx *= 16; dy *= 16; } else if (e.deltaMode === 2) { dx *= vw; dy *= vh; }
    if (e.ctrlKey) zoomAt(e.clientX, e.clientY, scale * Math.exp(-dy * 0.002)); else { x -= dx; y -= dy; clamp(); apply(); }
  }, { passive: false });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => vp.addEventListener(t, e => e.preventDefault(), { passive: false }));
  vp.addEventListener('dragstart', e => e.preventDefault());
  sky.addEventListener('focusin', e => { const b = e.target.closest('.mq-star'); if (kb && b) centerOn(b); });

  /* ---------- the quote card ---------- */
  function openStar(btn) {
    const q = list[+btn.dataset.i]; if (!q || performance.now() - openedAt < 450) return;
    openedAt = performance.now(); stopGlide();
    $('mq-d').dateTime = q.date; $('mq-d').textContent = q.date.replace(/-/g, '.');
    $('mq-q').textContent = q.text; $('mq-by').textContent = q.author;
    opener = btn; markSeen(q, btn);
    card.hidden = false; ctx.ovPush('qcard'); inner.focus({ preventScroll: true });
  }
  function closeCard() {
    if (card.hidden) return;
    card.hidden = true; ctx.ovDismiss('qcard');
    if (kb && opener) opener.focus({ preventScroll: true }); else vp.focus({ preventScroll: true });
    opener = null;
  }
  ctx.ovClosers.qcard = closeCard;
  card.addEventListener('click', e => { if (performance.now() - openedAt < 550) return; if (!inner.contains(e.target)) closeCard(); });

  ro.observe(vp);
  return {
    /* the overlay just became visible: reframe on the face, rebuild the stars if the quotes changed, run the trail again */
    open() { isOpen = true; paint(); pinned = true; guideDone = false; guide.classList.remove('is-gone'); guide.hidden = true; ctx.count.textContent = list.length + (list.length === 1 ? ' QUOTE' : ' QUOTES'); todayBtn = sky.querySelector('.is-today'); if (vp.clientWidth > 1) measure(); vp.focus({ preventScroll: true }); },
    /* hidden: stop the camera, drop the card; the stars keep their seen state */
    close() { isOpen = false; stopGlide(); ptrs.clear(); vp.classList.remove('is-panning'); if (!card.hidden) { card.hidden = true; ctx.ovDismiss('qcard'); } opener = null; },
    cardOpen: () => !card.hidden,
    closeCard,
    key(e) {
      if (e.key === 'Tab') { kb = true; vp.classList.add('kb'); return; }
      if (!card.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = e.shiftKey ? 140 : 72; let dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = st; else if (e.key === 'ArrowRight') dx = -st; else if (e.key === 'ArrowUp') dy = st; else if (e.key === 'ArrowDown') dy = -st; else return;
      e.preventDefault(); stopGlide(); pinned = false; x += dx; y += dy; clamp(); apply();
    },
    state: () => ({ scale, x, y, vw, vh, guideDone, today: !!todayBtn, stars: list.length, seen: seen.size, open: isOpen }),
  };
}
