'use strict';
// Field lists from AP_TEMPLATE_GUIDE.md, shared by validate-data.js and validate-site.js.

// Required on every AP entry: non-empty strings, plus the two arrays below.
const REQUIRED_STRINGS = [
  'vendor', 'model', 'wifi_gen_radios', 'spatial_streams', 'min_poe_class', 'recommended_poe',
  'behavior_min_power', 'ethernet_ports_speed', 'form_factor', 'datasheet_url', 'dimensions', 'weight',
  'antenna_connectors', 'operating_temp_range', 'msrp'
];
const REQUIRED_ARRAYS = ['antenna_type', 'radios_iot_features'];
const REQUIRED_FIELDS = [...REQUIRED_STRINGS, ...REQUIRED_ARRAYS];

// Optional fields, omitted when they do not apply.
const OPTIONAL_STRINGS = [
  'image_url', 'operating_humidity', 'ingress_protection', 'hazloc_certification',
  'environmental_certifications_source', 'in_box_source', 'in_box_condition',
  'end_of_sale_announcement_date', 'end_of_sale_date', 'end_of_support_date', 'end_of_sale_url',
  'manufacturer_suggested_replacement'
];
const OPTIONAL_OTHER = [
  'hardened', 'antenna_gain_dbi', 'beamwidth', 'antenna_modes', 'environmental_certifications',
  'supplemental_sources', 'in_box', 'regulatory_6ghz', 'regulatory_6ghz_notes'
];
const OPTIONAL_FIELDS = [...OPTIONAL_STRINGS, ...OPTIONAL_OTHER];

// mounts.json mount_type values.
const MOUNT_TYPES = [
  'ceiling_tbar', 'hard_ceiling', 'wall', 'pole', 'desk', 'strand', 'din_rail', 'beam', 'threaded_rod',
  'articulating', 'enclosure', 'adapter'
];

module.exports = { REQUIRED_STRINGS, REQUIRED_ARRAYS, REQUIRED_FIELDS, OPTIONAL_STRINGS, OPTIONAL_OTHER, OPTIONAL_FIELDS, MOUNT_TYPES };
