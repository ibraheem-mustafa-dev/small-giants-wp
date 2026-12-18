// A draft whose other-host request never answers still opens for a part-look read (Eye Care's checkout read of 17 December timed out on the
// page's `load` event and decided none of the surface's settings: lib/part-look-run.mjs::openPage), and a Fill run says on its summary line
// when part-look's draft read was refused (lib/fill-part-look-modes.mjs::partLookRefusals). A local page whose picture request hangs.
// Run: SGS_NO_SITE=1 node --test tests/part-look-open-hanging-load.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { loadChromium } from '../lib/fill-read.mjs';
import { partLookRefusals } from '../lib/fill-part-look-modes.mjs';
import { openPage } from '../lib/part-look-run.mjs';

const PAGE = '<!doctype html><html><body><div id="dc-root"></div><img src="/hang.png"><script>document.getElementById("dc-root").innerHTML="<p id=x>mounted</p>"</script></body></html>';

test( 'MUST FAIL: a page whose picture request never answers opens once its root has mounted, not after the load event', { timeout: 60000 }, async () => {
	const held = [];
	const server = http.createServer( ( req, res ) => {
		if ( '/hang.png' === req.url ) {
			held.push( res );
			return;
		}
		res.writeHead( 200, { 'content-type': 'text/html' } );
		res.end( PAGE );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const opening = openPage( browser, { url: `http://127.0.0.1:${ server.address().port }/`, width: 1440, config: null, loadMs: 1500 } );
		opening.catch( () => {} );
		const opened = await Promise.race( [ opening, new Promise( ( r ) => setTimeout( () => r( null ), 15000 ) ) ] );
		assert.ok( opened, 'the page did not open within 15s while a picture request hung' );
		assert.equal( await opened.page.evaluate( () => document.querySelector( '#x' )?.textContent ), 'mounted' );
		await opened.ctx.close();
	} finally {
		await browser.close();
		held.forEach( ( r ) => r.destroy() );
		server.close();
	}
} );

test( 'MUST FAIL: a refused draft read is named for the run\'s summary line; a read that held is not', () => {
	const notes = [ 'part-look refused checkout: the draft read failed, so none of its settings is decided: page.goto: Timeout 60000ms exceeded.', 'part-look (cart): the draft read failed, so no mode setting is written: boom', 'part-look something else' ];
	assert.equal( partLookRefusals( notes ).length, 2 );
	assert.deepEqual( partLookRefusals( [ 'part-look something else', 'a note' ] ), [] );
} );
