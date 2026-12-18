# AP Data Template Guide

Use this template when submitting new AP entries. Every factual value must come from vendor documentation.

Save `ap_data.json` as UTF-8: write characters such as °, × and é as themselves, not as `\u00b0`-style escapes, and keep the file's 2-space indentation and trailing newline. CI rejects escaped characters (`check-json-utf8.js`). Agents: see AGENTS.md.

There are two template files:

- `ap_template.json` is the core entry: the required fields plus `image_url`. Copy it and replace the sample values.
- `templates/ap_optional_fields_template.json` is a labeled example of every optional field. Add an optional field only when it applies to the AP and a vendor document states it. Do not copy the whole file into an entry.

## Core template (`ap_template.json`)

```json
{
  "vendor": "Vendor Name",
  "model": "Model Number",
  "wifi_gen_radios": "Wi-Fi 7 (2.4/5/6)",
  "spatial_streams": "2x2 / 4x4 / 4x4",
  "min_poe_class": "802.3at (Class 4)",
  "recommended_poe": "802.3bt (Class 5) PoE++ for full performance",
  "behavior_min_power": "On 802.3at (Class 4), USB and the second Ethernet port are disabled, the 5 GHz and 6 GHz radios are limited to 2x2, and maximum transmit power is reduced by 3 dB on all radios. On 802.3af (Class 3), the AP boots for staging only with all radios disabled.",
  "ethernet_ports_speed": "1× 100M/1/2.5/5 GbE (RJ45, PoE in) + 1× 1 GbE (RJ45, PoE out)",
  "antenna_type": ["Internal"],
  "form_factor": "Indoor",
  "radios_iot_features": ["BLE"],
  "datasheet_url": "https://vendor.example.com/datasheet.pdf",
  "image_url": "images/vendor/vendor-model.png",
  "dimensions": "200 x 200 x 45 mm (7.9 x 7.9 x 1.8 in)",
  "weight": "1.0 kg (2.2 lb)",
  "antenna_connectors": "None (internal antennas)",
  "operating_temp_range": "0°C to 50°C (32°F to 122°F) operating",
  "msrp": "unknown"
}
```

## Optional fields example (`templates/ap_optional_fields_template.json`)

```json
{
  "hardened": true,
  "antenna_gain_dbi": {
    "2.4": 4.5,
    "5": 5.0,
    "6": 5.5
  },
  "beamwidth": {
    "2.4": "70° x 70°",
    "5": "70° x 70°",
    "6": "60° x 60°"
  },
  "antenna_modes": [
    {
      "mode": "Dual 5 GHz",
      "antenna_gain_dbi": {
        "2.4": 4.5,
        "5-lower": 5.0,
        "5-upper": 5.2
      },
      "beamwidth": {
        "5-upper": "70° x 70°"
      }
    }
  ],
  "operating_humidity": "5% to 95% RH non-condensing",
  "ingress_protection": "IP67",
  "hazloc_certification": "Class I, Division 2, Groups A, B, C, D",
  "environmental_certifications": ["EN 50155", "IEC 61373"],
  "environmental_certifications_source": "https://vendor.example.com/datasheet.pdf",
  "supplemental_sources": [
    {
      "field": "spatial_streams",
      "url": "https://vendor.example.com/ordering-guide.pdf"
    }
  ],
  "end_of_sale_announcement_date": "February 7, 2025",
  "end_of_sale_date": "August 7, 2025",
  "end_of_support_date": "2030-08-07",
  "end_of_sale_url": "https://vendor.example.com/eol-notice",
  "manufacturer_suggested_replacement": "AP-655, AP-675",
  "in_box": [
    {
      "item": "Mounting bracket",
      "part_number": "AIR-AP-BRACKET-1",
      "qty": 1
    }
  ],
  "in_box_source": "https://vendor.example.com/quick-start-guide.pdf",
  "in_box_condition": "Ready to Go option"
}
```

## Required fields

`validate-data.js` fails an entry that lacks any of these or gives one the wrong type:

- Non-empty strings: `vendor`, `model`, `wifi_gen_radios`, `spatial_streams`, `min_poe_class`, `recommended_poe`, `behavior_min_power`, `ethernet_ports_speed`, `form_factor`, `datasheet_url` (https), `dimensions`, `weight`, `antenna_connectors`, `operating_temp_range`, `msrp`
- Arrays: `antenna_type` (non-empty), `radios_iot_features` (may be `[]`)

Every other field is optional. `image_url` is optional because some APs have no vendor image; give it whenever one exists.

## Field Descriptions

### Identity

- **vendor**: Manufacturer name (e.g., "Cisco", "Aruba", "Juniper")
- **model**: Model number/name (e.g., "AP-615", "9178I", "AP45")

### Wi-Fi Specifications

- **wifi_gen_radios**: One Wi-Fi generation (the newest the AP's client radios support), then the bands in parentheses. Formats in use:
  - `"Wi-Fi 6 (2.4/5)"`: dual-band Wi-Fi 6
  - `"Wi-Fi 6 (2.4/5/5)"`: Wi-Fi 6 with a second 5 GHz radio
  - `"Wi-Fi 6E (2.4/5/6)"`: tri-band Wi-Fi 6E
  - `"Wi-Fi 7 (2.4/5)"`: Wi-Fi 7 with no 6 GHz radio
  - `"Wi-Fi 7 (2.4/5/6)"`: tri-band Wi-Fi 7
  - `"Wi-Fi 7 (5/6 Low/6 High)"`: separate 6 GHz low and high radios, as the vendor names them
  - `"Wi-Fi 7 (2.4/5 or 2.4/6)"`, `"Wi-Fi 7 (2.4/5 or 5/6)"`: two radios where one switches bands; list the band pairs the vendor documents, joined by "or"
  - `"Wi-Fi 6 (2.4/5 or 5/5)"`, `"Wi-Fi 6 (2.4/5 or 2.4/5/5)"`, `"Wi-Fi 6E (5/5 or 5/6)"`, `"Wi-Fi 7 (2.4/5 or 5/5 or 5/6)"`, `"Wi-Fi 6E (2.4/5 or 2.4/6 or 5/6)"`: the same rule with three documented band sets
  - `"Wi-Fi 7 (2.4/5 or 5/5 or 5/6 or 2.4/6)"`: the same rule with four documented band sets (Extreme AP3020)
  - `"Wi-Fi 7 (5/5/5/6 or 5/5/6/6)"`, `"Wi-Fi 7 (5/5)"`, `"Wi-Fi 6E (2.4/5/5/6)"`: one entry per radio when the AP has more than one radio in a band
  - Do not combine generations (no `"Wi-Fi 6/7"`). Older standards use the IEEE name, e.g. `"802.11g"`.
  - The Finder reads the generation and whether a 6 GHz radio is present from this field. A new format makes `test-wifi-filter.js` fail until a test case is added for it.

- **spatial_streams**: MIMO configuration per band
  - Format: `"2x2 / 2x2"` for dual-band (2.4 / 5 GHz)
  - Format: `"4x4 / 4x4 / 4x4"` for tri-band (2.4 / 5 / 6 GHz)
  - Format: `"4x4 / 4x4+4x4 (dual 5 GHz) / 4x4"` for quad-radio with dual 5 GHz
  - Keep `x` in stream counts. The multiplication sign `×` is for Ethernet port counts only.

### Power over Ethernet (PoE)

- **min_poe_class**: A single value, `"802.3xx (Class N)"`. This is the lowest class that serves clients. Staging-only power is noted in `behavior_min_power`, not here.
  - Examples: `"802.3af (Class 3)"`, `"802.3at (Class 4)"`, `"802.3bt (Class 5)"`
  - When the vendor names the standard but no class, write `"802.3bt (class not stated)"` (or af/at). Do not work out a class from a wattage. Put the vendor's own term, such as Ubiquiti's "PoE++", in `behavior_min_power`.

- **recommended_poe**: `"802.3xx (Class N)"` plus a qualifier.
  - Example: `"802.3bt (Class 5) PoE++ for full performance"`

- **behavior_min_power**: Must open with `"On 802.3xx (Class N)"` for the `min_poe_class` level, then lower (staging) or higher classes after that. Two other openings are accepted: `"On a single 802.3xx (Class N)"` for APs that also take a second cable, and `"802.3xx (Class N) is required"` when no lower class serves clients. `validate-data.js` checks the opening. State specifics: streams per radio, ports disabled, uplink speed, USB, PoE-out, Tx/EIRP figures, and IoT or scanning radios. No hedges (`may`, `could`, `some features`). No cross-references to other models. Use PD-side wattage when the vendor documents it; otherwise use the vendor's figure.
  - Example: `"On 802.3at (Class 4), USB and the second Ethernet port are disabled, the 5 GHz and 6 GHz radios are limited to 2x2, and maximum transmit power is reduced by 3 dB on all radios. On 802.3af (Class 3), the AP boots for staging only with all radios disabled."`

- **Aruba IPM**: Describe IPM disabled first, then: `"With IPM enabled, the AP starts unrestricted and applies [documented reductions] in the configured priority order to stay within the [class] budget."`

### Network Interfaces

- **ethernet_ports_speed**: Ethernet port specifications
  - Use `×` for counts, with a space after it: `"1× 1 GbE"`, not `"1x"` or `"1×1GbE"`.
  - Express speeds in GbE with a space before the unit: `"1× 100M/1/2.5/5 GbE (RJ45, PoE in) + 1× 1 GbE (RJ45)"`.
  - In a multi-speed list, write megabit rates as `10M` or `100M` and gigabit rates as bare numbers, with one `GbE` at the end of the list.
  - Convert BASE-T names when the mapping is unambiguous: `100/1000/2500BASE-T` becomes `100M/1/2.5 GbE`. `10/100/1000BASE-T` becomes `10M/100M/1 GbE`.
  - Leave a speed string unchanged when the unit is ambiguous, and flag it for review.
  - Include PoE role, connector, and SFP when the datasheet states them.

### Antenna Information

- **antenna_type**: An array. Allowed values:
  - `"Internal"`: integrated omnidirectional antenna
  - `"Directional"`: integrated directional or sector antenna
  - `"External"`: connectorized antenna
  - One value is the normal case: `["Internal"]`.
  - A model that ships as one type or the other gets both values, for example `["Directional", "External"]`.
  - Hybrids whose antennas are used simultaneously take their predominant type, not both.
  - Keep descriptive detail (dynamic, 60°, HazLoc, connector family) in `antenna_connectors`, not in `antenna_type`.
  - Always an array. The validator rejects a plain string.

- **antenna_gain_dbi**: Gain for the AP's default radio and antenna mode. Optional. Omit the field when the datasheet does not state it.
  - Shape: `{"2.4": 4.5, "5": 5.0, "6": 5.5}`
  - Keys in this order: `"2.4"`, `"5"`, `"6"`. Include only bands the default mode uses.
  - Values are numbers. dBi is implied.

- **beamwidth**: Beamwidth for the same default mode. Optional.
  - Normally flat per band: `{"2.4": "70° x 70°", "5": "70° x 70°", "6": "60° x 60°"}`.
  - Format: `"azimuth° x elevation°"`.
  - Same band-key order as gain: `"2.4"`, `"5"`, `"5-lower"`, `"5-upper"`, `"6"`.
  - It may be nested by mode name when the vendor presents beamwidth per antenna mode and no single default mode is documented. Keep every mode. Do not move those modes into `antenna_modes`, and do not pick a default mode.
  - Nested example: `{ "wide": { "2.4": "70° x 70°", "5-lower": "35° x 35°", "5-upper": "35° x 35°", "6": "70° x 35°" }, "narrow_boresight": { "...": "..." }, "front_and_back": { "...": "..." } }`.
  - Use `"5-lower"` and `"5-upper"` for a split 5 GHz band. `"5_low"` and `"5_high"` are not keys.
  - The detail and compare views show a nested beamwidth as one row per mode, labeled by mode name: Wide beamwidth, Narrow boresight beamwidth, Front and back beamwidth.

- **antenna_modes**: Optional array for any alternate radio or antenna mode whose gain or beamwidth differs from the default. Never drop an alternate mode.
  - Use this for dual 5 GHz, selectable beamwidth, and switchable gain.
  - Every sub-field except `"mode"` is optional.
  - Band keys allowed in any gain or beamwidth object: `"2.4"`, `"5"`, `"5-lower"`, `"5-upper"`, `"6"`.
  - Use `"5"` for a full-band 5 GHz radio. Use `"5-lower"` and `"5-upper"` when the vendor splits the band.
  - Example: `{ "mode": "Dual 5 GHz", "antenna_gain_dbi": { "2.4": 5.0, "5": 5.8, "5-upper": 10.5 } }`
  - Filters and sorting use the default `antenna_gain_dbi` only. The detail and compare views show each mode under the gain and beamwidth rows, labeled by mode name.

- **antenna_connectors**: Connector types and count.
  - Integrated antennas: `"None (internal antennas)"`. Keep a more specific parenthetical when the datasheet distinguishes them, such as `"None (internal directional antennas)"`.
  - Do not use `"N/A"` or `"none"`.
  - External examples: `"4× RP-SMA"`, `"8× N-type"`.

### Physical Specifications

- **form_factor**: `"Indoor"`, `"Outdoor"`, or `"Wallplate"`. Do not put hardened, ruggedized, or HazLoc in this field.

- **hardened**: Optional boolean. Set `true` when the vendor's datasheet or installation guide, for that model, does either of these:
  - calls the model itself hardened (for example "hardened" or "indoor hardened" in the model's own description; a series title alone is not enough), or
  - lists at least one of: a hazardous-location certification (Class I, Division 2 (C1D2), ATEX, or IECEx); a rail certification (EN 50155 or EN 50121); or a named shock or vibration standard (for example IEC 60068, IEC 61373, or MIL-STD-810).

  Words like "ruggedized" or "industrial" without one of those are not enough. A hardened AP keeps its base `form_factor` (for example `"Indoor"`). Omit the field otherwise. Do not set `false`. The table, detail, and compare views show it as hardened only when it is `true`.

- **dimensions**: Metric first. Imperial, when the vendor states it, goes in parentheses.
  - `"200 x 200 x 45 mm (7.9 x 7.9 x 1.8 in)"`
  - Use ` x ` between dimensions and a space before the unit (`45 mm`, not `45mm`).
  - If only imperial is documented, leave it and flag the entry for review. Do not invent a metric conversion.
  - Keep axis labels such as `(L)`, `(W)`, and `(H)` when dropping them would hide which dimension is which.

- **weight**: Metric first, imperial in parentheses. A space before the unit. `lb`, not `lbs`.
  - `"1.0 kg (2.2 lb)"` or `"500 g"`
  - If only imperial is documented, leave it and flag the entry. Do not invent a metric conversion.

- **operating_temp_range**: Temperature only. Put the unit on both ends of each range: `"0°C to 50°C (32°F to 122°F)"`, not `"0° to 50°C"`. Humidity, IP, and NEMA text belong in the fields below.
  - Celsius first when both units are documented: `"0°C to 50°C (32°F to 122°F) operating"`.
  - Keep storage ranges and solar-load qualifiers.
  - Use an ASCII hyphen for negative temperatures, not the Unicode minus sign.
  - Do not add the word `"operating"` when the source string does not use it.
  - Example: `"0°C to 50°C operating"` or `"-40°C to +65°C operating; -40°C to +70°C storage"`.

- **operating_humidity**: Optional. The vendor's humidity figures in one format: `"5% to 95% RH non-condensing"` (a range), `"95% RH non-condensing"` or `"Up to 95% RH non-condensing"` (a single value). Write `RH`, use `to` (not a dash), spell `non-condensing` with a hyphen and no parentheses, and keep any vendor qualifier after it (for example `internal` or `(operating and storage)`). Do not add `non-condensing` when the vendor doesn't say it. Omit the field when the vendor does not document humidity. The detail and compare views show it as **Operating Humidity** only when it is present.
  - Format: `"X% to Y% RH non-condensing"`, with the word `"to"` and a percent sign on both numbers.
  - Example: `"5% to 95% RH non-condensing"`.

- **ingress_protection**: Optional. The vendor's stated enclosure rating. Keep a NEMA rating in this same string when the vendor states it together with the IP rating, for example `"IP66/67"` or `"IP67 / NEMA 4 enclosure"`. Omit the field when the vendor does not document an enclosure rating. The detail and compare views show it as **Ingress Protection** only when it is present.

- **hazloc_certification**: Optional. The vendor's stated certification string, for example `"Class I, Division 2, Groups A, B, C, D"`. Omit the field when the AP has no hazardous-location certification. The detail and compare views show it only when it is present.

- **environmental_certifications**: Optional array. The hazardous-location, rail, and shock or vibration standards the vendor's datasheet or installation guide lists for the model, each written the way the vendor writes it, for example `["EN 50155:2017", "EN 50121-4:2016", "IEC 61373 ed2:2008"]`. Leave out safety, EMC-only, and radio approvals (UL 62368, FCC, CE) and the IP rating, which has its own field. Omit the field when the vendor lists none. These are the certifications that make an AP `hardened` under the certification rule.

- **environmental_certifications_source**: Required with `environmental_certifications`. The https URL of the vendor document the list came from.

### Features

- **radios_iot_features**: Array of IoT and additional radio features
  - Common values: `"BLE"`, `"Zigbee"`, `"GPS/GNSS"`, `"802.15.4 IoT radio"`, `"Scanning radio"`, `"UWB"`
  - Use an empty array `[]` if none. The site treats `[]` as "none" and hides the row; it is not reported as missing.

### References

- **datasheet_url**: Link to the official datasheet or product page

- **supplemental_sources**: Optional array. Values may come from any vendor-hosted English document; when a value is not from datasheet_url, list the field and its source in supplemental_sources.
  - Shape: `[{ "field": "spatial_streams", "url": "https://vendor.example.com/datasheet.pdf" }]`, one object per field and document, following the `*_source` pattern (`in_box_source`, `environmental_certifications_source`).
  - `field` is the top-level field name the value fills. `url` is the https URL of the vendor document, with no tracking parameters. List a field also when a second vendor document confirms a value the datasheet_url document leaves unclear (for example `antenna_type`).
  - If two vendor documents disagree, keep the datasheet_url value.
  - No third-party, reseller, or staging hosts.

- **image_url**: Path to the product image
  - Format: `"images/vendor/vendor-model.png"`
  - Use a lowercase vendor name and model
  - Supported formats: `.png`, `.jpg`, `.jpeg`

- **msrp**: Stored, not shown. The table, finder, compare view, and detail page do not display it.
  - Format: `"$1,000"` or `"unknown"` if not available
  - Use `"~$1,000"` for approximate prices

### 6 GHz regulatory (Optional)

Store what the regulator's grant lists for 6 GHz operation. Do not store an LPI/SP verdict; the site derives display text from `equipment_classes`.

- **regulatory_6ghz**: Optional object with `us` and/or `ca` arrays (omit a country when unchecked).
  - US entry: `{ "fcc_id", "equipment_classes", "grant_url", "checked", "evidence"? }`
    - `equipment_classes` copies FCC codes from the grant (e.g. `["6ID"]`, `["6SD"]`, or both). Map grant class descriptions using the FCC Equipment Class list (`6ID` = 15E 6 GHz Low Power Indoor Access Point; `6SD` = 15E 6 GHz Standard Power Access Point; `6PP` = 15E 6 GHz Subordinate Indoor Device, displayed as Subordinate (LPI)). Do not infer a missing class from absence.
    - For external-antenna variants that share a grant with an internal-antenna model, omit `6ID` from displayed `equipment_classes` (47 CFR 15.407(a)(10) requires a permanently attached integrated antenna for LPI) and quote the shared grant's full class list in `regulatory_6ghz_notes`.
    - When a model has its own FCC ID, its grant classes stand as recorded: the FCC only issues `6ID` when that model's 6 GHz antennas are permanently attached. Only infer a model's classes from its antennas when it shares a grant with other models.
    - For a shared grant, what decides LPI is whether the antennas used by the 6 GHz radio are permanently attached, not whether the model has external connectors for other bands (for example FAP-433G keeps `6ID`: its RP-SMA connectors are 2.4/5 GHz only).
    - Read the notes on every grant under the FCC ID, not only the 6 GHz grants. A permissive change can add a model with bands disabled (for example "U-NII Bands 4-8 disabled via software"). If no later grant or exhibit covers that model for 6 GHz, record no US classes and quote the note. A later grant that does cover it (check the Multiple Model Declaration and test report exhibits) supersedes the note.
    - `grant_url` is an apps.fcc.gov URL that displays the grant. Never cite third-party mirrors.
    - `checked` is an ISO date (`YYYY-MM-DD`) when the grant was verified.
    - `evidence` (optional, for shared FCC IDs): `"grant_notes"` when the model is named in application Notes or grant comments; `"exhibits_only"` when it appears only in exhibit titles/filenames.
    - `variant` (optional): short SKU/placement label from the grant text when a model has more than one US grant (e.g. `"indoor"`, `"outdoor"`). The site shows `United States (indoor, UDX-…)`.
  - Site display: detail/compare show a **6 GHz power modes** row (LPI / SP / Subordinate pills from `equipment_classes`) after Wi-Fi Generation & Radios — not a separate bottom section. SP still depends on vendor software and AFC; the info control explains that.
  - Canada entry: `{ "ic_id", "rel_6ghz_info", "rel_url", "checked", "evidence"?, "ised_technologies"? }`
    - `rel_6ghz_info` is what the ISED Radio Equipment List shows for 6 GHz, verbatim. Prefer the distinct RSS-248 Emission Details **Technology** values joined with `"; "` when present. When the IC ID is on REL but has no RSS-248 (6 GHz) emission rows (no RSS248 Specification links and no emission frequency overlapping 5925–7125 MHz), use `"Not listed for 6 GHz in Canada (ISED)"`.
    - `rel_url` must be a stable ISED REL URL (ised-isde.canada.ca or sms-sgs.ic.gc.ca). Prefer the REL search page `https://sms-sgs.ic.gc.ca/equipmentSearch/searchRadioEquipments` — do not store session URLs with `execution=` parameters (they expire). The site shows the IC ID next to the link so readers can look the listing up.
    - `ised_technologies` (optional): distinct RSS-248 Emission Details **Technology** values from the REL (e.g. `["Low-power indoor access point"]`). Omit when there are no RSS248 rows / not listed for 6 GHz.
    - `evidence` (optional): `"direct"` when the model's HVIN/PMN appears on the REL certification; `"shared_hardware"` when the model shares an FCC ID (and hardware) with another listing and ISED names only the twin — put a short note in `regulatory_6ghz_notes` (e.g. same hardware/FCC ID as Meraki CW9164I; ISED lists it under the CW9164I name). Do not use `shared_hardware` for name-only matches without a shared FCC ID.
    - Empty REL search or detail results are not negatives: retry at least twice a few minutes apart before recording not found / not listed. Mark retries in the research notes.
    - Leave models without a confirmed IC ID without a `ca` entry (omit Canada entirely) — no placeholder IC IDs.
  - Multiple IDs for one model (e.g. indoor and outdoor) are separate array entries.
- **regulatory_6ghz_notes**: Optional array of `{ "note", "source_url" }`. A vendor note's source must be the vendor's own site; an FCC note's source is the grant (apps.fcc.gov) or the rule (ecfr.gov). Quote short, clean sentences, never FCC boilerplate (CC:, EP:, MO:, the drone and vehicle cautions).
- **New 6 GHz APs**: every new AP with 6 GHz needs a `regulatory_6ghz` lookup before it's complete. When an AP is added without one, list it in the run summary as "needs FCC lookup" so the 6 GHz power modes row doesn't stay blank.

### End of Sale Information (Optional)

- Each date is written `"August 7, 2025"` or `"2025-08-07"`. When the vendor attaches a qualifier to the date, keep it verbatim after the date and a space, for example `"December 31, 2026 or till stocks last"`. The qualifier starts with a word or a parenthesis, not another number or date. The date must exist on the calendar: `"February 29, 2024"` passes, `"February 29, 2026"` and `"April 31, 2026"` fail.
- **end_of_sale_announcement_date**: Date the end of sale was announced
  - Format: `"February 7, 2025"` or `"2025-02-07"`
- **end_of_sale_date**: Date the product reached end of sale
  - Format: `"August 7, 2025"` or `"2025-08-07"`
- **end_of_support_date**: Date vendor support ends
  - Format: `"August 7, 2030"` or `"2030-08-07"`
- **end_of_sale_url**: URL of the official end-of-sale notice
- **manufacturer_suggested_replacement**: Replacement model or models
  - `"AP-655"` or `"AP-655, AP-675"`
  - `"None"` when the manufacturer explicitly states there is no replacement
  - Omit the field when replacement information is not available

## In the box and mounting

These fields cover two things: what ships with an AP, and the mounting parts you can order for it. Every value must trace to a vendor document (install guide, quick start guide, or ordering guide). If a document does not say it, it does not go in.

### `in_box` (on the AP entry in ap_data.json)

| State | Meaning |
|---|---|
| `in_box` absent | Not checked yet. The AP belongs on the to-check list. |
| `in_box: []` | The vendor document lists nothing that ships unconditionally beyond the AP. This includes guides where every package line is "orderable" or "if selected when you order". |
| `in_box: [ ... ]` | Everything the document lists as in the box. |

Rules:

- `in_box_source` is required whenever `in_box` is present, including the empty array. A confirmed empty box still needs a document behind it.
- List everything the document says ships, not only mounts: brackets, clips, screws, cable glands, grounding lugs, and so on.
- Paperwork the document lists (quick start guide, regulatory flyer, warranty statement, pointer card) is listed too.
- A line written as one kit with its contents (for example "Grounding lug kit (including a grounding lug and an M4 x 8 screw)" or "wall-mount anchor kit, including two screws and wall-mount anchors") stays one item. This differs from a heading that groups separate lines, which is dropped.
- `item` is the document's wording, verbatim.
- `part_number` is always present. Use `null` when the document publishes no number. Never use an empty string.
- When a vendor document misprints a part number, use the correct number and say in the matching mount record's notes where the misprint appears.
- `qty` is omitted when the document gives no count. Do not default a missing count to 1.
- When a document groups parts under a heading ("Default mounting brackets:", "Mount Kit", "Gift Box"), list the parts and drop the heading. Name each part from the same document's Brackets and Clips table when it has one.
- `in_box_condition` (optional, on the AP entry) is one string naming a condition the document attaches to the whole list, e.g. `"Ready to Go option"`. Omit it when the list is unconditional. Configure-to-order guides use `[]` instead, not a condition.

See `templates/in_box_template.json`.

### mounts.json (one record per orderable mounting part)

| Field | Required | Notes |
|---|---|---|
| `id` | Yes | Stable slug, lowercase with hyphens. Derived once from the first published part number (or vendor plus name when none is published) and never renamed, even if a part number changes later. |
| `part_numbers` | Yes | Every published number, each as `{ "vendor", "part_number" }`, verbatim. Include Cisco spare SKUs with the trailing `=` alongside the base number when both are published. Use `[]` when no number is published. A part number belongs to one record only. |
| `name` | Yes | Short descriptive name. |
| `mount_type` | Yes | Array. A part that does more than one job lists each, e.g. `["wall", "pole", "articulating"]`. |
| `environment` | No | `indoor`, `outdoor`, or `both`, from the mount's own document. Never copied from the AP. Omit when the document is silent. |
| `rail_width` | No | T-bar mounts only. Number as printed, unit written as `in` or `mm`: `"9/16 in"`, `"1 ½ in"`, `"24 mm"`. Never convert between units. Omit when not stated. |
| `rail_style` | No | T-bar mounts only. `flush`, `recessed`, or both. Omit when not stated. |
| `compatible_aps` | Yes | Site slugs (e.g. `cisco-cw9176i`). Only models a document names. |
| `sources` | Yes | Array of `{ "url", "doc", "aps" }`. `aps` lists which compatible APs that document supports. Every slug in `compatible_aps` must appear in at least one source. |
| `notes` | No | Omit when there is nothing to say. |

#### `mount_type` values

Surface: `ceiling_tbar`, `hard_ceiling`, `wall`, `pole`, `desk`, `strand`, `din_rail`, `beam`, `threaded_rod`
Form: `articulating`, `enclosure`, `adapter`

`adapter` covers a part that cannot mount the AP by itself: it joins the AP or its bracket to another bracket, or to a surface the bracket alone cannot reach. When it joins to a surface, an adapter also lists that surface, for example `["beam", "adapter"]` or `["threaded_rod", "adapter"]`. Flush and recessed are `rail_style` values, not mount types. `beam` is a clip or bracket that fastens the AP to a structural beam. `threaded_rod` is a bracket or adapter that hangs the AP from a threaded rod. Add a new type only when a real part does not fit any of these.

#### Compatibility rules

- A mount record is created only when a document names at least one AP model. When a document says a mount fits an entire family, list every in-scope model in that family. Add that document as a source with those models in `aps`, and quote the family wording in `notes`. "All C-series APs" and a compatibility list that prints "T350" are family statements.
- When two places in one document disagree about whether a model fits a mount, leave that model off and quote both places in the to-check list. A summary table that says yes does not override a procedure or table that says no. When two documents disagree, keep the model only on a mount that no document contradicts for it.
- Cisco and Cisco Meraki listings are separate records for the same hardware. A bracket that fits the hardware is listed on both slugs. The maintainer's local mount check warns when only one twin is listed.
- When a second document adds compatibility for another AP, add a new entry to `sources` with that AP in its `aps` list.

#### Out of scope

Color, finish, and price.

See `templates/mount_template.json`. The example values there are illustrative only.

## Validation

`validate-data.js` and `validate-site.js` run on every pull request. Besides field shapes, they enforce:

- **Required fields** (listed above), with the right types. Fields the guide does not document are rejected.
- **min_poe_class** is exactly one of `"802.3af (Class 0)"` to `"802.3af (Class 3)"`, `"802.3at (Class 4)"`, `"802.3bt (Class 5)"` to `"802.3bt (Class 8)"`, or `"802.3af/at/bt (class not stated)"` (one standard). `"N/A"` is allowed only for an AP with no PoE input, and its `behavior_min_power` then opens `"Not applicable:"`. Anything else fails, including two standards in one value or extra words such as `PoE+`, which belong in `behavior_min_power`.
- **Lifecycle dates** are written `"August 7, 2025"` or `"2025-08-07"`, optionally followed by the vendor's own qualifier (see End of Sale Information). Anything else fails.
- **URLs** in any field, including `mounts.json` sources, use https, are on a vendor-owned domain (the list is in `.github/scripts/lib/url-rules.js`), are not on a staging host (`sandboxenv.`, `staging.`, and similar), and carry no tracking parameters (`utm_*`, `trk`, `gclid`, and similar).
- **in_box_source** is present whenever `in_box` is, including `[]`.
- **supplemental_sources** has the `{ "field", "url" }` shape, names fields the entry has, and does not repeat `datasheet_url`.
- **Temperatures**: in `operating_temp_range`, each Celsius value and its Fahrenheit equivalent agree within 2 degrees. When the vendor document itself prints a wrong conversion, keep the vendor's text verbatim and add a record to `data/known-vendor-errata.json` (AP slug, field, `type`, the exact text, the vendor URL, and whether it has been confirmed against that URL). `type` is `"temperature"` (field `operating_temp_range`) or `"dimensions"` (field `dimensions`). The temperature check reads only `"temperature"` records; every record of either type must still appear verbatim in its entry, or the build fails. A listed record is accepted; any new, unlisted mismatch fails. If the mismatch is our transcription error, fix the data instead.
- **Mounts**: `sources` is required, every slug in `compatible_aps` appears in at least one source's `aps`, `mount_type` values come from the list above, and `part_numbers` may be `[]`.
- **Warnings** do not fail the build: a `wifi_gen_radios` that does not name a generation, and an errata record not yet confirmed against its vendor URL.
- `test-validate-data.js` breaks a copy of the data once per rule to check that each rule still fires.

## Notes

- Strings are the default. Arrays: `antenna_type`, `radios_iot_features`, `antenna_modes`, `in_box`, `environmental_certifications`, `supplemental_sources`, `regulatory_6ghz_notes`. Objects: `antenna_gain_dbi`, `beamwidth`, the gain or beamwidth object inside a mode, and `regulatory_6ghz`.
- `hardened`, `operating_humidity`, `ingress_protection`, `hazloc_certification`, `environmental_certifications` (with its source), `supplemental_sources`, `antenna_modes`, `in_box`, `in_box_source`, `in_box_condition`, `regulatory_6ghz`, and `regulatory_6ghz_notes` are omitted when they do not apply. `hardened` is omitted rather than set to `false`. `in_box: []` means the document lists nothing that ships unconditionally. Do not set the other optional fields to empty strings or empty arrays just to hold a place.
- Use `"unknown"` for a missing `msrp`. The site does not display that field.
- Do not infer a number, temperature, certification class, or antenna type that the vendor documentation does not state.
- Every factual value comes from a vendor-hosted English document. The datasheet_url document is the default source; anything else is listed in `supplemental_sources`.
