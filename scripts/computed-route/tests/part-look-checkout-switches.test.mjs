// The Checkout look's two draft-driven switches (data/part-look-modes.json, lib/part-look-modes.mjs): the option cards' selector dot is
// hidden where the draft draws option cards with no mark, and the order summary goes after the Place order button where, at the phone
// width, the draft's summary sits beneath its button. Planted readings: no browser, no site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-checkout-switches.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const BLOCK = 'woocommerce/checkout';
const rules = ( setting ) => MODES.blocks[ BLOCK ].rules.filter( ( r ) => r.setting === setting );
const run = ( setting, reads, have = [ setting ] ) => evaluateModes( { block: BLOCK, rules: rules( setting ), rows: have.map( ( attr_name ) => ( { attr_name } ) ), reads } );
const el = ( key, box, text = '' ) => ( { key, tag: 'div', text, box, styles: {} } );
const at = ( width, list ) => ( { [ width ]: list } );
const WIDTHS = [ 1440, 768, 375 ];
const everywhere = ( list ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, list ] ) );

// The place order button 52px tall at the foot of a 360px column, and a summary card 300px tall.
const BUTTON = { x: 20, y: 900, w: 335, h: 52 };
const beneath = { x: 20, y: 952, w: 335, h: 300 };
const above = { x: 20, y: 580, w: 335, h: 320 };
const beside = { x: 380, y: 880, w: 335, h: 300 };

test( 'option cards the draft draws with no mark turn the selector dot off', () => {
	const out = run( 'sgsOptionHideDot', { 'option-card': everywhere( [ el( 'card1', BUTTON ), el( 'card2', BUTTON ) ] ) } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsOptionHideDot', true ] ] );
	assert.match( out.writes[ 0 ].evidence, /no option-mark at any width/ );
} );

test( 'negative control: a card with a mark at any width keeps the dot, and an unfound card writes nothing', () => {
	const marked = run( 'sgsOptionHideDot', { 'option-card': everywhere( [ el( 'card1', BUTTON ) ] ), 'option-mark': at( 375, [ el( 'dot', { x: 0, y: 0, w: 20, h: 20 } ) ] ) } );
	assert.equal( marked.writes.length, 0 );
	assert.equal( marked.settings.sgsOptionHideDot.code, 'drawn' );
	const none = run( 'sgsOptionHideDot', {} );
	assert.equal( none.writes.length, 0 );
	assert.equal( none.settings.sgsOptionHideDot.code, 'neighboursNotFound' );
} );

test( 'a description the draft draws under more than one option card shows under every delivery option', () => {
	const lines = everywhere( [ el( 'a', BUTTON, 'Two days' ), el( 'b', BUTTON, 'Next day' ) ] );
	const out = run( 'sgsShippingDescriptionEveryOption', { 'shipping-description': lines } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsShippingDescriptionEveryOption', true ] ] );
} );

test( 'negative control: a description under one card only, or none, keeps WooCommerce showing the chosen one', () => {
	for ( const [ reads, code ] of [ [ { 'shipping-description': everywhere( [ el( 'a', BUTTON, 'Two days' ) ] ) }, 'notRepeated' ], [ {}, 'notDrawn' ] ] ) {
		const out = run( 'sgsShippingDescriptionEveryOption', reads );
		assert.equal( out.writes.length, 0 );
		assert.equal( out.settings.sgsShippingDescriptionEveryOption.code, code );
	}
} );

test( 'the summary goes after the button where it sits beneath the button at the phone width', () => {
	const out = run( 'sgsSummaryPlacement', { 'place-order': everywhere( [ el( 'pay', BUTTON ) ] ), summary: everywhere( [ el( 'sum', beneath ) ] ) } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsSummaryPlacement', 'after' ] ] );
	assert.match( out.writes[ 0 ].evidence, /at 375px the draft's summary sits beneath its place-order/ );
} );

test( 'negative control: a summary above the button, or beside it, at the phone width writes nothing', () => {
	for ( const [ box, code ] of [ [ above, 'notBelow' ], [ beside, 'notBelow' ] ] ) {
		const out = run( 'sgsSummaryPlacement', { 'place-order': everywhere( [ el( 'pay', BUTTON ) ] ), summary: everywhere( [ el( 'sum', box ) ] ) } );
		assert.equal( out.writes.length, 0 );
		assert.equal( out.settings.sgsSummaryPlacement.code, code );
	}
} );

test( 'only the phone width decides: beneath at the phone width and beside on a wide screen is written, the reverse is not', () => {
	const place = everywhere( [ el( 'pay', BUTTON ) ] );
	const phoneBeneath = { 1440: [ el( 'sum', beside ) ], 768: [ el( 'sum', beside ) ], 375: [ el( 'sum', beneath ) ] };
	assert.equal( run( 'sgsSummaryPlacement', { 'place-order': place, summary: phoneBeneath } ).writes.length, 1 );
	const wideBeneath = { 1440: [ el( 'sum', beneath ) ], 768: [ el( 'sum', beneath ) ], 375: [ el( 'sum', above ) ] };
	assert.equal( run( 'sgsSummaryPlacement', { 'place-order': place, summary: wideBeneath } ).writes.length, 0 );
} );

test( 'a summary or button the draft does not draw at the phone width writes nothing (a collapsed summary has no box)', () => {
	const place = everywhere( [ el( 'pay', BUTTON ) ] );
	const hidden = run( 'sgsSummaryPlacement', { 'place-order': place, summary: everywhere( [ el( 'sum', { x: 0, y: 0, w: 0, h: 0 } ) ] ) } );
	assert.equal( hidden.writes.length, 0 );
	assert.equal( hidden.settings.sgsSummaryPlacement.code, 'notDrawn' );
	const wideOnly = run( 'sgsSummaryPlacement', { 'place-order': place, summary: at( 1440, [ el( 'sum', beneath ) ] ) } );
	assert.equal( wideOnly.writes.length, 0 );
	const noButton = run( 'sgsSummaryPlacement', { summary: everywhere( [ el( 'sum', beneath ) ] ) } );
	assert.equal( noButton.writes.length, 0 );
	assert.equal( noButton.settings.sgsSummaryPlacement.code, 'notDrawn' );
} );

test( 'a box that starts where the button ends is beneath it; one that overlaps the button is not', () => {
	const place = everywhere( [ el( 'pay', BUTTON ) ] );
	const touching = { x: 20, y: 952, w: 335, h: 40 };
	assert.equal( run( 'sgsSummaryPlacement', { 'place-order': place, summary: everywhere( [ el( 'sum', touching ) ] ) } ).writes.length, 1 );
	const overlapping = { x: 20, y: 930, w: 335, h: 300 };
	assert.equal( run( 'sgsSummaryPlacement', { 'place-order': place, summary: everywhere( [ el( 'sum', overlapping ) ] ) } ).writes.length, 0 );
} );

test( 'the rule kind is general: any block and parts, the first drawn copy of each, one width', () => {
	const rule = { setting: 'order', value: 'last', whenBelow: { part: 'b', of: 'a', width: 768 } };
	const go = ( reads ) => evaluateModes( { block: 'any/block', rules: [ rule ], rows: [ { attr_name: 'order' } ], reads } );
	const a = el( 'a', { x: 0, y: 0, w: 100, h: 50 } );
	const b = el( 'b', { x: 0, y: 60, w: 100, h: 50 } );
	// An undrawn copy comes first in each list, placed so that reading it would put b anywhere but beneath a.
	const hiddenA = el( 'u', { x: 0, y: 500, w: 0, h: 0 } );
	const hiddenB = el( 'v', { x: 0, y: 0, w: 0, h: 0 } );
	assert.equal( go( { a: at( 768, [ hiddenA, a ] ), b: at( 768, [ hiddenB, b ] ) } ).writes[ 0 ].value, 'last' );
	assert.equal( go( { a: at( 375, [ a ] ), b: at( 375, [ b ] ) } ).writes.length, 0, 'a width the rule does not name is no evidence' );
} );

test( 'a card hidden on a phone is judged at the widest width under the stacking width, when a stacking width is read', () => {
	const rule = rules( 'sgsSummaryPlacement' );
	const reads = { 'place-order': everywhere( [ el( 'pay', BUTTON ) ] ), summary: { 768: [ el( 'sum', beneath ) ], 1440: [ el( 'sum', beside ) ] } };
	const go = ( stacks ) => evaluateModes( { block: BLOCK, rules: rule, rows: [ { attr_name: 'sgsSummaryPlacement' } ], reads, stacks } );
	const stacked = go( { 'summary|step': 1024 } );
	assert.deepEqual( stacked.writes.map( ( w ) => w.value ), [ 'after' ] );
	assert.match( stacked.writes[ 0 ].evidence, /at 768px/ );
	assert.equal( go( {} ).settings.sgsSummaryPlacement.code, 'notDrawn', 'no stacking width: the phone width alone decides' );
} );

test( 'a folded bar above the first step, with no card, puts the summary at the top on a phone', () => {
	const STEP = { x: 16, y: 360, w: 343, h: 300 };
	const bar = el( 'bar', { x: 16, y: 90, w: 343, h: 60 } );
	const reads = { step: at( 375, [ el( 'step', STEP ) ] ), 'summary-bar': at( 375, [ bar ] ) };
	const go = ( more ) => run( 'sgsSummaryOnPhone', { ...reads, ...more } );
	assert.deepEqual( go( {} ).writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsSummaryOnPhone', 'top' ] ] );
	assert.equal( go( { summary: at( 375, [ el( 'sum', beneath ) ] ) } ).settings.sgsSummaryOnPhone.code, 'bothDrawn' );
	assert.equal( go( { 'summary-bar': at( 375, [ el( 'bar', { x: 16, y: 700, w: 343, h: 60 } ) ] ) } ).settings.sgsSummaryOnPhone.code, 'notAbove' );
	assert.equal( go( { 'summary-bar': [] } ).settings.sgsSummaryOnPhone.code, 'notDrawn' );
} );

test( 'sign-in words the draft draws under the contact field get their own line; on the heading row they do not', () => {
	const field = at( 1440, [ el( 'email', { x: 172, y: 420, w: 663, h: 48 } ) ] );
	const go = ( box ) => run( 'sgsLoginPromptPlacement', { 'field-input': field, 'login-prompt': at( 1440, [ el( 'p', box ) ] ) } );
	assert.deepEqual( go( { x: 172, y: 606, w: 300, h: 20 } ).writes.map( ( w ) => w.value ), [ 'below' ] );
	assert.equal( go( { x: 636, y: 370, w: 199, h: 20 } ).settings.sgsLoginPromptPlacement.code, 'notBelow' );
} );

test( 'delivery options the draft draws in the address box join it; two boxes, or one not found, write nothing', () => {
	const box = ( key ) => everywhere( [ el( key, { x: 0, y: 0, w: 600, h: 700 } ) ] );
	const go = ( reads ) => run( 'sgsDeliveryOptionsInAddressStep', reads );
	assert.deepEqual( go( { 'delivery-step': box( 'form>fieldset' ), 'shipping-fields': box( 'form>fieldset' ) } ).writes.map( ( w ) => w.value ), [ true ] );
	assert.equal( go( { 'delivery-step': box( 'form>fieldset#2' ), 'shipping-fields': box( 'form>fieldset' ) } ).settings.sgsDeliveryOptionsInAddressStep.code, 'twoBoxes' );
	assert.equal( go( { 'delivery-step': box( 'form>fieldset' ) } ).settings.sgsDeliveryOptionsInAddressStep.code, 'notDrawn' );
} );

test( 'a setting the framework database does not hold for the block is a gap row, not a write', () => {
	for ( const setting of [ 'sgsOptionHideDot', 'sgsSummaryPlacement' ] ) {
		const out = evaluateModes( { block: BLOCK, rules: rules( setting ), rows: [], reads: {} } );
		assert.equal( out.writes.length, 0 );
		assert.match( out.gaps[ 0 ].what, /holds no such setting/ );
	}
} );

test( 'the locators name every part the two rules read, and the Cart block never writes them', () => {
	const parts = LOCATORS.groups.wc.parts;
	for ( const name of [ 'option-card', 'option-mark', 'place-order', 'summary' ] ) {
		assert.ok( parts[ name ], `part ${ name }` );
	}
	assert.ok( LOCATORS.groups.wc.anchors.optionCards, 'the card anchor that does not need a mark' );
	assert.ok( LOCATORS.groups.wc.anchors.placeOrder );
	assert.equal( MODES.blocks[ 'woocommerce/cart' ].rules.filter( ( r ) => /HideDot|SummaryPlacement/.test( r.setting ) ).length, 0 );
	const mark = parts[ 'option-mark' ].any.map( ( l ) => JSON.stringify( l.match ) );
	assert.ok( mark.some( ( m ) => /"radio"/.test( m ) ) && mark.some( ( m ) => /"square":true/.test( m ) ), 'a radio input or a small square element is a mark' );
} );

test( 'a draft with totals rows takes the blank line away on both blocks; a draft with none writes nothing', () => {
	const reads = { 'totals-item': everywhere( [ el( 'subtotal', { x: 20, y: 600, w: 335, h: 21 }, 'Subtotal £12.00' ) ] ) };
	for ( const block of [ BLOCK, 'woocommerce/cart' ] ) {
		const mine = MODES.blocks[ block ].rules.filter( ( r ) => r.setting === 'sgsTotalsHideEmptyLine' );
		const out = evaluateModes( { block, rules: mine, rows: [ { attr_name: 'sgsTotalsHideEmptyLine' } ], reads } );
		assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsTotalsHideEmptyLine', true ] ], block );
		assert.equal( evaluateModes( { block, rules: mine, rows: [ { attr_name: 'sgsTotalsHideEmptyLine' } ], reads: {} } ).writes.length, 0 );
	}
} );

test( 'the order picture takes the draft\'s drawn width, and no space under it where the draft draws none', () => {
	const picture = { ...el( 'picture', { x: 20, y: 100, w: 72, h: 72 }, '' ), styles: { 'padding-bottom': '0px' } };
	const reads = { 'line-item-image': everywhere( [ picture ] ), 'item-image': everywhere( [ picture ] ) };
	const names = [ 'sgsItemThumbSize', 'sgsItemImageBoxPadding' ];
	const mine = MODES.blocks[ BLOCK ].rules.filter( ( r ) => names.includes( r.setting ) );
	const rows = names.map( ( n ) => ( { attr_name: n, tier_shape: 'tier_object' } ) );
	const out = evaluateModes( { block: BLOCK, rules: mine, rows, reads } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsItemThumbSize', { desktop: '72px' } ], [ 'sgsItemImageBoxPadding', { desktop: { bottom: '0px' } } ] ] );
	assert.equal( evaluateModes( { block: BLOCK, rules: mine, rows, reads: {} } ).writes.length, 0 );
} );

test( 'a draft with order pictures and no count badge hides it; one that draws a badge, or no lines read, writes nothing', () => {
	const mine = MODES.blocks[ BLOCK ].rules.filter( ( r ) => r.setting === 'sgsItemHideQuantityBadge' );
	const rows = [ { attr_name: 'sgsItemHideQuantityBadge' } ];
	const picture = everywhere( [ el( 'picture', { x: 20, y: 100, w: 72, h: 72 }, '' ) ] );
	const run = ( reads ) => evaluateModes( { block: BLOCK, rules: mine, rows, reads } ).writes.map( ( w ) => w.value );
	assert.deepEqual( run( { 'line-item-image': picture } ), [ true ] );
	assert.deepEqual( run( { 'line-item-image': picture, 'item-quantity-badge': everywhere( [ el( 'badge', { x: 80, y: 90, w: 18, h: 18 }, '1' ) ] ) } ), [] );
	assert.deepEqual( run( {} ), [] );
} );
