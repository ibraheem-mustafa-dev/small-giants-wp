// A list entrance whose delay the draft computes from the item's index (Spec 38A §8; lib/fill-motion-stagger.mjs, called by
// lib/fill-motion.mjs::motionWrites): an item that is a block of its own takes the entrance with the delay the draft gave it,
// and a block that prints the items itself (a drawer menu's rows) takes `sgsMotion.stagger` with Apply on and the entrance on
// its root, starting at its first item's delay. The planted records are shaped like the re-derived inventory's lists: the mega
// panel items (`Math.min(i * 26, 320)`), the drawer rows (`140 + i * 55`) and the links inside an opened drawer row
// (`80 + Math.min(k * 45, 360)`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema, enumerateFields } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { staggerOf } from '../lib/list-delay.mjs';
import { delayOf } from '../lib/motion-layers.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const schema = loadMotionSchema();
const FIELDS = enumerateFields( schema ).filter( ( f ) => 'entrance.base' === f.layer ).map( ( f ) => ( {
	def_name: f.node, field: f.path.split( '.' ).pop(), panel: f.layer.split( '.' )[ 0 ], layer: f.layer, effect: f.effect,
	field_path: `elements.<target>.${ f.layer }.${ f.path.replace( '[]', '' ) }`, field_type: f.fieldType, css_property: f.cssProperty, state: f.state, per_device: f.perDevice ? 1 : 0,
} ) );
const target = ( block, name, support ) => ( { block_slug: block, target: name, css_element: name, kind: 'root' === name ? 'root' : 'part', motion_support: JSON.stringify( support ) } );
const OPENS = { opens: [ 'root' ] };
const NAV = { opens: [ 'panel' ] };
const mdb = motionDb( openDb( fixtureDb( {
	motion_targets: [ target( 'sgs/nav-drawer', 'root', OPENS ), target( 'sgs/accordion-item', 'root', OPENS ), target( 'sgs/container', 'root', {} ), target( 'sgs/nav-drawer-menu', 'root', { opens: [ 'root', 'item' ] } ), target( 'sgs/nav-bar-menu', 'root', NAV ), target( 'sgs/nav-bar-menu', 'panel', NAV ) ],
	motion_fields: FIELDS,
} ) ) );
const ITEMS = { 'sgs/nav-drawer-menu': 'item' };
const VOCAB = [ { state: 'open', kind: 'attribute', token: '[aria-expanded="true"]' }, { state: 'open', kind: 'class', token: 'is-open' } ];
const EASE = 'cubic-bezier(.16,.84,.32,1)';

const rec = ( id, tpls, delay, over = {} ) => ( {
	id, name: `Web Animation on ${ id }`, mechanism: 'waapi', status: 'active',
	element: { dc: 'Site', template_tpl_id: tpls, selector: '[data-item]', selection_rule: "each element of this._listEl.querySelectorAll('[data-item]')" },
	trigger: { type: 'state', detail: 'componentDidUpdate when mobileOpen changes', state_keys: [ 'mobileOpen' ] },
	properties: [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateX(32px)', to: 'translateX(0)' } ],
	duration_ms: 520, delay_ms: delay, stagger: null, easing: EASE, iterations: 1, direction: 'normal', fill: 'backwards', ...over,
} );
// A template whose list element `holder` holds the items through an unnamed wrapper (the loop's own element).
const template = ( holder, items, above = [] ) => ( { elements: {
	[ `Site/${ holder }` ]: { tag: 'div', parentChain: above.map( ( k ) => `Site/${ k }` ) },
	[ `Site/${ holder }w` ]: { tag: 'div', parentChain: [ holder, ...above ].map( ( k ) => `Site/${ k }` ) },
	...Object.fromEntries( items.map( ( i ) => [ `Site/${ i }`, { tag: 'a', parentChain: [ `${ holder }w`, holder, ...above ].map( ( k ) => `Site/${ k }` ) } ] ) ),
} } );
const node = ( index, name, tpl, slots = {}, parent = null ) => ( { index, name, parent, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: `Site/${ tpl }#0` } }, ...Object.entries( slots ).map( ( [ slot, t ] ) => ( { id: `${ index }:${ slot }`, slot, finder: { tpl: `Site/${ t }#0` } } ) ) ] } );
// `delays`: { '<target id>': the delay the render showed, in ms } at 768, the widest width a drawer opens at.
const seen = ( delays ) => Object.fromEntries( Object.entries( delays ).map( ( [ id, ms ] ) => [ id, { 768: { trigger: 'load', delayRawMs: ms, durationRawMs: 520, x: 32, y: 0 } } ] ) );
const run = ( nodes, records, tpl, delays = {} ) => {
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {}, ref: `r${ n.index }` } ) );
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, mdb, schema, rawSnapshot: { settings: { custom: {} } }, template: tpl, stateVocab: VOCAB, itemsPart: ( b ) => ITEMS[ b ] ?? null, sampled: seen( delays ) } );
	return { flat, out };
};
const rows = ( out ) => out.unmapped.map( ( u ) => `${ u.value }: ${ u.reason }` );

test( 'MUST FAIL: an index delay is a start offset, a step and a maximum total delay (the offset included); any other formula is refused', () => {
	assert.deepEqual( staggerOf( { delay_ms: 'Math.min(i * 26, 320)' } ), { offset: 0, step: 26, cap: 320 } );
	assert.deepEqual( staggerOf( { delay_ms: '140 + i * 55' } ), { offset: 140, step: 55 } );
	assert.deepEqual( staggerOf( { delay_ms: '80 + Math.min(k * 45, 360)' } ), { offset: 80, step: 45, cap: 440 } );
	assert.deepEqual( staggerOf( { delay_ms: 'Math.min(80 + k * 45, 440)' } ), { offset: 80, step: 45, cap: 440 } );
	assert.deepEqual( staggerOf( { delay_ms: '(rv.i || 0) * 80' } ), { offset: 0, step: 80 } );
	assert.deepEqual( staggerOf( { delay_ms: 'i * 110 + 80' } ), { offset: 80, step: 110 } );
	assert.deepEqual( staggerOf( { delay_ms: 0, stagger: { ms: 55, base_ms: 140, cap_ms: null, basis: 'index' } } ), { offset: 140, step: 55 } );
	for ( const f of [ '-Math.random() * dur', 'i * i * 10', 'Math.max(i * 26, 320)', 'delay || 0', 'i * 26 + j * 4', '10 - i * 5', 'i * 5000' ] ) {
		assert.match( String( staggerOf( { delay_ms: f } )?.refused ), /stagger helper/, f );
	}
	for ( const d of [ 0, 240, 'per property', '120', null ] ) {
		assert.equal( staggerOf( { delay_ms: d } ), null, String( d ) );
	}
} );

const entranceOf = ( n ) => n.attributes.sgsMotion?.elements.root.entrance?.base;

test( 'MUST FAIL: an item that is a block takes the entrance with the delay the draft gave it, and opens with the drawer it sits in', () => {
	const nodes = [ node( 0, 'sgs/nav-drawer', '121' ), node( 1, 'sgs/container', '124', {}, 0 ), node( 2, 'sgs/container', '178', {}, 0 ) ];
	const { flat } = run( nodes, [ rec( 'A-18', [ '124', '178' ], '140 + i * 55' ) ], template( '121', [ '124', '178' ], [ '108' ] ), { '1:': 151, '2:': 440 } );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined, 'the drawer holds no stagger: nothing would play it on blocks' );
	assert.deepEqual( flat.slice( 1 ).map( ( n ) => [ entranceOf( n )?.trigger, entranceOf( n )?.values.delay, entranceOf( n )?.values.from ] ), [ [ 'open', 140, { opacity: 0, translateX: 32 } ], [ 'open', 415, { opacity: 0, translateX: 32 } ] ] );
} );

test( 'MUST FAIL: an endless animation the opening starts on a block inside the drawer is no entrance', () => {
	const float = rec( 'A-22', [ '124' ], '-Math.random() * dur', { iterations: 'infinite', duration_ms: 'dur', direction: 'alternate', fill: 'auto' } );
	const { flat, out } = run( [ node( 0, 'sgs/nav-drawer', '121' ), node( 1, 'sgs/container', '124', {}, 0 ) ], [ float ], template( '121', [ '124' ] ), { '1:': 151 } );
	assert.equal( flat[ 1 ].attributes.sgsMotion, undefined );
	assert.equal( rows( out ).some( ( r ) => /entrance|duration/.test( r ) ), false, rows( out ).join( ' | ' ) );
} );

test( 'the same block outside anything that opens has no open entrance to take', () => {
	const { flat, out } = run( [ node( 0, 'sgs/container', '124' ) ], [ rec( 'A-18', [ '124' ], '140 + i * 55' ) ], template( '121', [ '124' ] ), { '0:': 151 } );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined );
	assert.match( rows( out ).join( '\n' ), /A-18: .*publishes no open or named state/ );
} );

// The menu (122) prints rows 124; block 178 follows it; the links inside an opened row are 139, 151 and 160.
const MENU = { elements: {
	'Site/121': { tag: 'div', parentChain: [] },
	'Site/122': { tag: 'div', parentChain: [ 'Site/121' ] }, 'Site/178': { tag: 'div', parentChain: [ 'Site/121' ] },
	'Site/123': { tag: 'div', parentChain: [ 'Site/122', 'Site/121' ] },
	'Site/124': { tag: 'div', parentChain: [ 'Site/123', 'Site/122', 'Site/121' ] },
	...Object.fromEntries( [ '139', '151', '160' ].map( ( k ) => [ `Site/${ k }`, { tag: 'a', parentChain: [ 'Site/124', 'Site/123', 'Site/122', 'Site/121' ] } ] ) ),
} };
const menuNodes = ( slots = { row: '124' } ) => [ node( 0, 'sgs/nav-drawer', '121' ), node( 1, 'sgs/nav-drawer-menu', '122', slots, 0 ), node( 2, 'sgs/container', '178', {}, 0 ) ];

test( 'MUST FAIL: a list in two blocks: the menu that prints its rows staggers them from its first row\'s delay, and the block after it takes its own delay', () => {
	const { flat, out } = run( menuNodes(), [ rec( 'A-18', [ '124', '178' ], '140 + i * 55' ) ], MENU, { '1:row': 203, '2:': 480 } );
	assert.deepEqual( flat[ 1 ].attributes.sgsMotion.stagger, { apply: true, offset: 195, step: 55 }, 'the second item of the list opens the menu' );
	assert.deepEqual( [ entranceOf( flat[ 1 ] ).trigger, entranceOf( flat[ 1 ] ).values.from, entranceOf( flat[ 1 ] ).values.delay ], [ 'open', { opacity: 0, translateX: 32 }, undefined ] );
	assert.equal( entranceOf( flat[ 2 ] ).values.delay, 470 );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined );
	assert.deepEqual( rows( out ), [], 'the rows the menu staggers ask for no entrance of their own' );
} );

test( 'MUST FAIL: a block inside the menu that is an item of the list keeps its own entrance', () => {
	const { flat } = run( [ node( 0, 'sgs/nav-drawer-menu', '121' ), node( 1, 'sgs/container', '178', {}, 0 ) ], [ rec( 'A-18', [ '124', '178' ], '140 + i * 55' ) ], template( '121', [ '124', '178' ] ), { '1:': 205 } );
	assert.deepEqual( flat[ 0 ].attributes.sgsMotion.stagger, { apply: true, offset: 140, step: 55 } );
	assert.equal( entranceOf( flat[ 1 ] )?.values.delay, 195 );
} );

test( 'MUST FAIL: a menu takes the stagger of its rows, not of the links inside a row that opens, which are named', () => {
	const links = rec( 'A-17', [ '139', '151', '160' ], '80 + Math.min(k * 45, 360)', { trigger: { type: 'state', detail: 'componentDidUpdate when acc, mobileOpen changes', state_keys: [ 'acc', 'mobileOpen' ] } } );
	const { flat, out } = run( menuNodes(), [ links, rec( 'A-18', [ '124', '178' ], '140 + i * 55' ) ], MENU, { '1:row': 150, '2:': 480 } );
	assert.deepEqual( flat[ 1 ].attributes.sgsMotion.stagger, { apply: true, offset: 140, step: 55 } );
	assert.match( rows( out ).join( '\n' ), /A-17: a second staggered list in sgs\/nav-drawer-menu/ );
} );

test( 'a menu whose rows no sample shows starts at the list\'s own offset, and a maximum holds for a late first row', () => {
	const r = rec( 'A-18', [ '124', '178' ], '80 + Math.min(i, 10) * 35' );
	assert.deepEqual( run( menuNodes(), [ r ], MENU ).flat[ 1 ].attributes.sgsMotion.stagger, { apply: true, offset: 80, step: 35, cap: 430 } );
	assert.deepEqual( run( menuNodes(), [ r ], MENU, { '1:row': 620 } ).flat[ 1 ].attributes.sgsMotion.stagger, { apply: true, offset: 430, step: 35, cap: 430 } );
} );

test( 'a list whose scope (the element the script holds by a ref) is no target of the surface gives a block further up nothing', () => {
	const tpl = { elements: {
		'Site/39': { tag: 'header', attrs: { ref: '{{ setHeaderEl }}' }, parentChain: [] },
		'Site/65': { tag: 'div', attrs: { ref: '{{ setPanelEl }}' }, parentChain: [ 'Site/64', 'Site/39' ] },
		'Site/64': { tag: 'div', parentChain: [ 'Site/39' ] },
		'Site/70': { tag: 'a', parentChain: [ 'Site/65', 'Site/64', 'Site/39' ] }, 'Site/87': { tag: 'a', parentChain: [ 'Site/65', 'Site/64', 'Site/39' ] },
	} };
	const { flat, out } = run( [ node( 0, 'sgs/nav-drawer', '39' ) ], [ rec( 'A-14', [ '70', '87' ], 'Math.min(i * 26, 320)' ) ], tpl );
	assert.equal( flat[ 0 ].attributes.sgsMotion, undefined );
	assert.doesNotMatch( rows( out ).join( '\n' ), /is held by sgs\/nav-drawer/, 'the drawer is not blamed for a list with a scope of its own' );
	assert.equal( rows( out ).filter( ( r ) => r.startsWith( 'A-14' ) ).length, 1, 'the list sits inside this surface, so a run that cannot place it names it' );
} );

test( 'MUST FAIL: a list held by a part, or by a block that neither draws nor prints its items, is named, not written', () => {
	const r = rec( 'A-14', [ '70', '87', '100' ], 'Math.min(i * 26, 320)', { trigger: { type: 'state', detail: 'componentDidUpdate when active changes', state_keys: [ 'active' ] } } );
	const part = run( [ node( 0, 'sgs/nav-bar-menu', '60', { panel: '65' } ) ], [ r ], template( '65', [ '70', '87', '100' ], [ '60' ] ) );
	assert.equal( part.flat[ 0 ].attributes.sgsMotion?.stagger, undefined );
	assert.match( rows( part.out ).join( '\n' ), /A-14: the items' list is held by the panel part of sgs\/nav-bar-menu, which neither draws them as blocks nor prints them .* 0ms \+ 26ms per item up to 320ms has no home/ );
	const block = run( [ node( 0, 'sgs/nav-drawer', '65' ) ], [ r ], template( '65', [ '70', '87', '100' ] ) );
	assert.equal( block.flat[ 0 ].attributes.sgsMotion, undefined );
	assert.match( rows( block.out ).join( '\n' ), /A-14: the items' list is held by sgs\/nav-drawer, which neither/ );
} );

test( 'MUST FAIL: on a block that prints its items, a formula the helper cannot hold, an entrance of its own and a second list are each a named row', () => {
	const menu = ( records ) => run( [ node( 0, 'sgs/nav-drawer-menu', '121' ) ], records, template( '121', [ '124', '178' ] ) );
	const random = menu( [ rec( 'A-40', [ '124' ], '-Math.random() * 400' ) ] );
	assert.match( rows( random.out ).join( '\n' ), /A-40: the delay "-Math.random\(\) \* 400" is not a start offset plus a step times the item's index/ );
	assert.equal( random.flat[ 0 ].attributes.sgsMotion?.stagger, undefined );
	const own = rec( 'A-16', '121', 0, { selector: 'ref setDrawerEl', properties: [ { property: 'opacity', from: 0, to: 1 } ] } );
	const both = menu( [ own, rec( 'A-18', [ '124', '178' ], '140 + i * 55' ) ] );
	assert.match( rows( both.out ).join( '\n' ), /A-18: sgs\/nav-drawer-menu plays an entrance of its own/ );
	assert.equal( both.flat[ 0 ].attributes.sgsMotion.stagger, undefined );
	assert.deepEqual( entranceOf( both.flat[ 0 ] ).values.from, { opacity: 0 }, 'the block keeps its own entrance' );
	const two = menu( [ rec( 'A-18', [ '124' ], '140 + i * 55' ), rec( 'A-19', [ '178' ], 'i * 30' ) ] );
	assert.deepEqual( two.flat[ 0 ].attributes.sgsMotion.stagger, { apply: true, offset: 140, step: 55 } );
	assert.match( rows( two.out ).join( '\n' ), /A-19: a second staggered list in sgs\/nav-drawer-menu/ );
} );

test( 'MUST FAIL: one item\'s delay is the measured one on the list\'s own steps, held to its maximum, whichever field states the list', () => {
	const at = ( ms ) => ( { delayRawMs: ms } );
	assert.equal( delayOf( { delay_ms: '80 + Math.min(k * 45, 360)' }, at( 140 ) ), 125 );
	assert.equal( delayOf( { delay_ms: '80 + Math.min(i, 10) * 35' }, at( 470 ) ), 430 );
	assert.equal( delayOf( { delay_ms: 0, stagger: { ms: 55, base_ms: 140, cap_ms: null } }, at( 210 ) ), 195, 'a literal 0 beside a list stagger is not every item\'s delay' );
	assert.equal( delayOf( { delay_ms: 240 }, at( 500 ) ), 240 );
} );

test( 'MUST FAIL: the delay the browser\'s own animation states wins over the timed one, where it lies on the list\'s steps', () => {
	const list = { delay_ms: '80 + Math.min(i, 10) * 35' };
	const at = ( playDelay, delayRawMs = 85 ) => ( { playDelay, delayRawMs } );
	assert.equal( delayOf( list, at( 115 ) ), 115, 'timed a step early on a busy machine' );
	assert.equal( delayOf( list, at( 430, 396 ) ), 430, 'the list\'s maximum' );
	assert.equal( delayOf( list, at( 100 ) ), 80, 'an animation off the list\'s steps is another movement: the timed delay stands' );
	assert.equal( delayOf( list, at( 465, 470 ) ), 430, 'past the maximum is not this list' );
	assert.equal( delayOf( list, at( 45 ) ), 80, 'below the first item is not this list' );
	assert.equal( delayOf( list, at( null, 119 ) ), 115, 'none stated: timed' );
	assert.equal( delayOf( { delay_ms: 'wait' }, at( 73 ) ), 73, 'no list to check against: as stated' );
} );

test( 'an element inside one item of a list is not one of the block\'s items; the loop\'s own child is', () => {
	const at = ( tag, chain ) => ( { tag, parentChain: chain.map( ( k ) => `Site/${ k }` ) } );
	const tpl = { elements: {
		'Site/200': at( 'div', [] ), 'Site/201': at( 'sc-for', [ '200' ] ), 'Site/202': at( 'sc-if', [ '201', '200' ] ),
		'Site/203': at( 'div', [ '202', '201', '200' ] ), 'Site/204': at( 'p', [ '203', '202', '201', '200' ] ),
	} };
	const stagger = ( item ) => run( [ node( 0, 'sgs/nav-drawer-menu', '200' ) ], [ rec( 'A-30', [ item ], '140 + i * 55' ) ], tpl ).flat[ 0 ].attributes.sgsMotion?.stagger;
	assert.equal( stagger( '204' ), undefined );
	assert.equal( stagger( '203' )?.step, 55 );
} );
