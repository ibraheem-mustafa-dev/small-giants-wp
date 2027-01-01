// lib/fill-state-reach.mjs::keepsThroughHost: a small label inside a card states its colour in the draft and keeps it while the card's
// other words take the hover colour. At rest the label looks as the card does, so nothing was saved on it and the card's hover colour
// reached it. Synthetic reads in readDraft's shape. Mutation list: tests/fill-keeps-through-host.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepsThroughHost } from '../lib/fill-state-reach.mjs';

const INK = 'rgb(20, 20, 20)';
const ACCENT = 'rgb(111, 97, 82)';
const nodes = [
	{ index: 0, parent: null, targets: [ { id: 'card', slot: '' } ] },
	{ index: 1, parent: 0, targets: [ { id: 'label', slot: '' } ] },
];
const hover = ( prop, v ) => [ { states: [ 'hover' ], declared: { [ prop ]: v }, rendered: { [ prop ]: v } } ];
const reads = ( { stated = '#141414', card = ACCENT, own = null, el = '0.1.0', prop = 'color' } = {} ) => ( {
	declared: { 1440: { label: stated ? { [ prop ]: stated } : {} } },
	widths: { 1440: { card: { el: '0.1', styles: { [ prop ]: INK } }, label: { el, styles: { [ prop ]: INK } } } },
	states: { 1440: { looks: { card: card ? hover( prop, card ) : [], label: own ? hover( prop, own ) : [] } } },
} );
const kept = ( r, prop = 'color' ) => keepsThroughHost( { reads: reads( { ...r, prop } ), nodes, rec: nodes[ 1 ], target: nodes[ 1 ].targets[ 0 ], prop } );

test( 'MUST FAIL: a label that states its colour keeps it while the card round it changes on hover', () => {
	assert.equal( kept( {} ), true );
} );

test( 'negative controls: words that state no colour follow the card, as does a card that changes nothing', () => {
	assert.equal( kept( { stated: null } ), false );
	assert.equal( kept( { stated: 'inherit' } ), false );
	assert.equal( kept( { card: null } ), false );
	assert.equal( kept( { card: INK } ), false );
} );

test( 'negative controls: a label with a hover look of its own, one outside the card, and a property that is not inherited', () => {
	assert.equal( kept( { own: ACCENT } ), false );
	assert.equal( kept( { el: '0.2' } ), false );
	assert.equal( kept( {}, 'background-color' ), false );
} );
