// A declared height on a block that holds both a height and a minimum height (lib/fill-height-floor.mjs; Bean, 2026-12-04:
// minimum height preferred). The generic resolver is stood in for by a fixture that records what it is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { heightFloorWrites } from '../lib/fill-height-floor.mjs';

const calls = [];
const resolver = ( { prop, draft, block } ) => {
	calls.push( { prop, draft, block } );
	if ( 'min-height' !== prop || 'sgs/no-floor' === block ) {
		return { status: 'gap', gap: 'no-setting', detail: `no ${ prop } setting` };
	}
	const tiers = {};
	let carried = null;
	for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
		if ( undefined !== draft[ w ] && draft[ w ] !== carried ) {
			tiers[ tier ] = draft[ w ];
			carried = draft[ w ];
		}
	}
	return { status: 'written', writes: [ { attr: 'minHeight', value: tiers, merge: 'deep' } ], included: draft };
};
// A block whose root has a minimum height setting and a height setting, both at rest.
const CAL = { settings: { minHeight: { slot: '', property: 'min-height' }, boxHeight: { slot: '', property: 'height' } }, elements: {} };
const WIDTHS = [ 375, 768, 1440 ];

// One node (index 0) whose box is `own` px tall per width, declares `declared` per width and holds content `scroll` px tall.
// `parent` (a styles object) adds the node's parent as node 1 with that read at every width (`parentRead` replaces the whole read:
// null leaves it unread); `self` adds styles to the box's own read; `kids` adds one child node per entry, { declared, inFlow }.
function world( { block = 'sgs/container', own = { 375: 300, 768: 300, 1440: 300 }, declared = { 375: '300px', 768: '300px', 1440: '300px' }, scroll = { 375: 120, 768: 120, 1440: 120 }, overflow = 'visible', height = { desktop: '300px' }, parent = null, parentRead, self = {}, kids = [] } ) {
	const flat = [ { name: block, attributes: { boxHeight: height }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 400, h: own[ w ] }, tag: 'div', scrollHeight: scroll[ w ], styles: { 'overflow-y': overflow, height: `${ own[ w ] }px`, ...self } } } ] ) );
	const declaredReads = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': undefined === declared[ w ] ? {} : { height: declared[ w ] } } ] ) );
	if ( parent || undefined !== parentRead ) {
		flat.push( { name: 'sgs/container', attributes: {}, ref: 'n1' } );
		nodes[ 0 ].parent = 1;
		nodes.push( { index: 1, name: 'sgs/container', parent: null, node: flat[ 1 ], children: [ 0 ], targets: [ { id: '1:', index: 1, slot: '', finder: 'y' } ] } );
		for ( const w of WIDTHS ) {
			const read = undefined !== parentRead ? parentRead : { rect: { x: 0, y: 0, w: 400, h: 500 }, tag: 'div', styles: parent };
			read && ( widths[ w ][ '1:' ] = read );
			declaredReads[ w ][ '1:' ] = {};
		}
	}
	kids.forEach( ( kid, k ) => {
		const index = flat.length;
		flat.push( { name: 'sgs/heading', attributes: {}, ref: `n${ index }` } );
		nodes[ 0 ].children.push( index );
		nodes.push( { index, name: 'sgs/heading', parent: 0, node: flat[ index ], children: [], targets: [ { id: `${ index }:`, index, slot: '', finder: `k${ k }` } ] } );
		for ( const w of WIDTHS ) {
			widths[ w ][ `${ index }:` ] = { rect: { x: 0, y: 0, w: 100, h: 50 }, tag: 'div', styles: {}, ...( undefined !== kid.inFlow ? { inFlow: kid.inFlow } : {} ) };
			declaredReads[ w ][ `${ index }:` ] = { height: kid.declared };
		}
	} );
	const writes = [ { node: 'n0', index: 0, block, slot: '', prop: 'height', attr: 'boxHeight', before: undefined, after: height, widths: WIDTHS, how: 'tiers' } ];
	return { flat, nodes, reads: { widths, declared: declaredReads }, writes, refOf: ( n ) => n.ref };
}
const run = ( w, o = {} ) => heightFloorWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: null, writes: w.writes, calFor: () => CAL, resolver, ...o } );
const attrs = ( w ) => w.flat[ 0 ].attributes;

test( 'MUST FAIL WITHOUT THE RULE: content that fits a declared height moves the height write to the minimum', () => {
	calls.length = 0;
	const w = world( {} );
	const r = run( w );
	assert.deepEqual( r.dropped, w.writes, 'the height write is dropped' );
	assert.equal( attrs( w ).boxHeight, undefined, 'the height setting is back to unset' );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '300px' } );
	assert.equal( r.writes.length, 1 );
	assert.equal( r.writes[ 0 ].attr, 'minHeight' );
	assert.equal( r.writes[ 0 ].how, 'height-floor' );
	assert.match( r.notes[ 0 ], /n0 sgs\/container height: the draft declares height 300px \/ 300px \/ 300px and the content fits/ );
	assert.deepEqual( calls.map( ( c ) => c.prop ), [ 'min-height' ] );
} );

test( 'per-device heights carry to the minimum per device', () => {
	const w = world( { own: { 375: 200, 768: 260, 1440: 300 }, declared: { 375: '200px', 768: '260px', 1440: '300px' }, height: { desktop: '300px', tablet: '260px', mobile: '200px' } } );
	run( w );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '300px', tablet: '260px', mobile: '200px' } );
	assert.equal( attrs( w ).boxHeight, undefined );
} );

test( 'a viewport height moves too, compared against the rendered box', () => {
	const w = world( { own: { 375: 667, 768: 1024, 1440: 900 }, declared: { 375: '100vh', 768: '100vh', 1440: '100vh' }, scroll: { 375: 400, 768: 400, 1440: 400 }, height: { desktop: '100vh' } } );
	run( w );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '100vh' } );
} );

test( 'content taller than the box at one width keeps the fixed height', () => {
	const w = world( { scroll: { 375: 340, 768: 120, 1440: 120 } } );
	const r = run( w );
	assert.deepEqual( r.dropped, [] );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' } );
	assert.equal( attrs( w ).minHeight, undefined );
	assert.match( r.notes[ 0 ], /the content is 340px at 375 against a box of 300px, so the fixed height stays/ );
} );

test( 'a box that crops or scrolls keeps the fixed height', () => {
	for ( const overflow of [ 'hidden', 'clip', 'auto', 'scroll' ] ) {
		const w = world( { overflow } );
		const r = run( w );
		assert.deepEqual( r.dropped, [], overflow );
		assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' }, overflow );
		assert.match( r.notes[ 0 ], new RegExp( `overflow-y ${ overflow }` ) );
	}
} );

test( 'a percentage, an expression or an undeclared height keeps the fixed height (a minimum does not paint them alike)', () => {
	for ( const value of [ '100%', 'calc(100vh - 80px)', undefined ] ) {
		const w = world( { declared: { 375: value, 768: value, 1440: value } } );
		const r = run( w );
		assert.deepEqual( r.dropped, [], String( value ) );
		assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' } );
	}
} );

test( 'content of unknown height keeps the fixed height', () => {
	const w = world( {} );
	for ( const width of WIDTHS ) {
		delete w.reads.widths[ width ][ '0:' ].scrollHeight;
	}
	const r = run( w );
	assert.deepEqual( r.dropped, [] );
	assert.match( r.notes[ 0 ], /of unknown height/ );
} );

test( 'a block with no minimum height setting on that element, or whose minimum cannot hold the value, keeps the fixed height', () => {
	const none = world( {} );
	assert.deepEqual( run( none, { calFor: () => ( { settings: { boxHeight: { slot: '', property: 'height' } }, elements: {} } ) } ).dropped, [] );
	assert.deepEqual( attrs( none ).boxHeight, { desktop: '300px' } );
	const refused = world( { block: 'sgs/no-floor' } );
	const r = run( refused );
	assert.deepEqual( r.dropped, [] );
	assert.deepEqual( attrs( refused ).boxHeight, { desktop: '300px' } );
	assert.equal( attrs( refused ).minHeight, undefined );
} );

test( 'a minimum the draft already wrote, a hover height and other properties are left alone', () => {
	const w = world( {} );
	w.writes.push( { node: 'n0', index: 0, block: 'sgs/container', slot: '', prop: 'min-height', attr: 'minHeight', before: undefined, after: { desktop: '200px' }, widths: WIDTHS, how: 'tiers' } );
	w.flat[ 0 ].attributes.minHeight = { desktop: '200px' };
	assert.deepEqual( run( w ).dropped, [], 'the draft states its own minimum' );
	assert.deepEqual( attrs( w ).minHeight, { desktop: '200px' } );
	const hover = world( {} );
	hover.writes[ 0 ].state = 'hover';
	assert.deepEqual( run( hover ).dropped, [] );
	const width = world( {} );
	width.writes[ 0 ].prop = 'width';
	assert.deepEqual( run( width ).dropped, [] );
} );

const FLEX_ROW = { display: 'flex', 'flex-direction': 'row', 'align-items': 'normal' };

test( 'a flex row or grid item its parent stretches keeps the fixed height (a minimum height would grow to the tallest sibling)', () => {
	const stretched = [
		[ 'flex row, align-items normal', FLEX_ROW, {} ],
		[ 'inline-flex row-reverse, align-items stretch', { display: 'inline-flex', 'flex-direction': 'row-reverse', 'align-items': 'stretch' }, {} ],
		[ 'grid, align-items normal', { display: 'grid', 'align-items': 'normal' }, {} ],
		[ 'align-self stretch over align-items start', { ...FLEX_ROW, 'align-items': 'flex-start' }, { 'align-self': 'stretch' } ],
		[ 'align-self auto follows align-items stretch', { ...FLEX_ROW, 'align-items': 'stretch' }, { 'align-self': 'auto' } ],
	];
	for ( const [ name, parent, self ] of stretched ) {
		const w = world( { parent, self } );
		const r = run( w );
		assert.deepEqual( r.dropped, [], name );
		assert.deepEqual( r.writes, [], name );
		assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' }, name );
		assert.equal( attrs( w ).minHeight, undefined, name );
		assert.match( r.notes[ 0 ], /parent stretches to the tallest item beside it .*so the fixed height stays/, name );
	}
} );

test( 'a parent that does not stretch the box lets the height move to the minimum', () => {
	const free = [
		[ 'flex row, align-items flex-start', { ...FLEX_ROW, 'align-items': 'flex-start' }, {} ],
		[ 'flex row, align-items stretch but the box aligns itself centre', { ...FLEX_ROW, 'align-items': 'stretch' }, { 'align-self': 'center' } ],
		[ 'grid, align-items start', { display: 'grid', 'align-items': 'start' }, {} ],
		[ 'block parent', { display: 'block' }, {} ],
		[ 'flex column, no flex-grow', { display: 'flex', 'flex-direction': 'column', 'align-items': 'stretch' }, { 'flex-grow': '0' } ],
	];
	for ( const [ name, parent, self ] of free ) {
		const w = world( { parent, self } );
		const r = run( w );
		assert.equal( r.dropped.length, 1, name );
		assert.deepEqual( attrs( w ).minHeight, { desktop: '300px' }, name );
	}
} );

test( 'an item of a flex column that grows keeps the fixed height; the stretch at one width alone is enough', () => {
	const grows = world( { parent: { display: 'flex', 'flex-direction': 'column', 'align-items': 'flex-start' }, self: { 'flex-grow': '1' } } );
	const r = run( grows );
	assert.deepEqual( r.dropped, [] );
	assert.match( r.notes[ 0 ], /flex column that grows along its height/ );
	const oneWidth = world( { parent: { display: 'block' } } );
	oneWidth.reads.widths[ 768 ][ '1:' ].styles = FLEX_ROW;
	const second = run( oneWidth );
	assert.deepEqual( second.dropped, [] );
	assert.match( second.notes[ 0 ], /\(at 768\)/ );
} );

test( 'a parent whose layout was not read keeps the fixed height', () => {
	for ( const parentRead of [ null, { missing: true } ] ) {
		const w = world( { parentRead } );
		const r = run( w );
		assert.deepEqual( r.dropped, [] );
		assert.match( r.notes[ 0 ], /the box's parent layout was not read/ );
	}
} );

test( 'a child that declares its height as a percentage keeps the fixed height; a child out of flow, or one with a length, does not', () => {
	for ( const declared of [ '100%', '50%', 'calc(100% - 20px)' ] ) {
		const w = world( { kids: [ { declared: '40px' }, { declared } ] } );
		const r = run( w );
		assert.deepEqual( r.dropped, [], declared );
		assert.deepEqual( attrs( w ).boxHeight, { desktop: '300px' }, declared );
		assert.match( r.notes[ 0 ], /a child of the box declares its height as a percentage/, declared );
	}
	const atOne = world( { kids: [ { declared: '40px' } ] } );
	atOne.reads.declared[ 375 ][ '1:' ] = { height: '100%' };
	assert.deepEqual( run( atOne ).dropped, [], 'a percentage at one width alone' );
	for ( const kid of [ { declared: '100%', inFlow: false }, { declared: '120px' }, { declared: 'auto' } ] ) {
		const w = world( { kids: [ kid ] } );
		assert.equal( run( w ).dropped.length, 1, JSON.stringify( kid ) );
	}
} );

test( 'two writes to one height setting come back to the value before the first, whole, when the minimum holds the length', () => {
	const w = world( { height: { desktop: '300px', tablet: '200px' } } );
	w.writes = [
		{ node: 'n0', index: 0, block: 'sgs/container', slot: '', prop: 'height', attr: 'boxHeight', before: undefined, after: { desktop: '300px' }, widths: WIDTHS, how: 'tiers' },
		{ node: 'n0', index: 0, block: 'sgs/container', slot: '', prop: 'height', attr: 'boxHeight', before: { desktop: '300px' }, after: { desktop: '300px', tablet: '200px' }, widths: WIDTHS, how: 'tiers' },
	];
	const r = run( w );
	assert.deepEqual( r.dropped, w.writes, 'both rows go' );
	assert.equal( attrs( w ).boxHeight, undefined, 'no value is left that no write row explains' );
	assert.ok( attrs( w ).minHeight );
} );

test( 'a height unit written for the same element moves with the height, and its setting is rolled back with it', () => {
	const w = world( {} );
	w.flat[ 0 ].attributes.boxHeightUnit = 'vh';
	const unit = { node: 'n0', index: 0, block: 'sgs/container', slot: '', prop: 'height', attr: 'boxHeightUnit', before: undefined, after: 'vh', widths: WIDTHS, how: 'tiers', unit: true };
	const other = { node: 'n0', index: 0, block: 'sgs/container', slot: '', prop: 'width', attr: 'boxWidthUnit', before: undefined, after: 'px', widths: WIDTHS, how: 'tiers', unit: true };
	const foreign = { ...unit, node: 'n9', attr: 'otherHeightUnit' };
	w.writes.push( unit, other, foreign );
	w.flat[ 0 ].attributes.boxWidthUnit = 'px';
	w.flat[ 0 ].attributes.otherHeightUnit = 'vh';
	const r = run( w );
	assert.deepEqual( r.dropped, [ w.writes[ 0 ], unit ], 'the height row and its unit row go; a width unit and the height unit of another node stay' );
	assert.equal( attrs( w ).otherHeightUnit, 'vh' );
	assert.equal( attrs( w ).boxHeightUnit, undefined );
	assert.equal( attrs( w ).boxWidthUnit, 'px' );
	assert.equal( attrs( w ).boxHeight, undefined );
} );

test( 'a minimum that cannot hold the value returns every attribute from the one copy: the height and its unit', () => {
	const w = world( { block: 'sgs/no-floor', height: { desktop: '300px', tablet: '200px' } } );
	w.flat[ 0 ].attributes.boxHeightUnit = 'vh';
	w.writes = [
		{ node: 'n0', index: 0, block: 'sgs/no-floor', slot: '', prop: 'height', attr: 'boxHeight', before: undefined, after: { desktop: '300px' }, widths: WIDTHS, how: 'tiers' },
		{ node: 'n0', index: 0, block: 'sgs/no-floor', slot: '', prop: 'height', attr: 'boxHeight', before: { desktop: '300px' }, after: { desktop: '300px', tablet: '200px' }, widths: WIDTHS, how: 'tiers' },
		{ node: 'n0', index: 0, block: 'sgs/no-floor', slot: '', prop: 'height', attr: 'boxHeightUnit', before: undefined, after: 'vh', widths: WIDTHS, how: 'tiers', unit: true },
	];
	const before = structuredClone( attrs( w ) );
	const r = run( w );
	assert.deepEqual( r.dropped, [] );
	assert.deepEqual( attrs( w ), before );
} );

// A box that is an inner element (slot `inner`) of the node: its parent is the node's root element, its children are the
// node's targets one step below it.
function slotWorld( { root, childSlots = {} } ) {
	const flat = [ { name: 'sgs/container', attributes: { boxHeight: { desktop: '300px' } }, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'r' }, { id: '0:inner', index: 0, slot: 'inner', finder: 'i' }, ...Object.keys( childSlots ).map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot } ) ) ];
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, node: flat[ 0 ], children: [], targets } ];
	const read = ( h, styles ) => ( { rect: { x: 0, y: 0, w: 400, h }, tag: 'div', scrollHeight: 120, styles } );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': read( 500, root ), '0:inner': read( 300, { 'overflow-y': 'visible' } ), ...Object.fromEntries( Object.keys( childSlots ).map( ( slot ) => [ `0:${ slot }`, read( 50, {} ) ] ) ) } ] ) );
	const declared = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': {}, '0:inner': { height: '300px' }, ...Object.fromEntries( Object.entries( childSlots ).map( ( [ slot, height ] ) => [ `0:${ slot }`, { height } ] ) ) } ] ) );
	const writes = [ { node: 'n0', index: 0, block: 'sgs/container', slot: 'inner', prop: 'height', attr: 'boxHeight', before: undefined, after: { desktop: '300px' }, widths: WIDTHS, how: 'tiers' } ];
	const cal = { settings: { minHeight: { slot: 'inner', property: 'min-height' }, boxHeight: { slot: 'inner', property: 'height' } }, elements: {} };
	return { flat, nodes, reads: { widths, declared }, writes, refOf: ( n ) => n.ref, cal };
}
const runSlot = ( w ) => run( w, { calFor: () => w.cal } );

test( 'an inner element is judged against the element one step up its slot path and the targets one step below it', () => {
	const stretched = slotWorld( { root: FLEX_ROW } );
	assert.deepEqual( runSlot( stretched ).dropped, [], 'its parent is the node root, a flex row' );
	assert.match( runSlot( slotWorld( { root: FLEX_ROW } ) ).notes[ 0 ], /n0 sgs\/container \(inner\) height: .*stretches/ );
	const free = slotWorld( { root: { display: 'block' } } );
	assert.equal( runSlot( free ).dropped.length, 1, 'a block parent' );
	const percent = slotWorld( { root: { display: 'block' }, childSlots: { 'inner > card': '100%' } } );
	assert.deepEqual( runSlot( percent ).dropped, [], 'a child one step below' );
	const deeper = slotWorld( { root: { display: 'block' }, childSlots: { 'inner > card > text': '100%', other: '100%' } } );
	assert.equal( runSlot( deeper ).dropped.length, 1, 'a grandchild, or an element outside the box, is not a child' );
} );
