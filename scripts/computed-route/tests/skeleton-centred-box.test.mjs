// A worded element that is itself a flex or grid box centring its words is a wrapper holding one text block, not the generic text
// block (lib/skeleton-classify.mjs::classify, decisions structural.centredBox): sgs/text has no align-items or justify-content
// setting, so Mama's Gifts step circle (52px, flex, both centred) printed its number at the box's top left. Real inputs are
// subtrees of Mama's saved inventories (Gifts step circles Root/51#0..#2, the Checkout step badge Root/126#0); controls change
// one fact of the same element. Offline harness as tests/fix-skeleton-helper.mjs (no fact record: the rows that a real run's
// rules absorb before this branch are not part of what the test claims).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodeAt, rowAt } from './fix-skeleton-helper.mjs';

const gifts = () => fixture( 'skeleton-centred-box', 'mamas-gifts-step.inventory.json' );
const checkout = () => fixture( 'skeleton-centred-box', 'mamas-checkout-step.inventory.json' );
const build = ( inv, key, opts = {} ) => nodeAt( propose( inv, { client: 'mamas', surface: opts.surface ?? 'gifts' } ), key );
const held = ( n ) => ( n?.innerBlocks || [] ).map( ( c ) => [ c.name, c.attributes?.text ] );
const el = ( inv, key ) => inv.elements.find( ( e ) => e.key === key );
const style = ( e, drop = [] ) => ( e.attrs.style = e.attrs.style.split( ';' ).filter( ( d ) => ! drop.some( ( p ) => d.trim().startsWith( `${ p }:` ) ) ).join( ';' ) );

for ( const [ key, words ] of [ [ 'Root/51#0', '1' ], [ 'Root/51#1', '2' ], [ 'Root/51#2', '3' ] ] ) {
	test( `MUST FAIL: Mama's Gifts step circle ${ key } is a container holding an sgs/text child "${ words }", at full confidence`, () => {
		const r = propose( gifts(), { client: 'mamas', surface: 'gifts' } );
		const n = nodeAt( r, key );
		assert.equal( n?.name, 'sgs/container', `got ${ n?.name }` );
		assert.deepEqual( held( n ), [ [ 'sgs/text', words ] ] );
		assert.equal( rowAt( r, key ).low, false, 'the wrapper reading is not a low-confidence fallback' );
	} );
}

test( 'real input (Mama\'s Checkout): the step badge Root/126#0, a 22px flex box centring its number, is a container holding the number', () => {
	const n = build( checkout(), 'Root/126#0', { surface: 'checkout' } );
	assert.equal( n?.name, 'sgs/container' );
	assert.deepEqual( held( n ), [ [ 'sgs/text', '1' ] ] );
} );

test( 'a flex box whose style states no centring is still a wrapper where its content box is more than 1.5 lines of its text tall (a stylesheet-centred circle)', () => {
	const inv = gifts();
	style( el( inv, 'Root/51#0' ), [ 'align-items', 'justify-content' ] );
	const n = build( inv, 'Root/51#0' );
	assert.equal( n?.name, 'sgs/container' );
	assert.deepEqual( held( n ), [ [ 'sgs/text', '1' ] ] );
} );

test( 'a grid box centring its words through place-items is a wrapper', () => {
	const inv = gifts();
	const e = el( inv, 'Root/51#0' );
	style( e, [ 'align-items', 'justify-content', 'display' ] );
	e.attrs.style += ';display: grid;place-items: center';
	e.display = 'grid';
	Object.keys( e.displayAt ).forEach( ( w ) => ( e.displayAt[ w ] = 'grid' ) );
	for ( const w of Object.keys( e.box ) ) {
		e.box[ w ].h = 16;
	}
	assert.equal( build( inv, 'Root/51#0' )?.name, 'sgs/container' );
} );

test( 'control: the same element as a block box (display block) stays the text block', () => {
	const inv = gifts();
	const e = el( inv, 'Root/51#0' );
	e.display = 'block';
	Object.keys( e.displayAt ).forEach( ( w ) => ( e.displayAt[ w ] = 'block' ) );
	const n = build( inv, 'Root/51#0' );
	assert.equal( n?.name, 'sgs/text' );
	assert.equal( n.attributes.text, '1' );
} );

test( 'control: a flex box that states no centring and is one line of its text tall (a padded pill) stays the text block', () => {
	const inv = gifts();
	const e = el( inv, 'Root/51#0' );
	style( e, [ 'align-items', 'justify-content' ] );
	for ( const w of Object.keys( e.box ) ) {
		e.box[ w ].h = 28.8;
		e.resolved[ w ].height = '28.8px';
	}
	assert.equal( build( inv, 'Root/51#0' )?.name, 'sgs/text' );
} );

test( 'control: a flex box one line of text plus 12px of padding each side is no larger than its text, so it stays the text block', () => {
	const inv = gifts();
	const e = el( inv, 'Root/51#0' );
	style( e, [ 'align-items', 'justify-content' ] );
	for ( const w of Object.keys( e.box ) ) {
		e.box[ w ].h = 52.8;
		Object.assign( e.resolved[ w ], { 'padding-top': '12px', 'padding-bottom': '12px' } );
	}
	assert.equal( build( inv, 'Root/51#0' )?.name, 'sgs/text' );
} );

test( 'control: a centred flex link keeps its own block (the tag map owns it), never the wrapper', () => {
	const inv = gifts();
	el( inv, 'Root/51#0' ).tag = 'a';
	const n = build( inv, 'Root/51#0' );
	assert.notEqual( n?.name, 'sgs/container' );
} );

test( 'control: a centred flex box holding a block child is judged by the existing wrapper rules, its words not duplicated', () => {
	const inv = gifts();
	const kid = { ...el( inv, 'Root/52#0' ), key: 'Root/51#0.kid', parentKey: 'Root/51#0' };
	inv.elements.push( kid );
	const r = propose( inv, { client: 'mamas', surface: 'gifts' } );
	const n = nodeAt( r, 'Root/51#0' );
	assert.equal( n?.name, 'sgs/container' );
	assert.equal( held( n ).filter( ( [ , t ] ) => '1' === t ).length <= 1, true );
} );
