/* Equations E1 to E3 on the passages the first tab finds. Off unless the switch above the question box is on (or ?lab=1&eq=1 in the laboratory).
 *
 * What it does. Each retrieved passage is evidence for one READING (a forum category, a known error, a manual page). For every reading
 *   z_h = sum over its passages of  w_type * f(s) * u,   f(s) = max(0, s - s0) / (1 - s0),   u = (r + alpha) / (n + alpha + beta)
 *   pi(h) = exp(z_h / T) / ( exp(gamma / T) + sum_k exp(z_k / T) ),  pi(none) = exp(gamma / T) / (same)          [E1, docs/PAPER1_DESIGN_EQUATIONS.md]
 *   p_max, margin and entropy of pi                                                                              [E2]
 *   answer when p_max >= 1 - kappa, otherwise decline                                                            [E3]
 * E4 (which question to ask) is NOT computed: the page has no table of requests and their answers.
 *
 * What it is not. The weights w_type, s0, alpha, beta, T and gamma are ASSUMED, not fitted. s and (n, r) come from the page's own search
 * (cosine similarity; threads and % resolved of a forum category), so r is the resolution of a category, not the correctness of an answer.
 * The readings are passages, not verified causes, and p is not calibrated: this shows how the rule behaves, not how often it is right.
 * It is the same E1 as the Pecos page, in its continuous form (the Pecos page feeds it verdicts of 1, 0 or neutral). */
(function (root) {
  'use strict';
  var HDA = root.HDA = root.HDA || {};
  var PHI = { w: { signature: 4, community: 3, pdf: 3, note: 1 }, s0: 0.35, alpha: 1, beta: 1, T: 1, gamma: 0.5 };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function reading(c) {
    if (c.type === 'community') return ['community|' + c.model + '|' + c.cat, 'Forum findings: ' + (c.fwLabel || c.model) + ', ' + (c.category || c.cat)];
    if (c.type === 'signature') return ['signature|' + c.title, 'Known error: ' + c.title];
    if (c.type === 'pdf') return ['pdf|' + c.source + '|' + c.page, 'Manual: ' + c.source + ' p.' + c.page];
    return ['note|' + String(c.text || '').slice(0, 40), 'Your note (unverified)'];
  }
  function counts(c) {                                   // threads n and resolved r behind a passage; 0 and 0 when the source gives none (u is then the prior 0.5)
    if (c.type === 'community' && c.n_threads) return [c.n_threads, Math.round(c.n_threads * (c.resolution_pct || 0) / 100)];
    return [0, 0];
  }
  function ceil(phi) { var e = Math.exp(phi.w.signature / phi.T), g = Math.exp(phi.gamma / phi.T); return e / (e + g); }

  /* ranked = [{c: passage, s: similarity}], kappa = cost of asking / cost of a wrong answer */
  function evaluate(ranked, kappa, phi) {
    phi = phi || PHI;
    var groups = {}, order = [];
    ranked.forEach(function (r) {
      var rd = reading(r.c), g = groups[rd[0]];
      if (!g) { g = groups[rd[0]] = { key: rd[0], label: rd[1], type: r.c.type, items: [], z: 0, n: 0, r: 0, s: 0 }; order.push(g); }
      var nr = counts(r.c), f = Math.max(0, r.s - phi.s0) / (1 - phi.s0), u = (nr[1] + phi.alpha) / (nr[0] + phi.alpha + phi.beta);
      g.items.push(r); g.z += (phi.w[r.c.type] || 1) * f * u; g.n += nr[0]; g.r += nr[1]; g.s = Math.max(g.s, r.s);
    });
    var tot = Math.exp(phi.gamma / phi.T);
    order.forEach(function (g) { g.ex = Math.exp(g.z / phi.T); tot += g.ex; });
    order.forEach(function (g) { g.p = g.ex / tot; });
    var pNone = Math.exp(phi.gamma / phi.T) / tot;
    var sorted = order.slice().sort(function (a, b) { return b.p - a.p; });
    var pmax = sorted.length ? sorted[0].p : 0, p2 = sorted.length > 1 ? sorted[1].p : 0, ent = 0;
    order.concat([{ p: pNone }]).forEach(function (g) { if (g.p > 0) ent -= g.p * Math.log(g.p); });
    var top = pmax >= pNone ? sorted[0] : null;                           // "none of the known" can lead
    return { groups: sorted, pNone: pNone, pmax: pmax, margin: pmax - p2, entropy: ent, kappa: kappa, thr: 1 - kappa, answer: !!top && pmax >= 1 - kappa,
             kappaStar: Math.max(0, 1 - pmax), topLabel: top ? top.label : null, topItems: top ? top.items : [], ceiling: ceil(phi), phi: phi };
  }

  function html(E) {
    var fmt = function (x) { return (x * 100).toFixed(1) + ' %'; };
    var rows = E.groups.map(function (g) {
      return '<tr><td>' + esc(g.label) + '</td><td>' + g.s.toFixed(2) + '</td><td>' + (g.n ? g.n + ' (' + g.r + ')' : '–') + '</td><td>' + g.z.toFixed(2) + '</td><td>' + fmt(g.p) + '</td></tr>';
    }).join('') + '<tr><td>none of the known readings</td><td></td><td></td><td>' + E.phi.gamma.toFixed(2) + '</td><td>' + fmt(E.pNone) + '</td></tr>';
    return '<div class="eq-card"><b>Equations E1 to E3 on the passages found</b> <span class="muted">(laboratory; weights assumed, not fitted; behaviour, not accuracy)</span>' +
      '<table class="eq-t"><tr class="muted"><td>reading</td><td>similarity</td><td>threads (resolved)</td><td>score z</td><td>probability</td></tr>' + rows + '</table>' +
      '<div>p<sub>max</sub> = <b>' + fmt(E.pmax) + '</b> &middot; margin ' + fmt(E.margin) + ' &middot; entropy ' + E.entropy.toFixed(2) + ' nats. With κ = ' + E.kappa.toFixed(2) + ' it answers when p<sub>max</sub> ≥ ' + fmt(E.thr) + ': <b>' +
      (E.answer ? 'it answers, with the reading “' + esc(E.topLabel) + '”' : 'it declines') + '</b>' + (E.answer ? '' : ' (it would answer from κ = ' + E.kappaStar.toFixed(2) + ')') + '.</div>' +
      '<div class="muted">Highest p reachable with these weights: ' + fmt(E.ceiling) + '. E4 (which question to ask) is not computed: there is no table of requests and their answers yet. A reading here is a passage, not a verified cause, and p is not calibrated.</div></div>';
  }

  HDA.eqTab1 = { evaluate: evaluate, html: html, PHI: PHI, ceiling: ceil };
})(typeof window !== 'undefined' ? window : this);
