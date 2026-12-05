# TapeForge — 2-Minute Demo Video Script (English Narration)

Target length: **1:45 – 2:10** (`<= 2.5 minutes`, `1920x1080` or `1440x1040`).

## Scene 1 (0:00 – 0:25) — Hook & Live X Layer Telemetry
- **Screen**: Open `TapeForge` (`http://127.0.0.1:4196/?tab=inspector&site=1.2.2.tape`). Point cursor to the top telemetry strip showing live X Layer block `#77,706,...`, `486 deployed` processors, `PINNED` ERC-1967 implementation, and `verified-quorum (OKX + DRPC)`.
- **Narration**:
  > "Deploying websites directly onto X Layer via TapeOut DeWEB eliminates servers and DNS—but one forgotten CDN link wastes gas and breaks the 100% On-Chain badge. Meet TapeForge: a zero-dependency DeWEB verifier, SPEC Section 8 purity auditor, and 24-kilobyte chunk publishing studio for X Layer."

## Scene 2 (0:25 – 1:00) — Live Proof-of-Data Verification (`1.2.2.tape` & `2.2.0.tape`)
- **Screen**: Show the resolved `1.2.2.tape` (`Xehemoth`, container `0xfe32...48f2`), highlight `OKX + DRPC MATCH`, `VERIFIED` SHA-256 digests on `index.html` and `.well-known/taperelay.json`, click **Toggle Sandboxed HTML Preview**, then click `2.2.0.tape` preset chip to show another live site resolving instantaneously.
- **Narration**:
  > "In the Live Inspector, TapeForge queries independent X Layer operators—OKX and dRPC—verifies ERC-1967 contract pins on SiteRegistry and DomainBinding, fetches every chunk from chain, and recomputes SHA-256 right inside the browser before rendering a safe sandboxed preview."

## Scene 3 (1:00 – 1:35) — Pre-Flight Purity Audit & 24KB Chunk Planner
- **Screen**: Click Tab `2. 100% On-Chain Purity & 24KB Chunk Lab`. Click `Preset: Web2 Purity Violations` (`0/100`, catching Google Fonts, unpkg, CSS url, meta refresh), then click `Preset: Multi-Chunk SPA (54KB)` showing the SVG Silicon Chunk Allocation Map (`put` + `c1` + `c2`).
- **Narration**:
  > "Before paying any X Layer gas, builders audit their static folder locally. TapeForge flags external Web2 leaks, non-NFC filenames, and splits assets larger than 24,000 bytes across deterministic putFile and appendChunk budgets—estimating exact OKB gas cost live."

## Scene 4 (1:35 – 2:05) — Calldata Queue & Zero-Dep CLI Self-Audit
- **Screen**: Click `Generate Publish Calldata Queue ->` (Tab 3), scroll the 6 ordered `SiteRegistry` transactions (`putFile`, `appendChunk`, `setFallback`), then flash terminal running `node bin/tapeforge.mjs audit ./public` showing `Purity Score: 100/100 | 100% On-Chain Badge: PASS`.
- **Narration**:
  > "Finally, TapeForge compiles exact ABI-encoded calldata ready for OKX Wallet or CI automation via our zero-dependency CLI. And because TapeForge's own UI has zero external URLs, it scores 100 out of 100 on its own on-chain purity audit—ready to run on X Layer itself."
