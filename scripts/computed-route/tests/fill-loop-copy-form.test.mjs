// A part of a replacing way of drawing (lib/fill-loop-copy.mjs::drawsEveryCopy): the drawer menu's disclosure row (`parentRowAction:
// toggle`) is drawn by the look at one position, as the sample menu holds one such row, but the block prints it on every row the node
// draws in that form. A residual rule for a part of that form, where the draft draws every copy alike, is written on the part's class
// (the number's `min-width` on `.accordion-summary > .ornament` of every disclosure row); a node in no replacing state, or a part its
// state does not draw, keeps the one-copy refusal. Mutation list: tests/fill-loop-copy-form.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyClassSlot, drawsEveryCopy } from '../lib/fill-loop-copy.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/ticker', title: 'Ticker', category: 'sgs', type: 'dynamic' } ], block_attributes: [] } ) );
test.after( () => db.close() ); // no test queries it, so tools/temp-cleanup.mjs cannot see it to close it before removing its folder
const FORM = '.x__item:nth-of-type(3) > .x__row > .x__sum > .x__num';
const LINK = '.x__item:nth-of-type(1) > .x__link > .x__num';
const view = ( over = {} ) => ( { elements: { [ FORM ]: {} }, settings: {}, paintState: 'toggle', paintStates: { toggle: { replaces: true } }, ...over } );
const rec = { name: 'sgs/ticker' };
const target = { slot: FORM, finder: { tpl: 'Root/10#0' } };
const facts = ( same = true ) => ( { elements: { 'Page/10': {
	template: { membership: { scFor: [ { key: 'Page/9', list: '{{ items }}', as: 't' } ] }, holes: [ { id: 'style:padding#1', where: 'style:padding' } ] },
	logic: { holes: { 'style:padding#1': {
		375: { v: same ? [ { t: 'string', v: '0 20px' } ] : [ { t: 'string', v: '0 20px' }, { t: 'string', v: '0 4px' } ], n: 3, loop: true },
		768: { v: [ { t: 'string', v: '0' } ], n: 3, loop: true }, 1440: { v: [ { t: 'string', v: '0' } ], n: 3, loop: true },
	} } },
} } } );
const ask = ( cal, over = {} ) => copyClassSlot( { slot: FORM, target, prop: 'padding-right', rec, cal, db, facts: facts(), rootComponent: 'Page', paint: 'part', ...over } );
const CLASS = '.x__item > .x__row > .x__sum > .x__num';

test( 'MUST FAIL: a part of the node\'s replacing form, drawn at one position, is a part every row of that form draws', () => {
	assert.equal( drawsEveryCopy( view(), FORM ), true );
	assert.equal( ask( view() ), CLASS, 'the residual rule lands on the part\'s class' );
} );

test( 'negative controls: no replacing state, a state that only lays over the default, a part the state does not draw, and copies that differ keep the one-copy path', () => {
	assert.equal( drawsEveryCopy( view( { paintState: undefined } ), FORM ), false, 'the node matches no paint state' );
	assert.equal( ask( view( { paintState: undefined } ) ), FORM );
	assert.equal( drawsEveryCopy( view( { paintStates: { toggle: { replaces: false } } } ), FORM ), false, 'a state that lays its parts over the default replaces nothing' );
	assert.equal( drawsEveryCopy( view( { elements: { [ LINK ]: {} }, settings: { numGap: { slot: FORM, slots: [ FORM ] } } } ), FORM ), false, 'a setting lists the part, but the state does not draw it' );
	assert.equal( ask( view(), { facts: facts( false ) } ), FORM, 'the draft\'s rows read different values' );
	assert.equal( ask( view(), { facts: null } ), FORM, 'nothing proves the loop' );
} );

test( 'a part drawn at more than one position is still every copy (unchanged)', () => {
	const two = { elements: { [ FORM ]: {}, [ FORM.replace( '(3)', '(5)' ) ]: {} }, settings: {} };
	assert.equal( drawsEveryCopy( two, FORM ), true );
} );
