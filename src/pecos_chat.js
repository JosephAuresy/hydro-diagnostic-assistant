/* Typed questions for the Pecos example: a small, fixed grammar (no language model, nothing sent anywhere).
 *
 * parse(text) turns an English sentence into {intent, site, sites[], reads[], volume_mgd, period, subbasin, missing[], assumed[]}. It is a pure function.
 * mount(el, api) shows the chat under the map. The page repeats what it understood, ASKS when a piece is missing (which site, how much), and DECLINES when no run
 * exists for the request. Numbers come only from window.PECOS_RESULTS (made by bench/make_pecos_results.py from the finished runs); a request with no run behind it is
 * declined and the runs that exist are listed. A language model could later turn free text into the same object; it would still not produce any number. */
(function (root) {
  'use strict';
  var MGD = 0.0438126;                                   // m3/s in one million gallons per day
  /* TWO SETS OF RUNS ("eras"), the same 14 scenarios each: the recent years 2022-2025 (the default: the effect of a release today, on a very low river) and 2003-2009 (the earlier set).
     A question that names no years is read as the recent set and says so; a question that names years (2003 to 2009, 2022 to 2025) or "earlier" / "recent" picks the set. */
  var ERA_LABEL = { recent: '2022–2025', early: '2003–2009' }, DRY_YEAR = { recent: 2024, early: 2003 };
  var PERIODS = { all: 'all year, every year', dry: 'the driest year only', summer: 'June to September only' };
  function periodText(period, era) { return period === 'dry' ? 'the dry year ' + DRY_YEAR[era || 'recent'] + ' only' : PERIODS[period]; }
  var EXAMPLES = ['Release 4.2 MGD at site A', 'Compare sites A, B and C at 10 MGD', 'How far does the water go from site A?', 'Release 10 MGD at km 100', 'How many dry days would 4.2 MGD at site A leave at Girvin?', 'What can I ask?'];
  var READ_KEY = { A: 'A_Orla', B: 'B_Pecos', C: 'C_Girvin', dam: 'RedBluff', sheffield: 'Sheffield', mouth: 'mouth' };
  function RUNS() { return (root.PECOS_RESULTS && root.PECOS_RESULTS.runs) || []; }
  function runKey(r) { return Object.keys(r.mgd).sort().join(''); }
  function dispId(id) { var r = RUNS().filter(function (x) { return x.id === id; })[0]; return r ? r.name + ' · ' + ERA_LABEL[r.era] : id; }
  function eraInfo(era) { return ((root.PECOS_RESULTS && root.PECOS_RESULTS.eras) || []).filter(function (e) { return e.key === era; })[0] || {}; }
  function findRun(sites, vol, period, era) {            // the run with exactly these sites, each releasing `vol` MGD, on this schedule, in this set of years
    return RUNS().filter(function (r) { return r.era === (era || 'recent') && runKey(r) === sites.slice().sort().join('') && r.schedule === period && Object.keys(r.mgd).every(function (k) { return Math.abs(r.mgd[k] - vol) < 0.005; }); })[0];
  }
  function volumesFor(sites, period, era) {
    return RUNS().filter(function (r) { return r.era === (era || 'recent') && runKey(r) === sites.slice().sort().join('') && r.schedule === period; }).map(function (r) { return r.mgd[Object.keys(r.mgd)[0]]; }).sort(function (a, b) { return a - b; });
  }
  var SITE_PATTERNS = [                                  // tag: A, B, C, or a key of the reference points
    ['A', /\bsite\s*a\b|\borla\b|\bsalt creek\b/g], ['B', /\bsite\s*b\b|\bbarstow\b|\bpecos\b(?!\s*(river|model|watershed|basin|case|example))/g],
    ['C', /\bsite\s*c\b|\bgirvin\b/g], ['dam', /\bred bluff\b|\bthe dam\b|\bdam\b/g], ['sheffield', /\bsheffield\b/g], ['mouth', /\brio grande\b|\bmouth\b/g]];

  function norm(s) { return ' ' + String(s).toLowerCase().replace(/[,;:!?()"]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ') + ' '; }
  function mentions(t) {
    var out = [];
    SITE_PATTERNS.forEach(function (sp) { var re = new RegExp(sp[1].source, 'g'), m; while ((m = re.exec(t))) out.push({ tag: sp[0], at: m.index }); });
    out.sort(function (a, b) { return a.at - b.at; });
    return out.filter(function (m, i) { return i === 0 || m.tag !== out[i - 1].tag; });
  }
  function number(t, units) {                            // [value, unit] for the first "number unit" found
    var re = /(\d+(?:\.\d+)?)\s*(mgd|mgal\/d|million gallons(?: per day| a day| daily)?|m3\/s|m\^3\/s|m³\/s|cms|cubic met(?:er|re)s? per second|barrels? (?:per|a|each) day|bbl\/d|bpd|b\/d|acre[- ]?(?:feet|foot|ft) (?:per|a) year|acre[- ]?(?:feet|ft)\/y\w*|af\/y\w*|afy)/, m = re.exec(t);
    if (!m) return null;
    return [parseFloat(m[1]), /mgd|mgal|million/.test(m[2]) ? 'mgd' : /barrel|bbl|bpd|b\/d/.test(m[2]) ? 'bpd' : /acre|af/.test(m[2]) ? 'afy' : 'm3s'];
  }

  /* SPANISH. A fixed phrase map from Spanish to the English grammar below (no translation model, nothing sent anywhere): the same parser then reads the result. It covers the
     questions of this page: release a volume at a site, compare sites, what reaches a gauge, the periods, which runs exist, land use of a subbasin, where is a place. */
  var ES_NUM = { cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cincuenta: 50 };
  var ES_LET = { a: 'A', b: 'B', be: 'B', ve: 'B', c: 'C', ce: 'C', se: 'C' };
  function unaccent(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function looksSpanish(s) {
    return /[¿¡ñ]/.test(String(s)) || /\b(sitios?|pendientes?|suelos?|elevacion|altitud|liber\w+|descarg\w+|vierto|verter|vertido|millones|galones|compara|comparar|comparacion|comparamos|que pasa|que ocurre|que sucede|cuanto|cuanta|rio abajo|aguas abajo|verano|ano seco|sequia|caudal|corridas|escenarios|subcuenca|uso del suelo|uso de suelo|desembocadura|presa|donde esta|todos los anos|ochenta|permisos?|solicitud(?:es)?|barriles|dias secos|sin caudal|que meses|por mes|mensual(?:es)?|confiable|limitaciones|incertidumbre|ayuda|ejemplos|antes y ahora|ambos periodos)\b/.test(unaccent(s));
  }
  function esToEn(s) {
    var t = ' ' + unaccent(s).replace(/[¿?¡!;:()"]/g, ' ').replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ' ') + ' ';
    t = t.replace(/\bcero (?:punto|coma) ochenta y cuatro\b/g, '0.84').replace(/\bveinte y cinco\b/g, '25')
         .replace(/\b(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinticinco|veinte|treinta|cincuenta)\b/g, function (m, w) { return ES_NUM[w]; })
         .replace(/(\d+) (?:punto|coma) ((?:\d )*\d)(?= |$)/g, function (m, a, b) { return a + '.' + b.replace(/ /g, ''); });
    t = t.replace(/\bmillon(?:es)? de galon(?:es)? (?:por|al|cada|diarios?)(?: dia)?\b/g, 'mgd').replace(/\b(?:eme ?ge ?de|emegede|emejede|m ?g ?d)\b/g, 'mgd').replace(/\bmetros cubicos por segundo\b|\bm3 por segundo\b/g, 'm3/s');
    t = t.replace(/\bsitios?\s+((?:a|b|be|ve|c|ce|se)(?:(?:\s*,\s*|\s+y\s+|\s+e\s+)(?:a|b|be|ve|c|ce|se))*)(?= |$)/g, function (m, list) {
      var L = list.split(/\s*,\s*|\s+y\s+|\s+e\s+/).map(function (x) { return ES_LET[x]; });
      return 'site ' + (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]);
    });
    t = t.replace(/\b(en|desde)\s+((?:a|b|c|be|ce)(?:\s*,\s*(?:a|b|c|be|ce))*(?:\s+(?:y|e)\s+(?:a|b|c|be|ce))?)(?= |$)/g, function (m, prep, list) {      // "en A, B y C" with no word "sitio"
      var L = list.split(/\s*,\s*|\s+y\s+|\s+e\s+/).map(function (x) { return ES_LET[x]; });
      return (prep === 'desde' ? 'from ' : 'at ') + 'site ' + (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]);
    }).replace(/\bdesde\b/g, 'from');
    t = t.replace(/\bhasta donde (?:llega|va|alcanza)\w*\b|\bque tan lejos (?:llega|va|alcanza)\w*\b|\bhasta que punto (?:llega|va|alcanza)\w*\b/g, 'how far').replace(/\bdonde se (?:pierde|pierden|infiltra|infiltran|va)\w*\b/g, 'where is it lost').replace(/\bkilometro\s*(\d+)/g, 'km $1').replace(/\bcanal\s*(\d+)/g, 'channel $1')
         .replace(/\bcuanto (?:debo|necesito|tengo que|hay que|se debe|puedo)(?: liberar| soltar| descargar| echar)?\b/g, 'how much do i need to release').replace(/\bpara (?:tener|llegar a|lograr|obtener|conseguir)\b/g, 'to get')
         .replace(/\ba lo sumo\b|\bcomo maximo\b|\bno mas de\b/g, 'at most');
    t = t.replace(/\bque corridas\b|\bcuales corridas\b|\bque escenarios\b|\bcuales escenarios\b|\bcuales son las corridas\b|\bque simulaciones\b/g, 'which runs')
         .replace(/\buso (?:del|de) suelo\b|\bcobertura\b/g, 'land use').replace(/\bpendientes?\b/g, 'slope').replace(/\bsuelos?\b/g, 'soil').replace(/\b(?:elevacion|altitud)\b/g, 'elevation').replace(/\b(slope|soil|elevation|terrain) y\b/g, '$1 and').replace(/\b(?:en|cerca de|de) (girvin|orla|sheffield|grandfalls|barstow)\b/g, 'at $1').replace(/\bsub ?cuencas?\s+(\d+)/g, 'subbasin $1')
         .replace(/\bque (?:pasa|ocurre|sucede|pasaria|efecto)\b/g, 'what happens').replace(/\bcuant[oa] (?:agua )?llega\w*\b|\bcuanto de la descarga llega\b/g, 'how much reaches').replace(/\bllega\w*\b/g, 'reaches')
         .replace(/\brio abajo\b|\baguas abajo\b/g, 'downstream').replace(/\bcaudal\b/g, 'flow').replace(/\bcual sitio\b|\bque sitio es mejor\b|\bmejor sitio\b/g, 'which site').replace(/\bcompar\w+/g, 'compare')
         .replace(/\bdonde (?:esta|queda)\b|\bmuestra\w*\b|\bmapa\b/g, 'where is').replace(/\b(?:la )?presa\b|\bel embalse\b/g, 'red bluff').replace(/\b(?:la )?desembocadura\b/g, 'mouth')
         .replace(/\b(liber\w+|descarg\w+|vert\w+|solt\w+|echa\w*|agreg\w+|anad\w+)\b/g, 'release')
         .replace(/\bano de sequia\b|\bano seco\b|\bsequia\b/g, 'dry year').replace(/\bde junio a septiembre\b|\bjunio a septiembre\b|\bverano\b/g, 'june to september')
         .replace(/\bpermisos?\b|\bsolicitud(?:es)?\b/g, 'permit application').replace(/\bbarriles? (?:por|al|cada) dia\b/g, 'barrels per day').replace(/\bpies? acre (?:por|al) ano\b/g, 'acre-feet per year')
         .replace(/\bdias secos\b|\bsin caudal\b|\bsin flow\b|\bse seca\b|\bcuantos dias\b/g, 'dry days').replace(/\bque meses\b|\bpor mes\b|\bmensual(?:es)?\b|\bcuando (?:es|esta) mas bajo\b/g, 'which months')
         .replace(/\bconfiable\b|\bconfianza\b|\blimitaciones\b|\blimites\b|\bincertidumbre\b|\bque tan bueno\b/g, 'reliable').replace(/\bantes y ahora\b|\bambos periodos\b|\bentre periodos\b/g, 'then and now')
         .replace(/\bque puedo preguntar\b|\bque se puede preguntar\b|\bayuda\b|\bejemplos\b/g, 'what can i ask')
         .replace(/\banos? recientes?\b|\breciente(?:s|mente)?\b|\bactual(?:es|mente)?\b|\bhoy\b|\bahora\b/g, 'recent years').replace(/\banos? anteriores?\b|\banterior(?:es)?\b|\banos? antiguos?\b|\bhistoric\w+\b|\bantes\b/g, 'earlier years')
         .replace(/\btodos los anos\b|\bcada ano\b|\btodo el periodo\b|\btodo el registro\b/g, 'all years');
    return t.replace(/\s+/g, ' ').trim();
  }

  var reachWords = {
    reach: function (t) { return /\bhow far\b|\bwhere (?:does|do|will|would|is|are|did)\b[^?]*\b(?:lost|lose|loses|losing|go|goes|disappear\w*|vanish\w*|infiltrat\w*|seep\w*|end up|gone)\b|\b(?:lost|losses|loses|disappear\w*|vanish\w*|infiltrat\w*|seeps?|seepage)\b|\bhalf of (?:it|the water)\b|\bhow much (?:is |of it is )?(?:left|remains?|survives?)\b|\balong the river\b|\briver profile\b/.test(t); },
  };
  function parse(text, ctx) {
    if (looksSpanish(text)) text = esToEn(text);
    var raw = String(text || '').slice(0, 300).replace(/(\d),(\d{3})\b/g, '$1$2').replace(/\b(\d+(?:\.\d+)?)\s*k\b/gi, function (m, n) { return n * 1000; }).replace(/\b(?:sites?\s+)?([ABC])\b(?![.'\u2019-])/g, 'site $1'), t = norm(raw), out = { intent: 'help', site: null, sites: [], reads: [], volume_mgd: null, volume_note: '', period: null, subbasin: null, missing: [], assumed: [], units: null };
    var ms = mentions(t), vol = number(t, true);
    /* a point of the river: "km 100", "channel 60", or a gauge named as the place of the release; several volumes at several places ("5 MGD at A and 8 MGD at B") */
    var kmM = /\bkm\s*(\d{1,3})\b|\b(\d{1,3})\s*km\b|\bkilomet\w*\s*(\d{1,3})\b/.exec(t), chM = /\bchannel\s*(\d{1,2})\b|\bch\s*(\d{1,2})\b/.exec(t), gaugeAt = /\b(?:at|from|near|in)\s+(grandfalls|sheffield)\b/.exec(t);
    out.at = null;
    if (chM) { var cn = parseInt(chM[1] || chM[2], 10); if (cn >= 1 && cn <= 81) out.at = { ch: cn }; }
    else if (kmM && root.PecosReach && root.PecosReach.ready()) out.at = { ch: root.PecosReach.km2ch(parseFloat(kmM[1] || kmM[2] || kmM[3])) };
    else if (gaugeAt && /\b(release|discharg|inject|put|add|place|what if)\w*/.test(t)) out.at = { ch: gaugeAt[1] === 'grandfalls' ? 57 : 23 };
    var PL = { 'site a': 80, 'site b': 69, 'site c': 44, orla: 80, barstow: 69, girvin: 44 }, mixed = [], mm, seen = {};
    function addMix(pl, v) { var km = /^km\s*(\d+)/.exec(pl), c = km ? (root.PecosReach && root.PecosReach.ready() ? root.PecosReach.km2ch(parseFloat(km[1])) : null) : PL[pl]; if (c && !seen[c]) { seen[c] = 1; mixed.push({ ch: c, mgd: parseFloat(v) }); } }
    var re1 = /(\d+(?:\.\d+)?)\s*mgd\s*(?:at|in|from|to|on)?\s*(site [abc]|km\s*\d{1,3}|orla|barstow|girvin)\b/g, re2 = /(site [abc]|orla|barstow|girvin)\s*(?:with|gets|at|=)?\s*(\d+(?:\.\d+)?)\s*mgd\b/g;
    while ((mm = re1.exec(t))) addMix(mm[2], mm[1]);
    while ((mm = re2.exec(t))) addMix(mm[1], mm[2]);
    out.mix = mixed.length >= 2 ? mixed : null;
    /* the volume asked back from a target: "how much do I need to release at A to get 0.3 m3/s at Girvin", "...so that it is at most 50 % of the river at Girvin" */
    var pctM = /(\d+(?:\.\d+)?)\s*(?:%|percent)/.exec(t), unM = /(\d+(?:\.\d+)?)\s*(?:m3\/s|m\^3\/s|m\u00b3\/s|cms)/.exec(t);
    var inv = /\b(how much|what volume|what amount|how many mgd|how big)\b/.test(t) && /\b(need|needed|required|to (?:get|reach|have|give|add|keep|achieve|deliver|bring|provide|ensure|make)|so that|such that|at most|no more than|not more than|up to|maximum|max)\b/.test(t) && !!(unM || pctM);
    out.target = unM ? { kind: 'added', m3s: parseFloat(unM[1]) } : (pctM ? { kind: 'cap', pct: parseFloat(pctM[1]) } : null);
    out.target_ch = /grandfalls/.test(t) ? 57 : /sheffield/.test(t) ? 23 : /\b(?:mouth|rio grande)\b/.test(t) ? 1 : /\borla gauge\b|\bgauge at orla\b/.test(t) ? 79 : 43;
    var sb = /sub-?basins?\s*#?\s*(\d{1,4})/.exec(t);
    if (sb) out.subbasin = parseInt(sb[1], 10);
    out.volume_mgd = vol ? (vol[1] === 'mgd' ? vol[0] : vol[1] === 'bpd' ? vol[0] * 42 / 1e6 : vol[1] === 'afy' ? vol[0] / 1120.2 : vol[0] / MGD) : null;
    out.units = vol;
    /* the years: 2003 to 2009 is the earlier set of runs, 2022 to 2025 the recent one. Words or years name it; with none, the recent set is assumed (below). */
    var yrs = t.match(/\b20(?:0[3-9]|2[2-5])\b/g) || [], earlyY = yrs.some(function (y) { return +y <= 2009; }), recentY = yrs.some(function (y) { return +y >= 2022; });
    out.era = null; out.era_said = true;
    if (earlyY && !recentY) out.era = 'early'; else if (recentY && !earlyY) out.era = 'recent';
    else if (/\b(recent|current|currently|today|nowadays|now|these years|last years|last few years)\b/.test(t)) out.era = 'recent';
    else if (/\b(earlier|older|historic\w*|first set)\b/.test(t)) out.era = 'early';
    if (/\bdry year\b|\bdrought\b|\bdriest\b/.test(t) || (yrs.length === 1 && (yrs[0] === '2003' || yrs[0] === '2024'))) out.period = 'dry';
    else if (/\bjune\b.*\bsep|\bjun\b.*\bsep|\bsummer\b/.test(t)) out.period = 'summer';
    else if (/\ball years\b|\bwhole record\b|\bevery year\b|\bfull record\b|\bentire\b/.test(t)) out.period = 'all';

    var verb = /\b(release|discharg|inject|put|add|place|dump)\w*/.exec(t), vAt = verb ? verb.index : -1;
    var tags = ms.map(function (m) { return m.tag; });
    if (ms.length) {
      var rel = null;
      if (vAt >= 0) rel = ms.filter(function (m) { return m.at > vAt; })[0] || ms[0];
      else if (ms.length === 1 && !/happens at|reaches|arrives|flow at|downstream/.test(t)) rel = ms[0];
      var fm = /\bfrom\b/.exec(t);                                                      // "how much reaches the Rio Grande from site B": the site after "from" is the release
      if (!rel && fm) rel = ms.filter(function (m) { return m.at > fm.index && ['A', 'B', 'C'].indexOf(m.tag) >= 0; })[0] || null;
      out.site = rel ? rel.tag : null;
      out.reads = ms.filter(function (m) { return m !== rel; }).map(function (m) { return m.tag; });
      var after = vAt >= 0 ? ms.filter(function (m) { return m.at > vAt; }) : [];                // "release 4.2 MGD at A, B and C": several release sites, nothing read
      if (rel && after.length > 1 && after.every(function (m) { return ['A', 'B', 'C'].indexOf(m.tag) >= 0; }) && !/happens|reaches|arrives|flow at|downstream|how much/.test(t)) {
        out.sites = after.map(function (m) { return m.tag; }); out.reads = [];
      } else if (rel) out.sites = [rel.tag];
    }
    out.gauge = /grandfalls/.test(t) ? '08437710' : /sheffield/.test(t) ? '08447000' : /\borla gauge\b|\bgauge at orla\b/.test(t) ? '08412500' : '08446500';
    if (/\bwhat (can|could|should) i (ask|know|get)\b|\bwhat can you (do|tell|answer|show)\b|\bwhat questions\b|\bhelp\b|\bexamples?\b|\bwho is this for\b/.test(t)) out.intent = 'ask';
    else if (/\b(which|what|list|show|available)\b.*\b(runs?|scenarios?|simulations?)\b|\bwhat can i (run|try)\b/.test(t)) out.intent = 'runs';
    else if (/\b(convert|how much is|in m3\/s|in mgd|equals?|equivalent)\b/.test(t) && vol) out.intent = 'units';
    else if (/\b(trust|reliab\w*|accura\w*|limitations?|limits|caveats?|uncertain\w*|validat\w*|calibrat\w*|how good|believe|assumptions?)\b/.test(t)) out.intent = 'limits';
    else if (/\b(permits?|applications?|applied|real (volumes?|requests?|cases?))\b/.test(t) && !vol) out.intent = 'permits';
    else if ((earlyY && recentY) || /\bthen and now\b|\bboth (periods|sets|eras)\b|\bover the years\b|\bearlier (vs|versus|and|than|compared)\b|\b(change|changes|changed|differ\w*) (over|between|across) (the )?(years|periods|time)\b/.test(t)) out.intent = 'eras';
    else if (/\b(dry days?|days? (of )?(no|zero) flow|no[- ]flow|zero flow|dr(y|ies) up|goes? dry|stops? flowing|how many days)\b/.test(t)) out.intent = 'drydays';
    else if (/\b(which|what) months?\b|\bmonth by month\b|\bmonthly\b|\bby month\b|\bseasonal\w*\b|\bwhen (is|are|does|do|would)\b.*\b(lowest|driest|most|least|matter|worst)\b/.test(t)) out.intent = 'months';
    else if (inv) out.intent = 'inverse';
    else if (mixed.length >= 2) out.intent = 'mix';
    else if (reachWords.reach(t)) out.intent = 'reach';
    else if (out.at && /\b(release|discharg|inject|put|add|place|what if|what happens|effect|impact)\w*/.test(t)) out.intent = 'anywhere';
    else if (/\bland ?use\b|\bland ?cover\b|\bcrops?\b|\bcropland\b|\bshrub\b|\brange\b|\bpasture\b|\bforest\b|\burban\b|\bslopes?\b|\bsteep\w*\b|\belevation\b|\bdem\b|\bterrain\b|\bsoils?\b|\bhydrologic group\b|\brunoff group\b|\bhrus?\b/.test(t)) {
      out.intent = 'landuse';
      out.layer = /\bslopes?\b|\bsteep\w*\b/.test(t) ? 'slope' : /\bsoils?\b|\bhydrologic group\b|\brunoff group\b/.test(t) ? 'soil' : /\belevation\b|\bdem\b|\bterrain\b/.test(t) ? 'terrain' : 'landuse';
    }
    else if (/\bcompare\b|\bversus\b|\bvs\b|\bwhich site\b|\bbest site\b/.test(t)) out.intent = 'compare';
    else if (/\b(release|discharg|inject|put|add|place|what happens|effect|impact|downstream|reaches|how much water|dry year|drought|june|summer)\w*/.test(t) || (vol && out.site)) out.intent = 'release';
    else if (/\bwhere\b|\blocate\b|\bshow\b|\bzoom\b|\bgo to\b|\bfind\b|\bmap\b/.test(t) && ms.length) out.intent = 'where';
    if (out.intent === 'where' && !ms.length) out.intent = 'help';

    if (out.intent === 'inverse') {
      var isite = /\bsite ([abc])\b|\b(orla|barstow)\b/.exec(t);
      out.site = isite ? (isite[1] ? isite[1].toUpperCase() : isite[2] === 'orla' ? 'A' : 'B') : null; out.sites = out.site ? [out.site] : [];
      if (out.units && out.units[1] !== 'mgd') out.volume_mgd = null;
    }
    var needsRun = out.intent === 'drydays' || out.intent === 'months';
    if (needsRun && !out.site) { var sm = /\bsite\s*([abc])\b/.exec(t); if (sm) { out.site = sm[1].toUpperCase(); out.sites = [out.site]; out.reads = out.reads.filter(function (g) { return g !== out.site; }); } }   // "4.2 MGD at site A ... at Girvin": the site named as a site is the release
    if (needsRun) {
      if (!out.site || out.sites.some(function (g) { return ['A', 'B', 'C'].indexOf(g) < 0; })) out.missing.push('site');
      if (out.volume_mgd == null) out.missing.push('volume');
      if (out.period == null) { out.period = 'all'; out.assumed.push('no schedule given, so a release on every day'); }
    }
    var defaultEra = function () { if (!out.era) { out.era = 'recent'; out.era_said = false; out.assumed.push('the recent years 2022–2025 (add “2003–2009” to ask for the earlier runs)'); } };
    if (out.intent === 'release') {
      if (!out.site || out.sites.some(function (g) { return ['A', 'B', 'C'].indexOf(g) < 0; })) out.missing.push('site');
      if (out.volume_mgd == null) out.missing.push('volume');
      if (out.period == null) { out.period = 'all'; out.assumed.push('no schedule given, so a release on every day'); }
      defaultEra();
    }
    if (needsRun || ['reach', 'anywhere', 'mix', 'inverse'].indexOf(out.intent) >= 0) defaultEra();
    if (out.intent === 'permits' && !out.era) { out.era = 'recent'; out.era_said = false; }
    if (out.intent === 'compare') {
      out.compare = tags.filter(function (g) { return ['A', 'B', 'C'].indexOf(g) >= 0; });
      if (out.compare.length < 2) { out.compare = ['A', 'B', 'C']; out.assumed.push('sites A, B and C'); }
      if (out.volume_mgd == null) out.missing.push('volume');
      if (out.period == null) { out.period = 'all'; out.assumed.push('no schedule given, so a release on every day'); }
      defaultEra();
    }
    if (out.intent === 'where') out.site = out.site || ms[0].tag;
    if (out.intent === 'landuse' && out.subbasin == null && ms.length) out.site = out.site || ms[0].tag;
    return out;
  }

  /* what a speech model often writes for these words -> the words of the grammar. Domain-specific on purpose. */
  var NUMS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, 'twenty five': 25, 'twenty-five': 25, thirty: 30, fifty: 50 };
  function fixSpeech(s) {
    var t = ' ' + String(s).toLowerCase().replace(/\s+/g, ' ') + ' ';
    /* sounds a Spanish accent often turns into other English words, only where the grammar expects a number or a site letter */
    t = t.replace(/\b(em ?gee ?dee|m ?d ?g|mgb|mjd|mgt|emgd|m ?g ?t)\b/g, 'mgd').replace(/\b(for|fore|four's)\s+(point|mgd|m\.? ?g\.? ?d)/g, 'four $2').replace(/\bpoint\s+(to|too|tu)\b/g, 'point two').replace(/\b(to|too|tu)\s+(mgd|m\.? ?g\.? ?d)/g, 'two $2')
         .replace(/\b(ate|eat)\s+(mgd|m\.? ?g\.? ?d)/g, 'eight $2').replace(/\b(tin|tan|ten's)\s+(mgd|m\.? ?g\.? ?d)/g, 'ten $2')
         .replace(/\b(saite|sayt|sate|seit|sight|side|cite|sit|sites)\s+(a|be|bee|b|see|sea|c|ay|eh|bi|si)\b/g, function (m, w, x) { return 'site ' + ({ be: 'b', bee: 'b', bi: 'b', see: 'c', sea: 'c', si: 'c', ay: 'a', eh: 'a' }[x] || x); });
    t = t.replace(/\b(m\.? ?g\.? ?d\.?|mg d|mg\/d|million gallons? (?:per|a) day|million gallons daily)\b/g, 'mgd')
         .replace(/\b(cubic met(?:er|re)s? per second|meters? cubed per second|cubic m per second)\b/g, 'm3/s')
         .replace(/\b(sight|side|cite|sit)\s+(a|be|bee|b|see|sea|c|ay)\b/g, function (m, w, x) { return 'site ' + ({ be: 'b', bee: 'b', see: 'c', sea: 'c', ay: 'a' }[x] || x); })
         .replace(/\b(gervin|girvan|girvin|gerwin|kervin|girwin)\b/g, 'girvin').replace(/\bbar stow\b|\bbars toe\b|\bbarstow\b/g, 'barstow')
         .replace(/\b(\w+) point (\w+)\b/g, function (m, a, b) { return (NUMS[a] != null && NUMS[b] != null) ? NUMS[a] + '.' + NUMS[b] : m; })
         .replace(/\btwenty[- ]five\b/g, '25').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|fifty)\b(?=\s*(mgd|m3\/s|cms))/g, function (w) { return NUMS[w]; });
    return t.trim();
  }

  function fmtVol(mgd) { return (Math.round(mgd * 100) / 100) + ' MGD (' + (mgd * MGD).toFixed(3) + ' m³/s)'; }
  function siteBy(api, tag) { var key = { dam: 'Red Bluff', sheffield: 'Sheffield', mouth: 'Mouth at the Rio Grande' }[tag]; return api.sites.filter(function (s) { return key ? s.name.indexOf(key) === 0 : s.tag === tag; })[0]; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var NF = function (x, d) { return (x < 0 ? '\u2212' : '') + Math.abs(x).toFixed(d == null ? 3 : d); };
  function runWindow(run) { return [run.window, run.window_label]; }                // the window of the change: the whole years of the era, or the one year of a dry-year release
  function onFraction(run) { var m = /^(\d+)-(\d+)$/.exec(run.months); return run.schedule === 'summer' && m ? (m[2] - m[1] + 1) / 12 : 1; }
  /* the river as the USGS gauges recorded it in the years of the runs, and the same river with the release added day by day (observed + run - base): the one view that does not use the
     model's own flows, which are far above the gauges' in 2022-2025. Needs window.PECOS_EFFECTS (made by bench/make_pecos_effects.py). */
  function observedTable(run) {
    var E = root.PECOS_EFFECTS, W = E && E.with_obs && E.with_obs[run.id], O = E && E.observed && E.observed[run.era];
    if (!W || !O || !run.gauges.length) return '';
    var rows = run.gauges.map(function (g) {
      var o = O[g.site_no], w = W[g.site_no]; if (!o || !w) return '';
      return '<tr><td>' + esc(g.name) + '</td><td>' + NF(o.fdc[4], 2) + ' \u2192 ' + NF(w.fdc[4], 2) + ' m\u00b3/s</td><td>' + NF(o.fdc[6], 2) + ' \u2192 ' + NF(w.fdc[6], 2) + ' m\u00b3/s</td><td>' + NF(o.mean, 2) + ' \u2192 ' + NF(w.mean, 2) + ' m\u00b3/s</td></tr>';
    }).join('');
    return '<br><b>The observed river with this release added</b> (USGS flow of ' + ERA_LABEL[run.era] + ' + the change the run gives on the same day; the model\u2019s own flows are not used):<table><tr class="muted"><td></td><td>median flow</td><td>low flow (exceeded 90 % of days)</td><td>mean flow</td></tr>' + rows + '</table>';
  }
  function releaseTables(run, p, api, I) {
    var w = runWindow(run), tf = onFraction(run), keys = Object.keys(run.points), want = p.reads.map(function (g) { return READ_KEY[g]; }).filter(Boolean), notes = [], rows = [], ann = [];
    keys.forEach(function (k) {
      var pt = run.points[k]; if (!(pt.release_mgd > 0)) return;
      var ch = pt.change_m3s[w[0]], rel = pt.release_mgd * MGD * tf, pc = rel > 0 ? ch / rel * 100 : null;
      ann.push({ channel: pt.channel, text: NF(ch) + ' m³/s' });
      if (want.length && want.indexOf(k) < 0) return;
      rows.push('<tr><td>' + esc(pt.name) + ' <span class="muted">(ch ' + pt.channel + ')</span></td><td>' + (ch >= 0 ? '+' : '') + NF(ch) + ' m³/s</td><td>' + (pc == null ? '' : NF(pc, 1) + ' % of the release') + '</td></tr>');
    });
    var more = I('Run ' + esc(dispId(run.id)) + ' · ' + esc(run.basis) + ' · ' + fmtVol(run.total_mgd) + ' = ' + run.acre_ft_per_year.toLocaleString('en-US') + ' acre-ft per year ≈ ' + run.barrels_per_day.toLocaleString('en-US') + ' barrels per day.');
    if (want.length && !rows.length) more += '<br>That place is upstream of the release: the model shows no change there.';
    else more += '<br><b>Change in river flow, mean of ' + w[1] + '</b> (run minus the same model without the release):<table>' + rows.join('') + '</table>';
    if (run.schedule !== 'all') more += I('The release is on ' + periodText(run.schedule, run.era).replace(' only', '') + (run.schedule === 'summer' ? ', so the mean over the whole period is a third of the release.' : '.') + ' Percentages are of the water released in that window.');
    var gv = run.gauges.filter(function (g) { return g.site_no === '08446500'; })[0] || run.gauges[run.gauges.length - 1];
    if (run.gauges.length && !want.length) {
      var gn = eraInfo(run.era).gauge_notes || {}, short = false, ew = ERA_LABEL[run.era];
      more += '<br><b>At the USGS gauges</b> (observed flow, ' + ew + ', days with a record):<table><tr class="muted"><td></td><td>release arriving</td><td>observed median</td><td>release as share of the river: all days</td><td>lowest 10 % of days</td></tr>' + run.gauges.map(function (g) {
        var nr = run.era === 'early' && run.schedule === 'dry' && gn[g.site_no];
        if (gn[g.site_no]) short = true;
        return '<tr><td>' + esc(g.name) + '</td>' + (nr ? '<td colspan="4" class="muted">no gauge record in 2003 (it starts in mid-2007)</td>' : '<td>' + NF(g.arrives_m3s) + ' m³/s</td><td>' + NF(g.obs_median_m3s) + ' m³/s</td><td>' + NF(g.share_all_pct, 1) + ' %</td><td>' + NF(g.share_low10_pct, 1) + ' %</td>') + '</tr>'; }).join('') + '</table>';
      if (short && !(run.era === 'early' && run.schedule === 'dry')) notes.push('Grandfalls and Sheffield have gauge records only from mid-2007, so their shares rest on about 900 days.');
      if (run.schedule !== 'all') notes.push('The shares average every day of ' + ew + ', including days with no release, so they are lower than during the release. While the water is released, ' + NF(gv.arrives_pct_on, 0) + ' % of it reaches ' + esc(gv.name) + '.');
      more += observedTable(run);
      if (run.era === 'recent') {
        var bo = (eraInfo('recent').base_vs_usgs || []).filter(function (b) { return /Orla/.test(b.gauge); })[0];
        notes.push('In 2022–2025 the observed river is very low' + (gv ? ' (median flow at Girvin ' + NF(gv.obs_median_m3s, 2) + ' m³/s' + (bo ? '; the Orla gauge reads zero on ' + NF(bo.obs_zero_days_pct, 0) + ' % of the days' : '') + ')' : '') +
          ', so a release is a large part of it. The model’s own flows are far above the gauges’ in these years: read the changes, not the model’s flows.');
      }
    }
    notes.push('Flow only (no salts yet), a developer build of the model, and sites that are channel centres: not a prediction and not a permit assessment.');
    more += '<br>' + I(notes.join(' '));
    var single = RC() && RC().ready() && Object.keys(run.site_channels).length === 1, k1 = single ? run.site_channels[Object.keys(run.site_channels)[0]] : null;
    var paint = function () { if (single) api.paintRiver({ share: RC().from(k1, run.era).share, origin: k1, originText: 'release at ' + pointShort(k1), title: 'share of the release still in the river' }); };
    api.annotate(ann); paint();
    if (root.PecosEffects) root.PecosEffects.show(run.id);                            // the charts below follow the run
    var res = '';
    if (want.length) res = rows.length ? '<table>' + rows.join('') + '</table>' : 'That place is upstream of the release: the model shows no change there.';
    else {
      var mo = run.points.mouth, moCh = mo && mo.change_m3s[w[0]], relMean = run.total_mgd * MGD * tf;
      if (gv && gv.arrives_m3s != null) res = 'At the Girvin gauge <b>' + NF(gv.arrives_m3s) + ' m³/s</b> arrives (<b>' + NF(gv.arrives_pct_on, 0) + ' %</b> of the release)' + (gv.share_low10_pct != null ? ', <b>' + NF(gv.share_low10_pct, 0) + ' %</b> of the river on the lowest-flow days' : '');
      if (moCh != null && relMean > 0) res += (res ? '; ' : '') + '<b>' + NF(moCh / relMean * 100, 0) + ' %</b> reaches the Rio Grande';
      res += '.';
    }
    var links = [mapLink(), chartLink(1, { run: run.id })];
    if (run.gauges.length) links.push(chartLink(5, { run: run.id, gauge: '08446500' }));
    return { head: res, more: more, links: links, map: function () { api.whole(); api.annotate(ann); paint(); } };
  }
  function compareAnswer(p, rs, said, api, I) {
    var out = [], miss = [], ann = [], res = [], era = p.era || 'recent';
    rs.forEach(function (g) {
      var r = findRun([g], p.volume_mgd, p.period, p.era); if (!r) { miss.push(g); return; }
      var gi = r.gauges.filter(function (x) { return x.site_no === '08446500'; })[0], mo = r.points.mouth, w = runWindow(r)[0], rel = r.total_mgd * MGD * onFraction(r), ch = mo.change_m3s[w];
      out.push('<tr><td>' + g + '</td><td>' + (gi ? NF(gi.arrives_m3s) + ' m³/s (' + NF(gi.arrives_pct_on, 0) + ' %)' : '') + '</td><td>' + (gi ? NF(gi.share_low10_pct, 1) + ' %' : '') + '</td><td>' + NF(ch) + ' m³/s (' + NF(ch / rel * 100, 0) + ' %)</td></tr>');
      res.push({ g: g, gi: gi && gi.arrives_pct_on, mo: ch / rel * 100 });
      ann.push({ channel: r.site_channels[g], text: g + ' → mouth ' + NF(ch) + ' m³/s' });
    });
    if (!out.length) { var vv = volumesFor(['B'], 'all', p.era); return { html: 'No run exists for that volume and schedule. Runs at each single site exist for ' + vv.join(', ') + ' MGD.', ask: vv.map(function (x) { return 'Compare sites A, B and C at ' + x + ' MGD'; }) }; }
    api.annotate(ann);
    var best = res.slice().sort(function (a, b) { return (b.gi || 0) - (a.gi || 0); })[0];
    return { html: '<b>Sites ' + rs.join(', ') + ' compared, ' + fmtVol(p.volume_mgd) + '</b>, ' + ERA_LABEL[era] + ': share of the release that reaches the Girvin gauge ' + res.map(function (x) { return x.g + ' <b>' + NF(x.gi, 0) + ' %</b>'; }).join(', ') +
        (best && res.length > 1 ? ' (most: site ' + best.g + ')' : '') + '; the Rio Grande ' + res.map(function (x) { return x.g + ' ' + NF(x.mo, 0) + ' %'; }).join(', ') + '.',
      more: '<table><tr class="muted"><td>site</td><td>reaches the Girvin gauge (share of the release)</td><td>release as share of the river at Girvin, lowest 10 % of days</td><td>reaches the mouth (share)</td></tr>' + out.join('') + '</table>' +
        (miss.length ? I('No run for site ' + miss.join(', ') + ' at this volume.') + '<br>' : '') + I('Same volume released at each site on its own; mean of ' + ERA_LABEL[era] + '. Flow only; developer build; not a prediction.'),
      links: [mapLink(), chartLink(3, { vol: p.volume_mgd, run: (findRun([rs[0]], p.volume_mgd, p.period, p.era) || {}).id })], map: function () { api.whole(); api.annotate(ann); } };
  }

  /* ---- which run does the user mean? E1 to E4 of the design, applied to the words of the request ----------------------------------------------------------------
   * The "causes" are the runs that exist; the evidence is what the user wrote (site, volume, schedule). A run that contradicts a word is ruled out (verdict absent, probability 0);
   * a run that agrees is visible; a run the words cannot tell apart is "cannot tell" (neutral). E1 gives a probability to each run and one to "no run". E3 answers when
   * p_max >= 1 - kappa; otherwise E4 picks the question with the best net value (value of the information minus its cost, kappa = cost of asking / cost of a wrong answer),
   * or declines. Same code as the Pecos case of the paper (src/pecos_decision.js). A NEW use of the equations (proposed, not part of the registered results):
   * the parse of the words and the accuracy of the user's reply (0.95) are assumed. */
  var DP = { w: 4, alpha: 1, beta: 1, s0: 0.2, T: 1, gamma: 0.5, acc: 0.95 };      // middle of the registered grid of parameters
  function kappaNow() { var e = document.getElementById('peK'), k = e ? parseFloat(e.value) : 0.3; return k > 0 ? k : 0.3; }
  function slotOf(run, slot) {
    var ks = Object.keys(run.mgd).sort();
    return slot === 'site' ? ks.join('+') : slot === 'volume' ? ks.map(function (k) { return run.mgd[k]; }).join('+') : run.schedule;
  }
  function readRun(run, p) {
    var explicitP = !p.assumed.some(function (a) { return /schedule/.test(a); }), hits = 0;
    if (p.era && p.era !== run.era) return 'absent';                                   // the years named (or assumed: the recent set) rule out the other set of runs
    if (p.era && p.era_said) hits++;
    if (p.sites.length && p.missing.indexOf('site') < 0) { if (p.sites.slice().sort().join('') !== runKey(run)) return 'absent'; hits++; }
    if (p.volume_mgd != null) { if (!Object.keys(run.mgd).every(function (k) { return Math.abs(run.mgd[k] - p.volume_mgd) < 0.005; })) return 'absent'; hits++; }
    if (explicitP) { if (p.period !== run.schedule) return 'absent'; hits++; }
    if (!hits) return 'cannot tell';
    if (!explicitP && run.schedule !== 'all') return 'cannot tell';                  // no schedule words: a release every day is the default reading
    return 'visible';
  }
  function evoiSlot(pi, cand, slot) {                                                // expected value of asking for one slot (partition question)
    var val = {}, outs = [];
    cand.forEach(function (r) { val[r.id] = slotOf(r, slot); if (outs.indexOf(val[r.id]) < 0) outs.push(val[r.id]); });
    var n = outs.length; if (n < 2) return { evoi: 0, outs: outs };
    var tot = 0;
    outs.forEach(function (o) {
      var m = 0;
      pi.forEach(function (x) { var l = x[0] === 'none' ? 1 / n : (val[x[0]] === o ? DP.acc : (1 - DP.acc) / (n - 1)); m = Math.max(m, x[1] * l); });
      tot += m;
    });
    return { evoi: tot - Math.max.apply(null, pi.map(function (x) { return x[1]; })), outs: outs };
  }
  function understood(p, api) {
    var nm = function (g) { var x = siteBy(api, g); return x ? esc(x.name.replace(/^[A-C]\. /, '').replace(/ \(.*$/, '')) : g; }, bits = [];
    if (p.sites.length && p.missing.indexOf('site') < 0) bits.push(p.sites.length > 1 ? 'sites ' + p.sites.join(', ') + ' (each)' : 'site ' + p.sites[0] + ' (' + nm(p.sites[0]) + ')');
    if (p.volume_mgd != null) bits.push(fmtVol(p.volume_mgd));
    bits.push(p.period === 'all' ? 'every day' : (periodText(p.period, p.era) || 'schedule not said'));
    if (p.era) bits.push(ERA_LABEL[p.era]);
    if (p.reads.length) bits.push('reading at ' + p.reads.map(nm).join(' and '));
    return '<b>Release: ' + bits.join(', ') + '.</b>';
  }
  function ceilP() {                                                               // highest p_max the constants allow: one run that matches exactly, nothing else
    var PD = root.PecosDecision; if (!PD) return 1;
    var r = PD.e1({ causes: ['x'] }, { verdicts: { x: 'visible' } }, DP, DP.s0, DP.T, DP.gamma, 'corrected');
    return r.pi.filter(function (x) { return x[0] === 'x'; })[0][1];
  }
  function whyHtml(runs, calc, pi, m, kappa, thr, nets, verdicts, outcome) {
    var P = {}, rowsHtml = '', ruled = 0;
    pi.forEach(function (x) { P[x[0]] = x[1]; });
    calc.rows.forEach(function (r) { if (!r.kept) ruled++; });
    calc.rows.filter(function (r) { return r.kept; }).sort(function (a, b) { return P[b.h] - P[a.h]; }).forEach(function (r) {
      rowsHtml += '<tr><td>' + esc(dispId(r.h)) + '</td><td>' + r.v + '</td><td>' + r.z.toFixed(2) + '</td><td>' + (P[r.h] * 100).toFixed(1) + ' %</td></tr>';
    });
    rowsHtml += '<tr><td>no run matches</td><td></td><td></td><td>' + ((P.none || 0) * 100).toFixed(1) + ' %</td></tr>';
    var h = '<details class="pe-why"><summary>Why this reply? (equations E1 to E4)</summary>' +
      '<p><b>E1</b>: each run gets a score z from what you wrote and becomes a probability. ' + ruled + ' runs are ruled out because their site, volume, schedule or years differ from your words (when you name no years, the recent runs 2022–2025 are the default reading).</p>' +
      '<table><tr class="muted"><td>run</td><td>what your words say</td><td>score z</td><td>probability</td></tr>' + rowsHtml + '</table>' +
      '<p><b>E2</b>: the largest probability is p_max = ' + (m.pmax * 100).toFixed(1) + ' % (' + esc(m.top === 'none' ? 'no run matches' : dispId(m.top)) + '). <b>E3</b>: with κ = ' + kappa.toFixed(2) + ' the tool answers when p_max ≥ 1 − κ = ' + (thr * 100).toFixed(0) + ' %. ' + outcome + '</p>';
    if (nets) h += '<p><b>E4</b>: net value of each question = value of the information − κ:</p><table>' + nets.map(function (n) { return '<tr><td>ask for the ' + n.slot + '</td><td>value ' + n.evoi.toFixed(3) + '</td><td>net ' + (n.evoi - kappa >= 0 ? '+' : '') + (n.evoi - kappa).toFixed(3) + '</td></tr>'; }).join('') + '</table>';
    return h + '<p class="muted">Same equations and code as the Pecos case of the paper (parameters w 4, T 1, γ 0.5). Here the “causes” are the runs you might mean, not defects of the model: a proposed use, not a registered result. The reading of your words and the accuracy of your reply (95 %) are assumed.</p><p><b>What p means.</b> It is the probability that this is the run you meant. It says nothing about how reliable the hydrology is: for that, see “How reliable are these results?”. Highest p reachable with these constants: ' + (ceilP() * 100).toFixed(0) + ' % (a single exact match), because “no run matches” keeps a fixed weight.</p></details>';
  }
  function decideRelease(p, api, I) {
    var runs = RUNS(), PD = root.PecosDecision;
    if (!runs.length || !PD) return { html: 'No run results are loaded in this page.' };
    var kappa = kappaNow(), thr = 1 - kappa, verdicts = {};
    runs.forEach(function (r) { verdicts[r.id] = readRun(r, p); });
    var calc = PD.e1({ causes: runs.map(function (r) { return r.id; }) }, { verdicts: verdicts }, DP, DP.s0, DP.T, DP.gamma, 'corrected');
    var pi = calc.pi.filter(function (x) { return x[1] > 0; }), m = PD.e2(pi, []);
    var cand = runs.filter(function (r) { return verdicts[r.id] !== 'absent'; });
    var said = understood(p, api);
    if (m.pmax >= thr && m.top !== 'none') {
      var run = runs.filter(function (r) { return r.id === m.top; })[0];
      if (p.missing.length) {                                                         // the words named no site or volume, but only one run fits: say so
        p.sites = Object.keys(run.mgd); p.site = p.sites[0]; p.volume_mgd = run.mgd[p.site]; p.missing = [];
        p.assumed.push('site and volume taken from the run that fits your words'); said = understood(p, api);
      }
      api.whole();
      var rt = releaseTables(run, p, api, I);
      return { html: said + '<br>' + rt.head, more: (p.assumed.length ? I('Assumed: ' + p.assumed.join('; ') + '.') + '<br>' : '') + rt.more + whyHtml(runs, calc, pi, m, kappa, thr, null, verdicts, 'It answers.'), links: rt.links, map: rt.map };
    }
    api.whole();
    if (m.pmax >= thr) {                                                              // E3: "none of the known causes" is itself the answer
      var rs = p.sites, vols = rs.length ? volumesFor(rs, p.period, p.era) : [], dryTxt = 'the dry year ' + DRY_YEAR[p.era || 'recent'];
      var msg = rs.length && vols.length ? 'There is no run at that volume. For ' + (rs.length > 1 ? 'these sites together' : 'site ' + rs[0]) + (p.period === 'all' ? '' : ' with this schedule') + ', runs exist for ' + vols.join(', ') + ' MGD.'
        : (rs.length && p.period !== 'all' ? 'A release ' + { dry: 'only in ' + dryTxt, summer: 'only from June to September' }[p.period] + ' was run only for site A at 10 MGD.' : 'No run matches that combination of site, volume and schedule.');
      var chipsN = rs.length && vols.length ? vols.map(function (x) { return x + ' MGD'; }) : (p.period !== 'all' ? ['Release 10 MGD at site A in June to September', 'Release 10 MGD at site A in ' + dryTxt] : ['Which runs are there?']);
      return { html: said + '<br>' + msg + ' ' + I('I will not make up a number for a run that does not exist.') + whyHtml(runs, calc, pi, m, kappa, thr, null, verdicts, 'The most likely reading is that no run matches, so it says so.'),
               ask: chipsN, keep: rs.length > 0 && vols.length > 0 };
    }
    var nets = ['site', 'volume', 'schedule'].map(function (slot) { var e = evoiSlot(pi, cand, slot); return { slot: slot, evoi: e.evoi, outs: e.outs }; }).sort(function (a, b) { return b.evoi - a.evoi; });
    var best = nets[0];
    if (best.evoi - kappa > 0) {
      var q, chipsQ;
      if (best.slot === 'site') {
        q = 'Which site? A (Orla), B (Pecos / Barstow) or C (Girvin).';
        chipsQ = best.outs.map(function (o) { var ks = o.split('+'); if (ks.length === 1) return 'Site ' + o; var r0 = cand.filter(function (r) { return slotOf(r, 'site') === o; })[0]; return 'Release ' + r0.mgd[Object.keys(r0.mgd)[0]] + ' MGD at ' + ks.join(', '); });
      } else if (best.slot === 'volume') {
        var vs = best.outs.slice().sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
        q = 'How much water? For example 4.2 MGD (0.184 m³/s). Runs exist for ' + vs.map(function (x) { return x.split('+')[0]; }).join(', ') + ' MGD' + (p.sites.length > 1 ? ' at each of these sites' : '') + '.';
        chipsQ = vs.map(function (x) { return x.split('+')[0] + ' MGD'; });
      } else {
        q = 'Which schedule: every day of the year, only the dry year ' + DRY_YEAR[p.era || 'recent'] + ', or only June to September?';
        chipsQ = best.outs.map(function (o) { return { all: 'All years', dry: 'The dry year ' + DRY_YEAR[p.era || 'recent'], summer: 'June to September' }[o]; });
      }
      return { html: said + '<br>' + q + whyHtml(runs, calc, pi, m, kappa, thr, nets, verdicts, 'p_max is below the threshold, so it asks (E4 picked the question: ' + best.slot + ').'), ask: chipsQ, keep: true };
    }
    var guess = m.top !== 'none' ? runs.filter(function (r) { return r.id === m.top; })[0] : null, gks = guess ? Object.keys(guess.mgd) : [];
    var gtxt = guess ? 'release at ' + (gks.length > 1 ? 'sites ' + gks.join(', ') : 'site ' + gks[0]) + ' ' + guess.mgd[gks[0]] + ' mgd ' + { all: 'all years', dry: 'dry year', summer: 'june to september' }[guess.schedule] : '';
    return { html: said + '<br>I decline to pick a run: ' + (guess ? 'my best guess is ' + esc(dispId(guess.id)) + ' (' + (m.pmax * 100).toFixed(0) + ' %), below the ' + (thr * 100).toFixed(0) + ' % needed at this κ' : 'no run is likely enough') + ', and asking would not pay. ' +
      I('A small κ is demanding: some probability always stays on “no run matches”, so even a complete request may be declined. Raise κ, or say the site, the volume and the schedule.') +
      whyHtml(runs, calc, pi, m, kappa, thr, nets, verdicts, 'p_max is below the threshold and no question has a positive net value, so it declines.'), ask: (guess ? [gtxt.replace(/^release/, 'Release')] : []).concat(['Which runs are there?']) };
  }

  /* ---- MORE QUESTIONS, for the people who would read these results: a permit reviewer, someone who lives or farms downstream, a water planner, an operator.
   * Every number is read from a finished run (PECOS_RESULTS) or from the observed USGS gauges with the change of the run added day by day (PECOS_EFFECTS); nothing is computed
   * that a run does not give. A question that needs one run asks for the site and the volume, and declines when there is no run, like the release question. */
  var GAUGE = { '08412500': ['Orla', 79], '08437710': ['Grandfalls', 57], '08446500': ['Girvin', 43], '08447000': ['Sheffield', 23] };
  var MONTH_NAME = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var UNIT_NAME = { mgd: 'MGD', m3s: 'm³/s', bpd: 'barrels per day', afy: 'acre-feet per year' };
  function EFF() { return root.PECOS_EFFECTS || {}; }
  function gaugeOf(run, site) { return run.gauges.filter(function (g) { return g.site_no === site; })[0]; }
  function fmtN(x) { return Math.round(x).toLocaleString('en-US'); }

  function resolveRun(p) {                               // the run the words point to, or the reply that asks for what is missing / says there is none
    var rs = p.sites.length ? p.sites : (p.site ? [p.site] : []);
    if (p.missing.indexOf('site') >= 0 || !rs.length) return { reply: { html: 'Which site? A (Orla), B (Pecos / Barstow) or C (Girvin).', ask: ['Site A', 'Site B', 'Site C'], keep: true } };
    if (p.missing.indexOf('volume') >= 0) { var av = volumesFor(rs, p.period, p.era); return { reply: { html: 'How much water? For example 4.2 MGD (0.184 m³/s). Runs exist for ' + av.join(', ') + ' MGD.', ask: av.map(function (x) { return x + ' MGD'; }), keep: true } }; }
    var run = findRun(rs, p.volume_mgd, p.period, p.era);
    if (!run) { var vols = volumesFor(rs, p.period, p.era); return { reply: { html: 'There is no run at that volume and schedule. ' + (vols.length ? 'For ' + (rs.length > 1 ? 'these sites together' : 'site ' + rs[0]) + ' runs exist for ' + vols.join(', ') + ' MGD. ' : '') + '<span class="muted">I will not make up a number for a run that does not exist.</span>', ask: vols.map(function (x) { return x + ' MGD'; }), keep: vols.length > 0 } }; }
    return { run: run };
  }

  function unitsAnswer(v, unit) {
    var mgd = unit === 'mgd' ? v : unit === 'bpd' ? v * 42 / 1e6 : unit === 'afy' ? v / 1120.2 : v / MGD;
    var all = [0.84, 4.2, 5.04, 10, 25], near = all.slice().sort(function (a, b) { return Math.abs(a - mgd) - Math.abs(b - mgd); })[0];
    var forms = { mgd: NF(mgd, mgd < 1 ? 3 : 2) + ' MGD', m3s: NF(mgd * MGD, 3) + ' m³/s', bpd: fmtN(mgd * 1e6 / 42) + ' barrels per day', afy: fmtN(mgd * 1120.2) + ' acre-feet per year' };
    return { html: fmtN(v) + ' ' + UNIT_NAME[unit] + ' = <b>' + forms.mgd + '</b>' + ['m3s', 'bpd', 'afy'].filter(function (k) { return k !== unit; }).map(function (k) { return ' = ' + forms[k]; }).join('') + '.' +
      '<br><span class="muted">The runs release 0.84, 4.2, 5.04, 10 and 25 MGD at site A (4.2, 10 and 25 at B and C); the closest to this volume is ' + near + ' MGD.</span>', ask: ['Release ' + near + ' MGD at site A'] };
  }

  function permitsAnswer(p) {
    var era = p.era || 'recent', rs = RUNS().filter(function (r) { return r.era === era && r.basis === 'volume of a real permit application'; }).sort(function (a, b) { return a.total_mgd - b.total_mgd; }), E = EFF();
    if (!rs.length) return { html: 'No run is based on a permit application in this set of years.' };
    var note = { 0.84: 'reported in the press, April 2024', 4.2: 'application to the TCEQ, WQ0005495000', 5.04: 'the two applications together' };
    var rows = rs.map(function (r) {
      var g = gaugeOf(r, '08446500'), mo = r.points.mouth.change_m3s[r.window];
      return '<tr><td>' + r.total_mgd + ' MGD <span class="muted">(' + (note[r.total_mgd] || '') + ')</span></td><td>' + fmtN(r.barrels_per_day) + '</td><td>' + NF(g.arrives_m3s) + ' m³/s</td><td>' + NF(g.share_all_pct, 0) + ' % / ' + NF(g.share_low10_pct, 0) + ' %</td><td>' + NF(mo) + ' m³/s</td></tr>';
    }).join('');
    var o = E.observed && E.observed[era] && E.observed[era]['08446500'], r4 = rs.filter(function (r) { return r.total_mgd === 4.2; })[0], w = r4 && E.with_obs && E.with_obs[r4.id] && E.with_obs[r4.id]['08446500'];
    return { html: '<b>Volumes of the real permit applications</b> (released at site A, ' + ERA_LABEL[era] + (p.era_said ? '' : ', assumed') + '): ' + rs.map(function (r) { return '<b>' + r.total_mgd + '</b>'; }).join(', ') + ' MGD.' +
        (o && w ? ' With 4.2 MGD the observed median flow at Girvin goes from ' + NF(o.fdc[4], 2) + ' to <b>' + NF(w.fdc[4], 2) + ' m³/s</b>, and the low flow (exceeded 90 % of days) from ' + NF(o.fdc[6], 2) + ' to <b>' + NF(w.fdc[6], 2) + ' m³/s</b>.' : ''),
      more: '<table><tr class="muted"><td>volume</td><td>barrels per day</td><td>reaches the Girvin gauge</td><td>share of the observed river at Girvin: all days / lowest 10 % of days</td><td>reaches the Rio Grande</td></tr>' + rows + '</table>' +
        '<span class="muted">These are the volumes of the applications, not a review of them: the sites are channel centres, the model is not calibrated and the runs are flow only.</span>',
      links: r4 ? [chartLink(5, { run: r4.id, gauge: '08446500' })] : [], ask: ['Release 4.2 MGD at site A', 'How many dry days would 4.2 MGD at site A leave at Girvin?'] };
  }

  function erasAnswer(p, api) {
    var rs = p.sites.length ? p.sites : (p.site ? [p.site] : ['A']), vol = p.volume_mgd != null ? p.volume_mgd : 10, per = p.period || 'all', a = findRun(rs, vol, per, 'recent'), b = findRun(rs, vol, per, 'early'), E = EFF();
    if (!a || !b) { var vols = volumesFor(rs, per, 'recent'); return { html: 'There is no pair of runs for that site, volume and schedule. ' + (vols.length ? 'For ' + (rs.length > 1 ? 'these sites together' : 'site ' + rs[0]) + ' runs exist for ' + vols.join(', ') + ' MGD in both sets of years.' : ''), ask: vols.map(function (x) { return 'Compare 2003–2009 and 2022–2025 for site A at ' + x + ' MGD'; }) }; }
    var cell = function (r) {
      var g = gaugeOf(r, '08446500'), mo = r.points.mouth.change_m3s[r.window], rel = r.total_mgd * MGD * onFraction(r), o = E.observed && E.observed[r.era]['08446500'], w = E.with_obs && E.with_obs[r.id] && E.with_obs[r.id]['08446500'];
      return [NF(g.arrives_pct_on, 0) + ' %', NF(mo / rel * 100, 0) + ' %', o ? NF(o.fdc[4], 2) + ' m³/s' : '', o && w ? NF(w.fdc[4], 2) + ' m³/s' : '', NF(g.share_all_pct, 0) + ' % / ' + NF(g.share_low10_pct, 0) + ' %'];
    }, ca = cell(a), cb = cell(b), lab = ['reaches the Girvin gauge (share of the release)', 'reaches the Rio Grande (share of the release)', 'observed median flow at Girvin', 'median flow at Girvin with the release added', 'release as share of the river at Girvin: all days / lowest 10 %'];
    var rows = lab.map(function (l, i) { return '<tr><td>' + l + '</td><td>' + ca[i] + '</td><td>' + cb[i] + '</td></tr>'; }).join('');
    return { html: '<b>The same release in both sets of years</b> (' + (rs.length > 1 ? 'sites ' + rs.join(', ') + ' (each)' : 'site ' + rs[0]) + ', ' + fmtVol(vol) + '): reaches Girvin <b>' + ca[0] + '</b> in 2022–2025 and <b>' + cb[0] + '</b> in 2003–2009; reaches the Rio Grande ' + ca[1] + ' and ' + cb[1] + '. The recent river is far lower, so the same water is a much bigger part of it.',
      more: '<table><tr class="muted"><td></td><td>2022–2025</td><td>2003–2009</td></tr>' + rows + '</table><span class="muted">What reaches Girvin is the same; the stretch below Girvin loses more in 2022–2025.</span>',
      links: [chartLink(1, { run: a.id }), chartLink(1, { run: b.id })].map(function (l, i) { l.t = i ? '2003–2009' : '2022–2025'; return l; }) };
  }

  function dryDaysAnswer(p, api, I) {
    var r = resolveRun(p); if (r.reply) return r.reply;
    var run = r.run, E = EFF(), lines = [], key = null;
    var rows = run.gauges.map(function (g) {
      var o = E.observed && E.observed[run.era][g.site_no], w = E.with_obs && E.with_obs[run.id] && E.with_obs[run.id][g.site_no]; if (!o || !w || !o.below) return '';
      if (g.site_no === '08446500' || !key) key = { g: g, o: o, w: w };
      return '<tr><td>' + esc(g.name) + '</td><td>' + NF(o.below['0.01'], 0) + ' % → ' + NF(w.below['0.01'], 0) + ' %</td><td>' + NF(o.below['0.1'], 0) + ' % → ' + NF(w.below['0.1'], 0) + ' %</td><td class="muted">' + o.days + '</td></tr>';
    }).join('');
    api.whole();
    return { html: understood(p, api) + (key ? '<br>At the <b>' + esc(key.g.name) + '</b> gauge (' + ERA_LABEL[run.era] + '), days with almost no flow, observed → with this release: ' + (key.o.below['0.01'] >= 0.5 || key.w.below['0.01'] >= 0.5 ? 'under 0.01 m³/s <b>' + NF(key.o.below['0.01'], 0) + ' % → ' + NF(key.w.below['0.01'], 0) + ' %</b>; ' : '') + 'under 0.1 m³/s <b>' + NF(key.o.below['0.1'], 0) + ' % → ' + NF(key.w.below['0.1'], 0) + ' %</b> of the days.' : '<br>The gauges are upstream of this release, so their days do not change.'),
      more: (p.assumed.length ? I('Assumed: ' + p.assumed.join('; ') + '.') + '<br>' : '') + '<b>Days with almost no flow, as observed and with this release added</b> (USGS gauges, ' + ERA_LABEL[run.era] + '; run ' + esc(dispId(run.id)) + '):' +
        '<table><tr class="muted"><td></td><td>days under 0.01 m³/s (10 L/s)</td><td>days under 0.1 m³/s</td><td>days with a record</td></tr>' + rows + '</table>' +
        I('Share of days, from the USGS flow of each day plus the change the run gives on that day. A gauge upstream of the release is not listed.' + (run.schedule !== 'all' ? ' This release is on only ' + periodText(run.schedule, run.era).replace(' only', '') + ', so the share of days is averaged over the whole window.' : '') + ' Flow only; developer build; not a prediction.'),
      links: key ? [chartLink(5, { run: run.id, gauge: key.g.site_no })] : [] };
  }

  function monthsAnswer(p, api, I) {
    var r = resolveRun(p); if (r.reply) return r.reply;
    var run = r.run, E = EFF(), site = p.gauge, g = gaugeOf(run, site), nm = GAUGE[site][0];
    if (!g) return { html: understood(p, api) + '<br>The ' + nm + ' gauge is upstream of this release, so the river there does not change. Try Girvin or Sheffield.', ask: ['Which months matter most at Girvin for 10 MGD at site A?'] };
    var o = E.observed[run.era][site].month, w = E.with_obs[run.id][site].month, best = -1, low = -1, rows = '';
    for (var i = 0; i < 12; i++) {
      if (o[i] == null || w[i] == null) { rows += '<tr><td>' + MONTH_NAME[i] + '</td><td colspan="3" class="muted">no record</td></tr>'; continue; }
      var sh = w[i] > 0 ? (w[i] - o[i]) / w[i] * 100 : 0;
      if (best < 0 || sh > ((w[best] - o[best]) / w[best] * 100)) best = i;
      if (low < 0 || o[i] < o[low]) low = i;
      rows += '<tr><td>' + MONTH_NAME[i] + '</td><td>' + NF(o[i], 2) + '</td><td>' + NF(w[i], 2) + '</td><td>' + NF(sh, 0) + ' %</td></tr>';
    }
    api.whole();
    var bsh = best >= 0 && w[best] > 0 ? (w[best] - o[best]) / w[best] * 100 : 0;
    return { html: understood(p, api) + '<br>At the <b>' + nm + '</b> gauge (' + ERA_LABEL[run.era] + ') the river is lowest in <b>' + (low >= 0 ? MONTH_NAME[low] : '') + '</b>' + (low >= 0 ? ' (' + NF(o[low], 2) + ' m³/s)' : '') + ' and the release is the biggest part of it in <b>' + (best >= 0 ? MONTH_NAME[best] : '') + '</b> (' + NF(bsh, 0) + ' % of the river).',
      more: (p.assumed.length ? I('Assumed: ' + p.assumed.join('; ') + '.') + '<br>' : '') + '<b>Month by month at the ' + nm + ' gauge</b> (mean flow, m³/s; USGS ' + ERA_LABEL[run.era] + ', run ' + esc(dispId(run.id)) + '):' +
        '<table><tr class="muted"><td></td><td>observed</td><td>with the release</td><td>release as share of the river</td></tr>' + rows + '</table>' + I('Monthly means of the days with a record. Flow only; developer build; not a prediction.'),
      links: [chartLink(4, { run: run.id, pt: GAUGE[site][1] })] };
  }

  function limitsAnswer() {
    var ri = eraInfo('recent'), bo = (ri.base_vs_usgs || []).filter(function (b) { return /Girvin/.test(b.gauge); })[0], wu = (ri.warmup_check || [])[2];
    return { html: '<b>How far to trust these answers.</b> Each one is what a finished run of the Pecos SWAT+ model gave: <b>flow only</b>, a <b>model that is not calibrated</b> and a developer build. Points between the sites and mixes are estimates (they match the real runs to within ' + (reachReady() ? NF(Math.max(RC().checkPts('recent'), RC().checkPts('early')), 1) : '0.2') + ' points of percent where that can be checked). With no run for your question, it says so; it never makes up a number.',
      more: '<ul class="pe-ul">' +
      '<li><b>What they are.</b> The page never runs the model: every number is read from a finished run or from the USGS gauges with the change of the run added day by day.</li>' +
      '<li><b>The model is not calibrated.</b> ' + (bo ? 'In 2022–2025 its mean flow at Girvin is ' + NF(bo.sim_mean_m3s, 1) + ' m³/s against ' + NF(bo.obs_mean_m3s, 2) + ' observed' : 'Its flows are far above the gauges’') + ' (2.5 to 6 times in 2003–2009). That is why the answers use the <i>change</i> a release produces and add it to the observed river.</li>' +
      '<li><b>The same release gives the same share.</b> The share that reaches Girvin does not depend on the volume (0.84 to 25 MGD) or on the years, which makes it a stable result of the model, but it is still the model’s.</li>' +
      '<li><b>Points between the sites and mixes are estimates.</b> Only A, B and C were run. For any other point the share is the one the nearest run upstream keeps down each stretch, and a mix is the sum of single-site results.</li>' +
      '<li><b>Developer build.</b> The runs use SWAT+ 62.0.1 with a patch that lets GWFLOW’s river exchange reach the streamflow; they have not yet been repeated with the corrected SWAT+ binary.</li>' +
      '<li><b>Warm-up.</b> ' + (wu ? 'Starting three years earlier changes the 2022–2025 base flow at Girvin by ' + NF(wu.diff_pct, 1) + ' %; ' : '') + 'whether it changes the share that arrives was not tested.</li>' +
      '<li><b>Scenarios, not permits.</b> The sites are channel centres and the volumes 10 and 25 MGD are illustrative; the page is not a permit assessment. Not included: climate change, other sources of water, effluent quality.</li></ul>', ask: ['What can I ask?', 'Which runs are there?'] };
  }

  function askAnswer() {
    var G = function (who, qs) { return '<li><b>' + who + '</b><br>' + qs.map(function (q) { return '“' + q + '”'; }).join(' &middot; ') + '</li>'; };
    return { html: '<b>What you can ask</b> (in English or Spanish; 2022–2025 unless you name the years): <b>where a release goes</b> along the river, <b>mixes</b> of releases, <b>how much to release</b> for a goal, <b>dry days</b>, <b>months</b>, the <b>permit volumes</b>, and the <b>land use, slope and soil</b> of a place. You can also click the river or a subbasin. Pick one:',
      more: '<ul class="pe-ul">' +
      G('Reviewing a permit', ['What do the permit applications add?', 'Release 4.2 MGD at site A', 'How reliable are these results?']) +
      G('Living or farming downstream', ['How many dry days would 4.2 MGD at site A leave at Girvin?', 'Which months matter most at Girvin for 10 MGD at site A?', 'How much reaches the Rio Grande from site B at 25 MGD?']) +
      G('Planning where to release', ['Compare sites A, B and C at 10 MGD', 'Release 10 MGD at site B in the dry year', 'Release 10 MGD at site A in June to September']) +
      G('Operating a treatment plant', ['Release 100,000 barrels per day at site A', 'How much is 4.2 MGD in barrels per day?', 'Release 12,000 acre-feet per year at site A']) +
      G('Landowners, ranchers', ['Slope and soil at Girvin', 'What is the elevation of subbasin 95?']) +
      G('Looking along the river', ['How far does the water go from site A?', 'Where is the water lost?', 'Release 10 MGD at km 100 (or click the river)']) +
      G('Sizing a release', ['How much do I need to release at site A to get 0.3 m³/s at Girvin?', 'Release 5 MGD at A and 8 MGD at B']) +
      G('Comparing then and now', ['Compare 2003–2009 and 2022–2025 for 10 MGD at site A']) + '</ul>', ask: ['How far does the water go from site A?', 'Release 10 MGD at km 100', 'Release 5 MGD at A and 8 MGD at B', 'How much do I need to release at site A to get 0.3 m³/s at Girvin?', 'What do the permit applications add?', 'How many dry days would 4.2 MGD at site A leave at Girvin?', 'Slope and soil at Girvin', 'How reliable are these results?'] };
  }

  /* ---- where the water goes along the river (PecosReach, the profile of the 81 channels): how far it goes, a release at any point, mixes of releases, the volume needed ---- */
  var SITE_CH = { A: 80, B: 69, C: 44 };
  var CHART_LABEL = { 1: 'Chart 1: how much stays in the river', 2: 'Chart 2: flow curve', 3: 'Chart 3: which site raises the flow', 4: 'Chart 4: month by month', 5: 'Chart 5: observed river with the release' };
  function RC() { return root.PecosReach; }
  function reachReady() { return RC() && RC().ready(); }
  function pointName(ch) { return { 80: 'site A (Orla / Salt Creek)', 69: 'site B (Pecos / Barstow)', 44: 'site C (Girvin)' }[ch] || ('km ' + NF(RC().chInfo(ch).km, 0) + ' (channel ' + ch + ')'); }
  function pointShort(ch) { return { 80: 'site A', 69: 'site B', 44: 'site C' }[ch] || ('km ' + NF(RC().chInfo(ch).km, 0)); }
  function releasePts(p) {                               // [{ch}] the release points the words name
    if (p.at) return [{ ch: p.at.ch }];
    var s = (p.sites || []).length ? p.sites : (p.site ? [p.site] : []);
    return s.filter(function (g) { return SITE_CH[g]; }).map(function (g) { return { ch: SITE_CH[g] }; });
  }
  function shareNotes(share, k) {                         // a label where the share is below 100 % and has changed since the last label
    var last = null;
    return RC().places(k).filter(function (pl) { var v = Math.round(RC().at(share, pl.ch) * 100), keep = RC().at(share, pl.ch) < 0.995 && v !== last; if (keep) last = v; return keep; }).map(function (pl) { return { channel: pl.ch, text: NF(RC().at(share, pl.ch) * 100, 0) + ' %' }; });
  }
  function gaugeObs(era, ch) {                           // the observed river at a gauge in this set of years (from any run of the era)
    var r = RUNS().filter(function (x) { return x.era === era; })[0]; if (!r) return null;
    return r.gauges.filter(function (g) { return g.channel === ch; })[0] || null;
  }
  var TARGET_NAME = { 79: 'the Orla gauge', 69: 'Pecos / Barstow', 57: 'the Grandfalls gauge', 43: 'the Girvin gauge', 23: 'the Sheffield gauge', 1: 'the mouth at the Rio Grande' };
  function lossList(k, era, I) {                         // the stretches where the model loses water, below channel k
    var L = RC().losses(RC().from(80, era).share, 80).filter(function (l) { return l.ch0 < k; });
    if (!L.length) return '<br>' + I('The model loses no water below this point.');
    return '<br><b>Where the model loses water</b> (net loss: the model does not say how much is seepage to the aquifer and how much evaporation):<ul class="pe-ul">' + L.map(function (l) {
      return '<li>' + (l.ch0 === l.ch1 ? 'channel ' + l.ch0 : 'channels ' + l.ch0 + '–' + l.ch1) + ', km ' + NF(l.km0, 0) + '–' + NF(l.km1, 0) + (l.ch1 === 1 ? ' (the last channel, which ends at the Rio Grande)' : '') + ': <b>' + NF(l.rel * 100, 0) + ' %</b> of the water that arrives there is lost</li>';
    }).join('') + '</ul>' + I('Everywhere else the model passes the water on unchanged, so the loss falls in few places rather than building up gradually. Why it falls there has not been checked yet; take it as how the model behaves, not as a measurement.');
  }
  function placeRows(share, k, mgd) {
    return RC().places(k).map(function (pl) {
      var s = RC().at(share, pl.ch);
      return '<tr><td>' + pl.name + ' <span class="muted">(km ' + NF(RC().chInfo(pl.ch).km, 0) + ')</span></td><td>' + NF(s * 100, 0) + ' %</td>' + (mgd != null ? '<td>' + NF(s * mgd * MGD) + ' m³/s</td>' : '') + '</tr>';
    }).join('');
  }
  /* An answer is short: the result in a line or two (html), what a person may want to check folded away (more), and buttons that show it: on the map (map, which repeats what the
   * answer did to the map) or in one of the charts below (links). */
  function chartLink(n, o) { var l = { k: 'chart', n: n }; for (var x in (o || {})) l[x] = o[x]; return l; }
  function mapLink() { return { k: 'map' }; }
  function runIdFor(src, era, mgd) { var r = findRun([src], mgd || 10, 'all', era) || findRun([src], 10, 'all', era) || findRun([src], 4.2, 'all', era); return r ? r.id : null; }
  function noLead(s) { return String(s).replace(/^<br>/, ''); }
  function keyShares(sh, k) {                             // "76 % at the Girvin gauge and 31 % at the Rio Grande", for the points below the release
    return [[43, 'at the Girvin gauge'], [1, 'at the Rio Grande']].filter(function (x) { return x[0] < k; }).map(function (x) { return '<b>' + NF(RC().at(sh, x[0]) * 100, 0) + ' %</b> ' + x[1]; }).join(' and ');
  }
  function reachAnswer(p, api, I) {
    if (!reachReady()) return { html: 'The profile of the river is not loaded in this page.' };
    var era = p.era || 'recent', pts = releasePts(p), mgd = p.volume_mgd, ass = p.era_said ? '' : ' ' + I('(Assumed: 2022–2025.)'), k, sh, show, f;
    if (!pts.length) {
      var cols = [80, 69, 44], pl = RC().places(80), prof = cols.map(function (c) { return RC().from(c, era).share; });
      show = function () { api.whole(); api.paintRiver({ share: prof[0], origin: 80, originText: 'release at A', title: 'share of a release at A still in the river' }); api.annotate(shareNotes(prof[0], 80)); };
      show();
      return { html: '<b>How far does the water go?</b> Still in the river at the Girvin gauge: ' + prof.map(function (s, i) { return '<b>' + NF(RC().at(s, 43) * 100, 0) + ' %</b> of a release at ' + 'ABC'.charAt(i); }).join(', ') + ' (any volume, ' + ERA_LABEL[era] + '). The map shows A; click the river for any other point.',
        more: 'Share of a release still in the river, from each site:<table><tr class="muted"><td></td><td>released at A</td><td>at B</td><td>at C</td></tr>' + pl.map(function (q) {
          return '<tr><td>' + q.name + ' <span class="muted">(km ' + NF(RC().chInfo(q.ch).km, 0) + ')</span></td>' + cols.map(function (c, i) { return '<td>' + (q.ch < c ? NF(RC().at(prof[i], q.ch) * 100, 0) + ' %' : '–') + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>' + noLead(lossList(80, era, I)),
        links: [mapLink(), chartLink(1, { run: runIdFor('A', era) })], map: show, ask: ['How far does the water go from site B?', 'Release 10 MGD at km 100', 'Compare sites A, B and C at 10 MGD'] };
    }
    k = pts[0].ch; f = RC().from(k, era); sh = f.share;
    var half = RC().crossing(sh, k, 0.5), real = { 80: 1, 69: 1, 44: 1 }[k];
    show = function () { api.whole(); api.paintRiver({ share: sh, origin: k, originText: 'release at ' + pointShort(k), title: 'share of the release still in the river' }); api.annotate(shareNotes(sh, k)); };
    show();
    return { html: '<b>Release at ' + esc(pointShort(k)) + '</b>' + (mgd != null ? ' (' + fmtVol(mgd) + ')' : '') + ', ' + ERA_LABEL[era] + '. Still in the river: ' + keyShares(sh, k) + '.' +
        (mgd != null && k > 43 ? ' At Girvin that is <b>' + NF(RC().at(sh, 43) * mgd * MGD) + ' m³/s</b>.' : '') +
        (half ? ' Half is gone between km ' + NF(RC().chInfo(half.ch + 1).km, 0) + ' and ' + NF(half.km, 0) + '.' : ''),
      more: '<table><tr class="muted"><td></td><td>still in the river</td>' + (mgd != null ? '<td>flow added</td>' : '') + '</tr>' + placeRows(sh, k, mgd) + '</table>' + noLead(lossList(k, era, I)) + '<br>' +
        I(real ? 'This is a site of the runs: the shares are the finished run.' : 'There is no run at this point: the shares are those the run of site ' + f.src + ' keeps down each stretch (see “How reliable are these results?”).') + ' ' + I('Flow only; the model is a developer build.'),
      links: [mapLink(), chartLink(1, { run: runIdFor(f.src, era, mgd) })], map: show, ask: ['How far does the water go from site B?', 'Release 10 MGD at km 100'] };
  }
  function anywhereAnswer(p, api, I) {
    if (!reachReady()) return { html: 'The profile of the river is not loaded in this page.' };
    var era = p.era || 'recent', k = p.at.ch, mgd = p.volume_mgd, ci = RC().chInfo(k);
    if (mgd == null) return { html: 'How much water at ' + esc(pointName(k)) + '? Any volume from 0.84 to 25 MGD works (the share that stays in the river does not depend on it).', ask: ['4.2 MGD', '10 MGD', '25 MGD'], keep: true };
    if (k > 80) k = 80;
    var f = RC().from(k, era), sh = f.share, g = gaugeObs(era, 43), real = { 80: 'A', 69: 'B', 44: 'C' }[k], head = '<b>Release ' + fmtVol(mgd) + ' at ' + esc(pointName(k)) + '</b>, ' + ERA_LABEL[era] + (p.era_said ? '' : ' ' + I('(assumed)')) + ': ';
    if (g && k > 43) {
      var add = RC().at(sh, 43) * mgd * MGD, share = add / (add + g.obs_low10_mean_m3s) * 100;
      head += 'at the Girvin gauge <b>' + NF(add) + ' m³/s</b> arrives (<b>' + NF(RC().at(sh, 43) * 100, 0) + ' %</b> of the release), equal to ' + NF(add / g.obs_median_m3s * 100, 0) + ' % of the observed median flow and <b>' + NF(share, 0) + ' %</b> of the river on the lowest-flow days.';
    } else head += 'still in the river: ' + keyShares(sh, k) + '.';
    var show = function () { api.whole(); api.paintRiver({ share: sh, origin: k, originText: 'release at ' + pointShort(k), title: 'share of the release still in the river' }); api.annotate(shareNotes(sh, k)); };
    show();
    var rid = runIdFor(f.src, era, real ? mgd : 10), links = [mapLink(), chartLink(1, { run: rid })];
    if (g && k > 43) links.push(chartLink(5, { run: rid, gauge: '08446500' }));
    return { html: head,
      more: 'Mean while the water is released:<table><tr class="muted"><td></td><td>still in the river</td><td>flow added</td></tr>' + placeRows(sh, k, mgd) + '</table>' + noLead(lossList(k, era, I)) + '<br>' +
        I(real ? 'This is a site of the runs: the numbers are the finished run' + (RUNS().some(function (r) { return r.era === era && Object.keys(r.mgd).join('') === real && Math.abs(r.mgd[real] - mgd) < 0.005 && r.schedule === 'all'; }) ? ' at this volume.' : ' scaled to this volume (the share does not depend on it).')
          : 'There is no run at this point. The estimate takes the share that the run of site ' + f.src + ' keeps down each stretch of the river (the charts show that run). The same method gives the real runs of B and C to within ' + NF(RC().checkPts(era), 1) + ' points of percent. Flow only; not a permit assessment.'),
      links: links, map: show, ask: ['How far does the water go from site B?', 'Release ' + mgd + ' MGD at km ' + NF(Math.max(8, ci.km - 40), 0), 'How much do I need to release at site A to get 0.3 m³/s at Girvin?'] };
  }
  function mixAnswer(p, api, I) {
    if (!reachReady()) return { html: 'The profile of the river is not loaded in this page.' };
    var era = p.era || 'recent', rel = p.mix.map(function (m) { return { ch: m.ch, mgd: m.mgd }; }), M = RC().mix(rel, era), tot = M.total, totMgd = tot / MGD, top = Math.max.apply(null, rel.map(function (r) { return r.ch; }));
    var rows = RC().places(top).map(function (pl) { var a = RC().at(M.add, pl.ch); return '<tr><td>' + pl.name + ' <span class="muted">(km ' + NF(RC().chInfo(pl.ch).km, 0) + ')</span></td><td>' + NF(a) + ' m³/s</td><td>' + NF(a / tot * 100, 0) + ' %</td></tr>'; }).join('');
    var g = gaugeObs(era, 43), head = '<b>' + rel.map(function (r) { return fmtVol(r.mgd) + ' at ' + esc(pointShort(r.ch)); }).join(' + ') + '</b> (' + NF(totMgd, 2) + ' MGD together), ' + ERA_LABEL[era] + (p.era_said ? '' : ' ' + I('(assumed)')) + ': ';
    if (g && top > 43) { var a43 = RC().at(M.add, 43); head += 'at the Girvin gauge <b>' + NF(a43) + ' m³/s</b> arrives (<b>' + NF(a43 / tot * 100, 0) + ' %</b> of the total), equal to ' + NF(a43 / g.obs_median_m3s * 100, 0) + ' % of the observed median flow and ' + NF(a43 / (a43 + g.obs_low10_mean_m3s) * 100, 0) + ' % of the river on the lowest-flow days.'; }
    else head += NF(RC().at(M.add, 1) / tot * 100, 0) + ' % of the total reaches the Rio Grande.';
    var abc = findRun(['A', 'B', 'C'], 4.2, 'all', era), chk = '';
    if (abc) {
      var gi = abc.gauges.filter(function (x) { return x.site_no === '08446500'; })[0], s3 = (RC().at(RC().from(80, era).share, 43) + RC().at(RC().from(69, era).share, 43) + RC().at(RC().from(44, era).share, 43)) / 3 * 100;
      if (gi) chk = ' Check: for A + B + C at 4.2 MGD each, adding the single-site shares gives ' + NF(s3, 1) + ' % at the Girvin gauge and the finished run gives ' + NF(gi.arrives_pct, 1) + ' %.';
    }
    var sh = M.add.map(function (v) { return v / tot; }), same = rel.every(function (r) { return Math.abs(r.mgd - rel[0].mgd) < 0.005; }), sites = rel.map(function (r) { return { 80: 'A', 69: 'B', 44: 'C' }[r.ch]; }), run = same && sites.every(Boolean) ? findRun(sites.slice().sort(), rel[0].mgd, 'all', era) : null;
    var show = function () { api.whole(); api.paintRiver({ share: sh, origin: top, originText: 'release', title: 'added flow as a share of the total released' }); api.annotate(RC().places(top).map(function (pl) { return { channel: pl.ch, text: NF(RC().at(M.add, pl.ch)) + ' m³/s' }; })); };
    show();
    return { html: head,
      more: 'Mean while the water is released:<table><tr class="muted"><td></td><td>flow added</td><td>of the total released</td></tr>' + rows + '</table>' +
        I('This is the sum of the single-site results (the flows add).' + chk + (rel.some(function (r) { return r.mgd > 25; }) || totMgd > 25 ? ' One of the volumes or the total is above 25 MGD, the largest run: the share is assumed to stay the same.' : '') + ' Flow only; not a permit assessment.'),
      links: [mapLink()].concat(run ? [chartLink(1, { run: run.id }), chartLink(5, { run: run.id, gauge: '08446500' })] : []), map: show, ask: ['Release 10 MGD at site A', 'How far does the water go from site B?'] };
  }
  function inverseAnswer(p, api, I) {
    if (!reachReady()) return { html: 'The profile of the river is not loaded in this page.' };
    var era = p.era || 'recent', ch = p.target_ch || 43, tgt = p.target, g = gaugeObs(era, ch), want, how, goal, nm = TARGET_NAME[ch] || ('channel ' + ch);
    var eg = ['How much do I need to release at site A to get 0.3 m³/s at Girvin?', 'How much can I release at site A so that it is at most 50 % of the river at Girvin on the lowest-flow days?'];
    if (!tgt) return { html: 'What should the release deliver? For example: “' + eg[0] + '”, or “' + eg[1] + '”', ask: eg };
    if (tgt.kind === 'cap') {
      if (!(tgt.pct > 0 && tgt.pct < 100)) return { html: 'The share of the river has to be between 0 and 100 %.', ask: eg };
      if (!g) return { html: 'The share of the river needs a gauge: the Orla, Grandfalls, Girvin or Sheffield gauge. For example: “' + eg[1] + '”', ask: eg };
      want = tgt.pct / (100 - tgt.pct) * g.obs_low10_mean_m3s;
      goal = 'To keep the release at most <b>' + NF(tgt.pct, 0) + ' %</b> of the river at ' + nm + ' on the lowest-flow days (at most ' + NF(want) + ' m³/s arriving)';
      how = 'so that the release is at most <b>' + NF(tgt.pct, 0) + ' %</b> of the observed river at ' + nm + ' on the lowest 10 % of days (the river there then averages ' + NF(g.obs_low10_mean_m3s) + ' m³/s, ' + ERA_LABEL[era] + '): at most ' + NF(want) + ' m³/s arriving';
    } else { want = tgt.m3s; goal = 'To add <b>' + NF(want) + ' m³/s</b> at ' + nm; how = 'to add <b>' + NF(want) + ' m³/s</b> at ' + nm; }
    var sites = p.site && SITE_CH[p.site] ? [SITE_CH[p.site]] : [80, 69, 44], rows = [], inl = [], fl = false;
    sites.forEach(function (k) {
      if (!(ch < k)) return;
      var s = RC().at(RC().from(k, era).share, ch), mg = want / (s * MGD), note = mg > 25 ? ' <span class="muted">(above the largest run, 25 MGD)</span>' : mg < 0.84 ? ' <span class="muted">(below the smallest run, 0.84 MGD)</span>' : '';
      if (mg > 25 || mg < 0.84) fl = true;
      inl.push('site ' + { 80: 'A', 69: 'B', 44: 'C' }[k] + ' <b>' + NF(mg, mg < 10 ? 2 : 1) + ' MGD</b>' + (mg > 25 || mg < 0.84 ? '*' : ''));
      rows.push('<tr><td>' + pointName(k) + '</td><td>' + NF(s * 100, 0) + ' %</td><td><b>' + NF(mg, mg < 10 ? 2 : 1) + ' MGD</b>' + note + '</td><td>' + fmtN(mg * 1120.2) + ' acre-ft per year</td></tr>');
    });
    if (!rows.length) return { html: 'That place is upstream of the release: nothing from it reaches ' + nm + '.', ask: eg };
    var k0 = sites[0], sh = RC().from(k0, era).share;
    var show = function () { api.whole(); api.paintRiver({ share: sh, origin: k0, originText: 'release at ' + pointShort(k0), title: 'share of the release still in the river' }); api.annotate([{ channel: ch, text: NF(want) + ' m³/s' }]); };
    show();
    return { html: goal + ', release: ' + inl.join(', ') + '.' + (fl ? ' ' + I('(* outside the runs, 0.84 to 25 MGD)') : '') + (p.era_said ? '' : ' ' + I('(Assumed: 2022–2025.)')),
      more: '<b>Volume to release</b> ' + how + ', years ' + ERA_LABEL[era] + ':<table><tr class="muted"><td>release at</td><td>reaches it</td><td>release needed</td><td></td></tr>' + rows.join('') + '</table>' +
        I('Worked back from the share that stays in the river (the same for any volume). ' + (fl ? 'Volumes outside 0.84 to 25 MGD were not run: the share is assumed to stay the same. ' : '') + 'This is the mean while the water is released; on single days it varies with the river. Flow only; not a permit assessment.'),
      links: [mapLink()], map: show, ask: ['Release 10 MGD at site A', 'How far does the water go from site B?'] };
  }

  /* the answer: {html, ask:[quick replies]} ; may move the map through api */
  function answer(p, api, state) {
    var I = function (s) { return '<span class="muted">' + s + '</span>'; };
    if (p.intent === 'units') return unitsAnswer(p.units[0], p.units[1]);
    if (p.intent === 'ask') return askAnswer();
    if (p.intent === 'limits') return limitsAnswer();
    if (p.intent === 'permits') return permitsAnswer(p);
    if (p.intent === 'eras') return erasAnswer(p, api);
    if (p.intent === 'drydays') return dryDaysAnswer(p, api, I);
    if (p.intent === 'months') return monthsAnswer(p, api, I);
    if (p.intent === 'reach') return reachAnswer(p, api, I);
    if (p.intent === 'anywhere') return anywhereAnswer(p, api, I);
    if (p.intent === 'mix') return mixAnswer(p, api, I);
    if (p.intent === 'inverse') return inverseAnswer(p, api, I);
    if (p.intent === 'where') {
      var s = siteBy(api, p.site); if (!s) return { html: 'I could not find that place.' };
      api.site(api.sites.indexOf(s));
      return { html: '<b>' + esc(s.name) + '</b>: model channel ' + s.channel + ', about ' + s.km + ' km along the river from the dam (' + s.lat.toFixed(4) + ', ' + s.lon.toFixed(4) + '). ' + I('Centre of the channel segment, not a permit point.') };
    }
    if (p.intent === 'landuse') {
      var sub = null, note = '';
      if (p.subbasin != null) sub = api.subbasinById(p.subbasin);
      else if (p.site) { var s2 = siteBy(api, p.site); if (s2) { sub = api.subbasinAt(s2.lon, s2.lat); note = ' around ' + esc(s2.name); } }
      api.base(p.layer || 'landuse');                                                     // the map shows the layer asked about
      var what = { slope: 'slope', soil: 'soil', terrain: 'elevation' }[p.layer] || 'land use';
      if (!sub) return { html: p.subbasin != null ? 'There is no subbasin ' + p.subbasin + ' in this model (numbers go from 1 to 309).' : 'The map now shows the ' + what + ' of the model. For the numbers, which subbasin number, or which site? For example: "slope and soil at Girvin".', ask: p.subbasin != null ? [] : ['Slope and soil at Girvin', 'Land use of subbasin 95', 'Elevation at site A'] };
      api.subbasin(sub.id);
      var rows = api.classes.map(function (c, i) { return [c, sub.pct[i]]; }).filter(function (r) { return r[1] >= 0.05; }).sort(function (a, b) { return b[1] - a[1]; }), tx = '';
      if (sub.el) {
        var gn = ['A', 'B', 'C', 'D'], gt = (sub.hg || []).map(function (x, i) { return gn[i] + ' ' + Math.round(x) + ' %'; }).filter(function (x, i) { return sub.hg[i] >= 0.5; }).join(', ');
        tx = '<br>Elevation <b>' + sub.el[0] + ' m</b> on average (' + sub.el[1] + ' to ' + sub.el[2] + ' m); mean slope <b>' + sub.sl + ' %</b>; soil runoff group ' + gt + ' ' + I('(A: water soaks in fast, D: slowly)') + (sub.hru ? '; ' + sub.hru + ' HRUs.' : '.');
      }
      var top3 = rows.slice(0, 3).map(function (r) { return r[0] + ' ' + r[1].toFixed(0) + ' %'; }).join(', '), dom = '', hg = sub.hg || [], gi2 = hg.length ? hg.indexOf(Math.max.apply(null, hg)) : -1;
      if (sub.el) dom = '; elevation <b>' + sub.el[0] + ' m</b>, slope <b>' + sub.sl + ' %</b>' + (gi2 >= 0 ? ', soil group <b>' + 'ABCD'.charAt(gi2) + '</b> (' + Math.round(hg[gi2]) + ' %)' : '');
      return { html: '<b>Subbasin ' + sub.id + '</b>' + note + ': ' + top3 + dom + '.', more: 'Land use of the model (from the model\u2019s own files): ' + rows.map(function (r) { return r[0] + ' ' + r[1].toFixed(1) + '%'; }).join(', ') + '.' + tx,
        links: [mapLink()], map: function () { api.base(p.layer || 'landuse'); api.subbasin(sub.id); } };
    }
    if (p.intent === 'runs') {
      if (!RUNS().length) return { html: 'No run results are loaded in this page.' };
      var perEra = ['recent', 'early'].map(function (e) {
        return '<tr class="muted"><td colspan="4"><b>' + ERA_LABEL[e] + '</b>' + (e === 'recent' ? ' (the default: the effect of a release today)' : ' (the earlier set; say \u201c2003\u20132009\u201d)') + '</td></tr>' + RUNS().filter(function (r) { return r.era === e; }).map(function (r) {
          return '<tr><td>' + Object.keys(r.mgd).join('+') + '</td><td>' + Object.keys(r.mgd).map(function (k) { return r.mgd[k]; }).join(' + ') + ' MGD</td><td>' + (r.schedule === 'all' ? 'all year' : periodText(r.schedule, r.era)) + '</td><td class="muted">' + esc(r.basis) + '</td></tr>'; }).join('');
      }).join('');
      return { html: '<b>28 runs</b>: the same 14 scenarios for 2022\u20132025 and for 2003\u20132009 (flow only), released at A, B or C, from 0.84 to 25 MGD.', more: '<table>' + perEra + '</table>' +
        I('Ask, for example: \u201cRelease 10 MGD at site A\u201d, or \u201cCompare sites A, B and C at 25 MGD\u201d. With no years named you get 2022\u20132025.'), ask: ['Release 4.2 MGD at A, B and C', 'Release 10 MGD at site A in June to September', 'Release 10 MGD at site A in the earlier years 2003-2009'] };
    }
    if (p.intent === 'release') return decideRelease(p, api, I);
    if (p.intent === 'release' || p.intent === 'compare') {
      var multi = p.intent === 'release' && p.sites.length > 1, rs = p.intent === 'compare' ? p.compare : (p.sites.length ? p.sites : [p.site]);
      if (p.missing.indexOf('site') >= 0) return { html: 'Which site? A (Orla), B (Pecos / Barstow) or C (Girvin).', ask: ['Site A', 'Site B', 'Site C'], keep: true };
      if (p.missing.indexOf('volume') >= 0) {
        var av = p.intent === 'compare' ? volumesFor(['B'], 'all', p.era) : volumesFor(rs, p.period, p.era);
        return { html: 'How much water? For example 4.2 MGD (0.184 m\u00b3/s).' + (av.length ? ' Runs exist for ' + av.join(', ') + ' MGD' + (multi ? ' at each of these sites' : '') + '.' : ''), ask: av.map(function (x) { return x + ' MGD'; }), keep: true };
      }
      var nm = function (g) { var x = siteBy(api, g); return x ? esc(x.name.replace(/^[A-C]\. /, '').replace(/ \(.*$/, '')) : g; };
      var head = (p.intent === 'compare' ? 'Compare sites ' + rs.join(', ') : (multi ? 'Sites ' + rs.join(', ') + ' (each)' : 'Site ' + p.site + ' (' + nm(p.site) + ')')) + ', ' + fmtVol(p.volume_mgd) + ', ' + periodText(p.period, p.era) + ', years ' + ERA_LABEL[p.era || 'recent'] + (p.reads.length && p.intent !== 'compare' ? ', reading at ' + p.reads.map(nm).join(' and ') : '');
      var said = '<b>I understood:</b> ' + head + '.' + (p.assumed.length ? ' ' + I('Assumed: ' + p.assumed.join('; ') + '.') : '');
      if (!RUNS().length) return { html: said + '<br>No run results are loaded in this page.' };
      api.whole();
      if (p.intent === 'compare') return compareAnswer(p, rs, said, api, I);
      var run = findRun(rs, p.volume_mgd, p.period, p.era);
      if (!run) {
        var vols = volumesFor(rs, p.period, p.era), dryTxt2 = 'the dry year ' + DRY_YEAR[p.era || 'recent'];
        var msg = vols.length ? 'There is no run at that volume. For ' + (multi ? 'these sites together' : 'site ' + rs[0]) + (p.period === 'all' ? '' : ' with this schedule') + ', runs exist for ' + vols.join(', ') + ' MGD.'
          : (p.period === 'all' ? 'There is no run for that combination of sites.' : 'A release ' + { dry: 'only in ' + dryTxt2, summer: 'only from June to September' }[p.period] + ' was run only for site A at 10 MGD.');
        return { html: said + '<br>' + msg + ' ' + I('I will not make up a number for a run that does not exist.'), ask: vols.length ? vols.map(function (x) { return x + ' MGD'; }) : (p.period === 'all' ? [] : ['Release 10 MGD at site A in June to September', 'Release 10 MGD at site A in ' + dryTxt2]), keep: vols.length > 0 };
      }
      var rt0 = releaseTables(run, p, api, I);
      return { html: said + '<br>' + rt0.head, more: rt0.more, links: rt0.links, map: rt0.map };
    }
    var ak = askAnswer(); return { html: 'I did not find a question I can answer in that. ' + ak.html, ask: ak.ask };
  }

  function mount(el, api) {
    el.innerHTML = '<div class="pe-chat"><div><b>Ask about the example</b> <span class="muted">it answers from the finished runs; nothing is sent anywhere</span></div>' +
      '<div id="peLog" class="pe-log" aria-live="polite"></div>' +
      '<form id="peForm" class="pe-form"><input id="peQ" type="text" maxlength="300" autocomplete="off" placeholder="e.g. Release 4.2 MGD at site A" aria-label="Your question"><button type="button" id="peMic" class="pe-mic" aria-label="Speak your question" title="Speak (optional)">&#127908;</button><button class="reveal" type="submit">Ask</button></form>' +
      '<div class="pe-chips" id="peChips"></div>' +
      '<div id="peVoiceBox" class="pe-voice" hidden></div>' +
      '<details class="pe-set"><summary>Voice and settings</summary><label class="pe-kap">κ = cost of asking ÷ cost of a wrong answer <output id="peKo">0.30</output><input type="range" id="peK" min="0.05" max="0.5" step="0.05" value="0.3" aria-label="kappa"></label><p class="muted" style="margin:6px 0 0;font-size:12.5px">Voice is optional and works on this computer: the audio is turned into text by a small speech model (Whisper) inside your browser and is never sent anywhere. Typed questions never leave the page either. <label>Voice language <select id="peVL" aria-label="Voice language"><option value="en">English</option><option value="es">Espa\u00f1ol</option></select></label> <label>Voice model <select id="peVM" aria-label="Voice model"><option value="tiny">Fast (tiny)</option><option value="base" selected>Better (base)</option><option value="small">Best for accents (small)</option></select></label></p></details></div>';
    var log = document.getElementById('peLog'), q = document.getElementById('peQ'), pend = null, lastVol = 10;
    if (api.onPick) api.onPick(function (ch) { go('Release ' + lastVol + ' MGD at channel ' + ch); });
    function add(cls, html, isText) { var d = document.createElement('div'); d.className = 'pe-msg ' + cls; if (isText) d.textContent = html; else d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
    function chips(list, into) { into.innerHTML = ''; list.forEach(function (x) { var b = document.createElement('button'); b.type = 'button'; b.textContent = x; b.onclick = function () { go(x); }; into.appendChild(b); }); }
    function go(text) {
      text = String(text).trim(); if (!text) return;
      add('me', looksSpanish(text) ? text + '  \u2192  ' + esToEn(text) : text, true); q.value = '';
      var p = parse(text), lone = /^(site\s*)?([abc])$/i.exec(text), vonly = /^\s*(\d+(?:\.\d+)?)\s*(mgd)?\s*$/i.exec(text), sonly = /^(all years|the dry year( 20\d\d)?|june to september)$/i.test(text.trim());
      if (pend && (lone || vonly || sonly || (p.intent === 'help' && (p.site || p.volume_mgd != null)))) {
        var m = { intent: pend.intent, at: pend.at, site: pend.site, sites: pend.sites, compare: pend.compare, volume_mgd: pend.volume_mgd, period: pend.period, era: pend.era };
        if (lone) { m.site = lone[2].toUpperCase(); m.sites = [m.site]; }
        if (p.site) { m.site = p.site; m.sites = p.sites; }
        if (vonly) m.volume_mgd = parseFloat(vonly[1]);
        if (p.volume_mgd != null) m.volume_mgd = p.volume_mgd;
        if (p.period) m.period = p.period;
        if (p.era_said && p.era) m.era = p.era;
        p = parse(buildText(m));
      }
      if (p.volume_mgd != null && p.units && p.units[1] === 'mgd') lastVol = p.volume_mgd;
      var a = answer(p, api); pend = a.keep ? { at: p.at && p.at.ch, site: p.site, sites: p.sites, volume_mgd: p.volume_mgd, period: p.assumed.some(function (a) { return /schedule/.test(a); }) ? null : p.period, era: p.era_said ? p.era : null, intent: ['compare', 'drydays', 'months', 'anywhere'].indexOf(p.intent) >= 0 ? p.intent : 'release', compare: p.compare } : null;
      var d = add('bot', a.html), act = a.map;
      if (a.links && a.links.length) {
        var lr = document.createElement('div'); lr.className = 'pe-links';
        a.links.forEach(function (l) {
          var b = document.createElement('button'); b.type = 'button';
          b.textContent = l.k === 'map' ? 'Show on the map' : CHART_LABEL[l.n] + (l.t ? ' (' + l.t + ')' : '') + ' \u2193';
          b.onclick = function () { if (l.k === 'map') { if (act) act(); if (api.focus) api.focus(); } else if (root.PecosEffects) root.PecosEffects.focus(l.n, l); };
          lr.appendChild(b);
        });
        d.appendChild(lr);
      }
      if (a.more) { var dt = document.createElement('details'); dt.className = 'pe-more'; dt.innerHTML = '<summary>Details and caveats</summary><div>' + a.more + '</div>'; d.appendChild(dt); }
      if (a.ask && a.ask.length) { var c = document.createElement('div'); c.className = 'pe-chips'; d.appendChild(c); chips(a.ask, c); }
      var prev = d.previousSibling; log.scrollTop = prev ? Math.max(0, prev.offsetTop - log.offsetTop - 6) : log.scrollHeight;       // the question stays on top, with the start of its answer below
    }
    function buildText(m) {
      if (m.intent === 'anywhere' && m.at) return 'release at channel ' + m.at + (m.volume_mgd != null ? ' ' + m.volume_mgd + ' mgd' : '') + (m.era === 'early' ? ' earlier years' : m.era === 'recent' ? ' recent years' : '');
      var s = (m.intent === 'drydays' ? 'how many dry days ' : m.intent === 'months' ? 'which months ' : '') + (m.intent === 'compare' || m.compare ? 'compare sites ' + (m.compare || ['A', 'B', 'C']).join(' and ') : (m.sites && m.sites.length > 1 ? 'release at sites ' + m.sites.join(', ') : 'release at site ' + (m.site || '')));
      if (m.volume_mgd != null) s += ' ' + m.volume_mgd + ' mgd';
      if (m.period === 'dry') s += ' dry year' + (m.era === 'early' ? ' 2003' : m.era === 'recent' ? ' 2024' : ''); else if (m.period === 'summer') s += ' june to september'; else if (m.period === 'all') s += ' all years';
      if (m.era === 'early' && m.period !== 'dry') s += ' earlier years'; else if (m.era === 'recent' && m.period !== 'dry') s += ' recent years';
      return s;
    }
    (function () {                                                                  // κ below 1 - (highest reachable p) would decline every request: the slider starts above it
      var kmin = Math.ceil((1 - ceilP()) * 20 - 1e-9) / 20, s = document.getElementById('peK');
      if (kmin > parseFloat(s.min)) { s.min = String(kmin); if (parseFloat(s.value) < kmin) s.value = String(kmin); }
      s.parentNode.insertAdjacentHTML('afterend', '<p class="muted" style="margin:0 0 6px;font-size:12px">The slider starts at ' + kmin.toFixed(2) + ': with these constants a single exact match reaches p = ' + (ceilP() * 100).toFixed(0) + ' %, so a smaller κ would decline every request.</p>');
    })();
    document.getElementById('peK').oninput = function () { document.getElementById('peKo').textContent = parseFloat(this.value).toFixed(2); };
    document.getElementById('peForm').onsubmit = function (e) { e.preventDefault(); go(q.value); };
    /* VOICE, ALL LOCAL. The page captures the microphone itself (an AudioWorklet) and keeps the samples in memory. Whisper (tiny, base or small) runs in a WEB WORKER, so the
       page never freezes, through transformers.js 3: on the graphics card (WebGPU) when the browser has one, and on the processor otherwise. Nothing is sent to a speech service.
       The first time, the model files are downloaded from Hugging Face and kept by the browser. While you speak, the page shows the input level and, whenever the worker is free
       and there is new sound, reads the last seconds and writes the words into the question box; when you stop, it reads everything once more and asks. The English words go
       through fixSpeech; Spanish goes through the phrase map (esToEn) in parse(). */
    var mic = document.getElementById('peMic'), box = document.getElementById('peVoiceBox'), agreed = false, cap = null, busy = false;
    var vlSel = document.getElementById('peVL'), vmSel = document.getElementById('peVM');
    try { var sl = localStorage.getItem('pecosVoiceLang'); vlSel.value = sl === 'es' || sl === 'en' ? sl : (/^es/i.test(navigator.language || '') ? 'es' : 'en'); } catch (e) {}
    vlSel.onchange = function () { try { localStorage.setItem('pecosVoiceLang', vlSel.value); } catch (e) {} };
    var heardAs = function (s) { return vlSel.value === 'es' ? String(s).trim() : fixSpeech(s); };
    /* repo name, and download size in MB on the processor (8-bit) and on the graphics card (the encoder in 32 bits is larger) */
    var VM = { tiny: ['whisper-tiny', 41, 120], base: ['whisper-base', 77, 206], small: ['whisper-small', 249, 586] };
    try { var sv = localStorage.getItem('pecosVoiceModel'); if (sv && VM[sv]) vmSel.value = sv; } catch (e) {}
    vmSel.onchange = function () { try { localStorage.setItem('pecosVoiceModel', vmSel.value); } catch (e) {} };
    var CAN = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (root.AudioContext || root.webkitAudioContext) && root.AudioWorkletNode && root.Worker);
    if (!CAN) { mic.disabled = true; mic.title = 'Voice needs a browser with microphone capture and web workers (a recent Chrome, Edge, Firefox or Safari)'; }
    function say(msg) { box.hidden = false; box.textContent = msg; }
    function reset() { mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); mic.disabled = !CAN; busy = false; }
    var gpuP = null, gpuKnown = false;
    function gpuProbe() { if (!gpuP) gpuP = (navigator.gpu ? navigator.gpu.requestAdapter().then(function (a) { return !!a; }, function () { return false; }) : Promise.resolve(false)).then(function (g) { gpuKnown = g; return g; }); return gpuP; }
    if (CAN) gpuProbe();
    var WCODE = [
      "import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0';",
      "env.allowLocalModels = false;",
      "var asr = null, gpu = false;",
      "async function load(m) {",
      "  var files = {}, last = 0;",
      "  function cb(p) { if (p && p.status === 'progress' && p.total) { files[p.file] = [p.loaded, p.total]; var l = 0; for (var k in files) l += files[k][0]; var pc = Math.min(99, Math.round(100 * l / (m.expect * 1e6))); if (pc > last) { last = pc; postMessage({ type: 'progress', pct: pc }); } } }",
      "  gpu = false;",
      "  if (m.wantGpu) { try { asr = await pipeline('automatic-speech-recognition', m.repo, { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, progress_callback: cb }); gpu = true; } catch (e) { asr = null; files = {}; } }",
      "  if (!asr) asr = await pipeline('automatic-speech-recognition', m.repo, { dtype: 'q8', progress_callback: cb });",
      "  try { await asr(new Float32Array(16000), m.multi ? { language: m.language, task: 'transcribe' } : {}); } catch (e) {}",
      "  postMessage({ type: 'ready', gpu: gpu });",
      "}",
      "onmessage = async function (e) {",
      "  var m = e.data;",
      "  try {",
      "    if (m.type === 'load') await load(m);",
      "    else if (m.type === 'read') { var t0 = performance.now(); var r = await asr(m.audio, m.multi ? { chunk_length_s: 30, language: m.language, task: 'transcribe' } : { chunk_length_s: 30 }); postMessage({ type: 'text', id: m.id, text: r.text, ms: performance.now() - t0 }); }",
      "  } catch (err) { postMessage({ type: 'error', id: m.id, message: String((err && err.message) || err) }); }",
      "};"
    ].join('\n');
    var worker = null, wkey = '', wready = null, rcb = {}, rid = 0, gpuOn = false, lastMs = 800;
    function repoNow() { return 'onnx-community/' + VM[vmSel.value][0] + (vlSel.value === 'es' ? '' : '.en'); }
    function sizeNow(g) { return VM[vmSel.value][g ? 2 : 1] + ' MB'; }
    function loadModel() {
      var key = vmSel.value + vlSel.value;
      if (worker && wkey === key && wready) return wready;
      if (worker) { worker.terminate(); worker = null; }
      wkey = key;
      var p = new Promise(function (ok, no) {
        var w;
        try { w = new Worker(URL.createObjectURL(new Blob([WCODE], { type: 'text/javascript' })), { type: 'module' }); } catch (e) { no(e); return; }
        worker = w;
        w.onmessage = function (e) {
          var m = e.data;
          if (m.type === 'progress') say('Downloading the voice model, once: ' + m.pct + ' %');
          else if (m.type === 'ready') { gpuOn = m.gpu; ok(w); }
          else if (m.type === 'text') { var c = rcb[m.id]; if (c) { delete rcb[m.id]; c.ok(m); } }
          else if (m.type === 'error') { if (m.id != null && rcb[m.id]) { rcb[m.id].no(new Error(m.message)); delete rcb[m.id]; } else no(new Error(m.message)); }
        };
        w.onerror = function (e) { no(new Error(e && e.message ? e.message : 'the voice worker could not start')); };
        gpuProbe().then(function (g) {
          say('Loading the voice model on this computer (' + sizeNow(g) + ', only the first time; ' + (g ? 'using the graphics card' : 'using the processor') + ')…');
          w.postMessage({ type: 'load', repo: repoNow(), wantGpu: g, expect: VM[vmSel.value][g ? 2 : 1], multi: vlSel.value === 'es', language: 'spanish' });
        });
      });
      wready = p; p.catch(function () { if (wready === p) { wready = null; if (worker) { worker.terminate(); worker = null; } } });
      return p;
    }
    /* the blocks of samples (at the sound card's own rate) -> 16 kHz mono (linear interpolation) */
    function to16k(blocks, sr) {
      var n = 0, i; blocks.forEach(function (b) { n += b.length; });
      var x = new Float32Array(n), o = 0; blocks.forEach(function (b) { x.set(b, o); o += b.length; });
      if (sr === 16000) return x;
      var r = sr / 16000, m = Math.floor(n / r), y = new Float32Array(m);
      for (i = 0; i < m; i++) { var pos = i * r, k = Math.floor(pos), f = pos - k; y[i] = x[k] * (1 - f) + (k + 1 < n ? x[k + 1] : x[k]) * f; }
      return y;
    }
    function tailBlocks(blocks, sr, secs) { var out = [], n = 0; for (var i = blocks.length - 1; i >= 0 && n < sr * secs; i--) { out.unshift(blocks[i]); n += blocks[i].length; } return out; }
    function read(x) {
      var peak = 0; for (var i = 0; i < x.length; i += 8) { var v = Math.abs(x[i]); if (v > peak) peak = v; }
      if (x.length < 8000 || peak < 0.02) return Promise.resolve('');
      return loadModel().then(function (w) {
        return new Promise(function (ok, no) { var id = ++rid; rcb[id] = { ok: ok, no: no }; w.postMessage({ type: 'read', id: id, audio: x, multi: vlSel.value === 'es', language: 'spanish' }, [x.buffer]); });
      }).then(function (m) { lastMs = m.ms; return String(m.text || '').replace(/[\[(][^\])]*[\])]/g, ' ').replace(/\s+/g, ' ').trim(); });
    }
    function meter(v) { var n = Math.min(12, Math.round(Math.sqrt(v) * 28)), s = ''; for (var i = 0; i < 12; i++) s += i < n ? '▮' : '▯'; return s; }
    function showLive() {
      if (!cap) return;
      var txt = cap.heard ? '“' + cap.heard + '”' : (cap.reading ? '(reading…)' : '(nothing written yet)');
      box.hidden = false; box.textContent = 'Listening  ' + meter(cap.level) + '   ' + (cap.loud ? 'sound is arriving' : 'no sound yet: check the microphone') + '.  I hear: ' + txt + (cap.reading && cap.heard ? '  …' : '') + '   — press the microphone again to stop.';
    }
    function schedule(c) { c.timer = setTimeout(function () { tick(c); }, Math.max(600, Math.min(3000, lastMs * 0.8))); }
    function tick(c) {
      if (cap !== c) return;
      if (c.reading || c.n - c.readN < c.sr * 0.5 || c.n < c.sr * 0.8) { schedule(c); return; }
      c.reading = true; c.readN = c.n; showLive();
      read(to16k(tailBlocks(c.blocks, c.sr, 12), c.sr)).then(function (s) { if (cap === c) { c.heard = heardAs(s); if (c.heard) q.value = c.heard; } }, function () {}).then(function () { c.reading = false; if (cap === c) { showLive(); schedule(c); } });
    }
    function finish(text) {
      reset();
      if (!text) { say('I did not hear any words. Press the microphone, speak, and press it again to stop. Or type the question.'); return; }
      q.value = heardAs(text); box.hidden = true; go(q.value);
    }
    function stopRec() {
      if (!cap) return;
      var c = cap; cap = null; clearTimeout(c.timer);
      try { c.stream.getTracks().forEach(function (t) { t.stop(); }); c.ctx.close(); } catch (e) {}
      mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); mic.disabled = true;
      say('Turning your voice into text on this computer…');
      var wait = function () { return c.reading ? new Promise(function (ok) { setTimeout(ok, 120); }).then(wait) : null; };
      Promise.resolve(wait()).then(function () { return read(to16k(c.blocks, c.sr)); }).then(finish, function (err) { reset(); say('Voice did not work (' + (err && err.message ? err.message : err) + '). You can type the question.'); });
    }
    var WORKLET = 'class P extends AudioWorkletProcessor{constructor(){super();this.b=[];this.n=0;}process(i){var c=i[0]&&i[0][0];if(c){this.b.push(c.slice(0));this.n+=c.length;if(this.n>=2048){var o=new Float32Array(this.n),k=0;for(var j=0;j<this.b.length;j++){o.set(this.b[j],k);k+=this.b[j].length;}this.port.postMessage(o,[o.buffer]);this.b=[];this.n=0;}}return true;}}registerProcessor("pe-rec",P);';
    function listen() {
      busy = true; mic.disabled = true;
      var stream = null, ctx = null;
      loadModel().then(function () {
        say('Asking the browser for the microphone…');
        return navigator.mediaDevices.getUserMedia({ audio: true });
      }).then(function (s) {
        stream = s; var AC = root.AudioContext || root.webkitAudioContext; ctx = new AC();
        var url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
        return ctx.audioWorklet.addModule(url).then(function () { URL.revokeObjectURL(url); });
      }).then(function () {
        var src = ctx.createMediaStreamSource(stream), node = new root.AudioWorkletNode(ctx, 'pe-rec'), mute = ctx.createGain();
        mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(ctx.destination);
        if (ctx.state === 'suspended') ctx.resume();
        cap = { stream: stream, ctx: ctx, sr: ctx.sampleRate, blocks: [], n: 0, readN: 0, level: 0, loud: false, heard: '', reading: false, timer: null, t0: Date.now() };
        node.port.onmessage = function (e) {
          if (!cap) return; var b = e.data, s = 0, i; for (i = 0; i < b.length; i++) s += b[i] * b[i];
          var rms = Math.sqrt(s / b.length); cap.level = rms; if (rms > 0.01) cap.loud = true;
          cap.blocks.push(b); cap.n += b.length; showLive();
          if (Date.now() - cap.t0 > 20000) stopRec();
        };
        schedule(cap);
        mic.disabled = false; mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); showLive();
      }).catch(function (err) {
        try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); if (ctx) ctx.close(); } catch (e) {}
        cap = null; reset();
        var n = err && err.name;
        say(n === 'NotAllowedError' || n === 'SecurityError' ? 'The microphone is blocked. Allow it for this page in the browser, or type the question.' : n === 'NotFoundError' ? 'No microphone was found. You can type the question.' : 'Voice did not start (' + (err && err.message ? err.message : err) + '). If the voice model could not be downloaded, check the connection and try again, or type the question.');
      });
    }
    mic.onclick = function () {
      if (cap) { stopRec(); return; }
      if (busy) return;
      if (agreed) { listen(); return; }
      box.hidden = false;
      box.innerHTML = 'Voice runs on this computer. Your audio is not sent to any service. The first time, the page downloads the speech model you chose (Whisper, about ' + sizeNow(gpuKnown) + ', from Hugging Face) and keeps it in your browser. ';
      var ok = document.createElement('button'), no = document.createElement('button');
      ok.type = no.type = 'button'; ok.textContent = 'Download and use voice'; no.textContent = 'Cancel'; box.appendChild(ok); box.appendChild(no);
      ok.onclick = function () { agreed = true; box.hidden = true; listen(); }; no.onclick = function () { box.hidden = true; };
    };
    chips(EXAMPLES, document.getElementById('peChips'));
    add('bot', 'Hi. Tell me where to release the treated water and how much. The answer is short; the map shows where the water goes and a button takes you to the chart. Try a question below, or click the river.');
  }

  root.PecosChat = { parse: parse, mount: mount, fixSpeech: fixSpeech, esToEn: esToEn, looksSpanish: looksSpanish, MGD: MGD };
})(typeof window !== 'undefined' ? window : this);
