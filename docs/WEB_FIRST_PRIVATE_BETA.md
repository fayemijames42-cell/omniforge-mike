# OMNIFORGE web-first private beta

This is the first implementation step, not a deployed production service. A browser is a thin client; the host computer runs Ollama. No Cloudflare or commercial inference API is used. The existing browser projects and local-only runtime are preserved. The host model must be appropriately licensed, safe for the intended users, and installed on a host with adequate memory. A 16k token window is a configuration target, not a guarantee of model support or DeepSeek-level quality.

## Operator requirements

- An existing host computer with internet, adequate RAM/CPU/GPU and an installed Ollama model. Hosting, electricity, data, domain and compute may cost money; do not assume a free always-on GPU exists.
- Node.js 22+, npm ci, and a trusted HTTPS reverse proxy with a real certificate. Bind the app and Ollama to loopback. Do not expose Ollama, the local-only runtime, or an unauthenticated development service to the public internet.
- Configure OMNIFORGE_WEB_ORIGIN (exact HTTPS origin, no path), OMNIFORGE_WEB_PASSWORD (unique randomly generated 32+ character password stored only on the host), OMNIFORGE_WEB_MODEL (installed model name), and optionally OMNIFORGE_WEB_CONTEXT (4096–32768). Run npm run web:start. The reverse proxy must pass same-origin requests, protect TLS, enforce connection/rate limits, and forward to 127.0.0.1:4321. Use HTTP Basic username michelle in the browser's login prompt. Never put credentials in a URL, repository or client code.
- This is a single-owner private beta, not public registration, multi-user authentication or cloud sync. Do not share the password. Browser history and projects remain browser-local. Export backups before changing origins.
- Chat and selected references are sent to the private host for processing; explicit public Wikipedia lookup uses the existing browser reference tool. Do not submit secrets or personal data to public searches. No new passive profiling or continuous research scheduler is enabled. The hosted model's safety is not independently certified. No general-purpose public or child-directed deployment until appropriate safeguards and age-appropriate safety evaluation are in place.

## Acceptance gate

Run npm run web:test and npm run build. Unit tests use a simulated inference transport, never real model weights. Verify the actual host via a browser on a separate phone, real model replies, TLS, authentication, history continuity, memory usage and latency. Test 50 consecutive turns and compare blind scoring with the reference assistant. No green build establishes actual live inference or answer quality. If no suitable host is available, stop; do not provision a paid service or fall back to a paid or age-ineligible service. 

Next: optional opt-in research scheduler using bounded public topics and explicit data deletion controls; persistent isolated account storage only after security review; compare actual quality against DeepSeek. No automated background work is claimed by this branch.

## Opt-in hosted public-topic research

Set OMNIFORGE_WEB_RESEARCH=1 to enable retrieval on a finite list of educational public topics. It sends a fixed article title only, never a conversation or profile. Exact article matches are cached in host memory for 24 hours (failed lookups for five minutes). Selected follow-up phrases reuse the last matching public topic. Research evidence is included in model prompts and linked in response details; it is not independently verified. No search across the entire web, personal profiling, news monitoring or background scheduler is implemented. This option is off by default and clears its in-memory cache when the host is restarted. Explicit browser Wikipedia search is still available independently. Private hosted pages use no-store and do not register the offline service worker; choose a fresh dedicated origin and do not reuse an old origin with a previously registered worker.

## Real 50-turn comparison gate

After installing the chosen host model, set OMNIFORGE_WEB_MODEL to its name and run npm run web:benchmark. This launches an isolated authenticated loopback copy of the private web handler and sends 50 synthetic, non-sensitive turns using the actual browser context selector and real Ollama model. No Cloudflare, third-party inference, paid fallbacks or mock replies. It stops on failure and creates web-benchmark-result.json (refuses to overwrite an existing report). Choose OMNIFORGE_BENCHMARK_OUTPUT for a different file. Exact-answer checks are intentionally conservative; open-ended answers require independent review against each case rubric. For a fair reference comparison use the identical cases in tools/web-benchmark-cases.mjs, preserve conversation order, record actual model/version, and use separately obtained legitimate reference responses; never submit user conversations or secrets. A high exact-match score alone is not proof of DeepSeek parity. No actual benchmark run is implied by unit tests.
