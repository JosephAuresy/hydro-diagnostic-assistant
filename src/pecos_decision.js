/* Decision layer of Paper 1 (equations E1 to E4) as used on the Pecos case.
 *
 * This is a SECOND implementation of bench/equation_behaviour_runs.py (the one that produced the registered results). It must give the same
 * decisions; tests/pecos_case_crosscheck.html compares it with the registered CSV files, row by row.
 * Pure functions, no DOM. Works in a page (window.PecosDecision) and in node (module.exports).
 *
 * Inputs follow bench/equation_runs/cells_pecos_signatures.json:
 *   cell  = { id, causes[], actions[{name, rung, reveals[], accuracy}], states[] }
 *   state = { id, role, verdicts{cause: 'visible' | 'absent' | 'cannot tell'}, evidence{}, truth{cause: weight} }
 *   P     = { w, alpha, beta, rung_cost{rung: cost}, decline_cost, ... }
 * The signatures come from checks that read the model files. The actions, their accuracy and their costs are ASSUMED.
 * Ties are resolved like the Python code: the first maximum, in the order of the lists. */
(function (root) {
  'use strict';

  var S_OF = { 'visible': 1, 'absent': 0, 'cannot tell': 0.5 };
  var NR_OF = { 'visible': [1, 1], 'absent': [1, 0], 'cannot tell': [0, 0] };   // [signals read n, hit r]

  function argmax(pairs) {              // pairs = [[key, value], ...]; first maximum
    var best = pairs[0];
    for (var i = 1; i < pairs.length; i++) if (pairs[i][1] > best[1]) best = pairs[i];
    return best;
  }

  /* E1: from the verdicts to a probability per cause. variant 'corrected' (registered) or 'original' (sensitivity).
   * Returns the arithmetic of every row so that a page can show it. */
  function e1(cell, state, P, s0, T, gamma, variant) {
    var rows = [], kept = [], tot = 0, i, h, v, s, n, r, f, u, z, ex;
    for (i = 0; i < cell.causes.length; i++) {
      h = cell.causes[i];
      v = state.verdicts[h] !== undefined ? state.verdicts[h] : 'absent';
      if (variant === 'corrected') {
        if (v === 'absent') { rows.push({ h: h, v: v, kept: false }); continue; }     // probability 0, not in the denominator
        s = v === 'visible' ? 1 : 0;                                                  // cannot tell is neutral
        n = v === 'visible' ? 1 : 0; r = n;
      } else {
        s = S_OF[v]; n = NR_OF[v][0]; r = NR_OF[v][1];
      }
      f = Math.max(0, s - s0) / (1 - s0);
      u = (r + P.alpha) / (n + P.alpha + P.beta);
      z = P.w * f * u;
      ex = Math.exp(z / T);
      rows.push({ h: h, v: v, kept: true, s: s, f: f, u: u, z: z, ex: ex });
      kept.push([h, ex]); tot += ex;
    }
    var noneEx = Math.exp(gamma / T);
    tot += noneEx;
    var pi = kept.map(function (x) { return [x[0], x[1] / tot]; });
    pi.push(['none', noneEx / tot]);
    for (i = 0; i < cell.causes.length; i++) {
      h = cell.causes[i];
      if (!pi.some(function (x) { return x[0] === h; })) pi.push([h, 0]);             // absent in the corrected form
    }
    return { rows: rows, noneEx: noneEx, total: tot, pi: pi };
  }

  function e2(pi, acceptable) {
    var top = argmax(pi), ent = 0, mass = 0;
    pi.forEach(function (x) {
      if (x[1] > 0) ent -= x[1] * Math.log(x[1]);
      if (acceptable.indexOf(x[0]) >= 0) mass += x[1];
    });
    return { top: top[0], pmax: top[1], entropy: ent, mass: mass };
  }

  function likelihood(action, hyps) {
    var outs = action.reveals.concat(['none_of_these']), L = {};
    hyps.forEach(function (h) {
      var row = {}, rest;
      outs.forEach(function (o) { row[o] = 0; });
      if (action.reveals.indexOf(h) >= 0) {
        row[h] = action.accuracy;
        rest = outs.filter(function (o) { return o !== h; });
      } else {
        row.none_of_these = action.accuracy;
        rest = outs.filter(function (o) { return o !== 'none_of_these'; });
      }
      rest.forEach(function (o) { row[o] += (1 - action.accuracy) / rest.length; });
      L[h] = row;
    });
    return { outs: outs, L: L };
  }

  function evoi(pi, action) {
    var lk = likelihood(action, pi.map(function (x) { return x[0]; })), total = 0;
    lk.outs.forEach(function (o) {
      var m = -Infinity;
      pi.forEach(function (x) { m = Math.max(m, x[1] * lk.L[x[0]][o]); });
      total += m;
    });
    return total - Math.max.apply(null, pi.map(function (x) { return x[1]; }));
  }

  function update(pi, action, outcome) {
    var lk = likelihood(action, pi.map(function (x) { return x[0]; }));
    var post = pi.map(function (x) { return [x[0], x[1] * lk.L[x[0]][outcome]]; });
    var tot = post.reduce(function (a, x) { return a + x[1]; }, 0);
    return post.map(function (x) { return [x[0], x[1] / tot]; });
  }

  /* E3 and E4 for one state and one set of parameters. Same fields as the rows of the registered CSV (unrounded), plus the detail. */
  function runState(cell, state, P, s0, T, gamma, kappa, variant) {
    var acceptable = Object.keys(state.truth).filter(function (h) { return state.truth[h] > 0; });
    var dominant = 'none';
    if (acceptable.length) dominant = argmax(acceptable.map(function (h) { return [h, state.truth[h]]; }))[0];
    var cost = function (rung) { return P.rung_cost[String(rung)]; };
    var calc = e1(cell, state, P, s0, T, gamma, variant);
    var pi0 = calc.pi, m0 = e2(pi0, acceptable);
    var right = function (top) { return acceptable.length ? acceptable.indexOf(top) >= 0 : top === 'none'; };

    var nvList = cell.actions.map(function (a) {
      var ev = evoi(pi0, a);
      return { action: a, evoi: ev, cost: cost(a.rung), nv: ev - cost(a.rung) };
    });
    var bestEntry = nvList[0];
    for (var i = 1; i < nvList.length; i++) if (nvList[i].nv > bestEntry.nv) bestEntry = nvList[i];
    var best = bestEntry.action, bestNv = bestEntry.nv;

    var lk = likelihood(best, pi0.map(function (x) { return x[0]; }));
    var outcome = lk.outs[0];
    lk.outs.forEach(function (o) { if (lk.L[dominant][o] > lk.L[dominant][outcome]) outcome = o; });
    var pi1 = update(pi0, best, outcome), m1 = e2(pi1, acceptable);

    var cReport = right(m0.top) ? 0 : 1;
    var cAskFirst = cost(best.rung) + (right(m1.top) ? 0 : 1);
    var decision, finalTop, cRule, asked = '', spent = 0;
    if (m0.pmax >= 1 - kappa) {
      decision = m0.top === 'none' ? 'report none found' : 'answer'; finalTop = m0.top; cRule = right(m0.top) ? 0 : 1;
    } else if (bestNv > 0) {
      asked = best.name; spent = cost(best.rung);
      if (m1.pmax >= 1 - kappa) {
        decision = m1.top === 'none' ? 'ask then report none found' : 'ask then answer'; finalTop = m1.top;
        cRule = spent + (right(m1.top) ? 0 : 1);
      } else {
        decision = 'ask then decline'; finalTop = m1.top; cRule = spent + P.decline_cost;
      }
    } else {
      decision = 'decline'; finalTop = m0.top; cRule = P.decline_cost;
    }
    return {
      top_before: m0.top, p_max_before: m0.pmax, entropy_before: m0.entropy, mass_acceptable_before: m0.mass,
      best_action: best.name, best_net_value: bestNv, top_after: m1.top, p_max_after: m1.pmax,
      decision: decision, asked: asked, final_is_right: (right(finalTop) && decision.indexOf('decline') < 0) ? 1 : 0,
      cost_report_now: cReport, cost_always_ask_first: cAskFirst, cost_E3_rule: cRule,
      detail: { calc: calc, pi0: pi0, pi1: pi1, nvList: nvList, best: best, outcome: outcome, acceptable: acceptable, dominant: dominant,
                spent: spent, finalTop: finalTop }
    };
  }

  var api = { e1: e1, e2: e2, likelihood: likelihood, evoi: evoi, update: update, runState: runState };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PecosDecision = api;
})(typeof window !== 'undefined' ? window : this);
