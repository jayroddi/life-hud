/* Shared GA4 boot for jayroddi.dev.
   Load this synchronously in <head> before the gtag.js tag so ?notjay
   opt-out (localStorage jr_ga_off / ga-disable-G-G8DYYL3KYM) is applied
   before config is queued. Strips mail-like query params from page_location. */
(function () {
  var ID = 'G-G8DYYL3KYM';
  var off = false;
  try {
    var u = new URL(location.href);
    var p = u.searchParams.get('notjay');
    if (p === '1' || p === '0') {
      try {
        if (p === '1') localStorage.setItem('jr_ga_off', '1');
        else localStorage.removeItem('jr_ga_off');
      } catch (e) {}
      u.searchParams.delete('notjay');
      try { history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) {}
    }
    off = localStorage.getItem('jr_ga_off') === '1';
  } catch (e) {}
  if (off) window['ga-disable-' + ID] = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  gtag('js', new Date());
  var loc = location.href;
  try {
    var url = new URL(loc);
    var drop = [];
    url.searchParams.forEach(function (v, k) {
      if (/mail/i.test(k) || v.indexOf('@') >= 0) drop.push(k);
    });
    drop.forEach(function (k) { url.searchParams.delete(k); });
    loc = url.href;
  } catch (e) {}
  gtag('config', ID, { page_location: loc });
})();
