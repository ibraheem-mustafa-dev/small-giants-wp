// A draft that draws no pick panel and marks the chosen option by paint alone still gives the buy box's option pill looks: the
// pills are the buttons the shop parts record names as options, and the chosen one is the button painted unlike siblings that all match.
// Run: node tools/run-tests.mjs tests/part-locators-paint-chosen.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const LOC = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const size = ( label, chosen ) => `<button data-dc-tpl="7" style="background:${ chosen ? '#141414' : '#fff' };color:${ chosen ? '#fff' : '#141414' };border:1px solid ${ chosen ? '#141414' : '#ddd' };min-height:50px"><span style="display:block">${ label }</span></button>`;
const group = ( buttons ) => `<div><div><span>Size</span><button style="background:none;border:0">Which size am I?</button></div><div style="display:flex;gap:8px">${ buttons }</div></div>`;
const PAGE = ( buttons ) => `<main data-sc-name="Root"><div><h1>Frame</h1><p>£120.00</p>${ group( buttons ) }<div><button style="background:#141414;color:#fff">Add to basket</button></div></div></main>`;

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

// Only the chosen part's own match is under test: `pickButtons` is stood in by the group's buttons.
async function chosenIn( buttons ) {
	await page.setContent( PAGE( buttons ) );
	const g = LOC.groups.buybox;
	const anchors = { ...g.anchors, pickButtons: { from: 'page', match: { tag: [ 'button' ], has: { tag: [ 'span' ] } } } };
	const shopParts = { 'buybox-option-picker': [ { dc: 'Page', tpl: 7 } ] };
	const parts = { 'pick-pill-chosen': g.parts[ 'pick-pill-chosen' ] };
	const found = await page.evaluate( findPartsInPage, { spec: { anchors, parts, shopParts, rootName: 'Page' }, names: Object.keys( parts ), props: READ_PROPS, pages: {} } );
	return ( found[ 'pick-pill-chosen' ] || [] ).map( ( f ) => f.text );
}

test( 'the button painted unlike its matching siblings is the chosen one', async () => {
	assert.deepEqual( await chosenIn( size( 'S', false ) + size( 'M', true ) + size( 'L', false ) ), [ 'M' ] );
} );

test( 'buttons painted alike give no chosen one', async () => {
	assert.deepEqual( await chosenIn( size( 'S', false ) + size( 'M', false ) + size( 'L', false ) ), [] );
} );

test( 'two buttons cannot show which is chosen by paint', async () => {
	assert.deepEqual( await chosenIn( size( 'S', true ) + size( 'M', false ) ), [] );
} );

test( 'a pressed state the draft declares answers before paint', async () => {
	const pressed = size( 'S', false ).replace( '<button', '<button aria-pressed="true"' );
	assert.deepEqual( await chosenIn( pressed + size( 'M', true ) + size( 'L', false ) ), [ 'S' ] );
} );
