// A block stylesheet never fades by `opacity` a part that takes a colour setting: a chosen colour would be drawn diluted. A default
// fade is written as a colour (color-mix with transparent), which the setting's own colour rule replaces.
// Run: node --test tests/faded-colour-parts.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';

const BLOCKS = new URL( '../../../plugins/sgs-blocks/src/blocks/', import.meta.url );
const flat = ( s ) => String( s ).toLowerCase().replace( /[-_]/g, '' );
// Rules that fade a state or a control's icon, not words a colour setting paints.
const STATE = /hover|disabled|::|loading|busy|unavailable|excluded|hidden|muted|placeholder|editor|show-in/;
// Elements whose name ends like a colour setting's but are another element (the quantity label is read by screen readers only).
const OTHER = new Set( [ 'sgs/option-picker sublabel', 'sgs/cart itemqtylabel' ] );

export function fadedColourParts( css, elements, block ) {
	const out = [];
	for ( const [ , selector, body ] of css.replace( /\/\*[\s\S]*?\*\//g, '' ).matchAll( /([^{}]+)\{([^{}]*)\}/g ) ) {
		if ( ! /(?<![-\w])opacity:\s*0?\.\d/.test( body ) || STATE.test( selector ) ) {
			continue;
		}
		// The element the rule fades: the last block element its selector names.
		const name = [ ...selector.matchAll( /__([a-z0-9-]+)/g ) ].at( -1 )?.[ 1 ];
		const part = flat( name ?? '' );
		const taken = !! name && elements.some( ( e ) => part === e || ( e.length >= 5 && part.endsWith( e ) ) || part.endsWith( `item${ e }` ) || e === `item${ part }` );
		taken && ! OTHER.has( `${ block } ${ part }` ) && out.push( selector.trim().replace( /\s+/g, ' ' ) );
	}
	return out;
}

test( 'no block fades a part that has a colour setting by opacity', () => {
	const db = openDb();
	const found = [];
	for ( const dir of fs.readdirSync( BLOCKS ) ) {
		const file = new URL( `${ dir }/style.css`, BLOCKS );
		if ( ! fs.existsSync( file ) ) {
			continue;
		}
		const elements = db.prepare( "SELECT DISTINCT css_element FROM block_attributes WHERE block_slug = ? AND css_property = 'color' AND css_element IS NOT NULL AND css_element NOT LIKE '%badge%'" ).all( `sgs/${ dir }` ).map( ( r ) => flat( r.css_element ) );
		found.push( ...fadedColourParts( fs.readFileSync( file, 'utf8' ), elements, `sgs/${ dir }` ).map( ( s ) => `${ dir }: ${ s }` ) );
	}
	assert.deepEqual( found, [] );
} );

test( 'the check sees a faded part with a colour setting, and leaves states and uncoloured parts (negative controls)', () => {
	assert.equal( fadedColourParts( '.sgs-x__panel-tax-note { opacity: 0.75; }', [ 'paneltaxnote' ], 'sgs/x' ).length, 1 );
	assert.equal( fadedColourParts( '.sgs-x__note:disabled { opacity: 0.4; } .sgs-x__image { opacity: 0.5; }', [ 'note' ], 'sgs/x' ).length, 0 );
} );
