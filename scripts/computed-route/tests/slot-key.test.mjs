// A block that draws several children of one tag holds each child's default look under its own path (lib/slot-key.mjs::keyOfSlot). The
// readers of that look answer for the child asked about, never for the first child of the same shape. Run: SGS_NO_SITE=1 node --test tests/slot-key.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import '../lib/fill-part-look.mjs';
import { LOOSE, keyOfSlot } from '../lib/slot-key.mjs';
import { defaultPaint, calibratedContext } from '../lib/fill-prop.mjs';
import { defaultPaint as paintOfAllWidths } from '../lib/resolve.mjs';
import { paintAt } from '../lib/css-equivalence/effect.mjs';
import { readAt } from '../lib/discovered-reads.mjs';
import { partResolver, resolveRow } from '../lib/part-look-resolve.mjs';

const PICTURE = 'div > div:nth-of-type(1)';
const WORDS = 'div > div:nth-of-type(2)';
const at = ( paint ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { _parentDisplay: 'flex', _position: 'static', display: 'block', ...paint } ] ) );
const CAL = { block: 'sgs/x', elements: { '': at( {} ), [ PICTURE ]: at( { 'padding-left': '0px' } ), [ WORDS ]: at( { 'padding-left': '24px', display: 'flex' } ) }, settings: {} };

test( 'MUST FAIL: the second child of a tag is read at its own path, not at the first child of its shape', () => {
	assert.equal( keyOfSlot( CAL.elements, WORDS ), WORDS );
	assert.equal( defaultPaint( CAL, WORDS, 1440, 'padding-left' ), '24px' );
	assert.deepEqual( paintOfAllWidths( CAL, WORDS, 'padding-left', ( a, b ) => LOOSE( a ) === LOOSE( b ) ), { 375: '24px', 768: '24px', 1440: '24px' } );
	assert.equal( paintAt( CAL, WORDS, 'padding-left', 1440, true ).value, '24px' );
	assert.ok( calibratedContext( CAL, WORDS, 1440 ) );
	assert.deepEqual( readAt( { values: { on: { [ PICTURE ]: { 1440: 'a' }, [ WORDS ]: { 1440: 'b' } } } }, 'on', WORDS, LOOSE ), { 1440: 'b' } );
} );

test( 'negative control: a path the record does not hold is read by its shape, and one of no such shape is not found', () => {
	assert.equal( keyOfSlot( CAL.elements, 'div > div:nth-of-type(7)' ), PICTURE );
	assert.equal( keyOfSlot( CAL.elements, 'div > span' ), undefined );
	assert.equal( keyOfSlot( CAL.elements, 'div > div:nth-of-type(7)', ( p ) => p ), undefined );
	assert.equal( keyOfSlot( null, '' ), undefined );
	assert.equal( keyOfSlot( CAL.elements, undefined ), '' );
} );

// No reader finds a look's element by its shape first: each goes through keyOfSlot.
test( 'MUST FAIL: no module looks an element up in a look by its loosened path alone', () => {
	const lib = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'lib' );
	const files = fs.readdirSync( lib, { recursive: true } ).filter( ( f ) => f.endsWith( '.mjs' ) && 'slot-key.mjs' !== f );
	const bad = files.filter( ( f ) => /Object\.keys\(\s*[\w.?]*elements[^)]*\)\.find\(\s*\(\s*k\s*\)\s*=>\s*(?:LOOSE|loose|key)\(\s*k\s*\)|Object\.keys\(\s*[\w.?]*elements[^)]*\)\.find\(\s*\(\s*k\s*\)\s*=>\s*k\.replace/.test( fs.readFileSync( path.join( lib, f ), 'utf8' ) ) );
	assert.deepEqual( bad, [] );
} );

// The checkout sidebar's width is recorded under `.is-large`, the class WooCommerce keeps on a side-by-side sidebar.
const ROW = { attr_name: 'sideWidth', attr_type: 'object', css_property: 'width', css_element: 'side', css_state: null, css_tier: null, tier_shape: 'tier_object' };
const ask = ( classes ) => {
	const seen = [];
	const cal = { block: 'sgs/x', elements: { '': at( {} ), [ WORDS ]: at( { width: '360px' } ) }, pathClasses: { [ WORDS ]: classes }, settings: { sideWidth: { slot: WORDS, slots: [ WORDS ], property: 'width', state: '.is-large' } } };
	const resolver = partResolver( { block: 'sgs/x', cal, db: {}, snapshot: null } );
	resolver.resolve = ( input ) => {
		seen.push( input.calibration.settings.sideWidth.state );
		return { status: 'equal' };
	};
	resolveRow( { resolver, row: ROW, family: 'length', plainAt: { 1440: 477 }, stylesAt: { 1440: { display: 'block' } } } );
	return seen;
};
test( 'MUST FAIL: a setting placed under a class its element already carries is asked about at rest', () => {
	assert.deepEqual( ask( [ 'side', 'is-large' ] ), [ null ] );
} );
test( 'negative control: a class the element does not carry at rest stays a state', () => {
	assert.deepEqual( ask( [ 'side' ] ), [ '.is-large' ] );
} );
