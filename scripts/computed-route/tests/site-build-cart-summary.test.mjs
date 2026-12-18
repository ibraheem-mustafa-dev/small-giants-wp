// The basket's summary words and the parts around its totals (lib/site-build-cart-summary.mjs, planned by lib/site-build-cart-content.mjs):
// the summary heading, the total line and the checkout button's words, the lines and links under that button as notes in the totals block,
// and the free-delivery card above the order lines. Read from Mama's saved basket inventory; negative controls change a copy of it. Each
// MUST FAIL test turns red under tests/site-build-cart-summary.mutations.json (from scripts/computed-route: node tools/mutate.mjs .
// tests/site-build-cart-summary.mutations.json tests/site-build-cart-summary.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CART, FREE_DELIVERY, cartDraft, planCartContent } from '../lib/site-build-cart-content.mjs';
import { cartSummaryDraft } from '../lib/site-build-cart-summary.mjs';
import { NOTE, readWooArtefacts } from '../lib/site-build-checkout-content.mjs';
import { blocksOf, parseContent } from '../lib/checkout-content-markup.mjs';
import { applyCartPlan } from './woo-content-text-helper.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const MM = 'mamas-munches-redesign';
const DEFAULT = fs.readFileSync( path.join( HERE, 'fixtures', 'cart-content', 'wc-default-cart.html' ), 'utf8' );
const link = ( href ) => ( { 'Shop.dc.html': '/shop/' }[ href ] ?? null );
const artefacts = () => readWooArtefacts( { repo: REPO, client: MM, template: 'cart' } );
const treeOf = ( content ) => blocksOf( parseContent( content ) ).map( ( x ) => ( { name: x.block.name, attrs: x.block.attrs, parent: x.parent.name } ) );

test( 'MUST FAIL: Mama\'s basket summary is read: its heading, total line, checkout button words, the two lines under it and the free-delivery card', () => {
	const d = cartSummaryDraft( { inventory: artefacts().inventory, link } );
	assert.deepEqual( d.strings, { totalLabel: 'Total' } );
	assert.equal( d.title, 'Summary' );
	assert.equal( d.checkoutLabel, 'Checkout securely →' );
	assert.deepEqual( d.notes.map( ( n ) => ( { text: n.text, linkLabel: n.linkLabel, linkUrl: n.linkUrl } ) ), [ { text: 'Baked fresh for you · with you in 3–5 days', linkLabel: undefined, linkUrl: undefined }, { text: undefined, linkLabel: 'Keep shopping', linkUrl: '/shop/' } ], 'the wallet buttons are no note' );
	assert.equal( d.freeDelivery.message, 'Add %s more for free UK delivery', 'the amount is the block\'s %s' );
	assert.equal( d.freeDelivery.side, 'before', 'the card sits above the order lines' );
	assert.deepEqual( d.gaps, [] );
} );

test( 'MUST FAIL: the plan writes the words onto the Cart block, sets the checkout button, places the card before the lines and the notes last in the totals, once', () => {
	const draft = cartDraft( { inventory: artefacts().inventory, source: artefacts().source, link } );
	const plan = planCartContent( draft );
	const once = applyCartPlan( DEFAULT, plan );
	const tree = treeOf( once.content );
	assert.deepEqual( tree.find( ( b ) => CART.cart === b.name ).attrs.sgsCheckoutStrings, { totalLabel: 'Total' } );
	assert.equal( tree.find( ( b ) => CART.heading === b.name ).attrs.content, 'Summary', 'the heading block holds its own words' );
	assert.equal( tree.find( ( b ) => CART.proceed === b.name ).attrs.buttonLabel, 'Checkout securely →' );
	const items = tree.filter( ( b ) => CART.items === b.parent ).map( ( b ) => b.name );
	assert.equal( items[ items.indexOf( CART.lines ) - 1 ], FREE_DELIVERY, 'the card is right above WooCommerce\'s line items' );
	assert.equal( tree.find( ( b ) => FREE_DELIVERY === b.name ).attrs.freeDeliveryMessage, 'Add %s more for free UK delivery' );
	const totals = tree.filter( ( b ) => CART.totals === b.parent );
	assert.deepEqual( totals.map( ( b ) => b.name ).slice( -2 ), [ NOTE, NOTE ], 'the notes close the totals block' );
	assert.deepEqual( totals.slice( -2 ).map( ( b ) => [ b.attrs.text, b.attrs.linkLabel, b.attrs.linkUrl ] ), [ [ 'Baked fresh for you · with you in 3–5 days', undefined, undefined ], [ undefined, 'Keep shopping', '/shop/' ] ] );
	const again = applyCartPlan( once.content, plan );
	assert.equal( again.content, once.content, 'a second run places nothing more' );
} );

test( 'negative controls: a basket whose summary has no rows reads no summary; a box with an amount and no bar is no card; two cards place none', () => {
	const inv = () => JSON.parse( JSON.stringify( artefacts().inventory ) );
	const noRows = inv();
	[ 'Root/58#0', 'Root/61#0', 'Root/64#0' ].forEach( ( k ) => ( noRows.elements.find( ( e ) => e.key === k ).visible = { 375: false, 768: false, 1440: false } ) );
	const a = cartSummaryDraft( { inventory: noRows, link } );
	assert.deepEqual( [ a.strings, a.checkoutLabel, a.notes ], [ {}, null, [] ] );
	const nested = inv();
	nested.elements.push( { key: 'Root/99#0', parentKey: 'Root/67#0', tag: 'span', template: 'Root', tpl: 99, words: 'securely', srcOwnText: 'securely', visible: { 375: true, 768: true, 1440: true } } );
	assert.equal( cartSummaryDraft( { inventory: nested, link } ).notes.length, 2, 'words inside the checkout link are no note of their own' );
	const noBar = inv();
	noBar.elements.find( ( e ) => 'Root/26#0' === e.key ).visible = { 375: false, 768: false, 1440: false };
	assert.equal( cartSummaryDraft( { inventory: noBar, link } ).freeDelivery, null );
	const two = inv();
	const card = two.elements.filter( ( e ) => [ 'Root/24#0', 'Root/25#0', 'Root/26#0', 'Root/27#0' ].includes( e.key ) );
	two.elements.push( ...card.map( ( e ) => ( { ...JSON.parse( JSON.stringify( e ) ), key: e.key.replace( '#0', '#9' ), parentKey: e.parentKey && e.parentKey.replace( '#0', '#9' ) === e.parentKey ? e.parentKey : ( e.parentKey || '' ).replace( 'Root/24#0', 'Root/24#9' ).replace( 'Root/26#0', 'Root/26#9' ) } ) ) );
	two.elements.find( ( e ) => 'Root/24#9' === e.key ).parentKey = 'Root/23#0';
	const b = cartSummaryDraft( { inventory: two, link } );
	assert.equal( b.freeDelivery, null );
	assert.match( b.gaps[ 0 ], /2 boxes of the basket draft hold an amount beside a progress bar/ );
} );
