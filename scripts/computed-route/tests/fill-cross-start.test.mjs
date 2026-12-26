// A flex column stretching its items where the draft keeps one at its own width (lib/fill-cross-start.mjs). Real case: Mama's
// Contact cards (MM-092, 2026-12-09). Each card is a flex column (align-items normal) holding an icon disc (a 56px span), a
// title and a line of text. The disc's 56px went to the icon's shape (the disc is the icon's root and shape at once), so the
// icon's root kept an auto width, the card stretched it across the card and the root centred its shape (171px from each
// side at 1440). The hand-finished site starts the card's items (alignItems flex-start). Pure functions, real framework DB.
// Mutation list: tests/fill-cross-start.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crossStart, keepsAtStart, keepsAtTop, paintsNoBox, startsAtStart } from '../lib/fill-cross-start.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ] } );
const CARD = { display: 'flex', 'flex-direction': 'column', 'align-items': 'normal', 'flex-wrap': 'nowrap', width: '400px', 'border-left-width': '2px', 'border-right-width': '2px', 'padding-left': '22px', 'padding-right': '22px' };
const DISC = { display: 'flex', width: '56px', 'margin-left': '0px', 'border-left-width': '2px', 'border-right-width': '2px', 'padding-left': '0px', 'padding-right': '0px' };
const NO_BOX = { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'border-top-width': '0px', 'border-right-width': '0px', 'border-bottom-width': '0px', 'border-left-width': '0px', 'box-shadow': 'none', 'outline-style': 'none' };
const TEXT = { display: 'block', 'text-align': 'start', direction: 'ltr', width: '352px', 'margin-left': '0px', 'padding-left': '0px', 'padding-right': '0px', ...NO_BOX };
const SHAPE_WIDTH = { index: 1, prop: 'width', slot: '.sgs-icon__shape', readSlot: '', attr: 'shapeSize' };

// A card (node 0) holding an icon (node 1) and a title (node 2): the card's box is 400px at x 0, its line 352px at x 24. `turn`
// turns the card by a degree: each transformed box (`rect`) grows and moves by its own amount, the layout boxes stay.
function state( { card = {}, icon = {}, iconRect = { x: 24, w: 56 }, title = {}, titleRect = { x: 24, w: 352 }, titleSnap = {}, writes = [ SHAPE_WIDTH ], titleKids = false, look = { 'align-items': 'normal' }, centredAt = [], turn = 0 } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/icon', parent: 0, targets: [ { id: '1:', slot: '' } ] }, { index: 2, name: 'sgs/heading', parent: 0, targets: [ { id: '2:', slot: '' } ] }, ...( titleKids ? [ { index: 3, name: 'sgs/text', parent: 2, targets: [] } ] : [] ) ];
	const snap = ( styles, box, shift, extra = {} ) => ( { styles, layoutRect: { y: 0, h: 40, ...box }, rect: { y: 0, h: 40, ...box, x: box.x + shift * turn, w: box.w + ( turn ? 1 : 0 ) }, inFlow: true, img: null, textFrom: 'own', ...extra } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': { ...snap( { ...CARD, ...card }, { x: 0, w: 400 }, -0.5 ), rect: { x: -turn / 2, y: 0, w: 400 + turn, h: 200 } }, '1:': snap( { ...DISC, ...icon }, centredAt.includes( w ) ? { x: 172, w: 56 } : iconRect, 0.75, { textFrom: 'none' } ), '2:': snap( { ...TEXT, ...title }, titleRect, -0.25, titleSnap ) } ] ) );
	const cal = { block: 'sgs/container', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'flex', 'flex-direction': 'column', ...look } ] ) ) }, settings: { alignItems: setting( 'align-items' ) } };
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: { className: `cr-ref-t-${ n.index }` } } ) );
	return { nodes, flat, reads: { widths }, out: { writes: writes.map( ( w ) => ( { ...w } ) ), settled: [ { node: 'cr-ref-t-0', slot: '', property: 'align-items', reason: 'equal' } ], notes: [] }, calFor: () => cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, snaps: [] };
}
const run = ( opts ) => {
	const st = state( opts );
	return { written: crossStart( st, new Set( [ 0, 1, 2 ] ) ), card: st.flat[ 0 ].attributes, st };
};

test( 'MUST FAIL: a card column that would stretch an icon the draft keeps at its own width starts its items', () => {
	const r = run();
	assert.deepEqual( r.written, [ 'cr-ref-t-0' ] );
	assert.ok( r.card.alignItems && Object.values( r.card.alignItems ).every( ( v ) => /^(?:flex-)?start$/.test( v ) ), JSON.stringify( r.card.alignItems ) );
	assert.equal( r.st.out.settled.length, 0, 'the equal align-items row gives way to the write' );
	// A turned card: its transformed boxes grow and move, its layout boxes say where each child sits.
	assert.deepEqual( run( { turn: 4 } ).written, [ 'cr-ref-t-0' ] );
	assert.deepEqual( run( { turn: 4, title: { 'text-align': 'center' } } ).written, [], 'the turned title is still the stretched one' );
	// A right-to-left card starts its items at the right.
	assert.deepEqual( run( { card: { direction: 'rtl' }, iconRect: { x: 320, w: 56 } } ).written, [ 'cr-ref-t-0' ] );
	assert.deepEqual( run( { card: { direction: 'rtl' } } ).written, [], 'at the end of a right-to-left line' );
} );

test( 'MUST FAIL: the readers of a box and a text start', () => {
	assert.equal( paintsNoBox( NO_BOX ), true );
	assert.equal( paintsNoBox( { ...NO_BOX, 'background-color': 'rgb(255, 255, 255)' } ), false );
	assert.equal( paintsNoBox( { ...NO_BOX, 'border-bottom-width': '2px' } ), false );
	assert.equal( paintsNoBox( { ...NO_BOX, 'box-shadow': 'rgb(0, 0, 0) 0px 1px 2px 0px' } ), false );
	assert.equal( paintsNoBox( { ...NO_BOX, 'background-image': 'linear-gradient(red, blue)' } ), false );
	assert.equal( paintsNoBox( { ...NO_BOX, 'outline-style': 'solid' } ), false );
	assert.equal( paintsNoBox( {} ), false, 'unread styles are no evidence' );
	assert.equal( startsAtStart( { 'text-align': 'left' } ), true );
	assert.equal( startsAtStart( { 'text-align': 'right', direction: 'rtl' } ), true );
	assert.equal( startsAtStart( { 'text-align': 'center' } ), false );
	assert.equal( startsAtStart( { 'text-align': 'right' } ), false );
} );

test( 'negative controls: nothing kept narrow, a width the clone holds at the root, or an item off the start leaves the column', () => {
	assert.deepEqual( run( { writes: [] } ).written, [], 'the icon\'s width was never carried to a part' );
	assert.deepEqual( run( { writes: [ { ...SHAPE_WIDTH, slot: '' } ] } ).written, [], 'a root width holds the icon at its size' );
	assert.deepEqual( run( { iconRect: { x: 172, w: 56 } } ).written, [], 'the draft centres it' );
	assert.deepEqual( run( { icon: { 'align-self': 'center' } } ).written, [], 'its own alignment places it' );
	assert.deepEqual( run( { look: { 'align-items': 'flex-start' } } ).written, [], 'a block that starts its items already' );
	assert.deepEqual( run( { look: { 'align-items': 'start' } } ).written, [], 'either keyword' );
	assert.deepEqual( run( { centredAt: [ 375 ] } ).written, [], 'one width where the draft places it otherwise' );
} );

test( 'negative controls: the column itself and its stretched siblings must draw the same at the start', () => {
	for ( const card of [ { 'flex-direction': 'row' }, { 'align-items': 'center' }, { display: 'grid' }, { 'flex-wrap': 'wrap' } ] ) {
		assert.deepEqual( run( { card } ).written, [], JSON.stringify( card ) );
	}
	for ( const title of [ { 'text-align': 'center' }, { 'background-color': 'rgb(255, 0, 0)' }, { display: 'flex' }, { 'align-self': 'center' } ] ) {
		assert.deepEqual( run( { title } ).written, [], JSON.stringify( title ) );
	}
	assert.deepEqual( run( { titleKids: true } ).written, [], 'a sibling holding blocks of its own' );
	assert.deepEqual( run( { titleSnap: { img: { src: 'a.png' } } } ).written, [], 'an image' );
	assert.deepEqual( run( { titleSnap: { textFrom: 'nested' } } ).written, [], 'text of a nested block' );
	assert.deepEqual( run( { titleSnap: { missing: true } } ).written, [], 'a sibling the draft did not read' );
	assert.equal( keepsAtStart( state( { title: { 'text-align': 'center' }, titleRect: { x: 24, w: 120 } } ), state().nodes[ 0 ], 1440 ), true, 'a sibling narrower than the line keeps its place' );
} );

// A recipe row (Mama's home, 2026-12-26): a grid holding a 32px tick (an icon whose height went to its shape) beside a taller
// block of text. The row stretched the icon's root, which centred the tick 22px low.
function row( { self = {}, tick = {}, tickBox = { y: 0, h: 32 }, words = {}, wordsBox = { y: 0, h: 76 }, writes = [ { index: 1, prop: 'height', slot: '.sgs-icon__shape', readSlot: '', attr: 'shapeSize' } ], wordsSnap = {} } = {} ) {
	const st = state( { writes } );
	const GRID = { display: 'grid', 'align-items': 'normal', 'border-top-width': '0px', 'border-bottom-width': '0px', 'padding-top': '0px', 'padding-bottom': '0px' };
	const snap = ( styles, box, x, w ) => ( { styles, layoutRect: { x, w, ...box }, inFlow: true, img: null, textFrom: 'own' } );
	st.reads.widths = Object.fromEntries( THREE.map( ( at ) => [ at, {
		'0:': snap( { ...GRID, ...self }, { y: 0, h: 76 }, 0, 400 ),
		'1:': snap( { ...NO_BOX, display: 'flex', 'background-color': 'rgb(250, 220, 0)', ...tick }, tickBox, 0, 36 ),
		'2:': { ...snap( { ...NO_BOX, display: 'block', ...words }, wordsBox, 52, 348 ), textFrom: 'nested', ...wordsSnap },
	} ] ) );
	return { written: crossStart( st, new Set( [ 0 ] ) ), card: st.flat[ 0 ].attributes, st };
}

test( 'MUST FAIL: a row that would stretch a fixed-height item the draft keeps at its top starts its items', () => {
	const r = row();
	assert.deepEqual( r.written, [ 'cr-ref-t-0' ] );
	assert.ok( Object.values( r.card.alignItems ).every( ( v ) => /^(?:flex-)?start$/.test( v ) ), JSON.stringify( r.card.alignItems ) );
	assert.deepEqual( row( { self: { display: 'flex', 'flex-direction': 'row' } } ).written, [ 'cr-ref-t-0' ], 'a flex row the same' );
	assert.deepEqual( row( { words: { display: 'flex', 'flex-direction': 'column' } } ).written, [ 'cr-ref-t-0' ], 'a column of text laid from the top' );
} );

test( 'opposite: a row keeps its stretch where a sibling would look different, or nothing fixed-height needs it', () => {
	for ( const [ note, opts ] of [
		[ 'a card that draws a box', { words: { 'background-color': 'rgb(255, 255, 255)' } } ],
		[ 'a card with a border', { words: { 'border-top-width': '2px' } } ],
		[ 'content centred in the stretched height', { words: { display: 'flex', 'flex-direction': 'column', 'justify-content': 'center' } } ],
		[ 'a nested row, whose own items would shrink', { words: { display: 'flex', 'flex-direction': 'row' } } ],
		[ 'an image sibling', { wordsSnap: { img: { src: 'a.png' } } } ],
		[ 'the tick centred by the draft', { tickBox: { y: 22, h: 32 } } ],
		[ 'the tick as tall as the row', { tickBox: { y: 0, h: 76 } } ],
		[ 'no height carried to a part', { writes: [] } ],
		[ 'a row already centring', { self: { 'align-items': 'center' } } ],
		[ 'a flex column', { self: { display: 'flex', 'flex-direction': 'column' } } ],
	] ) {
		assert.deepEqual( row( opts ).written, [], note );
	}
	assert.equal( keepsAtTop( row().st, { index: 0, targets: [ { id: '9:', slot: '' } ] }, 1440 ), false, 'an unread row is no evidence' );
} );
