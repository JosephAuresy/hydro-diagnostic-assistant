/* Where a release goes along the river: the share of the water still in the river at each of the 81 main-stem channels of the Pecos model (window.PECOS_PROFILE, written by
 * bench/make_pecos_profile.py from the finished runs). Pure arithmetic on that table; the page never runs the model.
 *
 * Release at channel k (80 = site A, 69 = B, 44 = C, 1 = mouth): the share that is still in the river at a channel c downstream is F(c) / F(k), with F the profile of the nearest
 * simulated site at or above k (A for 80 to 70, B for 69 to 45, C for 44 down). At a site itself that is the run. Tested where it can be: the ratio from A against the real run of
 * B, and from A or B against the real run of C, differ by 0.2 points of percent at most (PECOS_PROFILE.eras[era].check_pts).
 * Several releases: the flows add (the run A + B + C at 4.2 MGD each is the mean of the three single-site shares, to the first decimal).
 * Vertex i of the river line is channel 81 - i; every array here is by vertex, upstream first. */
(function (root) {
  'use strict';
  var MGD = 0.0438126;
  var SRC = [['A', 80], ['B', 69], ['C', 44]];
  var PLACES = [{ key: 'orla', name: 'Orla gauge', ch: 79 }, { key: 'B', name: 'Pecos / Barstow (site B)', ch: 69 }, { key: 'grandfalls', name: 'Grandfalls gauge', ch: 57 },
                { key: 'girvin', name: 'Girvin gauge', ch: 43 }, { key: 'sheffield', name: 'Sheffield gauge', ch: 23 }, { key: 'mouth', name: 'Mouth at the Rio Grande', ch: 1 }];
  function P() { return root.PECOS_PROFILE; }
  function ready() { return !!(P() && P().channels && P().eras); }
  function chInfo(ch) { return P().channels[81 - ch]; }
  function km2ch(km) {                                   // the channel whose km is closest
    var best = 80, bd = 1e9;
    P().channels.forEach(function (c) { if (c.ch > 80 || c.ch < 1) return; var d = Math.abs(c.km - km); if (d < bd) { bd = d; best = c.ch; } });
    return best;
  }
  function from(k, era) {                                // share of a release at channel k, by vertex
    var prof = P().eras[era || 'recent'].share, src = 'A', i, out = [];
    k = Math.max(1, Math.min(80, k));
    SRC.forEach(function (s) { if (s[1] >= k) src = s[0]; });
    var F = prof[src], fk = F[81 - k];
    for (i = 0; i < 81; i++) { var c = 81 - i; out.push(c > k ? 0 : (fk > 0 ? Math.min(1, F[i] / fk) : 0)); }
    return { share: out, src: src };
  }
  function mix(rel, era) {                               // rel = [{ch, mgd}] ; added flow (m3/s) by vertex and the total released (m3/s)
    var add = [], tot = 0, i;
    for (i = 0; i < 81; i++) add.push(0);
    rel.forEach(function (r) { var f = from(r.ch, era).share, q = r.mgd * MGD; tot += q; for (i = 0; i < 81; i++) add[i] += q * f[i]; });
    return { add: add, total: tot };
  }
  function at(arr, ch) { return arr[81 - ch]; }
  function losses(share, k) {                            // stretches of the river where the share drops: [{ch0, ch1, km0, km1, drop}] (drop in share points of the release, 0 to 1)
    var out = [], cur = null, j0 = 81 - k, i;
    for (i = j0 + 1; i < 81; i++) {
      var prev = i === j0 + 1 ? 1 : share[i - 1], dr = prev - share[i];
      if (dr >= 0.005) {
        if (cur && cur.last === i - 1) { cur.drop += dr; cur.ch1 = 81 - i; cur.km1 = P().channels[i].km; cur.last = i; cur.end = share[i]; }
        else { cur = { ch0: 81 - i, ch1: 81 - i, km0: P().channels[i - 1].km, km1: P().channels[i].km, drop: dr, last: i, before: prev, end: share[i] }; out.push(cur); }
      }
    }
    out.forEach(function (l) { l.rel = l.before > 0 ? 1 - l.end / l.before : 0; });     // share of the water arriving at the stretch that is lost in it (the same whatever the release)
    return out;
  }
  function crossing(share, k, frac) {                    // first channel downstream of k where the share is at or below frac, or null
    for (var i = 81 - k + 1; i < 81; i++) if (share[i] <= frac + 1e-9) return P().channels[i];
    return null;
  }
  function places(k) { return PLACES.filter(function (p) { return p.ch < k; }); }
  function checkPts(era) { var c = P().eras[era].check_pts || {}; return Math.max(c['A->B'] || 0, c['A->C'] || 0, c['B->C'] || 0); }
  root.PecosReach = { ready: ready, chInfo: chInfo, km2ch: km2ch, from: from, mix: mix, at: at, losses: losses, crossing: crossing, places: places, checkPts: checkPts, MGD: MGD };
})(typeof window !== 'undefined' ? window : this);
