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

## Hosting assessment and real-model smoke test (December 2026)

- A dedicated existing computer, with its owner's permission and an appropriately configured private HTTPS endpoint, remains the preferred no-inference-subscription pilot. Hardware, electricity and connectivity still matter on the host. No permanent public URL or available host has been confirmed.
- Render's free web service has 512 MB RAM and spins down after 15 idle minutes (https://render.com/docs/compute-plans and https://render.com/docs/free); it is not a suitable local-model host. Hugging Face CPU Basic has no hourly charge but new compute Spaces require a paid subscription (https://huggingface.co/docs/hub/spaces-overview). Do not enable paid services or use unapproved free API credentials.
- The separate Web real-model acceptance workflow uses a standard public-repository GitHub runner solely for finite project testing, never as a public server, proxy, keepalive or ongoing compute service. It downloads a checksum-pinned official Ollama release, pulls the 1.5B Qwen2.5 model, and tests five actual model responses over the authenticated web handler. No personal data or production credentials are used. The model is a small starting point, not a claim of DeepSeek quality. Actual replies and timing are saved in a short-lived result artifact. This tests real inference on temporary CI hardware, not deployment or continuous availability. The 50-turn benchmark remains a separate manual acceptance gate.

## First observed real-model results and correction handling

Run 47341444918 produced five actual HTTP 200 host-model responses using Qwen2.5 1.5B (first response 6.778 seconds, subsequent responses 0.623–0.704 seconds). Three passed exact checks. The oxygen answer was correct but did not follow the short format; the final project-name answer incorrectly returned Maple Kites after a change to Cedar Kites. This is a failed quality gate, not an inference failure. The next revision combines hosted system guidance into a single system message and includes a bounded newest-first list of verbatim user correction candidates. No fabricated summary, hard-coded benchmark answer, external calls or additional model invocation. The same real-model test remains unchanged and must pass before claiming the issue resolved. Historical transcript is still retained; the new policy distinguishes current and previous values and remains scoped to the current conversation.

## Model capacity experiment

Second 1.5B run 47342344035 again received 5/5 actual responses, passed only 3/5 strict checks, and returned the superseded Maple Kites name on the fifth turn. Rather than repeatedly tuning for the same examples, test the unchanged smoke gate using official Qwen2.5 7B (Apache 2.0; Ollama Q4_K_M download approximately 4.7 GB; https://ollama.com/library/qwen2.5:7b-instruct). If it passes, execute the existing 50-turn benchmark with the same runtime. Both are finite CI tests on synthetic data, not a hosting solution. Retain exact checks and human review requirements; no results assumed. A 7B model requires substantially more host RAM than its weights alone, and latency and quality must be measured. No automatic model downloads or changes to deployed configuration.
## 4 December 2026 inference evidence

- [Qwen 2.5 1.5B smoke](https://github.com/fayemijames42-cell/omniforge-mike/actions/runs/47342344035) returned a full sentence for the name-only oxygen question and recalled Maple Kites after the user changed the name to Cedar Kites. Both calls reached Ollama and returned HTTP 200. The earlier [smoke run](https://github.com/fayemijames42-cell/omniforge-mike/actions/runs/47341444918) showed the same failure modes.
- [Qwen 2.5 7B acceptance and benchmark](https://github.com/fayemijames42-cell/omniforge-mike/actions/runs/47342657432) on `132ba69` passed the five smoke checks and completed 50 turns with real host Ollama replies. It passed 27 of 27 unchanged exact checks. The other 23 replies are open-ended. Manual inspection found that turn 12 incorrectly classified FETs as diodes.
- These were synthetic, loopback CI tests. Phone access over private HTTPS, age-appropriate safety, and deployment privacy safeguards still need acceptance. The run does not establish model parity or broad factual accuracy.

## Opt-in 1,000-turn endurance benchmark

On an approved host with Ollama and the chosen model already installed, run
`OMNIFORGE_WEB_MODEL=qwen2.5:7b npm run web:benchmark -- --extended`.
This keeps the original 50 cases and exact-match scoring, then adds 950 synthetic
turns covering competing project facts, corrections, original and current values,
topic switching and recall beyond the recent-message window. The extended run
uses the same real inference transport and stops on a failed request. Results
default to `web-benchmark-1000-result.json`. Run it on the approved host as a
bounded test. Existing CI continues to run the 50-turn gate. The previous
Qwen 7B rate suggests allowing several hours, subject to host performance.
