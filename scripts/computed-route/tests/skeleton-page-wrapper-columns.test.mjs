// Fix R059: a section that holds the page's working columns below its h1 (Mama's basket: the item list beside the summary card) is the
// page's wrapper, an sgs/container, not the page's sgs/hero (lib/skeleton-rules.mjs, rules.hero.pageWrapper in data/skeleton-decisions.json).
// The hero clips its overflow, which cut the summary card's offset shadow. The other clients' heroes (Indus about, Eye Care home, Mama's home)
// stay heroes. Inventories are subtrees copied from the clones' saved skeleton/<surface>.inventory.json.
// Run: node tools/run-tests.mjs tests/skeleton-page-wrapper-columns.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodeAt, rowAt } from './skeleton-offline-helper.mjs';

const DIR = 'skeleton-page-wrapper';
const cart = ( mutate = () => {} ) => {
	const inv = fixture( DIR, 'mamas-cart.inventory.json' );
	const at = ( key ) => inv.elements.find( ( e ) => e.key === key );
	mutate( at, inv );
	return propose( inv, { client: 'mamas', surface: 'cart' } );
};

test( 'MUST FAIL: the basket section holding the h1 and the item list and summary columns is sgs/container, not the page hero', () => {
	const r = cart();
	assert.notEqual( rowAt( r, 'Root/9#0' )?.block, 'sgs/hero', `got ${ rowAt( r, 'Root/9#0' )?.block } (rule ${ rowAt( r, 'Root/9#0' )?.rule })` );
	assert.equal( nodeAt( r, 'Root/9#0' )?.name, 'sgs/container' );
} );

test( 'control: the same section with its two columns stacked, not side by side, is the hero again', () => {
	const r = cart( ( at ) => {
		at( 'Root/56#0' ).box[ 1440 ] = { ...at( 'Root/56#0' ).box[ 1440 ], x: 100, y: 800 };
	} );
	assert.equal( rowAt( r, 'Root/9#0' )?.block, 'sgs/hero' );
} );

test( 'control: columns that are links or buttons (a hero\'s call to action) leave the section a hero', () => {
	const r = cart( ( at ) => {
		at( 'Root/23#0' ).tag = 'a';
		at( 'Root/56#0' ).tag = 'button';
	} );
	assert.equal( rowAt( r, 'Root/9#0' )?.block, 'sgs/hero' );
} );

test( 'control: a picture filling one of the columns gives the section a picture to split by, so it stays a hero', () => {
	const r = cart( ( at ) => {
		const photo = at( 'Root/30#0' );
		photo.tag = 'img';
		photo.box[ 1440 ] = { ...photo.box[ 1440 ], w: 400, h: 300 };
	} );
	assert.equal( rowAt( r, 'Root/9#0' )?.block, 'sgs/hero' );
} );

test( 'control: columns that come before the h1, not below it, are no page wrapper', () => {
	const r = cart( ( at, inv ) => {
		// The column set moves ahead of the title in document order.
		const cols = inv.elements.splice( inv.elements.indexOf( at( 'Root/22#0' ) ), 1 )[ 0 ];
		inv.elements.splice( inv.elements.indexOf( at( 'Root/10#0' ) ), 0, cols );
	} );
	assert.equal( rowAt( r, 'Root/9#0' )?.block, 'sgs/hero' );
} );

for ( const [ client, file, key ] of [ [ 'indus', 'indus-about', 'Root/316#0' ], [ 'eye', 'eye-home', 'Root/112#0' ], [ 'mamas', 'mamas-home', 'Root/9#0' ] ] ) {
	test( `other client (${ client }): the real hero ${ key } stays sgs/hero`, () => {
		const r = propose( fixture( DIR, `${ file }.inventory.json` ), { client, surface: file.split( '-' )[ 1 ] } );
		assert.equal( rowAt( r, key )?.block, 'sgs/hero', `got ${ rowAt( r, key )?.block } (rule ${ rowAt( r, key )?.rule })` );
		assert.equal( nodeAt( r, key )?.name, 'sgs/hero' );
	} );
}
