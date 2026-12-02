# Usage counting (GoatCounter)

apcomparison.com counts page views and device/section opens with GoatCounter
(site code `apcomparison`, https://apcomparison.goatcounter.com). The same scheme runs on
antennacomparison.com and switchcomparison.com; the dashboard lives in the private
`danryan06/site-stats` repo.

## AP site

**Pages** (`data-page` on the `usage.js` tag of each HTML file):

| File | Path |
|---|---|
| `index.html` | `ap/page/table` |
| `ap.html` | `ap/page/detail` |
| `finder.html` | `ap/page/finder` |
| `compare.html` | `ap/page/compare` |
| `submit.html` | `ap/page/submit` |
| `edit.html` | `ap/page/edit` |
| `changes.html` | `ap/page/changes` |
| `data_issues.html` | `ap/page/data-issues` |

**Sections** (fixed list):

| Section | When it counts | Present when |
|---|---|---|
| `in-the-box` | "In the Box" `<details>` expanded | the entry has an `in_box` key |
| `mounts` | "Orderable Mounts" `<details>` expanded | `mounts.json` lists the AP in `compatible_aps` |

**Hook points** (all in `ap.html`):

- `load()`: `trackAp(entry)` after the AP is found → `ap/<vendor-model>`
- `renderMounting()`: `trackOnExpand(box, entry, 'in-the-box', …)` and
  `trackOnExpand(mountsSection, entry, 'mounts', …)`: `toggle` listener, counts only when `open`
- `trackAp()` / `trackOnExpand()`: small wrappers defined just above `renderMounting()`

Not tracked: the compare page (several devices at once, counted as a page view only), the index-page
modal (`openDetails`, which is never called).

## Naming scheme (identical on all three sites)

| What | Path | Example |
|---|---|---|
| Page view | `<site>/page/<page>` | `ap/page/finder`, `switch/page/closet-sizer` |
| Device opened (event) | `<site>/<vendor-model>` | `ap/cisco-cw9171i`, `antenna/ventev-m6060060o1d43620e`, `switch/cisco-c9300-48p` |
| Section expanded (event) | `<site>/<vendor-model>/<section>` | `ap/cisco-cw9171i/mounts`, `switch/cisco-c9300-48p/transceivers` |

- `<site>` is `ap`, `antenna` or `switch`.
- `<vendor-model>` is `slug(vendor, model-or-part-number)` taken from the site's data file, never from
  display text or URLs:
  - AP: `slug(vendor, model)` from `ap_data.json` (same value as the `ap.html?id=` slug)
  - Antenna: `slug(vendor, sku)` from `antenna_catalog.json` (same as the `antenna.html?id=` slug)
  - Switch: `slug(vendor, sku)` from `data/families/*.json` (`HPE Aruba` + `JL658A` → `hpe-aruba-jl658a`)
- `slug(...parts)` joins the parts with `-`, lowercases, collapses every run of non `[a-z0-9]`
  characters to `-` and trims leading/trailing `-`.
- Section names come only from the fixed list below. Adding one means updating this file and the
  catalog builder in `danryan06/site-stats` (`scripts/catalog.mjs`), or the dashboard will list it
  as unmatched.
- A device or section is counted once per page load (`trackView` remembers what it sent); a section
  counts only when it is expanded or opened, never on collapse.

## How it works

- `usage.js` (identical file on all three sites) defines `trackView(path, title)`,
  `trackPage(path, title)` and `slug(...parts)`. It wraps `goatcounter.count()`; calls made before
  `count.js` has loaded are queued and sent once it loads. If GoatCounter is blocked, the queue is
  dropped and every call is a silent no-op. Call sites also guard with `if (window.trackView)`, so
  the pages work even if `usage.js` itself is blocked.
- The GoatCounter tag sets `data-goatcounter-settings='{"no_onload":true}'`, so GoatCounter never
  records the raw URL (query strings, generated filter URLs, hash routes). Page views are counted only
  through `trackPage()` with the clean paths below.

## Privacy

GoatCounter defaults only: no cookies, no user or session IDs, no fingerprinting. Event names contain
only catalog data (vendor and model/part number) and the section name; nothing a visitor types.

## Debugging

In the browser console:

```js
localStorage.setItem('gc-debug', '1')   // then reload: every path is logged as [goatcounter] ...
localStorage.removeItem('gc-debug')     // turn it off
```

GoatCounter does not send from `localhost`/`127.0.0.1`, so locally the log shows the paths but
nothing reaches the dashboard. To stop counting your own visits on the live site, open the site with
`#toggle-goatcounter` once (GoatCounter's built-in switch).
