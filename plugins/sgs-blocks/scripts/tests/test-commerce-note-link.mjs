/**
 * A commerce note's link after words wraps with them and ignores the Link tap height; a note that is only its link keeps
 * a tap box of that height (Spec 27 FR-30-22), in Chromium with the block's real stylesheet and its render.php markup.
 *
 * Run from the repo root: node --test plugins/sgs-blocks/scripts/tests/test-commerce-note-link.mjs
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
const css = readFileSync( path.join( PLUGIN, 'src/blocks/commerce-note/style.css' ), 'utf8' );

const link = '<a class="sgs-commerce-note__link" href="#">read every ingredient we use here</a>';

test( 'a link after words wraps with them; a link alone keeps its tap box', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( `<style>body{font:16px/20px sans-serif}p{width:220px}${ css }</style>
			<p class="sgs-commerce-note" style="--sgs-commerce-note-link-min-height:60px"><span class="sgs-commerce-note__text">Allergens are listed, so</span> ${ link }</p>
			<p class="sgs-commerce-note">${ link }</p><p class="sgs-commerce-note" style="--sgs-commerce-note-link-min-height:60px">${ link }</p>` );
		const [ words, alone, set ] = await page.$$eval( '.sgs-commerce-note__link', ( all ) => all.map( ( el ) => ( {
			display: getComputedStyle( el ).display,
			height: el.getBoundingClientRect().height,
			lines: el.getClientRects().length,
			sharesLine: el.previousElementSibling ? Math.abs( el.getClientRects()[ 0 ].top - [ ...el.previousElementSibling.getClientRects() ].pop().top ) < 1 : null,
		} ) ) );
		assert.equal( words.display, 'inline' );
		assert.ok( words.lines > 1 && words.sharesLine, 'the link starts on the words\' line and wraps' );
		assert.equal( alone.height, 44 );
		assert.equal( set.height, 60 );
	} finally {
		await browser.close();
	}
} );
