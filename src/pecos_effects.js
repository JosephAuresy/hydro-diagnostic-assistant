/* "Effects on the river": what a release of treated produced water does to the flow along the Pecos, from the daily flows of the runs, for two sets of years
 * (2022-2025, the default, and 2003-2009).
 *
 * Five views, all as the DIFFERENCE between a run and the same model without a release (window.PECOS_EFFECTS, made by bench/make_pecos_effects.py):
 *  1. how much of the release is still in the river, point by point along the 400 km;   2. the flow-duration curve with and without it, at one point (low flows especially);
 *  3. which site raises the low flow where (A, B or C, same volume);   4. the month-by-month change at one point;
 *  5. the OBSERVED river (USGS) with the change of the run added day by day: the one view that does not use the model's own flows.
 * Flow only; developer build of the model; the model's own flows are higher than the gauges' (said on the card), so changes are given in m3/s. No library: SVG made here. */
(function (root) {
  'use strict';
  var MGD = 0.0438126, built = false, E, R, ERA = 'recent', NS = 'http://www.w3.org/2000/svg';
  var MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  var CSS = '#peEffects .ef-row{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;margin:8px 0;font-size:13px}#peEffects .ef-row label{display:flex;gap:6px;align-items:center;color:var(--muted)}' +
    '#peEffects select{font:inherit;font-size:13px;background:var(--surface-1);color:var(--text);border:1px solid var(--border-strong);border-radius:8px;padding:5px 8px;max-width:100%}' +
    '#peEffects .ef-h{font-weight:700;margin:16px 0 2px}#peEffects .ef-k{font-size:12.5px}' +
    '#peEffects svg{width:100%;height:auto;display:block;max-width:760px}' +
    '#peEffects .ef-ax{stroke:var(--border-strong);stroke-width:1;fill:none}#peEffects .ef-grid{stroke:var(--border);stroke-width:1;stroke-dasharray:2 4}' +
    '#peEffects .ef-t{fill:var(--muted);font-size:11px}#peEffects .ef-tx{fill:var(--text);font-size:11.5px}' +
    '#peEffects .ef-base{stroke:var(--muted);stroke-width:2;fill:none}#peEffects .ef-run{stroke:var(--accent);stroke-width:2.5;fill:none}' +
    '#peEffects .ef-rel{stroke:var(--amber);stroke-width:2;stroke-dasharray:6 4;fill:none}' +
    '#peEffects .ef-dot{fill:var(--accent);stroke:var(--surface);stroke-width:2}#peEffects .ef-bar{fill:var(--accent)}#peEffects .ef-neg{fill:var(--red)}' +
    '#peEffects table{border-collapse:collapse;font-size:12.5px;margin:6px 0}#peEffects td,#peEffects th{padding:3px 9px;text-align:right;font-weight:400;border-bottom:1px solid var(--border)}' +
    '#peEffects td:first-child,#peEffects th:first-child{text-align:left}#peEffects th{color:var(--muted);font-size:12px}' +
    '#peEffects details{margin-top:4px;font-size:12.5px}#peEffects summary{cursor:pointer;color:var(--accent-text)}' +
    '#peEffects #ef3{overflow-x:auto}' +
    '#peEffects .ef-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 36px}@media (max-width:1100px){#peEffects .ef-two{display:block}}' +
    '#peEffects .ef-sec{min-width:0;scroll-margin-top:12px;border-radius:10px;padding:0 8px;margin:0 -8px}#peEffects .ef-sec.ef-hot{background:var(--accent-bg);box-shadow:0 0 0 2px var(--accent)}' +
    '#peEffects .ef-h{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline}' +
    '#peEffects .ef-up{margin-left:auto;background:none;border:0;color:var(--accent-text);font:inherit;font-size:12.5px;font-weight:400;cursor:pointer;padding:0}#peEffects .ef-up:hover{text-decoration:underline}' +
    '#peEffects .ef-nav{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 2px}#peEffects .ef-nav button{background:var(--surface-1);color:var(--text);border:1px solid var(--border);border-radius:999px;padding:3px 11px;font:inherit;font-size:12.5px;cursor:pointer}#peEffects .ef-nav button:hover{border-color:var(--accent)}';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f(x, d) { return Number(x).toFixed(d == null ? 3 : d); }
  function sg(x, d) { return (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(d == null ? 3 : d); }
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function txt(parent, x, y, s, cls, anchor) { var t = el('text', { x: x, y: y, 'class': cls || 'ef-t', 'text-anchor': anchor || 'middle' }, parent); t.textContent = s; return t; }
  function ticks(max, n) { var step = max / n, mag = Math.pow(10, Math.floor(Math.log10(step))), r = step / mag; step = (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * mag; var o = []; for (var v = 0; v <= max + 1e-9; v += step) o.push(v); return o; }

  var ERA_LABEL = { recent: '2022–2025', early: '2003–2009' };
  function runInfo(id) { return R.filter(function (r) { return r.id === id; })[0]; }
  function baseOf(r) { return r.era === 'recent' ? E.base_recent : E.base; }                                   // the same model without a release, in the years of the run
  function label(r) { return Object.keys(r.mgd).join('+') + ' · ' + (Object.keys(r.mgd).length > 1 ? Object.keys(r.mgd).map(function (k) { return r.mgd[k]; }).join('+') : r.mgd[Object.keys(r.mgd)[0]]) + ' MGD · ' + ({ all: 'all year', dry: 'dry year ' + r.dry_year + ' only', summer: 'June to September' }[r.schedule] || r.schedule); }
  function meanFrac(r) { return r.on_fraction; }                                                                // share of the days of the window on which the release is on
  function releaseUp(r, ch) {                                                                                  // mean release (m3/s over the window) of the sites at or above channel ch
    var t = 0; Object.keys(r.mgd).forEach(function (k) { if (r.site_channels[k] >= ch) t += r.mgd[k] * MGD * meanFrac(r); }); return t;
  }
  function find(sites, vol) {
    return R.filter(function (r) { var ks = Object.keys(r.mgd).sort().join(''); return r.era === ERA && r.schedule === 'all' && ks === sites && Object.keys(r.mgd).every(function (k) { return Math.abs(r.mgd[k] - vol) < 0.005; }); })[0];
  }

  /* 1. profile along the river */
  function profile(box, r) {
    var run = E.runs[r.id], pts = E.points, W = 700, H = 250, L = 52, Rr = 20, T = 14, B = 44, kmMax = 400, ymax = 0;
    var base = pts.map(function (p) { return run[p.channel].mean - baseOf(r)[p.channel].mean; }), rel = pts.map(function (p) { return releaseUp(r, p.channel); });
    ymax = Math.max.apply(null, rel.concat(base)) * 1.15 || 1;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Change in mean flow along the river' }), X = function (k) { return L + k / kmMax * (W - L - Rr); }, Y = function (v) { return T + (1 - v / ymax) * (H - T - B); };
    ticks(ymax, 4).forEach(function (v) { el('line', { x1: L, x2: W - Rr, y1: Y(v), y2: Y(v), 'class': 'ef-grid' }, svg); txt(svg, L - 6, Y(v) + 4, f(v, v < 1 ? 2 : 1), 'ef-t', 'end'); });
    [0, 100, 200, 300, 400].forEach(function (k) { txt(svg, X(k), H - B + 16, k + ' km', 'ef-t'); });
    el('line', { x1: L, x2: W - Rr, y1: Y(0), y2: Y(0), 'class': 'ef-ax' }, svg);
    var d = '', s = ''; pts.forEach(function (p, i) { d += (i ? 'L' : 'M') + X(p.km) + ' ' + Y(base[i]) + ' '; s += (i ? 'L' + X(p.km) + ' ' + Y(rel[i - 1]) + ' ' : 'M' + X(p.km) + ' ' + Y(rel[i]) + ' ') + 'L' + X(p.km) + ' ' + Y(rel[i]) + ' '; });
    el('path', { d: s, 'class': 'ef-rel' }, svg);
    el('path', { d: d, 'class': 'ef-run' }, svg);
    pts.forEach(function (p, i) {
      var c = el('circle', { cx: X(p.km), cy: Y(base[i]), r: 5, 'class': 'ef-dot' }, svg); var t = el('title', {}, c);
      t.textContent = p.name + ' (km ' + p.km + '): ' + sg(base[i]) + ' m³/s of ' + f(rel[i]) + ' released upstream';
      if (p.channel === 2) return;                                                                          // near Langtry: too close to the mouth to label
      if (p.kind === 'site' || p.kind === 'ref' || p.kind === 'dam') txt(svg, X(p.km), H - B + 30, p.name.replace(/ \(.*$/, '').replace('Mouth at the Rio Grande', 'Mouth').replace('Red Bluff outflow', 'Dam'), 'ef-t', p.channel === 81 ? 'end' : p.channel === 80 ? 'start' : p.channel === 1 ? 'end' : 'middle');
    });
    txt(svg, L + 4, T + 10, 'm³/s', 'ef-t', 'start');
    box.appendChild(svg);
    var leg = document.createElement('div'); leg.className = 'ef-k muted';
    leg.innerHTML = '<span style="color:var(--accent)">&#9632;</span> change in mean flow, ' + esc(label(r)) + ' &nbsp; <span style="color:var(--amber)">&#9632;</span> mean release upstream of the point (dashed). The gap between them is water that does not stay in the river.';
    box.appendChild(leg);
    var tb = '<details><summary>Show the numbers</summary><table><tr><th>point</th><th>km</th><th>change in mean flow</th><th>released upstream</th><th>share still in the river</th></tr>' + pts.map(function (p, i) {
      return '<tr><td>' + esc(p.name) + '</td><td>' + p.km + '</td><td>' + sg(base[i]) + '</td><td>' + (rel[i] ? f(rel[i]) : '—') + '</td><td>' + (rel[i] ? Math.round(base[i] / rel[i] * 100) + ' %' : '—') + '</td></tr>'; }).join('') + '</table></details>';
    box.insertAdjacentHTML('beforeend', tb);
  }

  /* 2. flow-duration curve at one point (and 5., the same curve of the observed river) */
  function fdcDraw(box, b, s, o) {
    var ex = E.exceed, W = 700, H = 260, L = 52, Rr = 20, T = 14, B = 40, fl = o.floor;
    var lo = Math.floor(Math.log10(Math.max(fl, Math.min.apply(null, b.concat(s))))), hi = Math.ceil(Math.log10(Math.max.apply(null, b.concat(s))));
    if (hi <= lo) hi = lo + 1;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': o.aria }), X = function (p) { return L + p / 100 * (W - L - Rr); }, Y = function (v) { return T + (1 - (Math.log10(Math.max(v, fl)) - lo) / (hi - lo)) * (H - T - B); };
    for (var k = lo; k <= hi; k++) { el('line', { x1: L, x2: W - Rr, y1: Y(Math.pow(10, k)), y2: Y(Math.pow(10, k)), 'class': 'ef-grid' }, svg); txt(svg, L - 6, Y(Math.pow(10, k)) + 4, String(Math.pow(10, k)), 'ef-t', 'end'); }
    [0, 25, 50, 75, 100].forEach(function (p) { txt(svg, X(p), H - B + 16, p + ' %', 'ef-t'); });
    txt(svg, (L + W - Rr) / 2, H - 6, 'share of days on which the flow is exceeded (low flows on the right)', 'ef-t');
    var line = function (arr, cls) { return el('path', { d: arr.map(function (v, i) { return (i ? 'L' : 'M') + X(ex[i]) + ' ' + Y(v); }).join(' '), 'class': cls }, svg); };
    line(b, 'ef-base'); line(s, 'ef-run');
    ex.forEach(function (p, i) { var c = el('circle', { cx: X(p), cy: Y(s[i]), r: 3.5, 'class': 'ef-dot' }, svg); el('title', {}, c).textContent = p + ' % of days: ' + o.without + ' ' + f(b[i]) + ', ' + o.withl + ' ' + f(s[i]) + ' m³/s'; });
    txt(svg, L + 4, T + 10, 'm³/s (log scale' + (o.floorNote || '') + ')', 'ef-t', 'start');
    box.appendChild(svg);
    var leg = document.createElement('div'); leg.className = 'ef-k muted';
    leg.innerHTML = '<span>&#9632;</span> ' + o.without + ' &nbsp; <span style="color:var(--accent)">&#9632;</span> ' + o.withl; box.appendChild(leg);
    var rows = [[50, 4, 'median flow'], [75, 5, 'flow exceeded 75 % of days'], [90, 6, 'low flow, exceeded 90 % of days'], [95, 7, 'exceeded 95 % of days'], [99, 8, 'exceeded 99 % of days (driest)']];
    box.insertAdjacentHTML('beforeend', '<table><tr><th></th><th>' + o.without + '</th><th>' + o.withl + '</th><th>change</th></tr>' + rows.map(function (q) {
      var x0 = b[q[1]], x1 = s[q[1]];
      return '<tr><td>' + q[2] + '</td><td>' + f(x0) + '</td><td>' + f(x1) + '</td><td>' + sg(x1 - x0) + ' m³/s (' + (x0 >= fl ? '×' + f(x1 / x0, 1) : 'the river was dry') + ')</td></tr>'; }).join('') + '</table>');
  }
  function fdc(box, r, ch) {
    fdcDraw(box, baseOf(r)[ch].fdc, E.runs[r.id][ch].fdc, { floor: 0.01, aria: 'Flow duration curve with and without the release', without: 'without the release', withl: 'with it (' + label(r) + ')' });
  }

  /* 5. the observed river (USGS gauge) and the same river with the release added day by day: observed + (run - base) */
  var GAUGE_NAME = { '08412500': 'Orla', '08437710': 'Grandfalls', '08446500': 'Girvin', '08447000': 'Sheffield' };
  function withObserved(box, r, site) {
    var O = E.observed[r.era][site], W = E.with_obs[r.id][site], rel = Object.keys(r.mgd).some(function (k) { return r.site_channels[k] > { '08412500': 79, '08437710': 57, '08446500': 43, '08447000': 23 }[site]; });
    if (!rel) { box.innerHTML = '<div class="muted">This gauge is upstream of the release in this run, so the observed river does not change there.</div>'; return; }
    fdcDraw(box, O.fdc, W.fdc, { floor: 0.001, aria: 'Flow duration curve of the observed river with and without the release', without: 'the river as observed', withl: 'observed + this release' });
    box.insertAdjacentHTML('beforeend', '<div class="ef-k muted">' + O.days + ' days with a record at the ' + GAUGE_NAME[site] + ' gauge in ' + ERA_LABEL[r.era] + '. Each day: the USGS flow plus what the run adds on that day (run minus the same model without the release). ' +
      'The model\u2019s own flows are not used here. A flow below 0.001 m³/s is drawn at 0.001. Mean flow ' + f(O.mean, 2) + ' → ' + f(W.mean, 2) + ' m³/s.</div>');
  }

  /* 3. which site raises the low flow where */
  function compare(box, vol, metric) {
    var idx = { low: 6, median: 4, mean: -1 }[metric], sites = ['A', 'B', 'C'], pts = E.points, col = {};
    var rows = sites.map(function (g) {
      var r = find(g, vol); if (!r) return null;
      var vals = pts.map(function (p) {
        var rel = releaseUp(r, p.channel); if (!rel) return null;
        var a = idx < 0 ? E.runs[r.id][p.channel].mean - baseOf(r)[p.channel].mean : E.runs[r.id][p.channel].fdc[idx] - baseOf(r)[p.channel].fdc[idx];
        return a;
      });
      vals.forEach(function (v, i) { if (v != null) col[i] = Math.max(col[i] || 0, v); });
      return { g: g, r: r, vals: vals };
    }).filter(Boolean);
    if (!rows.length) { box.innerHTML = '<div class="muted">No run for this volume.</div>'; return; }
    var h = '<table><tr><th>release at</th>' + pts.map(function (p) { return '<th title="' + esc(p.name) + '">' + esc(p.name.replace(/^USGS /, '').replace(/ \(.*$/, '').replace('Mouth at the Rio Grande', 'Mouth').replace('Red Bluff outflow', 'Dam')) + '<br>km ' + p.km + '</th>'; }).join('') + '</tr>';
    rows.forEach(function (x) {
      h += '<tr><td>site ' + x.g + ' · ' + vol + ' MGD</td>' + x.vals.map(function (v, i) {
        if (v == null) return '<td class="muted">—</td>';
        var a = col[i] ? Math.max(0, v / col[i]) : 0;
        return '<td style="background:rgba(10,127,157,' + (0.08 + 0.4 * a).toFixed(2) + ')"' + (v >= col[i] - 1e-9 ? ' class="ef-best"' : '') + '>' + sg(v) + '</td>'; }).join('') + '</tr>';
    });
    box.innerHTML = h + '</table><div class="ef-k muted">Change in ' + { low: 'the low flow (exceeded 90 % of days)', median: 'the median flow', mean: 'the mean flow' }[metric] + ', m³/s, with the same volume released at each site on its own. A dash means the point is upstream of the release. The darkest cell of a column is the site that raises it most.</div>';
  }

  /* 4. month by month */
  function seasons(box, r, ch) {
    var a = E.runs[r.id][ch].month, b = baseOf(r)[ch].month, d = a.map(function (v, i) { return v - b[i]; }), mx = Math.max.apply(null, d.map(Math.abs)) * 1.15 || 1, W = 700, H = 200, L = 52, Rr = 20, T = 12, B = 30;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Change in monthly mean flow' }), Y = function (v) { return T + (1 - (v + mx) / (2 * mx)) * (H - T - B); }, bw = (W - L - Rr) / 12;
    ticks(mx, 3).forEach(function (v) { [v, -v].forEach(function (u) { el('line', { x1: L, x2: W - Rr, y1: Y(u), y2: Y(u), 'class': 'ef-grid' }, svg); txt(svg, L - 6, Y(u) + 4, f(u, u < 1 ? 2 : 1), 'ef-t', 'end'); }); });
    el('line', { x1: L, x2: W - Rr, y1: Y(0), y2: Y(0), 'class': 'ef-ax' }, svg);
    d.forEach(function (v, i) {
      var x = L + i * bw + bw * 0.15, y = Y(Math.max(v, 0)), h = Math.abs(Y(v) - Y(0)), rc = el('rect', { x: x, y: y, width: bw * 0.7, height: Math.max(h, 0.5), 'class': v >= 0 ? 'ef-bar' : 'ef-neg' }, svg);
      el('title', {}, rc).textContent = MONTHS[i] + ' (month ' + (i + 1) + '): ' + sg(v) + ' m³/s (without ' + f(b[i]) + ', with ' + f(a[i]) + ')'; txt(svg, x + bw * 0.35, H - 10, MONTHS[i], 'ef-t');
    });
    txt(svg, L + 4, T + 8, 'm³/s', 'ef-t', 'start');
    box.appendChild(svg);
  }

  function observedNote(era) {
    var G = R.filter(function (r) { return r.era === era; }), names = { '08412500': ['Orla', 79], '08437710': ['Grandfalls', 57], '08446500': ['Girvin', 43], '08447000': ['Sheffield', 23] }, seen = {}, out = [], bs = era === 'recent' ? E.base_recent : E.base;
    G.forEach(function (r) { r.gauges.forEach(function (g) { if (!seen[g.site_no]) { seen[g.site_no] = g; } }); });
    Object.keys(names).forEach(function (k) { var g = seen[k]; if (g) out.push(names[k][0] + ': model ' + f(bs[names[k][1]].fdc[4], 2) + ', gauge ' + f(g.obs_median_m3s, 2)); });
    return out.join(' · ');
  }
  function eraNote(era) {
    if (era === 'recent') return '<div class="pe-note"><b>Years 2022–2025: a very low river.</b> The release starts on 1 January 2022 (the model ran from 2019 to settle). The gauges recorded little flow in these years (median flow, m³/s — ' + esc(observedNote('recent')) + '), ' +
      'and the model’s own flows are far above them, so <b>read the changes in m³/s, not the model’s flows</b>. View 5 does not use the model’s flows: it adds the run’s change to the observed river day by day. ' +
      'The release of Red Bluff dam is the flow of the USGS gauge 08407500 (Pecos River at Red Bluff), the same one the model uses up to 2020, extended to 2025.</div>';
    return '<div class="pe-note"><b>Read changes in m³/s, not in percent.</b> The model’s own flows are higher than the gauges’ in these years (median flow, m³/s — ' + esc(observedNote('early')) + '; Grandfalls and Sheffield gauges: 2007–2009 only). ' +
      'A percentage of the model’s flow would understate the effect on the real river; the shares of the observed river are in the chat answers.</div>';
  }

  function build(host) {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    var popts = E.points.map(function (p) { return '<option value="' + p.channel + '"' + (p.channel === 43 ? ' selected' : '') + '>' + esc(p.name) + ' (km ' + p.km + ')</option>'; }).join('');
    var gopts = Object.keys(GAUGE_NAME).map(function (k) { return '<option value="' + k + '"' + (k === '08446500' ? ' selected' : '') + '>' + GAUGE_NAME[k] + '</option>'; }).join('');
    host.innerHTML = '<h2>Effects on the river</h2>' +
      '<p class="muted">What a release does to the flow along the Pecos, from the <b>daily flows of the runs</b>: each view is the run minus the same model without a release. ' +
      'Flow only (no salts yet) and a developer build of the model. <b>This page shows runs that were already made; it does not run the model.</b></p>' +
      '<div class="ef-row"><label>Years <select id="efEra"><option value="recent">2022–2025 (the river today)</option><option value="early">2003–2009 (earlier runs)</option></select></label></div><div id="efNote"></div>' +
      '<div class="ef-row"><label>Run <select id="efRun"></select></label><label>Point for views 2 and 4 <select id="efPt">' + popts + '</select></label></div>' +
      '<div class="ef-nav" id="efNav"><span class="muted">Go to</span><button type="button" data-n="1">1 Still in the river</button><button type="button" data-n="2">2 Flow curve</button><button type="button" data-n="3">3 Which site</button><button type="button" data-n="4">4 Months</button><button type="button" data-n="5">5 Observed river</button></div>' +
      '<div class="ef-two">' +
      '<section class="ef-sec" id="efS1"><div class="ef-h">1. How much of the release is still in the river<button type="button" class="ef-up">↑ map and chat</button></div><div id="ef1"></div></section>' +
      '<section class="ef-sec" id="efS2"><div class="ef-h">2. The flow-duration curve at the chosen point (the model’s own flows)<button type="button" class="ef-up">↑ map and chat</button></div><div id="ef2"></div></section>' +
      '<section class="ef-sec" id="efS3"><div class="ef-h">3. Which site raises the flow where<button type="button" class="ef-up">↑ map and chat</button></div><div class="ef-row"><label>Volume <select id="efVol"><option>4.2</option><option selected>10</option><option>25</option></select></label>' +
      '<label>Flow <select id="efMet"><option value="low" selected>low flow (exceeded 90 % of days)</option><option value="median">median flow</option><option value="mean">mean flow</option></select></label></div><div id="ef3"></div></section>' +
      '<section class="ef-sec" id="efS4"><div class="ef-h">4. Month by month at the chosen point<button type="button" class="ef-up">↑ map and chat</button></div><div id="ef4"></div></section>' +
      '<section class="ef-sec" id="efS5"><div class="ef-h">5. The observed river with the release added<button type="button" class="ef-up">↑ map and chat</button></div><div class="ef-row"><label>USGS gauge <select id="efGauge">' + gopts + '</select></label></div><div id="ef5"></div></section></div>';
    var $ = function (id) { return document.getElementById(id); };
    function fillRuns(keep) {
      $('efRun').innerHTML = R.filter(function (r) { return r.era === ERA; }).map(function (r) { return '<option value="' + r.id + '">' + esc(label(r)) + '</option>'; }).join('');
      $('efRun').value = keep && runInfo(keep) && runInfo(keep).era === ERA ? keep : (ERA === 'recent' ? 'R_A_10_22' : 'R_A_10');
    }
    function render() {
      var r = runInfo($('efRun').value), ch = $('efPt').value;
      $('efNote').innerHTML = eraNote(ERA);
      ['ef1', 'ef2', 'ef4', 'ef5'].forEach(function (i) { $(i).innerHTML = ''; });
      profile($('ef1'), r); fdc($('ef2'), r, ch); seasons($('ef4'), r, ch); compare($('ef3'), parseFloat($('efVol').value), $('efMet').value); withObserved($('ef5'), r, $('efGauge').value);
    }
    $('efEra').onchange = function () { ERA = this.value; fillRuns(); render(); };
    ['efRun', 'efPt', 'efVol', 'efMet', 'efGauge'].forEach(function (id) { $(id).onchange = render; });
    var toTop = function () { var tp = document.getElementById('peTop'); if (tp) tp.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    Array.prototype.forEach.call(host.querySelectorAll('.ef-up'), function (b) { b.onclick = toTop; });
    Array.prototype.forEach.call(host.querySelectorAll('#efNav button'), function (b) { b.onclick = function () { root.PecosEffects.focus(parseInt(b.getAttribute('data-n'), 10)); }; });
    $('efEra').value = ERA; fillRuns(); render(); built = true;
  }

  root.PecosEffects = {
    mount: function (host) { E = root.PECOS_EFFECTS; R = root.PECOS_RESULTS && root.PECOS_RESULTS.runs; if (!E || !R || !host) return; build(host); },
    /* a link in a chat answer: set the run, point, gauge or volume the answer is about, then bring view n into sight and mark it for a moment */
    focus: function (n, o) {
      if (!built) return; o = o || {};
      var g = function (id) { return document.getElementById(id); };
      if (o.run) this.show(o.run);
      if (o.pt != null && g('efPt')) { g('efPt').value = String(o.pt); if (g('efPt').value === String(o.pt)) g('efPt').onchange(); }
      if (o.gauge && g('efGauge')) { g('efGauge').value = o.gauge; if (g('efGauge').value === o.gauge) g('efGauge').onchange(); }
      if (o.vol != null && g('efVol')) { g('efVol').value = String(o.vol); if (g('efVol').value === String(o.vol)) g('efVol').onchange(); }
      var s = g('efS' + n);
      if (s) { s.scrollIntoView({ behavior: 'smooth', block: 'start' }); s.classList.add('ef-hot'); setTimeout(function () { s.classList.remove('ef-hot'); }, 1800); }
    },
    show: function (id) {
      var s = document.getElementById('efRun'), r = runInfo(id), e = document.getElementById('efEra');
      if (!(built && s && r)) return;
      if (r.era !== ERA) { ERA = r.era; e.value = ERA; e.onchange(); }                                           // switch to the years of the run, then pick it
      s.value = id; s.onchange();
    }
  };
})(typeof window !== 'undefined' ? window : this);
