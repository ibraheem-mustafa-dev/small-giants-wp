/**
 * The shop filters' plain-panel checkbox list (the brand list, 16 or more options) shows every option in its one scrolling box
 * and prints no "Show N more" button (the draft's brand list):
 *
 * - WooCommerce prints its first 15 options and the button for the rest; with the plain panel on, the theme starts the block's
 *   context expanded with a limit no list reaches, so every option is a real item and the button is hidden
 *   (tests/run-shop-filter-list-all-options-standalone.php: the plain panel changes it, the default panel and other blocks do not).
 * - The overlay scroller appends its thumb INTO the list it mounts, where WooCommerce's Interactivity template takes the thumb
 *   for the slot of the 16th option; no overlay-scroll selector mounts that list, so the thumb is never an item.
 *
 * Run from the repo root: node --test theme/sgs-theme/tests/shop-filter-list-all-options.test.mjs
 * Needs php on the PATH.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const { OVERLAY_SELECTORS } = await import( pathToFileURL( path.join( HERE, '..', 'assets', 'js', 'sgs-overlay-scroll.js' ) ).href );

test( 'no overlay-scroll selector mounts the plain-panel checkbox list', () => {
	const entries = OVERLAY_SELECTORS.split( ',' );
	assert.ok( entries.includes( '.sgs-shop-filters__scroll' ), 'control: the filter drawer scroller is still mounted' );
	assert.ok( entries.includes( '.sgs-cart__panel-items' ), 'control: the cart panel scroller is still mounted' );
	const offending = entries.filter( ( s ) => /checkbox-list__items/.test( s ) );
	assert.deepEqual( offending, [], `OVERLAY_SELECTORS still mounts the brand list (the thumb is appended into the list and swallows the 16th brand): ${ offending.join( ' | ' ) }` );
} );

test( 'the plain panel prints every option and no Show N more button; other sites and blocks are untouched', () => {
	let out = '';
	try {
		out = execFileSync( 'php', [ path.join( HERE, 'run-shop-filter-list-all-options-standalone.php' ) ], { encoding: 'utf8' } );
	} catch ( e ) {
		assert.fail( String( e.stdout || e.message ) );
	}
	assert.match( out, /\b0 failed\b/, out );
	assert.doesNotMatch( out, /^FAIL /m, out );
} );
