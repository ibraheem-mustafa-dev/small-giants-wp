// Derived part locators (lib/part-look-derive.mjs, lib/fill-part-look-page.mjs::findPartsInPage `derive`): a part with settings and no
// hand locator is found from the block's own markup on the live page, then read on the draft with the same locator.
// Run: node scripts/computed-route/tools/run-tests.mjs tests/part-look-derive.test.mjs
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { findPartsInPage } from '../lib/fill-part-look.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { deriveAcross, deriveInputs, keepReasons, liveSpec, withDerived } from '../lib/part-look-derive.mjs';

// The strictest locator a derived part keeps (a part several locators find exactly keeps them all, `any`, strictest first).
const first = ( l ) => ( l?.any ? l.any[ 0 ] : l );

// The block as the clone renders it: its own classes name every part.
const LIVE = `<!doctype html><body><main><div class="acc"><div class="col">
<h2 class="ah">Login</h2>
<form class="f">
	<p class="row"><label class="lab">Username or email</label><input class="in" type="email"></p>
	<p class="row"><label class="lab">Password</label><span class="pw"><input class="in" type="password"></span></p>
	<p class="rem"><label class="rl"><input type="checkbox"> <span class="rt">Remember me</span></label></p>
	<button class="btn" type="submit">Log in</button>
	<p class="lost"><a class="lostlink" href="#">Lost your password?</a></p>
</form></div></div></main></body>`;
// The draft: other tags, other wrappers, other words.
const DRAFT = `<!doctype html><body><main><section><div>
<h1>Sign in</h1>
<div class="form">
	<div><span>Email</span><input type="email"></div>
	<div><span>Password</span><input type="password"></div>
	<label><input type="checkbox"><span>Keep me signed in</span></label>
	<button>Sign in</button>
	<div><a href="#">Forgotten it?</a></div>
</div></div></section></main></body>`;
const SELECTORS = { fieldInput: '.in', fieldLabel: '.lab', loginButton: '.btn', authForm: '.f', loginRow: '.row', authHeading: '.ah', loginRememberText: '.rt', lostPasswordRow: '.lost', loginLink: '.lostlink', menuLink: '.menu a' };
// The draft's hand locators for the seeds.
const HAND = {
	fieldInput: { from: 'page', match: { tag: [ 'input' ], inputType: [ 'email', 'password' ] } },
	fieldLabel: { from: 'page', match: { tag: [ 'span' ], ownText: true, text: 'words' }, pick: { index: 0 } },
	loginButton: { from: 'page', match: { tag: [ 'button' ] } },
};

let browser;
let page;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
	page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
} );
after( () => browser?.close() );

const deriveOn = async ( html, seeds, targets, selectors = SELECTORS ) => {
	await page.setContent( html );
	return page.evaluate( findPartsInPage, { spec: liveSpec( { seeds, selectors } ), names: [], props: [], pages: {}, derive: { selectors, seeds, targets } } );
};
const readDraft = async ( parts, names ) => {
	await page.setContent( DRAFT );
	return page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names, props: [], pages: {} } );
};
const TARGETS = [ 'authForm', 'loginRow', 'authHeading', 'loginRememberText', 'lostPasswordRow', 'loginLink', 'menuLink' ];

test( 'MUST FAIL before derived locators: the form, its rows, its heading and the lost-password link are found on the draft from the block\'s markup', async () => {
	const { seeds, targets } = deriveInputs( { handParts: HAND, partNames: [ 'fieldInput', ...TARGETS ], selectors: SELECTORS } );
	assert.deepEqual( seeds, [ 'fieldInput', 'fieldLabel', 'loginButton' ] );
	const { derived, why } = await deriveOn( LIVE, seeds, targets );
	assert.deepEqual( first( derived.authForm ), { holderOf: { part: 'fieldInput', of: 'all', holds: 2 } } );
	assert.deepEqual( first( derived.loginRow ), { holderOf: { part: 'fieldInput', of: 'each' } } );
	assert.equal( first( derived.authHeading ).besidePart.part, 'authForm' );
	assert.equal( first( derived.authHeading ).besidePart.side, -1 );
	assert.ok( first( derived.loginLink ), why.loginLink );
	const got = await readDraft( withDerived( { anchors: {}, parts: HAND }, derived ).parts, TARGETS );
	assert.deepEqual( got.authForm.map( ( i ) => i.tag ), [ 'div' ] );
	assert.match( got.authForm[ 0 ].text, /^Email/ );
	assert.deepEqual( got.loginRow.map( ( i ) => i.text ), [ 'Email', 'Password' ] );
	assert.deepEqual( got.authHeading.map( ( i ) => [ i.tag, i.text ] ), [ [ 'h1', 'Sign in' ] ] );
	assert.deepEqual( got.loginLink.map( ( i ) => i.text ), [ 'Forgotten it?' ] );
} );

test( 'a part the draft draws more of its kind than the block does is not read by position (expect), and a part the block does not draw is not derived', async () => {
	const { derived, why } = await deriveOn( LIVE, [ 'fieldInput', 'fieldLabel', 'loginButton' ], TARGETS );
	assert.ok( first( derived.loginRememberText ), why.loginRememberText );
	assert.ok( undefined !== first( derived.loginRememberText ).expect || first( derived.loginRememberText ).besidePart || first( derived.loginRememberText ).holderOf );
	const got = await readDraft( withDerived( { anchors: {}, parts: HAND }, derived ).parts, [ 'loginRememberText' ] );
	assert.notDeepEqual( got.loginRememberText.map( ( i ) => i.text ), [ 'Email' ], 'never the first plain words of the form' );
	assert.equal( first( derived.menuLink ), undefined );
	assert.match( why.menuLink, /draws no shown element/ );
} );

test( 'negative control: a hand locator always wins over a derived one, and a part with no selector is not a target', () => {
	const merged = withDerived( { anchors: {}, parts: { a: { from: 'page', match: { tag: [ 'h1' ] } } } }, { a: { holderOf: { part: 'b', of: 'all' } }, c: { css: 'x' } } );
	assert.deepEqual( merged.parts.a, { from: 'page', match: { tag: [ 'h1' ] } } );
	assert.ok( merged.parts.c );
	assert.deepEqual( deriveInputs( { handParts: { a: {} }, partNames: [ 'a', 'b', 'c', 'b' ], selectors: { a: '.a', b: '.b' } } ), { seeds: [ 'a' ], targets: [ 'b' ] } );
} );

test( 'with no found part near it a part is not derived, and says why', async () => {
	const { derived, why } = await deriveOn( LIVE, [], [ 'authForm' ] );
	assert.deepEqual( derived, {} );
	assert.match( why.authForm, /no found part/ );
} );

test( 'the finder\'s new forms: holderOf, besidePart, fromPart with expect and a self-reference that finds nothing', async () => {
	await page.setContent( '<body><div id="o"><ul id="l"><li>a</li><li>b</li></ul><p id="p">x</p></div></body>' );
	const parts = {
		item: { from: 'page', match: { tag: [ 'li' ] } },
		list: { holderOf: { part: 'item', of: 'all', holds: 2 } },
		listOfThree: { holderOf: { part: 'item', of: 'all', holds: 3 } },
		each: { holderOf: { part: 'item', of: 'each' } },
		after: { besidePart: { part: 'list', side: 1 }, match: { tag: [ 'p' ] } },
		before: { besidePart: { part: 'after', side: -1 }, match: { tag: [ 'ul' ] } },
		two: { fromPart: 'list', match: { tag: [ 'li' ] }, expect: 2, perRoot: true, pick: { index: 1 } },
		three: { fromPart: 'list', match: { tag: [ 'li' ] }, expect: 3, perRoot: true },
		loop: { fromPart: 'loop', match: { tag: [ 'li' ] } },
	};
	const got = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: Object.keys( parts ), props: [], pages: {} } );
	assert.deepEqual( got.list.map( ( i ) => i.tag ), [ 'ul' ] );
	assert.deepEqual( got.listOfThree, [], 'a holder of all stands only where the part has as many elements as the block' );
	assert.deepEqual( got.each, [], 'an li has no wrapper of its own inside the list' );
	assert.deepEqual( got.after.map( ( i ) => i.text ), [ 'x' ] );
	assert.deepEqual( got.before.map( ( i ) => i.tag ), [ 'ul' ] );
	assert.deepEqual( got.two.map( ( i ) => i.text ), [ 'b' ] );
	assert.deepEqual( got.three, [] );
	assert.deepEqual( got.loop, [] );
} );

test( 'the finder keeps only shown elements of the block\'s markup, never takes the page as a holder, and skips siblings of another kind', async () => {
	await page.setContent( '<body><p class="x">a</p><p class="x" style="display:none">b</p><div><i>1</i></div><div><i>2</i></div><section><h3>t</h3><span>s</span><p class="q">q</p></section></body>' );
	const parts = {
		x: { css: '.x' },
		i: { from: 'page', match: { tag: [ 'i' ] } },
		top: { holderOf: { part: 'i', of: 'all' } },
		head: { from: 'page', match: { tag: [ 'h3' ] } },
		next: { besidePart: { part: 'head', side: 1 }, match: { tag: [ 'p' ] } },
	};
	const got = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: Object.keys( parts ), props: [], pages: {} } );
	assert.deepEqual( got.x.map( ( i ) => i.text ), [ 'a' ] );
	assert.deepEqual( got.top, [], 'the body is never a holder' );
	assert.deepEqual( got.next.map( ( i ) => i.text ), [ 'q' ] );
} );

test( 'a part is told by its role, kind of text and own words before its role alone, and a list of links stands on its role whatever the count', async () => {
	const live = '<body><div class="card"><span class="note">Hi</span><div></div><a class="l" href="#">a</a><a class="l" href="#">b</a></div><div class="card"><span class="note">Yo</span><div></div><a class="l" href="#">c</a></div></body>';
	const { derived } = await deriveOn( live, [ 'card' ], [ 'note', 'links' ], { card: '.card', note: '.note', links: '.l' } );
	assert.deepEqual( first( derived.note ), { fromPart: 'card', match: { role: [ '' ], text: 'words', ownText: true }, perRoot: true, expect: 1 } );
	assert.deepEqual( first( derived.links ), { fromPart: 'card', match: { role: [ 'link' ], text: 'words', ownText: true }, perRoot: true } );
	const plain = '<body><div class="card"><b class="w">x</b><b class="w">y</b></div><div class="card"><b class="w">z</b></div></body>';
	const boxes = await deriveOn( plain, [ 'card' ], [ 'words' ], { card: '.card', words: '.w' } );
	assert.equal( first( boxes.derived.words ), undefined, 'plain boxes whose found parts hold different numbers are not taken by kind' );
} );

test( 'a part found from a part derived in the same pass is derived in the next round, and a near part that finds no exact locator says so', async () => {
	const { derived, why } = await deriveOn( LIVE, [ 'fieldInput', 'fieldLabel', 'loginButton' ], [ 'loginLink', 'lostPasswordRow', 'pw' ], { ...SELECTORS, pw: '.pw, .rem' } );
	assert.equal( first( derived.loginLink )?.fromPart, 'lostPasswordRow' );
	assert.match( why.pw, /no locator from a found part finds exactly/ );
	const inputs = deriveInputs( { handParts: { a: {}, z: {} }, partNames: [ 'b' ], selectors: { a: '.a', b: '.b' } } );
	assert.deepEqual( inputs.seeds, [ 'a' ], 'a hand part the block names no element of is no seed' );
} );

// A basket button whose icon the block and the draft draw only below 768 (a pill that drops its word and shows its icon on phones).
const PHONE_ICON = ( body ) => `<!doctype html><head><style>@media (min-width:768px){.ic{display:none}}</style></head><body><main>${ body }</main></body>`;
const LIVE_PILL = PHONE_ICON( '<button class="tr"><span class="lb">Bag</span><span class="ic"><svg width="24" height="24"></svg></span><span class="bd">2</span></button>' );
const DRAFT_PILL = PHONE_ICON( '<button><span>Bag</span><svg class="ic" width="18" height="18"></svg><span>2</span></button>' );

test( 'MUST FAIL before deriving at each width: a part the block draws only on a phone is derived there and read on the draft at that width', async () => {
	const selectors = { trigger: '.tr', iconGlyph: '.ic svg' };
	await page.setViewportSize( { width: 1440, height: 900 } );
	await page.setContent( LIVE_PILL );
	const wide = await deriveAcross( page, { selectors, seeds: [ 'trigger' ], targets: [ 'iconGlyph' ], widths: [ 1440 ] } );
	assert.equal( wide.derived.iconGlyph, undefined, 'at 1440 the icon is not drawn' );
	assert.match( wide.why.iconGlyph, /draws no shown element/ );
	const { derived, why } = await deriveAcross( page, { selectors, seeds: [ 'trigger' ], targets: [ 'iconGlyph' ] } );
	assert.ok( first( derived.iconGlyph ), 'derived at 375' );
	assert.deepEqual( why, {} );
	assert.equal( page.viewportSize().width, 375 );
	await page.setContent( DRAFT_PILL );
	const parts = { trigger: { from: 'page', match: { tag: [ 'button' ] } }, ...derived };
	const phone = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: [ 'iconGlyph' ], props: [ 'width' ], pages: {} } );
	assert.equal( phone.iconGlyph?.length, 1 );
	assert.equal( phone.iconGlyph[ 0 ].styles.width, '18px' );
	await page.setViewportSize( { width: 1440, height: 900 } );
	const desk = await page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names: [ 'iconGlyph' ], props: [ 'width' ], pages: {} } );
	assert.equal( ( desk.iconGlyph || [] ).length, 0, 'the draft hides it on a desktop' );
} );

test( 'a reason other than "not drawn" from a wider width is kept over a narrower "not drawn", and a tag marks each derived locator', async () => {
	await page.setViewportSize( { width: 1440, height: 900 } );
	// `.wide` is drawn only from 768 up, beside the trigger, and no locator finds it alone; `.ic svg` is drawn nowhere at 1440 and 375 here.
	await page.setContent( '<!doctype html><head><style>@media (max-width:767px){.wide{display:none}}</style></head><body><main><div class="tr">a</div><p class="mid">m</p><p class="wide">z</p></main></body>' );
	const r = await deriveAcross( page, { selectors: { trigger: '.tr', far: '.wide', glyph: '.ic svg' }, seeds: [ 'trigger' ], targets: [ 'far', 'glyph' ], widths: [ 1440, 375 ] } );
	assert.equal( r.derived.far, undefined );
	assert.match( r.why.far, /no locator from a found part finds exactly/, 'the 1440 reason stands over the 375 "not drawn"' );
	assert.match( r.why.glyph, /draws no shown element/ );
	await page.setContent( LIVE_PILL );
	const t = await deriveAcross( page, { selectors: { trigger: '.tr', iconGlyph: '.ic svg' }, seeds: [ 'trigger' ], targets: [ 'iconGlyph' ], tag: { view: 'detail' } } );
	assert.equal( t.derived.iconGlyph.view, 'detail' );
	await page.setViewportSize( { width: 1440, height: 900 } );
} );

test( 'a part derived at a wider width is a found part at a narrower one', async () => {
	await page.setViewportSize( { width: 1440, height: 900 } );
	// The phone glyph is reachable only from the button, and the button is derived at 1440 from the first box.
	await page.setContent( PHONE_ICON( '<div class="box"><button class="tr">Bag<span class="ic"><svg width="18" height="18"></svg></span></button><svg width="9" height="9"></svg></div><div class="box"><svg width="9" height="9"></svg></div>' ) );
	const { derived, why } = await deriveAcross( page, { selectors: { box: '.box', trigger: '.tr', iconGlyph: '.ic svg' }, seeds: [ 'box' ], targets: [ 'trigger', 'iconGlyph' ] } );
	assert.equal( first( derived.trigger )?.fromPart, 'box' );
	assert.deepEqual( first( derived.iconGlyph ), { fromPart: 'trigger', match: { tag: [ 'svg' ] }, perRoot: true } );
	assert.deepEqual( why, {} );
	await page.setViewportSize( { width: 1440, height: 900 } );
} );

test( 'MUST FAIL before keeping reasons over views: a part drawn on one view and not on a later one keeps the reason of the view that draws it', () => {
	const NOT = 'the block draws no shown element of the part on this page';
	const miss = 'no locator from a found part finds exactly its elements';
	assert.deepEqual( keepReasons( { row: miss, a: NOT }, { row: NOT, a: miss, b: NOT } ), { row: miss, a: miss, b: NOT } );
	assert.deepEqual( keepReasons( { row: miss }, { row: 'no found part holds it or sits inside it' } ), { row: miss }, 'a first real reason stands' );
	const was = { row: NOT };
	keepReasons( was, { row: miss } );
	assert.deepEqual( was, { row: NOT }, 'the earlier reasons are not changed in place' );
} );

const readOn = async ( html, parts, names ) => {
	await page.setContent( html );
	return page.evaluate( findPartsInPage, { spec: { anchors: {}, parts }, names, props: [], pages: {} } );
};

test( 'MUST FAIL before twins: a part whose elements are exactly a found part\'s reads as that part, on the draft too', async () => {
	const live = '<body><main><ul class="rows"><li class="row">A</li><li class="row">B</li></ul></main></body>';
	const { derived } = await deriveOn( live, [ 'ordersRows' ], [ 'orderListRow' ], { ordersRows: '.row', orderListRow: '.row' } );
	assert.deepEqual( derived.orderListRow, { sameAs: 'ordersRows' } );
	// The draft draws its rows as plain boxes the block's markup would never find, and the hand locator finds them.
	const parts = withDerived( { anchors: {}, parts: { ordersRows: { from: 'page', match: { tag: [ 'div' ], repeats: true } } } }, derived ).parts;
	const got = await readOn( '<body><main><section><div>A</div><div>B</div></section></main></body>', parts, [ 'orderListRow' ] );
	assert.deepEqual( got.orderListRow.map( ( i ) => i.text ), [ 'A', 'B' ] );
	// Negative control: a part holding only some of a found part's elements is no twin.
	const one = await deriveOn( '<body><main><ul><li class="row a">A</li><li class="row">B</li></ul></main></body>', [ 'ordersRows' ], [ 'firstRow' ], { ordersRows: '.row', firstRow: '.a' } );
	assert.ok( one.derived.firstRow, 'a part sharing one element with a found part is still derived its own way' );
	assert.equal( one.derived.firstRow.sameAs, undefined );
	// A twin is read only as its twin, never also by a looser locator that happens to find it on the block.
	const card = await deriveOn( '<body><main><div class="card"><h2 class="t">Hi</h2><p>x</p></div></main></body>', [ 'card', 'title' ], [ 'heading' ], { card: '.card', title: '.t', heading: '.t' } );
	assert.deepEqual( card.derived.heading, { sameAs: 'title' } );
} );

test( 'MUST FAIL before keeping every exact locator: the draft reads the part at the first locator that finds it there', async () => {
	// On the block the note is a list item; the draft draws it as a plain paragraph, which the role locator never finds.
	const live = '<body><main><div class="card"><ul><li class="note">Due Friday</li></ul><a href="#">Track</a></div></main></body>';
	const { derived } = await deriveOn( live, [ 'card' ], [ 'note' ], { card: '.card', note: '.note' } );
	assert.ok( derived.note?.any?.length > 1, JSON.stringify( derived.note ) );
	assert.deepEqual( derived.note.any[ 0 ].match.role, [ 'listitem' ], 'the strictest locator comes first' );
	const roleOnly = derived.note.any.findIndex( ( c ) => c.match?.role && undefined === c.match.text );
	const free = derived.note.any.findIndex( ( c ) => c.match && ! c.match.role );
	assert.ok( roleOnly >= 0 && free > roleOnly, 'the role-free locator is the loosest, after the role alone' );
	const draft = '<body><main><div class="c"><p>Due Friday</p><a href="#">Track</a></div></main></body>';
	const got = await readOn( draft, withDerived( { anchors: {}, parts: { card: { from: 'page', match: { tag: [ 'div' ] }, largest: true } } }, derived ).parts, [ 'note' ] );
	assert.deepEqual( got.note?.map( ( i ) => i.text ), [ 'Due Friday' ] );
} );
