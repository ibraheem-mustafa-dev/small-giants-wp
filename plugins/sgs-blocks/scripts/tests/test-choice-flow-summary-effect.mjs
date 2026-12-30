/**
 * The showcase flow draws a chosen photo treatment on the stage photo and on the narrow strip's thumbnail alike, with the
 * tag inside each picture (Spec 43 FR-43-24), in Chromium with the block's real stylesheet.
 *
 * Run from the repo root: node --test plugins/sgs-blocks/scripts/tests/test-choice-flow-summary-effect.mjs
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

const picture = ( name, effect ) => `<span class="${ name } ${ effect && `is-effect-${ effect }` }"><img class="sgs-choice-flow__summary-image" alt=""><span class="sgs-choice-flow__summary-effect">Tint</span></span>`;

test( 'each treatment changes both pictures the same way, and the tag belongs to its picture', async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const seen = new Set();
		for ( const effect of [ '', 'dim', 'deepen', 'soften', 'brighten' ] ) {
			await page.setContent( `<style>${ css } *{transition:none!important}</style><div class="sgs-choice-flow--layout-showcase"><aside class="sgs-choice-flow__summary">${
				picture( 'sgs-choice-flow__summary-summary-media', effect ) }${ picture( 'sgs-choice-flow__summary-media', effect ) }</aside></div>` );
			const [ strip, stage ] = await page.$$eval( '.sgs-choice-flow__summary-image', ( all ) => all.map( ( el ) => getComputedStyle( el ).filter ) );
			assert.equal( strip, stage, `${ effect || 'no effect' }: the strip matches the stage` );
			assert.equal( 'none' === strip, ! effect, `${ effect || 'no effect' }: ${ strip }` );
			seen.add( strip );
			const holders = await page.$$eval( '.sgs-choice-flow__summary-effect', ( all ) => all.map( ( el ) => [ getComputedStyle( el ).position, getComputedStyle( el.parentElement ).position ] ) );
			holders.forEach( ( [ tag, holder ] ) => {
				assert.equal( tag, 'absolute' );
				assert.notEqual( holder, 'static', 'the tag sits on its own picture' );
			} );
		}
		assert.equal( seen.size, 5, 'each treatment looks different' );
	} finally {
		await browser.close();
	}
} );
