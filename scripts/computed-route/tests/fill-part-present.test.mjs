// Whether the part a calibrated slot names is in a node (lib/fill-part-present.mjs::partPresent, used by
// lib/fill-state.mjs::holdDefaults): a slot through a CHILD block the node does not hold paints nothing there. MUST FAIL: the mega
// panel's group tile is absent without an sgs/mega-group child. Negative controls: the node's own elements, the universal
// container, a class that is no block, an element or modifier of a block, and a block held at any depth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { partPresent } from '../lib/fill-part-present.mjs';

const db = openDb();
const TILE = '.sgs-mega-panel__content > .sgs-mega-group';
const node = ( ...names ) => ( { innerBlocks: names.map( ( name ) => ( { name, innerBlocks: [] } ) ) } );
const at = ( path, n = node(), block = 'sgs/mega-panel' ) => partPresent( { path, block, node: n, db } );

test( 'MUST FAIL: a slot through a child block is absent without that child, present with it at any depth', () => {
	assert.equal( at( TILE, node( 'sgs/container', 'sgs/mega-aside' ) ), false );
	assert.equal( at( TILE, node( 'sgs/mega-group' ) ), true );
	assert.equal( at( TILE, { innerBlocks: [ { name: 'sgs/container', innerBlocks: [ { name: 'sgs/mega-group', innerBlocks: [] } ] } ] } ), true, 'a child at depth counts' );
	assert.equal( at( '.sgs-mega-panel__content > .sgs-mega-aside__title', node( 'sgs/mega-group' ) ), false, 'an element of an absent child block' );
	assert.equal( at( '.sgs-mega-panel__content > .sgs-mega-group--wide', node() ), false, 'a modifier of an absent child block' );
} );

test( 'negative control: the node\'s own parts, a block drawn internally (the container included), and a non-block class are present', () => {
	assert.equal( at( '' ), true );
	assert.equal( at( '.sgs-mega-panel__content' ), true, 'an element of the block itself' );
	assert.equal( at( '.sgs-mega-panel' ), true, 'the block\'s own root class' );
	assert.equal( at( '.sgs-mega-panel__content > .sgs-container > .sgs-container__inner' ), true, 'composite blocks draw their own container' );
	assert.equal( at( '.sgs-no-such-thing' ), true, 'a class that is no framework block' );
	assert.equal( at( '.sgs-mega-group', node(), 'sgs/mega-group' ), true, 'a block\'s own root is never a child' );
} );

test( 'negative control: a block that accepts itself as a child still has its own parts', () => {
	const own = { prepare: () => ( { get: () => ( { accepts_allowed_blocks: '["sgs/list","sgs/item"]' } ) } ) };
	assert.equal( partPresent( { path: '.sgs-list__row', block: 'sgs/list', node: node(), db: own } ), true );
	assert.equal( partPresent( { path: '.sgs-list__row > .sgs-item', block: 'sgs/list', node: node(), db: own } ), false );
} );

test( 'a link part is in words only where those words hold a link', () => {
	const cal = { text: { text: { path: '' } } };
	const ask = ( text, path = 'a' ) => partPresent( { path, block: 'sgs/text', node: { name: 'sgs/text', attributes: { text } }, db: openDb(), cal } );
	// A price with no link, and words that carry one.
	assert.equal( ask( 'from 59' ), false );
	assert.equal( ask( 'See <a href="/a">our range</a>' ), true );
	// The opposite: the words' own element is always there; an invented list-item link follows the same rule.
	assert.equal( ask( 'from 59', '' ), true );
	assert.equal( ask( '<li>one</li>', 'ul > li > a' ), false );
	assert.equal( ask( '<li><a href="/b">one</a></li>', 'ul > li > a' ), true );
} );
