'use strict';
// URLs: vendor-hosted, no staging hosts, no tracking parameters.
const VENDOR_DOMAINS = [
  'al-enterprise.com', 'alliedtelesis.com', 'arista.com', 'arubanetworks.com', 'hpe.com', 'cambiumnetworks.com',
  'cisco.com', 'meraki.com', 'extremenetworks.com', 'extr-p-001.sitecorecontenthub.cloud', 'fortinet.com',
  'juniper.net', 'mist.com', 'linksys.com', 'meter.com', 'ruckuswireless.com', 'ruckusnetworks.com',
  'commscope.com', 'vistancenetworks.com', 'tp-link.com', 'omadanetworks.com', 'ui.com'
];
// Regulator hosts allowed only on regulatory_6ghz grant_url / rel_url fields.
const REGULATOR_DOMAINS = [
  'fcc.gov', 'apps.fcc.gov', 'ic.gc.ca', 'canada.ca', 'ised-isde.canada.ca',
  // eCFR citations in regulatory_6ghz_notes (e.g. 47 CFR 15.407 antenna rule)
  'ecfr.gov'
];
const STAGING_HOST = /(^|[.-])(sandbox\w*|staging|stage|dev|test|qa|uat|preview|preprod)([.-]|$)/i;
const TRACKING_PARAM = /^(utm_\w+|trk|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|_hsenc|_hsmi|srsltid|igshid)$/i;
function urlProblems(value, options = {}) {
  let url;
  try { url = new URL(value); } catch (e) { return ['is not a valid URL']; }
  const problems = [];
  if (url.protocol !== 'https:') problems.push('must use https');
  const host = url.hostname.toLowerCase();
  const allowRegulator = options.allowRegulator === true;
  const allowed = allowRegulator ? [...VENDOR_DOMAINS, ...REGULATOR_DOMAINS] : VENDOR_DOMAINS;
  if (STAGING_HOST.test(host)) problems.push(`points to a staging host (${host})`);
  else if (!allowed.some(d => host === d || host.endsWith(`.${d}`))) {
    problems.push(`host ${host} is not a known vendor domain (add it to VENDOR_DOMAINS in .github/scripts/lib/url-rules.js only if the vendor hosts it)`);
  }
  const tracking = [...url.searchParams.keys()].filter(k => TRACKING_PARAM.test(k));
  if (tracking.length) problems.push(`has tracking parameters (${tracking.join(', ')})`);
  return problems;
}
module.exports = { VENDOR_DOMAINS, REGULATOR_DOMAINS, urlProblems };
