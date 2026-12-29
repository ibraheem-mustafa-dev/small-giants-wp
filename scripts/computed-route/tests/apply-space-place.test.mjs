// The space over a block's first words, where the block paints no box: judged by where the words stand in the block round it.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSpaces, ruleText } from '../lib/apply-space.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const { chromium } = await loadChromium();
const browser = await chromium.launch();
after( () => browser.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p{margin:0}${ css }</style>${ body }` );
	return p;
};
const bar = { key: 'bar', draft: '.bar', live: '.bar' };
const menu = { key: 'menu', draft: '.menu', live: '.menu' };
const run = async ( { draft, clone, body, roots = [ bar, menu ] } ) => {
	const d = await page( draft, body );
	const l = await page( clone, body );
	const rules = [];
	await closeSpaces( { draft: d, live: l, roots, rules } );
	await d.close();
	await l.close();
	return rules.map( ruleText );
};
const body = '<div class="bar"><div class="menu"><p class="sgs-m__link">Home</p></div></div>';
const css = ( tall, more = '' ) => `.bar{display:flex;align-items:center;height:84px}.menu{display:flex;align-items:center;${ tall ? 'height:84px' : '' }}${ more }`;

test( 'MUST FAIL: words centred by the bar, where the draft centres them in a menu as tall as the bar, are left', async () => {
	assert.deepEqual( await run( { draft: css( true ), clone: css( false ), body } ), [] );
} );

test( 'second case: the same words on a page nobody measures round them', async () => {
	assert.deepEqual( await run( { draft: css( true ), clone: css( false ), body, roots: [ menu ] } ), [] );
} );

test( 'the opposite: words standing too high in a menu that paints no box are moved to the draft\'s place', async () => {
	const top = ( n ) => `.bar{height:84px}.sgs-m__link{padding-top:${ n }px}`;
	const rules = await run( { draft: top( 0 ) + '.menu{padding-top:20px}', clone: top( 0 ) + '.menu{padding-top:8px}', body } );
	assert.equal( rules.length, 1, rules.join() );
	assert.match( rules[ 0 ], /20px|12px/ );
} );

test( 'the opposite: in a menu that paints its own box the space inside that box is closed', async () => {
	const ground = '.menu{background:#eee}';
	const rules = await run( { draft: css( true, ground ), clone: css( false, ground ), body } );
	assert.ok( rules.some( ( r ) => /(margin|padding)-/.test( r ) ), rules.join() );
} );

test( 'invented case: words that start off their place are not taken further from it', async () => {
	const off = 'p{position:relative;top:-2px}';
	assert.deepEqual( ( await run( { draft: css( true ), clone: css( false, off ), body } ) ).filter( ( r ) => /(margin|padding)-(top|bottom):(1|2|3|4|5|6)\d/.test( r ) ), [] );
} );
