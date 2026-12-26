// The account's signed-in views for the part-look command (surface my-account-in): the accountIn locators of data/part-locators.json run by
// lib/fill-part-look-page.mjs find each part of a planted signed-in draft by structure (the menu's repeated controls and its current one, the
// order cards that hold an amount and a control, the status pill, the address cards of a view that lists no amount, the details form by its
// autocomplete tokens, the order page's parts around its heading), and lib/part-look-signed-in.mjs signs a planted draft in through its own
// form, opens its views through its own menu and item controls, and lists the live views to read. Planted pages in one browser: no site.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-signed-in.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test, { after, before } from 'node:test';
import { findPartsInPage, READ_PROPS } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { liveViewPaths, menuInPage, mergeViewReads, openItemInPage, partsOfView, readItemView, readTabErrors, readTabViews, shotName, signInInPage, signedInSeedOf } from '../lib/part-look-signed-in.mjs';
import { liveSelectorsFor } from '../lib/part-look-verify.mjs';
import { loginOf } from '../part-look.mjs';

const LOCATORS = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
const LIVE = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) );
const MODES = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const GROUP = LOCATORS.groups.accountIn;
const IMG = 'background-image:url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)';
const PILL = 'display:inline-block;padding:3px 12px;border-radius:999px;background:#F9CF6E;font-size:13px';
const tab = ( label, n, current ) => `<button${ current ? ' aria-current="page"' : '' } style="display:flex;height:52px"><span>${ label }</span><span><span>${ n }</span></span></button>`;
const MENU = `<nav style="width:260px">${ tab( 'One', 2, true ) }${ tab( 'Two', 1 ) }${ tab( 'Three', 3 ) }<button style="height:48px">Leave</button></nav>`;
const CARD = ( no, total ) => `<div style="display:flex;border:2px solid #3A2A22;padding:24px"><div style="flex:1"><div><span><span style="font-size:22px">${ no }</span></span><span style="${ PILL }"><span>Done</span></span></div><div style="font-size:14px">Placed <span>Sat 7 Nov</span></div><div><span style="display:inline-block;width:48px;height:48px;${ IMG }"></span></div></div><div><span><span>${ total }</span></span><button style="height:48px">Open</button></div></div>`;
const page = ( content ) => `<!doctype html><body style="margin:0;font:16px sans-serif"><header><a href="#">Basket £3.00</a></header><main><section><div style="display:grid;grid-template-columns:260px 1fr">${ MENU }<div>${ content }</div></div></section></main></body>`;
const ORDERS = page( `<h2>Orders</h2>${ CARD( 'MM-1', '£19.35' ) }${ CARD( 'MM-2', '£28.95' ) }` );
const ADDRESS = ( def ) => `<div style="border:2px solid #3A2A22;border-radius:24px;padding:20px;display:flex;flex-direction:column">${ def ? `<span style="${ PILL }">Default</span>` : '' }<b>A Person</b><span>1 Lane</span><span>Town</span><div><button>Edit</button><button>Remove</button></div></div>`;
const ADDRESSES = page( `<h2>Addresses</h2><div style="display:grid;grid-template-columns:1fr 1fr">${ ADDRESS( true ) }${ ADDRESS( false ) }<button style="height:160px">Add</button></div>` );
const SUBS = page( `<h2>Plans</h2><div style="border:2px solid #000"><span>A plan</span><span>£12.00</span><div><span>How often</span><button>Every 2</button><button>Every 4</button></div></div>` );
const DETAILS = page( `<h2>Details</h2><form><div style="display:grid;grid-template-columns:1fr 1fr;gap:16px"><label>First<input autocomplete="given-name"></label><label>Last<input autocomplete="family-name"></label><label>Mail<input type="email" autocomplete="email"></label><label>Phone<input type="tel" autocomplete="tel"></label></div><label>News<input type="checkbox"></label><div><button type="submit">Save</button></div></form><form><div style="font-weight:700">Password</div><div><label>Now<input type="password" autocomplete="current-password"></label><label>New<input type="password" autocomplete="new-password"></label></div><div><button type="submit">Update</button></div></form>` );
const DETAIL = page( `<button style="height:32px">Back</button><div><h2>Order <span>MM-1</span></h2><span style="${ PILL }"><span>Done</span></span></div><div>Placed <span>Sat 7 Nov</span></div><div><div><div>Item</div><div>£19.35</div><div><b>Total</b><span>£19.35</span></div></div><div><div style="text-transform:uppercase">To</div><div>A Person</div><div>1 Lane</div><div>B1 1AA</div></div></div>` );

let browser;
let tabPage;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	tabPage = await ( await browser.newContext( { viewport: { width: 1200, height: 900 } } ) ).newPage();
} );
after( async () => {
	await browser?.close();
} );

async function locate( html, view = 'tab', group = GROUP ) {
	await tabPage.setContent( html );
	return tabPage.evaluate( findPartsInPage, { spec: { anchors: group.anchors, parts: group.parts }, names: partsOfView( group.parts, view ), props: READ_PROPS, pages: {} } );
}
const texts = ( list = [] ) => list.map( ( i ) => i.text );

test( 'the menu: its repeated controls are the items, the one marked current is the active item, and the lone control beside them is none', async () => {
	const r = await locate( ORDERS );
	assert.deepEqual( texts( r.menuItem ), [ 'One2', 'Two1', 'Three3' ] );
	assert.deepEqual( texts( r.menuActive ), [ 'One2' ] );
	assert.deepEqual( texts( r.menuLink ), [ 'Two1', 'Three3' ] );
	assert.deepEqual( texts( r.menuCount ), [ '2', '1', '3' ] );
	assert.equal( r.menuNav[ 0 ].tag, 'nav' );
	assert.deepEqual( texts( r.heading ), [ 'Orders' ] );
} );

test( 'negative control: a menu with no item marked current has no active item', async () => {
	const r = await locate( ORDERS.replace( ' aria-current="page"', '' ) );
	assert.deepEqual( r.menuActive, [] );
	assert.equal( r.menuLink.length, 3 );
} );

test( 'the order cards: each card holding an amount and a control, its number, pill, date line, total and thumbnails', async () => {
	const r = await locate( ORDERS );
	assert.equal( r.ordersRows.length, 2 );
	assert.deepEqual( texts( r[ 'order-number' ] ), [ 'MM-1', 'MM-2' ] );
	assert.deepEqual( texts( r[ 'order-status' ] ), [ 'Done', 'Done' ] );
	assert.deepEqual( texts( r[ 'order-date' ] ), [ 'Placed Sat 7 Nov', 'Placed Sat 7 Nov' ] );
	assert.deepEqual( texts( r[ 'order-total' ] ), [ '£19.35', '£28.95' ] );
	assert.equal( r[ 'order-row-thumbs' ].length, 2 );
	assert.deepEqual( r.addressCard, [], 'a view that lists amounts holds no address card' );
} );

test( 'negative control: orders drawn as a table are not cards, and a status with no fill of its own is not a pill', async () => {
	const table = page( `<h2>Orders</h2><table><tr><td>MM-1</td><td>£19.35</td><td><button>Open</button></td></tr><tr><td>MM-2</td><td>£28.95</td><td><button>Open</button></td></tr></table>` );
	assert.deepEqual( ( await locate( table ) ).ordersRows, [] );
	const flat = await locate( ORDERS.replaceAll( 'background:#F9CF6E;', '' ) );
	assert.deepEqual( flat[ 'order-status' ], [] );
	assert.deepEqual( texts( flat[ 'order-number' ] ), [ 'MM-1', 'MM-2' ] );
} );

test( 'the address cards are the cards of a view that lists no amount; a plan card with a price and buttons is not one', async () => {
	const r = await locate( ADDRESSES );
	assert.equal( r.addressCard.length, 2 );
	assert.ok( r.addressCard.every( ( c ) => c.text.includes( '1 Lane' ) ) );
	assert.deepEqual( ( await locate( SUBS ) ).addressCard, [] );
} );

test( 'the details form by its autocomplete tokens: the field grid, the save button, the password section heading, the phone field and the tick', async () => {
	const r = await locate( DETAILS );
	assert.equal( r.accountForm.length, 1 );
	assert.equal( r.accountForm[ 0 ].styles[ 'row-gap' ], '16px' );
	assert.deepEqual( texts( r.accountSave ), [ 'Save' ] );
	assert.deepEqual( texts( r.accountSection ), [ 'Password' ] );
	assert.equal( r.detailsPhone.length, 1 );
	assert.equal( r.detailsOptIn.length, 1 );
	const bare = await locate( DETAILS.replace( 'autocomplete="given-name"', '' ).replace( 'autocomplete="family-name"', '' ) );
	assert.deepEqual( bare.accountForm, [], 'negative control: a form without a name token is not the details form' );
} );

test( 'the order page: the control before its heading, the line after it, the pill beside it, the last amount and the last repeated line', async () => {
	const r = await locate( DETAIL, 'detail' );
	assert.deepEqual( texts( r.orderDetailBackLink ), [ 'Back' ] );
	assert.deepEqual( texts( r.orderDetailPlacedLine ), [ 'Placed Sat 7 Nov' ] );
	assert.deepEqual( texts( r.chip ), [ 'Done' ] );
	assert.deepEqual( texts( r[ 'od-row' ] ), [ '£19.35' ] );
	assert.deepEqual( texts( r.orderDetailText ), [ 'B1 1AA' ] );
	const list = await locate( ORDERS, 'detail' );
	assert.deepEqual( list.orderDetailBackLink, [], 'negative control: the orders list has no order page heading, so no back control' );
	assert.deepEqual( list.orderDetailPlacedLine, [] );
} );

test( 'MUST FAIL: an order page whose back control and heading row sit inside one view wrapper: the back control, the placed line inside the heading row, the title', async () => {
	const wrapped = page( `<div><button style="height:44px">All orders</button><div style="display:flex;justify-content:space-between"><div><h2>Order <span>EC-1047</span></h2><p>Placed 12 Oct · Collect</p></div><span style="background:#EFEAE2;padding:5px 9px">Ready</span></div><div><div>Item</div><div>£185.00</div></div><a href="#" style="display:flex"><span style="display:inline-block;width:36px;height:36px;border-radius:50%;background:#25D366"></span><span>Questions?</span></a></div>` );
	const r = await locate( wrapped, 'detail' );
	assert.deepEqual( texts( r.orderDetailBackLink ), [ 'All orders' ] );
	assert.deepEqual( texts( r.orderDetailPlacedLine ), [ 'Placed 12 Oct · Collect' ] );
	assert.deepEqual( texts( r[ 'od-title' ] ), [ 'Order EC-1047' ] );
	assert.deepEqual( texts( r.chip ), [ 'Ready' ], 'a filled badge with square corners in the heading row is the chip; a round icon further down the page is not' );
	const chipFirst = await locate( page( `<div><button style="height:44px">All orders</button><div><h2>Order <span>EC-1</span></h2><div style="${ PILL }">Ready</div><p>Placed 12 Oct</p></div><div>£5.00</div></div>` ), 'detail' );
	assert.deepEqual( texts( chipFirst.orderDetailPlacedLine ), [ 'Placed 12 Oct' ], 'a status chip before the placed line is not it' );
	// The flat order page keeps its reads.
	const flat = await locate( DETAIL, 'detail' );
	assert.deepEqual( [ texts( flat.orderDetailBackLink ), texts( flat.orderDetailPlacedLine ), texts( flat.chip ) ], [ [ 'Back' ], [ 'Placed Sat 7 Nov' ], [ 'Done' ] ] );
} );

test( 'a view reads only its own parts, and the first view to locate a part keeps it', () => {
	const parts = { a: {}, b: { view: 'detail' } };
	assert.deepEqual( partsOfView( parts, 'tab' ), [ 'a' ] );
	assert.deepEqual( partsOfView( parts, 'detail' ), [ 'b' ] );
	const reads = {};
	const filled = {};
	mergeViewReads( { reads, filled, found: { a: [ { text: 'first' } ], b: [] }, width: 1440, view: 'tab 1' } );
	mergeViewReads( { reads, filled, found: { a: [ { text: 'second' } ], b: [ { text: 'b' } ] }, width: 1440, view: 'tab 2' } );
	mergeViewReads( { reads, filled, found: { a: [ { text: 'narrow' } ] }, width: 375, view: 'tab 1' } );
	assert.equal( reads.a[ 1440 ][ 0 ].text, 'first' );
	assert.equal( reads.a[ 375 ][ 0 ].text, 'narrow' );
	assert.equal( reads.b[ 1440 ][ 0 ].text, 'b' );
	assert.equal( filled.b, 'tab 2' );
} );

test( 'MUST FAIL: a part read inside a list is kept only from the view whose list was kept, so a plan card\'s button never stands for an order card\'s', () => {
	const parts = { ordersRows: {}, 'order-view': { from: 'orderCards', sameViewAs: 'ordersRows' } };
	const reads = {};
	const filled = {};
	mergeViewReads( { reads, filled, found: { ordersRows: [ { text: 'EC-1' } ], 'order-view': [] }, width: 1440, view: 'tab 1', parts } );
	mergeViewReads( { reads, filled, found: { 'order-view': [ { text: 'Cancel plan' } ], ordersRows: [ { text: 'Plan' } ] }, width: 1440, view: 'tab 2', parts } );
	assert.equal( reads[ 'order-view' ], undefined );
	assert.equal( reads.ordersRows[ 1440 ][ 0 ].text, 'EC-1' );
	// Negative control: found in the list's own view, it is kept, whatever order the finds come in.
	const own = {};
	mergeViewReads( { reads: own, filled: {}, found: { 'order-view': [ { text: 'View order' } ], ordersRows: [ { text: 'MM-1' } ] }, width: 1440, view: 'tab 1', parts } );
	assert.equal( own[ 'order-view' ][ 1440 ][ 0 ].text, 'View order' );
	for ( const name of [ 'order-number', 'order-status', 'order-date', 'order-total', 'order-row-thumbs', 'order-view', 'cardBox', 'ordersNumber', 'ordersPill', 'ordersDate', 'ordersTotal' ] ) {
		assert.equal( GROUP.parts[ name ].sameViewAs, 'ordersRows', `${ name } is read in the orders list's own view` );
	}
} );

test( 'the draft is signed in through the form with a current-password field, its values set and the form submitted', async () => {
	await tabPage.setContent( `<form id="r"><input type="email"><input type="password" autocomplete="new-password"><button type="submit">Join</button></form><form id="s"><input type="email" autocomplete="email"><input type="password" autocomplete="current-password"><button type="submit">In</button></form><script>window.got=null;for(const f of document.forms){f.addEventListener('submit',(e)=>{e.preventDefault();window.got={id:f.id,values:[...f.querySelectorAll('input')].map((i)=>i.value)};});}</script>` );
	assert.equal( await tabPage.evaluate( signInInPage, { identity: 'a@b.co', password: 'pw-123456' } ), null );
	assert.deepEqual( await tabPage.evaluate( () => window.got ), { id: 's', values: [ 'a@b.co', 'pw-123456' ] } );
	await tabPage.setContent( '<form><input type="email"><input type="password" autocomplete="new-password"><button type="submit">Join</button></form>' );
	assert.match( await tabPage.evaluate( signInInPage, { identity: 'a@b.co', password: 'x' } ), /no sign-in form/, 'negative control: a register form alone is not signed in through' );
} );

test( 'the views open through the draft\'s own controls: each repeated menu control, then the first listed item\'s control', async () => {
	await tabPage.setContent( `${ ORDERS }<script>window.clicked=[];document.querySelectorAll('button').forEach((b)=>b.addEventListener('click',()=>window.clicked.push(b.textContent)));</script>` );
	assert.equal( await tabPage.evaluate( menuInPage, { action: 'count' } ), 3 );
	assert.equal( await tabPage.evaluate( menuInPage, { action: 'open', index: 1 } ), true );
	assert.equal( await tabPage.evaluate( menuInPage, { action: 'open', index: 3 } ), false, 'the lone control beside the menu is never opened' );
	assert.equal( await tabPage.evaluate( openItemInPage ), true );
	assert.deepEqual( await tabPage.evaluate( () => window.clicked ), [ 'Two1', 'Open' ] );
	await tabPage.setContent( page( `<h2>Addresses</h2><div>${ ADDRESS( false ) }${ ADDRESS( false ) }</div>` ) );
	assert.equal( await tabPage.evaluate( openItemInPage ), false, 'negative control: cards with no amount list no item to open' );
} );

// A one-file draft's order list: each order is one whole-row button holding its number, date, summary, status pill and amount (Eye Care's).
const ROW = ( no, total ) => `<button style="display:grid;grid-template-columns:1fr 2fr auto auto;gap:10px 20px;width:100%;padding:20px;border:0;background:#fff;text-align:left"><span style="display:flex;flex-direction:column"><span>${ no }</span><span>12 Oct 2026</span></span><span>Frames and lenses</span><span style="${ PILL }">Ready</span><span><span>${ total }</span><svg width="14" height="14" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"></path></svg></span></button>`;
const ROWS = page( `<h2>Orders</h2><div style="display:flex;flex-direction:column;gap:1px">${ ROW( 'EC-1042', '£185.00' ) }${ ROW( 'EC-1037', '£92.50' ) }</div>` );

test( 'MUST FAIL: an order list of whole-row buttons that each hold an amount: each row is an order card and the first row opens the item page', async () => {
	const r = await locate( ROWS );
	assert.equal( r.ordersRows.length, 2 );
	assert.ok( r.ordersRows.every( ( c ) => 'button' === c.tag ) );
	assert.deepEqual( texts( r[ 'order-number' ] ), [ 'EC-1042', 'EC-1037' ] );
	assert.deepEqual( texts( r[ 'order-total' ] ), [ '£185.00', '£92.50' ] );
	assert.deepEqual( texts( r[ 'order-status' ] ), [ 'Ready', 'Ready' ] );
	await tabPage.setContent( `${ ROWS }<script>window.clicked=[];document.querySelectorAll('main button').forEach((b)=>b.addEventListener('click',()=>window.clicked.push(b.textContent.trim().slice(0,7))));</script>` );
	assert.equal( await tabPage.evaluate( openItemInPage ), true );
	assert.deepEqual( await tabPage.evaluate( () => window.clicked ), [ 'EC-1042' ], 'the first row itself is clicked, never a menu tab' );
	// Negative controls: rows with no amount, and one lone row holding an amount, are no list of items.
	await tabPage.setContent( page( `<h2>Plans</h2><div>${ ROW( 'A', 'none' ) }${ ROW( 'B', 'none' ) }</div>` ) );
	assert.equal( await tabPage.evaluate( openItemInPage ), false, 'repeated rows with no amount list no item' );
	assert.deepEqual( ( await locate( page( `<h2>Plans</h2><div>${ ROW( 'A', 'none' ) }${ ROW( 'B', 'none' ) }</div>` ) ) ).ordersRows, [] );
	await tabPage.setContent( page( `<h2>One</h2><div>${ ROW( 'EC-1', '£5.00' ) }</div>` ) );
	assert.equal( await tabPage.evaluate( openItemInPage ), false, 'one row on its own is no list' );
	// A list of cards that each hold a control keeps its card (the card's control is clicked, as before).
	assert.equal( ( await locate( ORDERS ) ).ordersRows[ 0 ].tag, 'div' );
} );

test( 'MUST FAIL: whole-row priced buttons are orders only with an order\'s own sign, a status pill or a date: a saved list or a plan list of priced rows is not', async () => {
	const saved = ( name, price ) => `<button style="display:grid;grid-template-columns:1fr auto;width:100%;padding:16px;border:0;background:#fff;text-align:left"><span>${ name }</span><span>${ price }</span></button>`;
	const list = page( `<h2>Saved</h2><div style="display:flex;flex-direction:column;gap:1px">${ saved( 'Aviator', '£120.00' ) }${ saved( 'Round', '£95.00' ) }</div>` );
	assert.deepEqual( ( await locate( list ) ).ordersRows, [] );
	await tabPage.setContent( list );
	assert.equal( await tabPage.evaluate( openItemInPage ), false, 'a saved list of priced rows opens no order page' );
	const plan = ( name ) => `<button style="display:grid;grid-template-columns:1fr auto auto;width:100%;padding:16px;border:0;background:#fff;text-align:left"><span>${ name }</span><span style="background:#EFEAE2;padding:4px 8px">Every month</span><span>£12.00</span></button>`;
	assert.deepEqual( ( await locate( page( `<h2>Plans</h2><div>${ plan( 'Wipes' ) }${ plan( 'Spray' ) }</div>` ) ) ).ordersRows, [], 'a square chip with no date is no order sign' );
	// Positive controls: the date leaf (Eye Care's rows) and a rounded status pill each make the rows orders.
	assert.equal( ( await locate( ROWS ) ).ordersRows.length, 2 );
	const dated = ( no ) => `<button style="display:grid;grid-template-columns:1fr auto auto;width:100%;padding:16px;border:0;background:#fff;text-align:left"><span><span>${ no }</span><span>12 October 2026</span></span><span style="background:#EFEAE2;padding:4px 8px">Ready</span><span>£40.00</span></button>`;
	const dates = page( `<h2>Orders</h2><div>${ dated( 'EC-1' ) }${ dated( 'EC-2' ) }</div>` );
	assert.equal( ( await locate( dates ) ).ordersRows.length, 2, 'a date with a square chip (Eye Care\'s rows) is an order' );
	await tabPage.setContent( dates );
	assert.equal( await tabPage.evaluate( openItemInPage ), true );
	const pilled = ( no ) => `<button style="display:grid;grid-template-columns:1fr auto auto;width:100%;padding:16px;border:0;background:#fff;text-align:left"><span>${ no }</span><span style="${ PILL }">Ready</span><span>£40.00</span></button>`;
	const pills = page( `<h2>Orders</h2><div>${ pilled( 'EC-1' ) }${ pilled( 'EC-2' ) }</div>` );
	assert.equal( ( await locate( pills ) ).ordersRows.length, 2 );
	await tabPage.setContent( pills );
	assert.equal( await tabPage.evaluate( openItemInPage ), true );
} );

test( 'the live views: the account page, each menu view but signing out, then the seeded order', () => {
	const menu = [ { href: 'http://x.test/my-account/', logout: false }, { href: 'http://x.test/my-account/orders/', logout: false }, { href: '/my-account/edit-address/', logout: false }, { href: 'http://x.test/my-account/customer-logout/?_wpnonce=1', logout: true } ];
	assert.deepEqual( liveViewPaths( { accountPath: '/my-account/', menu, orderView: '/my-account/view-order/7/' } ), [ '/my-account/', '/my-account/orders/', '/my-account/edit-address/', '/my-account/view-order/7/' ] );
	assert.deepEqual( signedInSeedOf( 'warning line\n{"customer":{"login":"rc"},"order":{"view":"/v/"}}' ), { login: 'rc', orderView: '/v/' } );
	assert.throws( () => signedInSeedOf( '{"product":{}}' ), /no customer/ );
	assert.deepEqual( loginOf( 'rc:pa:ss' ), { user: 'rc', pass: 'pa:ss' } );
	assert.throws( () => loginOf( 'rc' ), /user:pass/ );
	assert.throws( () => loginOf( 'rc:' ), /user:pass/, 'a login with no password is refused' );
} );

test( 'a part the live map names for the block is read through that selector; another block keeps its block.json selector', () => {
	const elements = { ordersRows: { selector: '.table-row' }, heading: {} };
	const mine = liveSelectorsFor( { parts: [ 'ordersRows', 'heading', 'orderDetailBackLink' ], blockKey: null, table: {}, map: LIVE, elements, short: 'account', block: 'sgs/account' } );
	assert.equal( mine.selectors.ordersRows, LIVE.blocks[ 'sgs/account' ].ordersRows );
	assert.equal( mine.selectors.orderDetailBackLink, '.sgs-account__od-back' );
	assert.equal( mine.selectors.heading, undefined, 'an element with no selector is not read through a class made up from its name' );
	assert.match( mine.none.heading, /declares no selector/ );
	const other = liveSelectorsFor( { parts: [ 'ordersRows', 'orderDetailBackLink' ], blockKey: null, table: {}, map: LIVE, elements, short: 'account', block: 'sgs/other' } );
	assert.equal( other.selectors.ordersRows, '.table-row' );
	assert.ok( other.none.orderDetailBackLink );
} );

test( 'the account\'s view switches follow what the draft draws: order cards, their thumbnails, an order page, the phone field and the tick', () => {
	const rules = MODES.blocks[ 'sgs/account' ].rules;
	const at = ( n = 1 ) => ( { 1440: Array.from( { length: n }, () => ( { text: '', styles: {} } ) ) } );
	const rows = rules.map( ( r ) => ( { attr_name: r.setting } ) );
	const all = evaluateModes( { block: 'sgs/account', rules, rows, reads: { ordersRows: at( 2 ), 'order-row-thumbs': at( 2 ), orderDetailPlacedLine: at(), detailsPhone: at(), detailsOptIn: at() } } );
	assert.deepEqual( all.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'hideUnofferedTabs', true ], [ 'ordersRowList', true ], [ 'ordersRowThumbs', true ], [ 'orderDetailLook', true ], [ 'accountShowMobile', true ], [ 'accountShowMarketingOptIn', true ] ] );
	const none = evaluateModes( { block: 'sgs/account', rules, rows, reads: { 'order-row-thumbs': at( 2 ) } } );
	assert.deepEqual( none.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'hideUnofferedTabs', true ] ], 'negative control: a draft that draws none of them switches on only the rule with no condition' );
} );

test( 'MUST FAIL: a tab whose control did not open is noted and not read, so the previous view is never recorded under its name', async () => {
	const opened = [];
	const read = [];
	const notes = [];
	const done = await readTabViews( { tabs: 3, width: 768, notes, open: async ( i ) => ( opened.push( i ), 1 !== i ), read: async ( i ) => read.push( i ) } );
	assert.deepEqual( opened, [ 0, 1, 2 ], 'every tab is tried' );
	assert.deepEqual( read, [ 0, 2 ], 'the tab that did not open is not read' );
	assert.equal( done, 2 );
	assert.deepEqual( notes, [ 'tab 2 of the account menu could not be opened at 768px, so it is not read' ] );
	// Negative control: every tab opening reads every tab and notes nothing.
	const all = [];
	const quiet = [];
	assert.equal( await readTabViews( { tabs: 2, width: 1440, notes: quiet, open: async () => true, read: async ( i ) => all.push( i ) } ), 2 );
	assert.deepEqual( [ all, quiet ], [ [ 0, 1 ], [] ] );
	// The menu's own answer is what open() reports: a tab index past the controls is not opened.
	await tabPage.setContent( ORDERS );
	assert.equal( await tabPage.evaluate( menuInPage, { action: 'open', index: 9 } ), false );
	assert.equal( await tabPage.evaluate( menuInPage, { action: 'open', index: 1 } ), true );
} );

test( 'MUST FAIL: when the first tab does not open again, no item page is read, so the last tab\'s item is never recorded as the first tab\'s', async () => {
	const steps = [];
	const notes = [];
	const done = await readItemView( { width: 375, notes, openFirstTab: async () => ( steps.push( 'tab' ), false ), openItem: async () => ( steps.push( 'item' ), true ), read: async () => steps.push( 'read' ) } );
	assert.equal( done, false );
	assert.deepEqual( steps, [ 'tab' ], 'neither the item is opened nor the page read' );
	assert.deepEqual( notes, [ 'the first tab of the account menu could not be opened again at 375px, so no item page is read' ] );
	// Negative controls: the tab opens and an item opens, so the page is read with nothing noted; the tab opens and no item does,
	// so nothing is read and only the 1440 pass notes it.
	const read = [];
	const quiet = [];
	assert.equal( await readItemView( { width: 768, notes: quiet, openFirstTab: async () => true, openItem: async () => true, read: async () => read.push( 'read' ) } ), true );
	assert.deepEqual( [ read, quiet ], [ [ 'read' ], [] ] );
	const none = [];
	assert.equal( await readItemView( { width: 768, notes: none, openFirstTab: async () => true, openItem: async () => false, read: async () => read.push( 'x' ) } ), false );
	assert.equal( await readItemView( { width: 1440, notes: none, openFirstTab: async () => true, openItem: async () => false, read: async () => read.push( 'x' ) } ), false );
	assert.deepEqual( [ read, none ], [ [ 'read' ], [ 'the first tab lists no item with an amount and a control, so no item page is read' ] ] );
} );

test( 'MUST FAIL: a picture\'s file name holds no character a Windows file name refuses, under plain permalinks too, and two views never share one', () => {
	const name = ( p, width = 1440 ) => shotName( { prefix: 'my-account-in-before', path: p, width } );
	assert.equal( name( '/?page_id=12&view-order=7' ), 'my-account-in-before-page_id-12-view-order-7-1440.png' );
	assert.equal( name( '/my-account/orders/', 375 ), 'my-account-in-before-my-account-orders-375.png', 'pretty permalinks keep their name' );
	assert.equal( name( '/' ), 'my-account-in-before-account-1440.png', 'the home path is the account' );
	assert.notEqual( name( '/?page_id=12&view-order=7' ), name( '/?page_id=12&view-order=8' ) );
	for ( const p of [ '/?page_id=12&view-order=7', '/shop/?a=<b>:"c"|*', '/a\\b/' ] ) {
		assert.doesNotMatch( name( p ), /[<>:"/\\|?*]/, p );
	}
} );


test( 'the account\'s forms are sent on each tab opened afresh, and on each view a tab opens in place; a tab or a control that does not open is not read', async () => {
	const did = [];
	const out = await readTabErrors( { tabs: 3, open: async ( i ) => { did.push( `open ${ i }` ); return 1 !== i; }, openers: ( i ) => ( 2 === i ? [ 'edit', 'gone' ] : [] ), click: async ( key ) => 'gone' !== key, read: async () => [ did.length ] } );
	assert.deepEqual( did, [ 'open 0', 'open 1', 'open 2', 'open 2', 'open 2' ] );
	assert.deepEqual( out, [ 1, 3, 4 ] );
} );
