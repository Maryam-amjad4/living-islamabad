# Working on Living Islamabad

Read docs/ISLAMABAD.md and the original LICENSE and DATA_LICENSES.md before changing providers or publishing data. Keep the public fork attributable to Living Boston. Preserve the upstream city configurations.

## Before changing code

- Describe the user-visible outcome, the smallest change and a test that would fail before it. Separate changes to the renderer from city data and provider adapters.
- Use standard public GitHub runners for builds. Set CITY=islamabad explicitly. Do not require a local machine, paid plan, billing card, trial, private endpoint or always-on process.
- Record provider, coverage, timestamp semantics, permitted use, free limits, fallback and attribution for every new feed. Omit a layer with unresolved permissions.

## Implementation

- Keep the static map independent of network feeds. Do not start the Boston SSE loop on a static build. Preserve browser-only exploration when the snapshot endpoint fails.
- Distinguish observed, modelled, scheduled, estimated, simulated, stale and unavailable values. Never advance observation time on a cache hit. Do not show service running after GTFS expiry.
- Keep secrets out of public workflows, screenshots and frontend code. Validate untrusted response sizes and schemas. Avoid arbitrary user-supplied fetch targets. Do not give untrusted pull requests deployment credentials.
- Limit free service usage centrally. Skip hidden-tab updates. Back off on 429 or failures. Keep live aircraft disabled until local coverage and terms are verified.

## Review and delivery

- Check the Actions matrix for existing cities. Run the pilot workflow manually for engine changes outside the workflow path filters. Verify a fresh static render, not only compilation.
- For geography changes, inspect bounds, counts, tile links, decoded asset budgets and landmark positions. For frontend changes check mobile, keyboard navigation, reduced motion, missing WebGL and disconnected operation.
- Report the commit, run URL, measured results, untested assumptions and rollback route. A green CI job does not establish public deployment or device performance.
- Do not expand bounds, enable scheduled collectors indefinitely or publish new data without evidence that the current release gates pass.
