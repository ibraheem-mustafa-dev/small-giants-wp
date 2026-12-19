// The Checkout look's three marks, read from a draft (Spec 27 FR-30-18c): the line joining numbered steps is hidden where the draft numbers
// its steps and draws no vertical line (data/part-look-modes.json rule, locator `step-connector`, matcher key `vrule`); the radio circle's
// size and border come from the draft's own mark through the look pairing (the `option_radio` table row names the `option-mark` part); the
// step title's fill and padding come from the draft's legend or heading through the same pairing. Planted pages in a headless browser, no site.
// Run: SGS_NO_SITE=1 node --test tests/part-look-checkout-marks.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS, WIDTHS } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const G = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc;
const TABLE = JSON.parse( fs.readFileSync( new URL( '../../../plugins/sgs-blocks/includes/woocommerce/commerce-look/selectors.json', import.meta.url ), 'utf8' ) );
const BLOCK = 'woocommerce/checkout';
const rule = ( setting ) => MODES.blocks[ BLOCK ].rules.filter( ( r ) => r.setting === setting );

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

async function read( html ) {
	await page.setContent( html );
	return page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts }, names: Object.keys( G.parts ), props: READ_PROPS, pages: { checkout: 'Checkout.html' } } );
}
const everywhere = ( found ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, found ] ) );
const reads = ( r, parts ) => Object.fromEntries( parts.map( ( p ) => [ p, everywhere( r[ p ] || [] ) ] ) );
const connector = ( found ) => evaluateModes( { block: BLOCK, rules: rule( 'sgsStepConnector' ), rows: [ { attr_name: 'sgsStepConnector' } ], reads: reads( found, [ 'step', 'step-number', 'step-connector' ] ) } );

// Eye Care's shape: sections led by a heading that holds a number span, no step box and no line.
const SECTION = ( inner = '' ) => `<section style="position:relative"><h2 style="display:flex;gap:12px"><span style="font-size:22px">1</span>Contact</h2><input type="email" autocomplete="email">${ inner }</section>`;
const PAGE = ( ...sections ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><main style="width:900px"><h1>Checkout</h1>${ sections.join( '' ) }<section><h2><span>2</span>Delivery</h2><button type="button">Collect</button></section></main></body>`;
const STRIP = '<div style="position:absolute;left:-24px;top:0;bottom:0;width:1px;background:#ccc"></div>';
const LEFT_BORDER = '<div style="border-left:1px solid #ccc;padding-left:12px;min-height:60px">Details</div>';
const PSEUDO = '<style>.line{position:relative}.line::before{content:"";position:absolute;left:-24px;top:0;bottom:0;border-left:1px solid #ccc}</style>';

test( 'MUST FAIL: a draft that numbers its steps and draws no vertical line has the connector hidden, with the evidence', async () => {
	const r = await read( PAGE( SECTION() ) );
	assert.ok( r[ 'step-number' ].length >= 1, 'the numbers are found' );
	assert.deepEqual( r[ 'step-connector' ], [] );
	const out = connector( r );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsStepConnector', 'hidden' ] ] );
	assert.match( out.writes[ 0 ].evidence, /draws no step-connector at any width/ );
} );

test( 'negative control: a thin strip, a left border on its own, or a pseudo-element line inside a step is a connector and nothing is written', async () => {
	for ( const [ name, html ] of [
		[ 'strip', PAGE( SECTION( STRIP ) ) ],
		[ 'left border', PAGE( SECTION( LEFT_BORDER ) ) ],
		[ 'pseudo-element', PAGE( PSEUDO + SECTION( '<div class="line">Details</div>' ) ) ],
	] ) {
		const r = await read( html );
		assert.ok( r[ 'step-connector' ].length >= 1, `${ name }: the line is found` );
		const out = connector( r );
		assert.equal( out.writes.length, 0, name );
		assert.equal( out.settings.sgsStepConnector.code, 'drawn', name );
	}
} );

test( 'negative control: a boxed card (a border on every side) is no vertical line, and a draft with no step numbers writes nothing', async () => {
	const boxed = await read( PAGE( SECTION( '<div style="border:1px solid #ccc;min-height:60px">Card</div>' ) ) );
	assert.deepEqual( boxed[ 'step-connector' ], [] );
	assert.equal( connector( boxed ).writes.length, 1 );
	const plain = await read( '<!doctype html><body><form><fieldset><legend>1 · Your details</legend><input type="email" autocomplete="email"></fieldset></form></body>' );
	assert.deepEqual( plain[ 'step-number' ], [] );
	const out = connector( plain );
	assert.equal( out.writes.length, 0 );
	assert.equal( out.settings.sgsStepConnector.code, 'notDrawn' );
} );

test( 'a setting the database does not hold, and the Cart block, never write the connector', () => {
	const gap = evaluateModes( { block: BLOCK, rules: rule( 'sgsStepConnector' ), rows: [], reads: {} } );
	assert.equal( gap.writes.length, 0 );
	assert.match( gap.gaps[ 0 ].what, /holds no such setting/ );
	assert.equal( MODES.blocks[ 'woocommerce/cart' ].rules.filter( ( r ) => 'sgsStepConnector' === r.setting ).length, 0 );
	assert.ok( G.parts[ 'step-connector' ] && G.parts[ 'step-number' ] && G.parts.step );
} );

// Mama's shape: labelled fieldsets, delivery buttons that each draw a 22px bordered dot, and legends drawn as chips with padding and a fill.
const MAMAS = `<!doctype html><body style="margin:0;font:16px sans-serif"><form style="width:700px">
<fieldset style="border:2px solid #3A2A22"><legend style="font-size:22px;padding:0 8px;background:#FCEBBE">1 · Your details</legend><input type="email" autocomplete="email"></fieldset>
<fieldset style="border:2px solid #3A2A22"><legend style="font-size:22px;padding:0 8px;background:#FCEBBE">2 · Delivery</legend>
<button type="button" style="display:grid;grid-template-columns:auto 1fr auto;gap:12px;width:400px"><span style="width:22px;height:22px;border-radius:99px;border:2px solid #3A2A22;box-sizing:border-box"></span><span>Tracked 48</span><b>£3.95</b></button>
<button type="button" style="display:grid;grid-template-columns:auto 1fr auto;gap:12px;width:400px"><span style="width:22px;height:22px;border-radius:99px;border:2px solid #3A2A22;box-sizing:border-box"></span><span>Collect</span><b>£0.00</b></button>
</fieldset></form></body>`;
const row = ( attr_name, attr_type, css_property, css_element, is_responsive = 1 ) => ( { attr_name, attr_type, css_property, css_element, css_state: null, css_tier: null, is_responsive, tier_shape: is_responsive ? 'tier_object' : null, enum_values: null, default_value: null } );
const look = ( r, rows ) => buildLook( { block: BLOCK, rows, names: rows.map( ( x ) => x.attr_name ), locators: { anchors: G.anchors, parts: G.parts }, reads: Object.fromEntries( Object.keys( G.parts ).map( ( p ) => [ p, everywhere( r[ p ] || [] ) ] ) ) } );
const valueOf = ( out, attr ) => out.writes.find( ( w ) => w.attr === attr )?.value;

test( 'MUST FAIL: the radio circle takes the draft mark\'s size and border through the option-mark part the table row names', async () => {
	assert.equal( TABLE.rows.option_radio.element, 'option-mark', 'the table row paints the part the draft locator finds' );
	const r = await read( MAMAS );
	assert.equal( r[ 'option-mark' ].length, 2 );
	const out = look( r, [
		row( 'sgsRadioIndicatorWidth', 'object', 'width', 'option-mark' ),
		row( 'sgsRadioIndicatorHeight', 'object', 'height', 'option-mark' ),
		row( 'sgsRadioIndicatorBorder', 'object', 'border', 'option-mark' ),
	] );
	assert.deepEqual( valueOf( out, 'sgsRadioIndicatorWidth' ), { desktop: '22px' } );
	assert.deepEqual( valueOf( out, 'sgsRadioIndicatorHeight' ), { desktop: '22px' } );
	const border = valueOf( out, 'sgsRadioIndicatorBorder' );
	assert.equal( border.desktop.width, '2px' );
	assert.equal( border.desktop.style, 'solid' );
	assert.match( String( border.desktop.colour ), /3a2a22/i );
} );

test( 'the chosen fill is a state setting the route does not read, so it is reported and never written', () => {
	const out = buildLook( { block: BLOCK, rows: [ { ...row( 'sgsRadioIndicatorCheckedFill', 'string', 'background-color', 'option-mark', 0 ), css_state: 'checked' } ], names: [ 'sgsRadioIndicatorCheckedFill' ], locators: { anchors: {}, parts: {} }, reads: {} } );
	assert.equal( out.writes.length, 0 );
	assert.equal( out.settings.sgsRadioIndicatorCheckedFill.code, 'state' );
} );

test( 'MUST FAIL: the step title takes the draft legend\'s fill and padding through the step-title part the table row already names', async () => {
	assert.ok( TABLE.rows.step_title.columns.includes( 'fill' ) && TABLE.rows.step_title.columns.includes( 'padding' ) );
	const r = await read( MAMAS );
	assert.equal( r[ 'step-title' ].length, 2 );
	const out = look( r, [ row( 'sgsStepTitleBackground', 'string', 'background-color', 'step-title', 0 ), row( 'sgsStepTitlePadding', 'object', 'padding', 'step-title' ) ] );
	assert.match( String( valueOf( out, 'sgsStepTitleBackground' ) ), /fcebbe/i );
	assert.deepEqual( valueOf( out, 'sgsStepTitlePadding' ), { desktop: { top: '0px', right: '8px', bottom: '0px', left: '8px' } } );
} );

test( 'negative control: a legend with no fill writes no step title fill', async () => {
	const r = await read( MAMAS.replaceAll( 'background:#FCEBBE', '' ) );
	const out = look( r, [ row( 'sgsStepTitleBackground', 'string', 'background-color', 'step-title', 0 ) ] );
	assert.equal( valueOf( out, 'sgsStepTitleBackground' ), undefined );
} );

// Where the step number sits and whether it ends in a dot (sgsStepNumberPlacement, sgsStepNumberHideDot): Eye Care's draft puts a bare
// number inside each step heading, so WooCommerce's number, which hangs left of the step on a wide block, moves into the title row and
// drops its dot.
const NUMBER_ROWS = [ { attr_name: 'sgsStepNumberPlacement' }, { attr_name: 'sgsStepNumberHideDot' } ];
const numbers = ( found ) => evaluateModes( { block: BLOCK, rules: [ ...rule( 'sgsStepNumberPlacement' ), ...rule( 'sgsStepNumberHideDot' ) ], rows: NUMBER_ROWS, reads: reads( found, [ 'step-title', 'step-number' ] ) } );

test( 'MUST FAIL: a draft that puts a bare number inside each step heading has the number in the title row without its dot', async () => {
	const r = await read( PAGE( SECTION() ) );
	assert.ok( r[ 'step-title' ].length >= 2, 'the headings are found' );
	const out = numbers( r );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'sgsStepNumberPlacement', 'inline' ], [ 'sgsStepNumberHideDot', true ] ] );
	assert.match( out.writes[ 0 ].evidence, /draws step-number/ );
} );

test( 'negative control: a number run into the heading words, a number with a dot, or no number writes neither setting', async () => {
	for ( const [ name, html ] of [
		[ 'run into the words', '<!doctype html><body><form><fieldset><legend>1 · Your details</legend><input type="email" autocomplete="email"></fieldset></form></body>' ],
		[ 'a dot', PAGE( '<section><h2 style="display:flex;gap:12px"><span>1.</span>Contact</h2><input type="email" autocomplete="email"></section>' ).replace( '<span>2</span>', '<span>2.</span>' ) ],
		[ 'no number', '<!doctype html><body><main><section><h2>Contact</h2><input type="email" autocomplete="email"></section><section><h2>Delivery</h2><button type="button">Collect</button></section></main></body>' ],
	] ) {
		const r = await read( html );
		assert.ok( r[ 'step-title' ].length >= 1, `${ name }: the headings are found` );
		assert.deepEqual( r[ 'step-number' ], [], name );
		assert.equal( numbers( r ).writes.length, 0, name );
	}
} );

test( 'MUST FAIL: the step number takes the colour of the draft number through the step-number part the table row names', async () => {
	assert.ok( TABLE.rows.step_number.columns.includes( 'colour' ) );
	const r = await read( PAGE( SECTION() ).replace( '<span style="font-size:22px">1</span>', '<span style="font-size:22px;color:#6F6152">1</span>' ).replace( '<span>2</span>', '<span style="color:#6F6152">2</span>' ) );
	const out = look( r, [ row( 'sgsStepNumberColour', 'string', 'color', 'step-number', 0 ) ] );
	assert.match( String( valueOf( out, 'sgsStepNumberColour' ) ), /6f6152/i );
} );

test( 'the step number settings are the Checkout only, and a setting the database does not hold writes nothing', () => {
	assert.equal( TABLE.rows.step_number.cart, undefined );
	assert.equal( TABLE.rows.numbered_step_title.cart, undefined );
	assert.equal( MODES.blocks[ 'woocommerce/cart' ].rules.filter( ( r ) => /^sgsStepNumber/.test( r.setting ) ).length, 0 );
	const gap = evaluateModes( { block: BLOCK, rules: rule( 'sgsStepNumberPlacement' ), rows: [], reads: {} } );
	assert.equal( gap.writes.length, 0 );
} );

// The space between steps (MM-134, EC-214): the spaced step row (every step but the delivery choice) paints its margin over the step
// row's, so where the draft's steps sit in a column stack with a gap, the spaced step takes that gap as its space below, as the step does.
const STACKED = ( form ) => MAMAS.replace( '<form style="width:700px">', form ).replaceAll( '<fieldset style="border:2px solid #3A2A22">', '<fieldset style="margin:0;border:2px solid #3A2A22">' )
	.replace( '</form>', '<fieldset style="margin:0;border:2px solid #3A2A22"><legend style="font-size:22px;padding:0 8px;background:#FCEBBE">3 · Payment</legend><input type="text" autocomplete="cc-number"></fieldset></form>' );

// A browser draws a fieldset's line through the middle of its legend, so the lines stand further apart than the fieldsets' boxes: half of what
// the legend is taller than the line is added to the 22px gap.
test( 'MUST FAIL: steps stacked 22px apart in a column write the space between their lines on both the step and the spaced step, not the fieldset own 0', async () => {
	const r = await read( STACKED( '<form style="width:700px;display:flex;flex-direction:column;gap:22px">' ) );
	assert.equal( r[ 'step-spaced' ].length, 2, 'the details and payment fieldsets; the delivery fieldset holds the option cards' );
	const rows = [ row( 'sgsStepMargin', 'object', 'margin', 'step' ), row( 'sgsStepSpacedMargin', 'object', 'margin', 'step-spaced' ) ];
	const out = look( r, rows );
	const drop = ( r[ 'step-title' ][ 0 ].box.h - 2 ) / 2;
	assert.ok( drop > 5, `the legend stands ${ drop }px above the line` );
	assert.deepEqual( valueOf( out, 'sgsStepSpacedMargin' ), { desktop: { top: '0px', right: '0px', bottom: `${ 22 + drop }px`, left: '0px' } } );
	assert.deepEqual( valueOf( out, 'sgsStepMargin' ), valueOf( out, 'sgsStepSpacedMargin' ) );
} );

test( 'negative control: steps with no gap between them, or side by side, write the fieldset own margin', async () => {
	for ( const form of [ '<form style="width:700px;display:flex;flex-direction:column">', '<form style="width:1400px;display:flex;gap:22px">' ] ) {
		const r = await read( STACKED( form ) );
		assert.equal( r[ 'step-spaced' ].length, 2, form );
		const out = look( r, [ row( 'sgsStepSpacedMargin', 'object', 'margin', 'step-spaced' ) ] );
		assert.equal( valueOf( out, 'sgsStepSpacedMargin' )?.desktop?.bottom, '0px', form );
	}
} );

// The space under a step heading (EC-214): WooCommerce's step heading sits in a heading box with its own bottom margin, so the draft
// heading's space below goes to the box (sgsStepHeadingContainerMargin) and the heading itself keeps none (heldSpace), not both.
const HEADED = ( margin ) => PAGE( SECTION() ).replace( '<h2 style="display:flex;gap:12px">', `<h2 style="display:flex;gap:12px;margin:${ margin }">` ).replace( '<h2>', `<h2 style="margin:${ margin }">` );
const HEADING_ROWS = [ row( 'sgsStepHeadingMargin', 'object', 'margin', 'step-heading' ), row( 'sgsStepHeadingContainerMargin', 'object', 'margin', 'step-heading-container' ) ];

test( 'MUST FAIL: a step heading 16px above its first field writes the 16px once, on the heading box, and none on the heading', async () => {
	const r = await read( HEADED( '0 0 16px' ) );
	assert.equal( r[ 'step-heading-container' ].length, r[ 'step-heading' ].length );
	const out = look( r, HEADING_ROWS );
	assert.deepEqual( valueOf( out, 'sgsStepHeadingContainerMargin' ), { desktop: { top: '0px', right: '0px', bottom: '16px', left: '0px' } } );
	assert.deepEqual( valueOf( out, 'sgsStepHeadingMargin' ), { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } } );
} );

test( 'negative control: the heading keeps its other sides, a heading with no space below writes 0 on the box, and a part without the flag keeps its bottom margin', async () => {
	const sides = look( await read( HEADED( '8px 4px 24px 2px' ) ), HEADING_ROWS );
	assert.deepEqual( valueOf( sides, 'sgsStepHeadingMargin' ), { desktop: { top: '8px', right: '4px', bottom: '0px', left: '2px' } } );
	assert.equal( valueOf( sides, 'sgsStepHeadingContainerMargin' ).desktop.bottom, '24px' );
	assert.equal( valueOf( look( await read( HEADED( '0' ) ), HEADING_ROWS ), 'sgsStepHeadingContainerMargin' ).desktop.bottom, '0px' );
	const plain = buildLook( { block: BLOCK, rows: [ row( 'aMargin', 'object', 'margin', 'x' ) ], names: [ 'aMargin' ], locators: { anchors: {}, parts: { x: { from: 'page', match: {} } } }, reads: { x: everywhere( [ { key: 'k', tag: 'h2', text: 'x', styles: { ...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( n ) => [ `margin-${ n }`, n === 'bottom' ? '16px' : '0px' ] ) ), 'space:held': '' } } ] ) } } );
	assert.equal( valueOf( plain, 'aMargin' ).desktop.bottom, '16px' );
} );

test( 'MUST FAIL: a held part writes no space below through a margin-bottom setting either', () => {
	const held = ( flag ) => buildLook( { block: BLOCK, rows: [ row( 'aBelow', 'object', 'margin-bottom', 'x' ) ], names: [ 'aBelow' ], locators: { anchors: {}, parts: { x: { from: 'page', match: {} } } }, reads: { x: everywhere( [ { key: 'k', tag: 'h2', text: 'x', styles: { 'margin-bottom': '16px', 'space:held': flag } } ] ) } } );
	assert.deepEqual( valueOf( held( 'true' ), 'aBelow' ), { desktop: '0px' } );
	assert.deepEqual( valueOf( held( '' ), 'aBelow' ), { desktop: '16px' } );
} );

test( 'negative control: a held part keeps the bottom of its padding', () => {
	const styles = { ...Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( n ) => [ `padding-${ n }`, n === 'bottom' ? '10px' : '0px' ] ) ), 'decl:padding-bottom': '10px', 'space:held': 'true' };
	const out = buildLook( { block: BLOCK, rows: [ row( 'aPad', 'object', 'padding', 'x' ) ], names: [ 'aPad' ], locators: { anchors: {}, parts: { x: { from: 'page', match: {} } } }, reads: { x: everywhere( [ { key: 'k', tag: 'h2', text: 'x', styles } ] ) } } );
	assert.equal( valueOf( out, 'aPad' ).desktop.bottom, '10px' );
} );
