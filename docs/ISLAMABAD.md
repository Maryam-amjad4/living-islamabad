# Living Islamabad · delivery and verification

The map follows OpenStreetMap administrative relation 358002 (ICT). The amber outline is simplified for display and is unsuitable for surveying. One-kilometre terrain tiles include a buffer for continuity and extra western coverage at B-17. The rectangular download window is not the territory boundary. Height, building and road coverage varies by source. The street simulation omits elevated roads and can restart at dead ends. Driving is not a routing service.

## How to check progress online

Open [pilot runs](https://github.com/Maryam-amjad4/living-islamabad/actions/workflows/islamabad.yml). A maintainer can select **Run workflow** on main to rebuild. Inspect the map generation logs, static file budget and browser result separately. A successful screenshot step produces a short-lived pilot.png artifact, including on some failures. Check that the actual city is visible. A screenshot of an error page fails review.

Open [feed samples](https://github.com/Maryam-amjad4/living-islamabad/actions/workflows/islamabad-feeds.yml) for individual timestamps and errors. The initial sample on 13 December at 20:01 PKT reported a 2-minute-old weather model time, a 32-minute-old airport report, an active nationwide schedule and zero aircraft in range. This is one observation. Hourly samples are scheduled around minute 17 through 14 December 2026 at 20:17 PKT. Scheduled runs can be delayed or dropped. Count missing slots separately. Remove the schedule after the audit. The date guard suppresses future network sampling outside this window.

## Decisions and tradeoffs

| Decision | Why | Check before expanding |
|---|---|---|
| Standard GitHub-hosted Ubuntu runner, public repository | No laptop or persistent VM | Log duration, output size and failures. Do not enable larger runners. |
| Build with CITY=islamabad | The upstream default remains Boston | Require the Islamabad metadata ID and title. |
| Separate static geometry from optional observations | The upstream Node server has SQLite, event streams and image proxy routes | Serve from a plain static host with no API routes. Check missing requests and offline controls. |
| Ship geometry gzipped and open it in the page | Cloudflare does not compress binary files, so unpacked tiles were sent at five to eight times the size | `cities/islamabad/package.py` checks every listed tile is present and gzipped. `unzip` in `web/src/engine/codec.ts` also accepts files a server has already opened. |
| Publish the timetable weekly as a release file | PakBus publishes about a month of service at a time. A release needs no deploy key and no map rebuild | `islamabad-timetable.yml` fails, and GitHub emails the maintainer, when fewer than 14 days or 300 trips remain. The built-in timetable stays as the fallback. |
| Cloudflare Pages Free target | Keep map requests separate from function quotas | Reject 18,000+ files or any file at least 20 MiB. Preserve the last good release. |
| Optional Worker and KV | Share one snapshot per observation cycle | Measure CPU and quota usage before enabling. Keep the map usable if storage or requests fail. |

## Implementation sequence and acceptance

1. **Prove the map.** Run upstream tests, generate geometry, validate all listed tiles, serve the package, render a camera view. Inspect F-9 Park, the Faisal Mosque area, the Blue Area and the foothills for displaced roads, flat terrain and missing geometry. Compare against public mapping. Log incorrect heights as estimates. Check mobile and desktop separately. A software rendering smoke test cannot certify device performance.
2. **Prepare static publication.** Audit visible credits, eliminate Boston-specific onboarding and unsupported panels, and replace any missing film fallback with a still or accessible map description. Serve the root of dist with city assets included. Confirm direct tile responses and absence of repeated requests to unavailable APIs. Use a free pages.dev address. Publish only a validated output with redistribution rights. No paid upgrades or card-dependent fallback.
3. **Connect conditions.** Start with city weather. A scheduled task reads allowlisted endpoints and writes a validated snapshot. Store provider, units, observation time, collection time, coverage, attribution and quality per field. Reject malformed numbers, implausible future times and missing units. Keep a last good reading with its original timestamp. Hide stale effects. Poll once per five minutes only in a visible tab with backoff and jitter. Keep simulated entities separate because the upstream snapshot handler removes entities absent from a response.
4. **Add movement.** Process GTFS offline. Select only trips serving the pilot, check calendar exceptions, route geometry, stop order, time zone and service after midnight. Compute distance along paths between stops. Label positions scheduled or estimated. Test left-hand travel, loops, terminus dwell, cancelled service and expired timetables. Hide unsupported routes. Never present timetable interpolation as GPS.
5. **Expand deliberately.** Increase bounds after budget and visual tests. Add original landmark geometry, English and Urdu labels, reduced motion, keyboard navigation, guided tours and low-detail rendering. Target 30 FPS on a representative device and an initial transfer below 15 MB. Measure both before making a performance claim.
6. **Release.** Check for exposed credentials, malformed feed responses, missing credits, stale data, inaccessible controls and quota exhaustion. Verify rollback to a known-good deployment. Record commit, checks, screenshots, outstanding risks and costs in each release.

## Public sources and conditions

| Input | Use and limits |
|---|---|
| [Geofabrik Pakistan](https://download.geofabrik.de/asia/pakistan.html) | Credit [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Preserve ODbL obligations for distributed databases. |
| [Overture](https://docs.overturemaps.org/attribution/) | Buildings and water. Record release, themes and required source credits. Review applicable licenses before publishing derived files. |
| [Google Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/) | Building heights. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited in About. Public files, no key, account or quota; 26 pictures cover the map and are read once per build. Modelled from Sentinel-2 pictures of 2023, so newer buildings are missing: an estimate, never a survey. If the files cannot be read after five tries the build stops and the site stays on its last release. |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Height model. Identify upstream elevation source and include applicable credits before release. |
| [PakBus](https://pakbus.app/data) | Static data. Credit Pakistan Bus Routes contributors and © OpenStreetMap contributors. Verify the [data license](https://github.com/ShahzebSpeaks/pakistan-bus-routes/blob/main/DATA_LICENSE.md) for each release. |
| [Open-Meteo](https://open-meteo.com/en/terms) | Non-commercial free service. Attribute model output. A model timestamp is not a sensor measurement. |
| [MET Norway](https://api.met.no/doc/TermsOfService) | Second weather source, asked only by the edge function when Open-Meteo refuses. CC BY 4.0, credited in the conditions panel. Identify the client and keep each forecast at least three hours outside the Nordic region. Each hour keeps its own valid time and issue time. |
| [Aviation Weather](https://aviationweather.gov/data/api/) | OPIS airport observations only. Display separately from city estimates. |
| [OpenAQ F-7](https://explore.openaq.org/locations/4515644) | Optional. Requires a free API key stored server-side and sensor attribution. Never extrapolate a single station to every sector. |
| [adsb.lol](https://www.adsb.lol/docs/open-data/api) | Aggregate coverage test only. Zero results cannot establish absence of flights. Leave the layer off pending evidence and license review. |

The upstream MIT license covers code. Data, fonts, imagery and other assets require separate review. Retain the original LICENSE. Exclude unverified feeds, private endpoints and copied landmark assets.

## How the buildings are made

Boston's shapes come from that city's own 3D model. No open model of Islamabad is known, so its buildings are put together from three kinds of information, and only the first two are data:

1. **Outline**, from Overture. In central Islamabad (93,653 outlines, release 2026-12-16.0) 58% come from Google, 31% from Microsoft and 11% from OpenStreetMap.
2. **Height**, the first of these that exists: a recorded height (21 buildings there), a recorded number of floors (116), the satellite estimate (about 71%), then a guess from size, mostly for sheds under 110 m². Against 50 buildings of five or more recorded floors the estimate's middle value was 13% low. `tools/bake/fetch_heights.py` reads it, and `"heights"` in `bake.json` turns it on.
3. **Everything else is illustrative**: parapets, terraces, porches, stair-heads, tanks, floor slabs, plant rooms, and the dome and minaret on a building named as a mosque. `tools/bake/forms.py` picks them by a fixed hash of the place, so they do not move between bakes. `"forms": "flat-roof"` turns them on. A crowded tile gets fewer of them.

To roll back the look, take `heights` and `forms` out of `cities/islamabad/bake.json`, remove the check for them in `cities/islamabad/package.py`, and build again.

Shadows were missing until December 2026: the engine aimed the sun's camera at sea level, and Islamabad's ground stands about 500 m above it. `web/src/engine/sun.ts` now aims at the ground.

The three landmarks and the car you drive are original models, not survey data. `web/src/live/landmark-material.ts` lights them with the city's own sun, shadows, clouds and sky, and `finishes` in `islamabad-models.ts` says what each colour is made of. Stone joints, lit rooms and floodlights are illustrative. Mirroring the city in Rawal Lake was tried in January 2027 and left out: it cost about 90 to 120 draw calls and could hardly be seen.

## Keeping the feeds alive

The edge function runs on Cloudflare, not Node: `fetch` there refuses `redirect: 'error'`, which kept `/api/weather` offline until December 2026. Open-Meteo counts free requests by address, and Cloudflare's outgoing addresses are shared with other sites. A refusal pauses it for an hour and MET Norway answers instead. If both fail the page asks Open-Meteo from the visitor's own address, then reports the weather as offline.

[Timetable runs](https://github.com/Maryam-amjad4/living-islamabad/actions/workflows/islamabad-timetable.yml) are scheduled for Mondays at 02:43 PKT, on main only. Run one by hand after the first merge to create the release. GitHub can switch scheduled workflows off after 60 days without repository activity; re-enable it from the same page. To stop the refresh, disable the workflow. To roll back, delete the `islamabad-timetable` release: the page returns to the timetable in its build.

The picture for shared links, `cities/islamabad/static/media/social.jpg`, is a capture of the map itself. Retake it when the opening view changes.

## Maintenance rules

Use narrow commits with a reproducible check for each change. Keep generic engine edits isolated. Run the original city checks to catch regressions. Do not embed keys in Vite variables, client bundles, public logs or pull requests. Keep deployment credentials outside build jobs and prevent fork pull requests from accessing them. Validate downloaded archives, paths and decompressed sizes before extraction. Do not expose a general-purpose URL proxy. Keep a dated data inventory and replace failing providers only after verifying coverage, terms and free usage.

Reference documentation includes [runner limits](https://docs.github.com/en/actions/reference/runners/github-hosted-runners), [Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [KV pricing](https://developers.cloudflare.com/kv/platform/pricing/).

## Measured coverage · 13 December 2026

[Transit check](https://github.com/Maryam-amjad4/living-islamabad/actions/runs/49125796815) used the PakBus archive with SHA-256 `062ed6b36ef834f6b025df1deac0ef8012df17cc15703491749ced333f909ce2`. The test counts 298 stop IDs in the box. A trip must serve two distinct timed stops in the box and run on the local calendar date. That leaves 1,549 trips across 13 routes. Only 693 trips have a line with at least two points. A route can have geometry for one direction only.

| Route | Distinct local stop and shape pairs within 100 m |
|---|---|
| FR-06 | 21 of 21 |
| FR-03A | 15 of 15 |
| FR-08A | 15 of 15 |
| FRG-1 | 14 of 14 |
| FRB-1 | 8 of 8 |
| FR-08C | 8 of 8 |
| FR-14 | 3 of 3 |

These 84 pairs passed a nearest-segment check in approximate local metres. A path crossing near a stop does not establish correct direction, order or vehicle position. Start with FR-06. Require increasing distance along each trip, valid time intervals, and correct handling of clipping at the pilot boundary. Do not transfer a shape to a trip without one. FR-10, FR-07, FR-01, EX-16, FR-09 and ST-02 had no matched path and should stay timetable-only in this sample.

The [first geography run](https://github.com/Maryam-amjad4/living-islamabad/actions/runs/49124905087) used Overture 2026-11-18.0. Counts from overlapping OSM and Overture inputs must not be added together. The pilot map excludes GTFS during the separate geography test. Transit coverage is a data check only. The [initial feed run](https://github.com/Maryam-amjad4/living-islamabad/actions/runs/49125060195) sampled weather, airport, transit metadata and aircraft. No air quality key was used.
