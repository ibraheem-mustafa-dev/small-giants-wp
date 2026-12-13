// LIVE (R104): needs a rebuild of the Mama's clone to pass. Read-only: it only loads pages.
// Each product page marks the draft's own current menu item (draft Product.dc.html: navKey = ?sub=1 ? 'sub' : Zookies ? 'shop' : 'gifts'):
//   /product/zookies/        -> Shop            (aria-current=page on Shop and on no other header link)
//   /product/taster-trio/    -> Gifts
//   /product/zookies/?sub=1  -> Subscribe & save
// Run: node plugins/sgs-blocks/tests/playwright/fix-R104.check.mjs   (from E:/sgs-tmp/wt-tests; needs the Mama's clone on localhost:8141)
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', '..', '..', '..', 'scripts', 'computed-route', 'package.json'));
const { chromium } = require('playwright');

const BASE = process.env.CLONE_URL || 'http://localhost:8141';
const CASES = [
	['/product/zookies/', 'Shop'],
	['/product/taster-trio/', 'Gifts'],
	['/product/zookies/?sub=1', 'Subscribe & save'],
];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
let failed = 0;
for (const [url, want] of CASES) {
	await page.goto(BASE + url, { waitUntil: 'load' });
	await page.waitForTimeout(500);
	const marked = await page.evaluate(() =>
		[...document.querySelectorAll('.wp-block-sgs-nav-bar-menu .sgs-nav-bar-menu__link[aria-current="page"]')].map((a) => a.textContent.replace(/\s+/g, ' ').trim()));
	const ok = marked.length === 1 && marked[0] === want;
	if (!ok) failed++;
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${url}: expected header item "${want}" alone to be current, got [${marked.join(' | ')}]`);
}
await browser.close();
process.exit(failed ? 1 : 0);
