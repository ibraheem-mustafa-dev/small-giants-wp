// Fix card R019: a gap that paints nothing on the DRAFT's box is judged against the CLONE block's own layout too. A draft root that is
// plain block flow (its children spaced by their own margins) has its `row-gap: normal` settled "not-painted"
// (lib/fill-prop.mjs::gapPaintsNothing reads the draft element's display), so the block's `gap` setting was never written 0px while the
// clone block lays the same children out as a grid or flex box with a default gap of its own: every child gained space the draft does
// not have (EC-220 a form 24px taller, MM-032 a footer row's 32px / 48px). The setting is written 0px where the block's calibrated layout
// paints a gap, and left alone where it paints none or where the draft paints a gap itself. Run through lib/fill-resolve.mjs::fillTree
// with the real framework DB, a synthetic calibration for the general rule, and each client's real calibrated block records
// (tests/fixtures/records: Indus's sgs/form, Eye Care's sgs/site-footer-row, the three clients' sgs/container) for the reach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const KIDS = 3;
const tierPaint = ( display, gaps, extra = {} ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display, 'row-gap': gaps[ w ] ?? gaps, 'column-gap': gaps[ w ] ?? gaps, ...extra } ] ) );
const synthetic = ( display, gaps, extra = {} ) => ( {
	block: 'sgs/container',
	elements: { '': tierPaint( display, gaps, extra ) },
	settings: { gap: { slot: '', slots: [ '' ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
} );

// A draft root with three stacked children. `block`: plain block flow, each child carrying its own margin-bottom 24px (the children
// own the spacing); otherwise the root is a grid/flex box with `gap`px between the children and no margins.
const rootSnap = ( layout, gap ) => ( { styles: { display: layout, 'row-gap': gap ? `${ gap }px` : 'normal', 'column-gap': gap ? `${ gap }px` : 'normal' }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 300 }, inFlow: true, words: '', href: null, layoutDisplay: layout, layoutChildren: KIDS } );
const kidSnap = ( i, gap ) => ( { styles: { display: 'block', 'margin-top': '0px', 'margin-bottom': gap ? '0px' : '24px' }, pseudo: {}, rect: { x: 0, y: i * ( 40 + ( gap || 24 ) ), w: 300, h: 40 }, inFlow: true, words: 'x', href: null } );

function run( { block = 'sgs/container', cal, layout = 'block', gap = 0 } ) {
	const skeleton = [ { name: block, draftRef: 'root', attributes: {}, innerBlocks: Array.from( { length: KIDS }, ( _, i ) => ( { name: 'sgs/text', draftRef: `k${ i }`, attributes: {}, innerBlocks: [] } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gp' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': rootSnap( layout, gap ), ...Object.fromEntries( Array.from( { length: KIDS }, ( _, i ) => [ `${ i + 1 }:`, kidSnap( i, gap ) ] ) ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( b === block ? cal : { block: b, elements: {}, settings: {}, discovered: {} } ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { gap: tree[ 0 ].attributes.gap, attrs: tree[ 0 ].attributes, out };
}
const settledGap = ( out ) => ( out.settled || [] ).filter( ( s ) => /gap/.test( s.property ?? '' ) ).map( ( s ) => `${ s.property }: ${ s.reason }` ).join( '; ' );
const zeroEverywhere = ( gap ) => !! gap && Object.keys( gap ).length > 0 && Object.values( gap ).every( ( v ) => '0px' === String( v ) || 0 === parseFloat( v ) );

// ---- the rule: a gap the clone block paints that the draft does not is written 0px -------------------------------------------------
test( 'a block-flow draft root whose children own the spacing writes gap 0px where the clone block paints a grid with an 8px gap', () => {
	const r = run( { cal: synthetic( 'grid', '8px' ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) } (settled: ${ settledGap( r.out ) })` );
} );

test( 'a column flex box with a 12px gap the draft does not have is written 0px', () => {
	const r = run( { cal: synthetic( 'flex', '12px', { 'flex-direction': 'column' } ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) } (settled: ${ settledGap( r.out ) })` );
} );

test( 'a row flex box with a 16px gap the draft does not have is written 0px', () => {
	const r = run( { cal: synthetic( 'flex', '16px', { 'flex-direction': 'row' } ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) } (settled: ${ settledGap( r.out ) })` );
} );

test( 'a gap that differs per device (32px at 375, 48px at 768 and 1440) is written 0px at every device', () => {
	const r = run( { cal: synthetic( 'grid', { 375: '32px', 768: '48px', 1440: '48px' } ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) }` );
} );

// ---- controls: nothing is written where the clone paints no gap, or the draft paints it itself --------------------------------------
test( 'control: where the clone block paints a block box (no gap), the gap stays unwritten', () => {
	assert.equal( run( { cal: synthetic( 'block', 'normal' ) } ).gap, undefined );
} );

test( 'control: a clone grid whose default gap is 0 gets no gap written', () => {
	assert.equal( run( { cal: synthetic( 'grid', '0px' ) } ).gap, undefined );
} );

test( 'control: a column flex box paints no column gap between its stacked items, so a nonzero column-gap alone writes nothing', () => {
	const cal = synthetic( 'flex', 'normal', { 'flex-direction': 'column' } );
	THREE.forEach( ( w ) => { cal.elements[ '' ][ w ][ 'column-gap' ] = '20px'; } );
	assert.equal( run( { cal } ).gap, undefined );
} );

test( 'control: a draft that paints its own 24px gap writes that gap, not 0px, on a clone grid with an 8px default', () => {
	const r = run( { cal: synthetic( 'grid', '8px' ), layout: 'grid', gap: 24 } );
	assert.ok( r.gap && Object.values( r.gap ).every( ( v ) => 24 === parseFloat( v ) ), `gap: ${ JSON.stringify( r.gap ) }` );
} );

// ---- the three clients' real calibrated blocks ---------------------------------------------------------------------------------------
const real = ( block, client ) => loadCalibration( FIXTURE_RECORDS, block, client );

test( 'Indus sgs/form (root a flex box, `.sgs-form__inner` a grid with an 8px gap): a block-flow draft form writes gap 0px', () => {
	const r = run( { block: 'sgs/form', cal: real( 'sgs/form', 'indus-foods' ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) } (settled: ${ settledGap( r.out ) })` );
} );

test( 'Eye Care sgs/site-footer-row (its inner band a grid with a 32px / 48px gap): a block-flow draft row writes gap 0px', () => {
	const r = run( { block: 'sgs/site-footer-row', cal: real( 'sgs/site-footer-row', 'eye-care-ward-end' ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) } (settled: ${ settledGap( r.out ) })` );
} );

for ( const client of [ 'mamas-munches-redesign', 'indus-foods', 'eye-care-ward-end' ] ) {
	test( `control (${ client }): sgs/container paints a block box with no gap, so a block-flow draft writes no gap`, () => {
		assert.equal( run( { cal: real( 'sgs/container', client ) } ).gap, undefined );
	} );
}

test( 'control (Mama\'s): sgs/site-footer paints a flex root with no gap, so a block-flow draft writes no gap', () => {
	assert.equal( run( { block: 'sgs/site-footer', cal: real( 'sgs/site-footer', 'mamas-munches-redesign' ) } ).gap, undefined );
} );

// A block that is block flow at its root but has a flex or grid element elsewhere (a testimonial's footer, an accordion item's header)
// lays its children out as block flow, so a block-flow draft root gets no gap 0px: only the element that holds the children is judged.
for ( const [ block, client ] of [ [ 'sgs/testimonial', 'mamas-munches-redesign' ], [ 'sgs/accordion-item', 'mamas-munches-redesign' ], [ 'sgs/business-info', 'mamas-munches-redesign' ], [ 'sgs/breadcrumbs', 'indus-foods' ] ] ) {
	test( `control (${ client } ${ block }): a block-flow root with an unrelated flex part gets no gap written`, () => {
		const cal = real( block, client );
		assert.ok( Object.entries( cal.elements ).some( ( [ k, v ] ) => '' !== k && /^\.[\w-]+$/.test( k ) && /(flex|grid)$/.test( String( v?.[ 1440 ]?.display ?? '' ) ) ), 'the record has a flex or grid element that does not hold the children' );
		assert.equal( run( { block, cal } ).gap, undefined );
	} );
}

test( 'control (synthetic): a block-flow root beside a flex footer with a 12px gap gets no gap written', () => {
	const cal = { block: 'sgs/container', elements: { '': tierPaint( 'block', '0px' ), '.sgs-container__footer': tierPaint( 'flex', '12px' ) }, settings: { gap: { slot: '', slots: [ '' ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } }, discovered: {} };
	assert.equal( run( { cal } ).gap, undefined );
} );
