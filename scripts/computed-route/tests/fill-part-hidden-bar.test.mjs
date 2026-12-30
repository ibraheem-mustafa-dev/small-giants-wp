// A row of a part a block prints itself that the draft slides with its scroll bar hidden (lib/fill-part-look.mjs::cssLooksOf,
// lib/fill-part-css.mjs): only the part step reads such a piece, so the block's Custom CSS hides its bar in both engines.
// Run: node tools/run-tests.mjs tests/fill-part-hidden-bar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { READ_PROPS, cssLooksOf } from '../lib/fill-part-look.mjs';
import { partCssWrites } from '../lib/fill-part-css.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const STRIP = '.sgs-buybox .product-card__thumbs';
const HIDDEN = '& .product-card__thumbs { scrollbar-width: none; } & .product-card__thumbs::-webkit-scrollbar { display: none; }';
const SLIDES = { 'overflow-x': 'auto', 'scrollbar-width': 'none' };

// The Custom CSS written for one part, read from the draft with `styles` at each width (`at` overrides one width).
const run = ( { block = 'sgs/buybox', part = 'thumbs', selector = STRIP, styles = SLIDES, at = {}, attributes = {} } = {} ) => {
	const reads = { [ part ]: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { styles: at[ w ] ?? styles, box: {}, tag: 'div' } ] ] ) ) };
	const looks = cssLooksOf( { block, build: { noSetting: [] }, live: { [ part ]: selector }, reads } );
	const node = { name: block, attributes: { ...attributes } };
	const out = partCssWrites( { looks, nodes: [ { index: 0, name: block, parent: null, targets: [] } ], flat: [ node ], refOf: () => 'r', reads: { widths: {} }, db, unmapped: [] } );
	return out.writes.filter( ( w ) => 'sgsCustomCss' === w.attr ).map( ( w ) => w.after ).join( ' ' );
};

test( 'MUST FAIL: the part step reads whether the draft shows a bar', () => {
	assert.ok( READ_PROPS.includes( 'scrollbar-width' ) );
} );

test( 'MUST FAIL: a sliding piece the draft shows no bar on has its bar hidden in both engines', () => {
	assert.equal( run(), HIDDEN );
} );

test( 'MUST FAIL: a bar the draft hides at one width only is hidden at that width only', () => {
	assert.equal( run( { styles: { 'overflow-x': 'auto', 'scrollbar-width': 'auto' }, at: { 375: SLIDES } } ), `@media (max-width: 767px) { ${ HIDDEN } }` );
} );

test( 'a sliding piece whose bar the draft shows has nothing written', () => {
	assert.equal( run( { styles: { 'overflow-x': 'auto', 'scrollbar-width': 'auto' } } ), '' );
	assert.equal( run( { styles: { 'overflow-x': 'auto' } } ), '' );
} );

test( 'a piece that does not slide has nothing written, in the draft or in the block', () => {
	assert.equal( run( { styles: { 'overflow-x': 'visible', 'scrollbar-width': 'none' } } ), '' );
	assert.equal( run( { part: 'main-photo-frame', selector: '.sgs-buybox__main-photo-frame' } ), '' );
} );

test( 'one writer per bar: a block with a bar setting, or a bar already stated on the piece, is left', () => {
	assert.equal( run( { block: 'sgs/account', part: 'menuList', selector: 'nav.woocommerce-MyAccount-navigation ul' } ), '' );
	const stated = '& .product-card__thumbs { scrollbar-width: none; }';
	assert.equal( run( { attributes: { sgsCustomCss: stated } } ), '' );
} );
