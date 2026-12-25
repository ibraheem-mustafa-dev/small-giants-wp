// The row a draft marks inside a repeated list is no row's resting look (lib/fill-odd-row.mjs), in headless Chromium over a planted draft.
// Real case: the Indus drawer (2026-12-20), whose first row, Home, is gold on the home page where the other five are white: Fill paired the
// block's item with it and wrote gold for every name. MUST FAIL on the read before it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { statesVocabulary, openDb } from '../lib/db.mjs';
import { markedProps } from '../lib/fill-odd-row.mjs';

const WHITE = 'rgb(255, 255, 255)';
const GOLD = 'rgb(231, 215, 104)';
const nav = ( id, colours, extra = () => '', name = '' ) => `<nav id="${ id }">${ colours.map( ( c, i ) => `<div data-dc-tpl="${ id }1"><button data-dc-tpl="${ id }2" ${ extra( i ) } style="color:${ c }"><span data-dc-tpl="${ id }3" style="color:#0a0;font-size:14px">0${ i + 1 }</span><b data-dc-tpl="${ id }4" style="font-size:24px;${ name }"><span class="sc-interp">Row ${ i + 1 }</span></b></button></div>` ).join( '' ) }</nav>`;
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>#a button:hover{letter-spacing:2px}</style></head><body><main>
${ nav( 'a', [ GOLD, WHITE, WHITE, WHITE ] ) }
${ nav( 'b', [ GOLD, WHITE ] ) }
${ nav( 'c', [ GOLD, WHITE, 'rgb(1, 2, 3)', 'rgb(4, 5, 6)' ] ) }
${ nav( 'd', [ GOLD, GOLD, WHITE, WHITE, WHITE ] ) }
${ nav( 'e', [ GOLD, WHITE, WHITE, WHITE ], ( i ) => `aria-expanded="${ 0 === i }"` ) }
${ nav( 'f', [ GOLD, WHITE, WHITE, WHITE ], () => '', 'color:#0a0' ) }
${ nav( 'g', [ GOLD, WHITE, WHITE, WHITE ] ) }
${ nav( 'h', [ GOLD, WHITE, WHITE, WHITE ], ( i ) => `aria-expanded="${ 0 === i }"` ) }
</main></body></html>`;
const node = ( id ) => ( { name: 'sgs/nav-drawer-menu', draftRef: `#${ id }`, attributes: {}, draftSlots: { '.link': `#${ id } button`, '.name': `#${ id } b` }, ...( 'h' === id ? { draftSlotStates: { '.link': 'open' } } : {} ) } );
const IDS = [ 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h' ];
// The menu block can hold a current colour and border colour on its link and its name; the list at `g` is a block with no current setting (a step list).
const marksOf = ( rec, slot, state ) => ( 'current' === state && rec.index !== 1 + IDS.indexOf( 'g' ) ? [ 'color', 'border-top-color' ] : [] );

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-odd-row-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: IDS.map( node ) } ] ), headless: true, sweep: false, marksOf, states: statesVocabulary( openDb() ).rows } );
} );
after( () => served?.close() );
const at = ( id, slot ) => `${ IDS.indexOf( id ) + 1 }:${ slot }`;
const snap = ( id, slot ) => read.widths[ 1440 ][ at( id, slot ) ];
const current = ( id, slot ) => ( read.states[ 1440 ].looks[ at( id, slot ) ] ?? [] ).filter( ( l ) => 'current' === l.states.join( '' ) );

test( 'MUST FAIL: the part of a marked first row rests in the colour the other rows share, and the marked colour is its current look', () => {
	assert.equal( snap( 'a', '.name' ).styles.color, WHITE );
	assert.equal( snap( 'a', '.link' ).ownColour, WHITE );
	assert.equal( read.declared[ 1440 ][ at( 'a', '.link' ) ].color, WHITE );
	assert.equal( current( 'a', '.link' )[ 0 ]?.declared.color, GOLD );
	assert.equal( current( 'a', '.link' )[ 0 ]?.rendered.color, GOLD );
	assert.deepEqual( Object.keys( current( 'a', '.link' )[ 0 ].declared ), [ 'color' ], 'a border or line nobody draws is no mark' );
	assert.deepEqual( Object.keys( current( 'a', '.name' )[ 0 ].declared ), [ 'color' ], 'nor where its colour follows the words' );
} );

test( 'MUST FAIL: a hover entered on the marked row is compared with that row, so its mark is no hover colour', () => {
	const hover = ( read.states[ 1440 ].looks[ at( 'a', '.link' ) ] ?? [] ).find( ( l ) => 'hover' === l.states.join( '' ) );
	assert.equal( hover?.declared[ 'letter-spacing' ], '2px' );
	assert.equal( hover.declared.color, undefined );
} );

test( 'a wordless row reads the shared colour where its words inherit it and their own where they do not; nothing but paint is taken from another row', () => {
	assert.equal( snap( 'a', '.link' ).styles.color, WHITE );
	assert.equal( snap( 'f', '.link' ).styles.color, 'rgb(0, 170, 0)' );
	assert.equal( snap( 'a', '.name' ).styles[ 'font-size' ], '24px' );
} );

test( 'negative controls: two rows, rows of four colours and a look two rows share are read as drawn', () => {
	for ( const id of [ 'b', 'c', 'd' ] ) {
		assert.equal( snap( id, '.name' ).styles.color, GOLD, id );
		assert.equal( current( id, '.link' ).length, 0, id );
	}
} );

test( 'an open row rests in the closed rows\' colour and has no current look', () => {
	assert.equal( snap( 'e', '.name' ).styles.color, WHITE );
	assert.equal( current( 'e', '.link' ).length, 0 );
} );

test( 'MUST FAIL: a target read in the open state keeps the open row\'s look; its other parts rest in the closed rows\'', () => {
	assert.equal( snap( 'h', '.link' ).ownColour, GOLD );
	assert.equal( read.declared[ 1440 ][ at( 'h', '.link' ) ].color, GOLD );
	assert.equal( snap( 'h', '.name' ).styles.color, WHITE );
} );

test( 'MUST FAIL: a block with no current setting keeps its first row as drawn (a step list\'s coloured first number)', () => {
	assert.equal( snap( 'g', '.name' ).styles.color, GOLD );
	assert.equal( read.declared[ 1440 ][ at( 'g', '.link' ) ].color, GOLD );
	assert.equal( current( 'g', '.link' ).length, 0 );
} );

test( 'the marks a block can hold are its own current settings: on the part, its before layer, and the words below for an inherited property', () => {
	const cal = { settings: {
		itemColourCurrent: { state: 'current', property: 'color', slots: [ '.bar > .item:nth-of-type(1) > .link' ] },
		itemBgCurrent: { state: 'current', property: 'background-color', slots: [ '.bar > .item:nth-of-type(1) > .link::before' ] },
		itemBorderColourCurrent: { state: 'current', property: 'border-color', slot: '.bar > .item > .link' },
		itemOpacity: { state: null, property: 'opacity', slot: '.bar > .item > .link' },
		itemShadowHover: { state: 'hover', property: 'box-shadow', slot: '.bar > .item > .link' },
	} };
	const BORDERS = [ 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color' ];
	assert.deepEqual( markedProps( cal, '.bar > .item:nth-of-type(4) > .link', 'current' ), [ 'color', 'background-color', ...BORDERS ] );
	assert.deepEqual( markedProps( cal, '.bar > .item:nth-of-type(1) > .link > .text', 'current' ), [ 'color' ] );
	assert.deepEqual( markedProps( cal, '.bar > .item > .linker', 'current' ), [] );
	assert.deepEqual( markedProps( cal, '.bar > .item > .link', 'open' ), [] );
	assert.deepEqual( markedProps( null, '.x', 'current' ), [] );
} );
