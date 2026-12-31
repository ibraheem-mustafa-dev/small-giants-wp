// The live side reads a form's later-step elements on the step that draws them (lib/apply-reveal-read.mjs::readLaterSteps).
// Run: node --test tests/apply-later-steps.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readLaterSteps } from '../lib/apply-reveal-read.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const PAGE = `<main><form onsubmit="return false">
<div id="s1"><label>One <input></label></div><div id="s2" hidden><label>Two <input class="two"></label></div>
<div id="s3" hidden><label>Three <input class="three"></label></div>
<button type="button" onclick="const all=[...document.querySelectorAll('[id^=s]')];const at=all.findIndex((s)=>!s.hidden);if(all[at+1]){all[at].hidden=true;all[at+1].hidden=false;all[at+1].querySelector('input').focus();}">Continue</button>
</form></main>`;

const drawn = ( page, items ) => page.evaluate( ( list ) => list.filter( ( i ) => document.querySelector( i.finder )?.getClientRects().length ), items );
const readPage = async ( page, items ) => ( { facts: Object.fromEntries( await page.evaluate( ( list ) => list.map( ( i ) => [ i.key, { focused: document.activeElement === document.querySelector( i.finder ) } ] ), items ) ) } );

test( 'MUST FAIL: each later element is read on the step that draws it, and one no step draws stays unread', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const open = async () => {
			const page = await browser.newPage();
			await page.setContent( PAGE );
			return page;
		};
		const items = [ { key: 'two', finder: '.two' }, { key: 'three', finder: '.three' }, { key: 'none', finder: '.none' } ];
		const read = await readLaterSteps( { open, items, drawn, readPage } );
		assert.deepEqual( read.facts, { two: { focused: false }, three: { focused: false } } );
		assert.deepEqual( await readLaterSteps( { open: () => assert.fail( 'nothing waits, so no page opens' ), items: [], drawn, readPage } ), { facts: {}, animate: [] } );
	} finally {
		await browser.close();
	}
} );
