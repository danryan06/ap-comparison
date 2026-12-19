#!/usr/bin/env node
'use strict';

/**
 * Curated RF interface authoring for external-capable APs.
 * Facts are transcribed conservatively from reviewed catalog connector text + datasheet URLs.
 * connector_label is the datasheet wording (displayed). mating is plug|jack|null (match only).
 * Unsourced connector_label or (for standard coax) null mating is listed under completeness.missing.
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
    connector_label: extras.connector_label == null ? null : extras.connector_label,
    mating: extras.mating == null ? null : extras.mating,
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
      connector_label: spec.connector_label,
      mating: spec.mating,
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'RP-SMA',
              mating: 'jack',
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
        'is treated as needing 2.4/5/6 GHz. Mating jack from Guide listed RPSMA Male/Plug antennas for C-460E.'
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
              connector_label: 'N-type',
              mating: 'jack',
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
        '2.4/5/6 GHz. Mating jack from Guide listed N-Style Plug antennas for O-405E.'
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
              connector_label: 'N-type',
              mating: 'jack',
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
        'O-435E, so every path is treated as needing 2.4/5/6 GHz. Mating jack from Guide listed N-Style Plug antennas for O-435E.'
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
              connector_label: 'RP-SMA female',
              mating: 'jack',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Datasheet: two (female) RP-SMA connectors. RP-SMA female alone does not settle mating. Mating jack from the HPE Aruba Networking AP-ANT-311 datasheet (Fly cable length and type / connector: RP SMA plug), listed for the AP-504 in the 500 Series QuickSpecs (https://www.hpe.com/us/en/collaterals/collateral.a00067744enw.html). Datasheet URL: https://www.hpe.com/psnow/doc/PSN1014767318INEN.pdf. The plug wording was read from the same HPE datasheet content filed for FCC ID Q9DAPIN0654: https://fccid.io/m/af30d921e26c74066dcf11bc98a3d25849eeed362150bf8507e2288faff34595.pdf. AccelTex ATS-04012 lists Connector Type RPSMA Plug and compatibility Aruba/HP AP-504 (https://www.hubbell.com/hubbell/en/products/2-456-ghz-456-dbi-1-element-omni-white-antenna-with-rpsma/p/19383264); spec sheet Connector: RPSMA Plug (https://hubbellcdn.com/specsheet/ATS-04012_Spec_Sheet.pdf).'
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
              connector_label: 'RP-SMA female',
              mating: 'jack',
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
      ],
      notes: 'Datasheet: four (female) RP-SMA connectors. Mating jack from HPE Aruba Networking AP-ANT-311 datasheet (RP SMA plug) listed in 510 Series ordering guide.'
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
              connector_label: 'RP-SMA female',
              mating: 'jack',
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
      ],
      notes: 'Datasheet: six RP-SMA female connectors (2x 2.4 GHz, 4x 5 GHz). Mating jack from AccelTex ATS-02627 (RPSMA Plug, Installation Type Direct Connect) Compatibility listing Aruba/HP AP-518: https://www.hubbell.com/acceltex/en/products/2-45-ghz-46-dbi-white-indoor-articulating-rubber-duck-antenna-wrpsma/p/19382997.'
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'RP-SMA female',
              mating: 'jack',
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
      ],
      notes: 'Datasheet: female RP-SMA. Mating jack from HPE Aruba Networking AP-ANT-311 datasheet (RP SMA plug) listed in 730 Series ordering guide.'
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
              connector_label: 'RP-SMA female',
              mating: 'jack',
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
      ],
      notes: 'Datasheet: female RP-SMA. RP-SMA female alone does not settle mating. Mating jack from the HPE Aruba Networking AP-ANT-311 datasheet (Fly cable length and type / connector: RP SMA plug), listed for the AP-754 in the 750 Series QuickSpecs (https://www.hpe.com/us/en/collaterals/collateral.a50009211enw.html). The 750 Series installation guide also lists AP-ANT-311 for APIN0754 (https://arubanetworking.hpe.com/techdocs/hardware/aps/ap750/ig/AP-750_Install_Guide_EN.pdf). Datasheet URL: https://www.hpe.com/psnow/doc/PSN1014767318INEN.pdf. Plug wording read from the HPE datasheet content filed for FCC ID Q9DAPIN0654: https://fccid.io/m/af30d921e26c74066dcf11bc98a3d25849eeed362150bf8507e2288faff34595.pdf. AccelTex ATS-01066 lists Connector Type RPSMA Plug and compatibility Aruba/HP AP-754 (https://www.hubbell.com/hubbell/en/products/2-456-ghz-466-dbi-8-element-indooroutdoor-omni-antenna-with-rpsma/p/19382859).'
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
              connector_label: 'RP-SMA female',
              mating: 'jack',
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
              connector_label: 'RP-SMA',
              mating: null,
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
              connector_label: 'RP-SMA',
              mating: null,
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('gnss', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Datasheet: female RP-SMA Wi-Fi. RP-SMA female alone does not settle mating. Mating jack on Wi-Fi from the HPE Aruba Networking AP-ANT-311 datasheet (Fly cable length and type / connector: RP SMA plug), listed for the AP-764 in the 760 Series QuickSpecs (https://www.hpe.com/us/en/collaterals/collateral.a50009245enw.html). The 760 Series installation guide lists AP-ANT-311 for APEX0764 (https://arubanetworking.hpe.com/techdocs/hardware/aps/ap760/ig/AP-760_Install_Guide_EN.pdf). Datasheet URL: https://www.hpe.com/psnow/doc/PSN1014767318INEN.pdf. Plug wording read from the HPE datasheet content filed for FCC ID Q9DAPIN0654: https://fccid.io/m/af30d921e26c74066dcf11bc98a3d25849eeed362150bf8507e2288faff34595.pdf. IoT/GNSS RP-SMA mating left null (no plug/male antenna wording found for those ports).'
    }));
  }

  // --- Cambium ---
  {
    const ap = findAp(aps, 'Cambium', 'XE3-4TN');
    profiles.push(baseProfile(ap, {
      antenna_architecture: 'external_only',
      notes: 'Wi-Fi label N-type per the XE3-4TN data sheet ("N-type Antenna Connectors"; it does not say female). Mating jack: the ordering lines pair N-female antennas with N-type M-to-M cables, which only join two jacks (https://brandcentral.cambiumnetworks.com/m/1605ffefa3814519/original/XE3-4TN-Wi-Fi-6-Outdoor-Access-Point-Data-Sheet.pdf). GPS SMA mating jack from XE3-4TN Antenna Guide listing ANT-GPS-01 as SMA (M).',
      antenna_configurations: [
        config({
          active_bands: ['2.4', '5', '6'],
          external_interfaces: [
            iface({
              interface_id: 'wifi-n',
              family: 'n',
              connector_label: 'N-type',
              mating: 'jack',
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
              connector_label: 'SMA',
              mating: 'jack',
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
          connector_label: 'N-type female',
          mating: 'jack',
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
          connector_label: 'SMA female',
          mating: 'jack',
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
          connector_label: 'N-type female',
          mating: 'jack',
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
          connector_label: 'N-type female',
          mating: 'jack',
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
          connector_label: 'SMA female',
          mating: 'jack',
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'TNC female',
              mating: 'jack',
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
              connector_label: 'RP-TNC',
              mating: 'jack',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'GSG: four RP-TNC antenna connectors. Mating jack from Cisco AIR-ANT* IGs listing RP-TNC plug on the mating antennas.'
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
              connector_label: 'RP-TNC',
              mating: 'jack',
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
      notes: 'Two mutually exclusive interface options modeled as configurations; confirm active config before matching. DART-4 serves Slot 0 (flexible dual-band). RP-TNC mating jack from Cisco AIR-ANT* RP-TNC plug antennas.'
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
              connector_label: 'RP-TNC',
              mating: 'jack',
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
      notes: 'Meraki antenna FAQ: 4 client + scan + BLE on six RP-TNC. Mating jack: AccelTex ATS-03023 lists Meraki MR46E under Compatibility with Connector Type RPTNC Plug and 6 leads (https://www.hubbell.com/hubbell/en/products/2-45-ghz-810-dbi-6-element-indooroutdoor-patch-antenna-with-rptnc-v2/p/14675245).'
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
              connector_label: 'N-type female',
              mating: 'jack',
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
                pathGroup('mode-only', 4, ['5', '6'])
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
              connector_label: 'RP-SMA',
              mating: 'jack',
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
      notes: 'External ports operate with permanently attached 6 GHz antennas simultaneously; IoT/5 GHz role on one path needs review. Mating jack from Extreme AI-TS06360 datasheet (PIGTAILS 158 mm RP-SMA PLUG) listed for AP4020X: https://documentation.extremenetworks.com/AI-TS06360_Antenna_Technical_Specifications.pdf (also on Wi-Fi7 Antenna Guide AP4020X matrix).'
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
              connector_label: 'RP-SMA',
              mating: 'jack',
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
      ],
      notes: 'Mating jack from Extreme AI-TS06360 datasheet (PIGTAILS 158 mm RP-SMA PLUG) listed for AP4020FX: https://documentation.extremenetworks.com/AI-TS06360_Antenna_Technical_Specifications.pdf (also on Wi-Fi7 Antenna Guide AP4020FX matrix).'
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
              connector_label: 'RP-SMA',
              mating: 'jack',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Wi-Fi 6 Antennas Guide: two RP-SMA external ports plus integrated 6 GHz. Mating jack from ML-2452-APA2-01/02 (RP-SMA plug) listed for AP3000X.'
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
              connector_label: 'RP-SMA',
              mating: 'jack',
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
              connector_label: 'RP-SMA',
              mating: null,
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Extreme WiFi6 Antennas Guide: R1/R2 on sockets 1-4, R3 on 5-6; BLE separate. Wi-Fi mating jack from ML-2452-APA2-01/02 (RP-SMA plug) listed for AP410e. BLE mating left null.'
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
              connector_label: 'N-type',
              mating: 'jack',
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
              connector_label: 'N-type',
              mating: null,
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Installation guide: N-type Wi-Fi/BLE ports. Wi-Fi mating jack from Extreme AIO-TS06360-N datasheet (Connector N Male) listed for AP4060X. BLE mating left null (no plug/male BLE antenna wording found).'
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
              connector_label: 'N-Type',
              mating: 'jack',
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
              connector_label: 'N-Type',
              mating: null,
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
              connector_label: 'N-Type',
              mating: null,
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
              connector_label: 'N-Type',
              mating: null,
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('gnss', 1, [])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Wi-Fi mating jack from Fortinet Antenna Portfolio N-Type Male FANT antennas (e.g. FANT-04ABGN-0606-O-N). LoRaWAN/LTE/GNSS N-Type mating left null (no male antenna wording found for those ports).'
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
              connector_label: 'RP-SMA',
              mating: null,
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
              connector_label: 'RP-SMA',
              mating: null,
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('tri-band-scan', 2, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'FortiAP Series datasheet: FAP-243K Antenna Type Support RP-SMA (6 total): https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf. QSG antenna table says Reverse SMA, with no plug or jack: https://fortinetweb.s3.amazonaws.com/docs.fortinet.com/v2/attachments/cfef8737-b7ed-11ef-9411-ae1fcf29f169/FAP-241K-243K-QSG.pdf. Mating left null on Wi-Fi and scan ports. Fortinet Antenna Portfolio lists FANT-04BEAX-0606-P-R as RPSMA Male, and RP-SMA male/female does not settle mating; the portfolio install schemes name FAP-433F, FAP-432F, and FAP-U433F, not FAP-243K (https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortinet-antennas.pdf). QSG page 11 Antenna Installation shows antennas already seated with fastening collars, so AP port threads are not visible, and that figure has no separate image URL. AccelTex Fortinet compatibility index lists only AP-1010e, FAP-432F, FAP-432FR, FAP-432G, and FAP-U432F, and no AccelTex antenna is listed for FAP-243K with Connector Type RPSMA Plug: https://www.hubbell.com/acceltex/en/compatibility/access-points/fortinet/cl/15639985. Wi-Fi mating stays null. Scan-port mating stays null because no listing covers the scan ports.'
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
              connector_label: 'N-Type',
              mating: 'jack',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'wifi-scan-n',
              purpose: 'client_radio',
              family: 'n',
              connector_label: 'N-Type',
              mating: 'jack',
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
              connector_label: 'N-Type',
              mating: null,
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Wi-Fi/scan mating jack from Fortinet Antenna Portfolio N-Type Male FANT antennas (e.g. FANT-04ABGN-0606-O-N, FANT-04ABGN-8065-P-N). IoT N-Type mating left null.'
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
              connector_label: 'RP-SMA',
              mating: null,
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'FortiAP Series datasheet: FAP-433G has 4 External RPSMA Connectors: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf. Mating left null. Fortinet Antenna Portfolio connector type for the RP-SMA FANT antennas is RPSMA Male, which does not settle RP-SMA mating, and the install schemes name FAP-433F rather than FAP-433G (https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortinet-antennas.pdf). Official FAP-431G/433G QSG page 9 Antenna Installation shows the four detachable antennas already seated; AP port threads are not visible, and the figure has no separate image URL (PDF https://fortinetweb.s3.amazonaws.com/docs.fortinet.com/v2/attachments/baa97fc5-765b-11ed-8e6d-fa163e15d75b/FAP-431G-433G-QSG.pdf). AccelTex Fortinet compatibility index lists only AP-1010e, FAP-432F, FAP-432FR, FAP-432G, and FAP-U432F, and no AccelTex antenna is listed for FAP-433G with Connector Type RPSMA Plug: https://www.hubbell.com/acceltex/en/compatibility/access-points/fortinet/cl/15639985. Wi-Fi mating stays null.'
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
              connector_label: 'RP-SMA',
              mating: null,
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
              connector_label: 'RP-SMA',
              mating: null,
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('tri-band-scan', 2, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'FortiAP Series datasheet: FAP-443K external RPSMA connectors, Antenna Type Support RP-SMA: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf. Mating left null on Wi-Fi and scan ports. Fortinet Antenna Portfolio lists the tri-band FANT RP-SMA antennas as RPSMA Male, which does not settle RP-SMA mating, and no install scheme names FAP-443K (https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortinet-antennas.pdf). QSG page 7 Antenna Installation shows antennas already seated, so AP port threads and any coupling nut on the bare port are not visible, and the figure has no separate image URL (PDF https://fortinetweb.s3.amazonaws.com/docs.fortinet.com/v2/attachments/a4b46ddb-b575-11ee-8673-fa163e15d75b/FAP-441K-443K-QSG.pdf). AccelTex Fortinet compatibility index lists only AP-1010e, FAP-432F, FAP-432FR, FAP-432G, and FAP-U432F, and no AccelTex antenna is listed for FAP-443K with Connector Type RPSMA Plug: https://www.hubbell.com/acceltex/en/compatibility/access-points/fortinet/cl/15639985. Wi-Fi mating stays null. Scan-port mating stays null because no listing covers the scan ports.'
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
              connector_label: 'RP-SMA',
              mating: 'jack',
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
      ],
      notes: 'Mating jack from AccelTex ATS-03561 (RPSMA Plug on leads) listed for Mist AP27E on AccelTex compatibility: https://www.hubbell.com/acceltex/en/compatibility/access-points/mist/ap27e/cl/21105576 (product https://www.hubbell.com/acceltex/en/products/2-456ghz-466-dbi-4-element-omni-antenna-w-rpsma/p/19383186).'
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
              connector_label: 'N-type',
              mating: 'jack',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('data-radios', 4, ['2.4', '5', '6'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Mist AP66 Installation Guide: 4x N-type connectors for data radios. Per-port band map not stated beyond N-type; modeled as one interchangeable tri-band group. Mating jack from AccelTex ATS-03478 (N-Style Plug on leads) listed for Mist AP66E on AccelTex compatibility: https://www.hubbell.com/acceltex/en/compatibility/access-points/mist/ap66e/cl/21105578 (product https://www.hubbell.com/acceltex/en/products/2-456ghz-466-dbi-4-element-omni-antenna-w-n-style/p/19383183).'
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
              connector_label: 'RP-SMA male',
              mating: 'jack',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            }),
            iface({
              interface_id: 'scan-rpsma',
              purpose: 'scan_radio',
              family: 'rp-sma',
              connector_label: 'RP-SMA male',
              mating: 'jack',
              connector_count: 1,
              rf_path_count: 1,
              path_groups: [pathGroup('scan', 1, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        })
      ],
      notes: 'Datasheet: Five RP-SMA male connectors (four Wi-Fi data, one sensor). connector_label kept as RP-SMA male (RP wording ambiguity). Mating jack from AccelTex ATS-02627 (RPSMA Plug, Installation Type Direct Connect) Compatibility listing Mist AP32e: https://www.hubbell.com/acceltex/en/products/2-45-ghz-46-dbi-white-indoor-articulating-rubber-duck-antenna-wrpsma/p/19382997.'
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
      notes: 'Legacy 802.11g dual RP-TNC; connector_label not stated in the linked datasheet.'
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'N-type female',
              mating: 'jack',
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
              connector_label: 'N-type female',
              mating: 'jack',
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
      notes: 'Meter MW09 hardware docs: 4 detachable antennas (2x 2.4 GHz, 2x 5 GHz) with path map; connector family not named on docs.meter.com. FCC ID 2AVVV-MW09 test report 15.203: Antenna connector is brass not a standard connector (https://fccid.ai/m/10001b3e2c055c67457df7657159d43c34f93666eeb5f80683adf7c44811038c.pdf). Left as vendor-proprietary/unpublished. Mating left null (proprietary family; no Plug listing).'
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
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA female', mating: null, connector_count: 8, rf_path_count: 8,
      path_groups: [pathGroup('two-four-five', 4, ['2.4', '5']), pathGroup('five-six', 4, ['5', '6'])] }
  ], 'Datasheet: 8 RP-SMA female connectors, 4 for 2.4GHz and 5GHz and 4 for 5GHz and 6GHz (https://www.al-enterprise.com/api/media/file/omniaccess-stellar-oaw-ap1540-datasheet-en.pdf). RP-SMA female alone does not settle mating. External antennas for AP1542 are listed as TBC, so no listed antenna says Plug. OmniAccess Stellar Antenna Guide indoor antennas say Connector RPSMA-J and are not listed for AP1542 (https://www.al-enterprise.com/api/media/file/omniaccess-stellar-antenna-guide-en.pdf). Mating left null: the datasheet AP1542 back photo is small, the eight side ports do not clearly show a coupling nut or external threads, and that photo is embedded in the PDF with no separate image URL.');
  simpleExternal('Alcatel-Lucent', 'AP1322', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA female', mating: null, connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5']), pathGroup('five', 2, ['5'])] }
  ], 'Datasheet page 5: 4 RP-SMA female connectors; ANT0-ANT1 dual band, ANT2-ANT3 5GHz (https://www.al-enterprise.com/api/media/file/omniaccess-stellar-oaw-ap1320-datasheet-en.pdf). Mating left null: RP female alone is ambiguous for RP-SMA; OmniAccess Stellar Antenna Guide page 4 ANT-O-6, listed for AP1322, says Connector RPSMA-J, not Plug (https://www.al-enterprise.com/api/media/file/omniaccess-stellar-antenna-guide-en.pdf); older VoWLAN Design Guide lists ANT-O-6 as 1x RP-SMA/m which conflicts with RPSMA-J and is not the word Plug; datasheet product photo has antennas attached so port threads are not visible; FCC ID 2AI9TOAW-AP132X EUT photo page 1 shows AP1321 only (https://fccid.io/m/6c86e643ffdc5f390fd84754d23d775cd5be56143da0db3fccb0db2b19faeaf0.pdf); the AP1320 series installation guide is not on a public al-enterprise.com URL; AccelTex compatibility pages list no Alcatel AP1322 and no Plug antenna for this AP.');
  simpleExternal('Alcatel-Lucent', 'AP1362', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 6, rf_path_count: 6,
      path_groups: [pathGroup('five', 4, ['5']), pathGroup('two-four', 2, ['2.4'])] }
  ], 'Datasheet: 6 N-type female connectors; ANT0-ANT3 5 GHz, ANT4-ANT5 2.4 GHz; integrated 6KA lightning protection.');
  simpleExternal('Allied Telesis', 'TQ7403', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'User guide: two N-type female connectors for 2.4G/5GHz dual-band antennas. Ships with two dual-band external antennas. 6 GHz/BLE use embedded antennas.');
  simpleExternal('Arista', 'C-230E', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RPSMA female type', mating: 'jack', connector_count: 6, rf_path_count: 6,
      path_groups: [
        pathGroup('access-dual-band', 2, ['2.4', '5']),
        pathGroup('access-five', 2, ['5']),
        pathGroup('scan-dual-band', 2, ['2.4', '5'])
      ] }
  ], 'Datasheet: RPSMA female type connectors. QSG port map: 2 access dual-band, 2 access 5 GHz, 2 scan dual-band. Mating jack from Antenna Selection Guide listed RPSMA Male antennas for C-230E.');
  simpleExternal('Arista', 'O-235E', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N Type', mating: 'jack', connector_count: 6, rf_path_count: 6,
      path_groups: [
        pathGroup('scan-two-four', 2, ['2.4']),
        pathGroup('access-five', 2, ['5']),
        pathGroup('access-two-four', 2, ['2.4'])
      ] }
  ], 'QSG: N Type connectors. Port map: 1 and 6 scan 2.4 GHz; 2 and 5 access 5 GHz; 3 and 4 access 2.4 GHz. Mating jack from Antenna Selection Guide N-Style Plug antennas listed for O-235E.');
  simpleExternal('Cisco Meraki', 'MR86', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Installation guide: four external N-type female antenna connectors; all four ports are dual-band (2.4/5 GHz) client-serving.');
  simpleExternal('Extreme', 'AP305CX', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP SMA', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Datasheet: (4) external omnidirectional 2.4/5 GHz dual band antennas (RP SMA connectors). Mating jack from Extreme Wi-Fi 6 Antennas Guide ML-2452-APA2-01/02 (RP-SMA plug) listed for AP305CX.');
  simpleExternal('Extreme', 'AP310e', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('r1', 2, ['2.4', '5']), pathGroup('r2', 2, ['2.4', '5'])] },
    { interface_id: 'ble-rpsma', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'rp-sma',
      connector_label: 'RP-SMA', mating: null, connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Wi-Fi 6 Antennas Guide: R1 antennas 1-2, R2 antennas 3-4, IoT BLE separate. Wi-Fi mating jack from ML-2452-APA2-01/02 (RP-SMA plug) listed for AP310e. BLE mating left null.');
  simpleExternal('Extreme', 'AP360e', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('r2', 2, ['2.4', '5']), pathGroup('r1', 2, ['2.4', '5'])] },
    { interface_id: 'ble-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n',
      connector_label: 'N-type', mating: null, connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Wi-Fi 6 Antennas Guide / AP360e IG: R1 antennas 3-4, R2 antennas 1-2; fifth port is BLE. Wi-Fi mating jack from Extreme outdoor antennas listed for AP360e with Standard N-plug / N-type plug (e.g. ML-2452-HPAG5A8-01, ML-2452-HPA6-01). BLE mating left null.');
  simpleExternal('Extreme', 'AP460e', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type', mating: 'jack', connector_count: 8, rf_path_count: 8,
      path_groups: [
        pathGroup('r2', 4, ['5']),
        pathGroup('r1', 2, ['2.4']),
        pathGroup('r3-sensor', 2, ['2.4', '5'])
      ] },
    { interface_id: 'ble-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n',
      connector_label: 'N-type', mating: null, connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Wi-Fi 6 Antennas Guide: R1 antennas 5-6 (2.4), R2 antennas 1-4 (5 GHz 4x4), R3 sensor antennas 7-8. Wi-Fi mating jack from Extreme outdoor antennas listed for AP460e with Standard N-plug / N-type plug (e.g. ML-2452-HPAG5A8-01, ML-2452-HPA6-01). BLE mating left null.');
  simpleExternal('Extreme', 'AP510e', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'reverse polarity SMA jack type', mating: 'jack', connector_count: 8, rf_path_count: 8,
      path_groups: [
        pathGroup('ports-1-4', 4, ['2.4', '5']),
        pathGroup('ports-5-8', 4, ['5'])
      ] },
    { interface_id: 'ble-rpsma', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'rp-sma',
      connector_label: 'RP-SMA', mating: null, connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble', 1, ['2.4'])] }
  ], 'Wi-Fi 6 Antennas Guide: antenna connector is reverse polarity SMA jack type. Mode 1 uses ports 1-4 dual-band; modes 2-3 also use ports 5-8 at 5 GHz. BLE separate; BLE gender not stated.');
  simpleExternal('Extreme', 'AP510CX', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RPSMA', mating: 'jack', connector_count: 8, rf_path_count: 8,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5']), pathGroup('five', 4, ['5'])] }
  ], 'Datasheet: 4x 2.4 GHz/5 GHz RPSMA connectors and 4x 5 GHz RPSMA connectors. Mating jack from Extreme Wi-Fi 6 Antennas Guide ML-2452-APA2-01/02 (RP-SMA plug) listed for AP510CX.');
  simpleExternal('Fortinet', 'FAP-432FR', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-Type', mating: 'jack', connector_count: 5, rf_path_count: 5,
      path_groups: [pathGroup('dual-band', 5, ['2.4', '5'])] },
    { interface_id: 'iot-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n',
      connector_label: 'N-Type', mating: null, connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])] }
  ], 'QuickStart guide: 6x N-Type omni antennas ship (5x 2.4GHz/5.0GHz, 1x 2.4GHz). Wi-Fi mating jack from Fortinet Antenna Portfolio N-Type Male FANT antennas (e.g. FANT-04ABGN-0606-O-N). IoT mating left null.');
  simpleExternal('Fortinet', 'FAP-233G', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'FortiAP Series datasheet: Antenna Type Support RP-SMA (2 total) Dual Band Antenna (2); highlights 2 External RPSMA Connectors + 2 permanently attached: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf. QSG ships 2 detachable 2.4/5GHz dipoles and 2 non-detachable 2.4/5/6GHz; only detachable ports modeled. QSG antenna table lists the detachable dipoles as Connector SMA, with no plug or jack. Mating left null. Fortinet Antenna Portfolio FANT-02ACAX-0606-P-R says Connectors 2x RPSMA Plug and Connects to all access points with two RPSMA connectors, but it does not list FAP-233G (https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortinet-antennas.pdf). QSG page 9 Antenna Installation shows A1/A4 antennas already seated with fastening collars; bare AP port threads are not visible, and the figure has no separate image URL (PDF https://fortinetweb.s3.amazonaws.com/docs.fortinet.com/v2/attachments/683cc45e-765b-11ed-8e6d-fa163e15d75b/FAP-231G-233G-QSG.pdf).');
  simpleExternal('Fortinet', 'FAP-432F', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-Type', mating: 'jack', connector_count: 6, rf_path_count: 6,
      path_groups: [
        pathGroup('dual-band', 5, ['2.4', '5']),
        pathGroup('two-four', 1, ['2.4'])
      ] }
  ], 'QuickStart guide: 6x N-Type omni antennas ship (5x 2.4/5.0GHz, 1x 2.4GHz). Mating jack from Fortinet Antenna Portfolio FANT-04ABGN-8065-P-N (N-Type Male / N-male) install scheme for FAP-432F.');
  simpleExternal('Fortinet', 'FAP-433F', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: 'jack', connector_count: 5, rf_path_count: 5,
      path_groups: [
        pathGroup('dual-band', 4, ['2.4', '5']),
        pathGroup('scan', 1, ['2.4', '5'])
      ] }
  ], 'FortiAP Series datasheet: FAP-433F has 5 External (RP-SMA) antennas / Antenna Type Support RP-SMA (5 total): https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf. FAP-431F/433F QSG Antenna Installation (FAP-433F only): A1-A4 labeled 2.4/5.0GHz (Radio1/Radio2); A5 labeled Scanning at 2.4/5.0GHz (https://fortinetweb.s3.amazonaws.com/docs.fortinet.com/v2/attachments/bfec28b6-b9c0-11ea-8b7d-00505692583a/FAP-431F-433F-QSG.pdf). Same A1-A4 service / A5 scan map in Fortinet Antenna Portfolio FANT-04ABGN-0606-O-R and FANT-04ABGN-0606-P-R install schemes for FAP-433F: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortinet-antennas.pdf. Mating jack from those FANT antennas (RPSMA Plug on leads); QSG Contents figure also shows external threads on AP ports.');
  simpleExternal('Fortinet', 'FAP-U433F', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: 'jack', connector_count: 10, rf_path_count: 10,
      path_groups: [pathGroup('dual-band', 6, ['2.4', '5']), pathGroup('five', 4, ['5'])] }
  ], 'QuickStart guide: ships dipoles with RP SMA plug. AP connector_label RP-SMA; mating jack from listed mating antenna plugs.');
  simpleExternal('Fortinet', 'FAP-U432F', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-Type', mating: 'jack', connector_count: 10, rf_path_count: 10,
      path_groups: [
        pathGroup('dual-band', 6, ['2.4', '5']),
        pathGroup('five', 4, ['5'])
      ] },
    { interface_id: 'iot-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n',
      connector_label: 'N-Type', mating: null, connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])] }
  ], 'QuickStart guide: supports 11 external N-Type antennas (Ant 11 BT/Zigbee is modeled as a separate iot-n port, so the Wi-Fi interface is Ant 1-10; IoT port mating left null, no source settles it); box lists 2.4 GHz / 5 GHz / dual-band antennas without per-port counts (https://fortinetweb.s3.amazonaws.com/docs.fortinet.com/v2/attachments/a56c59a0-5d77-11ec-bdf2-fa163e15d75b/FortiAP-U432F-234F.pdf). Path map from FCC ID TVE-4111BBE0671 antenna table: Radio 1 Ant 1-4 dual-band 2.4/5; Radio 2 Ant 5-8 5 GHz only; Radio 3 Ant 9-10 dual-band 2.4/5; Ant 11 BT/Zigbee only (https://fccid.ai/m/e358d4780d8c23158e486aac0c45d598fc16771073d348f4f0554eecac6d8abf.pdf). Mating jack from Fortinet Antenna Portfolio N-Type Male / N-Male FANT antennas.');
  simpleExternal('Ubiquiti', 'U7 Pro Outdoor', ['2.4', '5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Ubiquiti U7 Pro Outdoor datasheet: (2) RP-SMA connectors for optional external antennas; Antennas (1) Directional internal antenna (2) RP-SMA connectors for external antenna; external omni gains listed for 2.4/5 GHz only (6 GHz external dash): https://www.westbase.io/shop/files/0/2025/01/14/14/40/ME1AYDfH_Ubiquiti%20U7%20Pro%20Outdoor%20Datasheet.pdf (UniFi datasheet copy). Mating left null: the datasheet photo does not show the port threads clearly (audit 2026-12-19). Tech specs page also lists external omni gains on 2.4/5 GHz: https://techspecs.ui.com/unifi/wifi/u7-pro-outdoor-us.');
  simpleExternal('Ubiquiti', 'U7 Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Tech specs: (2) external omni antennas and (2) RP-SMA connectors; no plug or jack (https://techspecs.ui.com/unifi/wifi/u7-outdoor). Mating left null. No vendor or AccelTex/Hubbell antenna listed for U7 Outdoor with Connector Type Plug was found. Store photo https://cdn.ecomm.ui.com/products/62cc30b7-9559-480f-9668-b9edf40c0772/2707abf2-1d65-4c5f-86a9-03d5ca47069c.png shows the two recessed ports on the lower edge of the back, each with a metal barrel and center pin, but the barrel is seen end-on and external threads or a coupling nut are not clearly visible.');
  simpleExternal('TP-Link Omada', 'EAP725-Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Datasheet: internal directional plus detachable external omnidirectional antennas; connector family not stated (https://static.tp-link.com/upload/product-overview/2025/202509/20250926/Datasheet_EAP725-Outdoor%20v1.pdf). FCC ID 2BH7FEAP725OD Composite Gain Test Report External Antenna, section 1.2 Table 1-1: Ant1 and Ant2 Dipole, Connector RP-SMA, 2.4G&5G (https://fccid.io/m/d458e7359cff5215366111e56929bed7b2e25833408f12f09c8102be3de5bf4d.pdf). connector_label RP-SMA from that FCC table. Mating left null. No Plug listing for this AP was found. Product photos show antennas attached or port caps in place, so bare port threads are not visible (https://static.tp-link.com/upload/image-line/EAP725-Outdoor_US_1.0_overview_1_large_20260120091622l.jpg and https://static.tp-link.com/upload/image-line/EAP725-Outdoor_US_1.0_overview_2_large_20250926033256m.jpg). QIG External Antenna Installation is a small line drawing inside the PDF; the two top ports do not clearly show a coupling nut or external threads, and the figure has no separate image URL (https://static.tp-link.com/upload/manual/2025/202511/20251104/7100002231_EAP725-Outdoor_120x110_IG%20[OmadaNewVI].pdf).');
  simpleExternal('TP-Link Omada', 'EAP668-Outdoor HD', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-Type', mating: null, connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Datasheet and product page: 4x external N-type omni antennas; no N male or N female wording (https://static.tp-link.com/upload/product-overview/2026/202610/20261014/Datasheet_EAP668-Outdoor%20HD%201.20.pdf). Mating left null. No listed antenna states N plug or N male for this AP. Product photo https://static.tp-link.com/upload/image-line/EAP668-Outdoor_HD_UN_1.2_overview_01_large_20251013074857t.jpg shows the four antennas attached, with the antenna coupling nuts visible and the AP port threads hidden. QIG Hardware Overview line drawing shows short posts, but threads are not clear and the figure has no separate image URL (https://static.tp-link.com/upload/manual/2025/202502/20250226/7106511951_EAP668-Outdoor%20HD_IG_V1%EF%BC%88170x110%EF%BC%89.pdf).');
  simpleExternal('TP-Link Omada', 'EAP625-Outdoor HD', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Datasheet: 2x detachable external dual-band omni antennas; connector family not stated (https://static.tp-link.com/upload/product-overview/2023/202312/20231228/Datasheet_EAP625-Outdoor%20HD.pdf). FCC ID 2BCGWEAP625ODHD report 2308TW0117-U4 Part 1, section 4 Antenna Requirements, contents page 18: The antenna of the device is an external antenna with a RP-SMA connector (https://fccid.io/m/b955890a53752bd74f83d860200daceb8d078a05332143dfeb769cf3e1048a0a.pdf). connector_label RP-SMA from that FCC sentence. Mating left null. No Plug listing for this AP was found. Product photos show the antennas attached, so bare port threads are not visible (https://static.tp-link.com/upload/image-line/EAP625-Outdoor_HD_EU_1.0_01_large_20251226083825a.jpg). QIG Antenna Installation line drawing shows the antenna coupling nuts and short AP posts; the posts do not clearly show external threads, and the figure has no separate image URL (https://static.tp-link.com/upload/manual/2026/202605/20260529/7100002797_EAP625-Outdoor%20HD_1.20_IG_140x120%EF%BC%88OmadaNewVI%EF%BC%89.pdf).');
  simpleExternal('TP-Link Omada', 'EAP603-Outdoor', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Datasheet: 2x external dual-band omnidirectional antennas; connector family not stated (https://static.tp-link.com/upload/product-overview/2025/202506/20250613/Datasheet_EAP603-Outdoor%20v1.pdf). FCC ID 2BH7FEAP603OD exhibit 22. Antenna Specification rev2, section 1.2 page 4: ANT1 and ANT2 Dipole, Connector RP-SMA, 2.4GHz&5GHz; ANT3 and ANT4 On-board (https://fccid.io/m/8bfc9b6e1ab0dba9eee6bb00403eb2f1d170eb9f292b7bd70f32975b5e53a4ea.pdf). connector_label RP-SMA from that FCC table. Only the two external ports are modeled. QIG install figures show antennas already on the unit; port threads are not clearly visible (https://static.tp-link.com/upload/manual/2025/202504/20250428/7106500052_EAP603-Outdoor_IG_140x120.pdf). Mating left null: no Plug listing and no clear photo of external threads on the AP ports.');

  simpleExternal('TP-Link Omada', 'EAP775-Outdoor', ['2.4', '5', '6'], [
    { interface_id: 'wifi-sma', family: 'sma', connector_label: 'SMA', mating: 'jack', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Datasheet: 2x external omnidirectional antennas on 2.4/5 GHz; 6 GHz internal omni/directional; Connector Type SMA, male; Note: external antenna type (https://static.tp-link.com/upload/product-overview/2026/202609/20260915/Datasheet_EAP775-Outdoor%20v1.pdf). SMA male is unambiguous for standard SMA, so AP mating is jack. connector_label SMA. Mating rests on that datasheet wording, not on the QIG figure.');
  simpleExternal('Ubiquiti', 'U7 Industrial', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA', mating: null, connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])] }
  ], 'Ubiquiti Store product diagram labels (2) RP-SMA connectors for optional external antennas and (2) Omnidirectional Antennas: https://store.ui.com/us/en/products/u7-industrial (images https://cdn.ecomm.ui.com/products/27c2f194-28fc-4853-b39f-2c387d0c0669/d8098a43-2df6-41c8-b4a4-dc840cdae910.png and https://cdn.ecomm.ui.com/products/27c2f194-28fc-4853-b39f-2c387d0c0669/033d79a0-0749-45c2-9beb-72822391688e.png). Tech specs list 2x2 MIMO on 2.4 GHz and 5 GHz and external omni gain on both bands (https://techspecs.ui.com/unifi/wifi/u7-industrial). Installation guide page C shows two top port caps removed and two omni antennas attached; it does not name RP-SMA and the port drawing does not show readable threads (https://dl.ui.com/qig/u7-industrial/). Mating left null: no Plug listing and no clear photo of external threads on the AP ports. Only the two optional external ports are modeled.');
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
              connector_label: 'RP-SMA',
              mating: 'jack',
              connector_count: 2,
              rf_path_count: 2,
              path_groups: [pathGroup('dual-band', 2, ['2.4', '5'])],
              source_ids: [...defaultSourceIds(ap), portsGuide.source_id]
            })
          ]
        })
      ],
      notes: 'Installation guide: ports 2 and 4 are RP-SMA connectors for 2.4 GHz-Full and 5 GHz-Full (2x ML-2452-APA2-02 ship); ports 1 and 3 are external integral-type antennas for 5 GHz-Low and 6 GHz-Full. Mating jack from Extreme Wi-Fi 6 Antennas Guide ML-2452-APA2 (RP-SMA plug). Which ports each radio mode uses differs between the guide pages (Antenna Connectors lists ports 1 and 3 for 5 GHz in mode 2), so the per-mode port map needs review.'
    }));
  }

  // --- Additions from vendor-supplied PDFs (Aruba, Juniper, Cisco) ---
  simpleExternal('Aruba', 'AP-534', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA female', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] }
  ], 'Datasheet: four (female) RP-SMA connectors for external dual band antennas (A0 through A3). RP-SMA female alone does not settle mating. Mating jack from the HPE Aruba Networking AP-ANT-311 datasheet (Fly cable length and type / connector: RP SMA plug), listed for the AP-534 in the 530 Series QuickSpecs (https://www.hpe.com/us/en/collaterals/collateral.a00060238enw.html). Datasheet URL: https://www.hpe.com/psnow/doc/PSN1014767318INEN.pdf. Plug wording read from the HPE datasheet content filed for FCC ID Q9DAPIN0654: https://fccid.io/m/af30d921e26c74066dcf11bc98a3d25849eeed362150bf8507e2288faff34595.pdf. AccelTex ATS-04012 lists Connector Type RPSMA Plug and compatibility Aruba/HP AP-534 (https://www.hubbell.com/hubbell/en/products/2-456-ghz-456-dbi-1-element-omni-white-antenna-with-rpsma/p/19383264).');
  simpleExternal('Aruba', 'AP-634', ['2.4', '5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA female', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('two-four-five', 2, ['2.4', '5']), pathGroup('six', 2, ['6'])] }
  ], 'Datasheet: A0 & A1 for the 2.4 GHz and 5 GHz radios, B0 & B1 for the 6 GHz radio; female RP-SMA. Mating jack from HPE Aruba Networking AP-ANT-311 datasheet (RP SMA plug) listed in 630 Series ordering guide.');
  simpleExternal('Aruba', 'AP-654', ['2.4', '5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA female', mating: 'jack', connector_count: 8, rf_path_count: 8,
      path_groups: [pathGroup('two-four-five', 4, ['2.4', '5']), pathGroup('six', 4, ['6'])] }
  ], 'Datasheet: A0-A3 for the 2.4 GHz and 5 GHz radios, B0-B3 for the 6 GHz radio; female RP-SMA. Mating jack from HPE Aruba Networking AP-ANT-311 datasheet (RP SMA plug) listed in 650 Series ordering guide.');
  simpleExternal('Aruba', 'AP-674', ['2.4', '5', '6'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 2, ['2.4', '5']), pathGroup('six', 2, ['6'])] },
    { interface_id: 'iot-n', purpose: 'iot', requirement: 'not_part_of_wifi_antenna_solution', family: 'n', connector_label: 'N-type female', mating: 'jack',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('ble-zigbee', 1, ['2.4'])] },
    { interface_id: 'gnss-n', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'n', connector_label: 'N-type female', mating: 'jack',
      connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])] }
  ], 'Datasheet: two NF dual band (2.4/5 GHz) connectors (DB0, DB1), two NF 6 GHz connectors (6G0, 6G1), one NF 2.4 GHz IoT connector (5 dBi antenna included), one NF GPS/GNSS connector (30 dBi antenna included).');
  simpleExternal('Juniper', 'AP43E', ['2.4', '5'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA male', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] },
    { interface_id: 'scan-rpsma', purpose: 'scan_radio', family: 'rp-sma', connector_label: 'RP-SMA male', mating: 'jack', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band-scan', 2, ['2.4', '5'])] }
  ], 'Datasheet: six RP-SMA male connectors (four dual-band client; two dual-band third radio). connector_label kept as RP-SMA male (RP wording ambiguity). Mating jack from AccelTex ATS-02627 (RPSMA Plug, Installation Type Direct Connect) Compatibility listing Mist AP43e: https://www.hubbell.com/acceltex/en/products/2-45-ghz-46-dbi-white-indoor-articulating-rubber-duck-antenna-wrpsma/p/19382997.');
  simpleExternal('Juniper', 'AP63E', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])] },
    { interface_id: 'scan-n', purpose: 'scan_radio', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 2, rf_path_count: 2,
      path_groups: [pathGroup('dual-band-scan', 2, ['2.4', '5'])] }
  ], 'Datasheet: six N-type female connectors (four dual-band for client radios; two dual-band for the third radio).');
  simpleExternal('Cisco', 'IW9167E-HZ', ['2.4', '5', '6'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 8, rf_path_count: 8,
      path_groups: [
        pathGroup('dual-band', 4, ['2.4', '5']),
        pathGroup('five-six', 4, ['5', '6'])
      ] },
    { interface_id: 'gnss-tnc', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'tnc',
      connector_label: 'TNC female', mating: 'jack', connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])] }
  ], 'Shared IW9167E Heavy Duty HIG/datasheet: eight N-type female Wi-Fi ports (1-4 dual-band, 5-8 5/6 GHz) and 1x TNC female GNSS. HZ treated as same RF port map as IW9167E.');
  simpleExternal('Cisco', 'IW9165E', ['5', '6'], [
    { interface_id: 'wifi-rpsma', family: 'rp-sma', connector_label: 'RP-SMA jack', mating: 'jack', connector_count: 4, rf_path_count: 4,
      path_groups: [
        pathGroup('five', 2, ['5']),
        pathGroup('five-six', 2, ['5', '6'])
      ] },
    { interface_id: 'gnss-sma', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'sma',
      connector_label: 'SMA', mating: 'jack', connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])] }
  ], 'HIG: four RP-SMA jack connectors; ports 1-2 5 GHz 2x2 (port 1 also BLE/SIA), ports 3-4 5/6 GHz 2x2 (port 3 SIA). Separate GNSS SMA port. GNSS mating jack from Cisco IW-ANT-GNSS-SMA (SMA male) listed for IW9165E.');
  simpleExternal('Cisco', '9124AXE', ['2.4', '5'], [
    { interface_id: 'wifi-n', family: 'n', connector_label: 'N-Female bulkhead', mating: 'jack', connector_count: 6, rf_path_count: 6,
      path_groups: [
        pathGroup('dual-band', 4, ['2.4', '5']),
        pathGroup('five', 2, ['5'])
      ] }
  ], 'HIG Hardware Features: six N-Female bulkhead ports; ports 1-4 support 2.4/5 GHz, ports 5-6 support 5 GHz only.');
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
            iface({ interface_id: 'wifi-n', family: 'n', connector_label: 'N-type female', mating: 'jack', connector_count: 2, rf_path_count: 2,
              path_groups: [pathGroup('five-six', 2, ['5', '6'])], source_ids: defaultSourceIds(ap) }),
            iface({ interface_id: 'gnss-tnc', purpose: 'gnss', requirement: 'not_part_of_wifi_antenna_solution', family: 'tnc',
              connector_label: 'TNC', mating: 'jack', connector_count: 1, rf_path_count: 1, path_groups: [pathGroup('gnss', 1, [])], source_ids: defaultSourceIds(ap) })
          ]
        })
      ],
      notes: 'HIG: selectable internal directional or external N-type female ports (2x for 5/6 GHz radio) plus GNSS TNC. GNSS mating jack from HIG supported antenna ANT-GNSS-OUT-TNC= (TNC male).'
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
            iface({
              interface_id: 'wifi-rptnc',
              family: 'rp-tnc',
              connector_label: 'RP-TNC',
              mating: 'jack',
              connector_count: 4,
              rf_path_count: 4,
              path_groups: [pathGroup('dual-band', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap)
            })
          ]
        }),
        config({
          configuration_id: 'dart',
          label: 'Smart antenna connector (DART-4)',
          is_default: false,
          active_bands: ['2.4', '5'],
          external_interfaces: [
            iface({
              interface_id: 'dart',
              attachment: 'proprietary_multiport',
              family: 'dart',
              variant: 'dart-4',
              connector_count: 1,
              rf_path_count: 4,
              path_groups: [pathGroup('slot0-flexible', 4, ['2.4', '5'])],
              source_ids: defaultSourceIds(ap),
              capabilities: ['self_identifying']
            })
          ]
        })
      ],
      notes: 'Same Catalyst 9120AX Series GSG topology as 9120AXE: four RP-TNC dual-band ports and a DART-4 smart antenna connector (mutually exclusive configs). Mating jack from Cisco AIR-ANT2524Dx-R datasheet (connector type RP-TNC plug) listed for Catalyst 9120AX Series.'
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
    schema_version: '1.1.0',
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
