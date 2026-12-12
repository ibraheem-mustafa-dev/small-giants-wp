// A grid cell the block holds that no draft element is paired to keeps its track (lib/fill-grid-tracks.mjs::retrack). A child node with no
// draft reference of its own (a block the draft has no element for, a wrapper the skeleton adds) was counted as no item, so the draft cell
// it stands in lost its track: Indus Apply's trade application grid (the form has no draft element) was written with one track for
// two cells, and Eye Care's product tabs grid (EC-132, EC-128) lost the column of its Good to know wrapper. The grids below are the
// clones' own (tests/fixtures/fill-grid-tracks-refless/real-grids.json, trimmed from their skeleton and inventory files).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { gridTrackWrites, retrack } from '../lib/fill-grid-tracks.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const REAL = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-grid-tracks-refless/real-grids.json', import.meta.url ), 'utf8' ) );

// Runs the track check on a real grid; `mutate( nodes )` may edit the node list (a ref-less child's reference, an extra child).
function runReal( id, mutate = null ) {
	const g = structuredClone( REAL[ id ] );
	const nodes = g.nodes.map( ( n ) => ( { ...n, targets: [] } ) );
	mutate?.( nodes );
	const attrs = { gridTemplateColumns: { desktop: g.desktop, tablet: g.desktop, mobile: '1fr' }, columns: { desktop: 2, tablet: 2, mobile: 1 } };
	const flat = nodes.map( ( n, i ) => ( { attributes: 0 === i ? attrs : {} } ) );
	const r = gridTrackWrites( { nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, m: inventoryModel( { elements: g.elements } ), writes: [] } );
	return { attrs, r, g };
}
const tracks = ( a ) => a.gridTemplateColumns.desktop;

test( 'Indus Apply: the form has no draft element, and the draft\'s two cells keep their two tracks', () => {
	const { attrs, r, g } = runReal( 'indus-apply' );
	assert.equal( tracks( attrs ), g.desktop, `tracks rewritten (${ r.notes.join( '; ' ) })` );
	assert.deepEqual( [ r.notes, r.unmapped, r.writes ], [ [], [], [] ] );
	assert.equal( attrs.columns.desktop, 2 );
} );

test( 'Eye Care product tabs (EC-132, EC-128): the Good to know wrapper is no draft element of its own and keeps the second track', () => {
	const { attrs, r, g } = runReal( 'eye-product' );
	assert.equal( tracks( attrs ), g.desktop, `tracks rewritten (${ r.notes.join( '; ' ) })` );
	assert.equal( attrs.columns.desktop, 2 );
} );

test( 'controls (Mama\'s home, Indus form): one paired child and no ref-less child still lose the cell the host absorbed', () => {
	for ( const id of [ 'mamas-home', 'indus-form' ] ) {
		const { attrs, r, g } = runReal( id );
		assert.equal( 1, tracks( attrs ).split( /\s+(?![^(]*\))/ ).length, `${ id }: one track of ${ g.desktop }` );
		assert.ok( r.notes.length >= 1 && r.notes.every( ( n ) => /instead of 2/.test( n ) ), `${ id }: the rewrite is reported (${ r.notes.length } tiers)` );
		assert.match( tracks( attrs ), id === 'mamas-home' ? /^1\.25fr$/ : /^minmax\(0px, 1fr\)$/, 'the paired child\'s own track, with the draft\'s factor' );
		assert.equal( attrs.columns.desktop, 1 );
	}
} );

test( 'control: the Indus Apply grid with the form paired to its cell keeps its tracks too (a ref-less child is no special case)', () => {
	const { attrs, g } = runReal( 'indus-apply', ( nodes ) => {
		nodes[ 1 ].node.draftRef = { tpl: REAL[ 'indus-apply' ].elements.find( ( e ) => 'div' === e.tag && e.key.endsWith( '/7#0' ) ).key };
	} );
	assert.equal( tracks( attrs ), g.desktop );
} );

// retrack on a hand-made row: three cells, a ref-less child in each place.
const el = ( key, parentKey ) => ( { key, parentKey, depth: parentKey ? 1 : 0, tag: 'div', words: '', visible: { 375: true, 768: true, 1440: true }, box: {} } );
const model = inventoryModel( { elements: [ el( 'grid', null ), el( 'c1', 'grid' ), el( 'i1', 'c1' ), el( 'c2', 'grid' ), el( 'i2', 'c2' ), el( 'c3', 'grid' ), el( 'i3', 'c3' ) ] } );
const call = ( order ) => retrack( { value: '1fr 2fr 3fr', element: model.byKey.grid, children: order.filter( ( k ) => null !== k ), order, width: 1440, m: model } );

test( 'a ref-less child takes the first empty cell after the item before it, so the other empty cell is still dropped', () => {
	const r = call( [ 'i1', null ] );
	assert.deepEqual( [ r.value, r.count ], [ '1fr 2fr', 2 ], 'the ref-less child keeps cell two; cell three, held by nothing, goes' );
	const first = call( [ null, 'i3' ] );
	assert.deepEqual( [ first.value, first.count ], [ '1fr 3fr', 2 ], 'a ref-less child before cell three\'s item takes the first cell, cell two goes' );
	const between = call( [ 'i1', null, 'i3' ] );
	assert.deepEqual( between, { ok: true }, 'between two paired items it keeps the middle cell: all three tracks stay' );
} );

test( 'a ref-less child that follows the middle cell\'s item takes the cell after it, not the first empty one', () => {
	const r = call( [ 'i2', null ] );
	assert.deepEqual( [ r.value, r.count ], [ '2fr 3fr', 2 ], 'cells two and three stay; cell one, held by nothing, goes' );
} );

test( 'a ref-less child with no empty cell left claims nothing, and with none at all the row is as before', () => {
	assert.deepEqual( call( [ 'i1', 'i2', 'i3', null ] ), { ok: true } );
	const r = call( [ 'i1' ] );
	assert.equal( r.value, '1fr', 'no ref-less child: the two absorbed cells go as before' );
} );

test( 'two ref-less children keep two cells', () => {
	assert.deepEqual( call( [ null, null, 'i3' ] ), { ok: true } );
	const r = call( [ 'i1', null, null ] );
	assert.deepEqual( r, { ok: true } );
} );
