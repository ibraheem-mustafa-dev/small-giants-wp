// lib/apply-space.mjs::spaceRead: a measure is named by its element, so a part that comes and goes (a card of a moving strip sliding
// off the page) costs only its own measures, and the closing check never compares one part with its neighbour.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces } from '../lib/apply-space.mjs';
import { rulesNamed, worseThan } from '../lib/apply-space-close.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}p{margin:0}@keyframes drift{to{transform:translateX(-1px)}}
		.strip{display:flex;animation:drift 100s linear infinite}.strip div{width:120px;background:rgb(200,200,200)}${ css }</style>
		<div class="root"><div class="strip"><div class="card">Alder</div><div>Birch</div></div><p class="one">First line</p><p class="two">Second line</p><p class="three">Third line</p></div>` );
	return p;
};
const read = ( draft, live, rules = [], measure = true ) => closeSpaces( { draft, live, roots: [ { key: 'r', draft: '.root', live: '.root' } ], rules, measure } );
const gone = ( p ) => p.addStyleTag( { content: '.card{margin-left:-700px}' } );

test( 'a card that slides off the page between two readings leaves no other part standing worse', async () => {
	const [ draft, live ] = [ await page( '.one{letter-spacing:2px}.three{letter-spacing:4px}' ), await page( '' ) ];
	const was = ( await read( draft, live ) ).off;
	await gone( live );
	const now = ( await read( draft, live ) ).off;
	assert.deepEqual( worseThan( was, now, 48 ), [] );
	await draft.close();
	await live.close();
} );

test( 'a kept rule names its part as the readings do, so a reading that fails after a card has gone takes back that rule alone', async () => {
	const [ draft, live ] = [ await page( '.three{letter-spacing:4px}' ), await page( '' ) ];
	const rules = [];
	const [ rule ] = ( await read( draft, live, rules, false ) ).kept;
	await gone( live );
	const id = Object.keys( ( await read( draft, live, rules ) ).off.r ).find( ( k ) => k === `${ rule.on.c[ 0 ] }:letter-spacing` );
	assert.equal( id, rule.id );
	assert.equal( rulesNamed( [ { ...rule, width: 1000, view: 'rest' } ], [ { width: 1000, view: 'rest', prop: id } ] ).length, 1 );
	await draft.close();
	await live.close();
} );

test( 'a style element written into the block between two readings, as a saved Custom CSS rule is, moves no part\'s number', async () => {
	const [ draft, live ] = [ await page( '.three{letter-spacing:4px}' ), await page( '' ) ];
	const was = Object.keys( ( await read( draft, live ) ).off.r ).sort();
	await live.evaluate( () => document.querySelector( '.strip' ).before( document.createElement( 'style' ) ) );
	assert.deepEqual( Object.keys( ( await read( draft, live ) ).off.r ).sort(), was );
	await draft.close();
	await live.close();
} );
