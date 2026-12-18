#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { normalizeForSlug, apSlug } = require('../../ap-format.js');

// fail() is only for problems that stop the run (unreadable files). Everything about an entry
// goes to err() or warn(), so one run reports every problem.
function fail(msg) {
  console.error(msg);
  process.exit(1);
}

const errors = [];
const warnings = [];
const err = msg => errors.push(msg);
const warn = msg => warnings.push(msg);

const ANTENNA_TYPES = new Set(['Internal', 'Directional', 'External']);
const FORM_FACTORS = new Set(['Indoor', 'Outdoor', 'Wallplate']);
const BAND_KEYS = ['2.4', '5', '5-lower', '5-upper', '6'];
const BAND_KEY_SET = new Set(BAND_KEYS);
const OPTIONAL_STRING_FIELDS = ['hazloc_certification', 'operating_humidity', 'ingress_protection'];

function entryName(entry, idx) {
  return `index ${idx} (${entry.vendor} ${entry.model})`;
}

function isPlainObject(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function checkBandMap(entry, idx, path, obj, valueKind) {
  if (!isPlainObject(obj)) { err(`${entryName(entry, idx)} ${path} must be an object.`); return; }
  const keys = Object.keys(obj);
  if (!keys.length) err(`${entryName(entry, idx)} ${path} is empty.`);
  keys.forEach(key => {
    if (!BAND_KEY_SET.has(key)) {
      err(`${entryName(entry, idx)} ${path} has band key "${key}". Allowed keys: ${BAND_KEYS.join(', ')}.`);
    }
    const value = obj[key];
    if (valueKind === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        err(`${entryName(entry, idx)} ${path}.${key} must be a number.`);
      }
    } else if (typeof value !== 'string' || !value.trim()) {
      err(`${entryName(entry, idx)} ${path}.${key} must be a non-empty string.`);
    }
  });
}

function checkAntennaType(entry, idx) {
  const value = entry.antenna_type;
  if (!Array.isArray(value) || value.length === 0) {
    err(`${entryName(entry, idx)} antenna_type must be a non-empty array.`);
    return;
  }
  const seen = new Set();
  value.forEach(item => {
    if (!ANTENNA_TYPES.has(item)) {
      err(`${entryName(entry, idx)} antenna_type contains "${item}". Allowed values: Internal, Directional, External.`);
    }
    if (seen.has(item)) err(`${entryName(entry, idx)} antenna_type repeats "${item}".`);
    seen.add(item);
  });
}

function checkAntennaModes(entry, idx) {
  if (entry.antenna_modes == null) return;
  if (!Array.isArray(entry.antenna_modes)) { err(`${entryName(entry, idx)} antenna_modes must be an array.`); return; }
  entry.antenna_modes.forEach((mode, modeIndex) => {
    const path = `antenna_modes[${modeIndex}]`;
    if (!isPlainObject(mode)) { err(`${entryName(entry, idx)} ${path} must be an object.`); return; }
    Object.keys(mode).forEach(key => {
      if (!['mode', 'antenna_gain_dbi', 'beamwidth'].includes(key)) {
        err(`${entryName(entry, idx)} ${path} has unexpected field "${key}".`);
      }
    });
    if (typeof mode.mode !== 'string' || !mode.mode.trim()) {
      err(`${entryName(entry, idx)} ${path}.mode is required.`);
    }
    if (mode.antenna_gain_dbi != null) checkBandMap(entry, idx, `${path}.antenna_gain_dbi`, mode.antenna_gain_dbi, 'number');
    if (mode.beamwidth != null) checkBandMap(entry, idx, `${path}.beamwidth`, mode.beamwidth, 'string');
  });
}

function checkBeamwidth(entry, idx) {
  if (entry.beamwidth == null) return;
  if (!isPlainObject(entry.beamwidth)) { err(`${entryName(entry, idx)} beamwidth must be an object.`); return; }
  const values = Object.values(entry.beamwidth);
  if (!values.length) { err(`${entryName(entry, idx)} beamwidth is empty.`); return; }
  const nested = values.every(value => isPlainObject(value));
  const flat = values.every(value => typeof value === 'string');
  if (nested) {
    Object.entries(entry.beamwidth).forEach(([mode, bands]) => {
      if (!String(mode).trim()) err(`${entryName(entry, idx)} beamwidth has an empty mode name.`);
      checkBandMap(entry, idx, `beamwidth.${mode}`, bands, 'string');
    });
    return;
  }
  if (flat) {
    checkBandMap(entry, idx, 'beamwidth', entry.beamwidth, 'string');
    return;
  }
  err(`${entryName(entry, idx)} beamwidth must be a flat band map or an object of named modes.`);
}

function checkFormFactor(entry, idx) {
  if (!FORM_FACTORS.has(entry.form_factor)) {
    err(`${entryName(entry, idx)} form_factor must be Indoor, Outdoor, or Wallplate.`);
  }
  if (entry.hardened == null) return;
  if (entry.hardened !== true) {
    err(`${entryName(entry, idx)} hardened must be true when present. Omit it otherwise.`);
  }
}

function checkOptionalStrings(entry, idx) {
  OPTIONAL_STRING_FIELDS.forEach(field => {
    if (entry[field] == null) return;
    if (typeof entry[field] !== 'string' || !entry[field].trim()) {
      err(`${entryName(entry, idx)} ${field} must be a non-empty string when present.`);
    }
  });
}

// environmental_certifications: standards as the vendor names them, with the vendor URL they came from.
function checkEnvironmentalCertifications(entry, idx) {
  const name = entryName(entry, idx);
  const certs = entry.environmental_certifications;
  const source = entry.environmental_certifications_source;
  if (certs == null) {
    if (source != null) err(`${name} has environmental_certifications_source without environmental_certifications.`);
    return;
  }
  if (!Array.isArray(certs) || !certs.length || certs.some(c => typeof c !== 'string' || !c.trim())) {
    err(`${name} environmental_certifications must be a non-empty array of non-empty strings.`);
  } else if (new Set(certs).size !== certs.length) {
    err(`${name} environmental_certifications lists a standard twice.`);
  }
  if (typeof source !== 'string' || !/^https:\/\//.test(source)) {
    err(`${name} environmental_certifications_source must be the https URL of the vendor document.`);
  }
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// min_poe_class is one standard with a class that standard defines, or "class not stated".
// N/A is handled separately (it needs a "Not applicable:" opener).
const MIN_POE_CLASS = /^(802\.3af \(Class [0-3]\)|802\.3at \(Class 4\)|802\.3bt \(Class [5-8]\)|802\.3(af|at|bt) \(class not stated\))$/;

// AP_TEMPLATE_GUIDE.md conventions that are checked mechanically.
function checkConventions(entry, idx) {
  const name = entryName(entry, idx);
  const minPoe = String(entry.min_poe_class || '');
  const behavior = String(entry.behavior_min_power || '');
  // behavior_min_power opens with the min_poe_class level: "On <class>", "On a single <class>"
  // (dual-cable APs), "<class> is required" (no lower class serves clients), or, for an AP with
  // no PoE input, "Not applicable".
  const level = escapeRegex(minPoe);
  const opener = new RegExp(`^(On (a single )?${level}(?=[\\s,.;:]|$)|${level}( PoE\\+{1,2})? is required\\b)`);
  if (minPoe === 'N/A') {
    if (!behavior.startsWith('Not applicable:')) err(`${name} min_poe_class is N/A, so behavior_min_power must start with "Not applicable:".`);
  } else if (!MIN_POE_CLASS.test(minPoe)) {
    err(`${name} min_poe_class "${minPoe}" must be exactly one of: "802.3af (Class 0-3)", "802.3at (Class 4)", "802.3bt (Class 5-8)", "802.3af/at/bt (class not stated)", or "N/A" for an AP with no PoE input.`);
  } else if (!opener.test(behavior)) {
    err(`${name} behavior_min_power must open with "On ${minPoe}" (see AP_TEMPLATE_GUIDE.md).`);
  }
  // Each entry stands on its own: no references to other models.
  const text = JSON.stringify(entry);
  if (/\b(same as|identical to|refer to the)\b/i.test(text)) {
    err(`${name} refers to another entry ("same as", "identical to"). Write the values out.`);
  }
  // Internal-only APs: "None (internal ...)" in antenna_connectors.
  const types = Array.isArray(entry.antenna_type) ? entry.antenna_type : [];
  if (types.length === 1 && types[0] === 'Internal' && !/^None \(internal\b/.test(String(entry.antenna_connectors || ''))) {
    err(`${name} antenna_connectors must start with "None (internal" for an internal-antenna AP.`);
  }
  if (/\blbs\b/.test(String(entry.weight || ''))) err(`${name} weight uses "lbs"; write "lb".`);
}


// Required and optional fields from AP_TEMPLATE_GUIDE.md.
const { REQUIRED_STRINGS, OPTIONAL_STRINGS, REQUIRED_FIELDS, OPTIONAL_FIELDS } = require('./lib/ap-fields.js');
const KNOWN_FIELDS = new Set([...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]);

function checkRequiredFields(entry, idx) {
  const name = entryName(entry, idx);
  REQUIRED_STRINGS.forEach(field => {
    if (typeof entry[field] !== 'string' || !entry[field].trim()) err(`${name} ${field} is required and must be a non-empty string.`);
  });
  OPTIONAL_STRINGS.forEach(field => {
    if (entry[field] != null && (typeof entry[field] !== 'string' || !entry[field].trim())) {
      err(`${name} ${field} must be a non-empty string when present.`);
    }
  });
  if (!Array.isArray(entry.radios_iot_features) || entry.radios_iot_features.some(v => typeof v !== 'string' || !v.trim())) {
    err(`${name} radios_iot_features is required: an array of non-empty strings ([] when none).`);
  }
  if (entry.antenna_gain_dbi != null) checkBandMap(entry, idx, 'antenna_gain_dbi', entry.antenna_gain_dbi, 'number');
  Object.keys(entry).forEach(field => {
    if (!KNOWN_FIELDS.has(field)) err(`${name} has field "${field}", which AP_TEMPLATE_GUIDE.md does not document.`);
  });
}

// Wi-Fi generation the Finder can read. "Generation not stated" is allowed but flagged.
function checkWifiGeneration(entry, idx) {
  const value = String(entry.wifi_gen_radios || '');
  if (/not stated/i.test(value)) warn(`${entryName(entry, idx)} wifi_gen_radios "${value}" does not name a generation; fill it from a vendor document when one states it.`);
}

// Lifecycle dates: "August 7, 2025" or "2025-08-07", optionally followed by the vendor's own
// qualifier after a space, e.g. "December 31, 2026 or till stocks last". The qualifier starts with
// a letter or "(" so a second number or date cannot slip through. The date must exist on the
// calendar (leap years included).
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DATE_PATTERN = new RegExp(`^(?:(${MONTHS.join('|')}) (\\d{1,2}), (\\d{4})|(\\d{4})-(\\d{2})-(\\d{2}))( [A-Za-z(].*\\S)?$`);
function isCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function isLifecycleDate(value) {
  const m = DATE_PATTERN.exec(String(value));
  if (!m) return false;
  if (m[1]) return isCalendarDate(Number(m[3]), MONTHS.indexOf(m[1]) + 1, Number(m[2])) && !/^0/.test(m[2]);
  return isCalendarDate(Number(m[4]), Number(m[5]), Number(m[6]));
}
function checkLifecycleDates(entry, idx) {
  ['end_of_sale_announcement_date', 'end_of_sale_date', 'end_of_support_date'].forEach(field => {
    if (entry[field] == null) return;
    const value = String(entry[field]);
    if (!isLifecycleDate(value)) {
      err(`${entryName(entry, idx)} ${field} "${value}" must be a real date written like "August 7, 2025" or "2025-08-07", optionally followed by the vendor's qualifier (e.g. "December 31, 2026 or till stocks last").`);
    }
  });
}

// in_box needs a document behind it, including the empty array.
function checkInBoxSource(entry, idx) {
  if (Object.prototype.hasOwnProperty.call(entry, 'in_box') && (typeof entry.in_box_source !== 'string' || !entry.in_box_source.trim())) {
    err(`${entryName(entry, idx)} has in_box but no in_box_source; a reviewed box (including []) needs its vendor document.`);
  }
  if (entry.in_box_condition != null && !Object.prototype.hasOwnProperty.call(entry, 'in_box')) {
    err(`${entryName(entry, idx)} has in_box_condition without in_box.`);
  }
}

// regulatory_6ghz: optional US FCC / Canada ISED grant facts for 6 GHz operation.
function checkRegulatory6GHz(entry, idx) {
  const name = entryName(entry, idx);
  const reg = entry.regulatory_6ghz;
  if (reg != null) {
    if (!isPlainObject(reg)) {
      err(`${name} regulatory_6ghz must be an object with optional us/ca arrays.`);
      return;
    }
    Object.keys(reg).forEach(k => {
      if (k !== 'us' && k !== 'ca') err(`${name} regulatory_6ghz has unknown key "${k}".`);
    });
    const checkUs = (item, i) => {
      const at = `${name} regulatory_6ghz.us[${i}]`;
      if (!isPlainObject(item)) { err(`${at} must be an object.`); return; }
      ['fcc_id', 'grant_url', 'checked'].forEach(k => {
        if (typeof item[k] !== 'string' || !item[k].trim()) err(`${at}.${k} must be a non-empty string.`);
      });
      if (!Array.isArray(item.equipment_classes) || !item.equipment_classes.length ||
          item.equipment_classes.some(c => typeof c !== 'string' || !c.trim())) {
        err(`${at}.equipment_classes must be a non-empty array of non-empty strings.`);
      }
      if (item.evidence != null) {
        if (item.evidence !== 'grant_notes' && item.evidence !== 'exhibits_only') {
          err(`${at}.evidence must be "grant_notes" or "exhibits_only" when present.`);
        }
      }
      if (item.variant != null && (typeof item.variant !== 'string' || !item.variant.trim())) {
        err(`${at}.variant must be a non-empty string when present.`);
      }
      if (typeof item.checked === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(item.checked)) {
        err(`${at}.checked must be YYYY-MM-DD.`);
      }
      if (typeof item.grant_url === 'string' && item.grant_url.trim() &&
          !/apps\.fcc\.gov/i.test(item.grant_url) && !/fcc\.gov/i.test(item.grant_url)) {
        err(`${at}.grant_url must be an fcc.gov URL.`);
      }
    };
    const checkCa = (item, i) => {
      const at = `${name} regulatory_6ghz.ca[${i}]`;
      if (!isPlainObject(item)) { err(`${at} must be an object.`); return; }
      ['ic_id', 'rel_6ghz_info', 'rel_url', 'checked'].forEach(k => {
        if (typeof item[k] !== 'string' || !item[k].trim()) err(`${at}.${k} must be a non-empty string.`);
      });
      if (typeof item.checked === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(item.checked)) {
        err(`${at}.checked must be YYYY-MM-DD.`);
      }
      if (typeof item.rel_url === 'string' && item.rel_url.trim() &&
          !/(ised-isde\.canada\.ca|ic\.gc\.ca)/i.test(item.rel_url)) {
        err(`${at}.rel_url must be an ISED/Canada regulator URL.`);
      }
      if (typeof item.rel_url === 'string' && /[?&]execution=/i.test(item.rel_url)) {
        err(`${at}.rel_url must not be a session URL (execution=); use the REL search page.`);
      }
      if (item.ised_technologies != null) {
        if (!Array.isArray(item.ised_technologies) || !item.ised_technologies.length ||
            item.ised_technologies.some(t => typeof t !== 'string' || !t.trim())) {
          err(`${at}.ised_technologies must be a non-empty array of strings when present.`);
        }
      }
      if (item.evidence != null) {
        if (item.evidence !== 'direct' && item.evidence !== 'shared_hardware') {
          err(`${at}.evidence must be "direct" or "shared_hardware" when present.`);
        }
      }
    };
    if (reg.us != null) {
      if (!Array.isArray(reg.us) || !reg.us.length) err(`${name} regulatory_6ghz.us must be a non-empty array when present.`);
      else reg.us.forEach(checkUs);
    }
    if (reg.ca != null) {
      if (!Array.isArray(reg.ca) || !reg.ca.length) err(`${name} regulatory_6ghz.ca must be a non-empty array when present.`);
      else reg.ca.forEach(checkCa);
    }
    if (reg.us == null && reg.ca == null) err(`${name} regulatory_6ghz needs at least one of us or ca.`);
  }
  const notes = entry.regulatory_6ghz_notes;
  if (notes != null) {
    if (!Array.isArray(notes) || !notes.length) {
      err(`${name} regulatory_6ghz_notes must be a non-empty array of { "note", "source_url" } (omit when unused).`);
      return;
    }
    notes.forEach((item, i) => {
      const at = `${name} regulatory_6ghz_notes[${i}]`;
      if (!isPlainObject(item)) { err(`${at} must be an object.`); return; }
      if (typeof item.note !== 'string' || !item.note.trim()) err(`${at}.note must be a non-empty string.`);
      if (typeof item.source_url !== 'string' || !item.source_url.trim()) err(`${at}.source_url must be a non-empty string.`);
    });
  }
}

// supplemental_sources: [{ field, url }] for values that do not come from datasheet_url.
function checkSupplementalSources(entry, idx) {
  const name = entryName(entry, idx);
  const list = entry.supplemental_sources;
  if (list == null) return;
  if (!Array.isArray(list) || !list.length) {
    err(`${name} supplemental_sources must be a non-empty array of { "field", "url" } (omit it when unused).`);
    return;
  }
  const seen = new Set();
  list.forEach((item, i) => {
    const label = `${name} supplemental_sources[${i}]`;
    if (!isPlainObject(item)) { err(`${label} must be an object.`); return; }
    const extra = Object.keys(item).filter(k => k !== 'field' && k !== 'url');
    if (extra.length) err(`${label} has unexpected keys: ${extra.join(', ')}. Only "field" and "url" are allowed.`);
    if (typeof item.field !== 'string' || !item.field.trim()) {
      err(`${label}.field is required.`);
    } else if (!(item.field in entry) || ['supplemental_sources', 'vendor', 'model', 'datasheet_url'].includes(item.field)) {
      err(`${label}.field "${item.field}" must name a field this entry has.`);
    }
    if (typeof item.url !== 'string' || !/^https:\/\/\S+$/.test(item.url)) err(`${label}.url must be an https URL.`);
    else if (item.url === entry.datasheet_url) err(`${label}.url is datasheet_url; list only other documents.`);
    const key = `${item.field}|${item.url}`;
    if (seen.has(key)) err(`${label} repeats ${key}.`);
    seen.add(key);
  });
}

// URLs: vendor-hosted, no staging hosts, no tracking parameters (rules in lib/url-rules.js).
const { urlProblems } = require('./lib/url-rules.js');
function collectUrls(value, at, out) {
  if (typeof value === 'string') {
    if (/^[a-z]+:\/\//i.test(value)) out.push([at, value]);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => collectUrls(v, `${at}[${i}]`, out));
  } else if (isPlainObject(value)) {
    Object.entries(value).forEach(([k, v]) => collectUrls(v, at ? `${at}.${k}` : k, out));
  }
  return out;
}
function checkUrls(label, record) {
  collectUrls(record, '', []).forEach(([at, value]) => {
    // Regulator hosts are allowed on grant_url / rel_url and on regulatory_6ghz_notes source_url
    // when the note quotes an FCC/ISED grant fact.
    const allowRegulator = /(^|\.)(grant_url|rel_url)$/.test(at)
      || /(^|\.)regulatory_6ghz_notes\[\d+\]\.source_url$/.test(at);
    urlProblems(value, { allowRegulator }).forEach(problem => err(`${label} ${at} ${problem}: ${value}`));
  });
}

// operating_temp_range: Celsius and Fahrenheit in the same clause must agree within 2 degrees.
// Vendor misprints stay verbatim and are listed in data/known-vendor-errata.json.
function tempMismatches(text) {
  const out = [];
  String(text || '').split(';').forEach(raw => {
    const clause = raw.trim();
    const seg = clause.replace(/(°\s*[CF])\s*[–—-]\s*/g, '$1 to ');
    const num = s => parseFloat(s.replace('−', '-').replace('+', ''));
    const c = [...seg.matchAll(/([-+−]?\d+(?:\.\d+)?)\s*°\s*C\b/g)].map(m => num(m[1]));
    const f = [...seg.matchAll(/([-+−]?\d+(?:\.\d+)?)\s*°\s*F\b/g)].map(m => num(m[1]));
    if (!c.length || !f.length) return;
    if (c.length !== f.length) { out.push({ clause, detail: `${c.length} Celsius values but ${f.length} Fahrenheit values` }); return; }
    const bad = c.map((cv, i) => [cv, f[i]]).filter(([cv, fv]) => Math.abs(cv * 9 / 5 + 32 - fv) > 2);
    if (bad.length) out.push({ clause, detail: bad.map(([cv, fv]) => `${cv}°C is ${Math.round((cv * 9 / 5 + 32) * 10) / 10}°F, not ${fv}°F`).join('; ') });
  });
  return out;
}

if (normalizeForSlug('AP-518') === normalizeForSlug('AP-999')) {
  fail('Slug normalization collapsed distinct model numbers.');
}

try {
  const file = path.join(process.cwd(), 'ap_data.json');
  const raw = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) fail('ap_data.json must be an array.');

  data.forEach((entry, idx) => {
    if (!isPlainObject(entry)) { err(`ap_data.json index ${idx} must be an object.`); return; }
    if (typeof entry.datasheet_url === 'string') {
      if (/\r|\n/.test(entry.datasheet_url)) {
        err(`Entry index ${idx} (${entry.vendor} ${entry.model}) has a datasheet_url containing a newline; URLs must be single-line strings.`);
      }
    }
    checkFormFactor(entry, idx);
    checkAntennaType(entry, idx);
    checkAntennaModes(entry, idx);
    checkBeamwidth(entry, idx);
    checkOptionalStrings(entry, idx);
    checkConventions(entry, idx);
    checkEnvironmentalCertifications(entry, idx);
    checkRequiredFields(entry, idx);
    checkWifiGeneration(entry, idx);
    checkLifecycleDates(entry, idx);
    checkInBoxSource(entry, idx);
    checkSupplementalSources(entry, idx);
    checkRegulatory6GHz(entry, idx);
    checkUrls(entryName(entry, idx), entry);
  });

  // Known vendor errata: every record must match its entry; the temperature check reads only type "temperature".
  const ERRATA_TYPES = { temperature: 'operating_temp_range', dimensions: 'dimensions' };
  const errataFile = path.join(process.cwd(), 'data', 'known-vendor-errata.json');
  const errata = JSON.parse(fs.readFileSync(errataFile, 'utf8')).errata;
  if (!Array.isArray(errata)) fail('data/known-vendor-errata.json must have an "errata" array.');
  const bySlug = new Map(data.map(e => [apSlug(e), e]));
  const used = new Set();
  errata.forEach((rec, i) => {
    const label = `data/known-vendor-errata.json errata[${i}]`;
    ['ap', 'field', 'type', 'vendor_text', 'url', 'note'].forEach(k => {
      if (typeof rec[k] !== 'string' || !rec[k].trim()) err(`${label}.${k} is required.`);
    });
    if (typeof rec.type === 'string' && !ERRATA_TYPES[rec.type]) {
      err(`${label}.type "${rec.type}" must be one of: ${Object.keys(ERRATA_TYPES).join(', ')}.`);
    } else if (ERRATA_TYPES[rec.type] && ERRATA_TYPES[rec.type] !== rec.field) {
      err(`${label} has type "${rec.type}", which applies to ${ERRATA_TYPES[rec.type]}, not ${rec.field}.`);
    }
    if (typeof rec.confirmed !== 'boolean') err(`${label}.confirmed must be true or false.`);
    const entry = bySlug.get(rec.ap);
    if (!entry) { err(`${label} names unknown AP ${rec.ap}.`); return; }
    if (!String(entry[rec.field] || '').includes(rec.vendor_text)) {
      err(`${label} (${rec.ap}) ${rec.field} no longer contains "${rec.vendor_text}". Update or remove the record.`);
    }
    if (typeof rec.url === 'string') urlProblems(rec.url).forEach(p => err(`${label}.url ${p}: ${rec.url}`));
    if (rec.confirmed === false) warn(`${label} (${rec.ap}) is not yet confirmed against ${rec.url}.`);
  });
  data.forEach((entry, idx) => {
    const slug = apSlug(entry);
    tempMismatches(entry.operating_temp_range).forEach(({ clause, detail }) => {
      const rec = errata.find(r => r.type === 'temperature' && r.ap === slug && r.field === 'operating_temp_range' && clause.includes(r.vendor_text));
      if (rec) { used.add(rec); return; }
      err(`${entryName(entry, idx)} operating_temp_range "${clause}": ${detail}. If the vendor document prints it this way, add it to data/known-vendor-errata.json; otherwise fix the transcription.`);
    });
  });
  errata.forEach((rec, i) => {
    if (rec.type === 'temperature' && !used.has(rec)) {
      err(`data/known-vendor-errata.json errata[${i}] (${rec.ap}) no longer matches a Celsius/Fahrenheit mismatch. Remove it.`);
    }
  });

  const slugToIndexes = new Map();
  data.forEach((e, idx) => {
    const slug = `${normalizeForSlug(e.vendor)}|${normalizeForSlug(e.model)}`;
    const arr = slugToIndexes.get(slug) || [];
    arr.push(idx);
    slugToIndexes.set(slug, arr);
  });
  const dups = Array.from(slugToIndexes.entries()).filter(([, idxs]) => idxs.length > 1);
  dups.forEach(([slug, idxs]) => err(`Duplicate vendor+model slug ${slug} at indexes ${idxs.join(', ')}.`));


  warnings.forEach(w => console.warn(`Warning: ${w}`));
  if (errors.length) {
    errors.forEach(e => console.error(e));
    console.error(`${errors.length} error(s).`);
    process.exit(1);
  }

  console.log(`ap_data.json validation passed (${data.length} APs, ${errata.length} known vendor errata, ${warnings.length} warning(s)).`);
  process.exit(0);
} catch (e) {
  fail(`Validation failed: ${e.message}`);
}


