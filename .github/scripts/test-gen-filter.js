#!/usr/bin/env node
// Main table Wi-Fi generation filter (index.html #filter-gen).
// Runs index.html's own filter callback, readStateFromUrl() and updateUrl() in a sandbox,
// with ap-format.js loaded the way the page loads it. No browser and no npm packages.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = process.cwd();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(root, 'ap_data.json'), 'utf8'));
const { wifiGeneration } = require(path.join(root, 'ap-format.js'));

// The select: id, class, label, options newest first, and placed right after the form factor select.
const sel = html.match(/<select id="filter-gen"([^>]*)>([\s\S]*?)<\/select>/);
assert.ok(sel, 'index.html must have <select id="filter-gen">');
assert.ok(/class="filter-select"/.test(sel[1]), 'filter-gen uses class filter-select');
assert.ok(/aria-label="Filter by Wi-Fi generation"/.test(sel[1]), 'filter-gen aria-label');
const options = [...sel[2].matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map(m => [m[1], m[2]]);
assert.deepStrictEqual(options, [
  ['', 'All Wi-Fi Generations'], ['wifi7', 'Wi-Fi 7'], ['wifi6e', 'Wi-Fi 6E'], ['wifi6', 'Wi-Fi 6']
], 'filter-gen options');
const group = html.match(/<div class="filter-group">([\s\S]*?)<\/div>/)[1];
const ids = [...group.matchAll(/<select id="([^"]+)"/g)].map(m => m[1]);
assert.strictEqual(ids[ids.indexOf('filter-form') + 1], 'filter-gen', 'filter-gen sits right after filter-form');
assert.ok(/<script src="ap-format\.js[^"]*"><\/script>/.test(html), 'index.html loads ap-format.js');

// Pull a balanced {...} block out of the page script, starting at the first "{" after `start`.
function block(start) {
  const i = html.indexOf(start);
  assert.ok(i >= 0, `index.html must contain: ${start}`);
  let depth = 0;
  for (let j = html.indexOf('{', i); j < html.length; j++) {
    if (html[j] === '{') depth++;
    else if (html[j] === '}' && --depth === 0) return html.slice(i, j + 1);
  }
  throw new Error(`unbalanced block after ${start}`);
}

const pageScript = html.match(/<script src="ap-format\.js[^"]*"><\/script>\s*(?:<script src="search-core\.js[^"]*"><\/script>\s*)?(?:<script src="smart-search\.js[^"]*"><\/script>\s*)?<script>/);
const formatSrc = fs.readFileSync(path.join(root, 'ap-format.js'), 'utf8');
function sandbox(search) {
  const ctx = {
    window: { location: { search, pathname: '/index.html' } },
    history: { replaceState(_s, _t, url) { ctx.lastUrl = url; } },
    URLSearchParams, console
  };
  vm.createContext(ctx);
  vm.runInContext(formatSrc, ctx); // as a classic <script>: its functions become globals
  vm.runInContext(`
    let apData = [], currentQuery = '';
    const currentFilters = { vendor: '', antenna: '', form: '', gen: '' };
    let currentSort = { key: 'vendor', dir: 'asc' };
    const smart = { matcher: null }; // plain-language search is tested in test-smart-search.js
    const hiddenColumns = new Set();
    function normalizeString(v) { return v == null ? '' : String(v); }
    ${block('function readStateFromUrl()')}
    ${block('function updateUrl()')}
    function filterRows() { const q = currentQuery.trim().toLowerCase(); return apData.filter${block('apData.filter(').slice('apData.filter'.length)}); }
  `, ctx);
  ctx.apData = data;
  vm.runInContext('apData = this.apData', ctx);
  return ctx;
}
assert.ok(pageScript, 'page script follows ap-format.js');

// Counts per option, from the page's own filter, against the data.
const ctx = sandbox('');
const count = gen => { vm.runInContext(`currentFilters.gen = ${JSON.stringify(gen)}`, ctx); return vm.runInContext('filterRows().length', ctx); };
const byGen = { wifi7: 0, wifi6e: 0, wifi6: 0 };
data.forEach(e => { const g = wifiGeneration(e.wifi_gen_radios); if (g in byGen) byGen[g]++; });
// independent of the parser: the generation is the text before " (" in wifi_gen_radios
const byText = { wifi7: 'Wi-Fi 7', wifi6e: 'Wi-Fi 6E', wifi6: 'Wi-Fi 6' };
const counts = {};
for (const [value, label] of options) {
  counts[label] = count(value);
  if (!value) {
    assert.strictEqual(counts[label], data.length, '"All" shows every AP');
    continue;
  }
  assert.strictEqual(counts[label], byGen[value], `${label} count matches wifiGeneration over the data`);
  const expected = data.filter(e => String(e.wifi_gen_radios || '').split(' (')[0] === byText[value]).length;
  assert.strictEqual(counts[label], expected, `${label} count matches the wifi_gen_radios text`);
  assert.ok(counts[label] > 0, `${label} matches at least one AP`);
}
vm.runInContext("currentFilters.gen = 'wifi6'", ctx);
const six = vm.runInContext('filterRows()', ctx);
assert.ok(!six.some(e => /6E/.test(e.wifi_gen_radios)), 'Wi-Fi 6 must not match 6E');
const others = data.filter(e => !wifiGeneration(e.wifi_gen_radios));
assert.ok(others.some(e => e.wifi_gen_radios === '802.11g'), 'data still has the 802.11g entry');
assert.strictEqual(counts['Wi-Fi 7'] + counts['Wi-Fi 6E'] + counts['Wi-Fi 6'] + others.length, data.length,
  'every AP is in exactly one generation, or only under "All"');

// URL: ?g=wifi6e restores the selection; g is written alongside v/a/f.
const fromUrl = sandbox('?v=Cisco&a=Internal&f=Indoor&g=wifi6e');
vm.runInContext('readStateFromUrl()', fromUrl);
assert.strictEqual(vm.runInContext('currentFilters.gen', fromUrl), 'wifi6e', '?g=wifi6e sets the filter');
assert.strictEqual(vm.runInContext('currentFilters.form', fromUrl), 'Indoor', 'f still read next to g');
assert.ok(options.some(([v]) => v === 'wifi6e'), 'restored value is one of the select options');
assert.ok(/genEl\.value = currentFilters\.gen/.test(html), 'the select is set from currentFilters.gen after load');
vm.runInContext('updateUrl()', fromUrl);
assert.strictEqual(fromUrl.lastUrl, '/index.html?v=Cisco&a=Internal&f=Indoor&g=wifi6e', 'updateUrl writes g after v/a/f');
const restored = sandbox('?g=wifi6e');
vm.runInContext('readStateFromUrl()', restored);
assert.strictEqual(vm.runInContext('filterRows().length', restored), counts['Wi-Fi 6E'], '?g=wifi6e shows the Wi-Fi 6E rows');

// Reset and empty state know about the filter.
assert.ok(/currentFilters\.gen = '';/.test(block("getElementById('reset-btn').addEventListener")), 'reset clears gen');
assert.ok(/genEl\.value = '';/.test(block("getElementById('reset-btn').addEventListener")), 'reset clears the select');
assert.strictEqual((html.match(/currentFilters\.form \|\| currentFilters\.gen/g) || []).length, 2,
  'empty-state message and Clear All Filters button consider gen');
assert.ok(/genEl\.addEventListener\('change'/.test(html), 'change listener on filter-gen');

console.log(`OK: Wi-Fi generation filter (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}); ?g=wifi6e restores`);
