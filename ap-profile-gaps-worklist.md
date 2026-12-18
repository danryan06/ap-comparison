# AP profile gaps worklist

Branch: `cursor/ap-profile-gaps-worklist-6a9b`

Repo: ap-comparison (profile source). Edit `.github/scripts/lib/build-ap-rf-source.js` and/or `data/antenna-compatibility/ap_rf_profiles_source.json`, regenerate `exports/antenna-compatibility/v1/ap-profiles.json` with `generate-ap-rf-export.js`, and run every validator in `.github/workflows/validate-data.yml`. Do not edit the antenna-comparison pinned copy; Dan re-pins after merge.

## Conventions (connector_label + mating)

Replaces the old `gender` field and the #152 body wording.

- Store `connector_label` as the datasheet's words verbatim (for example "RP-SMA jack", "RP-SMA male", "N-type female", or just "RP-SMA"). Sites display that label.
- Store `mating` as `plug`, `jack`, or `null` for matching only (never displayed).
- Map "jack"/"plug" from the document directly. Map "male"/"female" on N or SMA by usual convention (N female = jack).
- On RP-SMA and RP-TNC, male/female are ambiguous: leave `mating` null unless the vendor's listed mating antenna settles it, and note that in the source note.
- If the sheet says only "RP-SMA" or "N-type", set that as `connector_label` and leave `mating` null.

## Baseline (export on main before fill)

- Profiles: **88** (complete **35**, incomplete **53**)
- Incomplete = any hard field still missing (family, connector_label, path_groups, or empty path_groups.bands)

Step 3 rebuilds the antenna-comparison index locally against the new export and reports before/after `direct_fit`, `review_required`, and APs with no checkable fit.

---

## 2.1 Connector type unknown / uncheckable (plus AP5022FX bands)

First confirm the model really has external antenna ports. Some may be integrated-antenna models that should not list as external, or may have external ports only on a variant. Say which in the PR.

| AP | What's missing today | Planned document(s) |
|---|---|---|
| `allied-telesis:tq7403` | `wifi-unknown.connector.family`, `path_groups` (count 2 placeholder; family unpublished) | TQ7403 User Guide (states N-type female for 2.4/5 dual-band): https://docs.alliedtelesis.com/en-us/tq7403-user-guide/ati-tq7403-ug.pdf ; Installation Guide: https://docs.alliedtelesis.com/en-us/tq7403-tq7403-r-installation-guide/ati-tq7403-ig.pdf ; QIG already on profile: https://www.alliedtelesis.com/sites/default/files/file/2024-05/ati-tq7403-qig.pdf |
| `cisco-meraki:mr86` | `wifi-unknown.connector.family`, `path_groups` (count 1 placeholder) | MR86 Installation Guide (4x N-type female, all dual-band): https://documentation.meraki.com/Wireless/Install_and_Get_Started/Installation_Guides/MR86_Installation_Guide ; Datasheet: https://documentation.meraki.com/Wireless/Product_Information/Overviews_and_Datasheets/MR86_Datasheet ; Meraki Antenna FAQ: https://documentation.meraki.com/Wireless/Operate_and_Maintain/FAQs/Frequently_Asked_Questions_regarding_Cisco_Meraki_Antennas |
| `cisco:9124axe` | `wifi-unknown.connector.family`, `path_groups` (count 1 placeholder) | Catalyst 9124AX HIG Hardware Features (6x N-Female bulkhead; ports 1-4 dual-band, 5-6 5 GHz only): https://www.cisco.com/c/en/us/td/docs/wireless/access_point/9124ax/install-guide/b-hig-9124ax/hardware-features.html ; Datasheet already on profile |
| `meter:mw09` | `wifi-unknown.connector.family` (path_groups already 2x 2.4 + 2x 5) | Meter MW09 hardware docs: https://docs.meter.com/hardware/access-points/mw09 (connector type unpublished on catalog text; confirm if any vendor doc states family/gender) |
| `tp-link-omada:eap603-outdoor` | `wifi-unknown.connector.family`, `path_groups` | Omada product specifications: https://www.omadanetworks.com/en/business-networking/omada-wifi-outdoor/eap603-outdoor/#specifications ; look for Omada datasheet / install guide PDF if specs omit connector family |
| `tp-link-omada:eap625-outdoor-hd` | `wifi-unknown.connector.family` (2 dual-band paths present) | Specs: https://www.omadanetworks.com/en/business-networking/omada-wifi-outdoor/eap625-outdoor-hd/#specifications ; Omada datasheet/install PDF if needed |
| `tp-link-omada:eap668-outdoor-hd` | `wifi-unknown.connector.family` (4 dual-band paths present) | Specs: https://www.omadanetworks.com/en/business-networking/omada-wifi-outdoor/eap668-outdoor-hd/#specifications ; Omada datasheet/install PDF if needed |
| `tp-link-omada:eap725-outdoor` | `wifi-unknown.connector.family`, `path_groups` | Specs: https://www.omadanetworks.com/en/business-networking/omada-wifi-outdoor/eap725-outdoor/#specifications (notes external omni + internal directional; confirm which ports are external) |
| `tp-link-omada:eap775-outdoor` | `wifi-unknown.connector.family` (2 dual-band paths; 6 GHz internal) | Datasheet PDF: https://static.tp-link.com/upload/product-overview/2026/202605/20260522/Datasheet_EAP775-Outdoor%20v1.pdf |
| `ubiquiti:u7-industrial` | `wifi-unknown.connector.family`, `path_groups` (count 1 placeholder) | UniFi tech specs: https://techspecs.ui.com/unifi/wifi/u7-industrial ; confirm external omni option vs integrated directional + reflectors; need vendor doc that names connector family/count (U7 Outdoor sister model uses 2x RP-SMA) |
| `ubiquiti:u7-pro-outdoor` | `wifi-unknown.connector.family`, `path_groups` (count 1 placeholder) | UniFi tech specs: https://techspecs.ui.com/unifi/wifi/u7-pro-outdoor-us ; confirm external omni option vs directional internal; need vendor doc that names connector family/count |
| `extreme:ap5022fx` | `breakout.path_groups.mode-only.bands` empty (dual-band and six groups already filled) | AP5022 / AP5022FX Installation Guide antenna connectors (Mode 2 dual 5 GHz / Mode 3 dual 6 GHz use ports 9-12): https://documentation.extremenetworks.com/AP5022%20AP5022FX%20AP5022S6D%20Installation%20Guide/Wireless/Wireless_Hardware/ap5022_access_point_installation_guide/antenna_connectors.shtml ; PDF: https://documentation.extremenetworks.com/AP5022%20AP5022FX%20AP5022S6D%20Installation%20Guide/downloads/AP5022_AP5022FX_AP5022S6DInstallation_Guide.pdf ; Wi-Fi 7 Antenna Guide: https://documentation.extremenetworks.com/Wi-Fi7%20Antenna%20Guide/downloads/Wi-Fi7_Antenna_Guide.pdf |

Notes for Step 2.1:
- Record family, count, gender, and path_groups only when the vendor document states them.
- For hybrid internal+external models (Ubiquiti U7 Industrial / U7 Pro Outdoor, TP-Link EAP725/EAP775), say in the PR whether external ports are always present, optional, or software-switched, and whether the export should keep an external interface.
- Meter MW09: if no vendor doc states connector family, leave family unpublished / null and list it.

---

## 2.2 Missing path_groups (radio/band map)

| AP | What's missing today | Planned document(s) |
|---|---|---|
| `arista:c-230e` | `wifi-rpsma.path_groups` empty (also gender; see 2.3). Family rp-sma, count 6 | C-230E datasheet: https://www.arista.com/assets/data/pdf/Datasheets/Arista-C-230E-Datasheet.pdf ; Arista Antenna Selection Guide: https://www.arista.com/assets/data/pdf/Datasheets/Antenna-Selection-Guide.pdf |
| `arista:o-235e` | `wifi-n.path_groups` empty (also gender). Family n, count 6 | O-235E datasheet: https://www.arista.com/assets/data/pdf/Datasheets/Arista-O235E-Datasheet.pdf ; Antenna Selection Guide (above) |
| `cisco:9120axp` | `dart.path_groups` empty; `wifi-rptnc.path_groups` empty; RP-TNC gender (see 2.3). RP-TNC count still placeholder 1 | Same Catalyst 9120AX Series datasheet as 9120AXE: https://www.cisco.com/c/en/us/products/collateral/wireless/catalyst-9120ax-series-access-points/datasheet-c78-742115.html ; 9120AX Getting Started Guide: https://www.cisco.com/c/en/us/td/docs/wireless/access_point/9120ax/quick/guide/ap9120ax-getstart.html ; RP-TNC/DART note: https://www.cisco.com/c/en/us/support/docs/wireless/catalyst-9120axe-access-point/221864-configure-rp-tnc-antennas-on-c9115axe-c9.html ; confirm whether AXP path map matches AXE or differs |
| `cisco:iw9165d` | `wifi-n.path_groups` empty; Wi-Fi N + GNSS TNC genders (see 2.3). Config `external-n`: 2x N + 1x TNC | IW9165D HIG: https://www.cisco.com/c/en/us/td/docs/wireless/outdoor_industrial/iw9165d/hardware/installation/b-iw9165d-hig.pdf ; Series datasheet: https://www.cisco.com/c/en/us/products/collateral/networking/industrial-wireless/catalyst-iw9165-series-ds.html (also confirm internal-directional vs external-N config) |
| `cisco:iw9165e` | `wifi-rpsma.path_groups` empty; RP-SMA + GNSS SMA genders | IW9165E HIG (ports 1-2: 5 GHz; ports 3-4: 5/6 GHz; separate GNSS): https://www.cisco.com/c/en/us/td/docs/IIOT/wireless/iw9165e/b-iw9165e-hig.pdf ; Antenna port assignment note: https://www.cisco.com/c/en/us/support/docs/wireless/ultra-reliable-wireless-backhaul/222676-understand-antenna-port-assignment-on-in.html |
| `cisco:iw9167e-hz` | `wifi-n.path_groups` empty; N + GNSS TNC genders | Shared IW9167E Heavy Duty datasheet: https://www.cisco.com/c/en/us/products/collateral/wireless/catalyst-iw9167-series/cat-iw9167e-heavy-duty-ap-ds.html ; IW9167EH HIG (already used for `cisco:iw9167e` path map): https://www.cisco.com/c/en/us/td/docs/IIOT/wireless/iw9167eh/base-hig/b-iw9167eh-hig.pdf ; confirm HZ shares the same port map as IW9167E |
| `extreme:ap310e` | `wifi-rpsma.path_groups` empty; Wi-Fi + BLE RP-SMA genders | Extreme Wi-Fi 6 Antennas Guide (R1 antennas 1-2, R2 antennas 3-4, BLE separate): https://documentation.extremenetworks.com/wireless/Antenna_Guide/GUID-36F5530C-8C83-42ED-B30E-9B9D4020791B.shtml ; Datasheet already on profile |
| `extreme:ap360e` | `wifi-n.path_groups` empty; gender (5x N today, BLE may be among them) | Wi-Fi 6 Antennas Guide (R1 antennas 3-4, R2 antennas 1-2; mode table; BLE port): same Antenna Guide URL; AP360i/e Installation Guide: https://documentation.extremenetworks.com/wireless/AP_Guides/AP360ie/downloads/AP360ie_Installation_Guide.pdf |
| `extreme:ap460e` | `wifi-n.path_groups` empty; Wi-Fi + BLE N genders | Wi-Fi 6 Antennas Guide (R1 antennas 5-6, R2 antennas 1-4, R3/sensor 7-8): same Antenna Guide URL; AP460e install pages if needed |
| `extreme:ap510e` | `wifi-rpsma.path_groups` empty; Wi-Fi + BLE RP-SMA genders | Wi-Fi 6 Antennas Guide (mode table for ports 1-4 vs 5-8; "RP-SMA jack type"): same Antenna Guide URL; Datasheet already on profile |
| `fortinet:fap-432f` | `wifi-n.path_groups` empty; N gender (6 ports) | FortiAP-432F/234F QSG: https://docs.fortinet.com/document/fortiap/hardware/fortiap-432f-234f-qsg ; FortiAP Series datasheet: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf ; Fortinet Antennas portfolio if QSG lacks band map: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortinet-antennas.pdf |
| `fortinet:fap-433f` | `wifi-sma.path_groups` empty; SMA gender; count still placeholder 1 | FortiAP-431F/433F QSG: https://docs.fortinet.com/document/fortiap/hardware/fortiap-431f-433f-qsg ; FortiAP Series datasheet (above) |
| `fortinet:fap-u432f` | `wifi-n.path_groups` empty; N gender (count 11) | FortiAP-U432F/U234F QSG: https://docs.fortinet.com/document/fortiap-u/hardware/fortiap-u432f-u234f-quickstart-guide |
| `juniper:ap66e` | `wifi-n.path_groups` empty; N gender (count 4) | Mist AP66 Installation Guide (already on profile): https://www.mist.com/wp-content/uploads/AP66-Mist-Installation-Guide-v8.pdf ; AP66 datasheet if a newer HPE/Mist sheet states band map |

Notes for Step 2.2:
- Fill only what the guide states for which ports serve which radio/band.
- If modes change the map (Extreme AP510e / AP360e), capture the default or documented mode map and note mode-dependent ports in the profile notes.
- Leave unspecified parts null and list them in the PR.

---

## 2.3 Missing AP connector genders

Use the AP's own documents first. Mating-antenna gender only as a fallback per the #152 rule, with a source note.

### Arista

| AP | Gap | Planned document(s) |
|---|---|---|
| `arista:c-230e` | `wifi-rpsma.connector.gender` (catalog text already says RP-SMA female; confirm on datasheet) | C-230E datasheet; Antenna Selection Guide (mating antenna connectors if AP gender absent) |
| `arista:o-235e` | `wifi-n.connector.gender` | O-235E datasheet; Antenna Selection Guide |
| `arista:c-460e` | `wifi-rpsma.connector.gender` | C-460E datasheet; Antenna Selection Guide |
| `arista:o-405e` | `wifi-n.connector.gender` | O-405E datasheet; Antenna Selection Guide |
| `arista:o-435e` | `wifi-n.connector.gender` | O-435E datasheet; Antenna Selection Guide |

### Cisco / Meraki

| AP | Gap | Planned document(s) |
|---|---|---|
| `cisco:9115axe` | `wifi-rptnc.connector.gender` | 9115AX Getting Started Guide: https://www.cisco.com/c/en/us/td/docs/wireless/access_point/9115ax/quick/guide/ap9115ax-getstart.html ; Cisco Antenna Reference / AIR-ANT* IGs for mating "RP-TNC plug" if AP gender absent |
| `cisco:9120axe` | `rp-tnc` config `wifi-rptnc.connector.gender` (DART path_groups already filled) | 9120AX GSG: https://www.cisco.com/c/en/us/td/docs/wireless/access_point/9120ax/quick/guide/ap9120ax-getstart.html ; mating antenna docs as above |
| `cisco:9120axp` | `wifi-rptnc.connector.gender` (with path_groups in 2.2) | Same 9120AX GSG / datasheet set as 2.2 |
| `cisco-meraki:mr46e` | `wifi-rptnc.connector.gender` (path_groups already filled) | MR46E Datasheet + Installation Guide: https://documentation.meraki.com/Wireless/Product_Information/Overviews_and_Datasheets/MR46E_Datasheet ; mating Meraki/Cisco RP-TNC antenna docs if needed |
| `cisco:iw9165d` | `wifi-n` + `gnss-tnc` genders | IW9165D HIG (above); HIG already says N-type female on similar IW gear, confirm for this model |
| `cisco:iw9165e` | `wifi-rpsma` + `gnss-sma` genders | IW9165E HIG (states RP-SMA jack connectors); confirm GNSS SMA gender |
| `cisco:iw9167e` | (complete today: N female + TNC female) | No gender work unless HZ twin needs mirrored evidence |
| `cisco:iw9167e-hz` | `wifi-n` + `gnss-tnc` genders | IW9167EH HIG / shared datasheet (above); likely same as IW9167E if confirmed |

### Extreme

| AP | Gap | Planned document(s) |
|---|---|---|
| `extreme:ap3000x` | `wifi-rpsma.connector.gender` | Wi-Fi 6 Antennas Guide; AP3000X datasheet already on profile |
| `extreme:ap3020x` | `wifi-rpsma.connector.gender` | AP3020X Antenna Ports page already on profile: https://documentation.extremenetworks.com/AP3020%20AP3020X%20Installation%20Guide/Wireless/Wireless_Hardware/AP3020_and_AP3020X/ap3020x_antenna_ports.shtml ; Antenna Guide / shipped ML-2452 mating connector |
| `extreme:ap305cx` | `wifi-rpsma.connector.gender` | Datasheet + Wi-Fi 6 Antennas Guide |
| `extreme:ap310e` | Wi-Fi + BLE RP-SMA genders | Wi-Fi 6 Antennas Guide |
| `extreme:ap360e` | N gender(s) | Wi-Fi 6 Antennas Guide; AP360e install guide |
| `extreme:ap4020fx` | `wifi-rpsma.connector.gender` | AP4020FX Installation Guide (on profile); Antenna Guide / mating Extreme antenna sheets |
| `extreme:ap4020x` | `wifi-rpsma.connector.gender` | AP4020X Installation Guide (on profile) |
| `extreme:ap4060x` | Wi-Fi + BLE N genders | AP4060/AP4060X Installation Guide: https://documentation.extremenetworks.com/AP4060%20AP4060X%20Installation%20Guide/downloads/AP4060_AP4060X_Installation_Guide.pdf ; AIO-TS06360-N antenna sheet for mating N Male if AP gender absent |
| `extreme:ap410e` | Wi-Fi + BLE RP-SMA genders (path_groups already filled) | Wi-Fi 6 Antennas Guide |
| `extreme:ap460e` | Wi-Fi + BLE N genders | Wi-Fi 6 Antennas Guide |
| `extreme:ap510cx` | `wifi-rpsma.connector.gender` | Datasheet + Wi-Fi 6 Antennas Guide |
| `extreme:ap510e` | Wi-Fi + BLE RP-SMA genders | Wi-Fi 6 Antennas Guide (explicit "reverse polarity SMA jack type" for AP510e) |

### Fortinet

| AP | Gap | Planned document(s) |
|---|---|---|
| `fortinet:fap-222kl` | Wi-Fi / LoRaWAN / LTE / GNSS N genders | FortiAP Series datasheet: https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/pdf/fortiap-series.pdf ; model QSG if published; Fortinet Antennas portfolio for mating |
| `fortinet:fap-233g` | `wifi-sma.connector.gender` | FortiAP-231G/233G QSG: https://docs.fortinet.com/document/fortiap/hardware/fortiap-231g-233g-qsg |
| `fortinet:fap-243k` | Wi-Fi + scan RP-SMA genders | FortiAP Series datasheet; Fortinet Antennas portfolio |
| `fortinet:fap-432f` | `wifi-n.connector.gender` | FortiAP-432F QSG (above) |
| `fortinet:fap-432fr` | Wi-Fi + IoT N genders | FortiAP-432FR QSG: https://docs.fortinet.com/document/fortiap/hardware/fortiap-432fr-qsg |
| `fortinet:fap-432g` | Wi-Fi / scan / IoT N genders | FortiAP Series datasheet |
| `fortinet:fap-433f` | `wifi-sma.connector.gender` | FortiAP-431F/433F QSG |
| `fortinet:fap-433g` | `wifi-rpsma.connector.gender` | FortiAP Series datasheet; Antennas portfolio ("RPSMA Male" on antennas as mating fallback) |
| `fortinet:fap-443k` | Wi-Fi + scan RP-SMA genders | FortiAP Series datasheet |
| `fortinet:fap-u432f` | `wifi-n.connector.gender` | FortiAP-U432F QSG |
| `fortinet:fap-u433f` | `wifi-rpsma.connector.gender` (QSG notes shipped dipoles as RP-SMA plug: mating fallback candidate) | FortiAP-U431F/U433F QSG: https://docs.fortinet.com/document/fortiap-u/hardware/fortiap-u431f-u433f-quickstart-guide |

### Juniper / Ubiquiti / GNSS-IoT-LTE ports

| AP | Gap | Planned document(s) |
|---|---|---|
| `juniper:ap27e` | `wifi-rpsma.connector.gender` | AP27E datasheet: https://h20195.www2.hpe.com/v2/getpdf.aspx/a00156795enw.pdf |
| `juniper:ap66e` | `wifi-n.connector.gender` (with path_groups in 2.2) | AP66 Mist Installation Guide (above) |
| `ubiquiti:u7-outdoor` | `wifi-rpsma.connector.gender` (family/count/path already present) | Tech specs: https://techspecs.ui.com/unifi/wifi/u7-outdoor ; UniFi install / QSG if gender stated; shipped omni mating connector if listed |
| `aruba:ap-764` | `iot-rpsma.connector.gender`, `gnss-rpsma.connector.gender` (Wi-Fi RP-SMA already female) | AP-760 Install Guide: https://arubanetworking.hpe.com/techdocs/hardware/aps/ap760/ig/AP-760_Install_Guide_EN.pdf ; QuickSpecs / datasheet already on profile: https://www.hpe.com/psnow/doc/a00147705enw |
| `cambium:xe3-4tn` | `gps-sma.connector.gender` (Wi-Fi N already female with path_groups) | XE3-4TN datasheet (on profile); XE3-4TN Antenna Guide (ANT-GPS-01 listed SMA (M) on antenna side): https://brandcentral.cambiumnetworks.com/m/7aa87f366be59ad7/original/Cambium_Networks_XE3-4TN_Antenna_Guide.pdf |

Also covered under 2.1/2.2 when those APs gain a known family: genders for newly identified connectors (TQ7403, MR86, 9124AXE, Meter, TP-Link Omada outdoor set, U7 Industrial / U7 Pro Outdoor).

---

## 2.4 Complete but no direct fits: Juniper AP32E and AP43E

| AP | Status today | Planned investigation |
|---|---|---|
| `juniper:ap32e` | Completeness **complete**: 4x RP-SMA **male** (data) + 1x scan RP-SMA **male**; dual-band path_groups present | Re-read AP32 datasheet: https://www.juniper.net/content/dam/www/assets/datasheets/us/en/access-points/ap32.pdf ; Mist/Juniper attach-antenna docs if any. Check whether "RP-SMA male" on the datasheet means AP body plugs (unusual for APs) or describes the shipped/mating antennas. Cross-check antenna-comparison catalog: most RP-SMA antennas are male plugs, so AP-side male would yield no gender-compatible direct_fit. Fix only if the cause is AP-side data. |
| `juniper:ap43e` | Completeness **complete**: 4x RP-SMA **male** (client) + 2x RP-SMA **male** (scan); path_groups present | Same check against AP43 datasheet: https://www.hpe.com/psnow/doc/a00150854enw ; report AP-side vs antenna-side cause in the PR. |

Hypothesis to verify (do not change until confirmed): AP ports recorded as male while typical third-party RP-SMA antennas are also male plugs, so Finder finds no opposite-gender mate. If the datasheet meant something else under the #152 body rule, correct the AP gender; if the datasheet truly says AP male, leave it and document that the no-fit is antenna-side inventory / expected.

---

## Step 2 fill order (after Dan says go)

1. Section 2.1 (unknown family / AP5022FX bands), including external-vs-integrated decisions
2. Section 2.2 (path_groups)
3. Section 2.3 (genders), including GNSS/IoT/BLE/LTE ports
4. Section 2.4 (AP32E / AP43E no direct_fit diagnosis; AP-side fix only)

## Step 3 report (after fill)

- Before/after counts from the AP export: profiles with any missing field
- Rebuild antenna-comparison index locally against the new export (point pin at generated file; do not commit antenna-comparison)
- Before/after: `direct_fit`, `review_required`, APs with no checkable fit
- List everything left null and why
- No screenshots (data only)

## Out of scope

- Editing antenna-comparison's pinned `ap-profiles.json`
- Merging this PR
- Inferring values from photos, similar models, or "should be"

---

## Step 2 + 3 results (filled on this branch)

### Export completeness

| Metric | Before | After |
|---|---:|---:|
| Profiles | 88 | 88 |
| Complete | 35 | 78 |
| Incomplete | 53 | 10 |

### Local antenna index (not committed to antenna-comparison)

Built in `/tmp` against the new export. Matcher still reads `gender`, so the local copy projected `mating` jack→female / plug→male for counting only.

| Metric | Before | After |
|---|---:|---:|
| `direct_fit` | 719 | 710 |
| `review_required` | 6127 | 4616 |
| APs with no direct_fit | 55 | 49 |

### Remaining nulls

See PR body. Ten incompletes left where vendor docs omit family, path_groups, or connector_label wording.
