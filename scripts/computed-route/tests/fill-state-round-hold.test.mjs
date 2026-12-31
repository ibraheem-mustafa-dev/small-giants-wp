// Words a block round them recolours (Spec 48 FR-48-81). A card's hover turns its words gold; the heading inside states no colour of
// its own and its block changes its colour on hover by itself. A hover hold on the heading would keep those words still while the
// card's turn gold, so none is written; a heading that states its colour, or stands outside the card, is held. Against the real
// framework DB and planted calibrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const INK = 'rgb(20, 20, 20)';
const GOLD = 'rgb(216, 202, 80)';
const rgb = ( r, g, b ) => ( { r, g, b, a: 1 } );
const snapshot = { palette: [ { slug: 'ink', colour: rgb( 20, 20, 20 ) }, { slug: 'gold', colour: rgb( 216, 202, 80 ) } ], spacing: [], fontSizes: [] };
const every = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const setting = ( extra = {} ) => ( { slot: '', slots: [ '' ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
// The card's block changes nothing by itself; the heading's changes its words on hover by itself.
const CALS = {
	'sgs/container': { elements: { '': {} }, settings: { textColour: setting(), textColourHover: setting( { state: 'hover' } ) } },
	'sgs/heading': { elements: { '': {} }, settings: { textColour: setting(), textColourHover: setting( { state: 'hover', effects: [ '|color' ], look: { '': { color: every( 'rgb(0, 0, 0)' ) } } } ) } },
};
const run = ( { cardHover = GOLD, stated = false, titleAt = '1.0' } = {} ) => {
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, {
			card: { el: '1', tag: 'div', styles: { color: INK } },
			title: { el: titleAt, tag: 'h3', text: 'Delivery', styles: { color: INK } },
		} ] ) ),
		declared: every( { card: { color: INK }, title: stated ? { color: INK } : {} } ),
		states: every( { looks: { card: [ { states: [ 'hover' ], declared: { color: cardHover }, rendered: { color: cardHover } } ] } } ),
	};
	const heading = { name: 'sgs/heading', attributes: { className: 'cr-ref-x-1' }, innerBlocks: [] };
	const tree = [ { name: 'sgs/container', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [ heading ] } ];
	const nodes = [ { index: 0, name: 'sgs/container', targets: [ { id: 'card', slot: '' } ] }, { index: 1, name: 'sgs/heading', targets: [ { id: 'title', slot: '' } ] } ];
	const out = fillStates( { tree, nodes, reads, calFor: ( name ) => CALS[ name ], db, snapshot } );
	return { card: tree[ 0 ].attributes, title: heading.attributes, held: out.held };
};

test( 'MUST FAIL: words the card turns gold take no hover hold on the heading inside it', () => {
	const r = run();
	assert.equal( r.card.textColourHover, 'gold' );
	assert.equal( r.title.textColourHover, undefined );
	assert.ok( r.held.some( ( h ) => 'color' === h.prop && /follows sgs\/container round this block/.test( h.reason ) ) );
} );

test( 'negative control: a heading that states its own colour keeps it, held', () => {
	assert.equal( run( { stated: true } ).title.textColourHover, 'ink' );
} );

test( 'negative control: a card whose hover leaves the words alone leaves the hold', () => {
	assert.equal( run( { cardHover: INK } ).title.textColourHover, 'ink' );
} );

test( 'negative control: a heading beside the card, not inside it, is held', () => {
	assert.equal( run( { titleAt: '2' } ).title.textColourHover, 'ink' );
} );
