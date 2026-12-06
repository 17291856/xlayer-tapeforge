# OKX Web3 Submission Copy — TapeForge (X Layer TapeOut Accelerate Hackathon)

## Project Name
TapeForge — X Layer TapeOut DeWEB Proof-of-Data Verifier, Purity Auditor & 24KB Publishing Studio

## One-Line Pitch
A zero-dependency web workbench & CLI that verifies X Layer TapeOut `.tape` sites across multi-RPC quorums, catches SPEC §8 "100% On-Chain" leaks before you spend gas, and compiles deterministic 24KB `SiteRegistry` calldata.

## Product Overview & Problem Solved
On-chain websites powered by TapeOut DeWEB on **X Layer (Chain ID 196)** store every asset byte inside deterministic ERC-6551 circuit containers via `SiteRegistry`. However, developers deploying static apps frequently hit two costly hurdles:
1. External CDN/font references, `<meta http-equiv="refresh">`, malformed MIME types, or macOS NFD filenames silently fail the **TapeKit SPEC §8 "100% On-Chain" badge** *after* deployment transactions have already been broadcast.
2. Splitting assets above `24,000` bytes across `putFile` and indexed `appendChunk` transactions while verifying SHA-256 hashes and ERC-1967 proxy pins requires fragile manual scripting.

**TapeForge** brings everything into one zero-dependency workbench and CI-friendly Node.js CLI:
- **Workbench 1 — Live DeWEB Inspector & Proof-of-Data Verifier**: Resolves `<#ID>.2.<cpu>.tape` (`X Layer`), `<#ID>.<cpu>.tape` (`BNB`), or `0x` container addresses; verifies ERC-1967 implementation slots for `SiteRegistry` & `DomainBinding`; compares responses across independent operators (`OKX` + `dRPC`); recomputes in-browser/Node `SHA-256` against every retrieved file; and renders a safe `<iframe sandbox="">` preview alongside a live X Layer Processor Directory (`486+` processors).
- **Workbench 2 — SPEC §8 Purity & 24KB Chunk Lab**: Audits any local build folder (`dist/`, `public/`) before publishing, renders an interactive SVG Silicon Chunk Allocation Map (`<=24,000` bytes/chunk), and calculates exact X Layer deploy gas in OKB.
- **Workbench 3 — `SiteRegistry` Publishing Studio & CLI**: Compiles ordered ABI-encoded transactions (`putFile`, `appendChunk`, `setFallback`, optional `DomainBinding.bind`) for direct signing via OKX Wallet / EVM `window.ethereum` or JSON export via `node bin/tapeforge.mjs plan`.

Crucially, TapeForge's own web bundle (`public/`) contains **zero external URLs** and scores **100/100** (`0` violations) on its own SPEC §8 self-audit — ready for GitHub Pages *and* native deployment into an X Layer `.tape` container.

## Target Users, Go-To-Market & Revenue Model
- **Target Users**: X Layer DeWEB frontend teams, AI-agent infrastructure builders publishing verifiable manifests/UIs on-chain, and protocol auditors checking PoD integrity.
- **Customer Acquisition**:
  - Zero-friction browser workbench (no sign-up, no backend, no API keys) + drop-in CI purity gate (`node bin/tapeforge.mjs audit ./dist` exits with code `2` on external URL leaks).
  - Native distribution on GitHub Pages, Render, and inside an X Layer `.tape` container itself.
- **Revenue & Sustainability Model**:
  - Core CLI and single-developer workbench are MIT open-source.
  - Commercial sustainability via managed batch-chunk transaction relayers (resumable multi-chunk publishing for large frontends/games + automated `DomainBinding` renewal monitoring) and verification badges for commercial protocols moving frontends onto X Layer.

## TapeOut Features, Contracts & On-Chain Specifics Used
- **Chain**: X Layer Mainnet (`chainId: 196`, `area: 2`, currency `OKB`) + cross-chain read support for BNB Smart Chain (`chainId: 56`).
- **Processor Factory**: `0x1f09daefa827f02cbb40967cc91b259763760761` (`cpuCount`, `cpuAt`, processor directory)
- **Container Opener**: `0x536add8f30f03b69f6fbf29d425a816a0dc50106` (`accountOf`, `isOpened`)
- **SiteRegistry (UUPS Proxy)**: `0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6` (ERC-1967 pin check `0xa85c4143d1d4a77f54b8e4ecc9e6d1418afea45f`; reads `fileInfo`, `read`, `readRange`, `pathCount`, `pathsRange`, `fallbackPath`; encodes `putFile`, `appendChunk`, `setFallback`)
- **DomainBinding (UUPS Proxy)**: `0x68809fd2fb343aa57d0aeb7f33defe477c9666f9` (ERC-1967 pin check `0x5ebf29b80789e548907c707530c3c7607c4347df`; reads `isContainerLive`, `containerPaidUntil`, `monthlyFee`; encodes `bind`)
- **Verified Live Samples Tested**: `1.2.2.tape` (`Xehemoth`, container `0xfe3218367d05c32654cf9b60c82c39c2bef448f2`), `2.2.0.tape` (`0x25b20d3ea6b207506340eab2eb0f45edc800f6b3`), `1.2.0.tape` (`0xe2e5ffd861c8a0b50ce21a7bcbdd6bb5aac250ab`).

## Links
- Live Demo URL: https://17291856.github.io/xlayer-tapeforge/
- GitHub Repository: https://github.com/17291856/xlayer-tapeforge
- Demo Video (Unlisted YouTube): https://youtu.be/oQ77B4S_tpc
