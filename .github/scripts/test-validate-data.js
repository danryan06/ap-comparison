#!/usr/bin/env node
// Each rule in validate-data.js fails on a deliberately broken copy of the data; an unstated Wi-Fi generation only warns.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = process.cwd();
const validator = path.join(__dirname, 'validate-data.js');
const baseData = JSON.parse(fs.readFileSync(path.join(root, 'ap_data.json'), 'utf8'));
const baseErrata = JSON.parse(fs.readFileSync(path.join(root, 'data', 'known-vendor-errata.json'), 'utf8'));

function run(mutate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apdata-'));
  const data = JSON.parse(JSON.stringify(baseData));
  const errata = JSON.parse(JSON.stringify(baseErrata));
  mutate(data, errata);
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'ap_data.json'), JSON.stringify(data));
  fs.writeFileSync(path.join(dir, 'data', 'known-vendor-errata.json'), JSON.stringify(errata));
  const res = spawnSync(process.execPath, [validator], { cwd: dir, encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}
const find = (data, vendor, model) => data.find(e => e.vendor === vendor && e.model === model);
const plain = data => data.find(e => !e.in_box && !e.supplemental_sources && e.min_poe_class.startsWith('802.3at (Class 4)'));

const cases = [
  ['missing required field', d => { delete plain(d).weight; }, /weight is required/],
  ['wrong type', d => { plain(d).radios_iot_features = 'BLE'; }, /radios_iot_features is required/],
  ['undocumented field', d => { plain(d).notes = 'x'; }, /does not document/],
  ['min_poe_class "PoE+"', d => { const e = plain(d); e.min_poe_class = 'PoE+'; e.behavior_min_power = 'On PoE+, full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['min_poe_class "802.3at"', d => { const e = plain(d); e.min_poe_class = '802.3at'; e.behavior_min_power = 'On 802.3at, full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['min_poe_class "802.3af/at (class not stated)"', d => { const e = plain(d); e.min_poe_class = '802.3af/at (class not stated)'; e.behavior_min_power = 'On 802.3af/at (class not stated), full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['min_poe_class "802.3at (Class 5)"', d => { const e = plain(d); e.min_poe_class = '802.3at (Class 5)'; e.behavior_min_power = 'On 802.3at (Class 5), full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['min_poe_class "802.3bt (Class 4)"', d => { const e = plain(d); e.min_poe_class = '802.3bt (Class 4)'; e.behavior_min_power = 'On 802.3bt (Class 4), full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['min_poe_class "802.3af (Class 3) or 802.3at (Class 4)"', d => { const e = plain(d); e.min_poe_class = '802.3af (Class 3) or 802.3at (Class 4)'; e.behavior_min_power = 'On 802.3af (Class 3) or 802.3at (Class 4), full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['min_poe_class "802.3at (Class 4) PoE+"', d => { const e = plain(d); e.min_poe_class = '802.3at (Class 4) PoE+'; e.behavior_min_power = 'On 802.3at (Class 4) PoE+, full function.'; }, /min_poe_class "[^"]*" must be exactly one of/],
  ['N/A without opener', d => { find(d, 'Aruba', 'AP-503R').behavior_min_power = 'DC powered.'; }, /must start with "Not applicable:"/],
  ['bad date', d => { plain(d).end_of_sale_date = '08/07/2025'; }, /must be a real date/],
  ['date with a trailing number', d => { plain(d).end_of_sale_date = 'December 31, 2026 2027'; }, /must be a real date/],
  ['impossible date "February 29, 2026"', d => { plain(d).end_of_sale_date = 'February 29, 2026'; }, /must be a real date/],
  ['impossible date "February 29, 2026 or till stocks last"', d => { plain(d).end_of_sale_date = 'February 29, 2026 or till stocks last'; }, /must be a real date/],
  ['impossible date "February 30, 2026"', d => { plain(d).end_of_sale_date = 'February 30, 2026'; }, /must be a real date/],
  ['impossible date "February 30, 2026 or till stocks last"', d => { plain(d).end_of_sale_date = 'February 30, 2026 or till stocks last'; }, /must be a real date/],
  ['impossible date "February 31, 2026"', d => { plain(d).end_of_sale_date = 'February 31, 2026'; }, /must be a real date/],
  ['impossible date "February 31, 2026 or till stocks last"', d => { plain(d).end_of_sale_date = 'February 31, 2026 or till stocks last'; }, /must be a real date/],
  ['impossible date "April 31, 2026"', d => { plain(d).end_of_sale_date = 'April 31, 2026'; }, /must be a real date/],
  ['impossible date "April 31, 2026 or till stocks last"', d => { plain(d).end_of_sale_date = 'April 31, 2026 or till stocks last'; }, /must be a real date/],
  ['impossible date "2026-02-29"', d => { plain(d).end_of_sale_date = '2026-02-29'; }, /must be a real date/],
  ['impossible date "2026-02-29 or till stocks last"', d => { plain(d).end_of_sale_date = '2026-02-29 or till stocks last'; }, /must be a real date/],
  ['impossible date "2026-02-30"', d => { plain(d).end_of_sale_date = '2026-02-30'; }, /must be a real date/],
  ['impossible date "2026-02-30 or till stocks last"', d => { plain(d).end_of_sale_date = '2026-02-30 or till stocks last'; }, /must be a real date/],
  ['impossible date "2026-04-31"', d => { plain(d).end_of_sale_date = '2026-04-31'; }, /must be a real date/],
  ['impossible date "2026-04-31 or till stocks last"', d => { plain(d).end_of_sale_date = '2026-04-31 or till stocks last'; }, /must be a real date/],
  ['in_box without source', d => { const e = plain(d); e.in_box = []; }, /no in_box_source/],
  ['staging URL', d => { plain(d).end_of_sale_url = 'https://sandboxenv.cisco.com/eol.html'; }, /staging host/],
  ['tracking parameter', d => { const e = plain(d); e.datasheet_url += (e.datasheet_url.includes('?') ? '&' : '?') + 'utm_source=x'; }, /tracking parameters/],
  ['third-party host', d => { plain(d).end_of_sale_url = 'https://www.example-reseller.com/eol'; }, /not a known vendor domain/],
  ['supplemental shape', d => { plain(d).supplemental_sources = [{ field: 'weight' }]; }, /url must be an https URL/],
  ['supplemental unknown field', d => { plain(d).supplemental_sources = [{ field: 'nope', url: 'https://www.cisco.com/x.pdf' }]; }, /must name a field this entry has/],
  ['certifications without source', d => { const e = plain(d); e.environmental_certifications = ['EN 50155']; delete e.environmental_certifications_source; }, /environmental_certifications_source must be/],
  ['new temperature mismatch', d => { plain(d).operating_temp_range = '0°C to 50°C (32°F to 100°F) operating'; }, /50°C is 122°F, not 100°F/],
  ['stale errata record', (d, x) => { x.errata[0].vendor_text = 'text that is not there'; }, /no longer contains/],
  ['stale dimensions errata record', (d, x) => { x.errata.find(r => r.type === 'dimensions').vendor_text = 'not there'; }, /no longer contains/],
  ['errata record without type', (d, x) => { delete x.errata[0].type; }, /\.type is required/],
  ['errata record with unknown type', (d, x) => { x.errata[0].type = 'weight'; }, /must be one of: temperature, dimensions/],
  ['temperature mismatch listed only as dimensions', (d, x) => { x.errata.find(r => r.type === 'temperature').type = 'dimensions'; }, /type "dimensions", which applies to dimensions/],
];

let failed = 0;
const base = run(() => {});
cases.forEach(([name, mutate, expect]) => {
  const { code, out } = run(mutate);
  if (code === 0 || !expect.test(out)) {
    failed += 1;
    console.error(`FAIL: ${name}: expected exit != 0 and ${expect}\n${out.split('\n').slice(-6).join('\n')}`);
  }
});
// One run reports every problem: two broken fields in one entry, plus a third in another entry.
{
  const res = run(d => {
    const e = plain(d);
    e.form_factor = 'Ceiling';
    e.antenna_type = ['Omni'];
    e.antenna_gain_dbi = { '2.4': 'high' };
    const other = d.find(x => x !== e && Array.isArray(x.antenna_modes));
    other.antenna_modes[0].extra = true;
  });
  const expected = [/form_factor must be Indoor, Outdoor, or Wallplate/, /antenna_type contains "Omni"/, /antenna_gain_dbi\.2\.4 must be a number/, /antenna_modes\[0\] has unexpected field "extra"/];
  const missing = expected.filter(re => !re.test(res.out));
  if (res.code === 0 || missing.length) {
    failed += 1;
    console.error(`FAIL: one run should report every broken field; missing ${missing.join(', ')}\n${res.out.split('\n').slice(-8).join('\n')}`);
  }
}

// Real dates pass without a warning, alone and before a qualifier (2024 is a leap year).
['December 31, 2026 or till stocks last', 'February 29, 2024', 'February 29, 2024 or till stocks last', '2024-02-29', '2024-02-29 (EMEA)']
  .forEach(value => {
    const res = run(d => { plain(d).end_of_sale_date = value; });
    if (res.code !== base.code || /end_of_sale_date/.test(res.out)) {
      failed += 1;
      console.error(`FAIL: "${value}" should pass without a warning.`);
    }
  });
const warnCase = run(d => { plain(d).wifi_gen_radios = 'Generation not stated (2.4/5)'; });
if (!/Warning: .*does not name a generation/.test(warnCase.out) || warnCase.code !== base.code) {
  failed += 1;
  console.error('FAIL: "Generation not stated" should be a warning, not an error.');
}
if (failed) process.exit(1);
console.log(`OK: validate-data.js rejects all ${cases.length} broken cases, reports several problems in one run, accepts real dates (with or without a vendor qualifier), and warns on an unstated Wi-Fi generation`);
