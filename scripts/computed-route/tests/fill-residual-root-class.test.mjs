// The residual writer's selector for a block's own root class (lib/fill-residual-css.mjs::onRootClass). A block that wraps itself only in
// some modes carries `.sgs-<slug>` on its root in one mode and inside the root in the other: a descendant selector alone matches nothing
// where the class is on the root. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRootClass, residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/list', title: 'List', category: 'sgs', type: 'dynamic' } ], block_attributes: [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: 'sgs/list', attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) ) } ) );
const W = [ 375, 768, 1440 ];

function css( slot ) {
	const flat = [ { name: 'sgs/list', attributes: {}, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ slot }`, index: 0, slot, finder: 'b' } ];
	const nodes = [ { index: 0, name: 'sgs/list', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = ( w ) => ( { rect: { x: 0, y: 0, w, h: w }, styles: { display: 'block' }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( 90 ), [ `0:${ slot }` ]: box( 40 ) } ] ) );
	const cal = { settings: {}, elements: Object.fromEntries( [ '', slot ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'padding-top': '0px' } ] ) ) ] ) ) };
	residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: [ { node: 'n0', block: 'sgs/list', slot, state: null, property: 'padding-top', value: '16px', reason: 'no-setting: no padding-top setting' } ], calFor: () => cal, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'page', date: '2026-12-25' } );
	return flat[ 0 ].attributes.sgsCustomCss;
}

test( 'MUST FAIL: a rule through the block\'s own root class matches the class on the root or inside it', () => {
	assert.equal( css( '.sgs-list > .sgs-list__item' ), ':is(&.sgs-list, & .sgs-list) > .sgs-list__item { padding-top: 16px; }' );
} );

test( 'negative control: an element class of the block, and another block\'s class, stay inside the root', () => {
	assert.equal( css( '.sgs-list__item' ), '& .sgs-list__item { padding-top: 16px; }' );
	assert.equal( css( '.sgs-listing' ), '& .sgs-listing { padding-top: 16px; }' );
} );

test( 'a modifier and a pseudo-class stay on the root step; a pseudo-element is written after it', () => {
	assert.equal( onRootClass( '& .sgs-list--grid:hover li', 'sgs/list' ), ':is(&.sgs-list--grid:hover, & .sgs-list--grid:hover) li' );
	assert.equal( onRootClass( '& .sgs-list::before', 'sgs/list' ), ':is(&.sgs-list, & .sgs-list)::before' );
} );
