// A property whose written value is the draft's own declared fluid expression (repeat(auto-fill | auto-fit, ...), clamp(), min(), max(),
// calc(), a vw length) gets no step-ladder rung (lib/fill-step-rungs.mjs::stepRungWrites): the expression already reproduces the sweep,
// where a rung snapped to a tier (the draft's 3 to 4 column step at 800 snapped to 768) paints the wrong count at exactly that tier
// (IN-140). A fixed value written from the tier reads keeps its rung. Real inputs: the Indus brand grid's written value (per-device
// auto-fill), the Indus content grid's fixed per-device tracks and the Eye Care mega menu icon list's column counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepRungWrites } from '../lib/fill-step-rungs.mjs';
import { openDb } from '../lib/db.mjs';

const DB = openDb();

const SLOT = '.sgs-container__grid';
const tracks = ( n, px ) => Array.from( { length: n }, () => `${ px }px` ).join( ' ' );
const widthsOf = Array.from( { length: 101 }, ( _, i ) => 320 + i * 16 );
// The draft's computed track list across widths: 2 columns to 575, 3 to 799, 4 to 1099, 6 above.
const gridSweep = widthsOf.map( ( width ) => ( { width, value: width < 576 ? tracks( 2, 160 ) : width < 800 ? tracks( 3, 224 ) : width < 1100 ? tracks( 4, 172 ) : tracks( 6, 193.33 ) } ) );
const gridTiers = { 375: tracks( 2, 160 ), 768: tracks( 3, 224 ), 1440: tracks( 6, 193.33 ) };
// A width the draft steps three times: 300px to 799, 350px to 1099, 400px above; the tier reads are 300, 300 and 400.
const stepSweep = widthsOf.map( ( width ) => ( { width, value: width < 800 ? '300px' : width < 1100 ? '350px' : '400px' } ) );
const stepTiers = { 375: '300px', 768: '300px', 1440: '400px' };

const run = ( { prop = 'grid-template-columns', sweep = gridSweep, tiers = gridTiers, after, how = 'tiers' } ) => {
	const flat = [ { name: 'sgs/container', ref: 'n0', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/container', children: [], targets: [ { id: '0:grid', slot: SLOT } ] } ];
	const at = ( v ) => ( { '0:grid': { styles: { [ prop ]: v }, rect: { w: 1, h: 1 } } } );
	const reads = { sweep: { '0:grid': { [ prop ]: sweep } }, widths: Object.fromEntries( Object.entries( tiers ).map( ( [ w, v ] ) => [ w, at( v ) ] ) ) };
	return { flat, ...stepRungWrites( { db: DB, nodes, flat, refOf: ( n ) => n.ref, reads, writes: [ { node: 'n0', slot: SLOT, prop, how, after } ], scope: 'brands', entries: [], date: '2026-12-12' } ) };
};
const rung = ( r ) => r.flat[ 0 ].attributes.sgsCustomCss;

test( 'MUST FAIL: a written draft fluid expression (repeat(auto-fill, minmax(...))) gets no step-ladder rung', () => {
	const r = run( { after: 'repeat(auto-fill, minmax(170px, 1fr))' } );
	assert.equal( rung( r ), undefined, `a rung was written: ${ rung( r ) }` );
	assert.equal( r.writes.length, 0 );
	assert.equal( r.gaps.length, 0 );
} );

test( 'Indus brand grid (per-device auto-fill, as Fill wrote it): no rung', () => {
	const r = run( { after: { mobile: 'repeat(auto-fill, minmax(140px, 1fr))', tablet: 'repeat(auto-fill, minmax(170px, 1fr))', desktop: 'repeat(auto-fill, minmax(170px, 1fr))' } } );
	assert.equal( rung( r ), undefined, `a rung was written: ${ rung( r ) }` );
} );

for ( const [ name, after ] of [ [ 'auto-fit', 'repeat(auto-fit, minmax(10rem, 1fr))' ], [ 'clamp()', 'clamp(100px, 20vw, 400px)' ], [ 'min()', 'min(100%, 40rem)' ], [ 'max()', 'max(200px, 30%)' ], [ 'calc()', 'calc(100% - 2rem)' ], [ 'a vw length', '25vw' ] ] ) {
	test( `${ name } is the draft's own fluid expression: a fixed-width sweep step gets no rung`, () => {
		assert.equal( rung( run( { prop: 'width', sweep: stepSweep, tiers: stepTiers, after } ) ), undefined );
	} );
}

test( 'control (Indus content grid, fixed per-device tracks): the same sweep still gets its rung', () => {
	const r = run( { after: { mobile: 'minmax(0px, 1fr)', desktop: 'minmax(0px, 1fr) minmax(0px, 1fr)' } } );
	assert.ok( rung( r ), 'a fixed value the tier reads cannot hold keeps the ladder' );
} );

test( 'control: a plain value written from the tier reads still gets its rung', () => {
	assert.ok( rung( run( { after: tracks( 3, 224 ) } ) ), 'fixed tracks keep the ladder' );
	assert.ok( rung( run( { prop: 'width', sweep: stepSweep, tiers: stepTiers, after: '300px' } ) ), 'a fixed width keeps the ladder' );
} );

test( 'control (Eye Care mega menu icon list, column counts): a count the tier reads cannot hold keeps its rung', () => {
	assert.ok( rung( run( { after: { mobile: 1, tablet: 4, desktop: 7 } } ) ) );
} );

test( 'control: a per-device value with one fixed tier is not wholly fluid, so it keeps its rung', () => {
	assert.ok( rung( run( { after: { mobile: 'repeat(auto-fill, minmax(140px, 1fr))', tablet: tracks( 3, 224 ), desktop: 'repeat(auto-fill, minmax(170px, 1fr))' } } ) ) );
} );

test( 'control: a var() or keyword value is not a declared fluid expression', () => {
	assert.ok( rung( run( { after: 'var(--cols)' } ) ) );
} );
