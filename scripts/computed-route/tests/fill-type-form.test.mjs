// The look of a product type's own form, drawn by another view of the shared product template (lib/fill-type-form.mjs).
// money-view.json is that view as the reading saw it on a draft; the pages below are invented.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadChromium } from '../lib/fill-read.mjs';
import { TYPE_FORMS, otherViews, readChoices, discoverTypeForms, typeFormCss, typeFormWrites } from '../lib/fill-type-form.mjs';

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
	assert.match( at( FORM.form ), /max-width: 574px;/ );
	assert.match( css, /@media[^{]*\{[^@]*\.sgs-gift-card-form \{ max-width: none; \}/, 'full width where the draft stacks' );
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
