// lib/pairs-page.mjs::playEntrances: a page is scrolled through to its foot before it is read, on the draft and on the clone.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { openLive, playEntrances } from '../lib/pairs-page.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const HTML = '<style>html{scroll-behavior:smooth}body{margin:0}.gap{height:5000px}.wait{opacity:0}</style><div class="gap"></div><p class="wait">Rice</p><script>new IntersectionObserver(([e],o)=>{if(e.isIntersecting){e.target.style.opacity=1;o.disconnect()}}).observe(document.querySelector(".wait"))</script>';
const shown = ( page ) => page.evaluate( () => [ getComputedStyle( document.querySelector( '.wait' ) ).opacity, window.scrollY ] );

test( 'MUST FAIL: a page that glides when scrolled is still scrolled to its foot and back', async () => {
	const page = await browser.newPage();
	await page.setContent( HTML );
	assert.deepEqual( await shown( page ), [ '0', 0 ] );
	await playEntrances( page );
	assert.deepEqual( await shown( page ), [ '1', 0 ] );
	await page.close();
} );

test( 'MUST FAIL: the clone is opened with everything waiting to be scrolled to on show', async () => {
	const page = await openLive( browser, { live: { url: `data:text/html,${ encodeURIComponent( HTML ) }` } }, 1000 );
	assert.deepEqual( await shown( page ), [ '1', 0 ] );
	await page.close();
} );
