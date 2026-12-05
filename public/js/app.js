import { XLAYER_MAINNET, LIMITS } from './config.mjs';
import { createXLayerClient } from './rpc.mjs';
import {
  auditStaticBundle,
  buildPublishTransactions,
  AUDIT_DEMO_PRESETS,
} from './auditor.mjs';

const client = createXLayerClient({ network: XLAYER_MAINNET });

const state = {
  health: null,
  lastSite: null,
  lastAudit: null,
  lastAuditRawFiles: AUDIT_DEMO_PRESETS.clean.files,
  txQueue: [],
  cpuStart: 0,
  walletAccount: null,
  walletChainId: null,
};

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shortHex(hex, head = 8, tail = 6) {
  const s = String(hex || '');
  if (s.length <= head + tail + 3) return s;
  return `${s.slice(0, head)}...${s.slice(-tail)}`;
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
}

async function refreshTelemetry() {
  try {
    const health = await client.getProtocolHealth();
    state.health = health;
    document.getElementById('teleBlock').textContent = `#${health.blockNumber.toLocaleString()} (${health.gasPriceGwei} gwei)`;
    document.getElementById('teleCpus').textContent = `${health.cpuCount} deployed`;
    document.getElementById('teleRegistryPin').textContent = health.pins.registryPinned
      ? `PINNED (${shortHex(health.pins.registryImpl, 6, 4)})`
      : 'UNPINNED MISMATCH';
    document.getElementById('teleMonthlyFee').textContent = `${health.monthlyFeeOkb} OKB / 30d`;
    const okOps = health.operators.filter((o) => o.ok).map((o) => o.operator.toUpperCase()).join(' + ');
    document.getElementById('teleQuorum').textContent = `${health.quorumStatus} (${okOps})`;
  } catch (err) {
    document.getElementById('teleBlock').textContent = `RPC Offline (${err.message})`;
  }
}

function renderQuorumAndPurity(report) {
  const qEl = document.getElementById('quorumCards');
  qEl.innerHTML = report.operators.map((op) => {
    const badge = op.ok
      ? `<span class="pill pill-ok">MATCH · ${op.latencyMs}ms</span>`
      : `<span class="pill pill-err">ERR · ${esc(op.error)}</span>`;
    return `<div class="op-row">
      <div><strong>${esc(op.operator.toUpperCase())}</strong> <span class="mono">${esc(op.url)}</span></div>
      <div>${badge}</div>
    </div>`;
  }).join('');

  const pEl = document.getElementById('livePurityBox');
  if (report.files.length === 0) {
    pEl.innerHTML = `<div class="purity-headline">No files uploaded to container yet</div>`;
  } else if (report.pureOnChain && report.allBytesVerified) {
    pEl.innerHTML = `<div class="purity-headline" style="color:var(--green)">
      ● PASS: 100% On-Chain Pure &amp; Byte-for-Byte SHA-256 Verified
    </div>
    <div class="muted-note">Zero external CDN/font/script URLs detected across ${report.files.length} files. Quorum: ${esc(report.quorumStatus)}.</div>`;
  } else {
    pEl.innerHTML = `<div class="purity-headline" style="color:var(--amber)">
      ▲ Audited ${report.files.length} files · External refs: ${report.purityIssues.length} · All SHA-256 OK: ${report.allBytesVerified}
    </div>`;
  }
}

async function runInspect(target) {
  const statusEl = document.getElementById('inspectStatus');
  statusEl.className = 'status-banner warn';
  statusEl.textContent = `Querying ${target} across independent operators...`;

  try {
    const report = await client.inspectSite(target);
    state.lastSite = report;

    document.getElementById('resName').textContent = report.tapeName;
    document.getElementById('resNetwork').textContent = `${report.networkName} (chainId ${report.chainId})`;
    document.getElementById('resProcessor').textContent = `#${report.cpuIndex ?? '?'} ${report.cpuName} (${shortHex(report.cpuAddress)})`;
    document.getElementById('resContainer').textContent = report.container;
    document.getElementById('resOwner').textContent = report.owner || 'Unminted';
    document.getElementById('resOpened').textContent = report.isOpened ? 'OPENED (ERC-6551 Ready)' : 'NOT OPENED';
    document.getElementById('resLive').textContent = report.isContainerLive
      ? `LIVE (paidUntil ${new Date(report.paidUntilTs * 1000).toISOString().slice(0, 10)})`
      : 'UNBOUND (Requires ?dev preview or DomainBinding.bind)';
    document.getElementById('resFallback').textContent = report.fallbackPath || '(none)';

    renderQuorumAndPurity(report);

    const tbody = document.getElementById('liveFilesTbody');
    if (report.files.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Container has 0 paths written in SiteRegistry.</td></tr>';
    } else {
      tbody.innerHTML = report.files.map((f) => {
        const pillClass = f.verification === 'verified' ? 'pill-ok' : f.verification === 'no-hash' ? 'pill-warn' : 'pill-err';
        return `<tr>
          <td class="mono">${esc(f.path)}</td>
          <td class="mono">${esc(f.contentType)}</td>
          <td class="mono">${f.size.toLocaleString()} B</td>
          <td class="mono">${f.chunkCount}</td>
          <td class="mono" title="${esc(f.onChainSha256)}">${esc(shortHex(f.onChainSha256, 12, 8))}</td>
          <td><span class="pill ${pillClass}">${esc(f.verification.toUpperCase())}</span></td>
        </tr>`;
      }).join('');
    }

    const htmlFile = report.files.find((f) => /\.html?$/i.test(f.path) && f.textPreview);
    const frame = document.getElementById('sandboxFrame');
    if (htmlFile) {
      document.getElementById('previewFileLabel').textContent = `${report.tapeName}/${htmlFile.path}`;
      frame.srcdoc = htmlFile.textPreview;
    } else {
      document.getElementById('previewFileLabel').textContent = 'No HTML entrypoint';
      frame.srcdoc = '<!doctype html><body><p style="font-family:sans-serif;padding:16px">No HTML file in container.</p></body>';
    }

    statusEl.className = report.allBytesVerified ? 'status-banner ok' : 'status-banner warn';
    statusEl.textContent = `Verified ${report.tapeName} on ${report.networkName}: ${report.files.length} file(s), ${report.quorumStatus}, pureOnChain=${report.pureOnChain}.`;
  } catch (err) {
    statusEl.className = 'status-banner err';
    statusEl.textContent = `Inspection error: ${err.message}`;
  }
}

async function loadProcessorDirectory(start = 0) {
  const grid = document.getElementById('processorGrid');
  grid.innerHTML = '<div class="muted-note">Loading X Layer processors...</div>';
  try {
    const res = await client.listProcessors(start, 8);
    state.cpuStart = res.start;
    document.getElementById('cpuPageLabel').textContent = `${res.start}–${Math.max(res.start, res.start + res.items.length - 1)} / ${res.total}`;
    grid.innerHTML = res.items.map((item) => `<div class="cpu-card">
      <div class="cpu-id">CPU #${item.index}</div>
      <div class="cpu-name">${esc(item.name)}</div>
      <div class="cpu-addr">${esc(shortHex(item.address, 8, 6))}</div>
    </div>`).join('');
  } catch (err) {
    grid.innerHTML = `<div class="muted-note">Processor read failed: ${esc(err.message)}</div>`;
  }
}

function renderChunkSvg(audit) {
  const box = document.getElementById('chunkSvgContainer');
  const files = audit.files;
  if (!files.length) {
    box.innerHTML = '<div class="muted-note">No files loaded.</div>';
    return;
  }

  const rowH = 38;
  const padTop = 18;
  const height = padTop + files.length * rowH + 16;
  const barX = 185;
  const maxW = 335;

  const rows = files.map((f, idx) => {
    const y = padTop + idx * rowH;
    const shortName = f.path.length > 22 ? `...${f.path.slice(-19)}` : f.path;
    let cursor = barX;
    const blocks = f.chunkSizes.map((sz, cIdx) => {
      const ratio = Math.max(0.06, sz / LIMITS.chunkBytes);
      const blockW = Math.min(82, Math.max(18, Math.round(ratio * 96)));
      const x = cursor;
      cursor += blockW + 4;
      if (x + blockW > barX + maxW) return '';
      const fill = cIdx === 0 ? '#0B6E4F' : '#B45309';
      return `<rect x="${x}" y="${y + 4}" width="${blockW}" height="18" rx="2" fill="${fill}"/>
        <text x="${x + blockW / 2}" y="${y + 16}" text-anchor="middle" fill="#FFFFFF" font-size="9.5" font-family="ui-monospace, monospace">${cIdx === 0 ? 'put' : 'c' + cIdx}</text>`;
    }).join('');

    return `<text x="8" y="${y + 17}" fill="#111315" font-size="11.5" font-family="ui-monospace, monospace">${esc(shortName)}</text>
      ${blocks}
      <text x="590" y="${y + 17}" text-anchor="end" fill="#525960" font-size="11" font-family="ui-monospace, monospace">${f.chunkCount}x (${f.bytesLength.toLocaleString()} B)</text>`;
  }).join('');

  box.innerHTML = `<svg viewBox="0 0 600 ${height}" width="100%" role="img" aria-label="24KB Silicon Chunk Allocation Map">
    <rect width="600" height="${height}" fill="#FAF9F5"/>
    ${rows}
  </svg>`;
}

async function runAudit(rawFiles) {
  state.lastAuditRawFiles = rawFiles;
  const gasPriceWei = state.health ? BigInt(state.health.gasPriceWei) : 100_000_000n;
  const audit = await auditStaticBundle(rawFiles, { gasPriceWei });
  state.lastAudit = audit;

  const scoreEl = document.getElementById('auditScore');
  scoreEl.textContent = `${audit.purityScore}/100`;
  scoreEl.style.color = audit.pureOnChain ? 'var(--green)' : 'var(--red)';
  document.getElementById('auditBadge').textContent = audit.pureOnChain
    ? 'PASS: 100% On-Chain Badge Eligible'
    : `FAIL: ${audit.violationCount} external violation(s)`;
  document.getElementById('auditBytes').textContent = `${(audit.totalBytes / 1024).toFixed(1)} KB`;
  document.getElementById('auditFilesCount').textContent = `${audit.fileCount} verified file(s)`;
  document.getElementById('auditChunks').textContent = `${audit.totalChunks} chunk(s)`;
  document.getElementById('auditGas').textContent = audit.totalGas.toLocaleString();
  document.getElementById('auditOkb').textContent = `~${audit.gasCostOkb.toFixed(6)} OKB at live gas`;

  renderChunkSvg(audit);

  const issuesEl = document.getElementById('auditIssuesList');
  const allNotes = [...audit.issues, ...audit.warnings];
  if (allNotes.length === 0) {
    issuesEl.innerHTML = `<div class="issue-item clean">
      <strong>Clean Bundle — Zero SPEC §8 Violations</strong>
      <div>Every HTML, CSS, path, and MIME entry satisfies TapeKit v0.2 100%-on-chain requirements.</div>
    </div>`;
  } else {
    issuesEl.innerHTML = allNotes.map((n) => `<div class="issue-item ${n.severity === 'warning' ? 'warn' : ''}">
      <div><strong>[${esc(n.where)}]</strong> <span class="mono">${esc(n.path)}</span></div>
      <div class="mono" style="margin:3px 0">${esc(n.url)}</div>
      <div>${esc(n.fix)}</div>
    </div>`).join('');
  }

  document.getElementById('auditFilesTbody').innerHTML = audit.files.map((f) => `<tr>
    <td class="mono">${esc(f.path)}</td>
    <td class="mono">${esc(f.contentType)}</td>
    <td class="mono">${f.bytesLength.toLocaleString()} B</td>
    <td class="mono">${f.chunkCount} (${f.chunkSizes.join(' + ')} B)</td>
    <td class="mono" title="${esc(f.sha256)}">${esc(shortHex(f.sha256, 12, 8))}</td>
    <td class="mono">${f.estimatedGas.toLocaleString()}</td>
  </tr>`).join('');

  rebuildPublishQueue();
}

function rebuildPublishQueue() {
  const feedback = document.getElementById('pubFeedback');
  const listEl = document.getElementById('txQueueList');
  if (!state.lastAudit) return;

  try {
    const container = document.getElementById('pubContainer').value.trim();
    const fallbackPath = document.getElementById('pubFallback').value.trim();
    const activationName = document.getElementById('pubActivateName').value.trim();
    const activationMonths = Number(document.getElementById('pubActivateMonths').value || 0);
    const monthlyFeeWei = state.health ? BigInt(state.health.monthlyFeeWei) : 0n;

    const txs = buildPublishTransactions({
      container,
      audit: state.lastAudit,
      fallbackPath,
      activationName,
      activationMonths,
      monthlyFeeWei,
      network: XLAYER_MAINNET,
    });
    state.txQueue = txs;

    feedback.textContent = `${txs.length} deterministic transaction(s) ready for SiteRegistry.`;
    listEl.innerHTML = txs.map((tx, idx) => `<div class="tx-card">
      <div class="tx-head">
        <div>
          <span class="pill pill-ok">STEP ${tx.step}</span>
          <strong>${esc(tx.contract)}.${esc(tx.method)}()</strong>
          <span class="mono">${esc(tx.summary)}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm sign-tx-btn" data-tx-idx="${idx}">
          Sign &amp; Send via Wallet
        </button>
      </div>
      <div class="tx-meta mono">
        to: ${esc(tx.to)} | estGas: ${tx.estimatedGas.toLocaleString()} | selector: ${esc(tx.data.slice(0, 10))} | calldata: ${tx.data.length / 2 - 1} bytes
      </div>
    </div>`).join('');
  } catch (err) {
    feedback.textContent = `Queue error: ${err.message}`;
    listEl.innerHTML = '';
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    alert('No EVM wallet detected (install OKX Wallet or MetaMask to sign X Layer transactions).');
    return;
  }
  const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
  state.walletAccount = accounts[0] || null;
  const chainId = await window.ethereum.request({ method: 'eth_chainId' });
  state.walletChainId = parseInt(chainId, 16);

  if (state.walletChainId !== XLAYER_MAINNET.chainId) {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: XLAYER_MAINNET.chainHex }],
      });
      state.walletChainId = XLAYER_MAINNET.chainId;
    } catch (switchErr) {
      if (switchErr.code === 4902) {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: XLAYER_MAINNET.chainHex,
            chainName: XLAYER_MAINNET.name,
            nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
            rpcUrls: ['https://rpc.xlayer.tech'],
            blockExplorerUrls: ['https://www.oklink.com/xlayer'],
          }],
        });
      }
    }
  }
  const btn = document.getElementById('connectWalletBtn');
  btn.textContent = state.walletAccount ? `Connected: ${shortHex(state.walletAccount, 6, 4)}` : 'Connect OKX / EVM Wallet';
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('connectWalletBtn').addEventListener('click', () => {
    connectWallet().catch((err) => alert(err.message));
  });

  document.getElementById('inspectForm').addEventListener('submit', (e) => {
    e.preventDefault();
    runInspect(document.getElementById('inspectInput').value);
  });

  document.getElementById('livePresetChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    document.querySelectorAll('#livePresetChips .chip-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('inspectInput').value = btn.dataset.target;
    runInspect(btn.dataset.target);
  });

  document.getElementById('togglePreviewBtn').addEventListener('click', () => {
    document.getElementById('sandboxPreviewWrap').classList.toggle('hidden');
  });

  document.getElementById('cpuPrevBtn').addEventListener('click', () => {
    loadProcessorDirectory(Math.max(0, state.cpuStart - 8));
  });
  document.getElementById('cpuNextBtn').addEventListener('click', () => {
    loadProcessorDirectory(state.cpuStart + 8);
  });

  document.getElementById('auditPresetChips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-btn');
    if (!btn) return;
    document.querySelectorAll('#auditPresetChips .chip-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const preset = AUDIT_DEMO_PRESETS[btn.dataset.auditPreset];
    if (preset) runAudit(preset.files);
  });

  document.getElementById('folderInput').addEventListener('change', async (e) => {
    const selected = [...(e.target.files || [])];
    if (!selected.length) return;
    const loaded = [];
    for (const f of selected) {
      const rel = f.webkitRelativePath ? f.webkitRelativePath.replace(/^[^/]+\//, '') : f.name;
      if (rel.startsWith('.git/') || rel.includes('node_modules/')) continue;
      loaded.push({ path: rel, bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    await runAudit(loaded);
  });

  document.getElementById('sendToPublishBtn').addEventListener('click', () => {
    rebuildPublishQueue();
    switchTab('publisher');
  });

  document.getElementById('rebuildQueueBtn').addEventListener('click', rebuildPublishQueue);

  document.getElementById('downloadPlanBtn').addEventListener('click', () => {
    const payload = {
      network: XLAYER_MAINNET.name,
      chainId: XLAYER_MAINNET.chainId,
      registry: XLAYER_MAINNET.registry,
      transactions: state.txQueue,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tapeforge-plan.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById('copyCliBtn').addEventListener('click', async () => {
    const container = document.getElementById('pubContainer').value.trim();
    const fallback = document.getElementById('pubFallback').value.trim();
    const cmd = `node bin/tapeforge.mjs plan ./public --container ${container}${fallback ? ` --fallback ${fallback}` : ''} --out tapeforge-plan.json`;
    await navigator.clipboard?.writeText(cmd).catch(() => {});
    document.getElementById('pubFeedback').textContent = `Copied: ${cmd}`;
  });

  document.getElementById('txQueueList').addEventListener('click', async (e) => {
    const btn = e.target.closest('.sign-tx-btn');
    if (!btn) return;
    const tx = state.txQueue[Number(btn.dataset.txIdx)];
    if (!tx) return;
    try {
      if (!state.walletAccount) await connectWallet();
      const txHash = await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [{ from: state.walletAccount, to: tx.to, value: tx.value, data: tx.data }],
      });
      document.getElementById('pubFeedback').textContent = `Broadcasted step ${tx.step}: ${txHash}`;
    } catch (err) {
      document.getElementById('pubFeedback').textContent = `Wallet tx cancelled/failed: ${err.message}`;
    }
  });
}

async function init() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  const initialTab = params.get('tab');
  const initialSite = params.get('site') || '1.2.2.tape';
  const initialPreset = params.get('preset') || 'clean';

  if (initialTab && ['inspector', 'auditor', 'publisher'].includes(initialTab)) {
    switchTab(initialTab);
  }

  document.getElementById('inspectInput').value = initialSite;
  const presetObj = AUDIT_DEMO_PRESETS[initialPreset] || AUDIT_DEMO_PRESETS.clean;
  document.querySelectorAll('#auditPresetChips .chip-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.auditPreset === presetObj.id);
  });

  await Promise.all([
    refreshTelemetry(),
    runInspect(initialSite),
    loadProcessorDirectory(0),
    runAudit(presetObj.files),
  ]);
}

init();
