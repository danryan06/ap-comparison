# Agent guide: apcomparison.com

Open-source, vendor-neutral access point comparison (`ap_data.json`, one entry per AP). Read **AP_TEMPLATE_GUIDE.md** before changing any data: it defines every field and its format.

## Ground rules (all three comparison sites)

These apply to any agent working here (Claude Code, Cursor, others), on every task.

**Pull requests**
- Work on a branch and open a **draft** PR. Never push to `main` and never merge. Dan reviews and merges every PR himself, even when CI is green.
- Run the repo's checks (below) before opening or updating a PR, and say in the PR what you ran.
- For anything visible on the site, include screenshots in the PR at desktop and phone widths.

**Data files**
- Save JSON as **UTF-8**: write "é", "°", "×", "—" as themselves, never as `\u00e9`-style escapes. Keep the file's existing indentation, key order and trailing newline, so a PR's diff shows only the entries that changed. In Python use `json.dump(..., ensure_ascii=False, indent=2)` plus a final newline; in Node, `JSON.stringify(data, null, 2) + '\n'`. CI fails on escaped characters (`check-json-utf8`).
- Change data only from **vendor sources**: datasheets, installation guides, antenna guides, the vendor's own product pages, and regulator databases (FCC, ISED). Record the source on the entry. Not distributor listings or forums.
- If a document doesn't state a value, leave it `null` and list it in the PR. Never infer a value from a photo, a similar model, or what "should" be true.
- Large or multi-step data jobs: write a worklist of the gaps and the document you'll use for each, push it, and stop for review before filling.

**Writing**
- No em dashes (—) in text you write for the site, PRs or docs. Use a comma, colon, parentheses or a new sentence.
- Plain, specific language; say what changed and why.

**Search**
- `search-core.js` (the plain-language search engine) is the same file on apcomparison.com, switchcomparison.com and antennacomparison.com. Change it in all three in matching PRs, keep the copies byte-identical, and bump `SEARCH_CORE_VERSION` when behavior changes. Site-specific phrases live in each site's own rules file.

## This repo

- **Checks:** every script the CI runs, from `.github/workflows/validate-data.yml` (`node .github/scripts/<name>.js` for validate-data, validate-site, validate-ap-rf-export, check-json-utf8 and the test-*.js files).
- **6 GHz regulatory data** (`regulatory_6ghz`) comes only from FCC grants and the ISED REL, following the regulatory section of AP_TEMPLATE_GUIDE.md. Never fill it from a datasheet or by analogy; new 6 GHz APs are listed as "needs FCC lookup".
- **Antenna-compatibility export:** `exports/antenna-compatibility/v1/ap-profiles.json` is generated (`node .github/scripts/generate-ap-rf-export.js`) from `.github/scripts/lib/build-ap-rf-source.js` and `data/antenna-compatibility/`. antennacomparison.com pins a copy of it. Change AP antenna ports, connectors, path groups and connector labels **here**, regenerate, and validate; the antenna site then re-pins.
- **AP connector fields:** store `connector_label` as the datasheet's words verbatim (for example "RP-SMA jack", "RP-SMA male", "N-type female", or just "RP-SMA"). Sites display that label. Also store `mating` as `plug`, `jack`, or `null` for matching only (never displayed). Map "jack"/"plug" from the document directly. Map "male"/"female" on N or SMA by usual convention (N female = jack). On RP-SMA and RP-TNC, male/female are ambiguous: leave `mating` null unless the vendor's listed mating antenna settles it, and note that in the source note. If the sheet says only "RP-SMA" or "N-type", set that as `connector_label` and leave `mating` null. Completeness tracks what matching needs: for standard coax families (n, rp-sma, sma, rp-tnc, tnc, qn), a null `mating` is listed under `completeness.missing` and keeps the profile incomplete. A null `connector_label` is also listed as missing, but a present label alone does not make a profile complete. Proprietary families (dart, juniper-pin-block, msoc / vendor-proprietary) do not require `mating`.
- Search: `search-core.js` (shared) and `smart-search.js` (AP phrases).
