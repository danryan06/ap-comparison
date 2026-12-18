#!/usr/bin/env node
// The antenna-compatibility export reads an AP's bands from wifi_gen_radios. The "6" in
// "Wi-Fi 6" is the generation, not a 6 GHz radio, so only the parentheses count.
const assert = require('assert');
const { bandsFromWifiGen } = require('./lib/ap-rf-common.js');

assert.deepStrictEqual(bandsFromWifiGen('Wi-Fi 6 (2.4/5)'), ['2.4', '5']);
assert.deepStrictEqual(bandsFromWifiGen('Wi-Fi 6E (2.4/5/6)'), ['2.4', '5', '6']);
assert.deepStrictEqual(bandsFromWifiGen('Wi-Fi 7 (2.4/5/6)'), ['2.4', '5', '6']);
assert.deepStrictEqual(bandsFromWifiGen('Wi-Fi 7 (5/6 Low/6 High)'), ['5', '6']);
assert.deepStrictEqual(bandsFromWifiGen('Wi-Fi 7 (2.4/5 or 2.4/6)'), ['2.4', '5', '6']);
assert.deepStrictEqual(bandsFromWifiGen('802.11g'), []);

const profiles = require('../../exports/antenna-compatibility/v1/ap-profiles.json').profiles;
const ap = id => profiles.find(p => p.ap_id === id);
assert.deepStrictEqual(ap('cisco:9130axe').supported_bands, ['2.4', '5'], 'Wi-Fi 6 AP has no 6 GHz band');
console.log('RF export band tests passed.');
