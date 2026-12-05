import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { XLAYER_MAINNET } from '../public/js/config.mjs';
import { createXLayerClient } from '../public/js/rpc.mjs';

async function main() {
  const client = createXLayerClient({ network: XLAYER_MAINNET });

  console.log('1. Checking live X Layer TapeOut protocol health...');
  const health = await client.getProtocolHealth();
  assert.ok(health.blockNumber > 70_000_000, 'Expected live X Layer mainnet block');
  assert.ok(health.cpuCount >= 480, `Expected >= 480 X Layer processors, got ${health.cpuCount}`);
  assert.equal(health.pins.registryPinned, true, 'SiteRegistry ERC-1967 implementation pin mismatch');
  assert.equal(health.pins.bindingPinned, true, 'DomainBinding ERC-1967 implementation pin mismatch');
  console.log(`   OK block=#${health.blockNumber} cpus=${health.cpuCount} quorum=${health.quorumStatus} pins=VERIFIED`);

  for (const siteName of ['1.2.2.tape', '2.2.0.tape', '1.2.0.tape']) {
    console.log(`2. Inspecting live DeWEB site ${siteName}...`);
    const report = await client.inspectSite(siteName);
    assert.equal(report.isOpened, true);
    assert.ok(report.files.length >= 1, `Expected files inside ${siteName}`);
    assert.equal(report.allBytesVerified, true, `Expected all bytes verified in ${siteName}`);
    console.log(`   OK ${report.tapeName} container=${report.container} live=${report.isContainerLive} files=${report.files.length} pureOnChain=${report.pureOnChain}`);
  }

  console.log('3. Running CLI self-audit (`node bin/tapeforge.mjs audit ./public`)...');
  const cliOut = execFileSync(process.execPath, ['bin/tapeforge.mjs', 'audit', './public'], { encoding: 'utf8' });
  assert.ok(cliOut.includes('100% On-Chain Badge: PASS'));
  console.log('   OK CLI self-audit passed (0 violations)');

  console.log('\nALL LIVE X LAYER SMOKE CHECKS PASSED!');
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
