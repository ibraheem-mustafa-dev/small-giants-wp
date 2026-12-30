/**
 * A review card's footer lines the name up with the date on its first baseline, in Chromium, on the block's real style.css.
 *
 * Run from the repo root: node --test plugins/sgs-blocks/scripts/tests/test-testimonial-review-footer.mjs
 * Needs Playwright's Chromium (installed under scripts/computed-route).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..', '..' );
const require = createRequire( path.join( REPO, 'scripts', 'computed-route', 'package.json' ) );
const { chromium } = require( 'playwright' );
const CSS = readFileSync( path.join( HERE, '..', '..', 'src', 'blocks', 'testimonial', 'style.css' ), 'utf8' );

let browser;
before( async () => {
	browser = await chromium.launch();
} );
after( async () => {
	await browser?.close();
} );

/** How far below the footer's top the name and the date start. */
async function offsets( footerClass ) {
	const page = await browser.newPage();
	await page.setContent( `<!doctype html><style>p{margin:0;line-height:20px}${ CSS }</style><div class="sgs-testimonial"><div class="${ footerClass }" style="width:200px;flex-wrap:nowrap"><p>Sam</p><p style="width:90px">12 September 2026</p></div></div>` );
	const out = await page.$eval( `.${ footerClass.split( ' ' ).pop() }`, ( el ) => {
		const top = el.getBoundingClientRect().top + parseFloat( getComputedStyle( el ).paddingTop );
		return [ ...el.children ].map( ( c ) => Math.round( c.getBoundingClientRect().top - top ) );
	} );
	await page.close();
	return out;
}

test( 'a one-line name stays level with a two-line date on a review card', async () => {
	assert.deepEqual( await offsets( 'sgs-testimonial__footer sgs-testimonial__footer--review' ), [ 0, 0 ] );
} );

test( 'the footer of any other card still centres the name', async () => {
	const [ name, date ] = await offsets( 'sgs-testimonial__footer' );
	assert.ok( name > date, `${ name } and ${ date }` );
} );
