#!/usr/bin/env node
'use strict';
const path = require('path');
const assert = require('assert');
const fmt = require(path.join(process.cwd(), 'ap-format.js'));

let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log('ok', name);
  } catch (e) {
    failed += 1;
    console.error('FAIL', name, e.message);
  }
}

check('CSV column for dual modes', () => {
  const s = fmt.formatPowerModesCsv({
    regulatory_6ghz: { us: [{ equipment_classes: ['6ID', '6SD'] }] }
  });
  assert.strictEqual(s, 'LPI; SP');
});

check('CSV includes Subordinate only when present', () => {
  const s = fmt.formatPowerModesCsv({
    regulatory_6ghz: { us: [{ equipment_classes: ['6ID', '6PP'] }] }
  });
  assert.strictEqual(s, 'LPI; Subordinate');
});

check('CSV multi-SKU labels', () => {
  const s = fmt.formatPowerModesCsv({
    regulatory_6ghz: {
      us: [
        { equipment_classes: ['6ID', '6SD', '6PP'], variant: 'indoor' },
        { equipment_classes: ['6SD'], variant: 'outdoor' }
      ]
    }
  });
  assert.ok(s.includes('Indoor SKU: LPI; SP; Subordinate'));
  assert.ok(s.includes('Outdoor SKU: SP'));
});

check('disabled marker for notes-only', () => {
  const m = fmt.powerModeMarker({
    regulatory_6ghz_notes: [{ note: '6 GHz disabled in the US', source_url: 'https://apps.fcc.gov/x' }]
  });
  assert.strictEqual(m.key, 'disabled');
});

check('external antenna marker from note', () => {
  const m = fmt.powerModeMarker({
    regulatory_6ghz: { us: [{ equipment_classes: ['6SD'] }] },
    regulatory_6ghz_notes: [{
      note: 'External-antenna model: LPI not shown',
      source_url: 'https://www.ecfr.gov/current/title-47/section-15.407'
    }]
  });
  assert.strictEqual(m.key, 'external_sp');
});

check('external antenna marker from connectors + SP-only', () => {
  const m = fmt.powerModeMarker({
    antenna_type: ['External'],
    antenna_connectors: '4× RP-SMA (2× 2.4/5 GHz, 2× 6 GHz)',
    regulatory_6ghz: { us: [{ equipment_classes: ['6SD'] }] }
  });
  assert.strictEqual(m.key, 'external_sp');
});

check('no external marker when 6 GHz permanently attached', () => {
  const m = fmt.powerModeMarker({
    antenna_type: ['External'],
    antenna_connectors: '2× RP-SMA (2.4/5 GHz) + 2× permanently attached 6 GHz antennas',
    regulatory_6ghz: { us: [{ equipment_classes: ['6SD'] }] }
  });
  assert.strictEqual(m, null);
});

check('hasRemovable6GHzAntennas tri-band permanent false', () => {
  assert.strictEqual(fmt.hasRemovable6GHzAntennas({
    antenna_type: ['External'],
    antenna_connectors: '4× RP-SMA (dual-band) + 4 external permanently attached tri-band antennas'
  }), false);
});

check('vendor conflict marker', () => {
  const m = fmt.powerModeMarker({
    regulatory_6ghz: { us: [{ equipment_classes: ['6SD'] }] },
    regulatory_6ghz_notes: [{
      note: 'HPE Mist documentation Table 3 lists AP66 as supporting both LPI and SP',
      source_url: 'https://www.juniper.net/documentation/x'
    }]
  });
  assert.strictEqual(m.key, 'vendor');
});

check('finder SP filter', () => {
  const withSp = { regulatory_6ghz: { us: [{ equipment_classes: ['6ID', '6SD'] }] } };
  const lpiOnly = { regulatory_6ghz: { us: [{ equipment_classes: ['6ID'] }] } };
  assert.strictEqual(fmt.matchesPowerModeFilter(withSp, 'sp'), true);
  assert.strictEqual(fmt.matchesPowerModeFilter(lpiOnly, 'sp'), false);
  assert.strictEqual(fmt.matchesPowerModeFilter(lpiOnly, 'lpi_only'), true);
  assert.strictEqual(fmt.matchesPowerModeFilter(withSp, 'lpi_only'), false);
  assert.strictEqual(fmt.matchesPowerModeFilter(lpiOnly, 'any'), true);
});

check('Canada summary lines', () => {
  assert.strictEqual(
    fmt.canadaSummaryLine({ rel_6ghz_info: 'Not listed for 6 GHz in Canada (ISED)' }),
    'Canada: not listed for 6 GHz (ISED)'
  );
  assert.strictEqual(
    fmt.canadaSummaryLine({ rel_6ghz_info: 'RSS248 frequency rows: 5955–7095 MHz' }),
    'Canada: 6 GHz certified (ISED)'
  );
  assert.strictEqual(
    fmt.canadaSummaryLine({
      rel_6ghz_info: 'Radio Local Area Network',
      ised_technologies: ['Radio Local Area Network']
    }),
    'Canada: 6 GHz certified (ISED); power class not stated'
  );
});

check('ISED differs from FCC — real LPI/SP conflicts only', () => {
  const entry = { regulatory_6ghz: { us: [{ equipment_classes: ['6ID'] }] } };
  // Subordinate-only vs FCC LPI is a real conflict (ISED lacks LPI).
  assert.strictEqual(
    fmt.isedDiffersFromFcc(entry, { ised_technologies: ['Indoor subordinate device'] }),
    true
  );
  assert.strictEqual(
    fmt.isedDiffersFromFcc(entry, { ised_technologies: ['Low-power indoor access point'] }),
    false
  );
  // Non-class only → no conflict warning (generic summary instead).
  assert.strictEqual(
    fmt.isedDiffersFromFcc(
      { regulatory_6ghz: { us: [{ equipment_classes: ['6ID', '6PP'] }] } },
      { ised_technologies: ['Radio Local Area Network'] }
    ),
    false
  );
  // ISED omits Subordinate only → no warning.
  assert.strictEqual(
    fmt.isedDiffersFromFcc(
      { regulatory_6ghz: { us: [{ equipment_classes: ['6ID', '6SD', '6PP'] }] } },
      { ised_technologies: ['Standard-power access point', 'Low-power indoor access point'] }
    ),
    false
  );
  // Quiet SP underrepresentation (ISED has LPI, FCC has LPI+SP) → no warning.
  assert.strictEqual(
    fmt.isedDiffersFromFcc(
      { regulatory_6ghz: { us: [{ equipment_classes: ['6ID', '6SD'] }] } },
      { ised_technologies: ['Low-power indoor access point'] }
    ),
    false
  );
});

check('shared-cert external variants strip LPI', () => {
  const catalog = [
    {
      vendor: 'Juniper',
      model: 'AP27',
      regulatory_6ghz: {
        us: [{ equipment_classes: ['6ID', '6SD'] }],
        ca: [{
          ic_id: '22068-AP27',
          ised_technologies: ['Low-power indoor access point', 'Standard-power access point']
        }]
      }
    },
    {
      vendor: 'Juniper',
      model: 'AP27E',
      antenna_type: ['External'],
      antenna_connectors: '4× RP-SMA (2× 2.4/5 GHz, 2× 6 GHz)',
      regulatory_6ghz: {
        us: [{ equipment_classes: ['6SD'] }],
        ca: [{
          ic_id: '22068-AP27',
          ised_technologies: ['Low-power indoor access point', 'Standard-power access point']
        }]
      }
    }
  ];
  const ap27e = catalog[1];
  const ca = ap27e.regulatory_6ghz.ca[0];
  assert.deepStrictEqual(
    fmt.effectiveIsedTechnologies(ap27e, ca, catalog),
    ['Standard-power access point']
  );
  assert.strictEqual(fmt.isedDiffersFromFcc(ap27e, ca, catalog), false);
  assert.deepStrictEqual(fmt.sharedCertOtherModelNames(ap27e, ca, catalog), ['AP27']);
});

check('flyout control contract helpers exist', () => {
  // Detail page wires aria-expanded / aria-controls on pills; helpers must stay exported.
  assert.strictEqual(typeof fmt.powerModeMarker, 'function');
  assert.strictEqual(typeof fmt.formatPowerModesCsv, 'function');
  assert.strictEqual(typeof fmt.matchesPowerModeFilter, 'function');
});

if (failed) {
  console.error(`\n${failed} power-mode test(s) failed`);
  process.exit(1);
}
console.log('\nAll power-mode tests passed');
