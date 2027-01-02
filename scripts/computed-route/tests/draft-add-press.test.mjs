// What pressing a draft's own add-to-bag button says (lib/draft-add-press.mjs): whether a drawer opens, whether a floating message
// shows, and whether two identical items stay two lines, then what Fill and the shop step write from it. Planted drafts, served on
// an intercepted origin so their storage works. No handler is a named function: nothing here can be found by a name.
// Run: SGS_NO_SITE=1 node --test tests/draft-add-press.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { addPressDue, addPressWrites, decideLines, observeAt, pageAddress, pressPages, readAddedWords, runAddPress, tookThePress, watchAt } from '../lib/draft-add-press.mjs';
import { decideShopOptions, planShopOptions, SHOP_OPTIONS, SITE_OPTIONS } from '../lib/site-build-shop-options.mjs';
import { TOAST_PROPS } from '../lib/draft-toast.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

// A planted draft served at an origin of its own, observed as a run observes it.
const observe = async ( body, options = {} ) => {
	const planted = {
		newContext: async ( o ) => {
			const context = await browser.newContext( o );
			await context.route( 'http://draft.test/**', ( route ) => route.fulfill( { contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><body>${ body }</body>` } ) );
			return context;
		},
	};
	return observeAt( planted, 'http://draft.test/page', { settle: 100, wait: 250, props: TOAST_PROPS, ...options } );
};

const TOAST_HTML = `'<div role="status" style="position:fixed;bottom:10px;left:10px;background:#141414;color:#faf8f5;padding:14px 22px"><span>Added to bag</span><a href="#b">View bag</a></div>'`;
// The reported case: a bag held in a component's state, every press a new line, a floating message, no drawer.
const PUSHES = `<div id="dc-root"><button id="add">Add to bag as they are £139</button></div><script>( () => {
const logic = { state: { bag: [] } };
document.getElementById( 'dc-root' )[ '__reactContainer$x' ] = { stateNode: null, child: { stateNode: { logic } } };
document.getElementById( 'add' ).onclick = () => { logic.state.bag.push( { id: 7, price: 139, qty: 1 } ); document.body.insertAdjacentHTML( 'beforeend', ${ TOAST_HTML } ); };
} )();</script>`;
// The second real case: a basket in storage keyed by item, a second press raising the line's number, a drawer and no message.
const MERGES = `<button id="add">Add to basket · £21.50</button><aside id="drawer" style="display:none;position:fixed;top:0;right:0;width:360px;height:100vh;background:#fff"><h2>Your basket</h2><button>Add Taster Trio to basket</button></aside><script>
document.getElementById( 'add' ).onclick = ( e ) => {
	const items = JSON.parse( localStorage.getItem( 'cart' ) || '[]' );
	const held = items.find( ( x ) => 'a' === x.key );
	held ? held.qty++ : items.push( { key: 'a', qty: 1, price: 21.5 } );
	localStorage.setItem( 'cart', JSON.stringify( items ) );
	document.getElementById( 'drawer' ).style.display = 'block';
};</script>`;

test( 'MUST FAIL: a draft whose every press is a new line keeps two identical items apart, shows a message and no drawer', async () => {
	const seen = await observe( PUSHES );
	assert.equal( seen.found, true, seen.why );
	assert.deepEqual( [ seen.drawerOpens, seen.message, seen.lines ], [ false, true, 'separate' ] );
	assert.equal( seen.read.words, 'Added to bag' );
	assert.equal( seen.read.actionText, 'View bag' );
	assert.equal( seen.read.box[ 'background-color' ], 'rgb(20, 20, 20)' );
} );

test( 'MUST FAIL: a draft that raises one line\'s number merges, and its drawer is seen with no message', async () => {
	const seen = await observe( MERGES );
	assert.equal( seen.found, true, seen.why );
	assert.deepEqual( [ seen.drawerOpens, seen.message, seen.lines ], [ true, false, 'merge' ] );
} );

test( 'negative control: a button that only opens a chooser, and a page with no add button, are no answer', async () => {
	const chooser = await observe( '<button id="add">Add to bag</button><div id="c" style="display:none;position:fixed;inset:0">Choose a size first</div><script>add.onclick = () => { c.style.display = "block"; };</script>' );
	assert.equal( chooser.found, false );
	assert.match( chooser.why, /added nothing the draft keeps/ );
	const none = await observe( '<button>Buy now</button>' );
	assert.equal( none.found, false );
	assert.match( none.why, /no add-to-bag button is drawn/ );
} );

test( 'MUST FAIL: a button that changes its words is pressed again itself, never a different add button', async () => {
	// An invented draft: the basket is nested in storage with a line already in it, the button says the item is in after one press, and
	// another add button (a different item) sits beside it. Pressing that one would read a merging basket as separate lines.
	const invented = `<button id="add">Add to cart</button><button id="other">Add the gift wrap to cart</button><script>
localStorage.setItem( 'shop', JSON.stringify( { basket: { rows: [ { sku: 1, n: 1 } ] } } ) );
const put = ( sku ) => { const s = JSON.parse( localStorage.getItem( 'shop' ) ); const held = s.basket.rows.find( ( r ) => r.sku === sku ); held ? held.n++ : s.basket.rows.push( { sku, n: 1 } ); localStorage.setItem( 'shop', JSON.stringify( s ) ); };
add.onclick = () => { put( 1 ); add.textContent = 'In your cart'; };
other.onclick = () => put( 2 );
</script>`;
	const seen = await observe( invented );
	assert.equal( seen.found, true, seen.why );
	assert.deepEqual( [ seen.lines, seen.drawerOpens, seen.message ], [ 'merge', false, false ] );
} );

test( 'a status region already saying something is not the message', async () => {
	const seen = await observe( `<div role="status" style="position:fixed;top:0;left:0">Free delivery this week</div>${ PUSHES }` );
	assert.equal( seen.read.words, 'Added to bag' );
} );

test( 'the lines are judged from the lists, and lists that disagree judge nothing', () => {
	const line = ( qty ) => ( { '.qty': qty } );
	assert.equal( decideLines( { a: [] }, { a: [ line( 1 ) ] }, { a: [ line( 1 ), line( 1 ) ] } ), 'separate' );
	assert.equal( decideLines( { a: [] }, { a: [ line( 1 ) ] }, { a: [ line( 2 ) ] } ), 'merge' );
	assert.equal( decideLines( { a: [], b: [] }, { a: [ line( 1 ) ], b: [ line( 1 ) ] }, { a: [ line( 2 ) ], b: [ line( 1 ), line( 1 ) ] } ), null );
	assert.equal( decideLines( { a: [] }, { a: [ line( 1 ) ] }, { a: [ line( 1 ) ] } ), null, 'a second press that changed nothing says nothing' );
	assert.equal( decideLines( { a: [ line( 1 ) ] }, { a: [ line( 1 ) ] }, { a: [ line( 1 ), line( 1 ) ] } ), null, 'a list the first press left alone is not the basket' );
	assert.equal( decideLines( { a: [ line( 1 ) ] }, { a: [ line( 1 ) ] }, { a: [ line( 2 ) ] } ), null, 'nor is one only the second press raised' );
	assert.equal( tookThePress( {}, { a: [] } ), false );
} );

test( 'the product page is pressed first, and a state route is opened by state', () => {
	const surfaces = {
		home: { draftDir: 'd', draftIndex: 'i', intakeSurface: 'h' },
		header: { draftDir: 'd', draftIndex: 'i', intakeSurface: 'hd' },
		shop: { draftDir: 'd', draftIndex: 'i', intakeSurface: 's', target: { template: 'archive-product' } },
		product: { draftDir: 'd', draftIndex: 'i', intakeSurface: 'p', target: { template: 'single-product' } },
	};
	const skeletons = { h: { kind: 'page', route: 'home' }, hd: { kind: 'header' }, s: { kind: 'page', route: 'shop' }, p: { kind: 'page', route: 'product' } };
	assert.deepEqual( pressPages( { surfaces, skeletons } ).map( ( p ) => p.key ), [ 'product', 'shop', 'home' ] );
	assert.equal( pageAddress( 'http://x/Draft.dc.html', 'product', 'state-page' ), 'http://x/Draft.dc.html#@state/page=product' );
	assert.equal( pageAddress( 'http://x/Home.dc.html', 'Product.dc.html?id=a', 'files' ), 'http://x/Product.dc.html?id=a' );
	assert.equal( pageAddress( 'http://x/Home.dc.html', '*', 'files' ), 'http://x/Home.dc.html' );
} );

test( 'the first page whose button adds something answers, and the pages before it are named', async () => {
	const answers = { one: { found: false, why: 'no add-to-bag button is drawn' }, two: { found: true, pressed: 'Add to bag', drawerOpens: true, message: false, lines: 'merge', read: null } };
	const record = await runAddPress( { browser: null, pages: [ { key: 'a', address: 'one' }, { key: 'b', address: 'two' } ], observe: async ( b, address ) => answers[ address ] } );
	assert.deepEqual( record, { found: true, pressed: 'Add to bag', drawerOpens: true, message: false, lines: 'merge', page: 'b', address: 'two', tried: [ 'a: no add-to-bag button is drawn' ] } );
} );

test( 'a site run presses only when it fills, and only for a client with a shop', () => {
	const shop = [ { template: 'Product', postType: 'product' } ];
	assert.equal( addPressDue( { stages: [ 'fill' ], rows: shop } ), true );
	assert.equal( addPressDue( { stages: [ 'build' ], rows: shop } ), false );
	assert.equal( addPressDue( { stages: [ 'fill' ], rows: [ { template: 'About', postType: 'page' } ] } ), false );
	const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
	assert.ok( source.indexOf( 'addPressStep( {' ) > 0 && source.indexOf( 'addPressStep( {' ) < source.indexOf( 'await prepare( key )' ), 'the run presses before any surface is filled' );
	assert.match( fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' ), /addPressWrites\( \{ record: loadAddPress\( buildDir \)/ );
} );

const fillOn = ( record, { attrs = {}, has = () => true } = {} ) => {
	const flat = [ { name: 'sgs/cart', attributes: { ...attrs } }, { name: 'sgs/button', attributes: {} } ];
	const out = addPressWrites( { record, nodes: flat.map( ( n, index ) => ( { index, name: n.name } ) ), flat, refOf: ( n ) => n.name, attrExists: has } );
	return { ...out, cart: flat[ 0 ].attributes, button: flat[ 1 ].attributes };
};

test( 'MUST FAIL: a drawer that opens and a message that does not show are written on the basket block', () => {
	const out = fillOn( { found: true, pressed: 'Add to basket', drawerOpens: true, message: false } );
	assert.deepEqual( out.cart, { autoOpenDrawerOnAdd: true, showAddedMessage: false } );
	assert.deepEqual( out.button, {} );
	assert.deepEqual( out.writes.map( ( w ) => [ w.block, w.attr, w.how ] ), [ [ 'sgs/cart', 'autoOpenDrawerOnAdd', 'add-press' ], [ 'sgs/cart', 'showAddedMessage', 'add-press' ] ] );
} );

test( 'negative control: a draft that shows its message and no drawer, or gave no answer, writes nothing', () => {
	assert.deepEqual( fillOn( { found: true, pressed: 'x', drawerOpens: false, message: true } ).cart, {} );
	assert.deepEqual( fillOn( { found: false, why: 'no button', tried: [] } ).cart, {} );
	assert.deepEqual( fillOn( null ).writes, [] );
} );

test( 'a setting the block lacks, or one already holding another value, is a row and not a write', () => {
	const lacks = fillOn( { found: true, pressed: 'x', drawerOpens: true, message: true }, { has: () => false } );
	assert.equal( lacks.writes.length, 0 );
	assert.match( lacks.unmapped[ 0 ].reason, /has no autoOpenDrawerOnAdd setting/ );
	const held = fillOn( { found: true, pressed: 'x', drawerOpens: true, message: true }, { attrs: { autoOpenDrawerOnAdd: false } } );
	assert.equal( held.cart.autoOpenDrawerOnAdd, false );
	assert.match( held.unmapped[ 0 ].reason, /conflict/ );
} );

const shopDecision = ( addPress ) => decideShopOptions( { inventory: { elements: [] }, addPress }, SHOP_OPTIONS.filter( ( o ) => 'sgs_shop_separate_bag_lines' === o.option ) );

test( 'MUST FAIL: the shop option follows the draft\'s lines, and an unjudged draft decides nothing', () => {
	assert.equal( shopDecision( { found: true, pressed: 'Add', page: 'product', lines: 'separate' } ).set.sgs_shop_separate_bag_lines.value, true );
	assert.equal( shopDecision( { found: true, pressed: 'Add', page: 'product', lines: 'merge' } ).set.sgs_shop_separate_bag_lines.value, false );
	for ( const record of [ null, { found: false, why: 'no button' }, { found: true, pressed: 'Add', lines: null } ] ) {
		const d = shopDecision( record );
		assert.equal( d.set.sgs_shop_separate_bag_lines, undefined );
		assert.equal( d.unread.filter( ( u ) => 'sgs_shop_separate_bag_lines' === u.option ).length, 1 );
	}
	assert.ok( SITE_OPTIONS.includes( 'sgs_shop_separate_bag_lines' ) );
} );

test( 'MUST FAIL: an off switch the site stores as empty counts as set, so the write reads back', () => {
	const decided = { set: { o: { value: false, evidence: 'e' } } };
	assert.deepEqual( planShopOptions( decided, { mods: { o: null } } ).set, { o: false } );
	assert.deepEqual( planShopOptions( decided, { mods: { o: '' } } ), { set: {}, exists: [ 'o' ], left: [] } );
	assert.deepEqual( planShopOptions( { set: { o: { value: true, evidence: 'e' } } }, { mods: { o: '' } } ).set, { o: true } );
	assert.deepEqual( planShopOptions( { set: { o: { value: 'words', evidence: 'e' } } }, { mods: { o: '' } } ).set, { o: 'words' } );
} );

// An invented message: a fixed wrapper places it, its own motion times it, its icon is an svg and its action washes and thickens on hover.
const TIMED = `<style>@keyframes pop{from{opacity:1}to{opacity:1}} #w{position:fixed;bottom:24px;right:10px} #m{animation:pop 4s;background:#141414;color:#faf8f5;padding:8px} #m a{padding:0 6px;font-weight:500;color:#faf8f5} #m a:hover{background:#333333;text-decoration-thickness:3px} #m i{display:inline-block;width:20px;height:20px} #m svg{width:14px;height:14px}</style>
<button id="add">Add to bag £5</button><script>( () => {
document.getElementById( 'add' ).onclick = () => { localStorage.setItem( 'cart', JSON.stringify( [ { qty: 1 } ] ) ); document.body.insertAdjacentHTML( 'beforeend', '<div id="w"><div id="m" role="status"><i><svg viewBox="0 0 2 2"><path d="M0 0h2v2z"/></svg></i><span>Added to bag</span><a href="#b">View bag</a></div></div>' ); };
} )();</script>`;

test( 'MUST FAIL: the read says where the message sits, how long its motion lasts, its icon\'s size and its action under the pointer', async () => {
	const seen = await observe( TIMED, { props: TOAST_PROPS, lines: false } );
	assert.equal( seen.found, true, seen.why );
	assert.deepEqual( seen.read.place, { bottom: '24px', lower: true } );
	assert.equal( seen.read.duration, '4s' );
	assert.equal( seen.read.iconSize, '14px' );
	assert.equal( seen.read.action[ 'font-weight' ], '500' );
	assert.deepEqual( [ seen.read.actionHover[ 'background-color' ], seen.read.actionHover[ 'text-decoration-thickness' ] ], [ 'rgb(51, 51, 51)', '3px' ] );
} );

// The buy box, the floating bar and a shop card, on nodes as Fill holds them.
const wordsOn = ( record, { attrs = {} } = {} ) => {
	const flat = [ { name: 'sgs/buybox', attributes: { ...attrs } }, { name: 'sgs/product-card', attributes: {} } ];
	const out = addPressWrites( { record, nodes: flat.map( ( n, index ) => ( { index, name: n.name } ) ), flat, refOf: ( n ) => n.name, attrExists: () => true } );
	return { ...out, buybox: flat[ 0 ].attributes, card: flat[ 1 ].attributes };
};
// What the reader wrote for a draft whose product page and shop both change their buttons' words.
const READ = JSON.parse( fs.readFileSync( new URL( './fixtures/add-press/product-shop-words.json', import.meta.url ), 'utf8' ) );

test( 'MUST FAIL: the words the draft\'s buttons say after an add are written on the buy box and the product card', () => {
	const out = wordsOn( { ...READ, drawerOpens: false, message: true } );
	assert.deepEqual( out.buybox, { addedLabel: 'In your basket ✓', stickyBarAddedLabel: 'Added ✓' } );
	assert.deepEqual( out.card, { addedLabel: 'Added ✓' }, 'the block\'s own time is not written again' );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.how ] ), [ [ 'addedLabel', 'add-press' ], [ 'stickyBarAddedLabel', 'add-press' ], [ 'addedLabel', 'add-press' ] ] );
} );

test( 'negative control: a draft whose buttons keep their words writes none; one set of words for bar and button is written once', () => {
	const quiet = wordsOn( { found: true, pressed: 'Add', drawerOpens: false, message: true } );
	assert.deepEqual( [ quiet.buybox, quiet.card, quiet.writes ], [ {}, {}, [] ] );
	const same = wordsOn( { ...READ, drawerOpens: false, message: true, added: { button: { words: 'In', ms: null }, bar: { words: 'In', ms: null } } } );
	assert.deepEqual( same.buybox, { addedLabel: 'In' } );
	assert.deepEqual( wordsOn( READ, { attrs: { addedLabel: 'Done' } } ).buybox.addedLabel, 'Done', 'a word already held is a row, not a write' );
} );

test( 'a card keeps the draft\'s own time, 0 where the words stay; buy box words the draft takes back are a row', () => {
	const record = ( added ) => ( { found: true, pressed: 'Add', drawerOpens: false, message: true, added } );
	assert.equal( wordsOn( record( { card: { words: 'In', ms: 3000 } } ) ).card.addedLabelDuration, 3000 );
	assert.equal( wordsOn( record( { card: { words: 'In', ms: null } } ) ).card.addedLabelDuration, 0 );
	const back = wordsOn( record( { button: { words: 'In', ms: 900 } } ) );
	assert.deepEqual( back.buybox, {} );
	assert.match( back.unmapped[ 0 ].reason, /for 900 ms/ );
} );

// Planted drafts at several paths of one origin.
const site = ( pages ) => ( {
	newContext: async ( o ) => {
		const context = await browser.newContext( o );
		await context.route( 'http://draft.test/**', ( route ) => route.fulfill( { contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><body>${ pages[ new URL( route.request().url() ).pathname.slice( 1 ) ] ?? '' }</body>` } ) );
		return context;
	},
} );

// Invented: a hamper shop. The product page swaps its button's words and, at a phone's width only, the floating bar's; its other
// button only changes its price. The card's words go back after a time of their own.
const HAMPER_PRODUCT = `<button id="add">Add to basket £5</button><button id="two">Add two to basket £10</button><div id="bar" style="position:fixed;bottom:0;left:0;transform:translateY(110%)"><button id="b">Add to basket</button></div><script>( () => {
if ( window.innerWidth > 600 ) { bar.remove(); }
add.onclick = () => { add.innerHTML = '<span>It is in the hamper</span>'; const held = document.getElementById( 'b' ); held && ( held.textContent = 'In' ); two.textContent = 'Add two to basket £9'; };
} )();</script>`;
const HAMPER_SHOP = `<button id="card">Add to basket</button><script>card.onclick = () => { card.textContent = 'Popped in'; setTimeout( () => { card.textContent = 'Add to basket'; }, 700 ); };</script>`;

test( 'MUST FAIL: the words and their time are read from the button, the floating bar and the shop card', async () => {
	const pages = [ { key: 'p', kind: 'product', address: 'http://draft.test/product' }, { key: 's', kind: 'shop', address: 'http://draft.test/shop' } ];
	const watch = ( b, address, options ) => watchAt( b, address, { ...options, settle: 100 } );
	const added = await readAddedWords( { browser: site( { product: HAMPER_PRODUCT, shop: HAMPER_SHOP } ), pages, watch } );
	assert.deepEqual( added, { button: { words: 'It is in the hamper', ms: null }, bar: { words: 'In', ms: null }, card: { words: 'Popped in', ms: 700 } } );
} );

test( 'negative control: a button that keeps its words or only changes its price, and a draft with no product or shop page, read nothing', async () => {
	const watch = ( b, address, options ) => watchAt( b, address, { ...options, settle: 100 } );
	const still = site( { product: '<button>Add to basket</button>' } );
	const repriced = site( { product: `<button onclick="this.textContent = 'Add to basket £9'">Add to basket £5</button>` } );
	assert.deepEqual( await readAddedWords( { browser: repriced, pages: [ { kind: 'product', address: 'http://draft.test/product' } ], watch } ), {} );
	assert.deepEqual( await readAddedWords( { browser: still, pages: [ { kind: 'product', address: 'http://draft.test/product' } ], watch } ), {} );
	assert.deepEqual( await readAddedWords( { browser: still, pages: [ { kind: 'page', address: 'http://draft.test/product' } ], watch } ), {} );
} );
