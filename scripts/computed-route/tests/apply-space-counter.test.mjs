// lib/apply-space.mjs::spaceRead: a number a CSS counter draws in a ::before is a word the visitor reads, as the draft's typed number
// is. Real case: a drawer menu's gold "01" had no partner on the clone, so it was paired by its words with another panel's blue "01"
// and that colour and line height were written onto the drawer's menu.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { selectorKit, spaceRead } from '../lib/apply-space.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const words = async ( html ) => {
	const p = await browser.newPage( { viewport: { width: 800, height: 600 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}li{list-style:none}.menu{counter-reset:item}.menu>div{counter-increment:item;display:flex}
		.orn{display:inline-flex}.orn::before{content:counter(item,decimal-leading-zero) / "";color:gold}
		.roman .orn::before{content:counter(item,upper-roman) "."}.mark::before{content:"›";display:block}
		ol::before{content:"";}ol li{display:list-item}ol li span{display:block}ol li span::before{content:counter(list-item,lower-alpha) ")";display:block}</style><div class="root">${ html }</div>` );
	const { items } = ( await p.evaluate( spaceRead, { roots: [ { key: 'r', finder: '.root' } ], resolveSrc: resolveFinder.toString(), kitSrc: selectorKit.toString() } ) ).r;
	await p.close();
	return items.filter( ( i ) => 'words' === i.kind ).map( ( i ) => ( { name: i.name, sel: i.sel, colour: i.look.color } ) );
};
const ROW = '<div><span class="orn"></span><b>About</b></div>';

test( 'MUST FAIL: each counter number is read as the words it shows, on its ::before', async () => {
	const got = await words( `<div class="menu">${ ROW }<div style="display:none"><span class="orn"></span></div>${ ROW }</div><div class="menu">${ ROW }</div>` );
	const numbers = got.filter( ( w ) => /^\d+$/.test( w.name ) );
	assert.deepEqual( numbers.map( ( w ) => w.name ), [ '01', '02', '01' ] );
	assert.ok( numbers.every( ( w ) => w.sel.endsWith( '::before' ) && 'rgb(255, 215, 0)' === w.colour ) );
} );

test( 'MUST FAIL: other counter styles, a string beside the counter and a list\'s own counter are read as drawn', async () => {
	const got = await words( `<div class="menu roman">${ ROW }${ ROW }</div><ol start="3"><li><span>one</span></li><li><span>two</span></li></ol>` );
	assert.deepEqual( got.map( ( w ) => w.name ).filter( ( n ) => /[.)]$/.test( n ) ), [ 'I.', 'II.', 'c)', 'd)' ] );
} );

test( 'a one-character mark typed into a pseudo element is still no word', async () => {
	const got = await words( '<p class="mark">Next</p>' );
	assert.deepEqual( got.map( ( w ) => w.name ), [ 'Next' ] );
} );

test( 'MUST FAIL: words inside a closed disclosure are not drawn, so they pair with nothing', async () => {
	const got = await words( '<details><summary>More</summary><p>Inside</p></details><details open><summary>Less</summary><p>Shown</p></details>' );
	assert.deepEqual( got.map( ( w ) => w.name ), [ 'More', 'Less', 'Shown' ] );
} );
