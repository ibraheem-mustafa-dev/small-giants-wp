// A node the skeleton marks `ownAlternativeBelow` (the filter rail: the theme's own drawer opens from the rail's element, below
// a threshold held in a theme option) is never hidden by a width-gate flag, takes the draft's own threshold snapped to a tier
// within 5% (FR-48-50 step 2, with its `breakpoint-snap` ledger entry; Bean 2026-12-04) or else as it is, and is pinned at the
// desktop tier only (lib/fill-width-gate.mjs). The snap stays because the shop setting this threshold reaches
// (`sgsShopDrawerBreakpoint`) is a choice between two device tiers, not a width (plugins/sgs-blocks/includes/woocommerce/shop-settings/settings.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthGateWrites, desktopOnlyPin } from '../lib/fill-width-gate.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const MARK = { setting: 'sgs_shop_filter_drawer_breakpoint', scope: 'theme-mod' };
const gate = ( key, width ) => [ key, { template: { tag: 'sc-if', membership: { scIf: [] } }, logic: { holes: {}, width, via: 'drawerFilters' } } ];
const leaf = ( key, scIf ) => [ key, { template: { tag: 'div', membership: { scIf: scIf.map( ( k ) => ( { key: k, value: '{{ x }}' } ) ) } }, logic: { holes: {} } } ];
const factsOf = ( ...pairs ) => ( { elements: Object.fromEntries( pairs ) } );
const STICKY = { desktop: 'top', tablet: 'top', mobile: 'top' };

// One container node under the sc-if `drawerFilters` (shown from 1060 up); `marked` puts the marker on the skeleton node.
function run( { marked, width = { w: '>=', n: 1060 }, pinEdge = STICKY, withGate = true } ) {
	const flat = [ { name: 'sgs/container', attributes: { pinEdge: { ...pinEdge } }, innerBlocks: [], ref: 'r0' } ];
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, node: { draftRef: { tpl: 'Page/7#0' }, ...( marked ? { ownAlternativeBelow: { ...MARK } } : {} ) }, children: [], targets: [] } ];
	const facts = withGate ? factsOf( gate( 'Page/6', width ), leaf( 'Page/7', [ 'Page/6' ] ) ) : factsOf( leaf( 'Page/7', [] ) );
	const writes = [ { node: 'r0', attr: 'pinEdge', before: null, after: { ...pinEdge } } ];
	const r = widthGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts, db, scope: 'shop', entries: [], date: '2026-11-22', writes } );
	return { flat, r, writes };
}
const hideFlags = ( r ) => r.writes.filter( ( w ) => /^sgsHideOn/.test( w.attr ) );

test( 'MUST FAIL: a marked rail gets no hide flag and no scoped rule, and the draft\'s own 1060 snaps to the 1024 tier with a ledger entry', () => {
	const { flat, r } = run( { marked: true } );
	assert.deepEqual( hideFlags( r ), [] );
	assert.equal( flat[ 0 ].attributes.sgsHideOnMobile, undefined );
	assert.equal( flat[ 0 ].attributes.sgsHideOnTablet, undefined );
	assert.equal( flat[ 0 ].attributes.sgsCustomCss, undefined );
	assert.deepEqual( flat[ 0 ].ownAlternativeBelow, { ...MARK, value: 1024 } );
	assert.equal( r.ledger.length, 1 );
	assert.deepEqual( r.ledger[ 0 ].snap, { draft: 1060, tier: 1024, distance: 36 } );
	assert.equal( r.ledger[ 0 ].expected.rule, 'breakpoint-snap' );
	assert.match( r.notes.join( ' ' ), /= 1024px \(the draft's condition, 1060px snapped to the 1024px tier\)/ );
} );

test( 'MUST FAIL: a marked rail\'s 782 snaps to the 768 tier; 1200, outside 5%, is written as it is with no entry', () => {
	const near = run( { marked: true, width: { w: '>=', n: 782 } } );
	assert.equal( near.flat[ 0 ].ownAlternativeBelow.value, 768 );
	assert.deepEqual( near.r.ledger.map( ( e ) => e.snap ), [ { draft: 782, tier: 768, distance: 14 } ] );
	const far = run( { marked: true, width: { w: '>=', n: 1200 } } );
	assert.equal( far.flat[ 0 ].ownAlternativeBelow.value, 1200 );
	assert.deepEqual( far.r.ledger, [] );
	assert.match( far.r.notes.join( ' ' ), /= 1200px \(the draft's condition\)/ );
} );

test( 'MUST FAIL: a marked rail is pinned at the desktop tier only, and the earlier write record follows', () => {
	const { flat, r, writes } = run( { marked: true } );
	assert.deepEqual( flat[ 0 ].attributes.pinEdge, { desktop: 'top', tablet: 'none', mobile: 'none' } );
	assert.deepEqual( writes[ 0 ].after, flat[ 0 ].attributes.pinEdge );
	assert.equal( r.writes.filter( ( w ) => 'pinEdge' === w.attr ).length, 1 );
	// A rail with no width gate at all is pinned at desktop only as well.
	assert.deepEqual( run( { marked: true, withGate: false } ).flat[ 0 ].attributes.pinEdge, { desktop: 'top', tablet: 'none', mobile: 'none' } );
} );

test( 'negative: an unmarked width-switched element keeps its hide flags, its snap and its pin', () => {
	const { flat, r } = run( { marked: false } );
	assert.deepEqual( hideFlags( r ).map( ( w ) => w.attr ).sort(), [ 'sgsHideOnMobile', 'sgsHideOnTablet' ] );
	assert.equal( flat[ 0 ].ownAlternativeBelow, undefined );
	assert.deepEqual( flat[ 0 ].attributes.pinEdge, STICKY );
	assert.equal( r.ledger.length, 1, 'the unmarked element snaps 1060 to the 1024 tier' );
} );

test( 'a marked node hidden over a range that does not start at 0 writes no value and says so', () => {
	const { flat, r } = run( { marked: true, width: { any: [ { w: '<', n: 768 }, { w: '>=', n: 1060 } ] } } );
	assert.equal( flat[ 0 ].ownAlternativeBelow.value, undefined );
	assert.deepEqual( hideFlags( r ), [] );
	assert.equal( r.unmapped.length, 1 );
	assert.match( r.unmapped[ 0 ].reason, /sgs_shop_filter_drawer_breakpoint/ );
} );

// A gate the read made: the draft draws the rail's element at 1440 and not at 375 and 768 (no sc-if width logic), and the
// sweep saw it appear between 1056 and 1072.
function readGated( { thresholds, sweepAt = [ 1056, 1072 ], parentHolds = false } ) {
	const flat = [ { name: 'sgs/container', attributes: {}, innerBlocks: [], ref: 'r0' }, { name: 'sgs/container', attributes: {}, innerBlocks: [], ref: 'r1' } ];
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, node: { draftRef: { tpl: 'Page/1#0' } }, children: [], targets: [ { id: 'a', slot: '' } ] }, { index: 1, name: 'sgs/container', parent: 0, node: { draftRef: { tpl: 'Page/7#0' }, ownAlternativeBelow: { ...MARK } }, children: [], targets: [ { id: 'b', slot: '' } ] } ];
	const live = { styles: {} };
	const reads = { widths: { 375: { a: live, b: { missing: true } }, 768: { a: live, b: { missing: true } }, 1440: { a: live, b: live } }, sweep: { [ parentHolds ? 'a' : 'b' ]: { '(rendered)': [ 1040, 1056, 1072, 1088 ].map( ( width ) => ( { width, value: width < sweepAt[ 1 ] ? 'absent' : 'present' } ) ) } } };
	const r = widthGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts: null, db, scope: 'shop', reads, entries: [], date: '2026-11-22', thresholds } );
	return { flat, r };
}

test( 'MUST FAIL: a gate the read made takes the one draft threshold the sweep step holds (1060), then snaps it to 1024', () => {
	const { flat, r } = readGated( { thresholds: [ 768, 1060, 1160, 1280 ] } );
	assert.deepEqual( flat[ 1 ].ownAlternativeBelow, { ...MARK, value: 1024 } );
	assert.deepEqual( r.ledger.map( ( e ) => e.snap ), [ { draft: 1060, tier: 1024, distance: 36 } ] );
	assert.deepEqual( hideFlags( r ), [] );
	assert.deepEqual( r.unmapped, [] );
	assert.match( r.notes.join( ' ' ), /= 1024px \(the draft's code threshold, found between 1056 and 1072px by the width sweep, 1060px snapped/ );
	// The step may sit on an ancestor node that holds the rail.
	assert.equal( readGated( { thresholds: [ 1060, 1280 ], parentHolds: true } ).flat[ 1 ].ownAlternativeBelow.value, 1024 );
} );

test( 'a gate the read made with no single draft threshold in the sweep step writes no value and says why', () => {
	for ( const thresholds of [ [ 768, 1280 ], [ 1060, 1070 ], [] ] ) {
		const { flat, r } = readGated( { thresholds } );
		assert.equal( flat[ 1 ].ownAlternativeBelow.value, undefined, JSON.stringify( thresholds ) );
		assert.equal( r.unmapped.length, 1 );
		assert.deepEqual( hideFlags( r ), [] );
	}
} );

test( 'desktopOnlyPin: trims other tiers to none, leaves an already desktop-only pin and an empty pin alone', () => {
	assert.deepEqual( desktopOnlyPin( STICKY ), { desktop: 'top', tablet: 'none', mobile: 'none' } );
	assert.equal( desktopOnlyPin( { desktop: 'top', tablet: 'none', mobile: 'none' } ), null );
	assert.equal( desktopOnlyPin( {} ), null );
	assert.equal( desktopOnlyPin( undefined ), null );
	assert.deepEqual( desktopOnlyPin( { mobile: 'top' } ), { desktop: 'top', tablet: 'none', mobile: 'none' } );
} );

// The rail's group headings sit under a placed WooCommerce filter block, which has no draft element and so no gate of its own; the
// rail above it is gated the same way and draws its own alternative (the drawer), where the headings show (EC-093).
test( 'MUST FAIL: a node gated as its nearest gated ancestor is, through a placed block with no gate, gets no hide flag', () => {
	const flat = [
		{ name: 'sgs/container', attributes: {}, innerBlocks: [], ref: 'r0' },
		{ name: 'woocommerce/product-filters', attributes: {}, innerBlocks: [], ref: 'r1' },
		{ name: 'sgs/heading', attributes: {}, innerBlocks: [], ref: 'r2' },
	];
	const nodes = ( marked ) => [
		{ index: 0, name: 'sgs/container', parent: null, node: { draftRef: { tpl: 'Page/7#0' }, ...( marked ? { ownAlternativeBelow: { ...MARK } } : {} ) }, children: [], targets: [] },
		{ index: 1, name: 'woocommerce/product-filters', parent: 0, node: {}, children: [], targets: [] },
		{ index: 2, name: 'sgs/heading', parent: 1, node: { draftRef: { tpl: 'Page/8#0' } }, children: [], targets: [] },
	];
	const facts = factsOf( gate( 'Page/6', { w: '>=', n: 1060 } ), leaf( 'Page/7', [ 'Page/6' ] ), leaf( 'Page/8', [ 'Page/6' ] ) );
	const r = widthGateWrites( { nodes: nodes( true ), flat, refOf: ( n ) => n.ref, facts, db, scope: 'shop', entries: [], date: '2026-11-22' } );
	assert.deepEqual( hideFlags( r ), [] );
	assert.equal( flat[ 2 ].attributes.sgsHideOnTablet, undefined );
	assert.equal( flat[ 0 ].ownAlternativeBelow.value, 1024 );
	// Negative: a heading gated another way than the rail (shown only from 1260) still takes its own rule.
	const other = factsOf( gate( 'Page/6', { w: '>=', n: 1060 } ), gate( 'Page/9', { w: '>=', n: 1260 } ), leaf( 'Page/7', [ 'Page/6' ] ), leaf( 'Page/8', [ 'Page/6', 'Page/9' ] ) );
	const flat2 = flat.map( ( f ) => ( { ...f, attributes: {} } ) );
	const r2 = widthGateWrites( { nodes: nodes( true ), flat: flat2, refOf: ( n ) => n.ref, facts: other, db, scope: 'shop', entries: [], date: '2026-11-22' } );
	assert.ok( r2.writes.some( ( w ) => 'r2' === w.node && 'sgsCustomCss' === w.attr ), 'the heading hidden below 1260 keeps its own rule' );
} );
