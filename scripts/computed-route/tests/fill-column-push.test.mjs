// A part inside a block that the draft pushes along its column with automatic space on one side keeps that push, written as
// `auto` on the box of ours that sits directly in a column and stands for that part (lib/fill-auto-centre.mjs::columnPushes).
// The records are those of a real product card (the draft puts `margin-top: auto` on the box the tool pairs with the price
// group, which sits in the price row, which sits in the card's body column) and of a real card grid with a caption over its
// picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { columnPushes, pushedWidths } from '../lib/fill-auto-centre.mjs';

const fx = JSON.parse( fs.readFileSync( new URL( './fixtures/column-push-records.json', import.meta.url ), 'utf8' ) );
const BODY = '.sgs-product-card__body';
const ROW = `${ BODY } > .sgs-product-card__price-row`;
const GROUP = `${ ROW } > .sgs-product-card__price-group`;
const NODE = fx.settled[ 0 ].node;

const pushes = ( { elements = fx.elements, targets = fx.targets, settled = fx.settled, unmapped = fx.unmapped } = {} ) => columnPushes( {
	nodes: [ { index: 0, name: 'sgs/product-card', targets } ],
	flat: [ { ref: NODE } ],
	refOf: ( n ) => n.ref,
	settled,
	unmapped,
	calFor: () => ( { elements } ),
} );
// The push as Fill marks it, on the part the row names.
const marked = ( slot, property = 'margin-top', widths = [ 375, 768, 1440 ] ) => [ { ...fx.settled[ 0 ], slot, property, pushed: widths } ];
const written = ( r ) => r.layouts.flatMap( ( l ) => l.rules );

test( 'only a part with automatic space on one side is marked as pushed', () => {
	const declared = ( both ) => ( w, p ) => ( both && 'margin-bottom' === p ? 'auto' : undefined );
	assert.deepEqual( pushedWidths( { slot: GROUP, prop: 'margin-top', used: [ '768', '1440' ], declared: declared( false ) } ), [ 768, 1440 ] );
	assert.deepEqual( pushedWidths( { slot: GROUP, prop: 'margin-top', used: [ '768' ], declared: declared( true ) } ), [], 'both sides centre' );
	assert.deepEqual( pushedWidths( { slot: '', prop: 'margin-top', used: [ '768' ], declared: declared( false ) } ), [], 'the root is the margin setting' );
	assert.deepEqual( pushedWidths( { slot: GROUP, prop: 'margin-left', used: [ '768' ], declared: declared( false ) } ), [], 'a side margin' );
} );

test( 'the price row takes the push, not the price group the draft box is paired with', () => {
	const r = pushes( { settled: marked( GROUP ) } );
	assert.deepEqual( written( r ), [ { sel: ROW, css: { 375: { 'margin-top': 'auto' }, 768: { 'margin-top': 'auto' }, 1440: { 'margin-top': 'auto' } } } ] );
	assert.deepEqual( r.layouts[ 0 ].only, [ 0 ], 'only the card that was read' );
	assert.equal( r.unmapped.length, fx.unmapped.length, 'the other rows are written as before' );
} );

test( 'a part already directly in the column takes its own push', () => {
	const slot = `${ BODY } > .sgs-product-card__description`;
	assert.deepEqual( written( pushes( { settled: marked( slot, 'margin-bottom', [ 1440 ] ) } ) ), [ { sel: slot, css: { 1440: { 'margin-bottom': 'auto' } } } ] );
} );

test( 'nothing is written or held back where the draft pushes nothing', () => {
	const r = pushes( { settled: fx.settled.map( ( { pushed, ...row } ) => row ) } );
	assert.deepEqual( r.layouts, [] );
	assert.deepEqual( r.unmapped, fx.unmapped );
	assert.deepEqual( r.answered, [] );
} );

test( 'a card nobody built, laid out in a row: no box takes the push, so the column keeps its own stretch', () => {
	const row = { display: 'flex', 'flex-direction': 'row' };
	const column = { display: 'flex', 'flex-direction': 'column' };
	const at = ( paint ) => ( { 375: paint, 768: paint, 1440: paint } );
	const elements = { '': at( row ), '.meta': at( row ), '.text': at( column ) };
	const unmapped = [
		{ node: NODE, block: 'x/y', slot: '.text > .blurb', property: 'flex-grow', value: '0', widths: [ 768, 1440 ] },
		{ node: NODE, block: 'x/y', slot: '.text > .blurb', property: 'flex-basis', value: 'auto', widths: [ 768, 1440 ] },
		{ node: NODE, block: 'x/y', slot: '.text > .blurb', property: 'flex-grow', value: '2', widths: [ 768 ] },
		{ node: NODE, block: 'x/y', slot: '.meta > .pill', property: 'flex-grow', value: '0', widths: [ 768 ] },
	];
	const r = pushes( { elements, targets: [], unmapped, settled: marked( '.meta > .pill' ) } );
	assert.deepEqual( r.layouts, [] );
	assert.deepEqual( r.answered.map( ( a ) => [ a.slot, a.property, a.widths ] ), [ [ '.text > .blurb', 'flex-grow', [ 768, 1440 ] ], [ '.text > .blurb', 'flex-basis', [ 768, 1440 ] ] ] );
	assert.deepEqual( r.unmapped.map( ( u ) => [ u.slot, u.value ] ), [ [ '.text > .blurb', '2' ], [ '.meta > .pill', '0' ] ], 'a growth of its own and a row part are written as before' );
	assert.equal( r.notes.length, 1 );
} );

test( 'the box that takes the push follows the layout at each width', () => {
	const elements = structuredClone( fx.elements );
	elements[ ROW ][ '375' ] = { ...elements[ ROW ][ '375' ], 'flex-direction': 'column' };
	assert.deepEqual( written( pushes( { elements, settled: marked( GROUP ) } ) ), [
		{ sel: GROUP, css: { 375: { 'margin-top': 'auto' } } },
		{ sel: ROW, css: { 768: { 'margin-top': 'auto' }, 1440: { 'margin-top': 'auto' } } },
	] );
} );

test( 'a caption pushed down its picture moves nothing: the box round it holds other things the draft draws', () => {
	const item = '.sgs-card-grid__item:nth-of-type(1)';
	const caption = `${ item } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay`;
	const r = pushes( { elements: fx.grid.elements, targets: fx.grid.targets, settled: marked( caption ), unmapped: [] } );
	assert.deepEqual( r.layouts, [] );
	assert.equal( r.notes.length, 1 );
} );

test( 'a panel nobody built: one line of it is pushed, and the panel that holds the rest keeps its place', () => {
	const column = { display: 'flex', 'flex-direction': 'column' };
	const at = ( paint ) => ( { 375: paint, 768: paint, 1440: paint } );
	const elements = { '': at( column ), '.panel': at( { display: 'block' } ) };
	const targets = [ { slot: '.panel > .note', finder: { tpl: 'Root/1#0' } }, { slot: '.panel > .questions', finder: { tpl: 'Root/2#0' } } ];
	assert.deepEqual( written( pushes( { elements, targets, settled: marked( '.panel > .note' ) } ) ), [] );
	assert.deepEqual( written( pushes( { elements, targets: targets.slice( 0, 1 ), settled: marked( '.panel > .note', 'margin-top', [ 768 ] ) } ) ), [ { sel: '.panel', css: { 768: { 'margin-top': 'auto' } } } ], 'a box holding only the part stands for it' );
} );
