// R076: an absolutely placed worded box in a positioned stage is a decoration layer outside a hero too. Mama's Gifts "Dear Aisha" note (Root/29#0:
// right 0, bottom 0, width 56%, rotate 4deg) sits in a picture stage whose pictures are already decorationLayer; it got the generic wrapper container
// (confidence 0.75), so its absolute position was lost and it sat in flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, rowAt, db, REPO, CLIENTS } from './fix-skeleton-helper.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

test( 'R076: the absolutely placed note Root/29#0 is a decoration layer (rule decorationLayer), as its sibling pictures are', () => {
	const r = propose( fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ), { client: 'mamas', surface: 'gifts' } );
	assert.equal( rowAt( r, 'Root/30#0' )?.rule, 'decorationLayer', 'control: the picture layer in the same stage is a decoration layer' );
	assert.equal( rowAt( r, 'Root/29#0' )?.rule, 'decorationLayer', `expected the note to take rule decorationLayer, got rule ${ rowAt( r, 'Root/29#0' )?.rule } (${ rowAt( r, 'Root/29#0' )?.block }, confidence ${ rowAt( r, 'Root/29#0' )?.confidence })` );
} );

const NOTE = 'Root/29#0';
const ruleOf = ( edit, key = NOTE ) => {
	const inv = structuredClone( fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ) );
	edit( inv.elements.find( ( x ) => x.key === key ), ( k ) => inv.elements.find( ( x ) => x.key === k ), inv );
	const row = rowAt( propose( inv, { client: 'mamas', surface: 'gifts' } ), key );
	assert.ok( row, `${ key } has a row, so the test reads it` );
	return row.rule;
};
const at = ( e, pos ) => ( e.position = { 375: pos, 768: pos, 1440: pos } );

test( 'R076: the polaroid frame holding a picture and words in the same stage is a layer too', () => {
	const r = propose( fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ), { client: 'mamas', surface: 'gifts' } );
	assert.equal( rowAt( r, 'Root/26#0' )?.rule, 'decorationLayer' );
} );

test( 'R076 negative: a lone placed layer (a badge on a card) is no stage\'s layer', () => {
	assert.notEqual( ruleOf( ( e, by ) => at( by( 'Root/26#0' ), 'static' ) ), 'decorationLayer' );
} );

test( 'R076 negative: a layer that holds a link or a control is not a layer', () => {
	assert.notEqual( ruleOf( ( e, by ) => ( by( 'Root/33#0' ).tag = 'a' ) ), 'decorationLayer' );
	assert.notEqual( ruleOf( ( e, by ) => ( by( 'Root/33#0' ).tag = 'input' ) ), 'decorationLayer' );
} );

test( 'R076 negative: a stage that is a link, or not positioned, makes no layers', () => {
	assert.notEqual( ruleOf( ( e, by ) => ( by( 'Root/25#0' ).tag = 'a' ) ), 'decorationLayer' );
	assert.notEqual( ruleOf( ( e, by ) => at( by( 'Root/25#0' ), 'static' ) ), 'decorationLayer' );
} );

test( 'R076 negative: an element in the flow in a stage that holds two placed layers is no layer', () => {
	const key = 'Root/34#0';
	assert.notEqual( ruleOf( ( e, by, inv ) => { inv.elements.push( { ...structuredClone( by( NOTE ) ), key, parentKey: 'Root/25#0', attrs: {} } ); at( inv.elements.at( -1 ), 'static' ); }, key ), 'decorationLayer' );
} );

test( 'R076: the rule is a decision, so removing rules.decorationLayer.worded turns it off', () => {
	const facts = loadFacts( { db, client: CLIENTS.mamas, repo: REPO } );
	facts.decisions = structuredClone( facts.decisions );
	delete facts.decisions.rules.decorationLayer.worded;
	const log = console.log;
	console.log = () => {};
	try {
		const r = proposeSkeleton( { inventory: fixture( 'fix-R076', 'mamas-gifts-stage.inventory.json' ), facts, surface: 'gifts', surfaceKind: 'page', db, factRecord: null } );
		assert.equal( rowAt( r, NOTE )?.rule, null, 'without the decision the note is a plain container again' );
	} finally {
		console.log = log;
	}
} );
