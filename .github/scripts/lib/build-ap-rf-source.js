#!/usr/bin/env node
'use strict';

/**
 * Curated RF interface authoring for external-capable APs.
 * Facts are transcribed conservatively from reviewed catalog connector text + datasheet URLs.
 * Gender and other unsourced mating details stay null and are listed under completeness.missing.
 * Completeness flips to complete only when every hard field is evidenced from manufacturer docs.
 * Do not use this module for runtime free-text parsing of antenna_connectors.
 */

const {
  AP_DATA_PATH,
  SOURCE_PATH,
  loadJson,
  writeJson,
  makeApId,
  isExternalCapable,
  bandsFromWifiGen,
  finalizeProfile
} = require('./ap-rf-common');

function connector(family, extras = {}) {
  return {
    family,
    variant: extras.variant == null ? null : extras.variant,
    gender: extras.gender == null ? null : extras.gender,
    orientation: extras.orientation == null ? null : extras.orientation
  };
}

function pathGroup(path_group_id, count, bands, interchangeable = true) {
  return {
    path_group_id,
    count,
    bands: bands == null ? [] : bands,
    interchangeable
  };
}

function iface(spec) {
  return {
    interface_id: spec.interface_id,
    purpose: spec.purpose || 'client_radio',
    requirement: spec.requirement || 'required',
    attachment: spec.attachment || 'bulkhead',
    connector: connector(spec.family, {
      variant: spec.variant,
      gender: spec.gender,
      orientation: spec.orientation
    }),
    connector_count: spec.connector_count,
    rf_path_count: spec.rf_path_count,
    path_groups: spec.path_groups || [],
    included_accessory_ids: spec.included_accessory_ids || [],
    capabilities: spec.capabilities || [],
    restrictions: spec.restrictions || [],
    source_ids: spec.source_ids || []
  };
}

function config(spec) {
  return {
    configuration_id: spec.configuration_id || 'default',
    label: spec.label || 'Default operation',
    is_default: spec.is_default !== false,
    active_bands: spec.active_bands || [],
    integrated_antenna_groups: spec.integrated_antenna_groups || [],
    external_interfaces: spec.external_interfaces || []
  };
}

function sourceFromAp(ap, suffix = 'datasheet') {
  const id = `${makeApId(ap.vendor, ap.model).replace(':', '-')}-${suffix}`;
  return {
    source_id: id,
    url: ap.datasheet_url || null,
    title: `${ap.vendor} ${ap.model} datasheet`,
    document_revision: null,
    locator: null
  };
}

function baseProfile(ap, overrides) {
  const ap_id = makeApId(ap.vendor, ap.model);
  const supported_bands = bandsFromWifiGen(ap.wifi_gen_radios);
  const rf_sources = [sourceFromAp(ap), ...(overrides.extra_sources || [])];
  return finalizeProfile({
    ap_id,
    hardware_profile_id: overrides.hardware_profile_id || ap_id,
    vendor: ap.vendor,
    model: ap.model,
    display_name: `${ap.vendor} ${ap.model}`,
    status: 'active',
    supported_bands,
    antenna_architecture: overrides.antenna_architecture,
    antenna_configurations: overrides.antenna_configurations,
    rf_sources,
    catalog_refs: {
      vendor: ap.vendor,
      model: ap.model,
      antenna_type: ap.antenna_type,
      antenna_connectors: ap.antenna_connectors,
      datasheet_url: ap.datasheet_url || null
    },
    notes: overrides.notes || null
  });
}

function defaultSourceIds(ap) {
  return [sourceFromAp(ap).source_id];
}

// Arista's Antenna Selection Guide lists which antennas each AP supports.
// It is the evidence for the Arista per-path band requirements below.
const ARISTA_ANTENNA_GUIDE = {
  source_id: 'arista-antenna-selection-guide',
  url: 'https://www.arista.com/assets/data/pdf/Datasheets/Antenna-Selection-Guide.pdf',
  title: 'Arista Antenna Selection Guide',
  document_revision: 'June 17, 2026',
  locator: null
};

function findAp(aps, vendor, model) {
  const hit = aps.find(ap => ap.vendor === vendor && ap.model === model);
  if (!hit) throw new Error(`Missing AP in catalog: ${vendor} ${model}`);
  return hit;
}

function buildProfiles(aps) {
  const profiles = [];

  // --- Allied Telesis ---
  {
    const ap = findAp(aps, 'Allied Telesis', 'TQ6702e GEN2');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 8,
              rf_path_count: 8,
              path_groups: [
                pathGroup('five-ghz', 4, ['5']),
                pathGroup('dual-band', 4, ['2.4', '5'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'User guide: N-type female Wi-Fi ports.'
    }));
  }

  // --- Arista ---
  {
    const ap = findAp(aps, 'Arista', 'C-460E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [pathGroup('tri-band', 6, ['2.4', '5', '6'])],
              source_ids: [...defaultSourceIds(ap), ARISTA_ANTENNA_GUIDE.source_id]
            })
          ]
        })
      ],
      extra_sources: [ARISTA_ANTENNA_GUIDE],
      notes: 'Datasheet: 6 RP-SMA connectors for 4x4 2.4/5/6 GHz plus a 2x2 tri-band scan radio. ' +
        'The Antenna Selection Guide lists only 6-lead tri-band antennas for the C-460E, so every path ' +
        'is treated as needing 2.4/5/6 GHz. The per-connector map itself is not published.'
    }));
  }
  {
    const ap = findAp(aps, 'Arista', 'O-405E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('tri-band', 4, ['2.4', '5', '6'])],
              source_ids: [...defaultSourceIds(ap), ARISTA_ANTENNA_GUIDE.source_id]
            })
          ]
        })
      ],
      extra_sources: [ARISTA_ANTENNA_GUIDE],
      notes: 'Datasheet: 4 N-type connectors for 2x2 2.4/5/6 GHz radios. The Antenna Selection Guide ' +
        'lists only 4-lead tri-band antennas for the O-405E, so every path is treated as needing ' +
        '2.4/5/6 GHz. The per-connector map itself is not published.'
    }));
  }
  {
    const ap = findAp(aps, 'Arista', 'O-435E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [pathGroup('tri-band', 6, ['2.4', '5', '6'])],
              source_ids: [...defaultSourceIds(ap), ARISTA_ANTENNA_GUIDE.source_id]
            })
          ]
        })
      ],
      extra_sources: [ARISTA_ANTENNA_GUIDE],
      notes: 'Datasheet: 6 N-type connectors for 2x2 2.4/5/6 GHz access radios plus a 2x2 tri-band ' +
        'multi-function radio. The Antenna Selection Guide lists only 6-lead tri-band antennas for the ' +
        'O-435E, so every path is treated as needing 2.4/5/6 GHz. The per-connector map is not published.'
    }));
  }

  // --- Aruba ---
  {
    const ap = findAp(aps, 'Aruba', 'AP-504');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'female',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-514');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'female',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('shared-dual-band', 4, ['2.4', '5'], true)
              ],
              source_ids: defaultSourceIds(ap),
              restrictions: [
                {
                  code: 'shared_paths_partial_radio_use',
                  severity: 'info',
                  value: '2.4 GHz radio uses 2 of the 4 shared paths',
                  source_id: defaultSourceIds(ap)[0]
                }
              ]
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-518');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'female',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('two-four', 2, ['2.4']),
                pathGroup('five', 4, ['5'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-574');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('two-four', 2, ['2.4']),
                pathGroup('five', 4, ['5'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-584');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'iot-n',
              purpose: 'iot',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'n',
              gender: 'female',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-734');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'female',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('six', 2, ['6'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-754');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'female',
              connector_count: 8,
              rf_path_count: 8,
              path_groups: [
                pathGroup('dual-band', 4, ['2.4', '5']),
                pathGroup('six', 4, ['6'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Aruba', 'AP-764');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'female',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('six', 2, ['6'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'iot-rpsma',
              purpose: 'iot',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'rp-sma',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('ble-zigbee', 2, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'gnss-rpsma',
              purpose: 'gnss',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'rp-sma',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('gnss', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }

  // --- Cambium ---
  {
    const ap = findAp(aps, 'Cambium', 'XE3-4TN');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('five-six', 4, ['5', '6']),
                pathGroup('dual-band', 2, ['2.4', '5'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'gps-sma',
              purpose: 'gnss',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'sma',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('gps', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }

  // --- Cisco / Meraki twins helper ---
  function pushCiscoTwin(vendor, model, architecture, configurations, hardwareId, notes) {
    const ap = findAp(aps, vendor, model);
    profiles.push(baseProfile(ap, {
      hardware_profile_id: hardwareId || makeApId('Cisco', model),
      antenna_architecture: architecture,
      antenna_configurations: configurations(ap),
      notes: notes || null
    }));
  }

  // CW9174E
  const cw9174eConfigs = ap => [
    config({
      active_bands: ['2.4', '5', '6'],
      external_interfaces: [
        iface({
          interface_id: 'dart-8',
          attachment: 'proprietary_multiport',
          family: 'dart',
          variant: 'dart-8',
          connector_count: 1,
          rf_path_count: 8,
          path_groups: [
            pathGroup('six', 4, ['6']),
            pathGroup('dual-band', 4, ['2.4', '5'])
          ],
          source_ids: defaultSourceIds(ap),
          capabilities: ['self_identifying']
        })
      ]
    })
  ];
  pushCiscoTwin('Cisco', 'CW9174E', 'external_only', cw9174eConfigs, 'cisco:cw9174e',
    'DART-8 multiport; CW9174 Deployment Guide: ports A-D 6 GHz, E-H 2.4/5.');
  pushCiscoTwin('Cisco Meraki', 'CW9174E', 'external_only', cw9174eConfigs, 'cisco:cw9174e',
    'Hardware twin of Cisco CW9174E; distinct ap_id and claim provenance.');

  // CW9177E
  const cw9177eConfigs = ap => [
    config({
      configuration_id: 'default',
      label: 'Default tri-band',
      active_bands: ['2.4', '5', '6'],
      external_interfaces: [
        iface({
          interface_id: 'wifi-n',
          family: 'n',
          gender: 'female',
          connector_count: 8,
          rf_path_count: 8,
          path_groups: [
            pathGroup('dual-band', 4, ['2.4', '5']),
            pathGroup('six-or-high-five', 4, ['6'])
          ],
          source_ids: defaultSourceIds(ap),
          restrictions: [
            {
              code: 'mode_dependent_bands',
              severity: 'warning',
              value: 'Upper 4 paths may carry 5 GHz high band in dual-5 GHz mode',
              source_id: defaultSourceIds(ap)[0]
            }
          ]
        }),
        iface({
          interface_id: 'gnss-sma',
          purpose: 'gnss',
          requirement: 'not_part_of_wifi_antenna_solution',
          family: 'sma',
          gender: 'female',
          connector_count: 1,
          rf_path_count: 1,
          path_groups: [pathGroup('gnss', 1, [])],
          source_ids: defaultSourceIds(ap)
        })
      ]
    })
  ];
  pushCiscoTwin('Cisco', 'CW9177E', 'external_only', cw9177eConfigs, 'cisco:cw9177e');
  pushCiscoTwin('Cisco Meraki', 'CW9177E', 'external_only', cw9177eConfigs, 'cisco:cw9177e');

  // CW9179F — external ports only in front-and-back mode
  const cw9179fConfigs = ap => [
    config({
      configuration_id: 'front-and-back',
      label: 'Front-and-back mode (rear N-type active)',
      is_default: true,
      active_bands: ['2.4', '5', '6'],
      external_interfaces: [
        iface({
          interface_id: 'rear-n',
          family: 'n',
          gender: 'female',
          connector_count: 4,
          rf_path_count: 4,
          path_groups: [
            pathGroup('two-four-and-five-lower', 4, ['2.4', '5-lower'])
          ],
          source_ids: defaultSourceIds(ap),
          capabilities: ['sia'],
          restrictions: [
            {
              code: 'sia_capable_port_position',
              severity: 'info',
              value: 'Left-most rear port is SIA-capable',
              source_id: defaultSourceIds(ap)[0]
            },
            {
              code: 'mode_specific_external_ports',
              severity: 'warning',
              value: 'External ports used for 2.4 GHz and 5 GHz low band in front-and-back mode',
              source_id: defaultSourceIds(ap)[0]
            }
          ]
        })
      ]
    })
  ];
  pushCiscoTwin('Cisco', 'CW9179F', 'selectable', cw9179fConfigs, 'cisco:cw9179f',
    'Directional + external; authored for front-and-back external mode only.');
  pushCiscoTwin('Cisco Meraki', 'CW9179F', 'selectable', cw9179fConfigs, 'cisco:cw9179f');

  // CW9163E
  const cw9163eConfigs = ap => [
    config({
      active_bands: ['2.4', '5', '6'],
      external_interfaces: [
        iface({
          interface_id: 'wifi-n',
          family: 'n',
          gender: 'female',
          connector_count: 4,
          rf_path_count: 4,
          path_groups: [
            pathGroup('dual-band', 2, ['2.4', '5']),
            pathGroup('six', 2, ['6'])
          ],
          source_ids: defaultSourceIds(ap)
        }),
        iface({
          interface_id: 'gnss-sma',
          purpose: 'gnss',
          requirement: 'not_part_of_wifi_antenna_solution',
          family: 'sma',
          gender: 'female',
          connector_count: 1,
          rf_path_count: 1,
          path_groups: [pathGroup('gnss', 1, [])],
          source_ids: defaultSourceIds(ap)
        })
      ]
    })
  ];
  pushCiscoTwin('Cisco', 'CW9163E', 'external_only', cw9163eConfigs, 'cisco:cw9163e',
    'Path groups from CW9163E installation guide port markings (ANT C/D 2.4&5, ANT A/B 6 GHz).');
  pushCiscoTwin('Cisco Meraki', 'CW9163E', 'external_only', cw9163eConfigs, 'cisco:cw9163e');

  // Cisco-only
  {
    const ap = findAp(aps, 'Cisco', 'IW9167E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 8,
              rf_path_count: 8,
              path_groups: [
                pathGroup('dual-band', 4, ['2.4', '5']),
                pathGroup('five-six', 4, ['5', '6'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'gnss-tnc',
              purpose: 'gnss',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'tnc',
              gender: 'female',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('gnss', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'HIG: N-type female Wi-Fi ports 1-4 dual-band, ports 5-8 5/6; TNC female GNSS.'
    }));
  }
  {
    const ap = findAp(aps, 'Cisco', '9115AXE');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rptnc',
              family: 'rp-tnc',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Cisco', '9120AXE');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          configuration_id: 'rp-tnc',
          label: 'Conventional RP-TNC ports',
          is_default: true,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rptnc',
              family: 'rp-tnc',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        }),
        config({
          configuration_id: 'dart-4',
          label: 'Optional DART-4 Smart Antenna connector',
          is_default: false,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'dart-4',
              attachment: 'proprietary_multiport',
              family: 'dart',
              variant: 'dart-4',
              connector_count: 1,
              rf_path_count: 4,
              path_groups: [
                pathGroup('slot0-flexible', 4, ['2.4', '5'])
              ],
              source_ids: defaultSourceIds(ap),
              capabilities: ['self_identifying']
            })
          ]
        })
      ],
      notes: 'Two mutually exclusive interface options modeled as configurations; confirm active config before matching. DART-4 serves Slot 0 (flexible dual-band). RP-TNC gender not stated in GSG.'
    }));
  }
  {
    const ap = findAp(aps, 'Cisco', '9130AXE');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'dart-8',
              attachment: 'proprietary_multiport',
              family: 'dart',
              variant: 'dart-8',
              connector_count: 1,
              rf_path_count: 8,
              path_groups: [
                pathGroup('dual-band', 4, ['2.4', '5']),
                pathGroup('five-secondary', 4, ['5'])
              ],
              source_ids: defaultSourceIds(ap),
              capabilities: ['self_identifying']
            })
          ]
        })
      ],
      notes: 'DART-8; Deployment Guide: A-D dual-band, E-H secondary 5 GHz.'
    }));
  }

  // Meraki-only (non-twin external)
  {
    const ap = findAp(aps, 'Cisco Meraki', 'MR46E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rptnc',
              family: 'rp-tnc',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('client-dual-band', 4, ['2.4', '5']),
                pathGroup('scan', 1, ['2.4', '5']),
                pathGroup('ble', 1, ['2.4'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Meraki antenna FAQ: 4 client + scan + BLE on six RP-TNC; AP connector gender not stated.'
    }));
  }
  {
    const ap = findAp(aps, 'Cisco Meraki', 'MR76');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Install guide: four external N-type female dual-band antenna connectors.'
    }));
  }

  // --- Extreme ---
  {
    const ap = findAp(aps, 'Extreme', 'AP5022FX');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'breakout',
              attachment: 'breakout',
              family: 'vendor-proprietary',
              variant: 'acc-cbl-brkout-12rpsma',
              connector_count: 1,
              rf_path_count: 12,
              path_groups: [
                pathGroup('dual-band', 4, ['2.4', '5']),
                pathGroup('six', 4, ['6']),
                pathGroup('mode-only', 4, [])
              ],
              included_accessory_ids: ['extreme:acc-cbl-brkout-12rpsma'],
              source_ids: defaultSourceIds(ap),
              restrictions: [
                {
                  code: 'included_breakout_required',
                  severity: 'warning',
                  value: 'Included ACC-CBL-BRKOUT-12RPSMA presents 12× RP-SMA endpoints',
                  source_id: defaultSourceIds(ap)[0]
                },
                {
                  code: 'mode_only_paths',
                  severity: 'info',
                  value: '4 paths used only in dual-5/dual-6 GHz modes',
                  source_id: defaultSourceIds(ap)[0]
                }
              ]
            }),
            iface({
              interface_id: 'iot',
              purpose: 'iot',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'vendor-proprietary',
              variant: 'iot-antenna-port',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('iot', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Breakout topology; matching must use included accessory endpoints, not the chassis breakout alone.'
    }));
  }
  {
    const ap = findAp(aps, 'Extreme', 'AP4020X');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'simultaneous',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          integrated_antenna_groups: [
            {
              group_id: 'permanent-6ghz',
              count: 2,
              bands: ['6'],
              removable: false
            }
          ],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('iot-or-five', 1, ['2.4', '5']),
                pathGroup('five', 1, ['5'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'External ports operate with permanently attached 6 GHz antennas simultaneously; IoT/5 GHz role on one path needs review.'
    }));
  }
  {
    const ap = findAp(aps, 'Extreme', 'AP4020FX');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('six', 2, ['6']),
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('iot-or-five', 1, ['2.4', '5']),
                pathGroup('five', 1, ['5'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Extreme', 'AP3000X');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'simultaneous',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          integrated_antenna_groups: [
            {
              group_id: 'permanent-6ghz',
              count: 2,
              bands: ['6'],
              removable: false
            }
          ],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Extreme', 'AP410e');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('r1-r2-shared', 4, ['2.4', '5']),
                pathGroup('r3', 2, ['5'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'ble-rpsma',
              purpose: 'iot',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'rp-sma',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Extreme WiFi6 Antennas Guide: R1/R2 on sockets 1-4, R3 on 5-6; BLE separate. RP-SMA genders not stated.'
    }));
  }
  {
    const ap = findAp(aps, 'Extreme', 'AP4060X');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('five-six', 2, ['5', '6'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'ble-n',
              purpose: 'iot',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'n',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }

  // --- Fortinet ---
  {
    const ap = findAp(aps, 'Fortinet', 'FAP-222KL');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'lorawan-n',
              purpose: 'lorawan',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'n',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('lorawan', 1, [])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'lte-n',
              purpose: 'lte',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'n',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('lte', 1, [])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'gnss-n',
              purpose: 'gnss',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'n',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('gnss', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Fortinet', 'FAP-243K');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('six', 2, ['6'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'scan-rpsma',
              purpose: 'scan_radio',
              family: 'rp-sma',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('tri-band-scan', 2, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Fortinet', 'FAP-432G');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'wifi-scan-n',
              purpose: 'client_radio',
              family: 'n',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('tri-band-plus-scan', 4, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap),
              restrictions: [
                {
                  code: 'combined_client_and_scan',
                  severity: 'warning',
                  value: 'Paths described as tri-band Wi-Fi + scanning; role split needs review',
                  source_id: defaultSourceIds(ap)[0]
                }
              ]
            }),
            iface({
              interface_id: 'iot-n',
              purpose: 'iot',
              requirement: 'not_part_of_wifi_antenna_solution',
              family: 'n',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Fortinet', 'FAP-433G');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'simultaneous',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          integrated_antenna_groups: [
            {
              group_id: 'permanent-tri-band',
              count: 4,
              bands: ['2.4', '5', '6'],
              removable: false
            }
          ],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Fortinet', 'FAP-443K');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 8,
              rf_path_count: 8,
              path_groups: [
                pathGroup('dual-band', 4, ['2.4', '5']),
                pathGroup('six', 4, ['6'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'scan-rpsma',
              purpose: 'scan_radio',
              family: 'rp-sma',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('tri-band-scan', 2, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }

  // --- Juniper ---
  {
    const ap = findAp(aps, 'Juniper', 'AP27E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('dual-band', 2, ['2.4', '5']),
                pathGroup('six', 2, ['6'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Juniper', 'AP66E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ]
    }));
  }
  {
    const ap = findAp(aps, 'Juniper', 'AP36M');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'selectable',
      antenna_configurations: [
        config({
          configuration_id: 'integrated-directional',
          label: 'Internal directional antennas (default)',
          is_default: true,
          active_bands: ['2.4', '5', '6'],
          integrated_antenna_groups: [
            {
              group_id: 'internal-directional',
              count: null,
              bands: ['2.4', '5', '6'],
              removable: false
            }
          ],
          external_interfaces: []
        }),
        config({
          configuration_id: 'pluggable-blocks',
          label: 'Optional pluggable external antenna blocks',
          is_default: false,
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'dual-band-4pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '4-pin-2.4-5',
              connector_count: 1,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'six-6pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '6-pin-6',
              connector_count: 1,
              rf_path_count: 6,
              path_groups: [pathGroup('six', 6, ['6'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Pluggable pin blocks: 4-pin 2.4/5 and 6-pin 6 GHz (datasheet / Hubbell ATS-02624).'
    }));
  }
  {
    const ap = findAp(aps, 'Juniper', 'AP45E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'dual-band-4pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '4-pin-2.4-5',
              connector_count: 1,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'six-scan-6pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '6-pin-6-scan',
              connector_count: 1,
              rf_path_count: 6,
              path_groups: [
                pathGroup('six', 4, ['6']),
                pathGroup('scan', 2, ['2.4', '5', '6'])
              ],
              source_ids: defaultSourceIds(ap),
              restrictions: [
                {
                  code: 'combined_client_and_scan',
                  severity: 'warning',
                  value: '6-pin block described as 6 GHz + Scan',
                  source_id: defaultSourceIds(ap)[0]
                }
              ]
            })
          ]
        })
      ],
      notes: 'Proprietary pin blocks: 4-pin 2.4/5 and 6-pin 6+Scan (datasheet / AccelTex 10MPC).'
    }));
  }
  {
    const ap = findAp(aps, 'Juniper', 'AP47E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'tri-band-6pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '6-pin-2.4-5-6',
              connector_count: 1,
              rf_path_count: 6,
              path_groups: [pathGroup('tri-band', 6, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'six-scan-6pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '6-pin-6-scan',
              connector_count: 1,
              rf_path_count: 6,
              path_groups: [
                pathGroup('six', 4, ['6']),
                pathGroup('scan', 2, ['2.4', '5', '6'])
              ],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'five-4pin',
              attachment: 'proprietary_multiport',
              family: 'juniper-pin-block',
              variant: '4-pin-5',
              connector_count: 1,
              rf_path_count: 4,
              path_groups: [pathGroup('five', 4, ['5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Three proprietary pin blocks: 6MPC tri-band, 6MPC 6+Scan, 4-pin 5 GHz (JP AP47E guide).'
    }));
  }
  {
    const ap = findAp(aps, 'Juniper', 'AP32E');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              gender: 'male',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'scan-rpsma',
              purpose: 'scan_radio',
              family: 'rp-sma',
              gender: 'male',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('scan', 1, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Datasheet: Five RP-SMA male connectors (four Wi-Fi data, one sensor).'
    }));
  }

  // --- Linksys ---
  {
    const ap = findAp(aps, 'Linksys', 'WRT54G');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rptnc',
              family: 'rp-tnc',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('two-four', 2, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Legacy 802.11g dual RP-TNC; connector gender not stated in the linked datasheet.'
    }));
  }

  // --- Alcatel-Lucent ---
  {
    const ap = findAp(aps, 'Alcatel-Lucent', 'AP1572');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              gender: 'female',
              connector_count: 6,
              rf_path_count: 6,
              path_groups: [
                pathGroup('two-four', 2, ['2.4']),
                pathGroup('five', 2, ['5']),
                pathGroup('six-or-five', 2, ['6'])
              ],
              source_ids: defaultSourceIds(ap),
              restrictions: [
                {
                  code: 'mode_dependent_bands',
                  severity: 'warning',
                  value: 'Two paths may carry 6 GHz or 5 GHz depending on mode',
                  source_id: defaultSourceIds(ap)[0]
                }
              ]
            })
          ]
        })
      ]
    }));
  }

  // --- Ruckus ---
  {
    const ap = findAp(aps, 'Ruckus', 'T350se');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'selectable',
      antenna_configurations: [
        config({
          configuration_id: 'internal-sector',
          label: 'Internal 120° sector',
          is_default: true,
          active_bands: ['2.4', '5'],
          integrated_antenna_groups: [
            {
              group_id: 'internal-sector',
              count: null,
              bands: ['2.4', '5'],
              removable: false
            }
          ],
          external_interfaces: []
        }),
        config({
          configuration_id: 'external',
          label: 'Optional external antennas',
          is_default: false,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              requirement: 'required',
              family: 'n',
              gender: 'female',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Datasheet/QSG: internal 120 deg sector or external N-type female Wi-Fi ports (2).'
    }));
  }
  {
    const ap = findAp(aps, 'Ruckus', 'T750SE');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'selectable',
      antenna_configurations: [
        config({
          configuration_id: 'internal-sector',
          label: 'Internal 120° sector',
          is_default: true,
          active_bands: ['2.4', '5'],
          integrated_antenna_groups: [
            {
              group_id: 'internal-sector',
              count: null,
              bands: ['2.4', '5'],
              removable: false
            }
          ],
          external_interfaces: []
        }),
        config({
          configuration_id: 'external',
          label: 'Optional external antennas',
          is_default: false,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              requirement: 'required',
              family: 'n',
              gender: 'female',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Datasheet/QSG: internal 120 deg sector or external N-type female Wi-Fi ports (4).'
    }));
  }

  // --- Meter ---
  {
    const ap = findAp(aps, 'Meter', 'MW09');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-unknown',
              family: 'vendor-proprietary',
              variant: 'unpublished',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [
                pathGroup('two-four', 2, ['2.4']),
                pathGroup('five', 2, ['5'])
              ],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Connector family unpublished; consumers must return review_required.'
    }));
  }

  // --- Additions (November 2026 batch) ---
  // Helper for the profiles below: one external Wi-Fi interface, optional extra interfaces.
  const simpleExternal = (vendor, model, bands, ifaces, notes) => {
    const ap = findAp(aps, vendor, model);
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          active_bands: bands,
          external_interfaces: ifaces.map(spec => iface({ ...spec, source_ids: defaultSourceIds(ap) }))
        })
      ],
      notes
    }));
  };
  simpleExternal('Alcatel-Lucent', 'AP1542', ['2.4', '5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', gender: 'female', connector_count: 8, rf_path_count: 8,
      path_groups: [pathGroup('two-four-five', 4, ['2.4', '5']), pathGroup('five-six', 4, ['5', '6'])] }
  ], 'Datasheet: 8 RP-SMA female connectors, 4 for 2.4GHz and 5GHz and 4 for 5GHz and 6GHz.');
  simpleExternal('Alcatel-Lucent', 'AP1322', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', gender: 'female', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5']), pathGroup('five', 2, ['5'])] }
  ], 'Datasheet: 4 RP-SMA female connectors; ANT0-ANT1 dual band, ANT2-ANT3 5GHz.');
  simpleExternal('Alcatel-Lucent', 'AP1362', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', gender: 'female', connector_count: 6, rf_path_count: 6,
      path_groups: [pathGroup('five', 4, ['5']), pathGroup('two-four', 2, ['2.4'])] }
  ], 'Datasheet: 6 N-type female connectors; ANT0-ANT3 5 GHz, ANT4-ANT5 2.4 GHz; integrated 6KA lightning protection.');
  simpleExternal('Allied Telesis', 'TQ7403', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 2, rf_path_count: 2, path_groups: [] }
  ], 'Quick installation guide: two 2.4GHz/5GHz dual band external antennas ship in the box. Connector family and the total connector count are not stated (the optional TQ0301 patch uses four cables), so the count of 2 reflects the shipped antennas only; consumers must return review_required.');
  simpleExternal('Arista', 'C-230E', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 6, rf_path_count: 6, path_groups: [] }
  ], 'Datasheet: 6 RP-SMA external connectors (RPSMA female type). The per-connector band map is not published.');
  simpleExternal('Arista', 'O-235E', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 6, rf_path_count: 6, path_groups: [] }
  ], 'Datasheet: 6 N-Type external connectors. The per-connector band map is not published.');
  simpleExternal('Cisco Meraki', 'MR86', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'Datasheet lists compatible antennas (MA-ANT-20/25/27, AIR-ANT2513P4M-N=) but not the connector family or count. connector_count 1 is a schema placeholder; consumers must return review_required.');
  simpleExternal('Extreme', 'AP305CX', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Datasheet: (4) external omnidirectional 2.4/5 GHz dual band antennas (RP SMA connectors).');
  simpleExternal('Extreme', 'AP310e', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 4, rf_path_count: 4, path_groups: [] },
    { interface_id: 'ble-rpsma', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'rp-sma',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Datasheet: (4) RP SMA connectors plus (1) RP SMA connector for BLE (BLE on certain SKUs). The per-connector band map is not published.');
  simpleExternal('Extreme', 'AP360e', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 5, rf_path_count: 5, path_groups: [] }
  ], 'Datasheet: (5) N-type connectors. The split between Wi-Fi and BLE ports and the band map are not published.');
  simpleExternal('Extreme', 'AP460e', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 8, rf_path_count: 8, path_groups: [] },
    { interface_id: 'ble-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Datasheet: 8 N-type connectors plus 1 N-type connector for BLE. The per-connector band map is not published.');
  simpleExternal('Extreme', 'AP510e', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 8, rf_path_count: 8, path_groups: [] },
    { interface_id: 'ble-rpsma', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'rp-sma',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Datasheet: 8 RP SMA connectors plus 1 RP SMA connector for BLE (BLE on certain SKUs). The per-connector band map is not published.');
  simpleExternal('Extreme', 'AP510CX', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 8, rf_path_count: 8,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5']), pathGroup('five', 4, ['5'])] }
  ], 'Datasheet: 4x 2.4 GHz/5 GHz RPSMA connectors and 4x 5 GHz RPSMA connectors.');
  simpleExternal('Fortinet', 'FAP-432FR', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 5, rf_path_count: 5,
      path_groups: [pathGroup('dual-band', 5, ['2.4', '5'])] },
    { interface_id: 'iot-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])] }
  ], 'QuickStart guide: 6x N-Type omni antennas ship (5x 2.4GHz/5.0GHz, 1x 2.4GHz). A1-A4 radiate Radio1/Radio2 at 2.4/5.0GHz; a scanning antenna and a BLE/Zigbee antenna are also labeled. The 5-port group includes the scanning port.');
  simpleExternal('Fortinet', 'FAP-233G', ['2.4', '5'], [
    { interface_id: 'wifi-sma', family: 'sma', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'QuickStart guide: 4 antennas ship, 2 detachable (2.4/5GHz dipoles, SMA) and 2 non-detachable (2.4/5/6GHz). Only the 2 detachable SMA ports are modeled.');
  simpleExternal('Fortinet', 'FAP-432F', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 6, rf_path_count: 6, path_groups: [] }
  ], 'QuickStart guide: 6x N-Type omni antennas ship (5x 2.4/5.0GHz, 1x 2.4GHz). The per-connector map, including which port carries BLE/ZigBee, is not published for this model.');
  simpleExternal('Fortinet', 'FAP-433F', ['2.4', '5'], [
    { interface_id: 'wifi-sma', family: 'sma', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'QuickStart guide lists external dipole antennas with SMA connectors but not the connector count. connector_count 1 is a schema placeholder; consumers must return review_required.');
  simpleExternal('Fortinet', 'FAP-U433F', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 10, rf_path_count: 10,
      path_groups: [pathGroup('dual-band', 6, ['2.4', '5']), pathGroup('five', 4, ['5'])] }
  ], 'QuickStart guide: the box includes 6 2.4/5.0 GHz antennas and 4 5.0 GHz antennas (dipole, RP SMA plug). The connector count is taken from the shipped antennas.');
  simpleExternal('Fortinet', 'FAP-U432F', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 11, rf_path_count: 11, path_groups: [] }
  ], 'QuickStart guide: supports 11 external 5dBi 2.4/5GHz dual band omni antennas; N-Type antenna connector. The box lists 2.4 GHz, 5 GHz, and dual band antennas without counts, so no band map is modeled.');
  simpleExternal('Ubiquiti', 'U7 Pro Outdoor', ['2.4', '5', '6'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'Tech specs list external omni antenna gains (2.4 and 5 GHz) but not the connector family or count. connector_count 1 is a schema placeholder; consumers must return review_required.');
  simpleExternal('Ubiquiti', 'U7 Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Tech specs: (2) external omni antennas and (2) RP-SMA connectors for external antenna; external omni gain is listed for 2.4 and 5 GHz.');
  simpleExternal('TP-Link Omada', 'EAP725-Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'Spec page lists external omnidirectional antenna gains but not the connector family or count. connector_count 1 is a schema placeholder; consumers must return review_required.');
  simpleExternal('TP-Link Omada', 'EAP668-Outdoor HD', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Spec page: 4x external dual-band omni antennas ship. Connector family not stated; consumers must return review_required.');
  simpleExternal('TP-Link Omada', 'EAP625-Outdoor HD', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Spec page: 2x external dual-band omni antennas, detachable. Connector family not stated; consumers must return review_required.');
  simpleExternal('TP-Link Omada', 'EAP603-Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'Spec page lists external omnidirectional antenna gains (2 per band) but not the connector family or count. connector_count 1 is a schema placeholder; consumers must return review_required.');

  simpleExternal('TP-Link Omada', 'EAP775-Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Datasheet: 2x external omnidirectional antennas per band on 2.4 and 5 GHz (2 antennas ship); 6 GHz uses internal antennas only. Connector family not stated; consumers must return review_required.');
  simpleExternal('Ubiquiti', 'U7 Industrial', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'Tech specs list external omni antenna gains (2.4 and 5 GHz) and an omni antenna set but not the connector family or count. connector_count 1 is a schema placeholder; consumers must return review_required.');
  {
    const ap = findAp(aps, 'Extreme', 'AP3020X');
    const portsGuide = {
      source_id: 'extreme-ap3020x-antenna-ports',
      url: 'https://documentation.extremenetworks.com/AP3020%20AP3020X%20Installation%20Guide/Wireless/Wireless_Hardware/AP3020_and_AP3020X/ap3020x_antenna_ports.shtml',
      title: 'AP3020 and AP3020X Installation Guide: AP3020X Antenna Ports',
      document_revision: '9041103-00 Rev AA',
      locator: null
    };
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'simultaneous',
      extra_sources: [portsGuide],
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          integrated_antenna_groups: [
            { group_id: 'integral-5low-6', count: 2, bands: ['5', '6'], removable: false }
          ],
          external_interfaces: [
            iface({
              interface_id: 'wifi-rpsma',
              family: 'rp-sma',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: [...defaultSourceIds(ap), portsGuide.source_id]
            })
          ]
        })
      ],
      notes: 'Installation guide: ports 2 and 4 are RP-SMA connectors for 2.4 GHz-Full and 5 GHz-Full (2x ML-2452-APA2-02 ship); ports 1 and 3 are external integral-type antennas for 5 GHz-Low and 6 GHz-Full. Which ports each radio mode uses differs between the guide pages (Antenna Connectors lists ports 1 and 3 for 5 GHz in mode 2), so the per-mode port map needs review.'
    }));
  }

  // --- Additions from vendor-supplied PDFs (Aruba, Juniper, Cisco) ---
  simpleExternal('Aruba', 'AP-534', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', gender: 'female', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Datasheet: four (female) RP-SMA connectors for external dual band antennas (A0 through A3).');
  simpleExternal('Aruba', 'AP-634', ['2.4', '5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', gender: 'female', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('two-four-five', 2, ['2.4', '5']), pathGroup('six', 2, ['6'])] }
  ], 'Datasheet: A0 & A1 for the 2.4 GHz and 5 GHz radios, B0 & B1 for the 6 GHz radio; female RP-SMA.');
  simpleExternal('Aruba', 'AP-654', ['2.4', '5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', gender: 'female', connector_count: 8, rf_path_count: 8,
      path_groups: [pathGroup('two-four-five', 4, ['2.4', '5']), pathGroup('six', 4, ['6'])] }
  ], 'Datasheet: A0-A3 for the 2.4 GHz and 5 GHz radios, B0-B3 for the 6 GHz radio; female RP-SMA.');
  simpleExternal('Aruba', 'AP-674', ['2.4', '5', '6'], [
    { interface_id: 'wifi-n', family: 'n', gender: 'female', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5']), pathGroup('six', 2, ['6'])] },
    { interface_id: 'iot-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n', gender: 'female',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])] },
    { interface_id: 'gnss-n', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'n', gender: 'female',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])] }
  ], 'Datasheet: two NF dual band (2.4/5 GHz) connectors (DB0, DB1), two NF 6 GHz connectors (6G0, 6G1), one NF 2.4 GHz IoT connector (5 dBi antenna included), one NF GPS/GNSS connector (30 dBi antenna included).');
  simpleExternal('Juniper', 'AP43E', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', gender: 'male', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] },
    { interface_id: 'scan-rpsma', purpose: 'scan_radio', family: 'rp-sma', gender: 'male', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band-scan', 2, ['2.4', '5'])] }
  ], 'Datasheet: six RP-SMA male connectors (four dual-band for client radios; two dual-band for the third radio).');
  simpleExternal('Juniper', 'AP63E', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', gender: 'female', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] },
    { interface_id: 'scan-n', purpose: 'scan_radio', family: 'n', gender: 'female', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band-scan', 2, ['2.4', '5'])] }
  ], 'Datasheet: six N-type female connectors (four dual-band for client radios; two dual-band for the third radio).');
  simpleExternal('Cisco', 'IW9167E-HZ', ['2.4', '5', '6'], [
    { interface_id: 'wifi-n', family: 'n', connector_count: 8, rf_path_count: 8, path_groups: [] },
    { interface_id: 'gnss-tnc', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'tnc',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])] }
  ], 'Datasheet (shared with IW9167E): 8x N-type antenna ports and 1x TNC GNSS antenna port; supports Self-Identifiable Antennas. The per-port band map is not published.');
  simpleExternal('Cisco', 'IW9165E', ['5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_count: 4, rf_path_count: 4, path_groups: [] },
    { interface_id: 'gnss-sma', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'sma',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])] }
  ], 'Datasheet: 4x RP-SMA antenna ports and 1x SMA GNSS port; certified for antenna gains up to 15 dBi (5 GHz). Radios are 5 GHz 2x2 and 5/6 GHz 2x2; the per-port band map is not published.');
  simpleExternal('Cisco', '9124AXE', ['2.4', '5'], [
    { interface_id: 'wifi-unknown', family: 'vendor-proprietary', variant: 'unpublished', connector_count: 1, rf_path_count: 1, path_groups: [] }
  ], 'Datasheet states certification for antenna gains up to 13 dBi and Self-Identifiable Antenna support but not the connector family or count. connector_count 1 is a schema placeholder; consumers must return review_required.');
  {
    const ap = findAp(aps, 'Cisco', 'IW9165D');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'selectable',
      antenna_configurations: [
        config({
          configuration_id: 'integrated-directional',
          label: 'Internal directional antenna (15 dBi, 30 x 30 deg)',
          is_default: true,
          active_bands: ['5'],
          integrated_antenna_groups: [{ group_id: 'internal-directional', count: null, bands: ['5'], removable: false }],
          external_interfaces: []
        }),
        config({
          configuration_id: 'external-n',
          label: 'External N-type antenna ports',
          is_default: false,
          active_bands: ['5', '6'],
          external_interfaces: [
            iface({ interface_id: 'wifi-n', family: 'n', connector_count: 2, rf_path_count: 2, path_groups: [], source_ids: defaultSourceIds(ap) }),
            iface({ interface_id: 'gnss-tnc', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'tnc',
              connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])], source_ids: defaultSourceIds(ap) })
          ]
        })
      ],
      notes: 'Datasheet lists a 15 dBi internal directional antenna (4900-5925 MHz) and, separately, 2x N-type antenna ports and 1x TNC GNSS port. How the AP switches between them is not published.'
    }));
  }
  {
    const ap = findAp(aps, 'Cisco', '9120AXP');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      antenna_configurations: [
        config({
          configuration_id: 'rp-tnc',
          label: 'Conventional RP-TNC ports',
          is_default: true,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({ interface_id: 'wifi-rptnc', family: 'rp-tnc', connector_count: 1, rf_path_count: 1, path_groups: [], source_ids: defaultSourceIds(ap) })
          ]
        }),
        config({
          configuration_id: 'dart',
          label: 'Smart antenna connector (DART interface)',
          is_default: false,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({ interface_id: 'dart', attachment: 'proprietary_multiport', family: 'dart', variant: 'unpublished',
              connector_count: 1, rf_path_count: 1, path_groups: [], source_ids: defaultSourceIds(ap), capabilities: ['self_identifying'] })
          ]
        })
      ],
      notes: 'Datasheet names RP-TNC ports (Self-Identifiable Antenna support on one RP-TNC port) and a smart antenna connector with DART interface, but not the RP-TNC port count. connector_count and rf_path_count 1 are schema placeholders; consumers must return review_required.'
    }));
  }

  // Sort deterministically by ap_id
  profiles.sort((a, b) => a.ap_id.localeCompare(b.ap_id));
  return profiles;
}

function main() {
  const aps = loadJson(AP_DATA_PATH);
  if (!Array.isArray(aps)) throw new Error('ap_data.json must be an array');

  const external = aps.filter(isExternalCapable);
  const profiles = buildProfiles(aps);

  if (profiles.length !== external.length) {
    const covered = new Set(profiles.map(p => `${p.vendor}|${p.model}`));
    const missing = external
      .filter(ap => !covered.has(`${ap.vendor}|${ap.model}`))
      .map(ap => `${ap.vendor} ${ap.model}`);
    throw new Error(
      `Expected ${external.length} external profiles, built ${profiles.length}. Missing: ${missing.join(', ')}`
    );
  }

  const sourceDoc = {
    schema_name: 'apcomparison.external-antenna-profiles-source',
    schema_version: '1.0.0',
    description:
      'Maintainer-authored RF interface profiles for external-capable APs. Generate the public export with generate-ap-rf-export.js. Do not parse antenna_connectors at runtime.',
    profile_count: profiles.length,
    profiles
  };

  writeJson(SOURCE_PATH, sourceDoc);
  console.log(`Wrote ${profiles.length} profiles to ${SOURCE_PATH}`);
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}

module.exports = { buildProfiles };
