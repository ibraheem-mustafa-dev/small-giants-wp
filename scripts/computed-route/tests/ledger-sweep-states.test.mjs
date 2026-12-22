// The element states and surface states the group sweep adds to the clone ledger: focus and pressed reads (lib/ledger-hover.mjs), the expander
// states and the scrolled state (lib/ledger-states.mjs). Each has a case that must fail without the code and a negative control. Chromium on pages of its own; no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { expanderRun, expanderStates, cloneOnlyExpanders, nestedStates, EXPANDER_MAX_DEPTH, SCROLLED_STATE, declaredStates, stepsAct } from '../lib/ledger-states.mjs';
import { statePlan, readHover, hoverDiffs, defaultHoverPlan, withoutHoverRepeats, HOVER_PROPS, ELEMENT_STATES } from '../lib/ledger-hover.mjs';
import { readPage, drewNothing } from '../lib/ledger-page.mjs';
import { compareMotion } from '../lib/ledger-motion.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const same = ( p, a, b ) => a === b;

test( 'element states: hover, focus and pressed each name their selectors; only focus and pressed carry the walker\'s property lists', () => {
	assert.deepEqual( ELEMENT_STATES.hover.selectors, [ ':hover' ] );
	assert.ok( ELEMENT_STATES.focus.selectors.includes( ':focus-visible' ) );
	assert.deepEqual( ELEMENT_STATES.active.selectors, [ ':active', ':hover' ], 'a press is read with the pointer still over the element, so a hover rule reaches it too' );
	assert.equal( ELEMENT_STATES.hover.props, null );
	assert.ok( ELEMENT_STATES.focus.props.length > 0 && ELEMENT_STATES.active.props.length > 0 );
} );

test( 'a state plan holds every target with a draft element; a mode that is no state refuses', () => {
	const plan = statePlan( [ { draftFinder: '.a' }, { draftFinder: null }, { draftFinder: '.b' } ], 'focus' );
	assert.deepEqual( [ ...plan.keys() ], [ 0, 2 ] );
	assert.equal( plan.get( 0 ).self, true );
	assert.throws( () => statePlan( [], 'hover' ), /not a focus or active read/ );
	assert.throws( () => statePlan( [], 'drag' ), /not a focus or active read/ );
} );

test( 'difference rows carry the state they were read in; a state moving the same way on both sides gives none', () => {
	const d = { rest: { color: 'a' }, hover: { color: 'b' } };
	assert.deepEqual( hoverDiffs( d, { rest: { color: 'a' }, hover: { color: 'c' } }, same, 'focus' ).map( ( r ) => [ r.key, r.state, r.draft, r.live ] ), [ [ 'color', 'focus', 'b', 'c' ] ] );
	assert.equal( hoverDiffs( d, { rest: { color: 'a' }, hover: { color: 'c' } }, same )[ 0 ].state, 'hover', 'the default state is hover' );
	assert.deepEqual( hoverDiffs( d, { rest: { color: 'a' }, hover: { color: 'b' } }, same, 'active' ), [] );
} );

test( 'expander states: one per expander the draft offers, read at the widths the draft has it; none when no expander; the clone\'s own are named once', () => {
	const st = expanderStates( { 375: { draft: 3, live: 2 }, 1440: { draft: 0, live: 0 } }, { draft: '#d', live: '#l' } );
	assert.deepEqual( st.map( ( s ) => [ s.name, s.widths ] ), [ [ 'expand-1', [ 375 ] ], [ 'expand-2', [ 375 ] ], [ 'expand-3', [ 375 ] ] ] );
	assert.deepEqual( expanderStates( { 375: { draft: 1, live: 3 }, 1440: { draft: 0, live: 2 } } ).map( ( s ) => [ s.name, s.widths ] ), [ [ 'expand-1', [ 375 ] ] ], 'a clone control the draft does not offer is no state: only the draft\'s expanders make states, at the widths the draft has them' );
	assert.deepEqual( cloneOnlyExpanders( { 375: { draft: 1, live: 3 }, 1440: { draft: 0, live: 2 }, 1920: { draft: 2, live: 2 } }, { 375: { live: [ 'Menu', 'Basket', 'Account' ] }, 1440: { live: [ 'Menu', 'Basket' ] } } ), [ { width: 375, draft: 1, live: 3, names: [ 'Basket', 'Account' ] }, { width: 1440, draft: 0, live: 2, names: [ 'Menu', 'Basket' ] } ], 'the clone-only ones are named once, past the draft\'s count; a width with equal counts is not listed' );
	assert.deepEqual( st[ 2 ].steps, [ { expandPath: [ 3 ], within: { draft: '#d', live: '#l' } } ] );
	assert.deepEqual( st[ 2 ].path, [ 3 ], 'the state names its path so the levels below it can be read' );
	assert.deepEqual( expanderStates( { 375: { draft: 0, live: 0 } } ), [] );
	assert.deepEqual( declaredStates( st ).map( ( s ) => s.name ), [ 'expand-1', 'expand-2', 'expand-3' ] );
	assert.deepEqual( SCROLLED_STATE.steps, [ { scrollY: 700 } ] );
} );

test( 'in Chromium: the expander probe counts collapsed expanders, opens the nth without navigating, and ignores hidden ones', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<nav id="n"><button aria-expanded="false" id="b1" onclick="this.setAttribute(\'aria-expanded\',\'true\');document.getElementById(\'sub\').hidden=false">Shop</button><div id="sub" hidden><button aria-expanded="false">Nested</button></div><a href="#went" aria-haspopup="true" id="a1">Menu</a><button aria-expanded="true">Open already</button><button aria-expanded="false" style="display:none">Hidden</button><details><summary>More</summary>x</details></nav><p><button aria-expanded="false">Outside</button></p>' );
		const all = await page.evaluate( expanderRun, [ '#n', null, 'probe' ] );
		assert.equal( all.count, 3, 'Shop, Menu and More: not the open one, the hidden one or the one outside the surface' );
		assert.deepEqual( all.names, [ 'Shop', 'Menu', 'More' ] );
		assert.equal( ( await page.evaluate( expanderRun, [ null, null, 'probe' ] ) ).count, 4, 'the whole page also holds the outside one' );
		assert.equal( ( await page.evaluate( expanderRun, [ '#absent', null, 'probe' ] ) ).found, false );
		const opened = await page.evaluate( expanderRun, [ '#n', 1, 'probe' ] );
		assert.equal( opened.clicked, true );
		assert.equal( opened.after, 3, 'Shop closed its own flag and opened one nested expander: 3 - 1 + 1' );
		const link = await page.evaluate( expanderRun, [ '#n', 2, 'probe' ] );
		assert.equal( link.clicked, true );
		assert.equal( await page.evaluate( () => location.hash ), '', 'the anchor was not followed' );
	} finally {
		await browser.close();
	}
} );

test( 'nested expander states: one per expander the opening revealed, at the widths that revealed it, below the parent\'s path; none past the depth guard', () => {
	const parent = { name: 'expand-2', path: [ 2 ] };
	const st = nestedStates( parent, { 375: { draft: 2, live: 1 }, 1440: { draft: 0, live: 3 } }, { draft: '#d', live: '#l' } );
	assert.deepEqual( st.map( ( s ) => [ s.name, s.widths, s.path ] ), [ [ 'expand-2.1', [ 375 ], [ 2, 1 ] ], [ 'expand-2.2', [ 375 ], [ 2, 2 ] ] ] );
	assert.deepEqual( st[ 1 ].steps, [ { expandPath: [ 2, 2 ], within: { draft: '#d', live: '#l' } } ] );
	assert.deepEqual( nestedStates( parent, { 375: { draft: 0, live: 0 } } ), [], 'negative control: nothing revealed, no state' );
	const deep = { name: 'x', path: Array.from( { length: EXPANDER_MAX_DEPTH }, ( _, i ) => i + 1 ) };
	assert.deepEqual( nestedStates( deep, { 375: { draft: 3, live: 3 } } ), [], 'the depth guard stops the levels' );
	assert.deepEqual( nestedStates( { name: 'declared' }, { 375: { draft: 3, live: 3 } } ), [], 'a state with no path has no levels below it' );
} );

test( 'in Chromium: an expander path opens a level inside a level, logs what each opened, and reports the next level; a path whose level is absent logs a miss and stops', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		const open = "this.setAttribute('aria-expanded','true');document.getElementById(this.dataset.opens).hidden=false;document.title+=this.textContent+'>'";
		await page.setContent( `<nav id="n"><button aria-expanded="false" data-opens="l1" onclick="${ open }">Shop</button><button aria-expanded="false" data-opens="l1b" onclick="${ open }">Learn</button>`
			+ `<div id="l1" hidden><button aria-expanded="false" data-opens="l2" onclick="${ open }">Cakes</button><button aria-expanded="false" data-opens="l2b" onclick="${ open }">Bread</button></div>`
			+ `<div id="l1b" hidden></div><div id="l2" hidden><button aria-expanded="false" data-opens="l3" onclick="${ open }">Wedding</button></div><div id="l2b" hidden></div><div id="l3" hidden>x</div></nav>` );
		const h = { page, side: 'live', log: [], wait: ( ms ) => page.waitForTimeout( Math.min( ms, 30 ) ) };
		await page.evaluate( () => { document.title = ''; } );
		// Negative control: a second click taken from the whole surface would have opened Learn, not Cakes.
		assert.equal( ( await page.evaluate( expanderRun, [ '#n', null, 'probe' ] ) ).names[ 1 ], 'Learn' );
		await stepsAct( [ { expandPath: [ 1, 1 ], within: '#n', wait: 10 } ] )( h );
		assert.equal( await page.title(), 'Shop>Cakes>', 'the first level, then the first expander the first click revealed' );
		const rec = h.log.find( ( l ) => 'expanders' === l.type );
		assert.deepEqual( [ rec.path, rec.count, rec.nested, rec.freshNames, rec.name ], [ [ 1, 1 ], 2, 1, [ 'Wedding' ], 'Cakes' ], 'the second level was picked from what the first click revealed (Cakes, Bread), not from the whole surface' );
		assert.deepEqual( h.log.filter( ( l ) => 'click' === l.type ).map( ( l ) => l.hit ), [ true, true ] );
		// A level that is not there is a logged miss, and the path stops.
		await page.evaluate( () => { document.querySelectorAll( '[data-ledger-seen]' ).forEach( ( e ) => e.removeAttribute( 'data-ledger-seen' ) ); } );
		const h2 = { ...h, log: [] };
		await stepsAct( [ { expandPath: [ 2, 1, 1 ], within: '#n', wait: 10 } ] )( h2 );
		assert.deepEqual( h2.log.filter( ( l ) => 'click' === l.type ).map( ( l ) => l.hit ), [ true, false ], 'Learn opens nothing: the second click is a miss and the third is not tried' );
		assert.deepEqual( h2.log.find( ( l ) => 'expanders' === l.type ).nested, 0 );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: expanderRun marks what a step saw so its fresh mode names only what the click revealed; the side picks its own root', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<div id="a"><button aria-expanded="false" onclick="document.getElementById(\'s\').hidden=false">One</button><div id="s" hidden><details><summary>Inner</summary>x</details></div></div><div id="b"><button aria-expanded="false">Other</button></div>' );
		const first = await page.evaluate( expanderRun, [ '#a', 1, 'step' ] );
		assert.deepEqual( [ first.count, first.clicked, first.name ], [ 1, true, 'One' ] );
		const fresh = await page.evaluate( expanderRun, [ '#a', null, 'fresh' ] );
		assert.deepEqual( [ fresh.count, fresh.names ], [ 1, [ 'Inner' ] ] );
		const other = await page.evaluate( expanderRun, [ '#b', null, 'fresh' ] );
		assert.deepEqual( [ other.count, other.names ], [ 1, [ 'Other' ] ], 'negative control: an expander the step never saw is fresh' );
		assert.equal( ( await page.evaluate( expanderRun, [ '#a', 5, 'next' ] ) ).clicked, false, 'a level with no fifth expander is a miss' );
		assert.equal( ( await page.evaluate( expanderRun, [ '#absent', 1, 'step' ] ) ).found, false );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: a clickName step presses the smallest drawn control whose aria-label or words match, and logs a miss when none does', () => withPage(
	'<button id="a" aria-label="Open basket (0 items in cart)" onclick="document.title+=\'basket\'"><svg width="10" height="10"></svg></button><button id="b" onclick="document.title+=\'add\'">Add to basket</button><button id="c" style="display:none" aria-label="Basket hidden" onclick="document.title+=\'hidden\'">x</button>',
	async ( page ) => {
		const h = { page, side: 'draft', log: [], wait: () => page.waitForTimeout( 5 ) };
		await page.evaluate( () => { document.title = ''; } );
		await stepsAct( [ { clickName: '^\\s*(?:open\\s+)?basket\\b' } ] )( h );
		assert.equal( await page.title(), 'basket', 'the icon button by its aria-label; not the add control, not the hidden one' );
		assert.deepEqual( h.log.map( ( l ) => [ l.type, l.hit ] ), [ [ 'click', true ] ] );
		const h2 = { ...h, log: [] };
		await stepsAct( [ { clickName: '^checkout$' } ] )( h2 );
		assert.deepEqual( h2.log.map( ( l ) => [ l.hit, l.optional ] ), [ [ false, false ] ], 'negative control: nothing matches, a miss is reported' );
	} ) );

test( 'in Chromium: a click step with expect reports a miss as a miss, where optional passes it silently', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<button id="ok" onclick="document.title=\'hit\'">Go</button>' );
		const mk = () => ( { page, side: 'live', log: [], wait: () => page.waitForTimeout( 5 ) } );
		const h = mk();
		await stepsAct( [ { click: '#absent', expect: true } ] )( h );
		assert.deepEqual( h.log.map( ( l ) => [ l.type, l.hit, l.optional ] ), [ [ 'click', false, false ] ] );
		const h2 = mk();
		await stepsAct( [ { click: '#ok', expect: true } ] )( h2 );
		assert.equal( await page.title(), 'hit' );
		assert.equal( h2.log[ 0 ].hit, true );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: the draft\'s own openers (a control whose template handler is named for opening, with no aria-expanded) are expanders; a closer, a navigation handler and a page with no template bridge are not', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<nav id="n" data-sc-name="Root"><button data-dc-tpl="1" aria-label="Open menu" onclick="document.title+=\'menu\'">=</button><button data-dc-tpl="2" aria-label="Close menu">x</button><a data-dc-tpl="3" href="#go">Help</a><button data-dc-tpl="4" aria-label="Open basket" onclick="document.title+=\'|basket\'">b</button><button data-dc-tpl="5">Plain</button><button data-dc-tpl="6" aria-expanded="false">Aria</button></nav>' );
		const before = await page.evaluate( expanderRun, [ '#n', null, 'probe' ] );
		assert.equal( before.count, 1, 'negative control: with no template bridge only the aria-expanded control is an expander' );
		await page.evaluate( () => {
			window.__dcRootName = () => 'Root';
			window.__dcAnnotatedTemplate = () => '<button data-dc-tpl="1" sc-camel-on-click="{{ openNav }}"></button><button data-dc-tpl="2" sc-camel-on-click="{{ closeNav }}"></button><a data-dc-tpl="3" sc-camel-on-click="{{ goHelp }}"></a><button data-dc-tpl="4" sc-camel-on-click="{{ toggleBasket }}"></button><button data-dc-tpl="5" sc-camel-on-click="{{ addItem }}"></button>';
			document.title = '';
		} );
		const all = await page.evaluate( expanderRun, [ '#n', null, 'probe' ] );
		assert.deepEqual( all.names, [ 'Open menu', 'Open basket', 'Aria' ], 'open and toggle handlers count, in document order, with the aria-expanded one; close, go and add do not' );
		const hit = await page.evaluate( expanderRun, [ '#n', 2, 'probe' ] );
		assert.equal( hit.clicked, true );
		assert.equal( await page.title(), '|basket', 'the second expander is the basket opener: its handler ran' );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: the expandNth and scrollY steps act on the page and log what they did; a step that finds nothing logs a miss', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<div style="height:3000px"><button aria-expanded="false" onclick="document.title=\'opened\'">Shop</button></div>' );
		const log = [];
		const h = { page, side: 'live', log, wait: ( ms ) => page.waitForTimeout( Math.min( ms, 50 ) ) };
		await stepsAct( [ { expandNth: 1, within: null, wait: 10 }, { scrollY: 700, wait: 10 } ] )( h );
		assert.equal( await page.title(), 'opened' );
		assert.equal( await page.evaluate( () => window.scrollY ), 700 );
		assert.deepEqual( log.map( ( l ) => [ l.type, l.hit ?? null ] ), [ [ 'click', true ], [ 'expanders', null ], [ 'scroll', true ] ] );
		const log2 = [];
		await stepsAct( [ { expandNth: 5, wait: 10 } ] )( { ...h, log: log2 } );
		assert.equal( log2[ 0 ].hit, false, 'there is no fifth expander: a miss, logged' );
		await assert.rejects( stepsAct( [ { dance: 1 } ] )( h ), /expandNth, scrollY/ );
	} finally {
		await browser.close();
	}
} );

test( 'in Chromium: a focus read sees a :focus-visible look and a pressed read an :active look; an element with no such rule is not touched', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( '<style>a.f:focus-visible{outline:3px solid red}button.p:active{background:#000}</style><a href="#" class="f" id="f">f</a><button class="p" id="p">p</button><span id="s" tabindex="0">s</span><input id="m">' );
		// The page last saw the mouse (a click on a field): a focus put there by a script is not :focus-visible unless the keyboard is in use.
		await page.evaluate( () => {
			window.__up = 0;
			window.__clicks = 0;
			addEventListener( 'mouseup', () => window.__up++ );
			document.getElementById( 'p' ).addEventListener( 'click', () => window.__clicks++ );
		} );
		await page.click( '#m' );
		await page.evaluate( () => { window.__up = 0; } );
		await page.evaluate( () => [ 'f', 'p', 's' ].forEach( ( id, n ) => document.getElementById( id ).setAttribute( 'data-ledger-n', String( n ) ) ) );
		const item = ( n, props ) => ( { n, props, pseudo: {}, self: true } );
		const focus = await readHover( page, [ item( 0, [ 'outline-style', 'outline-width' ] ), item( 2, [ 'outline-style' ] ) ], { mode: 'focus' } );
		assert.equal( focus[ 0 ].hover[ 'outline-style' ], 'solid' );
		assert.notEqual( focus[ 0 ].rest[ 'outline-style' ], 'solid' );
		assert.equal( focus[ 2 ].hover, undefined, 'negative control: no focus rule reaches the span, so its rest look stands' );
		const active = await readHover( page, [ item( 1, [ 'background-color' ] ) ], { mode: 'active' } );
		assert.equal( active[ 1 ].hover[ 'background-color' ], 'rgb(0, 0, 0)' );
		assert.notEqual( active[ 1 ].rest[ 'background-color' ], 'rgb(0, 0, 0)' );
		assert.deepEqual( await page.evaluate( () => [ window.__up, window.__clicks ] ), [ 1, 0 ], 'the held button was released, away from the element, so nothing was clicked' );
		assert.equal( await page.evaluate( () => document.querySelector( ':active' )?.tagName ?? null ), null, 'the button is released: nothing is left pressed' );
		await assert.rejects( readHover( page, [], { mode: 'drag' } ), /not an element state/ );
	} finally {
		await browser.close();
	}
} );

const withPage = async ( html, fn ) => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await browser.newPage( { viewport: { width: 800, height: 600 } } );
		await page.setContent( html );
		await page.evaluate( () => document.querySelectorAll( '[id]' ).forEach( ( e, n ) => e.hasAttribute( 'data-n' ) && e.setAttribute( 'data-ledger-n', e.getAttribute( 'data-n' ) ) ) );
		return await fn( page );
	} finally {
		await browser.close();
	}
};
const asItem = ( n, props ) => ( { n, props, pseudo: {}, self: true } );

test( 'in Chromium: a focus read of a wrapper is read on the control a Tab walk stops at, and a wrapper with no control inside has no focus look', () => withPage(
	'<style>a.ctl:focus-visible{outline:3px solid red}</style><div id="w" data-n="0"><a class="ctl" href="#" id="c">x</a></div><div id="e" data-n="1">no control</div><a class="ctl" href="#" id="d" data-n="2">direct</a>',
	async ( page ) => {
		const r = await readHover( page, [ asItem( 0, [ 'outline-style' ] ), asItem( 1, [ 'outline-style' ] ), asItem( 2, [ 'outline-style' ] ) ], { mode: 'focus' } );
		assert.equal( r[ 0 ].hover[ 'outline-style' ], 'solid', 'the ring is drawn on the link inside the wrapper, and that is what is read' );
		assert.equal( r[ 0 ].rest[ 'outline-style' ], 'none' );
		assert.equal( r[ 2 ].hover[ 'outline-style' ], 'solid', 'a control is its own target' );
		assert.equal( r[ 1 ].hover, undefined, 'negative control: nothing to focus inside, so the rest look stands and no row can follow' );
	} ) );

test( 'in Chromium: a draft control and a clone wrapper around the same ring give no focus row; a clone that draws no ring still does', async () => {
	const css = '<style>a.ctl:focus-visible{outline:3px solid red}</style>';
	const read = ( html ) => withPage( html, ( page ) => readHover( page, [ asItem( 0, [ 'outline-style', 'outline-width' ] ) ], { mode: 'focus' } ) );
	const draft = await read( `${ css }<a class="ctl" href="#" data-n="0" id="a">x</a>` );
	const wrapped = await read( `${ css }<div data-n="0" id="w"><a class="ctl" href="#">x</a></div>` );
	const bare = await read( '<div data-n="0" id="w"><a class="ctl" href="#">x</a></div>' );
	assert.deepEqual( hoverDiffs( draft[ 0 ], wrapped[ 0 ], same, 'focus' ), [] );
	assert.ok( hoverDiffs( draft[ 0 ], bare[ 0 ], same, 'focus' ).length > 0, 'negative control: a real difference in the ring is still a row' );
} );

test( 'in Chromium: a control covered by another (a header behind an open drawer) gives no focus read, with the cover named; uncovered it is read; a pointer read still meets what the pointer meets', () => withPage(
	'<style>button:hover,button:focus-visible{background:#00f;outline:2px solid red}#cover{position:fixed;inset:0;background:#fff}</style><button id="b" data-n="0">covered</button><div id="cover"></div><div style="height:2000px"></div>',
	async ( page ) => {
		const f = await readHover( page, [ asItem( 0, [ 'background-color' ] ) ], { mode: 'focus' } );
		assert.equal( f[ 0 ].hover, null, 'nothing was read behind the cover' );
		assert.match( f[ 0 ].why, /covered by div\.?/ );
		const h = await readHover( page, [ asItem( 0, [ 'background-color' ] ) ], { mode: 'hover' } );
		assert.equal( h[ 0 ].hover[ 'background-color' ], h[ 0 ].rest[ 'background-color' ], 'the pointer meets the cover, so the covered button keeps its look' );
		await page.evaluate( () => document.getElementById( 'cover' ).remove() );
		assert.equal( ( await readHover( page, [ asItem( 0, [ 'background-color' ] ) ], { mode: 'focus' } ) )[ 0 ].hover[ 'background-color' ], 'rgb(0, 0, 255)', 'negative control: uncovered, the focus look is read' );
	} ) );

test( 'in Chromium: a pressed read holds the hover look when the element has no :active rule, and the hover rows are not repeated by it', () => withPage(
	'<style>button.h:hover{background:#00f}button.n{background:#fff}</style><button class="h" id="h" data-n="0">h</button><button class="n" id="n" data-n="1">n</button>',
	async ( page ) => {
		const r = await readHover( page, [ asItem( 0, [ 'background-color' ] ), asItem( 1, [ 'background-color' ] ) ], { mode: 'active' } );
		assert.equal( r[ 0 ].hover[ 'background-color' ], 'rgb(0, 0, 255)', 'a real mouse-down over a hovered element keeps the hover look' );
		assert.equal( r[ 1 ].hover, undefined, 'negative control: a rule of neither state reaches it' );
		const clone = { rest: { 'background-color': 'rgb(255, 255, 255)' } };
		assert.equal( hoverDiffs( r[ 0 ], clone, same, 'active' ).length, 1, 'the clone, with no hover look at all, differs under the press' );
	} ) );

test( 'in Chromium: a hover that indents the row by padding is read, and a clone that does not move gives a row', () => withPage(
	'<style>a.r{display:block;padding-left:0}a.r:hover{padding-left:8px}a.s{display:block;padding-left:0}</style><a class="r" href="#" id="r" data-n="0">row</a><a class="s" href="#" id="s" data-n="1">row</a>',
	async ( page ) => {
		assert.ok( [ 'padding-left', 'margin-left', 'translate' ].every( ( p ) => HOVER_PROPS.includes( p ) ) );
		const plan = defaultHoverPlan( [ { draftFinder: 'x' } ], new Map() );
		assert.deepEqual( plan.get( 0 ).props, HOVER_PROPS );
		const r = await readHover( page, [ asItem( 0, HOVER_PROPS ), asItem( 1, HOVER_PROPS ) ], { mode: 'hover' } );
		assert.equal( r[ 0 ].hover[ 'padding-left' ], '8px' );
		const rows = hoverDiffs( r[ 0 ], { rest: r[ 0 ].rest, hover: undefined }, same );
		assert.deepEqual( rows.map( ( x ) => x.key ), [ 'padding-left' ], 'the clone row stays put: a padding-left row' );
		assert.equal( r[ 1 ].hover, undefined, 'negative control: no hover rule, no read' );
	} ) );

test( 'in Chromium: a focus a script hands back to another element (a modal focus trap) is no focus row', () => withPage(
	'<style>button:focus-visible{outline:3px solid red}</style><button id="t" data-n="0" onfocus="document.getElementById(\'o\').focus()">trapped</button><button id="o">other</button><button id="f" data-n="1">free</button>',
	async ( page ) => {
		const r = await readHover( page, [ asItem( 0, [ 'outline-style' ] ), asItem( 1, [ 'outline-style' ] ) ], { mode: 'focus' } );
		assert.equal( r[ 0 ].hover, null );
		assert.match( r[ 0 ].why, /focus did not stay/ );
		assert.equal( r[ 1 ].hover[ 'outline-style' ], 'solid', 'negative control: a control that keeps its focus is read' );
	} ) );

test( 'a pressed row that a hover row of the same target already names is dropped; a different look, a pseudo layer or a hover row of another value stays', () => {
	const hover = [ { state: 'hover', key: 'color', draft: 'a', live: 'b' }, { state: 'hover', key: 'color', pseudo: '::after', draft: 'a', live: 'b' } ];
	const rows = [ { state: 'active', key: 'color', draft: 'a', live: 'b' }, { state: 'active', key: 'color', draft: 'a', live: 'c' }, { state: 'active', key: 'color', pseudo: '::before', draft: 'a', live: 'b' }, { state: 'active', key: 'color', pseudo: '::after', draft: 'a', live: 'b' } ];
	assert.deepEqual( withoutHoverRepeats( hover, rows ).map( ( r ) => [ r.key, r.pseudo ?? null, r.live ] ), [ [ 'color', null, 'c' ], [ 'color', '::before', 'b' ] ] );
	assert.equal( withoutHoverRepeats( [ { state: 'focus', key: 'color', draft: 'a', live: 'b' } ], rows.slice( 0, 1 ) ).length, 1, 'negative control: only a hover row repeats a press' );
} );

test( 'motion read: blocks are counted per side, moving blocks apart from still ones, and a start more than 150 ms apart is a difference row', () => {
	const side = ( blocks, loops = [] ) => ( { blocks, loops, refs: {} } );
	const same = compareMotion( side( { a: [ 0, 400 ], b: null } ), side( { a: [ 0, 420 ], b: null } ) );
	assert.deepEqual( [ same.draftBlocks, same.liveBlocks, same.moved, same.rows ], [ 2, 2, { draft: 1, live: 1 }, [] ], 'negative control: a 20 ms difference is inside the tolerance' );
	const late = compareMotion( side( { a: [ 0, 400 ], b: [ 100, 500 ] } ), side( { a: [ 0, 400 ], b: [ 600, 1000 ] } ) );
	assert.equal( late.rows.length, 1 );
	assert.match( late.rows[ 0 ].key, /"b"/ );
	assert.equal( compareMotion( side( { a: [ 0, 400 ] } ), side( { a: null } ) ).rows.length, 1, 'animated on one side only' );
	assert.deepEqual( compareMotion( null, null ).rows, [] );
	assert.deepEqual( compareMotion( side( { a: [ 0, 1 ] }, [ 'a' ] ), side( { a: null }, [ 'a' ] ) ).loops, { draft: 1, live: 1 } );
} );

test( 'in Chromium: a page that has not loaded in time is asked for once more, so one stalled load does not end a run; a page that never loads still fails', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	let asked = 0;
	const server = http.createServer( ( req, res ) => {
		asked++;
		if ( 1 === asked || req.url.startsWith( '/never' ) ) {
			return; // never answered: the first ask stalls
		}
		res.setHeader( 'content-type', 'text/html' );
		res.end( '<div id="t">loaded</div>' );
	} );
	await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
	const base = `http://127.0.0.1:${ server.address().port }`;
	try {
		const out = await readPage( browser, `${ base }/`, 800, [ { n: 0, finder: '#t' } ], { settleMs: 50, gotoMs: 600 } );
		assert.equal( out[ 0 ].snap.text, 'loaded' );
		assert.equal( asked, 2, 'asked twice: the stalled load and the retry' );
		await assert.rejects( readPage( browser, `${ base }/never`, 800, [], { settleMs: 50, gotoMs: 600 } ), /Timeout/ );
	} finally {
		await browser.close();
		server.closeAllConnections?.();
		await new Promise( ( r ) => server.close( r ) );
	}
} );

test( 'in Chromium: a root that spans the page is narrowed to the header inside it; a root with no header in it, or no narrower, is read whole', () => withPage(
	'<div id="page"><header id="hd"><button aria-expanded="false" id="a">Menu</button></header><main><button aria-expanded="false" id="b">Save</button><button aria-expanded="false" id="c">More</button></main></div><div id="solo"><button aria-expanded="false">x</button><button aria-expanded="false">y</button></div>',
	async ( page ) => {
		assert.equal( ( await page.evaluate( expanderRun, [ [ '#page', 'header, [role="banner"]' ], null, 'probe' ] ) ).count, 1, 'the header only' );
		assert.equal( ( await page.evaluate( expanderRun, [ '#page', null, 'probe' ] ) ).count, 3, 'negative control: the whole root' );
		assert.equal( ( await page.evaluate( expanderRun, [ [ '#solo', 'header, [role="banner"]' ], null, 'probe' ] ) ).count, 2, 'no header inside the root: the root' );
		assert.equal( ( await page.evaluate( expanderRun, [ [ null, 'header, [role="banner"]' ], null, 'probe' ] ) ).count, 1, 'no root: the header of the page' );
		assert.equal( ( await page.evaluate( expanderRun, [ [ '#nope', 'header' ], null, 'probe' ] ) ).found, false, 'a root that is not on the page is not found' );
	} ) );

test( 'MUST FAIL: a read that drew none of the elements asked for is a page that was not ready; one that drew any, an empty ask, or no read is not (negative controls)', () => {
	const items = [ { n: 0 }, { n: 1 } ];
	assert.equal( drewNothing( { 0: { found: true, shown: false }, 1: { found: false } }, items ), true );
	assert.equal( drewNothing( {}, items ), true );
	assert.equal( drewNothing( null, items ), true );
	assert.equal( drewNothing( { 0: { found: true, shown: false }, 1: { found: true, shown: true } }, items ), false, 'one drawn is enough' );
	assert.equal( drewNothing( {}, [] ), false, 'nothing asked for' );
} );

test( 'MUST FAIL: a revealed level is paired with the clone\'s level of the same name, not the one in the same place', () => {
	const parent = { name: 'expand-1', path: [ 1 ] };
	const nested = { 375: { draft: 3, live: 2, draftNames: [ '01 Home', '02 About', '03 Sectors' ], liveNames: [ 'About', 'Sectors' ] } };
	const [ home, about, sectors ] = nestedStates( parent, nested );
	assert.deepEqual( [ home.livePath, about.livePath, sectors.livePath ], [ null, [ 1, 1 ], [ 1, 2 ] ] );
	// Negative control: the same names in the same places are the same path on both sides.
	const [ same ] = nestedStates( parent, { 375: { draft: 1, live: 1, draftNames: [ 'About' ], liveNames: [ 'About' ] } } );
	assert.equal( same.livePath, undefined );
} );

test( 'MUST FAIL: the draft\'s k-th opener is paired with the clone\'s opener of the same name at each width', () => {
	const counts = { 375: { draft: 2, live: 1 }, 1440: { draft: 2, live: 3 } };
	const names = { 375: { draft: [ 'Menu', 'Sign in' ], live: [ 'Menu' ] }, 1440: { draft: [ 'Brands', 'Sign in' ], live: [ 'Sunglasses', 'Brands', 'Bag' ] } };
	const [ first, second ] = expanderStates( counts, {}, names );
	assert.deepEqual( first.liveSteps[ 0 ].expandPath, [ 1 ] );
	assert.deepEqual( first.liveSteps[ 0 ].byWidth, { 375: 1, 1440: 2 } );
	// Negative control: no clone opener of that name at any width opens nothing.
	assert.deepEqual( second.liveSteps, [ { wait: 1 } ] );
} );
