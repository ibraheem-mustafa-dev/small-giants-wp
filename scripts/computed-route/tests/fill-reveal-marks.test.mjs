// A draft element that carries a scroll-reveal mark gets the framework's token entrance on its block; an unmarked one gets
// none, and a block that already holds a root entrance keeps it (lib/fill-reveal-marks.mjs, FR-48-102).
import test from 'node:test';
import assert from 'node:assert/strict';
import { revealMarkWrites, isRevealed, markIsRead, drawnCarries, REVEAL_PRESET } from '../lib/fill-reveal-marks.mjs';
import { openDb } from '../lib/db.mjs';
import { itemsPartOf } from '../lib/apply-motion-items.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const db = openDb();
const mdb = motionDb( db );
const schema = loadMotionSchema();

const inventory = { elements: [ { key: 'Root/10#0', data: { reveal: '1' } }, { key: 'Root/11#0', data: {} }, { key: 'Root/12#0', data: { 'screen-label': 'Home' } } ] };
function run( specs, inv = inventory ) {
	const flat = specs.map( ( s, i ) => ( { name: s.name, attributes: s.attributes || {}, innerBlocks: [], ref: `r${ i }` } ) );
	const nodes = specs.map( ( s, index ) => ( { index, name: s.name, parent: null, node: { draftRef: { tpl: s.tpl } }, children: [], targets: [] } ) );
	return { flat, ...revealMarkWrites( { nodes, flat, refOf: ( n ) => n.ref, inventory: inv, mdb, schema } ) };
}

test( 'the reveal mark names: data-reveal is one, a screen label and an empty data object are not', () => {
	assert.equal( isRevealed( { reveal: '1' } ), true );
	assert.equal( isRevealed( { 'screen-label': 'Home' } ), false );
	assert.equal( isRevealed( {} ), false );
	assert.equal( isRevealed( undefined ), false );
} );

test( 'MUST FAIL: a block whose draft element carries a reveal mark gets the scroll entrance from the token preset', () => {
	const r = run( [ { name: 'sgs/container', tpl: 'Root/10#0' } ] );
	const base = r.flat[ 0 ].attributes.sgsMotion.elements.root.entrance.base;
	assert.equal( base.preset, REVEAL_PRESET );
	assert.equal( base.trigger, 'scroll' );
	assert.equal( base.values.duration, 'token:entrance.duration', 'the client\'s entrance tokens, not literals' );
	assert.equal( base.values.from.translateY, 'token:entrance.distance' );
	assert.deepEqual( r.writes.map( ( w ) => [ w.node, w.attr, w.how ] ), [ [ 'r0', 'sgsMotion', 'reveal-mark' ] ] );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'negative: an unmarked block, one whose data holds another mark and one with no element key get no entrance', () => {
	const r = run( [ { name: 'sgs/container', tpl: 'Root/11#0' }, { name: 'sgs/container', tpl: 'Root/12#0' }, { name: 'sgs/container', tpl: null }, { name: 'sgs/container', tpl: 'Root/99#0' } ] );
	assert.deepEqual( r.flat.map( ( n ) => n.attributes.sgsMotion ), [ undefined, undefined, undefined, undefined ] );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( run( [ { name: 'sgs/container', tpl: 'Root/10#0' } ], null ).writes, [], 'no inventory, nothing written' );
} );

test( 'a marked block that already holds a root entrance keeps it, and one holding only a hover layer gains the entrance beside it', () => {
	const own = { v: 1, elements: { root: { entrance: { base: { trigger: 'load', values: { from: { opacity: 0 }, to: { opacity: 1 }, duration: 300 } } } } } };
	const kept = run( [ { name: 'sgs/container', tpl: 'Root/10#0', attributes: { sgsMotion: own } } ] );
	assert.deepEqual( kept.flat[ 0 ].attributes.sgsMotion, own );
	assert.equal( kept.writes.length, 0 );
	assert.match( kept.notes[ 0 ], /already holds a root entrance/ );
	const hover = { v: 1, elements: { root: { hover: { state: { trigger: 'hover', values: { translateY: -4, duration: 200 } } } } } };
	const both = run( [ { name: 'sgs/container', tpl: 'Root/10#0', attributes: { sgsMotion: hover } } ] );
	assert.deepEqual( both.flat[ 0 ].attributes.sgsMotion.elements.root.hover, hover.elements.root.hover );
	assert.equal( both.flat[ 0 ].attributes.sgsMotion.elements.root.entrance.base.preset, REVEAL_PRESET );
} );

test( 'a marked block with no motion target is reported, not written', () => {
	const r = run( [ { name: 'sgs/not-a-block', tpl: 'Root/10#0' } ] );
	assert.equal( r.writes.length, 0 );
	assert.match( r.unmapped[ 0 ].reason, /no motion target/ );
} );

test( 'a mark counts only when a script, a stylesheet or a motion record reads it, not when the markup writes it', () => {
	const marked = [ { name: 'sgs/container', tpl: 'Root/10#0' } ];
	const with_ = ( reads ) => {
		const flat = marked.map( () => ( { name: 'sgs/container', attributes: {}, innerBlocks: [], ref: 'r0' } ) );
		const nodes = [ { index: 0, name: 'sgs/container', parent: null, node: { draftRef: { tpl: 'Root/10#0' } }, children: [], targets: [] } ];
		return revealMarkWrites( { nodes, flat, refOf: ( n ) => n.ref, inventory, mdb, schema, reads } );
	};
	const unread = with_( { sources: [ '<div data-reveal="">x</div>' ], records: [] } );
	assert.equal( unread.writes.length, 0, 'markup alone plays nothing' );
	assert.match( unread.notes[ 0 ], /none of its scripts/ );
	assert.equal( with_( { sources: [ "root.querySelectorAll('[data-reveal]').forEach(el => io.observe(el));" ] } ).writes.length, 1, 'a selector reads it' );
	assert.equal( with_( { sources: [ 'if (el.hasAttribute("data-reveal")) show(el);' ] } ).writes.length, 1 );
	assert.equal( with_( { sources: [ '[data-reveal] { opacity: 0; }' ] } ).writes.length, 1, 'a stylesheet reads it' );
	assert.equal( with_( { sources: [], records: [ { element: { selector: '[data-reveal]' } } ] } ).writes.length, 1, 'a record names it' );
	assert.equal( markIsRead( 'scroll-reveal', { sources: [ 'el.dataset.scrollReveal' ] } ), true );
	assert.equal( markIsRead( 'reveal', { sources: [ "querySelectorAll('[data-reveal-image]')" ] } ), false, 'a longer name is another mark' );
} );

test( 'a behaviour a script finds by a marker plays only on a drawn element that carries it; a loop card reads its whole list', () => {
	const inv = { elements: [ { key: 'Root/481#0', data: { peek: 'a.jpg' } }, { key: 'Root/481#1' }, { key: 'Root/7#0' }, { key: 'Root/7#1', data: { mag: '' } } ] };
	assert.equal( drawnCarries( inv, 'Root/481#0', '[data-peek]' ), true );
	assert.equal( drawnCarries( inv, 'Root/481#1', '[data-peek]' ), false, 'the card with no photo' );
	assert.equal( drawnCarries( inv, 'Root/7#0', '[data-mag]', true ), true, 'a loop card: any copy of its list' );
	assert.equal( drawnCarries( inv, 'Root/900#0', '[data-peek]' ), true, 'an element the inventory does not hold is left as it was' );
	assert.equal( drawnCarries( null, 'Root/481#1', '[data-peek]' ), true );
} );

// The draft's own tween, as intake states it: a show() that eases a rise, delayed by the item's index, and the write that hides.
const tween = [
	{ id: 'J-01', status: 'active', mechanism: 'waapi', element: { selector: 'el' }, source: { function: 'show' }, callers: [ 'show', 'reveals' ], reveal: { axis: 'Y', px: 26 }, trigger: { type: 'scroll-into-view' }, properties: [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateY(26px)', to: 'none' } ], duration_ms: 460, delay_ms: 'i * 70', stagger: { ms: 70, cap_ms: 490, base_ms: 0 }, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', iterations: 1 },
	{ id: 'J-09', status: 'active', mechanism: 'js-style-write', element: { selector: '[data-reveal]' }, source: { function: 'reveals' }, trigger: { type: 'mount' }, properties: [ { property: 'opacity', from: null, to: '0' } ] },
];
const cells = ( parent, stem, count ) => Array.from( { length: count }, ( _, i ) => ( { key: `${ stem }#${ i }`, parentKey: parent, data: { reveal: '1' } } ) );
function drawn( specs, elements, records = tween ) {
	const flat = specs.map( ( s ) => ( { name: s.name, attributes: s.attributes || {}, innerBlocks: [] } ) );
	const nodes = specs.map( ( s, index ) => ( { index, name: s.name, parent: null, node: { draftRef: { tpl: s.tpl }, loopCell: s.cell ? { tpl: s.cell } : null }, children: [], targets: [] } ) );
	const reads = { sources: [ "q('[data-reveal]')" ], records };
	return { flat, ...revealMarkWrites( { nodes, flat, refOf: () => 'r', inventory: { elements }, mdb, schema, reads, itemsPart: ( b ) => itemsPartOf( db, b ) } ) };
}

test( 'MUST FAIL: marks on the items a block prints become its item entrance, the draft\'s rise and time, stepped over all of them', () => {
	const r = drawn( [ { name: 'sgs/card-grid', tpl: 'Root/20#0' } ], cells( 'Root/20#0', 'Root/21', 6 ) );
	const doc = r.flat[ 0 ].attributes.sgsMotion;
	const { values, trigger } = doc.elements.root.entrance.base;
	assert.equal( trigger, 'scroll' );
	assert.equal( values.from.translateY, 26 );
	assert.equal( values.duration, 460 );
	assert.deepEqual( doc.stagger, { apply: true, offset: 0, step: 70, cap: 490, order: 'flatten' } );
	assert.equal( r.writes.length, 1 );
} );

test( 'MUST FAIL: a marked card takes the draft\'s tween, late by its place among its marked siblings, up to the draft\'s cap', () => {
	const elements = cells( 'Root/30#0', 'Root/31', 10 );
	const r = drawn( [ { name: 'sgs/container', tpl: 'Root/40#0', cell: 'Root/31#3' }, { name: 'sgs/container', tpl: 'Root/31#9' }, { name: 'sgs/container', tpl: 'Root/31#0' } ], elements );
	const values = r.flat.map( ( n ) => n.attributes.sgsMotion.elements.root.entrance.base.values );
	assert.deepEqual( values.map( ( v ) => v.delay ?? 0 ), [ 210, 490, 0 ] );
	assert.equal( values[ 0 ].from.translateY, 26 );
	assert.equal( r.flat[ 0 ].attributes.sgsMotion.stagger, undefined );
} );

test( 'a block that prints no items takes nothing from its children\'s marks, and a child drawn as a block is not a printed item', () => {
	const plain = drawn( [ { name: 'sgs/container', tpl: 'Root/20#0' } ], cells( 'Root/20#0', 'Root/21', 3 ) );
	assert.deepEqual( plain.writes, [] );
	const asBlocks = drawn( [ { name: 'sgs/card-grid', tpl: 'Root/20#0' }, { name: 'sgs/container', tpl: 'Root/21#0' } ], cells( 'Root/20#0', 'Root/21', 1 ) );
	assert.equal( asBlocks.flat[ 0 ].attributes.sgsMotion, undefined );
} );

// A list's one card template (`eachRecord`) under its list block, as the shop's collection is built.
function listed( holder ) {
	const specs = [ { name: holder }, { name: 'woocommerce/product-template', parent: 0 }, { name: 'sgs/container', parent: 1 } ];
	const flat = specs.map( ( s, i ) => ( { name: s.name, attributes: {}, innerBlocks: [], ref: `r${ i }` } ) );
	const nodes = specs.map( ( s, index ) => ( { index, name: s.name, parent: s.parent ?? null, node: 2 === index ? { draftRef: { tpl: 'Root/31#0' }, eachRecord: true } : {}, children: [], targets: [] } ) );
	const reads = { sources: [ "q('[data-reveal]')" ], records: tween };
	return { flat, ...revealMarkWrites( { nodes, flat, refOf: ( n ) => n.ref, inventory: { elements: cells( 'Root/30#0', 'Root/31', 10 ) }, mdb, schema, reads } ) };
}

test( 'MUST FAIL: the step between one template\'s cards goes on the list block, and the card states no delay of its own', () => {
	const r = listed( 'woocommerce/product-collection' );
	assert.deepEqual( r.flat[ 0 ].attributes.sgsMotion, { v: 1, stagger: { offset: 0, step: 70, cap: 490, perRow: false } } );
	assert.equal( r.flat[ 2 ].attributes.sgsMotion.elements.root.entrance.base.values.delay, undefined );
	assert.deepEqual( r.writes.map( ( w ) => w.node ), [ 'r0', 'r2' ] );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'a list block that takes no stagger is reported, and nothing is written on it', () => {
	const r = listed( 'core/query' );
	assert.equal( r.flat[ 0 ].attributes.sgsMotion, undefined );
	assert.match( r.unmapped[ 0 ].reason, /no home/ );
} );

test( 'with no tween in the draft\'s code a marked block keeps the token preset, and printed items are reported', () => {
	const own = drawn( [ { name: 'sgs/container', tpl: 'Root/21#0' } ], cells( 'Root/20#0', 'Root/21', 1 ), [] );
	assert.equal( own.flat[ 0 ].attributes.sgsMotion.elements.root.entrance.base.preset, REVEAL_PRESET );
	const items = drawn( [ { name: 'sgs/card-grid', tpl: 'Root/20#0' } ], cells( 'Root/20#0', 'Root/21', 3 ), [] );
	assert.equal( items.flat[ 0 ].attributes.sgsMotion, undefined );
	assert.match( items.unmapped[ 0 ].reason, /no tween/ );
} );
