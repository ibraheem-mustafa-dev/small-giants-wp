// The look of a product type's own form, drawn by another view of the shared product template (lib/fill-type-form.mjs).
// money-view.json is that view as the reading saw it on a draft; the pages below are invented.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadChromium } from '../lib/fill-read.mjs';
import { TYPE_FORMS, otherViews, handedOverViews, unreadTypeViews, readChoices, readDraftFields, drawnFields, viewFields, draftPages, discoverTypeForms, typeFormCss, typeFormWrites } from '../lib/fill-type-form.mjs';

const VIEWS = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-type-form/money-view.json', import.meta.url ), 'utf8' ) );
const FORM = TYPE_FORMS[ 0 ];
const LONE = JSON.parse( fs.readFileSync( new URL( './fixtures/lone-picture-space-reads.json', import.meta.url ), 'utf8' ) );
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

const CHOICE_VIEW = '<div style="display:flex;gap:8px"><button style="height:60px">£10</button><button style="height:60px">£20</button></div>';
const AREAS = { ...PROPS, fields: [ 'font-size', 'background-color', 'border-top-left-radius', 'border-top-width', 'row-gap', 'margin-top' ] };
const readView = async ( html ) => {
	const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
	await page.setContent( html );
	const read = await page.evaluate( readChoices, [ FORM.choiceWords, FORM.submitWords, AREAS ] );
	await page.close();
	return read;
};

test( 'the view photo is read as its fit, its padding and its ground, and only a shown product picture counts', async () => {
	const dot = 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%224%22%20height=%223%22/%3E';
	const view = ( picture ) => `<nav><div style="width:800px;height:800px;background-image:url(${ dot })"></div></nav>${ picture }<div>${ CHOICE_VIEW }<button>Add to basket</button></div>`;
	const share = await readView( view( `<div style="width:600px;height:600px;background:#f9d5d3 url(${ dot }) center/66% no-repeat"></div>` ) );
	assert.deepEqual( share.photo, { fit: 'contain', pad: '17%', ground: 'rgb(249, 213, 211)' } );
	const cover = await readView( view( `<div style="width:600px;height:600px;background:url(${ dot }) center/cover"></div>` ) );
	assert.deepEqual( cover.photo, { fit: 'cover', pad: '0px', ground: null } );
	const image = await readView( view( `<div style="background:#eee"><img src="${ dot }" style="width:500px;height:500px;object-fit:contain;padding:20px;box-sizing:border-box"></div>` ) );
	assert.deepEqual( image.photo, { fit: 'contain', pad: '20px', ground: 'rgb(238, 238, 238)' } );
	const none = await readView( view( '<div style="width:600px;height:600px;background:#f00"></div>' ) );
	assert.equal( none.photo, null );
} );

test( 'the room a column keeps under a single picture is read only where the column stands above the choices and holds nothing more', async () => {
	const dot = 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%224%22%20height=%223%22/%3E';
	const shot = `<div style="width:300px;height:300px;background:url(${ dot }) center/cover"></div>`;
	const stacked = async ( column ) => ( await readView( `${ column }<div>${ CHOICE_VIEW }<button>Add to basket</button></div>` ) ).photo.below;
	const column = ( inner, css = '' ) => `<div style="display:flex;flex-direction:column;gap:14px;${ css }">${ inner }</div>`;
	assert.equal( await stacked( column( `${ shot }<div style="display:flex;padding:4px 2px 6px"></div>` ) ), 24, 'the empty thumbnail row and its gap' );
	assert.equal( await stacked( column( `<div style="padding:0">${ shot }</div>`, 'padding-bottom:31px' ) ), 31, 'a column that only pads under a wrapped picture' );
	assert.equal( await stacked( column( shot ) ), undefined, 'no room kept' );
	assert.equal( await stacked( column( `${ shot }<div><button>Photo 2</button></div>` ) ), undefined, 'a drawn thumbnail row is the block row' );
	assert.equal( await stacked( column( `${ shot }<p>Baked to order</p>` ) ), undefined, 'words under the picture are not room' );
	const beside = await readView( `<div style="display:grid;grid-template-columns:300px 300px">${ column( shot, 'padding-bottom:20px' ) }<div>${ CHOICE_VIEW }<button>Add to basket</button></div></div>` );
	assert.equal( beside.photo.below, undefined, 'beside the choices the room moves nothing' );
} );

test( 'the room under a single picture is written as the picture column margin at the widths that keep it', () => {
	const views = Object.fromEntries( Object.entries( VIEWS ).map( ( [ k, v ] ) => [ k, 'hover' === k ? v : { ...v, photo: LONE[ k ] } ] ) );
	const css = typeFormCss( FORM, views );
	const column = `&:has(${ FORM.form }) .sgs-buybox__gallery-col:has(> .product-card__thumbs[hidden]) { margin-bottom: 24px; }`;
	assert.equal( css.split( column ).length, 2, 'written once' );
	const before = css.slice( 0, css.indexOf( column ) );
	assert.match( before.slice( before.lastIndexOf( '@media' ) ), /^@media \(max-width: 767px\) \{/ );
	assert.doesNotMatch( typeFormCss( FORM, VIEWS ), /gallery-col/, 'a view that keeps no room writes none' );
} );

test( 'the photo is written for the type page only, and a picture cut to fill writes no fit', () => {
	const photo = ( p ) => Object.fromEntries( Object.entries( VIEWS ).map( ( [ k, v ] ) => [ k, 'hover' === k ? v : { ...v, photo: p } ] ) );
	const scope = `&:has(${ FORM.form })`;
	const whole = typeFormCss( FORM, photo( { fit: 'contain', pad: '17%', ground: 'rgb(249, 213, 211)' } ) );
	assert.ok( whole.includes( `${ scope } .sgs-buybox__main-photo { box-sizing: border-box; object-fit: contain; padding: 17%; }` ) );
	assert.ok( whole.includes( `${ scope } .product-card__media { background-color: rgb(249, 213, 211); }` ) );
	assert.equal( whole.match( /sgs-buybox__main-photo|product-card__media/g ).length, 2, 'no rule reaches another product' );
	const filled = typeFormCss( FORM, photo( { fit: 'cover', pad: '0px', ground: null } ) );
	assert.doesNotMatch( filled, /sgs-buybox__main-photo|product-card__media/ );
} );

test( 'a view that draws its own field keeps it, and takes the site look only for what it does not draw', async () => {
	const read = await readView( `<div><div>${ CHOICE_VIEW }</div><label>To<input style="border:2px solid #000;border-radius:9px;background:#fff"></label><button>Add to basket</button></div><footer><input style="border-radius:1px"></footer>` );
	assert.equal( read.own.input.length, 1 );
	assert.equal( read.own.textarea.length, 0 );
	const own = { input: [ { 'border-top-left-radius': '9px' } ], textarea: [], label: [], gap: [], space: [] };
	const views = { desktop: { ...VIEWS.desktop, own }, tablet: { ...VIEWS.tablet, own }, mobile: { ...VIEWS.mobile, own }, hover: VIEWS.hover, states: { hover: {}, focus: {} } };
	const tier = { input: { 'border-top-left-radius': '14px' }, textarea: { 'border-top-left-radius': '14px' } };
	const site = { desktop: tier, tablet: tier, mobile: tier, states: { hover: {}, focus: {} } };
	const merged = viewFields( views, site );
	assert.equal( merged.desktop.input[ 'border-top-left-radius' ], '9px' );
	assert.equal( merged.desktop.textarea[ 'border-top-left-radius' ], '14px' );
	const css = typeFormCss( FORM, views, null, site );
	assert.match( css.slice( css.indexOf( `& ${ FORM.input } {` ) ).split( '}' )[ 0 ], /border-radius: 9px;/ );
	assert.match( css.slice( css.indexOf( `& ${ FORM.textarea } {` ) ).split( '}' )[ 0 ], /border-radius: 14px;/ );
	assert.equal( viewFields( VIEWS, site ), site, 'a view that draws no field takes the site look whole' );
} );

test( 'choices that are not buttons are read: radio labels, and blocks that take the pointer', async () => {
	const radios = [ 10, 20, 40 ].map( ( n ) => `<span><input type="radio" name="a" style="position:absolute;opacity:0"><label style="display:block;height:50px;background:#eee">${ n } zł</label></span>` ).join( '' );
	const labelled = await readPage( `<div style="display:flex;gap:8px">${ radios }</div><button>Add to basket</button>` );
	assert.equal( labelled.columns, 3 );
	const tiles = [ 'CHF 40.–', 'CHF 60.–' ].map( ( t ) => `<div style="cursor:pointer;height:50px"><span>${ t }</span></div>` ).join( '' );
	assert.equal( ( await readPage( `<div style="display:flex">${ tiles }</div><button>Add</button>` ) ).columns, 2 );
	assert.equal( await readPage( '<div><div>£10</div><div>£20</div></div><button>Add to basket</button>' ), null, 'plain words are no choice' );
} );

test( 'an amount with its currency before or after is a choice; a size or a bare number is not', () => {
	const words = new RegExp( FORM.choiceWords, 'u' );
	for ( const yes of [ '£10', '€25.00', '40 €', '1 000,00 zł', 'CHF 40.–', '250 kr', 'A$40', 'PLN 1,000' ] ) {
		assert.match( yes, words );
	}
	for ( const no of [ '10', '200g', '3 pack £12', 'XL', '6 ft', 'Other amount' ] ) {
		assert.doesNotMatch( no, words );
	}
} );

test( "the gift card entry names only parts the plugin's form prints", () => {
	const view = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/includes/gift-card/class-gift-card-form-view.php', import.meta.url ), 'utf8' );
	const printed = new Set( [ ...view.matchAll( /class="([^"]*)"/g ) ].flatMap( ( m ) => m[ 1 ].split( /\s+/ ) ) );
	const named = Object.entries( FORM ).filter( ( [ k ] ) => ! /Words$|^type$/.test( k ) ).flatMap( ( [ , v ] ) => [].concat( v ) ).flatMap( ( sel ) => [ ...sel.matchAll( /\.([a-z][\w-]*)/g ) ].map( ( m ) => m[ 1 ] ) );
	assert.ok( named.length > 5 );
	assert.deepEqual( named.filter( ( c ) => ! printed.has( c ) ), [] );
} );
