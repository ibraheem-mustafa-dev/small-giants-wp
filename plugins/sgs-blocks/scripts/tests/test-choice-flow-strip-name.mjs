/**
 * The showcase flow names the product the same way in the narrow strip as in the wide summary (Spec 43 FR-43-24):
 * the name sits the same distance under the brand in both, in Chromium with the block's real stylesheet.
 *
 * Run from the repo root: node --test plugins/sgs-blocks/scripts/tests/test-choice-flow-strip-name.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PLUGIN = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );
const require = createRequire( path.resolve( PLUGIN, '..', '..', 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );
const css = readFileSync( path.join( PLUGIN, 'src/blocks/choice-flow/style.css' ), 'utf8' );

const identity = '<span class="sgs-choice-flow__summary-brand">Brand</span><span class="sgs-choice-flow__summary-product">Name</span>';

test( 'the strip keeps the wide summary\'s space above the product name', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<style>${ css }</style><div class="sgs-choice-flow--layout-showcase"><aside class="sgs-choice-flow__summary">
			<span class="sgs-choice-flow__summary-summary-name">${ identity }</span><div class="sgs-choice-flow__summary-identity">${ identity }</div></aside></div>` );
		const gaps = await page.$$eval( '.sgs-choice-flow__summary-product', ( all ) => all.map( ( el ) => getComputedStyle( el ).marginTop ) );
		assert.deepEqual( gaps, [ '6px', '6px' ] );
	} finally {
		await browser.close();
	}
} );
