// A look read at some widths only (lib/fill-residual-css.mjs): the draft states a property at one width and leaves its normal
// value, a blank in the read, at the others; the rule holds over that width's range alone. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/field', title: 'Field', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: 'sgs/field', attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) ),
} ) );
const W = [ 375, 768, 1440 ];
const cal = { settings: {}, elements: {} };

// The CSS Fill writes for text-wrap-style where the draft states `stated[width]` on a part it reads at every width.
function written( stated, { state = null, row = {} } = {} ) {
	const flat = [ { name: 'sgs/field', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/field', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: '0:.f__text', index: 0, slot: '.f__text', finder: 'b' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( [ '0:', '0:.f__text' ].map( ( id ) => [ id, { rect: { x: 0, y: 0, w: 300, h: 60 }, styles: stated[ w ] && '0:.f__text' === id ? { display: 'block', 'text-wrap-style': stated[ w ] } : { display: 'block' }, layoutDisplay: 'block' } ] ) ) ] ) );
	const rows = [ { node: 'n0', block: 'sgs/field', slot: '.f__text', state, property: 'text-wrap-style', value: JSON.stringify( stated ), reason: 'no-setting: sgs/field has no setting for text-wrap-style', ...row } ];
	residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: rows, calFor: () => cal, snapshot: null, scope: 'about', date: '2026-12-26' } );
	return flat[ 0 ].attributes.sgsCustomCss ?? '';
}

test( 'a value the draft states at 768 alone is written for that range alone', () => {
	const css = written( { 768: 'pretty' } );
	assert.match( css, /^@media \(min-width: 768px\) and \(max-width: 1023px\) \{ .*text-wrap-style: pretty; \} \}$/ );
} );

test( 'a value stated at the two narrow widths stops below the wide one', () => {
	const css = written( { 375: 'pretty', 768: 'pretty' } );
	assert.match( css, /^@media \(max-width: 1023px\) { .*text-wrap-style: pretty/ );
} );

test( 'negative control: a value stated at every width is one rule for every width', () => {
	assert.equal( written( { 375: 'pretty', 768: 'pretty', 1440: 'pretty' } ), '& .f__text { text-wrap-style: pretty; }' );
} );

test( 'a value the draft states at the wide width alone starts there', () => {
	assert.match( written( { 1440: 'balance' } ), /^@media \(min-width: 1024px\) \{ .*text-wrap-style: balance/ );
} );
