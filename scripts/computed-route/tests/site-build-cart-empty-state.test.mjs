// R214 (MM-185): an empty basket shows the draft's own empty state. Mama's Basket.dc.html draws, when its basket is empty: the round
// logo, "Nothing in here yet", "Build your own box, or start small with the Taster Trio ...", and two buttons (Build your box; Add a
// Taster Trio). The basket page keeps WooCommerce's Cart block content (lib/site-build-plan.mjs::keepsWooContent), whose
// woocommerce/empty-cart-block holds WooCommerce's stock "Your cart is empty" pattern, a spacer and a New in store product row; the
// basket content step (lib/site-build-cart-content.mjs) replaces them with the draft's heading, line and buttons as SGS blocks (dynamic
// blocks: their words are the settings in the block comments). Planned against WooCommerce's default basket content
// (tests/fixtures/cart-content/wc-default-cart.html) from Mama's saved skeleton inventory and draft, as site-build-cart-content.test.mjs
// does; the controls plant small drafts and pages.
// Run: node tools/run-tests.mjs tests/site-build-cart-empty-state.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CART, EMPTY_PARTS, cartDraft, planCartContent } from '../lib/site-build-cart-content.mjs';
import { blocksOf, parseContent } from '../lib/checkout-content-markup.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';
import { applyCartPlan, cartPlanFor } from './woo-content-text-helper.mjs';
import { readWooArtefacts } from '../lib/site-build-checkout-content.mjs';
import { wooContentNode } from '../lib/woo-content-tree.mjs';
import { setDraftState } from '../lib/intake-state.mjs';
import { forceRenderVals } from '../lib/skeleton-data-branches.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'cart-content', 'wc-default-cart.html' ), 'utf8' );
const EMPTY = /<!-- wp:woocommerce\/empty-cart-block -->([\s\S]*?)<!-- \/wp:woocommerce\/empty-cart-block -->/;

// The blocks inside the page's empty-cart block, in order: [ { name, attrs } ].
const emptyBlocks = ( content ) => {
	const hit = blocksOf( parseContent( content ) ).find( ( x ) => x.block.name === CART.empty )?.block;
	return hit ? blocksOf( hit ).map( ( x ) => ( { name: x.block.name, attrs: x.block.attrs } ) ) : [];
};
const wordsIn = ( blocks ) => blocks.flatMap( ( b ) => [ b.attrs.content, b.attrs.text, b.attrs.label ].filter( Boolean ) );

// A planted basket draft: the filled state beside the empty state; `inventory` shows every element.
function planted( body ) {
	const source = `<html><body><x-dc>${ body }</x-dc></body></html>`;
	const elements = [];
	const go = ( n ) => ( n.children || [] ).forEach( ( c ) => {
		if ( c.tag ) {
			null !== c.tpl && elements.push( { key: `Root/${ c.tpl }#0`, tag: c.tag, template: 'Root', tpl: c.tpl, visible: { 1440: true } } );
			go( c );
		}
	} );
	go( parseTemplate( source ) );
	return cartDraft( { inventory: { elements }, source, link: ( href ) => ( '/shop/' === href ? '/shop/' : null ) } );
}
const filled = '<sc-if value="{{ hasItems }}"><div><sc-for list="{{ items }}" as="it"><div>{{ it.name }}</div></sc-for></div></sc-if>';
const emptyBox = ( inner ) => `<sc-if value="{{ empty }}"><div>${ inner }</div></sc-if>`;

test( 'MUST FAIL: the built basket page\'s empty-cart block holds the draft\'s heading, line and two buttons, and no stock product row', () => {
	const got = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign' } );
	assert.ok( got.draft, got.why );
	const content = applyCartPlan( DEFAULT, got.plan ).content;
	const empty = EMPTY.exec( content )?.[ 1 ] ?? '';
	assert.ok( empty, 'the page keeps an empty-cart block' );
	const words = wordsIn( emptyBlocks( content ) );
	assert.ok( words.includes( 'Nothing in here yet' ), `the draft's empty heading is in the empty-cart block (it holds: ${ words.join( ' | ' ) })` );
	assert.ok( words.some( ( w ) => /Taster Trio: 3 Zookies/.test( w ) ), 'the draft\'s line about the Taster Trio' );
	assert.ok( words.includes( 'Build your box' ), 'first button' );
	assert.ok( words.some( ( w ) => /^Add a Taster Trio/.test( w ) ), 'second button' );
	assert.doesNotMatch( empty, /woocommerce\/product-new|cart-new-in-store-message|cart-empty-message|wp:spacer/, 'WooCommerce\'s stock empty message and New in store row are gone' );
} );

test( 'the heading is a heading block, the line a text block and each button a button block, with the first button\'s link', () => {
	const got = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign' } );
	const blocks = emptyBlocks( applyCartPlan( DEFAULT, got.plan ).content );
	assert.deepEqual( blocks.map( ( b ) => b.name ), [ EMPTY_PARTS.container, EMPTY_PARTS.picture, EMPTY_PARTS.heading, EMPTY_PARTS.text, EMPTY_PARTS.container, EMPTY_PARTS.button, EMPTY_PARTS.button ] );
	assert.equal( blocks[ 2 ].attrs.level, 'h2' );
	assert.equal( blocks[ 5 ].attrs.url, '/#build', 'the link to the draft\'s build anchor is a site address' );
	assert.equal( blocks[ 6 ].attrs.url, undefined, 'the button the draft answers with a script has no address' );
	assert.ok( got.draft.gaps.some( ( g ) => /Add a Taster Trio/.test( g ) && /script/.test( g ) ), got.draft.gaps.join( '; ' ) );
} );

test( 'a second run changes nothing and says nothing; a client\'s own content in the block is kept and noted', () => {
	const { plan } = cartPlanFor( { repo: REPO, client: 'mamas-munches-redesign' } );
	const once = applyCartPlan( DEFAULT, plan );
	const again = applyCartPlan( once.content, plan );
	assert.equal( again.content, once.content );
	assert.deepEqual( again.changes.filter( ( c ) => /empty-cart/.test( c ) ), [] );
	assert.ok( ! again.notes.some( ( n ) => /empty-cart/.test( n ) ), 'a block already replaced is not a note' );
	const edited = DEFAULT.replace( '<!-- wp:woocommerce/product-new {"columns":4,"rows":1} /-->', '<!-- wp:paragraph --><p>Mine</p><!-- /wp:paragraph -->' );
	const kept = applyCartPlan( edited, plan );
	assert.match( EMPTY.exec( kept.content )[ 1 ], /<p>Mine<\/p>/ );
	assert.ok( kept.notes.some( ( n ) => /empty-cart-block: the content holds more than WooCommerce's stock, kept/.test( n ) ), kept.notes.join( '; ' ) );
} );

test( 'a heading tag or the largest line is the heading; lines under it are text; a link to a page of the site is a button with its address', () => {
	const tagged = planted( filled + emptyBox( '<p style="font-size:30px">Quiet in here</p><h3>Nothing yet</h3><p>Pick a Zookie.</p><a href="/shop/">Shop now</a>' ) ).empty;
	assert.deepEqual( tagged, { key: tagged.key, heading: { text: 'Nothing yet', level: 'h3' }, lines: [ 'Quiet in here', 'Pick a Zookie.' ], buttons: [ { label: 'Shop now', url: '/shop/' } ] } );
	const sized = planted( filled + emptyBox( '<div style="font-size:32px">Empty</div><p style="font-size:16px">Add something.</p><a href="/shop/">Shop</a>' ) ).empty;
	assert.deepEqual( [ sized.heading, sized.lines ], [ { text: 'Empty', level: 'h2' }, [ 'Add something.' ] ] );
} );

test( 'control: no heading is named when no line stands out and none is an h tag; a link that goes nowhere is placed without an address and noted', () => {
	const d = planted( filled + emptyBox( '<p>One.</p><p>Two.</p><a href="Other.dc.html">Go</a>' ) );
	assert.equal( d.empty.heading, null );
	assert.deepEqual( d.empty.lines, [ 'One.', 'Two.' ] );
	assert.deepEqual( d.empty.buttons, [ { label: 'Go', url: null } ] );
	assert.ok( d.gaps.some( ( g ) => /"Go" links to "Other.dc.html"/.test( g ) ), d.gaps.join( '; ' ) );
} );

test( 'control: a box with a field, one with no link or button, one beside no order lines, and two such boxes are not the empty state', () => {
	assert.equal( planted( filled + emptyBox( '<p>Hi</p><input type="text"><a href="/shop/">Shop</a>' ) ).empty, null, 'a field makes it a form' );
	assert.equal( planted( filled + emptyBox( '<p>Hi</p>' ) ).empty, null, 'no link or button' );
	assert.equal( planted( emptyBox( '<p>Hi</p><a href="/shop/">Shop</a>' ) ).empty, null, 'no sibling box holds the order lines' );
	const withLink = '<sc-if value="{{ hasItems }}"><div><sc-for list="{{ items }}" as="it"><div>{{ it.name }}</div></sc-for><a href="/shop/">Checkout</a></div></sc-if>';
	assert.equal( planted( withLink + emptyBox( '<p>Hi</p>' ) ).empty, null, 'the box holding the order lines, with a link in it, is the filled state' );
	const filledTwice = planted( withLink + withLink );
	assert.deepEqual( [ filledTwice.empty, filledTwice.gaps ], [ null, [] ], 'two boxes that each hold the order lines are filled states: no empty state and no gap' );
	const two = planted( filled + emptyBox( '<p>A</p><a href="/shop/">x</a>' ) + emptyBox( '<p>B</p><a href="/shop/">y</a>' ) );
	assert.equal( two.empty, null );
	assert.ok( two.gaps.some( ( g ) => /2 boxes/.test( g ) ), two.gaps.join( '; ' ) );
} );

test( 'control: a draft with no empty state plans no replacement, and a page with no empty-cart block notes it', () => {
	const none = planted( filled );
	assert.equal( none.empty, null );
	assert.deepEqual( planCartContent( none ).replaces, [] );
	const plan = planCartContent( planted( filled + emptyBox( '<p>A</p><a href="/shop/">Shop</a>' ) ) );
	assert.equal( plan.replaces.length, 1 );
	const bare = DEFAULT.replace( EMPTY, '' );
	const r = applyCartPlan( bare, plan );
	assert.ok( r.notes.some( ( n ) => /woocommerce\/empty-cart-block: the content holds no such block/.test( n ) ), r.notes.join( '; ' ) );
} );

const emptyNode = () => {
	const a = readWooArtefacts( { repo: REPO, client: 'mamas-munches-redesign', template: 'cart' } );
	const got = wooContentNode( { repo: REPO, role: 'cart', inventory: a.inventory, source: a.source, file: a.file } );
	const find = ( n ) => ( CART.empty === n.name ? n : n.innerBlocks.map( find ).find( Boolean ) );
	return find( got.node ).innerBlocks[ 0 ];
};
const shape = ( n ) => [ n.name, n.draftRef?.tpl ?? null, ...( n.innerBlocks.length ? [ n.innerBlocks.map( shape ) ] : [] ) ];
const flat = ( n ) => [ n, ...n.innerBlocks.flatMap( flat ) ];

test( 'MUST FAIL: every block of the empty state is read from its own draft element, in the draft\'s order, with its picture and its button row, in the forced empty state', () => {
	const card = emptyNode();
	assert.deepEqual( shape( card ), [ EMPTY_PARTS.container, 'Root/14#0', [
		[ EMPTY_PARTS.picture, 'Root/15#0' ],
		[ EMPTY_PARTS.heading, 'Root/16#0' ],
		[ EMPTY_PARTS.text, 'Root/17#0' ],
		[ EMPTY_PARTS.container, 'Root/18#0', [ [ EMPTY_PARTS.button, 'Root/19#0' ], [ EMPTY_PARTS.button, 'Root/20#0' ] ] ],
	] ] );
	for ( const n of flat( card ) ) {
		assert.deepEqual( n.draftReveal, { component: 'Basket', keys: { empty: true, hasItems: false }, render: true }, n.name );
		assert.equal( n.decided?.textAlign, undefined, 'the alignment is read from the draft, not decided' );
	}
	assert.equal( card.innerBlocks[ 3 ].attributes.layout, 'flex' );
} );

test( 'control: a state the draft\'s code cannot be forced into (a value that is no plain name) keys nothing; buttons straight in the box make no row', () => {
	const dotted = planted( filled + '<sc-if value="{{ cart.empty }}"><div><p>Hi</p><a href="/shop/">Shop</a></div></sc-if>' ).empty;
	assert.equal( dotted.read, undefined );
	const straight = planted( filled + emptyBox( '<p>Hi</p><a href="/shop/">Shop</a><a href="/shop/">Browse</a>' ) );
	const plan = planCartContent( straight );
	assert.deepEqual( plan.replaces[ 0 ].blocks[ 0 ].children.map( ( c ) => c.name ), [ EMPTY_PARTS.text, EMPTY_PARTS.button, EMPTY_PARTS.button ] );
} );

test( 'MUST FAIL: a state marked `render` is shown by overriding the component\'s render values, and put back with no keys', async () => {
	const calls = [];
	const page = { evaluate: async ( fn, arg ) => ( calls.push( [ fn, arg ] ), 1 ) };
	await setDraftState( page, { component: 'Basket', keys: { empty: true }, render: true } );
	await setDraftState( page, { component: 'Basket', keys: null, render: true } );
	assert.deepEqual( calls, [ [ forceRenderVals, { hosts: [ 'Basket', 'Root' ], patch: { empty: true } } ], [ forceRenderVals, { hosts: [ 'Basket', 'Root' ], patch: null } ] ] );
} );
