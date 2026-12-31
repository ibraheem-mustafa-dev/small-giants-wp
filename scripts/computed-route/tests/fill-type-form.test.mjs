// The look of a product type's own form, drawn by another view of the shared product template (lib/fill-type-form.mjs).
// money-view.json is that view as the reading saw it on a draft; the pages below are invented.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadChromium } from '../lib/fill-read.mjs';
import { TYPE_FORMS, otherViews, handedOverViews, unreadTypeViews, readChoices, readDraftFields, drawnFields, draftPages, discoverTypeForms, typeFormCss, typeFormWrites } from '../lib/fill-type-form.mjs';

const VIEWS = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-type-form/money-view.json', import.meta.url ), 'utf8' ) );
const FORM = TYPE_FORMS[ 0 ];
const PROPS = { control: [ 'font-size', 'background-color', 'box-shadow', 'min-height' ], box: [ 'background-color', 'border-top-width' ], head: [ 'font-size', 'text-transform' ] };

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

async function readPage( html ) {
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await page.setContent( html );
	const read = await page.evaluate( readChoices, [ FORM.choiceWords, FORM.submitWords, PROPS ] );
	await page.close();
	return read;
}

test( 'the other views of a surface are its states reached by a query of their own', () => {
	const record = { route: 'Product.dc.html?id=aaa', states: [ { how_to_reach: '?id=aaa' }, { how_to_reach: '?id=bbb' }, { how_to_reach: '?id=ccc | cart' }, { how_to_reach: 'press Add' }, { how_to_reach: '?id=bbb' } ] };
	assert.deepEqual( otherViews( record ), [ '?id=bbb', '?id=ccc' ] );
	assert.deepEqual( otherViews( { route: 'Home.dc.html' } ), [] );
} );

test( 'the reported view: its box, tiles, chosen state, heading, button and hover are written at each width', () => {
	const css = typeFormCss( FORM, VIEWS );
	const at = ( selector ) => css.slice( css.indexOf( `& ${ selector } {` ) ).split( '}' )[ 0 ];
	assert.match( at( FORM.choice ), /font-size: 26px;.*min-height: 72px;/ );
	assert.match( at( FORM.choice ), /border-radius: 20px;/ );
	assert.match( at( FORM.group ), /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); gap: 10px 10px;/ );
	assert.match( at( FORM.chosen ), /transform: matrix\(1, 0, 0, 1, -2, -2\);/ );
	assert.doesNotMatch( at( FORM.chosen ), /font-size/, 'only what choosing changes' );
	assert.match( at( `${ FORM.chosen }::after` ), /content: none;/ );
	assert.doesNotMatch( css, /max-width: \d+px;/, 'the column the form stands in gives its width' );
	assert.match( css, /\.sgs-gift-card-form__submit:hover \{[^}]*transform:/ );
	assert.match( css, /@media \(prefers-reduced-motion: no-preference\)/ );
	assert.doesNotMatch( css, /\.sgs-gift-card-form__radio:hover[^{]*\{/, 'the draft gives the tiles no hover look' );
} );

test( 'the writes go on the buy box as its Custom CSS, and nowhere else', () => {
	const nodes = [ { index: 0, name: 'sgs/container' }, { index: 1, name: 'sgs/buybox' } ];
	const flat = [ { name: 'sgs/container', attributes: {} }, { name: 'sgs/buybox', attributes: {} } ];
	const { writes, notes } = typeFormWrites( { read: [ { form: FORM, query: '?id=bbb', views: VIEWS } ], nodes, flat, refOf: ( n ) => n.name } );
	assert.deepEqual( [ ...new Set( writes.map( ( w ) => w.block ) ) ], [ 'sgs/buybox' ] );
	assert.ok( flat[ 1 ].attributes.sgsCustomCss.includes( FORM.choice ) );
	assert.equal( flat[ 0 ].attributes.sgsCustomCss, undefined );
	assert.equal( notes.length, 1 );
	assert.deepEqual( typeFormWrites( { read: [], nodes, flat, refOf: () => '' } ), { writes: [], notes: [] } );
} );

test( 'nothing is opened without a buy box, without another view, or for a state page', async () => {
	const withPage = async () => assert.fail( 'the draft was opened' );
	const record = { route: 'P.dc.html?id=aaa', states: [ { how_to_reach: '?id=bbb' } ] };
	const read = { url: 'http://draft.invalid/P.dc.html?id=aaa' };
	assert.deepEqual( await discoverTypeForms( { nodes: [ { name: 'sgs/container' } ], record, read, withPage } ), [] );
	assert.deepEqual( await discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record: { route: 'P.dc.html' }, read, withPage } ), [] );
	assert.deepEqual( await discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record, read, opener: {}, withPage } ), [] );
} );

test( 'another view is opened at its own address', async () => {
	const opened = [];
	const withPage = async ( o ) => ( opened.push( o.url ), VIEWS );
	const out = await discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record: { route: 'P.dc.html?id=aaa', states: [ { how_to_reach: '?id=bbb' } ] }, read: { url: 'http://draft.invalid/P.dc.html?id=aaa' }, withPage } );
	assert.deepEqual( opened, [ 'http://draft.invalid/P.dc.html?id=bbb' ] );
	assert.equal( out[ 0 ].query, '?id=bbb' );
} );

test( 'an invented view: euro choices in two columns with no box and no tick are read', async () => {
	const read = await readPage( '<style>.g{display:grid;grid-template-columns:200px 200px;gap:6px 14px}.g button{height:50px;background:#eee;font-size:20px}.g button.on{background:#000}</style><h3>Value</h3><div class="g"><button>€5</button><button class="on">€10</button><button>€25.00</button></div><button>Add to basket</button>' );
	assert.deepEqual( [ read.columns, read.equal, read.rowGap, read.columnGap, read.box, read.tick ], [ 2, true, 6, 14, null, false ] );
	assert.equal( read.rest[ 'min-height' ], '50px' );
	assert.equal( read.chosen[ 'background-color' ], 'rgb(0, 0, 0)' );
	assert.equal( read.submit[ 'font-size' ], '13.3333px' );
} );

test( 'a view of sizes or priced packs is not a choice of amounts', async () => {
	assert.equal( await readPage( '<div><button>200g</button><button>400g</button></div><div><button>3 pack £12</button><button>6 pack £20</button></div><button>Add to basket</button>' ), null );
	assert.equal( await readPage( '<div><button>£40</button></div>' ), null, 'one price is not a choice' );
} );

async function fieldPage( html ) {
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await page.setContent( html );
	const read = await readDraftFields( page );
	await page.close();
	return read;
}

const fieldStyle = ( input, label, extra = '' ) => `<style>label{display:flex;flex-direction:column;font:${ label }}input,textarea{box-sizing:border-box;font:400 16px sans-serif;${ input }}${ extra }</style>`;
const ROUND = 'height:54px;background:#fffaf0;border:2px solid #3a2a22;border-radius:14px;padding:0 16px';
const WHITE = 'height:54px;background:#fff;border:2px solid #3a2a22;border-radius:14px;padding:0 16px';

test( 'the draft field look: each page has one vote, so a long form does not outweigh the other forms', async () => {
	const contact = await fieldPage( `${ fieldStyle( ROUND, '700 15px sans-serif', 'input:hover{border-top-color:#f00}@media(max-width:600px){input{height:48px}}' ) }<label>Name<input></label><label>Note<textarea></textarea></label><input type="search">` );
	const checkout = await fieldPage( fieldStyle( WHITE, '700 15px sans-serif' ) + '<label>A<input></label>'.repeat( 9 ) );
	const signIn = await fieldPage( `${ fieldStyle( ROUND, '700 15px sans-serif' ) }<label>Email<input type="email"></label>` );
	const fields = drawnFields( [ checkout, contact, signIn ] );
	assert.equal( fields.desktop.input[ 'background-color' ], 'rgb(255, 250, 240)' );
	assert.deepEqual( [ fields.desktop.input[ 'min-height' ], fields.desktop.input[ 'border-top-width' ], fields.desktop.input[ 'border-top-left-radius' ] ], [ '54px', '2px', '14px' ] );
	assert.deepEqual( [ fields.desktop.label[ 'font-size' ], fields.desktop.label[ 'font-weight' ] ], [ '15px', '700' ] );
	assert.equal( fields.desktop.textarea[ 'background-color' ], 'rgb(255, 250, 240)' );
	assert.equal( contact.mobile.input[ 0 ][ 'min-height' ], '48px' );
	assert.deepEqual( contact.states.hover, { 'border-top-color': 'rgb(255, 0, 0)' } );
} );

test( 'another draft: its own square fields are written on the type form, per width and on hover', async () => {
	const square = await fieldPage( `${ fieldStyle( 'height:40px;background:#fff;border:1px solid #000;border-radius:0;padding:0 8px', '400 13px serif', 'input:hover{background:#eee}@media(max-width:600px){input{height:46px}}' ) }<label>Name<input></label>` );
	const css = typeFormCss( FORM, VIEWS, null, drawnFields( [ square ] ) );
	const at = ( text, selector ) => text.slice( text.indexOf( `& ${ selector } {` ) ).split( '}' )[ 0 ];
	assert.match( at( css, FORM.input ), /border-width: 1px;.*border-radius: 0px;.*min-height: 40px;/ );
	assert.match( at( css, FORM.label ), /font-size: 13px;/ );
	assert.match( at( css.slice( css.indexOf( '@media' ) ), FORM.input ), /min-height: 46px;/ );
	assert.match( css, new RegExp( `${ FORM.input.replace( /\./g, '\\.' ) }:hover, & ${ FORM.textarea.replace( /\./g, '\\.' ) }:hover \\{ background-color:` ) );
	assert.doesNotMatch( css, /:focus-visible/, 'the draft changes nothing on focus, so the theme ring stands' );
} );

test( 'a draft that draws no form field writes no field rule and says so', async () => {
	const none = await fieldPage( '<input type="search"><input type="checkbox"><p>No forms here</p>' );
	assert.equal( drawnFields( [ none ] ), null );
	assert.equal( drawnFields( [] ), null );
	const flat = [ { name: 'sgs/buybox', attributes: {} } ];
	const { notes } = typeFormWrites( { read: [ { form: FORM, query: '?id=bbb', views: VIEWS, fields: null } ], nodes: [ { index: 0, name: 'sgs/buybox' } ], flat, refOf: ( n ) => n.name } );
	assert.ok( ! flat[ 0 ].attributes.sgsCustomCss.includes( FORM.input ) );
	assert.match( notes[ 1 ], /draws no form field/ );
} );

test( 'the field look is read from the draft pages only', () => {
	assert.deepEqual( draftPages( [ { kind: 'page', route: 'A.dc.html' }, { kind: 'overlay', route: 'B.dc.html' }, { kind: 'page', route: 'A.dc.html' }, { kind: 'page' } ] ), [ 'A.dc.html' ] );
} );

test( 'the field look of the draft pages goes with the type form, and a failed page is not read as none', async () => {
	const record = { route: 'P.dc.html?id=aaa', states: [ { how_to_reach: '?id=bbb' } ] };
	const records = [ { kind: 'page', route: 'Contact.dc.html' }, { kind: 'page', route: 'Home.dc.html' } ];
	const read = { url: 'http://draft.invalid/P.dc.html?id=aaa' };
	const at = ( field ) => ( { input: field, textarea: [], label: [] } );
	const drawn = [ { 'background-color': 'rgb(255, 250, 240)' } ];
	const opened = [];
	const withPage = async ( o ) => ( opened.push( o.url ), o.url.includes( '?id=bbb' ) ? VIEWS : { desktop: at( o.url.includes( 'Contact' ) ? drawn : [] ), tablet: at( [] ), mobile: at( [] ), states: {} } );
	const [ found ] = await discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record, records, read, withPage } );
	assert.deepEqual( opened.slice( 1 ), [ 'http://draft.invalid/Contact.dc.html', 'http://draft.invalid/Home.dc.html' ] );
	assert.equal( found.fields.desktop.input[ 'background-color' ], 'rgb(255, 250, 240)' );
	await assert.rejects( discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record, records, read, withPage: async ( o ) => ( o.url.includes( '?id=bbb' ) ? VIEWS : Promise.reject( new Error( 'page did not load' ) ) ) } ), /did not load/ );
} );

test( 'the room between a label and its box, and between two fields, is read and written with the look', async () => {
	const stacked = await fieldPage( `${ fieldStyle( ROUND, '700 15px sans-serif', 'label{gap:7px}form{display:flex;flex-direction:column;gap:13px;margin:0}' ) }<form><label>Name<input></label><label>Email<input></label><label>Note<textarea></textarea></label></form><form style="margin-top:300px"><label>Far<input></label></form>` );
	assert.deepEqual( [ stacked.desktop.gap, stacked.desktop.space ], [ [ 7, 7, 7, 7 ], [ 13, 13 ] ] );
	const apart = await fieldPage( `${ fieldStyle( ROUND, '700 15px sans-serif', 'label{margin-bottom:4px}input{display:block;margin-bottom:9px}' ) }<label for="a">A</label><input id="a"><label for="b">B</label><input id="b">` );
	assert.deepEqual( [ apart.desktop.gap, apart.desktop.space ], [ [ 4, 4 ], [ 9 ] ] );
	const fields = drawnFields( [ stacked ] );
	const css = typeFormCss( FORM, VIEWS, null, fields );
	const rules = ( selector ) => css.split( `& ${ selector } {` ).slice( 1 ).map( ( r ) => r.split( '}' )[ 0 ] ).join();
	assert.match( rules( FORM.field ), /row-gap: 7px;/ );
	assert.match( rules( FORM.label ), /margin-bottom: 0px;/ );
	assert.match( rules( FORM.form ), /row-gap: 13px;/ );
	assert.equal( drawnFields( [ await fieldPage( '<input>' ) ] ).desktop.space, undefined, 'one field shows no spacing' );
} );

const CATALOGUE = {
	products: [
		{ draftId: 'aaa', type: 'variable', name: 'Picked' },
		{ draftId: 'bbb', type: 'variable', name: 'Money Card' },
		{ draftId: 'ccc', type: 'simple', name: 'Plain' },
		{ draftId: 'ddd', type: 'grouped', name: 'Bundle' },
		{ draftId: 'eee', type: 'variable', name: 'Sized' },
	],
	gaps: [ { draftId: 'bbb', kind: 'open-amount' }, { draftId: 'eee', kind: 'switch' } ],
};
const SHOP = { route: 'P.dc.html?id=aaa', states: [ { how_to_reach: '?id=aaa' }, { how_to_reach: '?id=bbb' }, { how_to_reach: '?id=ccc | ddd | eee' }, { how_to_reach: 'press Add' } ] };
const BUYBOX = { nodes: [ { index: 0, name: 'sgs/buybox' } ], flat: [ { name: 'sgs/buybox', attributes: {} } ], refOf: ( n ) => n.name };

test( 'the handed-over views are those of a shopper-priced or picker-less product, from any listed value', () => {
	assert.deepEqual( handedOverViews( SHOP, CATALOGUE ).map( ( v ) => [ v.query, v.product.name ] ), [ [ '?id=bbb', 'Money Card' ], [ '?id=ddd', 'Bundle' ] ] );
	assert.deepEqual( handedOverViews( SHOP, null ), [] );
} );

test( 'a handed-over view no entry read is listed as unread by name; a read one is not', () => {
	const rows = unreadTypeViews( { ...BUYBOX, record: SHOP, catalogue: CATALOGUE, read: [] } );
	assert.deepEqual( rows.map( ( r ) => [ r.kind, r.slot, r.block ] ), [ [ 'type form', '?id=bbb', 'sgs/buybox' ], [ 'type form', '?id=ddd', 'sgs/buybox' ] ] );
	assert.match( rows[ 1 ].reason, /view \?id=ddd shows "Bundle"/ );
	assert.deepEqual( unreadTypeViews( { ...BUYBOX, record: SHOP, catalogue: CATALOGUE, read: [ { query: '?id=bbb', also: [ '?id=ddd' ] } ] } ), [] );
	assert.deepEqual( unreadTypeViews( { nodes: [ { index: 0, name: 'sgs/container' } ], flat: BUYBOX.flat, refOf: BUYBOX.refOf, record: SHOP, catalogue: CATALOGUE, read: [] } ), [] );
} );

test( 'a second handed-over view of a type already read counts as read', async () => {
	const record = { route: 'P.dc.html?id=aaa', states: [ { how_to_reach: '?id=bbb | ddd' } ] };
	const out = await discoverTypeForms( { nodes: [ { name: 'sgs/buybox' } ], record, catalogue: CATALOGUE, read: { url: 'http://draft.invalid/P.dc.html?id=aaa' }, withPage: async () => VIEWS } );
	assert.equal( out.length, 1 );
	assert.deepEqual( [ out[ 0 ].query, out[ 0 ].also ], [ '?id=bbb', [ '?id=ddd' ] ] );
} );

const CHOICES = '<div class="g"><button style="height:60px;background:#eee">40 €</button><button style="height:60px;background:#000;color:#fff">60 €</button></div>';
const submitOf = async ( after ) => ( await readPage( `<div><div style="background:#fcc">${ CHOICES }</div>${ after }</div><footer><button type="submit" style="height:90px">Sign up</button></footer>` ) ).submit;

test( 'the add button is the view\'s own control, not only the word add', async () => {
	const icon = '<button style="height:80px;background:#000">+</button><button aria-expanded="false" style="height:80px;background:#000">Delivery</button>';
	const link = '<button style="height:70px;background:none;border:0">Size guide</button>';
	// Untyped and saying add, after a text link and a toggle.
	assert.equal( ( await submitOf( `${ icon }${ link }<button style="height:64px;background:#fc0">Add to basket</button>` ) )[ 'min-height' ], '64px' );
	// The submit control, whatever it says.
	assert.equal( ( await submitOf( `<button style="height:30px;background:#eee">Add a note</button><button type="submit" style="height:52px">Send gift</button>` ) )[ 'min-height' ], '52px' );
	// Neither: the tallest painted button beside the choices, not the footer's.
	assert.equal( ( await submitOf( `${ icon }${ link }<button style="height:58px;background:#fc0">Give this card</button><button style="height:40px;background:#eee">Save</button>` ) )[ 'min-height' ], '58px' );
} );
