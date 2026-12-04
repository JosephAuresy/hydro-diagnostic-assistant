/* "How Check decides": the 16 states of the registered Pecos case (cut B), with the arithmetic of the equations E1 to E4 on screen.
 *
 * The signatures are what the checks of the Pecos session read from the model files (real). The actions, their accuracy and the costs of the ladder are ASSUMED (the data say so),
 * so what the page shows is the BEHAVIOUR of the equations, not their accuracy. The code is src/pecos_decision.js, which agrees with the registered Python runs on 5184 rows.
 * The user can change kappa (cost of asking / cost of a wrong answer), T, gamma and the form of E1 (corrected = registered; original = sensitivity). Nothing is sent anywhere. */
(function (root) {
  'use strict';
  var CELL = { 'CM-C': 'Contaminant movement, a crash', 'CM-I': 'Contaminant movement, improve the result', 'QL-I': 'Water quality, improve the result',
               'QN-E': 'Water quantity, explore the model', 'QN-I': 'Water quantity, improve the result' };
  var ROLE = { faulty: 'with the defect', corrected: 'defect corrected', clean: 'clean', negative_control: 'negative control (a change that must NOT be blamed)' };
  var DECISION = { 'answer': 'It answers with the leading cause.', 'report none found': 'It reports that it found no known cause.', 'ask then answer': 'It asks, then answers.',
                   'ask then report none found': 'It asks, then reports that it found no known cause.', 'ask then decline': 'It asks, then declines.', 'decline': 'It declines.' };
  var CSS = '#peCutB select,#peCutB input[type=range]{font:inherit;font-size:13px}' +
    '#peCutB select{background:var(--surface-1);color:var(--text);border:1px solid var(--border-strong);border-radius:8px;padding:5px 8px;max-width:100%}' +
    '#peCutB .cb-row{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin:8px 0;font-size:13px}' +
    '#peCutB .cb-row label{display:flex;gap:6px;align-items:center;color:var(--muted)}' +
    '#peCutB table{border-collapse:collapse;margin:4px 0;font-size:13px}#peCutB td,#peCutB th{padding:2px 12px 2px 0;text-align:left;font-weight:400;vertical-align:top}' +
    '#peCutB .cb-h{font-weight:700;margin:14px 0 2px}#peCutB .cb-k{font-size:12.5px}' +
    '#peCutB .cb-chip{display:inline-block;padding:0 8px;border-radius:999px;font-size:12px;border:1px solid var(--border-strong)}' +
    '#peCutB .cb-visible{background:var(--accent-bg);border-color:var(--accent)}#peCutB .cb-absent{color:var(--muted)}#peCutB .cb-best{font-weight:700}' +
    '#peCutB .cb-dec{margin-top:10px;padding:9px 12px;border-radius:10px;background:var(--surface-1);border:1px solid var(--border);font-size:14px}' +
    '#peCutB .cb-ev{color:var(--muted);font-size:12.5px;max-width:720px;word-break:break-word}' +
    '@media (max-width:640px){#peCutB .cb-row label{flex-wrap:wrap;min-width:0;max-width:100%}#peCutB select{min-width:0;width:100%}#peCutB table{display:block;overflow-x:auto;max-width:100%}}';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f(x, d) { return Number(x).toFixed(d == null ? 3 : d); }
  function pc(x) { return (x * 100).toFixed(1) + ' %'; }

  function mount(host) {
    var D = root.PECOS_CUTB, PD = root.PecosDecision;
    if (!D || !PD || !host) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var P = D.parameters, states = [];
    D.cells.forEach(function (c) { c.states.forEach(function (s) { states.push({ cell: c, state: s }); }); });
    var opt = '';
    D.cells.forEach(function (c) {
      opt += '<optgroup label="' + esc(c.id + ' · ' + (CELL[c.id] || '')) + '">' + c.states.map(function (s) { return '<option value="' + s.id + '">' + esc(s.id + ' (' + (ROLE[s.role] || s.role) + ')') + '</option>'; }).join('') + '</optgroup>';
    });
    host.innerHTML = '<h2>How Check decides: the 16 states of the Pecos case</h2>' +
      '<p class="muted">The equations E1 to E4 of the design, run on the 16 states of the registered case (the model cut at its dams). Each state is a version of the model with one known defect, the same model corrected, a clean one, or a change that must not be blamed. ' +
      '<b>What the checks read from the files is real</b> (checks of the Pecos session). <b>The actions, their accuracy and the costs are assumed.</b> So this shows how the equations behave, not how often they are right.</p>' +
      '<div class="cb-row"><label>State <select id="cbState">' + opt + '</select></label>' +
      '<label>κ <select id="cbK">' + P.kappa.map(function (k) { return '<option' + (k === 0.2 ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
      '<label>T <select id="cbT">' + P.T.map(function (k) { return '<option' + (k === 1 ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
      '<label>γ <select id="cbG">' + P.gamma.map(function (k) { return '<option' + (k === 0.5 ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></label>' +
      '<label>E1 form <select id="cbV"><option value="corrected">corrected (registered)</option><option value="original">original (sensitivity)</option></select></label></div>' +
      '<p class="muted cb-k">κ is the cost of asking divided by the cost of a wrong answer; the tool answers when its largest probability is at least 1 − κ. T and γ shape E1 (γ is the weight of “none of the known causes”). The registered grid has these values.</p>' +
      '<div id="cbOut"></div>';
    var $ = function (id) { return document.getElementById(id); };

    function render() {
      var sel = states.filter(function (x) { return x.state.id === $('cbState').value; })[0], cell = sel.cell, s = sel.state;
      var k = parseFloat($('cbK').value), T = parseFloat($('cbT').value), g = parseFloat($('cbG').value), v = $('cbV').value, s0 = 0.2;
      var r = PD.runState(cell, s, P, s0, T, g, k, v), d = r.detail, pi = {};
      d.pi0.forEach(function (x) { pi[x[0]] = x[1]; });
      var h = '<div class="cb-h">What the checks read from the files</div><table>' + cell.causes.map(function (c) {
        var ver = s.verdicts[c] !== undefined ? s.verdicts[c] : 'absent', ev = s.evidence[c];
        return '<tr><td><b>' + esc(c) + '</b></td><td><span class="cb-chip cb-' + ver.replace(' ', '') + '">' + ver + '</span></td><td class="cb-ev">' + (ev ? esc(ev) : '') + '</td></tr>';
      }).join('') + '</table>';
      h += '<div class="cb-k muted">The cause confirmed by the Pecos session: ' + (d.acceptable.length ? '<b>' + d.acceptable.map(esc).join(', ') + '</b>' : '<b>none (no known defect in this state)</b>') + '. ' +
        (s.remainder_unmeasured ? 'Not separable from the files: ' + pc(s.remainder_unmeasured) + '.' : '') + '</div>';
      // E1
      h += '<div class="cb-h">E1: from the evidence to a probability</div><table><tr class="muted"><td>cause</td><td>strength s</td><td>f(s)</td><td>confidence u</td><td>score z = 4·f·u</td><td>e<sup>z/T</sup></td><td>probability</td></tr>';
      d.calc.rows.forEach(function (x) {
        h += x.kept ? '<tr><td>' + esc(x.h) + '</td><td>' + f(x.s, 2) + '</td><td>' + f(x.f, 2) + '</td><td>' + f(x.u, 2) + '</td><td>' + f(x.z, 2) + '</td><td>' + f(x.ex, 2) + '</td><td>' + pc(pi[x.h]) + '</td></tr>'
                    : '<tr class="cb-absent"><td>' + esc(x.h) + '</td><td colspan="5">absent: it leaves the sum (probability 0)</td><td>0.0 %</td></tr>';
      });
      h += '<tr><td>none of the known causes</td><td colspan="4"></td><td>' + f(d.calc.noneEx, 2) + '</td><td>' + pc(pi.none) + '</td></tr></table>';
      // E2 E3
      var thr = 1 - k;
      h += '<div class="cb-h">E2 and E3: how sure, and what to do</div><div class="cb-k">Largest probability p_max = <b>' + pc(r.p_max_before) + '</b> (' + esc(r.top_before === 'none' ? 'none of the known causes' : r.top_before) + '), entropy ' + f(r.entropy_before, 2) +
        '. With κ = ' + k + ' it answers when p_max ≥ 1 − κ = ' + pc(thr) + '.</div>';
      // E4
      h += '<div class="cb-h">E4: which request first</div><table><tr class="muted"><td>request</td><td>value of the information</td><td>cost on the ladder</td><td>net value</td></tr>' + d.nvList.map(function (x) {
        return '<tr class="' + (x.action === d.best ? 'cb-best' : '') + '"><td>' + esc(x.action.name) + '</td><td>' + f(x.evoi) + '</td><td>' + f(x.cost, 2) + '</td><td>' + (x.nv >= 0 ? '+' : '') + f(x.nv) + '</td></tr>';
      }).join('') + '</table>';
      h += '<div class="cb-dec"><b>' + esc(DECISION[r.decision] || r.decision) + '</b>' + (r.asked ? ' It asks: <i>' + esc(r.asked) + '</i>.' : '') +
        ' Final cause: ' + esc(d.finalTop === 'none' ? 'none of the known causes' : d.finalTop) + (r.decision.indexOf('decline') >= 0 ? '' : r.final_is_right ? ' (right).' : ' (<b>wrong</b>).') +
        '<div class="cb-k muted">Cost if it reported at once: ' + f(r.cost_report_now, 2) + ' · if it always asked first: ' + f(r.cost_always_ask_first, 2) + ' · with this rule: ' + f(r.cost_E3_rule, 2) + '. A wrong answer costs 1, a decline ' + P.decline_cost + '.</div></div>';
      // the grid
      var n = 0, right = 0, dec = 0, none = 0;
      P.s0.forEach(function (a) { P.T.forEach(function (b) { P.gamma.forEach(function (c) {
        var q = PD.runState(cell, s, P, a, b, c, k, v); n++; if (q.final_is_right) right++; if (q.decision.indexOf('decline') >= 0) dec++; if (q.decision.indexOf('none found') >= 0) none++;
      }); }); });
      h += '<div class="cb-h">Across the registered grid of parameters</div><div class="cb-k">In this state, with κ = ' + k + ' and the ' + n + ' sets of s0, T and γ of the protocol (' + (v === 'corrected' ? 'corrected' : 'original') + ' form of E1): ' +
        '<b>' + Math.round(right / n * 100) + ' %</b> end on an acceptable answer, <b>' + Math.round(dec / n * 100) + ' %</b> decline' + (none ? ', ' + Math.round(none / n * 100) + ' % report that no known cause was found' : '') + '. ' +
        (v === 'corrected' ? 'In the corrected form s0 has no effect, so the ' + n + ' sets are really 9.' : '') + '</div>';
      if (D.apart && D.apart.length) h += '<div class="cb-k muted" style="margin-top:10px">Reported apart and not shown: ' + D.apart.map(function (a) { return esc(a.state + ' (' + a.why + ')'); }).join('; ') + '.</div>';
      $('cbOut').innerHTML = h;
    }
    ['cbState', 'cbK', 'cbT', 'cbG', 'cbV'].forEach(function (id) { $(id).onchange = render; });
    $('cbState').value = 'qne__sb154_found';
    render();
  }
  root.PecosCutB = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
