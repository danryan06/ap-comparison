// Plain-language search for the AP table, e.g. "outdoor Wi-Fi 7 Aruba with external antennas".
// Runs entirely in the browser: no server, no AI. parseApQuery() turns the text into criteria
// (vendor, generation, form factor, antenna, 6 GHz, power mode, PoE, port speed, streams, IoT,
// hardened) and model words; words it can't place are reported back so the page can say what it ignored.
// Depends on ap-format.js (wifiGeneration, has6GHz, poeLevel, fastestPortGbps, entryHasClass,
// antennaMatches); in Node pass those helpers in via the `fmt` argument.

(function (root) {
  // Aliases people type, mapped to vendor names in ap_data.json. Only vendors present in the
  // data are used, so a vendor that leaves the data drops out of the parser too.
  const VENDOR_ALIASES = {
    'cisco': ['Cisco', 'Cisco Meraki'],
    'catalyst': ['Cisco'],
    'meraki': ['Cisco Meraki'],
    'cisco meraki': ['Cisco Meraki'],
    'hpe aruba networking': ['Aruba'],
    'hpe aruba': ['Aruba'],
    'aruba': ['Aruba'],
    'hpe': ['Aruba'],
    'juniper mist': ['Juniper'],
    'juniper': ['Juniper'],
    'mist': ['Juniper'],
    'ruckus': ['Ruckus'],
    'commscope': ['Ruckus'],
    'ubiquiti': ['Ubiquiti'],
    'unifi': ['Ubiquiti'],
    'ubnt': ['Ubiquiti'],
    'extreme networks': ['Extreme'],
    'extreme': ['Extreme'],
    'fortinet': ['Fortinet'],
    'fortiap': ['Fortinet'],
    'arista': ['Arista'],
    'cambium': ['Cambium'],
    'cnpilot': ['Cambium'],
    'tp-link omada': ['TP-Link Omada'],
    'tp-link': ['TP-Link Omada'],
    'tp link': ['TP-Link Omada'],
    'tplink': ['TP-Link Omada'],
    'omada': ['TP-Link Omada'],
    'alcatel-lucent': ['Alcatel-Lucent'],
    'alcatel lucent': ['Alcatel-Lucent'],
    'alcatel': ['Alcatel-Lucent'],
    'omniaccess': ['Alcatel-Lucent'],
    'allied telesis': ['Allied Telesis'],
    'allied': ['Allied Telesis'],
    'meter': ['Meter'],
    'linksys': ['Linksys']
  };

  const GEN_LABELS = { wifi7: 'Wi-Fi 7', wifi6e: 'Wi-Fi 6E', wifi6: 'Wi-Fi 6' };
  const POE_LABELS = { 1: 'Runs on 802.3af (PoE)', 2: 'Runs on 802.3at (PoE+)' };

  // Words that carry no filter on their own. They are consumed quietly rather than listed as
  // ignored, so "an AP with 4x4 radios" doesn't report "an", "with" and "radios".
  const STOPWORDS = new Set((
    'a an the and or with without for of in on to at by from that which who has have having ' +
    'support supports supporting supported need needs want looking look show me find give list ' +
    'i we our my any some all best good great top new newer latest model models unit units ' +
    'device devices ap aps access point points wireless wifi wi-fi radio radios antenna antennas ' +
    'port ports uplink uplinks ethernet rj45 rj-45 plus more least minimum min max maximum ' +
    'capable compatible runs run running powered power poe mount mounted mounting option options ' +
    'type rated ready grade enterprise class only just also both either use used using under ' +
    'over than like is are be can will should would must please it its one something ghz band bands'
  ).split(/\s+/));

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Each rule finds phrases in the (lower-cased) query and returns a criterion. Rules run in
  // order and each match is blanked out, so later rules never re-read the same words.
  function buildRules(vendorsInData) {
    const present = new Set(vendorsInData);
    const aliases = Object.keys(VENDOR_ALIASES)
      .map(a => [a, VENDOR_ALIASES[a].filter(v => present.has(v))])
      .filter(([, v]) => v.length);
    // Exact vendor names from the data that no alias covers.
    vendorsInData.forEach(v => {
      const k = v.toLowerCase();
      if (!aliases.some(([a]) => a === k)) aliases.push([k, [v]]);
    });
    aliases.sort((x, y) => y[0].length - x[0].length);
    const vendorRe = new RegExp(
      '(?:\\b(not|no|non|except|excluding|exclude|without)[\\s-]+)?\\b(' +
      aliases.map(([a]) => esc(a).replace(/\\-|\s/g, '[\\s-]?')).join('|') + ')\\b', 'g');
    const aliasLookup = new Map(aliases.map(([a, v]) => [a.replace(/[\s-]/g, ''), v]));

    return [
      // Ignore Wi-Fi bands people name in passing; every AP has 2.4 and 5 GHz.
      { re: /\b(?:2\.4|5)\s?(?:\/\s?(?:5|6)\s?)?ghz\b/g, make: () => ({ kind: 'noop' }) },
      { re: /\b6\s?ghz\b|\btri[\s-]?band\b/g, make: () => ({ kind: 'six', label: 'Has 6 GHz' }) },
      { re: /\bwi[\s-]?fi\s?-?(7|6e|6)\b/g, make: m => ({ kind: 'gen', value: 'wifi' + m[1], label: GEN_LABELS['wifi' + m[1]] }) },
      { re: /\b(?:802\.)?11be\b/g, make: () => ({ kind: 'gen', value: 'wifi7', label: 'Wi-Fi 7' }) },
      { re: /\b(?:802\.)?11ax\b/g, make: () => ({ kind: 'gen', value: ['wifi6', 'wifi6e'], label: 'Wi-Fi 6 or 6E' }) },
      { re: /\b6e\b/g, make: () => ({ kind: 'gen', value: 'wifi6e', label: 'Wi-Fi 6E' }) },
      { re: /\bstandard[\s-]power\b|\bafc\b|\bsp\b/g, make: () => ({ kind: 'mode', value: '6SD', label: 'Standard power (SP)' }) },
      { re: /\blow[\s-]power(?:[\s-]indoor)?\b|\blpi\b/g, make: () => ({ kind: 'mode', value: '6ID', label: 'Low power indoor (LPI)' }) },
      { re: vendorRe, make: m => {
          const names = aliasLookup.get(m[2].replace(/[\s-]/g, '')) || [];
          return m[1]
            ? { kind: 'novendor', value: names, label: 'Not ' + names.join(' / ') }
            : { kind: 'vendor', value: names, label: names.join(' / ') };
        } },
      { re: /\bomni[\s-]?(?:directional)?\b|\b(?:internal|integrated|built[\s-]?in)\b/g, make: () => ({ kind: 'antenna', value: 'Internal', label: 'Internal antennas' }) },
      { re: /\b(?:directional|patch|sector|narrow[\s-]beam)\b/g, make: () => ({ kind: 'antenna', value: 'Directional', label: 'Directional antennas' }) },
      { re: /\b(?:external|connectorized|n[\s-]type|rp[\s-]?sma)\b/g, make: () => ({ kind: 'antenna', value: 'External', label: 'External antennas' }) },
      { re: /\b(?:hardened|industrial|rugged(?:ized)?|haz(?:ardous)?[\s-]?loc(?:ations?)?|c1d2|rail|mining)\b/g, make: () => ({ kind: 'hardened', label: 'Hardened' }) },
      { re: /\b(?:outdoors?|outside|exterior|weather[\s-]?proof|parking[\s-](?:lots?|garages?)|stadiums?|courtyards?|patios?|pole[\s-]mount(?:ed)?|ip[\s-]?6[5-8])\b/g, make: () => ({ kind: 'form', value: 'Outdoor', label: 'Outdoor' }) },
      { re: /\b(?:wall[\s-]?plates?|in[\s-]wall|hospitality|hotel[\s-]rooms?|dorms?|dormitor(?:y|ies)|residence[\s-]halls?|guest[\s-]rooms?)\b/g, make: () => ({ kind: 'form', value: 'Wallplate', label: 'Wallplate' }) },
      { re: /\b(?:indoors?|inside|offices?|classrooms?|ceiling)\b/g, make: () => ({ kind: 'form', value: 'Indoor', label: 'Indoor' }) },
      // "Runs on 802.3bt" would match every AP, so 802.3bt means the AP draws bt power (min or recommended).
      { re: /\b802\.3bt\b|\bupoe\+?|\bpoe\s?\+\+|\bclass\s?[5-8]\b/g, make: () => ({ kind: 'poebt', label: 'Uses 802.3bt power' }) },
      { re: /\b802\.3at\b|\bpoe\s?\+|\bpoe\s?plus\b|\bclass\s?4\b/g, make: () => ({ kind: 'poe', value: 2, label: POE_LABELS[2] }) },
      { re: /\b802\.3af\b|\bpoe\s?af\b|\bclass\s?3\b/g, make: () => ({ kind: 'poe', value: 1, label: POE_LABELS[1] }) },
      { re: /\b(?:mgig|multi[\s-]?gig(?:abit)?|smartrate|nbase[\s-]?t)\b/g, make: () => ({ kind: 'speed', value: 2.5, label: 'Port 2.5 Gbps or faster' }) },
      // "2.5G" and "10G" are safe to read as Ethernet; a bare "5G" could mean cellular, so 5 needs a unit.
      { re: /\b(\d+(?:\.\d+)?)\s?(gbe|gbps|gb|gig|gige|gigabit|g)\b/g, make: m => {
          const n = parseFloat(m[1]);
          if (m[2] === 'g' && n !== 2.5 && n !== 10) return null;
          return { kind: 'speed', value: n, label: `Port ${n} Gbps or faster` };
        } },
      { re: /\bsfp\+?/g, make: () => ({ kind: 'sfp', label: 'SFP port' }) },
      { re: /\b(?:dual|two|2)[\s-]+(?:ethernet|ports?|uplinks?)\b|\blacp\b/g, make: () => ({ kind: 'dualport', label: '2+ Ethernet ports' }) },
      { re: /\b([2-8])\s?x\s?([2-8])\b/g, make: m => ({ kind: 'streams', value: +m[1], label: `${m[1]}x${m[1]} or more` }) },
      { re: /\b([2-8])[\s-]?(?:spatial[\s-])?streams?\b/g, make: m => ({ kind: 'streams', value: +m[1], label: `${m[1]}x${m[1]} or more` }) },
      { re: /\b(?:ble|bluetooth)\b/g, make: () => ({ kind: 'iot', value: /\bble|bluetooth/i, label: 'Bluetooth (BLE)' }) },
      { re: /\bzigbee\b/g, make: () => ({ kind: 'iot', value: /zigbee/i, label: 'Zigbee' }) },
      { re: /\bthread\b/g, make: () => ({ kind: 'iot', value: /thread/i, label: 'Thread' }) },
      { re: /\b802\.15\.4\b|\biot[\s-]radio\b/g, make: () => ({ kind: 'iot', value: /802\.15\.4|zigbee|thread|iot/i, label: 'IoT radio (802.15.4)' }) },
      { re: /\b(?:gps|gnss|geo[\s-]?location)\b/g, make: () => ({ kind: 'iot', value: /gps|gnss/i, label: 'GPS/GNSS' }) },
      { re: /\buwb\b|\bultra[\s-]wideband\b/g, make: () => ({ kind: 'iot', value: /uwb|ultra[\s-]wideband/i, label: 'UWB' }) },
      { re: /\b(?:scanning|monitor(?:ing)?|security|wids|wips)[\s-]radio\b|\bwids\b|\bwips\b/g, make: () => ({ kind: 'iot', value: /scan|monitor|security|wids|wips/i, label: 'Scanning radio' }) }
    ];
  }

  const normModel = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // "AP-7XX" -> a pattern that starts at a word boundary, lets a space or hyphen sit between any
  // two characters, and turns each trailing x into one digit (* into any digits).
  function family(raw) {
    const m = String(raw).toLowerCase().replace(/[\s-]/g, '').match(/^([a-z]*\d[a-z0-9]*?)(x+|\*)$/);
    if (!m) return null;
    const head = m[1].split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]?');
    // Each x is exactly one digit (AP-5XX is AP-505, not AP5020); * is any number of digits.
    const tail = m[2] === '*' ? '[\\s-]?\\d*' : m[2].split('').map(() => '[\\s-]?\\d').join('') + '(?!\\d)';
    const bare = /^c(?=9\d)/.test(m[1]) ? '|' + m[1].slice(1).split('').join('[\\s-]?') + tail : '';
    return new RegExp('(?<![a-z0-9])(?:' + head + tail + bare + ')', 'i');
  }

  // A number on its own matches a run of digits in the model ("735" finds AP-735 but not
  // X7-35X); anything else matches the model with punctuation and spaces removed.
  const modelHas = (model, term) => term instanceof RegExp ? term.test(String(model || ''))
    : /^\d+$/.test(term)
    ? (String(model || '').match(/\d+/g) || []).some(run => run.includes(term))
    : normModel(model).includes(term);

  // text -> { criteria: [{kind, value, label, start, end}], models: [{term, start, end}],
  //           ignored: [{text, start, end}], recognized: bool }
  function parseApQuery(text, catalog) {
    const original = String(text || '');
    const lower = original.toLowerCase().replace(/[\u2010-\u2015]/g, '-');
    let work = lower;
    const criteria = [];
    const vendors = [...new Set((catalog || []).map(e => e.vendor).filter(Boolean))];
    buildRules(vendors).forEach(rule => {
      rule.re.lastIndex = 0;
      let m;
      const hits = [];
      while ((m = rule.re.exec(work))) {
        if (!m[0]) { rule.re.lastIndex++; continue; }
        const c = rule.make(m);
        if (c) hits.push(Object.assign(c, { start: m.index, end: m.index + m[0].length }));
      }
      hits.forEach(c => {
        work = work.slice(0, c.start) + ' '.repeat(c.end - c.start) + work.slice(c.end);
        if (c.kind !== 'noop') criteria.push(c);
      });
    });

    const modelWords = new Set();
    (catalog || []).forEach(e => String(e.model || '').toLowerCase().split(/[^a-z0-9]+/).forEach(w => w && modelWords.add(w)));
    const modelNames = (catalog || []).map(e => e.model);

    const models = [];
    const ignored = [];
    const wordRe = /[a-z0-9][a-z0-9.+*\-\/]*/g;
    let w;
    while ((w = wordRe.exec(work))) {
      const raw = w[0].replace(/[.\-\/]+$/, '');
      const span = { start: w.index, end: w.index + raw.length };
      if (!raw || STOPWORDS.has(raw)) continue;
      // A word with a digit that appears in a model name, written with or without punctuation
      // ("735", "AP735", "ap-735", "u7"), or a whole word of a model name ("nano", "lite"),
      // narrows by model. "C9136I" also finds "Catalyst 9136I". Decimals like "5.4" are
      // version numbers, not models. Anything else is reported as not used.
      const n = normModel(raw);
      const tries = /\.|\*/.test(raw) ? [] : [n, n.replace(/^c(?=9\d{3})/, '')];
      const term = tries.find(t => t && /\d/.test(t) && modelNames.some(m => modelHas(m, t))) ||
        (modelWords.has(raw) ? n : '');
      const typed = original.slice(span.start, span.end);
      if (term) {
        models.push(Object.assign({ term, label: `Model contains "${typed}"` }, span));
        continue;
      }
      // Family wildcards: trailing x's or * after a digit, e.g. "AP-7XX", "CW917X", "9xxx", "AP7*".
      // Each x is one digit; * is any digits. Tried only when the literal text matches no model,
      // so a real model ending in X (AP3020X) still means that model.
      const wild = family(raw);
      if (wild && modelNames.some(m => wild.test(m))) {
        models.push(Object.assign({ term: wild, label: `Model family "${typed}"` }, span));
        continue;
      }
      ignored.push(Object.assign({ text: original.slice(span.start, span.end) }, span));
    }
    criteria.sort((a, b) => a.start - b.start);
    // Model words count too, so "AP735" finds "AP-735" (the old substring search can't).
    return { criteria, models, ignored, recognized: criteria.length > 0 || models.length > 0 };
  }

  function countPorts(value) {
    let n = 0;
    String(value || '').replace(/(\d+)\s*×/g, (_, d) => { n += +d; return _; });
    return n;
  }

  function maxStreams(value) {
    let best = 0;
    String(value || '').replace(/(\d+)\s*x\s*(\d+)/gi, (_, a) => { best = Math.max(best, +a); return _; });
    return best;
  }

  // Same kind is OR (Aruba or Juniper; Indoor or Wallplate); different kinds are AND.
  // For PoE the strictest class wins, and for speed and streams the highest number wins.
  function buildMatcher(parsed, fmt) {
    const by = kind => parsed.criteria.filter(c => c.kind === kind);
    const vendorsIn = new Set(by('vendor').flatMap(c => c.value));
    const vendorsOut = new Set(by('novendor').flatMap(c => c.value));
    const gens = new Set(by('gen').flatMap(c => [].concat(c.value)));
    const forms = new Set(by('form').map(c => c.value.toLowerCase()));
    const antennas = by('antenna').map(c => c.value);
    const modes = [...new Set(by('mode').map(c => c.value))];
    const poe = by('poe').length ? Math.min(...by('poe').map(c => c.value)) : 0;
    const speed = by('speed').length ? Math.max(...by('speed').map(c => c.value)) : 0;
    const streams = by('streams').length ? Math.max(...by('streams').map(c => c.value)) : 0;
    const iot = by('iot').map(c => c.value);
    const six = by('six').length > 0;
    const hardened = by('hardened').length > 0;
    const sfp = by('sfp').length > 0;
    const poebt = by('poebt').length > 0;
    const dual = by('dualport').length > 0;
    const terms = parsed.models.map(m => m.term);

    return entry => {
      if (vendorsIn.size && !vendorsIn.has(entry.vendor)) return false;
      if (vendorsOut.has(entry.vendor)) return false;
      if (gens.size && !gens.has(fmt.wifiGeneration(entry.wifi_gen_radios))) return false;
      if (six && !fmt.has6GHz(entry.wifi_gen_radios)) return false;
      if (forms.size && !forms.has(String(entry.form_factor || '').toLowerCase())) return false;
      if (antennas.length && !antennas.some(a => fmt.antennaMatches(entry.antenna_type, a))) return false;
      if (modes.some(code => !fmt.entryHasClass(entry, code))) return false;
      if (poe) {
        const level = fmt.poeLevel(entry.min_poe_class);
        if (!level || level > poe) return false;
      }
      if (poebt && fmt.poeLevel(entry.min_poe_class) !== 3 && fmt.poeLevel(entry.recommended_poe) !== 3) return false;
      if (speed && fmt.fastestPortGbps(entry.ethernet_ports_speed) < speed) return false;
      if (sfp && !/sfp/i.test(entry.ethernet_ports_speed || '')) return false;
      if (dual && countPorts(entry.ethernet_ports_speed) < 2) return false;
      if (streams && maxStreams(entry.spatial_streams) < streams) return false;
      if (hardened && !entry.hardened) return false;
      if (iot.length) {
        const text = [].concat(entry.radios_iot_features || []).join(' ');
        if (!iot.every(re => re.test(text))) return false;
      }
      if (terms.length) {
        // Model words all have to match ("U7 Pro"); families are alternatives ("AP-7XX or CW917X").
        const words = terms.filter(t => !(t instanceof RegExp));
        const families = terms.filter(t => t instanceof RegExp);
        if (!words.every(t => modelHas(entry.model, t))) return false;
        if (families.length && !families.some(t => modelHas(entry.model, t))) return false;
      }
      return true;
    };
  }

  // Remove the words behind one chip from the query, e.g. when its x is clicked.
  function removeSpan(text, start, end) {
    return (text.slice(0, start) + ' ' + text.slice(end))
      .replace(/\s{2,}/g, ' ')
      .replace(/^\s*(?:,|and|or|with)\s+/i, '')
      .trim();
  }

  const api = { parseApQuery, buildMatcher, removeSpan, countPorts, maxStreams, VENDOR_ALIASES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SmartSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
