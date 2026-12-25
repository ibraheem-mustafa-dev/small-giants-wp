// The link inside a placed note keeps the weight the draft draws it in (commerceNoteLinkFontWeight) where that differs from its line's.
// Run: node tools/run-tests.mjs tests/fix-F134-note-link-weight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOTE, checkoutDraft, planCheckoutContent, readCheckoutArtefacts } from '../lib/site-build-checkout-content.mjs';
import { noteLinkAttrs } from '../lib/site-build-note-look.mjs';
import { blockRows } from '../lib/part-look-run.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const ROWS = blockRows( NOTE ).rows;
const LINE_KEY = 'Root/115#0';
const LINK_KEY = 'Root/116#0';

function allergyNote( tweak = null ) {
	const a = readCheckoutArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } );
	const inventory = JSON.parse( JSON.stringify( a.inventory ) );
	for ( const [ key, weight ] of [ [ LINE_KEY, '400' ], [ LINK_KEY, '700' ] ] ) {
		const e = inventory.elements.find( ( x ) => x.key === key );
		e.resolved = { 375: { 'font-weight': weight }, 768: { 'font-weight': weight }, 1440: { 'font-weight': weight } };
	}
	tweak && tweak( inventory );
	const plan = planCheckoutContent( checkoutDraft( { inventory, source: a.source, link: () => '/help/' } ), { noteRows: { rows: ROWS } } );
	return plan.inserts.find( ( i ) => NOTE === i.block && i.attrs.text.startsWith( 'Contains oats' ) ).decided;
}

const link = ( weight ) => ( { visible: { 1440: true }, resolved: { 1440: { 'font-weight': weight } } } );
const decided = ( a, b ) => noteLinkAttrs( { rows: ROWS, link: link( a ), note: link( b ) } ).attrs.commerceNoteLinkFontWeight;

test( 'MUST FAIL: a bold link in a line of normal weight keeps its weight', () => {
	assert.equal( allergyNote().commerceNoteLinkFontWeight, '700' );
} );

test( 'a lighter link in a bold line keeps its weight; a link of its line\'s weight writes none', () => {
	assert.equal( decided( '400', '700' ), '400' );
	assert.equal( decided( '700', '700' ), undefined );
	assert.equal( decided( '400', '400' ), undefined );
} );

test( 'a block without the setting writes none', () => {
	assert.equal( noteLinkAttrs( { rows: [], link: link( '700' ), note: link( '400' ) } ).attrs.commerceNoteLinkFontWeight, undefined );
} );
