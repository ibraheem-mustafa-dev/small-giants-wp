// MM-032 (register G10): a draft row that is plain block flow INSIDE a block-flow parent has its `row-gap` judged inapplicable by
// lib/fill-prop.mjs::inapplicableAt ("row-gap applies to ... flex or grid containers and the element is display block with parent display
// block"), which settled the node 'equal' before the clone block's own layout was asked. The clone's footer row is a grid with a 48px gap
// of its own, so the row's children gained 48px between them that the draft does not have (Mama's middle footer row read twice the draft's
// space above and below its dashed lines). A gap the clone block paints is written 0px whatever the draft box's display is
// (lib/fill-prop.mjs::cloneGapPaints, the rule tests/fill-gap-clone-layout.test.mjs holds for a root with no parent read).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { cloneLaysAt, inapplicableAt } from '../lib/fill-prop.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const KIDS = 3;
const tierPaint = ( display, gap, extra = {} ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display, 'row-gap': gap, 'column-gap': gap, ...extra } ] ) );
const synthetic = ( display, gap, extra = {} ) => ( {
	block: 'sgs/container',
	elements: { '': tierPaint( display, gap, extra ) },
	settings: { gap: { slot: '', slots: [ '' ], property: 'gap', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } },
	discovered: {},
} );
const blockSnap = ( rect, extra = {} ) => ( { styles: { display: 'block', position: 'static', 'column-count': 'auto', 'column-width': 'auto', 'row-gap': 'normal', 'column-gap': 'normal', 'margin-top': '0px', 'margin-bottom': '24px' }, pseudo: {}, rect, inFlow: true, words: '', href: null, layoutDisplay: 'block', layoutChildren: KIDS, ...extra } );

// parent (block flow) > row (the node judged, block flow) > three text children, each carrying its own margin-bottom 24px.
function run( { block = 'sgs/container', cal, rowKids = KIDS } ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'parent', attributes: {}, innerBlocks: [ { name: block, draftRef: 'row', attributes: {}, innerBlocks: Array.from( { length: KIDS }, ( _, i ) => ( { name: 'sgs/text', draftRef: `k${ i }`, attributes: {}, innerBlocks: [] } ) ) } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'gp' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, {
		'0:': blockSnap( { x: 0, y: 0, w: 300, h: 400 } ),
		'1:': blockSnap( { x: 0, y: 0, w: 300, h: 300 }, { layoutChildren: rowKids } ),
		...Object.fromEntries( Array.from( { length: KIDS }, ( _, i ) => [ `${ i + 2 }:`, { ...blockSnap( { x: 0, y: i * 64, w: 300, h: 40 } ), layoutChildren: 0, words: 'x' } ] ) ),
	} ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( b === block ? cal : { block: b, elements: { '': tierPaint( 'block', 'normal' ) }, settings: {}, discovered: {} } ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { gap: tree[ 0 ].innerBlocks[ 0 ].attributes.gap, out };
}
const zeroEverywhere = ( gap ) => !! gap && Object.keys( gap ).length > 0 && Object.values( gap ).every( ( v ) => 0 === parseFloat( v ) );

test( 'MUST FAIL before the fix: a block-flow row inside a block-flow parent writes gap 0px where the clone block paints a grid with an 8px gap', () => {
	const r = run( { cal: synthetic( 'grid', '8px' ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) }` );
} );

test( 'MUST FAIL before the fix: a block-flow row inside a block-flow parent writes gap 0px where the clone block paints a column flex with a 12px gap', () => {
	const r = run( { cal: synthetic( 'flex', '12px', { 'flex-direction': 'column' } ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) }` );
} );

test( 'MUST FAIL before the fix: Mama\'s real sgs/site-footer-row (its band a grid with a 48px gap) inside a block parent writes gap 0px', () => {
	const r = run( { block: 'sgs/site-footer-row', cal: loadCalibration( FIXTURE_RECORDS, 'sgs/site-footer-row', 'eye-care-ward-end' ) } );
	assert.ok( zeroEverywhere( r.gap ), `gap written 0px: got ${ JSON.stringify( r.gap ) }` );
} );

test( 'MUST FAIL before the fix: a draft box laying out fewer than two children says nothing about the clone\'s children, so no 0 is written (a breadcrumb link read as the item)', () => {
	assert.equal( run( { cal: synthetic( 'grid', '8px' ), rowKids: 1 } ).gap, undefined );
	assert.equal( run( { cal: synthetic( 'grid', '8px' ), rowKids: 0 } ).gap, undefined );
	assert.ok( zeroEverywhere( run( { cal: synthetic( 'grid', '8px' ), rowKids: 2 } ).gap ), 'two children are two items the draft spaces with no gap' );
} );

test( 'control: where the clone block paints a block box, a block-flow row in a block-flow parent writes no gap', () => {
	assert.equal( run( { cal: synthetic( 'block', 'normal' ) } ).gap, undefined );
} );

test( 'control: a clone grid whose default gap is 0 gets no gap written', () => {
	assert.equal( run( { cal: synthetic( 'grid', '0px' ) } ).gap, undefined );
} );

test( 'cloneLaysAt: only a gap property the clone block paints counts; another property on the same grid never does', () => {
	const cal = synthetic( 'grid', '8px' );
	assert.equal( cloneLaysAt( { prop: 'row-gap', calibration: cal, slots: [ '' ] } )( 1440 ), true );
	assert.equal( cloneLaysAt( { prop: 'grid-template-columns', calibration: cal, slots: [ '' ] } )( 1440 ), false );
	assert.equal( cloneLaysAt( { prop: 'row-gap', calibration: synthetic( 'block', 'normal' ), slots: [ '' ] } )( 1440 ), false );
} );

test( 'inapplicableAt: a width the clone lays a gap at is left out; a width it does not is still listed', () => {
	const siblings = { display: { 1440: 'block', 768: 'block' }, position: { 1440: 'static', 768: 'static' }, 'column-count': { 1440: 'auto', 768: 'auto' }, 'column-width': { 1440: 'auto', 768: 'auto' } };
	const ctx = { prop: 'row-gap', draft: { 1440: '0px', 768: '0px' }, siblings, contextAt: () => ( { parentDisplay: 'block' } ) };
	assert.deepEqual( inapplicableAt( ctx ).map( ( g ) => g.width ).sort( ( a, b ) => a - b ), [ 768, 1440 ] );
	assert.deepEqual( inapplicableAt( { ...ctx, cloneLays: ( w ) => 1440 === Number( w ) } ).map( ( g ) => g.width ), [ 768 ] );
} );
