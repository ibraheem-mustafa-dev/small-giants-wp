// lib/fill-current-item.mjs::indicatorOfBar, the page-side reader of the underline a draft reveals under the current item (G131, IN-207), against
// planted HTML in a real Chromium: a plain absolute bar at the item's foot is accepted with its insets and the item's padding; a dot, a gradient,
// an in-flow element, a bar far from the foot, a bar with children and a transparent bar are refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { indicatorOfBar } from '../lib/fill-current-item.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const item = ( bar ) => `<style>li{position:relative;width:120px;padding:0 16px 8px;list-style:none}.bar{position:absolute;bottom:0;left:16px;right:16px;height:2px;background:rgb(216,202,80)}</style><ul><li id="i">Home${ bar }</li></ul>`;
const CASES = {
	plain: item( '<span class="bar" data-dc-tpl="m"></span>' ),
	dot: item( '<span class="bar" data-dc-tpl="m" style="left:55px;right:55px;width:6px;height:6px;border-radius:50%"></span>' ),
	shortDash: item( '<span class="bar" data-dc-tpl="m" style="left:16px;right:auto;width:8px"></span>' ),
	gradient: item( '<span class="bar" data-dc-tpl="m" style="background:rgb(216,202,80) linear-gradient(90deg,#d8ca50,#fff)"></span>' ),
	inFlow: item( '<span class="bar" data-dc-tpl="m" style="position:static;display:block"></span>' ),
	transparent: item( '<span class="bar" data-dc-tpl="m" style="background:transparent"></span>' ),
	tall: item( '<span class="bar" data-dc-tpl="m" style="height:20px"></span>' ),
	raised: item( '<span class="bar" data-dc-tpl="m" style="bottom:3px"></span>' ),
	highUp: item( '<span class="bar" data-dc-tpl="m" style="bottom:30px"></span>' ),
	withChild: item( '<span class="bar" data-dc-tpl="m"><i></i></span>' ),
};

test( 'indicatorOfBar accepts a plain absolute bar at the item\'s foot and refuses a dot, a short dash, a gradient, an in-flow element, a transparent, tall, raised or non-empty bar', async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage();
		const got = {};
		for ( const [ name, html ] of Object.entries( CASES ) ) {
			await page.setContent( html );
			got[ name ] = await page.evaluate( indicatorOfBar, [ '#i', 'm' ] );
		}
		assert.deepEqual( got.plain, { height: 2, colour: 'rgb(216, 202, 80)', left: 16, right: 16, bottom: 0, padLeft: 16, padRight: 16 } );
		assert.equal( got.raised.bottom, 3, 'the gap below a bar lifted off the edge' );
		for ( const refused of [ 'dot', 'shortDash', 'gradient', 'inFlow', 'transparent', 'tall', 'highUp', 'withChild' ] ) {
			assert.equal( got[ refused ], null, `${ refused } is not an underline` );
		}
	} finally {
		await browser.close();
	}
} );
