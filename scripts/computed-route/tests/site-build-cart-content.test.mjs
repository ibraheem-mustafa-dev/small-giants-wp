// The basket content step (MM-129; lib/site-build-cart-content.mjs): a gift switch the basket draft draws inside its basket becomes
// one sgs/gift-order in the basket page's Cart block, after WooCommerce's line items, as the hand-built shop has it. The cart page
// keeps WooCommerce's content (lib/site-build-plan.mjs::keepsWooContent) and the template's commerce region is core/post-content, so
// before this step no stage placed the gift on the basket. The MUST FAIL test reads Mama's saved skeleton inventory and draft and
// plans against WooCommerce 11.3's default basket content (tests/fixtures/cart-content/wc-default-cart.html, the content
// WC_Install::get_cart_block_content gives a new shop); the negative controls plant small drafts. Each turns red under a mutation in
// tests/site-build-cart-content.mutations.json (from scripts/computed-route: node tools/mutate.mjs .
// tests/site-build-cart-content.mutations.json tests/site-build-cart-content.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CART, cartDraft, giftSettings, planCartContent } from '../lib/site-build-cart-content.mjs';
import { GIFT } from '../lib/site-build-checkout-content.mjs';
import { blocksOf, parseContent, removeBlock, serializeContent } from '../lib/checkout-content-markup.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';
import { applyCartPlan, cartPlanFor } from './woo-content-text-helper.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const MM = 'mamas-munches-redesign';
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'cart-content', 'wc-default-cart.html' ), 'utf8' );

const treeOf = ( content ) => blocksOf( parseContent( content ) ).map( ( x ) => ( { name: x.block.name, attrs: x.block.attrs, parent: x.parent.name } ) );
const childrenOf = ( tree, parent ) => tree.filter( ( b ) => b.parent === parent ).map( ( b ) => b.name );

// A planted basket draft: `body` inside <x-dc>, and its inventory with every element shown at 1440 (`hidden` lists template
// numbers shown nowhere, as a closed panel's are).
function planted( body, { hidden = [] } = {} ) {
	const source = `<html><body><x-dc>${ body }</x-dc></body></html>`;
	const elements = [];
	const go = ( n ) => ( n.children || [] ).forEach( ( c ) => {
		if ( c.tag ) {
			null !== c.tpl && elements.push( { key: `Root/${ c.tpl }#0`, tag: c.tag, template: 'Root', tpl: c.tpl, visible: { 1440: ! hidden.includes( c.tpl ) } } );
			go( c );
		}
	} );
	go( parseTemplate( source ) );
	return cartDraft( { inventory: { elements }, source } );
}
const lines = '<sc-for list="{{ items }}" as="it"><div><span>{{ it.name }}</span><span>{{ it.total }}</span><button onClick="{{ it.rm }}">Remove</button></div></sc-for>';
const giftBox = ( { checked = '{{ gift.on }}', test = '{{ gift.on }}', words = '<span>This is a gift</span><span>Add a note.</span>', area = '<textarea value="{{ gift.message }}" placeholder="Your note"></textarea>' } = {} ) => `<div style="border:2px dashed #000"><label><input type="checkbox" checked="${ checked }"><span>${ words }</span></label><sc-if value="${ test }">${ area }</sc-if></div>`;
const column = ( inner ) => `<main><div class="grid"><div class="column">${ inner }</div><aside><a href="Checkout.dc.html">Checkout</a></aside></div></main>`;

test( 'MUST FAIL: Mama\'s basket gets its gift switch: one sgs/gift-order in the Cart block\'s items column, right after WooCommerce\'s line items, with the draft\'s words and note length', () => {
	const got = cartPlanFor( { repo: REPO, client: MM } );
	assert.ok( got.draft, got.why );
	assert.deepEqual( got.draft.gaps, [ 'the empty basket\'s button "Add a Taster Trio · £5" runs a script in the draft (no link), so it is placed without one: point it in the editor', 'the basket\'s offer adds the product "Taster Trio", and the site\'s products were not read in this run, so the offer is not placed' ], 'the gaps are the two buttons that add a product by script (tests/site-build-cart-empty-state.test.mjs, tests/site-build-basket-offer.test.mjs)' );
	const r = applyCartPlan( DEFAULT, { ...got.plan, replaces: [] } );
	const tree = treeOf( r.content );
	const gifts = tree.filter( ( b ) => b.name === GIFT );
	assert.equal( gifts.length, 1, 'one gift block on the basket page' );
	assert.equal( gifts[ 0 ].parent, CART.items, 'inside the Cart block\'s items column, as the hand-built shop holds it' );
	const items = childrenOf( tree, CART.items );
	assert.equal( items[ items.indexOf( CART.lines ) + 1 ], GIFT, 'directly after the line items: the draft draws the box after its order lines loop' );
	assert.deepEqual( gifts[ 0 ].attrs, { basketLabel: 'This is a gift', basketHelp: 'Add a note. The prices stay off the packing slip.', messagePlaceholder: 'Congratulations, mama!', messageLimit: 200, basketFields: 'note', characterCountText: '' } );
	assert.deepEqual( r.notes, [] );
} );

test( 'every block the step does not touch is written back byte for byte, and a second run places nothing more', () => {
	// The gift switch alone: the summary's words and notes and the free-delivery card are tested in site-build-cart-summary.test.mjs.
	const planned = cartPlanFor( { repo: REPO, client: MM } ).plan;
	const plan = { ...planned, sets: [], inserts: planned.inserts.filter( ( i ) => GIFT === i.block ), replaces: [] };
	const r = applyCartPlan( DEFAULT, plan );
	const tree = parseContent( r.content );
	const hit = blocksOf( tree ).find( ( x ) => x.block.name === GIFT );
	removeBlock( hit.parent, hit.block );
	assert.equal( serializeContent( tree ), DEFAULT );
	const again = applyCartPlan( r.content, plan );
	assert.equal( again.content, r.content );
	assert.deepEqual( again.changes, [] );
	assert.match( again.notes[ 0 ], /already holds one/ );
} );

test( 'the switch\'s words come from the gift piece\'s own settings table', () => {
	assert.deepEqual( giftSettings(), { label: 'basketLabel', help: 'basketHelp', placeholder: 'messagePlaceholder', limit: 'messageLimit', fields: 'basketFields', count: 'characterCountText' } );
	assert.deepEqual( giftSettings( { templates: { a: { pieces: [ { kind: 'gift', block: GIFT, find: { settings: { label: 'x' } } } ] } } } ), { label: 'x' } );
	assert.deepEqual( giftSettings( { templates: {} } ), {} );
} );

test( 'MUST FAIL: a switch drawn above the order lines goes before WooCommerce\'s line items', () => {
	const draft = planted( column( giftBox() + lines ) );
	assert.equal( draft.gift.side, 'before' );
	const tree = treeOf( applyCartPlan( DEFAULT, planCartContent( draft ) ).content );
	const items = childrenOf( tree, CART.items );
	assert.equal( items[ items.indexOf( CART.lines ) - 1 ], GIFT );
	assert.equal( planted( column( lines + giftBox() ) ).gift.side, 'after' );
} );

test( 'negative controls: a basket with no gift switch, or a tick box that is not one, gets no gift block', () => {
	// No tick box at all.
	assert.equal( planted( column( lines ) ).gift, null );
	// A tick box whose checked value shows nothing.
	assert.equal( planted( column( lines + giftBox( { test: '{{ other.on }}' } ) ) ).gift, null );
	// A tick box with no checked value.
	assert.equal( planted( column( lines + giftBox( { checked: '' } ) ) ).gift, null );
	// The condition shows no note box.
	assert.equal( planted( column( lines + giftBox( { area: '<p>Thank you</p>' } ) ) ).gift, null );
	// A tick box shown nowhere (inside a closed panel).
	const hiddenTick = parseTemplate( `<x-dc>${ column( lines + giftBox() ) }</x-dc>` );
	const tickTpl = [ ...( function* all( n ) {
		for ( const c of n.children || [] ) {
			if ( c.tag ) {
				yield c;
				yield* all( c );
			}
		}
	} )( hiddenTick ) ].find( ( e ) => 'input' === e.tag ).tpl;
	assert.equal( planted( column( lines + giftBox() ), { hidden: [ tickTpl ] } ).gift, null );
	// A tick and a note box whose only shared element holds the order lines (far apart): no switch.
	const far = `<main><div><label><input type="checkbox" checked="{{ gift.on }}"><span>Gift</span></label></div>${ lines }<div><sc-if value="{{ gift.on }}"><textarea></textarea></sc-if></div></main>`;
	assert.equal( planted( far ).gift, null );
	// Two switches: neither is placed, and the gap says why.
	const two = planted( column( lines + giftBox() + giftBox( { checked: '{{ wrap.on }}', test: '{{ wrap.on }}' } ) ) );
	assert.equal( two.gift, null );
	assert.match( two.gaps[ 0 ], /^2 tick boxes each show a note box/ );
	assert.deepEqual( planCartContent( two ).inserts, [] );
} );

test( 'MUST FAIL: the ticked switch asks for what the draft shows: a note alone with no words drops the name and the count line; a name field or a counter line keeps them', () => {
	const only = planted( column( lines + giftBox() ) ).gift.attrs;
	assert.equal( only.basketFields, 'note', 'the note box is the only field the condition shows' );
	assert.equal( only.characterCountText, '', 'the condition shows no words, so no count line' );
	// A name field beside the note: the block's own name and note.
	const named = planted( column( lines + giftBox( { area: '<input type="text" value="{{ gift.to }}"><textarea value="{{ gift.message }}" placeholder="Your note"></textarea>' } ) ) ).gift.attrs;
	assert.equal( named.basketFields, undefined );
	// A select is a field too; a tick box inside the condition is a choice, not a field.
	assert.equal( planted( column( lines + giftBox( { area: '<select><option>A</option></select><textarea value="{{ gift.message }}"></textarea>' } ) ) ).gift.attrs.basketFields, undefined );
	assert.equal( planted( column( lines + giftBox( { area: '<input type="checkbox"><textarea value="{{ gift.message }}"></textarea>' } ) ) ).gift.attrs.basketFields, 'note' );
	// A counter line under the note (words that show a value count too): the block keeps its count text.
	const counted = planted( column( lines + giftBox( { area: '<textarea value="{{ gift.message }}"></textarea><div>{{ left }} characters left</div>' } ) ) ).gift.attrs;
	assert.equal( counted.characterCountText, undefined );
	assert.equal( counted.basketFields, 'note' );
	// A visible label above the note is words: the count text is kept.
	assert.equal( planted( column( lines + giftBox( { area: '<label>Your note</label><textarea value="{{ gift.message }}"></textarea>' } ) ) ).gift.attrs.characterCountText, undefined );
} );

test( 'a label that shows a value keeps the block\'s own words, and the gap says so', () => {
	const draft = planted( column( lines + giftBox( { words: '<span>{{ giftLabel }}</span>' } ) ) );
	assert.equal( draft.gift.attrs.basketLabel, undefined );
	assert.equal( draft.gift.attrs.messagePlaceholder, 'Your note' );
	assert.match( draft.gaps[ 0 ], /label shows a value/ );
} );

test( 'a page with no Cart block (a classic shortcode basket) gets nothing', () => {
	const { plan } = cartPlanFor( { repo: REPO, client: MM } );
	const classic = '<!-- wp:shortcode -->[woocommerce_cart]<!-- /wp:shortcode -->';
	const r = applyCartPlan( classic, plan );
	assert.equal( r.content, classic );
	assert.equal( r.missing, true );
} );

test( 'the site build has no step that writes the basket page: the basket\'s extra blocks are nodes of the cart template\'s tree', () => {
	const src = fs.readFileSync( path.join( HERE, '..', 'site-build.mjs' ), 'utf8' ).replace( /\r\n/g, '\n' );
	assert.doesNotMatch( src, /cart-content|runCartContent/ );
	const lib = fs.readFileSync( path.join( HERE, '..', 'lib', 'site-build-cart-content.mjs' ), 'utf8' );
	assert.doesNotMatch( lib, /runCartContent|wp_update_post|readWooPage|writeWooPage/, 'the module plans and applies to a tree; it writes no page' );
} );
