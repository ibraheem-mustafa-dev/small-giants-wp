// A draft element that carries a scroll-reveal mark gets the framework's token entrance on its block; an unmarked one gets
// none, and a block that already holds a root entrance keeps it (lib/fill-reveal-marks.mjs, FR-48-102).
import test from 'node:test';
import assert from 'node:assert/strict';
import { revealMarkWrites, isRevealed, markIsRead, drawnCarries, REVEAL_PRESET } from '../lib/fill-reveal-marks.mjs';
import { openDb } from '../lib/db.mjs';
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
