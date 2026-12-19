// A draft's inline-level box against a block that paints block-level (lib/fill-inline-box.mjs, called from
// lib/fill-dimensions.mjs::dimensionWrites). Indus Home's "Our Brands" heading is an inline-block h2 with a 2px bottom border,
// centred by a wrapper's text-align: the clone's heading was block-level, so its underline ran the page's width where the
// draft's runs the text's width (298px). The resolver is stood in for by a fixture that records what it is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';

const calls = [];
const ATTR = { width: 'customWidth', 'margin-left': 'marginLeft', 'margin-right': 'marginRight' };
const resolver = ( { prop, draft, block, siblings } ) => {
	calls.push( { prop, draft: { ...draft }, siblings } );
	if ( 'display' === prop ) {
		const axis = siblings?.[ 'flex-direction' ]?.[ 1440 ];
		return 'sgs/trust' === block && 'row' === axis ? { status: 'written', writes: [ { attr: 'layout', value: 'flex', merge: 'replace' } ], included: draft } : { status: 'gap', gap: 'ambiguous', detail: 'layout=flex, layout=stack' };
	}
	if ( 'sgs/nomargin' === block && prop.startsWith( 'margin' ) || 'sgs/nowidth' === block && 'width' === prop ) {
		return { status: 'gap', gap: 'no-setting', detail: `no ${ prop } setting` };
	}
	return { status: 'written', writes: [ { attr: ATTR[ prop ], value: { desktop: draft[ 1440 ] }, merge: 'deep' } ], included: draft };
};
// node 0: the parent section (x 0, 1440 wide); node 1: the heading, `box` its rect at each width.
function world( { block = 'sgs/heading', box = { x: 571, w: 298 }, declared = {}, rect = null } = {} ) {
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'p' }, { name: block, attributes: {}, ref: 'h' } ];
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: index ? 0 : null, node: n, children: index ? [] : [ 1 ], targets: [ { id: `${ index }:`, index, slot: '', finder: 'x' } ] } ) );
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, {
		'0:': { rect: { x: 0, y: 0, w, h: 200 }, tag: 'section', styles: {} },
		'1:': { rect: rect ? rect( w ) : { x: 571 === box.x ? Math.round( ( w - box.w ) / 2 ) : box.x, y: 20, w: box.w, h: 60 }, tag: 'h2', styles: {} },
	} ] ) );
	return { flat, nodes, reads: { widths, declared: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': {}, '1:': declared } ] ) ) }, refOf: ( n ) => n.ref };
}
const paint = ( display ) => ( { elements: { '': Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { display } ] ) ) } } );
const rowOf = ( o = {} ) => ( { node: 'h', block: 'sgs/heading', slot: '', property: 'display', value: 'inline-block', reason: 'no-setting: no layout setting holds display:inline-block on sgs/heading "" (candidates: sgsHideOnDesktop)', ...o } );
const run = ( w, rows, o = {} ) => dimensionWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: null, unmapped: rows, calFor: () => paint( 'block' ), scope: 'home', resolver, date: '2026-11-20', ...o } );
const attrs = ( w ) => w.flat[ 1 ].attributes;

test( 'MUST FAIL: an inline-block box centred in its parent is written width fit-content with automatic side margins, and the row settles', () => {
	calls.length = 0;
	const w = world();
	const r = run( w, [ rowOf() ] );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( attrs( w ).customWidth, { desktop: 'fit-content' } );
	assert.deepEqual( [ attrs( w ).marginLeft, attrs( w ).marginRight ], [ { desktop: 'auto' }, { desktop: 'auto' } ] );
	assert.ok( r.writes.every( ( x ) => 'dimension' === x.how ) );
	assert.deepEqual( r.answered[ 0 ].widths, [ 375, 768, 1440 ] );
	assert.match( r.notes[ 0 ], /width fit-content and automatic side margins at 375, 768, 1440/ );
} );

test( 'a box at its parent\'s left edge is shrunk and not centred', () => {
	calls.length = 0;
	const w = world( { box: { x: 0, w: 298 } } );
	const r = run( w, [ rowOf() ] );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( attrs( w ).customWidth, { desktop: 'fit-content' } );
	assert.equal( attrs( w ).marginLeft, undefined );
	assert.deepEqual( calls.map( ( c ) => c.prop ), [ 'width' ], 'negative control: no margin is asked for' );
} );

test( 'a box off the parent centre is shrunk and not centred, and a box as wide as its parent needs no margins', () => {
	calls.length = 0;
	const off = world( { box: { x: 200, w: 298 } } );
	run( off, [ rowOf() ] );
	assert.deepEqual( calls.map( ( c ) => c.prop ), [ 'width' ], 'a box that is neither centred nor at the edge' );
	calls.length = 0;
	const full = world( { rect: ( w ) => ( { x: 0, y: 20, w, h: 60 } ) } );
	run( full, [ rowOf() ] );
	assert.deepEqual( calls.map( ( c ) => c.prop ), [ 'width' ], 'a box exactly as wide as its parent is centred by nothing' );
} );

test( 'MUST FAIL: a block that cannot centre the box keeps its full width: nothing is written and the row names the missing setting', () => {
	const w = world( { block: 'sgs/nomargin' } );
	const r = run( w, [ rowOf( { block: 'sgs/nomargin' } ) ] );
	assert.deepEqual( attrs( w ), {} );
	assert.equal( r.unmapped.length, 1 );
	assert.match( r.unmapped[ 0 ].reason, /inline-box: .*holds no margin-left auto/ );
} );

test( 'a block with no width setting that prints fit-content leaves the row with the reason', () => {
	const w = world( { block: 'sgs/nowidth' } );
	const r = run( w, [ rowOf( { block: 'sgs/nowidth' } ) ] );
	assert.match( r.unmapped[ 0 ].reason, /no width setting that prints fit-content/ );
	assert.equal( attrs( w ).customWidth, undefined );
} );

test( 'a draft width on the box, a block that paints inline-level already, or another display value is not this rule\'s row', () => {
	const declared = world( { declared: { width: '320px' } } );
	assert.match( run( declared, [ rowOf() ] ).unmapped[ 0 ].reason, /declares a width \(320px/ );
	assert.deepEqual( attrs( declared ), {} );
	const inline = world();
	assert.match( run( inline, [ rowOf() ], { calFor: () => paint( 'inline-block' ) } ).unmapped[ 0 ].reason, /the block's own display is inline-block/ );
	assert.deepEqual( attrs( inline ), {} );
	const flex = world();
	assert.equal( run( flex, [ rowOf( { value: 'flex' } ) ] ).unmapped[ 0 ].reason.startsWith( 'no-setting' ), true );
	assert.deepEqual( attrs( flex ), {} );
	const state = world();
	assert.deepEqual( run( state, [ rowOf( { state: 'hover' } ) ] ).writes, [] );
} );

// The label is an inline-flex pill in the draft and paints block-level with no width setting: its child sizing's content size
// (sgsChildSizing fit, `width: fit-content`) holds the shrunk box, as the finished hand-built site builds it.
import { openDb } from '../lib/db.mjs';
import { contentSizing } from '../lib/fill-inline-box.mjs';
const db = openDb();
const label = ( o = {} ) => rowOf( { block: 'sgs/label', value: 'inline-flex', reason: 'no-setting: no layout setting holds display:inline-flex on sgs/label ""', ...o } );
const noWidth = ( { prop } ) => ( 'width' === prop ? { status: 'gap', gap: 'no-setting', detail: 'no width setting on sgs/label paints ""' } : resolver( { prop, draft: {}, block: '' } ) );

test( 'MUST FAIL: a block with no fit-content width holds the inline box with its content-size child sizing at every width the draft shrinks it', () => {
	const w = world( { block: 'sgs/label', box: { x: 0, w: 226 } } );
	const r = run( w, [ label() ], { db, resolver: noWidth } );
	assert.deepEqual( r.unmapped, [] );
	assert.deepEqual( attrs( w ).sgsChildSizing, { desktop: 'fit' } );
	assert.equal( attrs( w ).customWidth, undefined );
	assert.equal( r.writes[ 0 ].attr, 'sgsChildSizing' );
	assert.match( r.notes[ 0 ], /sgsChildSizing \{"desktop":"fit"\} \(width fit-content\)/ );
} );

test( 'the content size is per device; a lower full-width tier, a held sizing or a block offering no content size raises', () => {
	assert.deepEqual( contentSizing( { db, block: 'sgs/label', held: undefined, widths: [ 375 ] } ), { value: { mobile: 'fit' } } );
	assert.deepEqual( contentSizing( { db, block: 'sgs/label', held: {}, widths: [ 375, 768, 1440 ] } ), { value: { desktop: 'fit' } }, 'one desktop value the lower tiers inherit' );
	assert.deepEqual( contentSizing( { db, block: 'sgs/label', held: undefined, widths: [ 375, 768 ] } ), { value: { tablet: 'fit' } } );
	assert.match( contentSizing( { db, block: 'sgs/label', held: undefined, widths: [ 1440 ] } ).raise, /full width at 768/ );
	assert.match( contentSizing( { db, block: 'sgs/label', held: { desktop: 'fill' }, widths: [ 1440 ] } ).raise, /already holds/ );
	assert.match( contentSizing( { db, block: 'sgs/not-a-block', held: undefined, widths: [ 1440 ] } ).raise, /offers no content-size/ );
	assert.match( contentSizing( { db: null, block: 'sgs/label', held: undefined, widths: [ 1440 ] } ).raise, /offers no content-size/ );
	// Negative control: a width setting that prints fit-content is still the one written, and a held sizing leaves the row.
	const own = world( { block: 'sgs/label', box: { x: 0, w: 226 } } );
	run( own, [ label() ], { db } );
	assert.deepEqual( own.flat[ 1 ].attributes.customWidth, { desktop: 'fit-content' } );
	assert.equal( own.flat[ 1 ].attributes.sgsChildSizing, undefined );
	const heldW = world( { block: 'sgs/label', box: { x: 0, w: 226 } } );
	heldW.flat[ 1 ].attributes.sgsChildSizing = { desktop: 'fill' };
	assert.match( run( heldW, [ label() ], { db, resolver: noWidth } ).unmapped[ 0 ].reason, /no width setting that prints fit-content .* and sgsChildSizing already holds/ );
} );

test( 'MUST FAIL: an inline-flex box also takes the layout setting that lays its children out in a row, asked with the axis the draft draws', () => {
	const w = world( { block: 'sgs/trust', box: { x: 0, w: 298 } } );
	const rows = [ rowOf( { block: 'sgs/trust', value: 'inline-flex' } ) ];
	run( w, rows );
	assert.equal( w.flat[ 1 ].attributes.layout, 'flex' );
	assert.ok( w.flat[ 1 ].attributes.customWidth, 'the box still shrinks to its content' );
	assert.deepEqual( calls.findLast( ( c ) => 'display' === c.prop ).siblings[ 'flex-direction' ], { 375: 'row', 768: 'row', 1440: 'row' } );
} );

test( 'an inline-flex column, a block with no row layout and an inline-block box leave the layout setting alone', () => {
	const column = world( { block: 'sgs/trust', box: { x: 0, w: 298 }, declared: { 'flex-direction': 'column' } } );
	run( column, [ rowOf( { block: 'sgs/trust', value: 'inline-flex' } ) ] );
	assert.equal( column.flat[ 1 ].attributes.layout, undefined );
	const other = world( { box: { x: 0, w: 298 } } );
	run( other, [ rowOf( { value: 'inline-flex' } ) ] );
	assert.equal( other.flat[ 1 ].attributes.layout, undefined );
	const asked = calls.filter( ( c ) => 'display' === c.prop ).length;
	run( world( { block: 'sgs/trust', box: { x: 0, w: 298 } } ), [ rowOf( { block: 'sgs/trust' } ) ] );
	assert.equal( calls.filter( ( c ) => 'display' === c.prop ).length, asked, 'an inline-block box asks for no layout' );
} );
