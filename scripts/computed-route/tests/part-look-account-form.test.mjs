// The account sign-in form's spacing (EC-184 to 186): a label that holds its field draws the space between its words and the field
// inside itself, which the label gap holds as the label's bottom margin (`label:gap`, lib/fill-part-look-page.mjs::labelGap); the
// form's rows sit apart by its row gap (`row-gap`, a length lib/fill-part-look.mjs reads); and the account's labels go above their
// fields where every label the draft draws sits above its field (data/part-look-modes.json sgs/account labelPosition). Tests marked
// MUST FAIL fail without the change they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-account-form.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { buildLook, findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const FORM = ( label = 'display:flex;flex-direction:column;gap:6px', form = 'display:flex;flex-direction:column;gap:14px' ) => `<!doctype html><body style="margin:0;font:16px sans-serif">
<form style="${ form };padding:40px 44px;width:400px">
	<h2 style="margin:0 0 4px">Sign in</h2>
	<label style="${ label };font-size:13px">Email<input type="email" style="height:48px;margin:0"></label>
	<label style="${ label };font-size:13px">Password<input type="password" style="height:48px;margin:0"></label>
	<label style="display:flex;gap:10px"><input type="checkbox">Keep me signed in</label>
	<label for="x" style="font-size:13px">Apart</label><input id="x" type="text" style="margin-top:20px">
</form></body>`;
const PARTS = { labels: { from: 'page', match: { tag: [ 'label' ] } }, form: { from: 'page', match: { tag: [ 'form' ] } } };
const ROW = ( attr, prop, part ) => ( { attr_name: attr, attr_type: 'object', css_property: prop, css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null } );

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
	return page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: PARTS }, names: Object.keys( PARTS ), props: READ_PROPS, pages: {} } );
}
const look = ( rows, reads ) => buildLook( { block: 'sgs/account', rows, names: rows.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: Object.fromEntries( Object.keys( reads ).map( ( p ) => [ p, { from: 'page', match: {} } ] ) ) }, reads } );
const atAll = ( list ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, list ] ) );

test( 'MUST FAIL: a label holding its field below its words reads the space between them; the label gap takes it', async () => {
	const r = await read( FORM() );
	const gaps = r.labels.map( ( l ) => l.styles[ 'label:gap' ] );
	assert.equal( gaps[ 0 ], '6px' );
	assert.equal( gaps[ 1 ], '6px' );
	const out = look( [ ROW( 'labelGap', 'margin-bottom', 'fieldLabel' ) ], { fieldLabel: atAll( r.labels.slice( 0, 2 ) ) } );
	assert.deepEqual( out.writes.find( ( w ) => 'labelGap' === w.attr ).value, { desktop: '6px' } );
} );

test( 'MUST FAIL: the label gap is measured from the bottom of the words\' line, not of their glyphs (a 13px label on a 1.5 line height with a 6px column gap is 6px, not 8.5px)', async () => {
	const tall = ( await read( FORM().replace( /font-size:13px/g, 'font-size:13px;line-height:1.5' ) ) ).labels;
	assert.equal( tall[ 0 ].styles[ 'label:gap' ], '6px' );
	assert.equal( tall[ 1 ].styles[ 'label:gap' ], '6px' );
	// Negative control: words on a normal line height keep the plain distance, and a two-line label measures from its last line.
	const normal = ( await read( FORM() ) ).labels;
	assert.equal( normal[ 0 ].styles[ 'label:gap' ], '6px' );
	const wrapped = ( await read( FORM().replace( /font-size:13px/g, 'font-size:13px;line-height:1.5;width:40px' ) ) ).labels;
	assert.equal( wrapped[ 0 ].styles[ 'label:gap' ], '6px' );
	const grid = ( await read( FORM( 'display:grid;gap:6px' ).replace( /font-size:13px/g, 'font-size:13px;line-height:1.5' ) ) ).labels;
	assert.equal( grid[ 0 ].styles[ 'label:gap' ], '6px' );
	// A label that is no flex column measures from the bottom of its words' line (half the line height's extra above and below the glyphs).
	const block = ( await read( '<!doctype html><body style="margin:0;font:13px/1.5 sans-serif"><label style="display:block">Email<input type="email" style="display:block;margin-top:6px;height:48px"></label></body>' ) ).labels;
	const twoLines = ( await read( '<!doctype html><body style="margin:0;font:13px/1.5 sans-serif"><label style="display:block;width:44px">Email address<input type="email" style="display:block;margin-top:6px;height:48px"></label></body>' ) ).labels;
	assert.ok( Math.abs( parseFloat( twoLines[ 0 ].styles[ 'label:gap' ] ) - 6 ) <= 0.5, `a two-line block label measures ${ twoLines[ 0 ].styles[ 'label:gap' ] } from its last line` );
	assert.ok( Math.abs( parseFloat( block[ 0 ].styles[ 'label:gap' ] ) - 6 ) <= 0.5, `a block label measures ${ block[ 0 ].styles[ 'label:gap' ] }` );
} );

test( 'negative control: a tick label, a label beside its field and a label that holds no field read no gap; a stated margin wins', async () => {
	const r = await read( FORM() );
	assert.equal( r.labels[ 2 ].styles[ 'label:gap' ], '', 'a tick box label holds no text field' );
	assert.equal( r.labels[ 3 ].styles[ 'label:gap' ], '', 'a label that names its field with for= holds none, so its own margin is its gap' );
	assert.equal( ( await read( FORM( 'display:flex;gap:6px' ) ) ).labels[ 0 ].styles[ 'label:gap' ], '', 'words beside the field are no gap above it' );
	assert.equal( ( await read( FORM( 'display:flex;flex-direction:column;gap:0' ) ) ).labels[ 0 ].styles[ 'label:gap' ], '', 'a field right under the words has no gap' );
	assert.equal( ( await read( '<!doctype html><body style="margin:0;font:13px sans-serif"><label style="display:block">Email<input type="email" style="display:block;margin:0;height:48px"></label></body>' ) ).labels[ 0 ].styles[ 'label:gap' ], '', 'a block label with its field right under the words has no gap' );
	await page.setContent( '<!doctype html><body><div style="display:flex;flex-direction:column;gap:6px">Name<input type="text"></div></body>' );
	const box = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { box: { from: 'page', match: { tag: [ 'div' ] } } } }, names: [ 'box' ], props: READ_PROPS, pages: {} } );
	assert.equal( box.box[ 0 ].styles[ 'label:gap' ], '', 'words above a field in a box that is no label are no label gap' );
	const margin = await read( FORM( 'display:flex;flex-direction:column;gap:6px;margin-bottom:9px' ) );
	const out = look( [ ROW( 'labelGap', 'margin-bottom', 'fieldLabel' ) ], { fieldLabel: atAll( margin.labels.slice( 0, 2 ) ) } );
	assert.deepEqual( out.writes.find( ( w ) => 'labelGap' === w.attr ).value, { desktop: '9px' } );
} );

test( 'MUST FAIL: a heading the form\'s column puts a gap under adds it to its own bottom margin (EC-185: 4px margin and the 14px gap are the draft\'s 18px)', async () => {
	await page.setContent( FORM().replace( '<h2 style="margin:0 0 4px">', '<h2 style="margin:0 0 4px">' ) );
	const found = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { heading: { from: 'page', match: { tag: [ 'h2' ] }, stackGapBelow: true } } }, names: [ 'heading' ], props: READ_PROPS, pages: {} } );
	assert.equal( found.heading[ 0 ].styles[ 'stack:gap-below' ], '14px' );
	const out = look( [ ROW( 'authPanelHeadingMargin', 'margin-bottom', 'heading' ) ], { heading: atAll( found.heading ) } );
	assert.deepEqual( out.writes.find( ( w ) => 'authPanelHeadingMargin' === w.attr )?.value, { desktop: '18px' } );
	const asBox = look( [ { ...ROW( 'headingBox', 'margin', 'heading' ), attr_type: 'object', tier_shape: 'tier_object' } ], { heading: atAll( found.heading ) } ).writes.find( ( w ) => 'headingBox' === w.attr )?.value;
	assert.equal( JSON.stringify( asBox ).includes( '18px' ), true, `a margin written as four sides holds the 18px under the heading: ${ JSON.stringify( asBox ) }` );
	// Negative controls: a part the locator does not flag reads no gap; a heading with nothing after it, or in a form that draws no gap, adds none.
	const plain = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { heading: { from: 'page', match: { tag: [ 'h2' ] } } } }, names: [ 'heading' ], props: READ_PROPS, pages: {} } );
	assert.equal( plain.heading[ 0 ].styles[ 'stack:gap-below' ], '' );
	assert.deepEqual( look( [ ROW( 'authPanelHeadingMargin', 'margin-bottom', 'heading' ) ], { heading: atAll( plain.heading ) } ).writes.find( ( w ) => 'authPanelHeadingMargin' === w.attr )?.value, { desktop: '4px' } );
	await page.setContent( '<!doctype html><body><form style="display:flex;flex-direction:column;gap:14px"><input><h2 style="margin:0 0 4px">Last</h2></form></body>' );
	const last = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { heading: { from: 'page', match: { tag: [ 'h2' ] }, stackGapBelow: true } } }, names: [ 'heading' ], props: READ_PROPS, pages: {} } );
	assert.equal( last.heading[ 0 ].styles[ 'stack:gap-below' ], '' );
	const block = await read( FORM( undefined, 'display:block' ) );
	await page.setContent( FORM( undefined, 'display:block' ) );
	const flat = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts: { heading: { from: 'page', match: { tag: [ 'h2' ] }, stackGapBelow: true } } }, names: [ 'heading' ], props: READ_PROPS, pages: {} } );
	assert.equal( flat.heading[ 0 ].styles[ 'stack:gap-below' ], '' );
	assert.ok( block.form.length > 0 );
} );

test( 'MUST FAIL: the form\'s row gap is a look the route reads and writes', async () => {
	const r = await read( FORM() );
	const out = look( [ ROW( 'loginFormRowGap', 'row-gap', 'loginRow' ) ], { loginRow: atAll( r.form ) } );
	assert.deepEqual( out.writes.find( ( w ) => 'loginFormRowGap' === w.attr )?.value, { desktop: '14px' } );
	// Negative control: a form drawn as a plain block has no row gap to write.
	const block = await read( FORM( undefined, 'display:block' ) );
	assert.equal( look( [ ROW( 'loginFormRowGap', 'row-gap', 'loginRow' ) ], { loginRow: atAll( block.form ) } ).writes.find( ( w ) => 'loginFormRowGap' === w.attr ), undefined );
} );

test( 'MUST FAIL: the account\'s labels go above their fields where every label the draft draws sits above its field', () => {
	const rules = MODES.blocks[ 'sgs/account' ].rules;
	const rows = [ { attr_name: 'labelPosition' }, { attr_name: 'hideUnofferedTabs' } ];
	const at = ( vals ) => ( { fieldLabel: { 1440: vals.map( ( v ) => ( { styles: { 'label:above': v } } ) ) } } );
	const label = ( reads ) => evaluateModes( { block: 'sgs/account', rules, rows, reads } ).writes.filter( ( w ) => 'labelPosition' === w.attr ).map( ( w ) => w.value );
	assert.deepEqual( label( at( [ 'true', 'true' ] ) ), [ 'above' ] );
	// Negative controls: one label beside its field, or a draft with no labels, leaves WooCommerce's placement.
	assert.deepEqual( label( at( [ 'true', 'false' ] ) ), [] );
	assert.deepEqual( label( {} ), [] );
} );

const wideOnly = ( list ) => ( { 1440: list } );
const evalRule = ( setting, reads ) => evaluateModes( { block: 'sgs/account', rules: MODES.blocks[ 'sgs/account' ].rules.filter( ( r ) => setting === r.setting ), rows: [ { attr_name: setting } ], reads } );
const box = { w: 400, h: 300, x: 0, y: 0 };

test( 'MUST FAIL: a draft whose forms draw no password strength bar hides WooCommerce\'s (EC-285); one that draws a bar keeps it', () => {
	const forms = { authForm: wideOnly( [ { box, styles: {} }, { box, styles: {} } ] ) };
	assert.deepEqual( evalRule( 'registerHidePasswordStrength', forms ).writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'registerHidePasswordStrength', true ] ] );
	assert.deepEqual( evalRule( 'registerHidePasswordStrength', { ...forms, passwordStrength: wideOnly( [ { box, styles: {} } ] ) } ).writes, [], 'a draft that draws a bar keeps the default' );
	assert.deepEqual( evalRule( 'registerHidePasswordStrength', {} ).writes, [], 'forms the read did not find are no evidence of an absence' );
} );

test( 'MUST FAIL: the cap the draft\'s code states for its details form is the block\'s form width (EC-233, EC-235)', () => {
	const form = ( decl ) => ( { detailsFormBox: wideOnly( [ { box, styles: { 'decl:max-width': decl } } ] ) } );
	assert.deepEqual( evalRule( 'accountFormMaxWidth', form( '640px' ) ).writes.map( ( w ) => w.value ), [ { desktop: '640px' } ] );
	// Negative controls: no stated cap, a cap against the viewport, or no form read, writes nothing.
	assert.deepEqual( evalRule( 'accountFormMaxWidth', form( '' ) ).writes, [] );
	assert.deepEqual( evalRule( 'accountFormMaxWidth', form( '100%' ) ).writes, [] );
	assert.deepEqual( evalRule( 'accountFormMaxWidth', {} ).writes, [] );
} );

test( 'MUST FAIL: the cap on each sign-in panel is the width the draft draws it at, per device (EC-233, EC-256)', () => {
	const cell = ( w ) => ( { box: { w, h: 400, x: 0, y: 0 }, styles: {} } );
	const reads = { authPairCell: { 1440: [ cell( 496.5 ), cell( 496.5 ) ], 768: [ cell( 662 ) ], 375: [ cell( 333 ) ] } };
	assert.deepEqual( evalRule( 'authPairCellMaxWidth', reads ).writes.map( ( w ) => w.value ), [ { desktop: '496.5px', tablet: '662px', mobile: '333px' } ] );
	assert.deepEqual( evalRule( 'authPairCellMaxWidth', {} ).writes, [], 'negative: panels the read did not find write nothing' );
} );


test( 'MUST FAIL: a top margin read as one side takes the space the column draws above the part (a hint 6px under its field, with a margin of its own of 0)', async () => {
	await page.setContent( '<!doctype html><body style="margin:0"><label style="display:flex;flex-direction:column;gap:6px">Password<input type="password"><span>8 characters or more</span></label></body>' );
	const spec = ( flags ) => ( { anchors: {}, parts: { registerHint: { from: 'page', match: { tag: [ 'span' ] }, ...flags } } } );
	const found = ( flags ) => page.evaluate( findPartsInPage, { spec: spec( flags ), names: [ 'registerHint' ], props: READ_PROPS, pages: {} } );
	const rows = [ ROW( 'registerHintMarginTop', 'margin-top', 'registerHint' ), ROW( 'registerHintMarginBottom', 'margin-bottom', 'registerHint' ) ];
	const written = async ( flags ) => Object.fromEntries( look( rows, { registerHint: atAll( ( await found( flags ) ).registerHint ) } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.deepEqual( await written( { stackGapBefore: true } ), { registerHintMarginTop: { desktop: '6px' }, registerHintMarginBottom: { desktop: '0px' } } );
	// Negative control: a part the locator does not flag reads its own margin.
	assert.deepEqual( ( await written( {} ) ).registerHintMarginTop, { desktop: '0px' } );
} );

test( 'MUST FAIL: with no frame holding both panels, a panel filling the box that holds it is written as 100%, a narrower one keeps its px', () => {
	const rule = [ MODES.blocks[ 'sgs/account' ] ].flat().flatMap( ( v ) => v.rules ?? v ).find( ( r ) => 'authPairCellMaxWidth' === r.setting );
	const rows = [ { attr_name: 'authPairCellMaxWidth', attr_type: 'object', tier_shape: 'tier_object', is_responsive: 1 } ];
	const at = ( x, w ) => [ { box: { x, y: 0, w, h: 400 }, styles: {} } ];
	const value = ( holder ) => evaluateModes( {
		block: 'sgs/account',
		rules: [ rule ],
		rows,
		reads: { authPairCell: { 1440: at( 40, 566 ), 768: at( 40, 636 ), 375: at( 20, 295 ) }, authCellBox: holder },
	} ).writes.find( ( w ) => 'authPairCellMaxWidth' === w.attr )?.value;
	assert.deepEqual( value( { 1440: at( 40, 566 ), 768: at( 40, 636 ), 375: at( 20, 295 ) } ), { desktop: '100%' } );
	assert.deepEqual( value( { 1440: at( 40, 900 ), 768: at( 40, 700 ), 375: at( 20, 335 ) } ), { desktop: '566px', tablet: '636px', mobile: '295px' } );
} );
