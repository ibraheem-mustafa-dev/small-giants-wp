// rules.pillButton (Spec 48 FR-48-6) and a link that holds a picture. A link with one label is a pill (an sgs/button) unless it holds a picture: a pill
// absorbs its children, so the picture went with them. The draft's own picture element `<image-slot>` was not counted as a picture, so a drawer card
// (one link: a 4/3 picture, then the title and an arrow in a row) became one button holding the title, and the card lost its picture, its row and its
// arrow. The fixture is the four-card Sectors drawer copy trimmed to two cards, a real inventory slice read from a mega item's drawer row.
//  1. MUST FAIL: the card link is a whole-card link (a container), its picture is an sgs/media and its title an sgs/text, none absorbed.
//  2. Negative controls: the same link with no picture inside it is still one pill; a button holding the picture is no pill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodes, nodeAt, rowAt } from './fix-skeleton-helper.mjs';

const DIR = 'skeleton-pill-picture-card';
const root = 'Indus Foods Website v2';
const card = ( inv = fixture( DIR, 'drawer-card.inventory.json' ) ) => propose( inv, { client: 'indus', surface: 'drawer-card', kind: 'accordion' } );

test( 'MUST FAIL: a link holding an image-slot, a title and an arrow is a whole-card link with its picture and title as blocks, not one button', () => {
	const r = card();
	for ( const n of [ 0, 1 ] ) {
		const link = rowAt( r, `${ root }/160#${ n }` );
		assert.equal( link.rule, 'wholeCardLink', `card ${ n }: got ${ link.block } by ${ link.rule }` );
		assert.notEqual( link.block, 'sgs/button' );
		assert.equal( rowAt( r, `${ root }/162#${ n }` ).block, 'sgs/media', 'the picture is a block of its own' );
		assert.equal( rowAt( r, `${ root }/164#${ n }` ).block, 'sgs/text', 'the title is a block of its own' );
		assert.equal( rowAt( r, `${ root }/165#${ n }` ).block, 'sgs/icon', 'the arrow is a block of its own' );
	}
	assert.ok( ! nodes( r.skeleton ).some( ( x ) => 'sgs/button' === x.name ), 'no button anywhere in the card' );
	assert.ok( nodeAt( r, `${ root }/162#0` ), 'the picture has a node' );
} );

test( 'negative control: the same link with no picture inside it is still one pill button holding its title and arrow', () => {
	const inv = fixture( DIR, 'drawer-card.inventory.json' );
	const gone = new Set( inv.elements.filter( ( e ) => /\/16[12]#/.test( e.key ) ).map( ( e ) => e.key ) );
	inv.elements = inv.elements.filter( ( e ) => ! gone.has( e.key ) ).map( ( e ) => ( gone.has( e.parentKey ) ? { ...e, parentKey: `${ root }/160#${ e.key.endsWith( '#1' ) ? 1 : 0 }` } : e ) );
	const r = card( inv );
	assert.equal( rowAt( r, `${ root }/160#0` ).rule, 'pillButton', `got ${ rowAt( r, `${ root }/160#0` ).rule }` );
} );

test( 'negative control: a button (not a link) holding the picture and one label is no pill either', () => {
	const inv = fixture( DIR, 'drawer-card.inventory.json' );
	inv.elements.filter( ( e ) => /\/160#/.test( e.key ) ).forEach( ( e ) => { e.tag = 'button'; e.srcTag = 'button'; e.attrs = {}; } );
	const r = card( inv );
	assert.notEqual( rowAt( r, `${ root }/160#0` ).rule, 'pillButton', 'the picture would go with a pill' );
	assert.equal( rowAt( r, `${ root }/162#0` ).block, 'sgs/media' );
} );
