// A part the draft draws beside its block's own element, not inside it (N43, Indus about counters): a counter's label sits next to its
// number, and the client's decision absorbed the label into the counter, whose own draft element is the number. The general pairing
// (lib/skeleton-part-pairing.mjs) walked only the subtree of the block's own element, so the label was never offered to any part and no
// setting of the label part was read from the draft. `beside` names those elements: the pairing takes them as children of the host.
// Tests marked MUST FAIL fail on the code before the change (skeleton-part-beside.mutations.json kills each rule).
import test from 'node:test';
import assert from 'node:assert/strict';
import { besideHost, pairAbsorbed } from '../lib/skeleton-part-pairing.mjs';
import { contentParts } from '../lib/skeleton-part-content.mjs';

const at = ( tag, extra = {} ) => ( { 1440: { _tag: tag, _position: 'static', display: 'block', 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-width': '0px', ...extra } } );
const el = ( key, tag, kidList = [], extra = {} ) => ( { key, tag, kids: kidList, visible: { 1440: true }, box: { 1440: { w: extra.w ?? 100, h: extra.h ?? 40 } }, position: { 1440: 'static' }, words: extra.words ?? '', attrs: {} } );
const kids = ( e ) => e.kids;
const finder = ( e ) => ( { tpl: e.key } );

// A stat block: the number and the label are two words parts of one block.
const STAT = {
	elements: { '': at( 'div' ), '.stat__number': at( 'span' ), '.stat__label': at( 'span' ) },
	parts: { '.stat__number': { words: '0' }, '.stat__label': { words: 'Label' } },
	settings: { numberColour: { slot: '.stat__number', property: 'color' }, labelColour: { slot: '.stat__label', property: 'color' } },
	text: {},
};
const attributes = { number: 1962, label: 'Family-run since' };
const number = () => el( 'Root/2#0', 'div', [], { words: '1962' } );
const label = () => el( 'Root/3#0', 'div', [], { words: 'Family-run since' } );
const pair = ( host, absorbed, extra = {} ) => pairAbsorbed( { host, absorbed: absorbed.map( ( element ) => ( { element, looks: null } ) ), kids, calibration: STAT, finder, attributes, fieldOf: () => 'l', ...extra } );

test( 'besideHost lists the elements outside the host\'s subtree, and never the host or what lies inside it', () => {
	const inner = el( 'Root/5#0', 'span' );
	const host = el( 'Root/2#0', 'div', [ el( 'Root/4#0', 'div', [ inner ] ) ] );
	const sibling = label();
	assert.deepEqual( besideHost( host, [ inner, sibling, host ], kids ).map( ( e ) => e.key ), [ 'Root/3#0' ] );
	// An element round the host (a tile round the card) is its wrapper, not a part beside it.
	const wrapper = el( 'Root/1#0', 'div', [ host, sibling ] );
	assert.deepEqual( besideHost( host, [ wrapper, sibling ], kids ).map( ( e ) => e.key ), [ 'Root/3#0' ] );
	// Negative control: everything inside the host, or no host, is beside nothing.
	assert.deepEqual( besideHost( host, [ inner ], kids ), [] );
	assert.deepEqual( besideHost( null, [ sibling ], kids ), [] );
} );

test( 'MUST FAIL: the label drawn beside the number is read at the label part when the pairing is told it is beside the host', () => {
	const host = number();
	const sibling = label();
	const made = pair( host, [ sibling ], { beside: besideHost( host, [ sibling ], kids ) } );
	assert.deepEqual( made.slots, { '.stat__label': { tpl: 'Root/3#0' } } );
	assert.deepEqual( made.paired.map( ( p ) => p.part ), [ '.stat__label' ] );
	assert.deepEqual( made.unmatched, [] );
} );

test( 'a label beside the host that is not named as beside it is left unmatched, as before (negative control: the host\'s subtree alone is walked)', () => {
	const host = number();
	const made = pair( host, [ label() ] );
	assert.deepEqual( made.slots, {} );
	assert.equal( made.unmatched.length, 1 );
} );

test( 'an element inside the host pairs the same with or without beside (negative control: beside adds nothing for it)', () => {
	const inside = label();
	const host = el( 'Root/2#0', 'div', [ inside ] );
	const plain = pair( host, [ inside ] );
	const told = pair( host, [ inside ], { beside: besideHost( host, [ inside ], kids ) } );
	assert.deepEqual( told.slots, plain.slots );
	assert.deepEqual( plain.slots, { '.stat__label': { tpl: 'Root/3#0' } } );
} );

test( 'MUST FAIL: an element beside the host whose words are no setting\'s value is paired by no part, whatever its shape (a filter bar before a grid is no part of the block)', () => {
	const host = number();
	const stray = el( 'Root/3#0', 'div', [], { words: 'Since forever' } );
	const made = pair( host, [ stray ], { beside: besideHost( host, [ stray ], kids ) } );
	assert.deepEqual( made.slots, {} );
	assert.deepEqual( made.unmatched.map( ( u ) => u.key ), [ 'Root/3#0' ] );
	// What it holds inside is no part either, though that element's words are the setting's value.
	const inner = el( 'Root/5#0', 'span', [], { words: 'Since forever' } );
	const bar = el( 'Root/4#0', 'div', [ inner ] );
	assert.deepEqual( pair( host, [ bar, inner ], { beside: [ bar ] } ).slots, {} );
	// Negative control: the same words as the label setting's value are its part.
	const said = el( 'Root/3#0', 'div', [], { words: 'Family-run since' } );
	assert.deepEqual( Object.keys( pair( host, [ said ], { beside: [ said ] } ).slots ), [ '.stat__label' ] );
} );

test( 'an element named beside the host that is not absorbed into the block is read at no part (negative control: beside only widens where the absorbed elements are looked for)', () => {
	const host = number();
	const stranger = label();
	const made = pair( host, [], { beside: [ stranger ] } );
	assert.deepEqual( made.slots, {} );
	assert.deepEqual( made.paired, [] );
} );

test( 'MUST FAIL: the part named by an element\'s own name takes the element whose words are that setting\'s value, though its field is no part\'s', () => {
	const parts = [ { id: '.stat__number', name: 'number' }, { id: '.stat__label', name: 'label' } ];
	const els = [ { id: 'Root/3', field: 'l', words: 'Family-run since' } ];
	const said = contentParts( { parts, els, attributes } );
	assert.deepEqual( [ ...said.parts.get( 'Root/3' ) ], [ '.stat__label' ] );
	// Negative control: words that are not the setting's value choose nothing; a number setting is not words.
	assert.equal( contentParts( { parts, els: [ { id: 'Root/3', field: 'l', words: 'Other' } ], attributes } ).parts.size, 0 );
	assert.equal( contentParts( { parts, els: [ { id: 'Root/3', field: 'l', words: '1962' } ], attributes } ).parts.size, 0 );
	// Two elements saying the same words are no evidence of either.
	assert.equal( contentParts( { parts, els: [ ...els, { id: 'Root/4', field: 'm', words: 'Family-run since' } ], attributes } ).parts.size, 0 );
	// A field a part already took by its name stays that part's.
	const named = contentParts( { parts, els: [ { id: 'Root/3', field: 'label', words: 'Family-run since' } ], attributes } );
	assert.deepEqual( [ ...named.parts.get( 'Root/3' ) ], [ '.stat__label' ] );
} );

test( 'an element printing a field that plays a role no part shows is that content\'s, though its words are a setting\'s value (negative control)', () => {
	const parts = [ { id: '.stat__label', name: 'label' } ];
	assert.equal( contentParts( { parts, els: [ { id: 'Root/3', field: 'date', words: 'Family-run since' } ], attributes: { label: 'Family-run since' } } ).parts.size, 0 );
} );

test( 'MUST FAIL: the proposal tells the pairing which absorbed elements lie beside the host, in both places it pairs them', async () => {
	const { readFileSync } = await import( 'node:fs' );
	const src = readFileSync( new URL( '../lib/skeleton-propose.mjs', import.meta.url ), 'utf8' );
	assert.equal( ( src.match( /pairAbsorbed\( \{[^\n]*beside: besideHost\(/g ) || [] ).length, 2 );
	assert.equal( ( src.match( /pairAbsorbed\(/g ) || [] ).length, 2, 'a call without beside would be a pairing nobody told' );
} );
