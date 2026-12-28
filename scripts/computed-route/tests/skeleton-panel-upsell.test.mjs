// The one-product offer inside the basket panel (lib/skeleton-panel-gift.mjs::panelUpsellPass): it is read as the basket page's is and
// written as the upsell settings of every panel basket. Planted drafts; no site.
// Run: SGS_NO_SITE=1 node --test tests/skeleton-panel-upsell.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { panelUpsellPass } from '../lib/skeleton-panel-gift.mjs';
import { expandGroups } from '../lib/part-locator-groups.mjs';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const offer = ( words, script = 'Sample Box' ) => `<sc-if value="{{ showUpsell }}"><div><img src="a.jpg" alt=""><div><div>Add a ${ script } for a friend</div><div>${ words }</div></div><button onClick="{{ addExtra }}">Add</button></div></sc-if>`;
const draft = ( { words = '3 biscuits · £5, postage included', name = 'Sample Box', stands = 'position:fixed', box = null } = {} ) => `<x-dc>
<aside style="${ stands };top:0">
  <sc-for list="{{ items }}" as="it"><div><span>{{ it.name }}</span></div></sc-for>
  ${ box ?? offer( words, name ) }
  <a href="Checkout.dc.html">Checkout</a>
</aside>
</x-dc>
<script type="text/x-dc" data-dc-script>
class P {
  renderVals() {
    return { showUpsell: true, addExtra: () => M.cart.add( { name: '${ name }', price: 5 } ) };
  }
}
</script>`;

const run = ( source, products = [ { id: 41, title: 'Sample Box', type: 'simple' } ], cart = {} ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'upsell-' ) );
	fs.writeFileSync( path.join( dir, 'Head.dc.html' ), source );
	const tree = [ { name: 'sgs/cart', attributes: { ...cart }, draftRef: { tpl: 'Root>Head@3#0/9#0' }, innerBlocks: [] } ];
	const out = panelUpsellPass( { tree, draftDir: dir, mainFile: 'Home.dc.html', products } );
	fs.rmSync( dir, { recursive: true, force: true } );
	return { ...out, cart: tree[ 0 ].attributes };
};

// MUST FAIL without the pass.
test( 'the panel offer is the basket\'s upsell, its product the site\'s', () => {
	const { cart, placed } = run( draft() );
	assert.deepEqual( cart, { upsellProductId: 41, upsellTitle: 'Add a Sample Box for a friend', upsellText: '3 biscuits · {price}, postage included', upsellButtonLabel: 'Add', upsellShowImage: true } );
	assert.equal( placed.length, 1 );
} );

test( 'an amount with a thousands comma is one amount and its trailing comma stays', () => {
	assert.equal( run( draft( { words: 'Now £1,200.50, or £5, today' } ) ).cart.upsellText, 'Now {price}, or {price}, today' );
} );

test( 'a product the site does not hold is a note and writes nothing', () => {
	const { cart, notes } = run( draft(), [ { id: 41, title: 'Another', type: 'simple' } ] );
	assert.deepEqual( cart, {} );
	assert.match( notes.join( ' ' ), /no product titled "Sample Box"/ );
} );

test( 'a box that adds nothing, a box outside a panel and a saved offer are left alone', () => {
	assert.deepEqual( run( draft( { box: '<sc-if value="{{ a }}"><div><img src="a.jpg"><div>Read our story</div><a href="/about/">More</a></div></sc-if>' } ) ).cart, {} );
	assert.deepEqual( run( draft( { stands: 'position:relative' } ).replaceAll( '<aside', '<div' ).replaceAll( '</aside>', '</div>' ) ).cart, {} );
	assert.deepEqual( run( draft(), undefined, { upsellProductId: 7 } ).cart, { upsellProductId: 7 } );
} );

// The same panel drawn by a browser, with and without the offer.
const PAGE = ( card ) => `<!doctype html><body><header><button>Basket 2</button></header><main><img src="data:," alt="" width="40" height="40"><p>Shop words</p></main>
<aside style="position:fixed;top:0;right:0;width:380px;height:700px;background:#fff">
  <div><span>Your basket</span><button>×</button></div>
  <div><div><div style="display:grid;grid-template-columns:40px 1fr auto"><img src="data:," alt="" width="40" height="40"><span>Box one</span><span>£8</span></div><div style="display:grid;grid-template-columns:40px 1fr auto"><img src="data:," alt="" width="40" height="40"><span>Box two</span><span>£9</span></div></div>${ card }</div>
  <div><span>Subtotal £17</span><a href="Checkout.dc.html">Checkout</a></div>
</aside></body>`;
const CARD = '<div style="display:grid;grid-template-columns:56px 1fr auto;padding:12px;background:#FCEBBE"><img src="data:," alt="" width="56" height="56"><div><div style="font-weight:700">Add a sample for a friend</div><div style="font-size:13px">Three biscuits, postage included</div></div><button style="height:44px">Add</button></div>';

// MUST FAIL without the locators.
test( 'the offer\'s five parts are found in the open panel, and none where it draws no offer', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
		const group = expandGroups( JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ) ).groups.drawer;
		const names = [ 'upsell', 'upsellImage', 'upsellTitle', 'upsellText', 'upsellButton' ];
		const spec = { anchors: group.anchors, parts: group.parts };
		const find = async ( html ) => {
			await page.setContent( html );
			return page.evaluate( findPartsInPage, { spec, names, props: READ_PROPS, pages: { checkout: 'Checkout.dc.html' } } );
		};
		const found = await find( PAGE( CARD ) );
		assert.equal( found.upsell?.[ 0 ]?.styles?.[ 'padding-top' ], '12px' );
		assert.equal( found.upsellImage?.[ 0 ]?.styles?.width, '56px' );
		assert.equal( found.upsellTitle?.[ 0 ]?.styles?.[ 'font-weight' ], '700' );
		assert.equal( found.upsellText?.[ 0 ]?.styles?.[ 'font-size' ], '13px' );
		assert.equal( found.upsellButton?.[ 0 ]?.styles?.height, '44px' );
		const without = await find( PAGE( '' ) );
		assert.deepEqual( names.map( ( n ) => without[ n ]?.length ?? 0 ), [ 0, 0, 0, 0, 0 ] );
	} finally {
		await browser.close();
	}
} );
