import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createServer } from '../server.mjs';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '..', 'docs', 'screenshots');

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];

async function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    try {
      await fs.access(p);
      return p;
    } catch {
      // continue
    }
  }
  throw new Error('Chrome/Edge executable not found');
}

async function capture(browser, url, outFile, waitMs = 6500) {
  await execFileAsync(browser, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--window-size=1440,1040',
    `--virtual-time-budget=${waitMs}`,
    `--screenshot=${outFile}`,
    url,
  ], { timeout: 30_000 });
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await findBrowser();
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await capture(browser, `${baseUrl}/?tab=inspector&site=1.2.2.tape`, path.join(OUT_DIR, '01-live-xlayer-inspector.png'), 7500);
    await capture(browser, `${baseUrl}/?tab=auditor&preset=violations`, path.join(OUT_DIR, '02-purity-chunk-auditor.png'), 4000);
    await capture(browser, `${baseUrl}/?tab=publisher&preset=multichunk`, path.join(OUT_DIR, '03-publish-calldata-studio.png'), 4000);
    console.log('Captured 3 screenshots to', OUT_DIR);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
