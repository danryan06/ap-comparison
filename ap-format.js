// Shared display helpers for antenna type, gain, beamwidth, and antenna modes.
const ANTENNA_TYPES = ["Internal", "Directional", "External"];

const BAND_GROUPS = [
  { keys: ["2.4", "2.4GHz"], gain: "2.4", beam: "2.4 GHz" },
  { keys: ["5", "5GHz", "5GHz_full"], gain: "5", beam: "5 GHz" },
  { keys: ["5-lower", "5_low"], gain: "5-lower", beam: "5 GHz lower" },
  { keys: ["5-upper", "5_high", "5GHz_high"], gain: "5-upper", beam: "5 GHz upper" },
  { keys: ["6", "6GHz"], gain: "6", beam: "6 GHz" }
];

// URL id for an AP: vendor and model, lowercased, non-alphanumerics collapsed to "-".
function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function apSlug(entry) {
  return slugify(`${(entry && entry.vendor) || ""} ${(entry && entry.model) || ""}`);
}

// "Wi-Fi 7 (2.4/5/6)" -> "wifi7"; anything else (802.11g) -> "".
function wifiGeneration(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('wi-fi 7')) return 'wifi7';
  if (text.includes('wi-fi 6e')) return 'wifi6e';
  if (text.includes('wi-fi 6')) return 'wifi6';
  return '';
}

// True when the band list in parentheses includes 6 GHz, e.g. "(2.4/5/6)",
// "(2.4/5 or 2.4/6)" or "(5/6 Low/6 High)". Wi-Fi 6E always has it.
function has6GHz(value) {
  const text = String(value || '');
  if (/wi-fi 6e/i.test(text)) return true;
  const bands = (text.match(/\(([^)]*)\)/) || [])[1] || '';
  return bands.split(/[\/,]|\bor\b/).some(part => /^6\b/.test(part.trim()));
}

// FCC 6 GHz AP equipment-class codes → display labels. Unknown codes stay raw.
const REGULATORY_6GHZ_CLASS_LABELS = {
  '6ID': 'LPI',
  '6SD': 'SP',
  '6PP': 'Subordinate (LPI)'
};

function regulatory6GHzClassLabel(code) {
  const key = String(code || '').trim().toUpperCase();
  return REGULATORY_6GHZ_CLASS_LABELS[key] || String(code || '').trim();
}

// Join equipment_classes for display, e.g. "FCC certified: LPI, SP".
// 6PP → "Subordinate (LPI)". Unknown codes stay raw. Not "Supports" — SP also
// depends on vendor software and AFC.
function formatRegulatory6GHzClasses(classes) {
  const list = Array.isArray(classes)
    ? classes.map(c => String(c || '').trim()).filter(Boolean)
    : [];
  if (!list.length) return '';
  const order = { '6ID': 0, '6SD': 1, '6PP': 2 };
  const seen = new Set();
  const labels = [];
  list
    .slice()
    .sort((a, b) => (order[a.toUpperCase()] ?? 9) - (order[b.toUpperCase()] ?? 9))
    .forEach(code => {
      const key = code.toUpperCase();
      if (seen.has(key)) return;
      seen.add(key);
      labels.push(regulatory6GHzClassLabel(code));
    });
  return `FCC certified: ${labels.join(', ')}`;
}

// Tooltip / secondary text listing each code with its label, e.g. "Standard Power (6SD)".
function formatRegulatory6GHzClassCodes(classes) {
  const list = Array.isArray(classes)
    ? classes.map(c => String(c || '').trim()).filter(Boolean)
    : [];
  return list
    .map(code => {
      const label = regulatory6GHzClassLabel(code);
      return label && label.toUpperCase() !== code.toUpperCase()
        ? `${label} (${code})`
        : code;
    })
    .join(', ');
}

const ISED_TECH_TO_FCC = {
  'Low-power indoor access point': '6ID',
  'Standard-power access point': '6SD',
  'Indoor subordinate device': '6PP',
  'Very low-power device': '6XD'
};

const REGULATOR_NOTE_HOSTS_FOR_FORMAT = [
  'fcc.gov', 'apps.fcc.gov', 'ecfr.gov', 'ic.gc.ca', 'canada.ca', 'ised-isde.canada.ca'
];

function isRegulatoryNoteSource(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return REGULATOR_NOTE_HOSTS_FOR_FORMAT.some(d => host === d || host.endsWith(`.${d}`));
  } catch (e) {
    return false;
  }
}

function usGrantClasses(entry) {
  const us = entry && entry.regulatory_6ghz && Array.isArray(entry.regulatory_6ghz.us)
    ? entry.regulatory_6ghz.us
    : [];
  return us;
}

function grantHasClass(grant, code) {
  const want = String(code || '').toUpperCase();
  return Array.isArray(grant && grant.equipment_classes) &&
    grant.equipment_classes.some(c => String(c || '').toUpperCase() === want);
}

function entryHasClass(entry, code) {
  return usGrantClasses(entry).some(g => grantHasClass(g, code));
}

/** Short SKU label for multi-grant rows, e.g. "Indoor SKU". */
function powerModeSkuLabel(grant) {
  const v = grant && grant.variant ? String(grant.variant).trim() : '';
  if (!v) return '';
  const nice = v.charAt(0).toUpperCase() + v.slice(1);
  return /sku$/i.test(nice) ? nice : `${nice} SKU`;
}

/** True when every US grant is 6SD without 6ID. */
function entryIsSpOnly(entry) {
  const us = usGrantClasses(entry);
  if (!us.length) return false;
  return us.every(g => grantHasClass(g, '6SD') && !grantHasClass(g, '6ID'));
}

/**
 * Removable/connectorized 6 GHz antennas (not permanently attached).
 * LPI requires permanently attached antennas on the 6 GHz radio (47 CFR 15.407(a)(10)).
 */
function hasRemovable6GHzAntennas(entry) {
  const conn = String((entry && entry.antenna_connectors) || '');
  if (!conn.trim()) return false;
  // Explicit permanently attached / non-detachable 6 GHz (or tri-band that covers 6 GHz)
  if (/permanently attached\s+6\s*GHz|6\s*GHz[^.;]*permanently attached|permanently attached tri-?band|non-detachable[^.;]*6\s*GHz|6\s*GHz[^.;]*non-detachable/i.test(conn)) {
    return false;
  }
  // Named 6 GHz on RF connectors / pluggable ports
  if (/6\s*GHz/i.test(conn) && (/(?:RP-)?SMA|N-type|N-Type|DART|pluggable|connector|\d[\s-]*pin/i.test(conn))) {
    return true;
  }
  // External AP with RF connectors and no permanent-6GHz carve-out (e.g. outdoor N-type sets)
  const types = antennaTypes(entry && entry.antenna_type);
  if (types.includes('External') && /(?:RP-)?SMA|N-type|N-Type|DART/i.test(conn) && !/^None\b/i.test(conn.trim())) {
    return true;
  }
  return false;
}

/**
 * Status marker after pills (at most one), priority:
 * disabled > external antennas SP only > vendor conflict.
 */
function powerModeMarker(entry) {
  const notes = Array.isArray(entry && entry.regulatory_6ghz_notes) ? entry.regulatory_6ghz_notes : [];
  const us = usGrantClasses(entry);
  const noteText = notes.map(n => (n && n.note) || '').join('\n');

  if (!us.length && notes.length) {
    return {
      key: 'disabled',
      label: '6 GHz disabled in the US',
      style: 'danger',
      explanation: 'This model has no US 6 GHz equipment-class grant in the data; see the note for why.'
    };
  }

  const externalFromNote = /external[- ]antenna/i.test(noteText);
  if (entryIsSpOnly(entry) && (hasRemovable6GHzAntennas(entry) || externalFromNote)) {
    return {
      key: 'external_sp',
      label: 'External antennas: SP only',
      style: 'info',
      explanation: 'External-antenna variants are shown without LPI because FCC rules require a permanently attached integrated antenna for low-power indoor operation.'
    };
  }

  const vendorNotes = notes.filter(n => n && n.note && !isRegulatoryNoteSource(n.source_url));
  if (vendorNotes.length) {
    const vtext = vendorNotes.map(n => n.note).join('\n');
    if (/conflict|lists .+ as supporting|documentation|vendor|datasheet|Table \d/i.test(vtext)) {
      return {
        key: 'vendor',
        label: 'Vendor says otherwise',
        style: 'warning',
        explanation: 'A vendor document describes 6 GHz power modes differently from the FCC grant classes recorded here.'
      };
    }
  }
  return null;
}

function canadaRelListed(caItem) {
  if (!caItem || typeof caItem !== 'object') return false;
  const info = String(caItem.rel_6ghz_info || '');
  return !/^Not listed for 6 GHz in Canada \(ISED\)$/i.test(info.trim());
}

/** True when every Technology value is outside the RSS-248 LPI/SP/Subordinate/VLP set. */
function isedTechnologiesNonClassOnly(techs) {
  const list = Array.isArray(techs) ? techs.filter(Boolean) : [];
  return list.length > 0 && list.every(t => !ISED_TECH_TO_FCC[t]);
}

function canadaSummaryLine(caItem) {
  if (!caItem) return '';
  if (!canadaRelListed(caItem)) return 'Canada: not listed for 6 GHz (ISED)';
  const techs = Array.isArray(caItem.ised_technologies) ? caItem.ised_technologies.filter(Boolean) : [];
  if (isedTechnologiesNonClassOnly(techs)) {
    return 'Canada: 6 GHz certified (ISED); power class not stated';
  }
  return 'Canada: 6 GHz certified (ISED)';
}

/** Other APs that share this Canada IC ID (ISED types are per certification). */
function modelsSharingIcId(entry, caItem, catalog) {
  const ic = caItem && caItem.ic_id;
  if (!ic || !Array.isArray(catalog) || !entry) return [];
  return catalog.filter(a => {
    if (!a || a === entry) return false;
    if (a.vendor === entry.vendor && a.model === entry.model) return false;
    const caList = a.regulatory_6ghz && Array.isArray(a.regulatory_6ghz.ca)
      ? a.regulatory_6ghz.ca
      : [];
    return caList.some(c => c && c.ic_id === ic);
  });
}

/**
 * External-antenna / SP-only variants omit 6ID on the US side. When they share an IC
 * with an internal twin, do not attribute the certification's LPI Technology to them.
 */
function stripsSharedCertLpi(entry, caItem, catalog) {
  return modelsSharingIcId(entry, caItem, catalog).length > 0 && !entryHasClass(entry, '6ID');
}

/** ISED Technology values to show/compare for this model (may omit shared-cert LPI). */
function effectiveIsedTechnologies(entry, caItem, catalog) {
  const techs = Array.isArray(caItem && caItem.ised_technologies)
    ? caItem.ised_technologies.filter(Boolean)
    : [];
  if (!stripsSharedCertLpi(entry, caItem, catalog)) return techs.slice();
  return techs.filter(t => t !== 'Low-power indoor access point');
}

/** Sorted unique other model names that share this IC (for flyout copy). */
function sharedCertOtherModelNames(entry, caItem, catalog) {
  const own = entry && entry.model ? String(entry.model) : '';
  const seen = new Set();
  const out = [];
  modelsSharingIcId(entry, caItem, catalog).forEach(a => {
    const m = a && a.model ? String(a.model) : '';
    if (!m || m === own || seen.has(m)) return;
    seen.add(m);
    out.push(m);
  });
  return out.sort((a, b) => a.localeCompare(b));
}

function isedLpiSpSet(techs) {
  const s = new Set();
  const list = Array.isArray(techs) ? techs : [];
  if (list.includes('Low-power indoor access point')) s.add('6ID');
  if (list.includes('Standard-power access point')) s.add('6SD');
  return s;
}

function fccLpiSpSet(entry) {
  const fcc = new Set();
  usGrantClasses(entry).forEach(g => {
    (g.equipment_classes || []).forEach(c => {
      const u = String(c || '').toUpperCase();
      if (u === '6ID' || u === '6SD') fcc.add(u);
    });
  });
  return fcc;
}

/**
 * True for a real LPI/SP conflict with the FCC grant.
 * Ignores Subordinate and non-class labels. Quiet SP-only underrepresentation
 * (ISED has LPI, FCC has LPI+SP) is not flagged. Shared-cert external variants
 * omit certification LPI before comparing.
 */
function isedDiffersFromFcc(entry, caItem, catalog) {
  const raw = Array.isArray(caItem && caItem.ised_technologies)
    ? caItem.ised_technologies.filter(Boolean)
    : [];
  if (!raw.length) return false;
  if (isedTechnologiesNonClassOnly(raw)) return false;

  const techs = effectiveIsedTechnologies(entry, caItem, catalog);
  const ised = isedLpiSpSet(techs);
  if (stripsSharedCertLpi(entry, caItem, catalog) && ised.size === 0) return false;

  const fcc = fccLpiSpSet(entry);
  if (ised.size === fcc.size && [...ised].every(c => fcc.has(c))) return false;

  // Quiet underrepresentation: ISED ⊆ FCC and the only gap is SP.
  if (ised.size > 0 && [...ised].every(c => fcc.has(c))) {
    const missing = [...fcc].filter(c => !ised.has(c));
    if (missing.length === 1 && missing[0] === '6SD') return false;
  }
  return true;
}

/** CSV / compare plain text, e.g. "LPI; SP" or "Indoor SKU: LPI; SP | Outdoor SKU: SP". */
function formatPowerModesCsv(entry) {
  const marker = powerModeMarker(entry);
  if (marker && marker.key === 'disabled') return marker.label;
  const us = usGrantClasses(entry);
  if (!us.length) return '';
  const multi = us.length > 1;
  const parts = us.map(grant => {
    const modes = [];
    if (grantHasClass(grant, '6ID')) modes.push('LPI');
    if (grantHasClass(grant, '6SD')) modes.push('SP');
    if (grantHasClass(grant, '6PP')) modes.push('Subordinate');
    const body = modes.join('; ') || 'none';
    if (!multi) return body;
    const sku = powerModeSkuLabel(grant) || (grant.fcc_id || 'SKU');
    return `${sku}: ${body}`;
  });
  return parts.join(' | ');
}

/** Finder filter: 'any' | 'sp' | 'lpi_only'. */
function matchesPowerModeFilter(entry, filter) {
  if (!filter || filter === 'any') return true;
  const us = usGrantClasses(entry);
  if (!us.length) return false;
  const hasSp = entryHasClass(entry, '6SD');
  const hasLpi = entryHasClass(entry, '6ID');
  if (filter === 'sp') return hasSp;
  if (filter === 'lpi_only') return hasLpi && !hasSp;
  return true;
}


// min_poe_class -> 1 (802.3af), 2 (802.3at), 3 (802.3bt), 0 (none or not stated).
function poeLevel(value) {
  const match = String(value || "").match(/802\.3(af|at|bt)/i);
  if (!match) return 0;
  return { af: 1, at: 2, bt: 3 }[match[1].toLowerCase()];
}

// Fastest Ethernet speed in Gbps from ethernet_ports_speed, e.g.
// "1× 100M/1/2.5/5 GbE (RJ45, PoE in) + 1× 1 GbE" -> 5. Megabit-only lists -> 0.
function fastestPortGbps(value) {
  let best = 0;
  const pattern = /((?:[\d.]+M?\/)*[\d.]+)\s*GbE/g;
  let match;
  while ((match = pattern.exec(String(value || "")))) {
    match[1].split("/").forEach(token => {
      if (/M$/.test(token)) return;
      const gbps = parseFloat(token);
      if (Number.isFinite(gbps)) best = Math.max(best, gbps);
    });
  }
  return best;
}

function normalizeForSlug(value) {
  if (!value) return "";
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ");
}

function safeUrl(value, options = {}) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const allowRelative = options.allowRelative === true;
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw);
  if (!hasScheme) {
    if (!allowRelative || raw.startsWith("//") || raw.includes("\\")) return "";
    return raw;
  }
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch (err) {
    return "";
  }
}

/** sessionStorage key for Browse/Finder → Detail Back (filters stay on the list URL). */
const DETAIL_BACK_STORAGE_KEY = "apComparison.detailBack";

/** Allowed same-origin return targets for detail Back links (no open redirects). */
const SAFE_RETURN_PAGES = new Set([
  "index.html",
  "finder.html",
  "compare.html",
  "submit.html",
  "edit.html"
]);

/**
 * Validate a relative return path used across Browse/Finder → Detail → Back.
 * Accepts only known HTML pages with a safe query string; rejects schemes,
 * protocol-relative URLs, path traversal, and fragments.
 */
function safeReturnPath(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.includes("\\") || raw.includes("//") || raw.includes("..")) return "";
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("/") || raw.includes("#")) return "";
  const match = raw.match(/^(index|finder|compare|submit|edit)\.html(\?[^#]*)?$/i);
  if (!match) return "";
  const page = `${match[1].toLowerCase()}.html`;
  if (!SAFE_RETURN_PAGES.has(page)) return "";
  const qs = match[2] || "";
  // Allow encoded and raw query characters used by Finder/Browse state.
  if (qs && !/^\?[a-zA-Z0-9._~&=%+\-|,/* ]*$/.test(qs)) return "";
  return page + qs;
}

/** Current list page as a validated relative return path (shareable filter URL). */
function currentListReturnPath() {
  if (typeof window === "undefined" || !window.location) return "";
  const file = String(window.location.pathname || "").split("/").pop() || "index.html";
  const page = /\.html$/i.test(file) ? file.toLowerCase() : "index.html";
  const qs = window.location.search || "";
  return safeReturnPath(page + qs);
}

/** Stash a validated list path so Detail Back can restore filters without a long URL. */
function saveDetailBackPath(path) {
  const safe = safeReturnPath(path);
  if (!safe) return;
  try {
    sessionStorage.setItem(DETAIL_BACK_STORAGE_KEY, safe);
  } catch (_) {
    /* private mode or quota: Back falls back to defaults */
  }
}

/** Read the stashed Detail Back path, or "" if missing/invalid. */
function readDetailBackPath() {
  try {
    return safeReturnPath(sessionStorage.getItem(DETAIL_BACK_STORAGE_KEY) || "");
  } catch (_) {
    return "";
  }
}

/** Short detail href: ap.html?id=… only (filters live on the list URL / session back). */
function buildApDetailHref(slug) {
  const params = new URLSearchParams();
  params.set("id", String(slug || ""));
  return `ap.html?${params.toString()}`;
}

/** Save list return path, then return a short detail href. */
function rememberListAndBuildDetailHref(slug, returnPath) {
  saveDetailBackPath(returnPath || currentListReturnPath());
  return buildApDetailHref(slug);
}

function antennaTypes(value) {
  const items = Array.isArray(value) ? value : (value == null || value === "" ? [] : [value]);
  const found = [];
  items.forEach(item => {
    if (item == null) return;
    const text = String(item).trim();
    if (!text) return;
    const exact = ANTENNA_TYPES.find(type => type.toLowerCase() === text.toLowerCase());
    if (exact) {
      found.push(exact);
      return;
    }
    const lower = text.toLowerCase();
    if (lower.includes("omnidirectional") || lower.includes("omni-directional")) {
      found.push("Internal");
    } else if (lower.includes("directional")) {
      found.push("Directional");
    } else if (lower.includes("external") || lower.includes("connector")) {
      found.push("External");
    } else if (lower.includes("internal") || lower.includes("omni")) {
      found.push("Internal");
    }
  });
  return [...new Set(found)];
}

function formatAntennaType(value) {
  const types = antennaTypes(value);
  if (types.length) return types.join(" / ");
  if (Array.isArray(value)) return value.map(item => String(item)).join(" / ");
  return value == null ? "" : String(value);
}

function antennaMatches(value, selected) {
  if (!selected) return true;
  const wanted = String(selected).toLowerCase();
  return antennaTypes(value).some(type => type.toLowerCase() === wanted);
}

function antennaMatchesAny(value, selectedSet) {
  if (!selectedSet || selectedSet.size === 0) return true;
  return antennaTypes(value).some(type => selectedSet.has(type));
}

function flatBandParts(obj, kind) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  if (Object.values(obj).some(item => item && typeof item === "object")) return null;
  const parts = [];
  const used = new Set();
  BAND_GROUPS.forEach(group => {
    const key = group.keys.find(candidate => Object.prototype.hasOwnProperty.call(obj, candidate));
    if (!key) return;
    used.add(key);
    const suffix = kind === "gain" ? " dBi" : "";
    parts.push({
      label: kind === "gain" ? group.gain : group.beam,
      text: `${kind === "gain" ? group.gain : group.beam}: ${obj[key]}${suffix}`
    });
  });
  Object.keys(obj).forEach(key => {
    if (used.has(key) || BAND_GROUPS.some(group => group.keys.includes(key))) return;
    const suffix = kind === "gain" ? " dBi" : "";
    parts.push({ label: key, text: `${key}: ${obj[key]}${suffix}` });
  });
  return parts;
}

function beamModeLabel(name) {
  const known = {
    wide: "Wide",
    narrow_boresight: "Narrow boresight",
    front_and_back: "Front and back"
  };
  if (Object.prototype.hasOwnProperty.call(known, name)) return known[name];
  return String(name).replace(/[_]+/g, " ").replace(/\b[a-z]/g, character => character.toUpperCase());
}

function formatBandObject(obj, kind) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return "";
  const flat = flatBandParts(obj, kind);
  if (flat) return flat.map(part => part.text).join(", ");
  if (Object.values(obj).some(item => item && typeof item === "object")) {
    return Object.entries(obj).map(([name, bands]) => {
      const inner = formatBandObject(bands, kind);
      const label = kind === "beam" ? beamModeLabel(name) : name;
      return inner ? `${label}: ${inner}` : "";
    }).filter(Boolean).join("; ");
  }
  return "";
}

function beamwidthModeRows(beamwidth) {
  if (!beamwidth || typeof beamwidth !== "object" || Array.isArray(beamwidth)) return [];
  const values = Object.values(beamwidth);
  if (!values.length || !values.every(item => item && typeof item === "object" && !Array.isArray(item))) return [];
  return Object.entries(beamwidth).map(([name, bands]) => ({
    label: `${beamModeLabel(name)} beamwidth`,
    value: formatBandObject(bands, "beam")
  })).filter(row => row.value);
}

function formatModeRows(modes) {
  if (!Array.isArray(modes)) return [];
  const rows = [];
  modes.forEach(mode => {
    if (!mode || typeof mode !== "object") return;
    const name = mode.mode || "Mode";
    if (mode.antenna_gain_dbi) {
      rows.push({
        label: `${name} gain`,
        value: formatBandObject(mode.antenna_gain_dbi, "gain")
      });
    }
    if (mode.beamwidth) {
      rows.push({
        label: `${name} beamwidth`,
        value: formatBandObject(mode.beamwidth, "beam")
      });
    }
  });
  return rows.filter(row => row.value);
}

/**
 * Link to the AntennaComparison Finder with this AP pre-selected.
 * The ap_id must match the antenna-compatibility export
 * (makeApId in .github/scripts/lib/ap-rf-common.js): "<vendor>:<model>",
 * each lowercased, spaces to "-", other punctuation dropped.
 * test-antenna-finder-link.js keeps the two in step.
 */
const ANTENNA_FINDER_URL = "https://antennacomparison.com/finder.html";

function antennaCompatIdPart(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

function antennaCompatApId(vendor, model) {
  return `${antennaCompatIdPart(vendor)}:${antennaCompatIdPart(model)}`;
}

/** Finder URL for APs that take external antennas; "" for internal-only APs. */
function antennaFinderHref(entry) {
  if (!entry || !antennaTypes(entry.antenna_type).includes("External")) return "";
  const params = new URLSearchParams();
  params.set("ap", antennaCompatApId(entry.vendor, entry.model));
  // #results lands on the results, past the AP picker the user already answered.
  return `${ANTENNA_FINDER_URL}?${params.toString()}#results`;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    slugify,
    apSlug,
    wifiGeneration,
    poeLevel,
    fastestPortGbps,
    has6GHz,
    REGULATORY_6GHZ_CLASS_LABELS,
    regulatory6GHzClassLabel,
    formatRegulatory6GHzClasses,
    formatRegulatory6GHzClassCodes,
    ISED_TECH_TO_FCC,
    isRegulatoryNoteSource,
    usGrantClasses,
    grantHasClass,
    entryHasClass,
    powerModeSkuLabel,
    entryIsSpOnly,
    hasRemovable6GHzAntennas,
    powerModeMarker,
    canadaRelListed,
    isedTechnologiesNonClassOnly,
    canadaSummaryLine,
    modelsSharingIcId,
    stripsSharedCertLpi,
    effectiveIsedTechnologies,
    sharedCertOtherModelNames,
    isedLpiSpSet,
    fccLpiSpSet,
    isedDiffersFromFcc,
    formatPowerModesCsv,
    matchesPowerModeFilter,
    normalizeForSlug,
    safeUrl,
    DETAIL_BACK_STORAGE_KEY,
    SAFE_RETURN_PAGES,
    safeReturnPath,
    currentListReturnPath,
    saveDetailBackPath,
    readDetailBackPath,
    buildApDetailHref,
    rememberListAndBuildDetailHref,
    antennaTypes,
    formatAntennaType,
    antennaMatches,
    antennaMatchesAny,
    formatBandObject,
    beamwidthModeRows,
    formatModeRows,
    ANTENNA_FINDER_URL,
    antennaCompatApId,
    antennaFinderHref
  };
}
