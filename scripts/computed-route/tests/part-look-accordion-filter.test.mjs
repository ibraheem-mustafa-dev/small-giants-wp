// Part-look reads the look of an accordion's own filter (data/part-locators.json group `accordionfilter`, surface `accordion-filter`): the
// chip row, a chip at rest and the pressed one, the search box, the label and the mark around it and the count line, each the element a node
// of the tree names in its `draftFilter` (lib/skeleton-rules.mjs::filterParts). Tests marked MUST FAIL fail without the code they name.
// Run: SGS_NO_SITE=1 node --test tests/part-look-accordion-filter.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { READ_PROPS, findPartsInPage, isChosenRow, lookRowsOf, primitive } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { modeWrites, nodePartsOf, partLookSurfacesFor } from '../lib/fill-part-look-modes.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const G = LOC.groups.accordionfilter;
const at = ( tpl ) => [ { dc: 'Help', tpl } ];
const SHOP = { 'accordion-filter-row': at( '19' ), 'accordion-filter-search': at( '18' ), 'accordion-filter-box': at( '13' ), 'accordion-filter-icon': at( '14' ), 'accordion-filter-count': at( '24' ) };
const NAMES = Object.keys( G.parts );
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
const chip = ( words, on ) => `<button data-dc-tpl="21" aria-pressed="${ on }" style="background:${ on ? 'rgb(249, 207, 110)' : 'rgb(255, 250, 240)' }">${ words }</button>`;
const HTML = `<!doctype html><body><div data-sc-name="Root"><main>
	<label data-dc-tpl="13" style="display:block;max-width:640px"><span data-dc-tpl="14" style="color:rgb(1, 2, 3)"><svg width="20" height="20"></svg></span><input data-dc-tpl="18" style="height:62px"></label>
	<div data-dc-tpl="19" style="display:flex;gap:8px">${ chip( 'All', true ) }${ chip( 'Delivery', false ) }${ chip( 'Gifting', false ) }</div>
	<p data-dc-tpl="24" style="font-size:14px">12 answers</p><button aria-pressed="false">Elsewhere</button>
</main></div></body>`;
const read = ( shopParts ) => page.setContent( HTML ).then( () => page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts, rootName: 'Help', shopParts }, names: NAMES, props: READ_PROPS, pages: {} } ) );

test( 'MUST FAIL: each part of the filter is the element the tree names, and a chip at rest is never the pressed one', async () => {
	const r = await read( SHOP );
	assert.deepEqual( r.chip.map( ( i ) => [ i.text, i.styles[ 'background-color' ] ] ), [ [ 'Delivery', 'rgb(255, 250, 240)' ], [ 'Gifting', 'rgb(255, 250, 240)' ] ] );
	assert.deepEqual( r.chipPressed.map( ( i ) => [ i.text, i.styles[ 'background-color' ] ] ), [ [ 'All', 'rgb(249, 207, 110)' ] ] );
	assert.deepEqual( [ 'chips', 'search', 'searchwrap', 'searchicon', 'count' ].map( ( p ) => r[ p ].length ), [ 1, 1, 1, 1, 1 ] );
	assert.equal( r.search[ 0 ].styles.height, '62px' );
	const none = await read( {} );
	assert.ok( NAMES.every( ( p ) => ! none[ p ]?.length ), 'a page whose tree names no filter reads nothing' );
} );

test( 'MUST FAIL: a chip\'s pressed look is read from the pressed chip, and a part with no chosen finder keeps its current rows out', () => {
	const row = ( css_element, css_state ) => ( { css_element, css_property: 'background-color', css_state } );
	assert.equal( isChosenRow( row( 'chip', 'current' ), G ), true );
	assert.equal( isChosenRow( row( 'search', 'current' ), G ), false );
	assert.deepEqual( lookRowsOf( [ row( 'chip', null ), row( 'chip', 'current' ), row( 'search', 'current' ) ], G ).map( ( r ) => [ r.css_element, r.css_state ] ), [ [ 'chip', null ], [ 'chip', 'current' ] ] );
} );

test( 'MUST FAIL: Fill reads the filter wherever an accordion names its elements, and nowhere else', () => {
	const named = { index: 1, name: 'sgs/accordion', node: { name: 'sgs/accordion', draftFilter: { 'accordion-filter-row': { dc: 'Root', tpl: '19' } } } };
	const plain = { index: 0, name: 'sgs/accordion', node: { name: 'sgs/accordion' } };
	const wantedFor = ( nodes ) => partLookSurfacesFor( { nodes, locators: LOC } ).filter( ( w ) => 'accordion-filter' === w.surface );
	assert.equal( wantedFor( [ plain ] ).length, 0 );
	assert.equal( wantedFor( [ plain, named ] ).length, 1 );
	assert.deepEqual( nodePartsOf( { wanted: wantedFor( [ plain, named ] ), locators: LOC, nodes: [ plain, named ] } ), { 'accordion-filter': { 'accordion-filter-row': [ { dc: 'Root', tpl: '19' } ] } } );
	// The look goes to the accordion it was read from alone; a second filter on the page is named in a note, never given the first one's look.
	const other = { index: 2, name: 'sgs/accordion', node: { name: 'sgs/accordion', draftFilter: { 'accordion-filter-row': { dc: 'Root', tpl: '40' } } } };
	const nodes = [ plain, named, other ];
	const flat = nodes.map( ( r ) => ( { name: r.name, attributes: {} } ) );
	const build = { writes: [ { attr: 'filterChipBackground', value: '#fff', part: 'chip', property: 'background-color', draft: { 1440: '#fff' } } ], gaps: [] };
	const out = modeWrites( { results: { 'accordion-filter': { block: 'sgs/accordion', build } }, wanted: wantedFor( nodes ), nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, attrExists: () => true, pairedByFill: () => false } );
	assert.deepEqual( out.writes.map( ( w ) => `${ w.node } ${ w.attr }` ), [ 'n1 filterChipBackground' ] );
	assert.deepEqual( flat.map( ( n ) => n.attributes.filterChipBackground ), [ undefined, '#fff', undefined ] );
	assert.deepEqual( out.lost, [] );
	assert.match( out.notes.join( '\n' ), /accordion-filter: n2 draws the part too, and only n1 was read/ );
} );

test( 'MUST FAIL: the search icon\'s distance from its box\'s start edge is read, however the draft places it', async () => {
	const distance = async ( box, icon ) => {
		await page.setContent( `<!doctype html><body style="margin:0"><div data-sc-name="Root"><main><label data-dc-tpl="13" style="max-width:640px;${ box }"><span data-dc-tpl="14" style="${ icon }"><svg width="20" height="20"></svg></span><input data-dc-tpl="18" style="height:62px"></label></main></div></body>` );
		const r = await page.evaluate( findPartsInPage, { spec: { anchors: G.anchors, parts: G.parts, rootName: 'Help', shopParts: SHOP }, names: [ 'searchicon' ], props: READ_PROPS, pages: {} } );
		return primitive( 'inset-inline-start', r.searchicon[ 0 ].styles );
	};
	assert.equal( await distance( 'display:block;position:relative', 'position:absolute;left:20px;top:50%;transform:translateY(-50%)' ), 20 );
	assert.equal( await distance( 'display:flex;border:2px solid;padding-left:18px', '' ), 20 );
	assert.equal( await distance( 'display:block;position:relative', 'position:absolute;left:0;top:0' ), 0 );
	assert.equal( await distance( 'display:flex;direction:rtl;padding-right:14px', '' ), 14 );
} );
