#!/usr/bin/env node
// Plain-language search (smart-search.js): what each phrase is read as, and how the
// criteria combine, checked against the real data with ap-format.js helpers.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const fmt = require('../../ap-format.js');
const S = require('../../smart-search.js');

const root = process.cwd();
const data = JSON.parse(fs.readFileSync(path.join(root, 'ap_data.json'), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const parse = q => S.parseApQuery(q, data);
const run = q => data.filter(S.buildMatcher(parse(q), fmt));
const labels = q => parse(q).criteria.map(c => c.label);

// Phrases -> criteria.
assert.deepStrictEqual(labels('outdoor Wi-Fi 7 with external antennas'), ['Outdoor', 'Wi-Fi 7', 'External antennas']);
assert.deepStrictEqual(labels('AP for a parking lot'), ['Outdoor'], 'parking lot reads as Outdoor');
assert.deepStrictEqual(labels('wifi6e'), ['Wi-Fi 6E']);
assert.deepStrictEqual(labels('802.11ax'), ['Wi-Fi 6 or 6E']);
assert.deepStrictEqual(labels('hpe aruba networking'), ['Aruba']);
assert.deepStrictEqual(labels('runs on PoE+'), ['Runs on 802.3at (PoE+)']);
assert.deepStrictEqual(labels('UPoE'), ['Uses 802.3bt power']);
assert.deepStrictEqual(labels('10G uplink'), ['Port 10 Gbps or faster']);
assert.deepStrictEqual(labels('5G'), [], 'a bare 5G could be cellular, so it is not read as a speed');
assert.deepStrictEqual(labels('5 GbE'), ['Port 5 Gbps or faster']);
assert.deepStrictEqual(labels('dual 2.5G ports'), ['2+ Ethernet ports', 'Port 2.5 Gbps or faster']);
assert.deepStrictEqual(labels('standard power'), ['Standard power (SP)']);
assert.deepStrictEqual(labels('omnidirectional'), ['Internal antennas'], 'omni is not Directional');

// Words it can't place are reported, not silently dropped; filler words are not reported.
const lecture = parse('Wi-Fi 7 high density lecture hall');
assert.deepStrictEqual(lecture.ignored.map(w => w.text), ['high', 'density', 'lecture', 'hall']);
assert.deepStrictEqual(parse('an AP with a 4x4 radio').ignored, []);

// Model words narrow by model; plain text with no criteria keeps the old substring search.
assert.ok(run('Aruba AP-735').every(e => e.model === 'AP-735'));
assert.deepStrictEqual(run('AP735').map(e => e.model), ['AP-735'], 'model found without its hyphen');
assert.deepStrictEqual(run('ap 735').map(e => e.model), ['AP-735']);
assert.ok(run('C9136I').some(e => e.model === 'Catalyst 9136I'), 'C9136I finds Catalyst 9136I');
assert.ok(run('U7 Pro').length && run('U7 Pro').every(e => /U7 Pro/.test(e.model)));
assert.deepStrictEqual(parse('BLE 5.4').models, [], 'a version number is not a model');
// Family wildcards: each x is one digit, * any digits, matched from the start of a model word.
const fam = q => run(q).map(e => e.model);
assert.ok(fam('AP-7XX').length && fam('AP-7XX').every(m => /^AP-7\d\d(?!\d)/.test(m)), 'AP-7XX is the AP-7xx family');
assert.ok(fam('AP7XX').length === fam('AP-7XX').length, 'with or without the hyphen');
assert.ok(!fam('AP7XX').some(m => /^EAP/.test(m)), 'does not match inside EAP772');
assert.ok(!fam('AP-5XX').includes('AP5020'), 'x is exactly one digit');
assert.ok(fam('CW917X').length && fam('CW917X').every(m => /^CW917\d/.test(m)));
assert.ok(fam('AP7*').every(m => /^AP-?7/.test(m)));
assert.deepStrictEqual(fam('AP3020X'), ['AP3020X'], 'a real model ending in X is that model');
assert.strictEqual(fam('AP-7XX or CW917X').length, fam('AP-7XX').length + fam('CW917X').length, 'families are OR');
assert.strictEqual(parse('contech').recognized, false, 'nothing recognized keeps the old substring search');

// Same kind is OR, different kinds AND, "not" excludes.
const aj = run('Aruba or Juniper wifi 7');
assert.ok(aj.length && aj.every(e => ['Aruba', 'Juniper'].includes(e.vendor) && fmt.wifiGeneration(e.wifi_gen_radios) === 'wifi7'));
assert.ok(aj.some(e => e.vendor === 'Aruba') && aj.some(e => e.vendor === 'Juniper'));
const cisco = run('cisco not meraki');
assert.ok(cisco.length && cisco.every(e => e.vendor === 'Cisco'));
assert.ok(run('cisco').some(e => e.vendor === 'Cisco Meraki'), '"cisco" includes Meraki');

// Each criterion against the data.
assert.ok(run('outdoor').every(e => e.form_factor === 'Outdoor'));
assert.strictEqual(run('outdoor').length, data.filter(e => e.form_factor === 'Outdoor').length);
assert.ok(run('SP').every(e => fmt.entryHasClass(e, '6SD')));
assert.ok(run('poe+').every(e => [1, 2].includes(fmt.poeLevel(e.min_poe_class))));
assert.ok(run('10 gig').every(e => fmt.fastestPortGbps(e.ethernet_ports_speed) >= 10));
assert.ok(run('4x4').every(e => S.maxStreams(e.spatial_streams) >= 4));
assert.ok(run('hardened gps').every(e => e.hardened && /gps|gnss/i.test([].concat(e.radios_iot_features).join(' '))));
assert.ok(run('6 GHz').every(e => fmt.has6GHz(e.wifi_gen_radios)));
assert.ok(run('external').every(e => fmt.antennaMatches(e.antenna_type, 'External')));

// Every vendor in the data can be found by its own name.
[...new Set(data.map(e => e.vendor))].forEach(v => {
  const hits = run(v);
  assert.ok(hits.length && hits.every(e => e.vendor === v || (v === 'Cisco' && e.vendor === 'Cisco Meraki')), `vendor ${v}`);
});

// Removing a chip removes just its words.
const q = 'outdoor wifi 7 aruba';
const ar = parse(q).criteria.find(c => c.label === 'Aruba');
assert.strictEqual(S.removeSpan(q, ar.start, ar.end), 'outdoor wifi 7');

// The page loads the parser after ap-format.js and has a place for the chips.
assert.ok(/<script src="ap-format\.js[^"]*"><\/script>\s*<script src="search-core\.js[^"]*"><\/script>\s*<script src="smart-search\.js[^"]*"><\/script>/.test(html),
  'ap-format.js, then the shared core, then the AP rules');

// The shared core: same file as the switch and antenna sites (version 2), loaded as a plain script.
const coreSrc = fs.readFileSync(path.join(root, 'search-core.js'), 'utf8');
assert.ok(/SEARCH_CORE_VERSION 2\./.test(coreSrc) && require('../../search-core.js').SEARCH_CORE_VERSION === 2);
assert.ok(!/^\s*(export|import)\s/m.test(coreSrc), 'core has no import/export');

// What the shared core adds: "not" before a model, and SKUs read whole before any rule.
assert.ok(!run('aruba not AP-735 wifi 7').some(e => e.model === 'AP-735') && run('aruba not AP-735 wifi 7').length > 0);
assert.deepStrictEqual(parse('AP-735').criteria, [], 'a model name is not read as specs');
assert.ok(/id="search-understood"/.test(html));

console.log('Plain-language search tests passed.');
