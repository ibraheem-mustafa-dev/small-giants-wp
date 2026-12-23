// A list holds one text hover colour for all its items, read at the first. An item whose draft hover shows another colour (or
// keeps its resting colour where the list's changes it) holds its own (lib/fill-item-hover.mjs, Spec 48 FR-48-82, Spec 02
// FR-2-53). The item key is found in the framework DB, never by name. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { foldItemTexts, itemHoverWrites, textHoverKeys } from '../lib/fill-item-hover.mjs';
import { skeletonNodes, skeletonProblems, cleanTree } from '../lib/fill-skeleton.mjs';

const db = openDb();
const rgb = ( r, g, b ) => ( { r, g, b, a: 1 } );
const snapshot = { palette: [ { slug: 'success', colour: rgb( 27, 127, 67 ) }, { slug: 'acc-ink', colour: rgb( 122, 75, 18 ) }, { slug: 'text-2', colour: rgb( 90, 86, 80 ) }, { slug: 'ink', colour: rgb( 20, 20, 20 ) } ] };
const GREEN = 'rgb(27, 127, 67)';
const BROWN = 'rgb(122, 75, 18)';
const GREY = 'rgb(90, 86, 80)';
const INK = 'rgb(20, 20, 20)';

// One list of `seen` = [ [ resting colour, hover colour | null ] ] per item, run through the fold and the writer.
function run( seen, attrs = {}, { items = seen.map( ( _, i ) => ( { text: `item ${ i + 1 }` } ) ), snap = snapshot, block = 'sgs/icon-list', widths = [ 1440 ] } = {} ) {
	const skeleton = [ { name: block, attributes: {}, draftRef: { tpl: 'Root/1#0' }, draftItemTexts: Object.fromEntries( seen.map( ( _, i ) => [ i + 1, { tpl: `Root/${ i + 2 }#0` } ] ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const reads = { widths: {}, declared: {}, states: {}, sweep: {} };
	for ( const w of widths ) {
		reads.widths[ w ] = {};
		reads.states[ w ] = { looks: {} };
		seen.forEach( ( [ rest, hover ], i ) => {
			const id = `0:>item-text:${ i + 1 }`;
			reads.widths[ w ][ id ] = null === rest ? { missing: true } : { styles: { color: rest } };
			hover && ( reads.states[ w ].looks[ id ] = [ { states: [ 'hover' ], declared: { color: hover }, rendered: { color: hover }, read: 'entered' } ] );
		} );
	}
	const lines = foldItemTexts( reads, nodes );
	const flat = [ { name: block, attributes: { items: structuredClone( items ), ...attrs }, ref: 'n0' } ];
	const r = itemHoverWrites( { nodes, flat, refOf: ( n ) => n.ref, db, snapshot: snap } );
	return { r, lines, reads, nodes, got: flat[ 0 ].attributes.items.map( ( i ) => i.textColourHover ?? null ) };
}
const LIST = { textColourHover: 'acc-ink' };

test( 'MUST FAIL: a link the draft keeps green on hover holds green, beside items that take the list\'s hover', () => {
	const { r, got } = run( [ [ INK, BROWN ], [ INK, BROWN ], [ GREEN, null ] ], LIST );
	assert.deepEqual( got, [ null, null, 'success' ] );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.how, w.state ] ), [ [ 'items', 'content', 'hover' ] ] );
} );

test( 'MUST FAIL: an item whose draft hover is its own resting colour, where the list\'s hover differs, holds it (the footer address)', () => {
	assert.deepEqual( run( [ [ INK, BROWN ], [ GREY, null ] ], LIST ).got, [ null, 'text-2' ] );
} );

test( 'MUST FAIL: with no list hover colour, only the item the draft changes on hover holds one (invented: the third link alone lights up)', () => {
	assert.deepEqual( run( [ [ INK, null ], [ GREEN, null ], [ INK, 'rgb(1, 2, 3)' ] ] ).got, [ null, null, '#010203' ] );
} );

test( 'negative control: items that take the list\'s hover colour hold nothing, whatever their resting colour', () => {
	const { r, got } = run( [ [ INK, BROWN ], [ GREEN, BROWN ], [ GREY, BROWN ] ], LIST );
	assert.deepEqual( got, [ null, null, null ] );
	assert.equal( r.writes.length, 0 );
	assert.equal( run( [ [ INK, null ], [ GREEN, null ] ] ).r.writes.length, 0, 'a list with no hover at all' );
} );

test( 'a list hover gradient never stands for an item\'s solid hover colour', () => {
	assert.deepEqual( run( [ [ INK, null ] ], { textColourHoverGradient: 'linear-gradient(90deg,#111,#222)' } ).got, [ 'ink' ] );
} );

test( 'a list hover value no palette resolves is compared as written, so every item holds its own', () => {
	assert.deepEqual( run( [ [ INK, null ] ], { textColourHover: 'currentColor' } ).got, [ 'ink' ] );
} );

test( 'MUST FAIL: the colours come from the widest width the item is drawn at', () => {
	assert.deepEqual( run( [ [ GREEN, null ] ], LIST, { widths: [ 375 ] } ).got, [ 'success' ] );
} );

test( 'negative control: an item drawn nowhere, a transparent hover and a rewritten list are left alone', () => {
	assert.deepEqual( run( [ [ null, null ] ], LIST ).got, [ null ] );
	const clear = run( [ [ INK, 'rgba(0, 0, 0, 0)' ] ], LIST );
	assert.deepEqual( clear.got, [ null ] );
	assert.equal( clear.r.unmapped.length, 1 );
	assert.equal( run( [ [ GREEN, null ] ], LIST, { items: [ { text: 'a' }, { text: 'b' } ] } ).r.writes.length, 0 );
} );

test( 'MUST FAIL: the item targets are read, taken off the reads and the node, and never written to the built tree', () => {
	const { lines, reads, nodes } = run( [ [ GREEN, BROWN ] ], LIST );
	assert.equal( lines.length, 1 );
	assert.deepEqual( nodes[ 0 ].targets.map( ( t ) => t.id ), [ '0:' ] );
	assert.deepEqual( [ Object.keys( reads.widths[ 1440 ] ), Object.keys( reads.states[ 1440 ].looks ) ], [ [], [] ] );
	const tree = [ { name: 'sgs/icon-list', attributes: {}, draftRef: { tpl: 'Root/1#0' }, draftItemTexts: { 1: { tpl: 'Root/2#0' } } } ];
	assert.deepEqual( skeletonProblems( tree ), [] );
	assert.equal( Object.hasOwn( cleanTree( tree )[ 0 ], 'draftItemTexts' ), false );
	assert.equal( skeletonProblems( [ { name: 'sgs/icon-list', attributes: {}, draftItemTexts: { 1: { tpl: 'Root/2#0' } } } ] ).length, 1 );
} );

// The class of the fault: a block whose items hold a resting text colour, and which paints a hover colour for that same
// text block-wide, must let an item hold its own hover colour, or an item that differs on hover takes the block's.
test( 'every block whose items hold a text colour beside a block-wide hover one holds a per-item hover colour', () => {
	const rest = db.prepare( "SELECT block_slug, array_attr, field_key FROM array_item_schema WHERE role = 'colour-text'" ).all();
	const missing = rest.filter( ( r ) => db.prepare( "SELECT 1 AS found FROM block_attributes WHERE block_slug = ? AND attr_name = ? AND css_state = 'hover'" ).get( r.block_slug, `${ r.field_key }Hover` ) && ! rest.some( ( h ) => h.block_slug === r.block_slug && h.array_attr === r.array_attr && h.field_key === `${ r.field_key }Hover` ) );
	assert.deepEqual( missing.map( ( r ) => ( { ...r } ) ), [] );
	assert.deepEqual( textHoverKeys( db, 'sgs/icon-list' ), [ { attr: 'items', key: 'textColourHover', gradient: 'textColourHoverGradient' } ] );
} );
