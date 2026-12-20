// rules.blockPartOpener (Spec 48 FR-48-6, FR-48-87; Bean S5, 2026-10-23): in a header, the control whose click handler opens a
// drawer the page map hands to a block (a part with owner `block` of the cart row) is that block, sgs/cart in drawer mode,
// with its trigger settings drawn from the control (a label beside a count is a pill, no words an icon; a painted count a
// bubble) and the control's own content absorbed. Read by structure: the handler's state write (the draft's logic syntax
// tree, lib/skeleton-handler-opens.mjs) against the drawer's surfaces.json states, and the page map's part. Synthetic
// inventories, fact records and drafts in the readers' shapes. Tests marked MUST FAIL fail before the rule; each carries its
// negative control.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { handlerOpens, handlerCloses, handlerToggles, opensOn } from '../lib/skeleton-handler-opens.mjs';
import { blockPartSurfaces } from '../lib/skeleton-surface-role.mjs';
import { narrowedLists } from '../lib/skeleton-narrowing.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = ( repo, edit = null ) => {
	const f = loadFacts( { db, client: 'fixture-client', repo: REPO } );
	f.decisions = structuredClone( f.decisions );
	edit && edit( f.decisions.rules );
	return { ...f, repo };
};

// A temp repo holding the client's draft `Root.dc.html` whose logic is `logic`; returns { repo, hash }.
function draftRepo( logic ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'bpo-' ) );
	const dir = path.join( repo, 'sites', 'fixture-client', 'handoff' );
	fs.mkdirSync( dir, { recursive: true } );
	const text = `<x-dc name="Root"><div></div></x-dc>\n<script data-dc-script>\n${ logic }\n</script>\n`;
	fs.writeFileSync( path.join( dir, 'Root.dc.html' ), text );
	return { repo, hash: crypto.createHash( 'sha256' ).update( text ).digest( 'hex' ) };
}
const LOGIC = ( vals ) => `class Component {
	state = { bag: false, menu: false };
	renderVals() {
		return { ${ vals } };
	}
}`;
const VALS = 'openBag: () => this.setState( { bag: true } ), closeBag: () => this.setState( { bag: false, toast: null } ), toggleMenu: () => this.setState( ( s ) => ( { menu: ! s.menu } ) )';

// el( n, parent n, tag, words, { attrs, click (handler), style (recorded declarations), depth } ) in the inventory's shape;
// rec( … ) the same element's fact-record entry.
const box = ( n ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: n * 10, y: 0, w: 60, h: 20 } ] ) );
const el = ( n, parent, tag, words, o = {} ) => ( { key: `Root/${ n }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth: o.depth ?? 1, tag, template: 'Root', tpl: n, attrs: o.attrs || {}, words, allText: o.allText ?? words, membership: [], srcTag: tag, srcOwnText: words,
	snippet: `<${ tag } data-dc-tpl="${ n }"${ o.click ? ` sc-camel-on-click="{{ ${ o.click } }}"` : '' }>${ words }</${ tag }>`, visible: o.visible ?? { 375: true, 768: true, 1440: true }, box: box( n ), display: o.display || 'block', widths: [ 375, 768, 1440 ], flexDirection: 'row' } );
const rec = ( n, parent, tag, o = {}, chain = [] ) => ( { template: { key: `Root/${ n }`, component: 'Root', n: String( n ), tag, realTag: tag, attrs: { ...( o.attrs || {} ), ...( o.click ? { onClick: `{{ ${ o.click } }}` } : {} ) }, style: { static: o.style || [], holes: [] }, pseudo: {}, holes: [],
	parent: parent ? `Root/${ parent }` : null, realParent: parent ? `Root/${ parent }` : null, parentChain: chain, membership: { scIf: [], scFor: [], dcImport: [] }, own: {}, inHelmet: false, inFor: false, ref: null, hooks: {}, events: [], words: '', srcLine: n }, logic: { holes: {} }, surfaces: [], instances: [], fingerprint: {} } );

const BUBBLE = [ [ 'border-top-left-radius', '999px' ], [ 'background', 'var(--accent,#9C8B78)', 'unexpanded' ] ];
// The header: a navigation with two links, its burger (toggleMenu, opening the menu drawer) and the bag pill (openBag) holding
// a label and a painted count.
const HEADER = ( pill = {} ) => [
	[ 1, null, 'header', '', { depth: 0, display: 'flex' } ],
	[ 2, 1, 'nav', '', { display: 'flex', allText: 'Home About' } ],
	[ 3, 2, 'a', 'Home', { depth: 2, attrs: { href: '/' } } ],
	[ 4, 2, 'a', 'About', { depth: 2, attrs: { href: '/about' } } ],
	[ 5, 1, 'button', '', { click: 'toggleMenu', attrs: { 'aria-label': 'Menu' } } ],
	[ 6, 1, pill.tag ?? 'button', '', { click: pill.click ?? 'openBag', attrs: { 'aria-label': pill.aria ?? 'Bag' }, allText: 'Bag 0', style: pill.ctrlStyle } ],
	...( false === pill.label ? [] : [ [ 7, 6, 'span', 'Bag', { depth: 2, visible: pill.labelVisible } ] ] ),
	...( false === pill.count ? [] : [ [ 8, 6, 'span', pill.countWords ?? '0', { depth: 2, style: pill.countStyle ?? BUBBLE } ] ] ),
];
const PART = { kind: 'drawer', label: 'Your bag', owner: 'block', draftId: 'Root.dc.html:9:3 <div aria-label="Your bag">' };
const CART = ( part = {} ) => ( { slug: 'cart', postType: 'page', template: 'cart', parts: [ { ...PART, ...part } ] } );
// The record's drawers: the menu drawer (its own surface, opened by `menu`) and the bag drawer (opened by `bag`).
const SURFACES = ( bagStates = [ { name: 'closed', state_keys: { bag: false } }, { name: 'open', state_keys: { bag: true } } ] ) => ( {
	'S-05': { id: 'S-05', kind: 'drawer', name: 'Menu', dc: 'Root', parent: null, roots: [ 'Root/30' ], parts: [], states: [ { name: 'open', state_keys: { menu: true } } ] },
	'S-24': { id: 'S-24', kind: 'drawer', name: 'Bag drawer', dc: 'Root', parent: null, roots: [ 'Root/40' ], parts: [], states: bagStates },
} );
const chainOf = ( list, n ) => {
	const out = [];
	for ( let p = list.find( ( x ) => x[ 0 ] === n )?.[ 1 ]; p; p = list.find( ( x ) => x[ 0 ] === p )?.[ 1 ] ) {
		out.push( `Root/${ p }` );
	}
	return out;
};

function run( o = {} ) {
	const list = o.header ?? HEADER( o.pill );
	const draft = draftRepo( o.logic ?? LOGIC( VALS ) );
	const drawerEls = [ [ 30, null, 'aside', { attrs: { 'aria-label': 'Menu' } } ], [ 40, null, 'div', {} ], [ 41, 40, 'div', { attrs: { role: 'dialog', 'aria-label': 'Your bag' } } ] ];
	const elements = Object.fromEntries( [
		...list.map( ( [ n, p, tag, , x ] ) => [ `Root/${ n }`, rec( n, p, tag, x, chainOf( list, n ) ) ] ),
		...drawerEls.map( ( [ n, p, tag, x ] ) => [ `Root/${ n }`, rec( n, p, tag, x, p ? [ `Root/${ p }` ] : [] ) ] ),
	] );
	const factRecord = { schema: '1', client: 'fixture-client', elements, surfaces: o.surfaces ?? SURFACES(), sources: { files: { 'Root.dc.html': draft.hash } } };
	const inventory = { checks: {}, source: 'fixture', root: 'header', generated: 'fixture', elements: list.map( ( [ n, p, tag, words, x ] ) => el( n, p, tag, words, x ) ) };
	return proposeSkeleton( { inventory, facts: facts( draft.repo, o.edit ), surface: 'header', surfaceKind: o.kind ?? 'header', surfaceName: 'Header', db, factRecord, openers: o.openers ?? { 'S-05': 'Menu button (toggleMenu)', 'S-24': 'Bag button' }, pageMap: o.pageMap ?? [ CART() ], ...( o.calSettings ? { calSettings: o.calSettings } : {} ) } );
}
const all = ( l ) => l.flatMap( ( n ) => [ n, ...all( n.innerBlocks || [] ) ] );
const nodeOf = ( r, k ) => all( r.skeleton ).find( ( n ) => n.draftRef?.tpl === k );
const rowOf = ( r, k ) => r.proposal.rows.find( ( x ) => x.key === k );

test( 'MUST FAIL: the header control opening the cart row\'s block-owned drawer is sgs/cart in drawer mode with a pill trigger drawn from it', () => {
	const r = run();
	const cart = nodeOf( r, 'Root/6#0' );
	assert.equal( cart?.name, 'sgs/cart' );
	assert.deepEqual( cart.attributes, { displayMode: 'drawer', triggerStyle: 'pill', pillLabel: 'Bag', pillCountStyle: 'bubble', showZero: { desktop: true }, ariaLabel: 'Bag' } );
	assert.equal( cart.innerBlocks.length, 0, 'the block draws its own trigger' );
	assert.equal( rowOf( r, 'Root/6#0' ).rule, 'blockPartOpener' );
	for ( const k of [ 'Root/7#0', 'Root/8#0' ] ) {
		assert.deepEqual( [ rowOf( r, k ).action, rowOf( r, k ).rule, rowOf( r, k ).into ], [ 'absorbed', 'blockPartOpener', 'Root/6#0' ] );
	}
	assert.match( rowOf( r, 'Root/6#0' ).reason, /opens S-24 \(Bag drawer\).*"Your bag" of the cart row/ );
	assert.equal( 1, all( r.skeleton ).filter( ( n ) => 'sgs/cart' === n.name ).length );
} );

test( 'MUST FAIL: the trigger follows the control\'s structure: no words is an icon, an unpainted count plain, a non-zero count leaves showZero, a bound aria-label is no name', () => {
	const icon = nodeOf( run( { pill: { label: false, countStyle: [], countWords: '2', aria: '{{ bagLabel }}' } } ), 'Root/6#0' );
	assert.deepEqual( icon.attributes, { displayMode: 'drawer', triggerStyle: 'icon', pillCountStyle: 'plain' } );
	const bare = nodeOf( run( { pill: { label: false, count: false, aria: 'Open basket' } } ), 'Root/6#0' );
	assert.deepEqual( bare.attributes, { displayMode: 'drawer', triggerStyle: 'icon', ariaLabel: 'Open basket' } );
} );

test( 'MUST FAIL: a label hidden on a phone and shown from tablet up is a pill whose phone style is the icon', () => {
	const phone = nodeOf( run( { pill: { labelVisible: { 375: false, 768: true, 1440: true } } } ), 'Root/6#0' );
	assert.deepEqual( phone.attributes, { displayMode: 'drawer', triggerStyle: 'pill', triggerStyleMobile: 'icon', pillLabel: 'Bag', pillCountStyle: 'bubble', showZero: { desktop: true }, ariaLabel: 'Bag' } );
	// Negative controls: a label drawn at every width writes no tier style; a label hidden at tablet and phone writes the tablet tier once (the phone follows it).
	const every = nodeOf( run(), 'Root/6#0' );
	assert.equal( 'triggerStyleMobile' in every.attributes || 'triggerStyleTablet' in every.attributes, false );
	const narrow = nodeOf( run( { pill: { labelVisible: { 375: false, 768: false, 1440: true } } } ), 'Root/6#0' );
	assert.deepEqual( [ narrow.attributes.triggerStyle, narrow.attributes.triggerStyleTablet, narrow.attributes.triggerStyleMobile ], [ 'pill', 'icon', undefined ] );
} );

// A control that keeps its pill border (two or more drawn border sides) while the draft hides the word on a device (EC-007): the
// device keeps the pill style, with the icon shown and the word off, instead of becoming the borderless icon button.
const BORDER = [ [ 'border-top-width', '1px' ], [ 'border-top-style', 'solid' ], [ 'border-bottom-width', '1px' ], [ 'border-bottom-style', 'solid' ] ];
test( 'MUST FAIL: a pill border kept on a phone that hides the word writes pill with the icon and no word there (EC-007)', () => {
	const phone = nodeOf( run( { pill: { ctrlStyle: BORDER, labelVisible: { 375: false, 768: true, 1440: true } } } ), 'Root/6#0' );
	assert.equal( phone.attributes.triggerStyle, 'pill' );
	assert.equal( 'triggerStyleMobile' in phone.attributes, false, 'every device stays the pill' );
	assert.deepEqual( phone.attributes.pillShowWord, { desktop: true, tablet: true, mobile: false } );
	assert.deepEqual( phone.attributes.pillShowIcon, { desktop: false, tablet: false, mobile: true } );
	// Negative controls: the same hidden word on a control with no border keeps the icon style; a bordered control that shows its word at every width writes neither setting.
	const bare = nodeOf( run( { pill: { labelVisible: { 375: false, 768: true, 1440: true } } } ), 'Root/6#0' );
	assert.equal( bare.attributes.triggerStyleMobile, 'icon' );
	assert.equal( 'pillShowWord' in bare.attributes || 'pillShowIcon' in bare.attributes, false );
	const shown = nodeOf( run( { pill: { ctrlStyle: BORDER } } ), 'Root/6#0' );
	assert.equal( 'pillShowWord' in shown.attributes || 'pillShowIcon' in shown.attributes, false );
	// A single border side is a rule, not a pill border.
	const rule = nodeOf( run( { pill: { ctrlStyle: BORDER.slice( 0, 2 ), labelVisible: { 375: false, 768: true, 1440: true } } } ), 'Root/6#0' );
	assert.equal( rule.attributes.triggerStyleMobile, 'icon' );
} );

test( 'MUST FAIL: a label drawn only on a phone is read: the trigger is an icon at tablet and up and a pill on a phone', () => {
	const phone = nodeOf( run( { pill: { labelVisible: { 375: true, 768: false, 1440: false } } } ), 'Root/6#0' );
	assert.deepEqual( phone.attributes, { displayMode: 'drawer', triggerStyle: 'icon', triggerStyleMobile: 'pill', pillLabel: 'Bag', pillCountStyle: 'bubble', showZero: { desktop: true }, ariaLabel: 'Bag' } );
	// Negative controls: a label drawn at tablet and phone but not desktop is a pill from tablet; a label drawn nowhere is an icon.
	const tablet = nodeOf( run( { pill: { labelVisible: { 375: true, 768: true, 1440: false } } } ), 'Root/6#0' );
	assert.deepEqual( [ tablet.attributes.triggerStyle, tablet.attributes.triggerStyleTablet, tablet.attributes.triggerStyleMobile ], [ 'icon', 'pill', undefined ] );
	const none = nodeOf( run( { pill: { labelVisible: { 375: false, 768: false, 1440: false } } } ), 'Root/6#0' );
	assert.deepEqual( [ none.attributes.triggerStyle, none.attributes.pillLabel ], [ 'icon', undefined ] );
} );

test( 'MUST FAIL: a renderVals returned through Object.assign is read (its handlers and its lists)', () => {
	const logic = `class Component {
	renderVals() {
		const base = { chips: [ 1 ].map( () => ( { pick: () => this.setState( { f: 1 } ) } ) ) };
		return Object.assign( base, { openBag: ( e ) => { e.preventDefault(); this.setState( { bag: true, toast: null } ); }, shown: [ 1 ].filter( () => this.state.f ) } );
	}
}`;
	assert.equal( nodeOf( run( { logic } ), 'Root/6#0' ).name, 'sgs/cart' );
	const { repo, hash } = draftRepo( logic );
	const folder = path.join( repo, 'sites', 'fixture-client', 'handoff' );
	const record = { sources: { files: { 'Root.dc.html': hash } } };
	assert.deepEqual( [ ...handlerOpens( { folder, record, component: 'Root', handler: 'openBag' } ) ], [ 'bag' ] );
	assert.deepEqual( narrowedLists( { folder, record, component: 'Root', listKey: 'chips' } ), [ 'shown' ] );
} );

test( 'NEGATIVE: the navigation drawer\'s opener stays the burger, and no page map, a page surface, a closing handler, a draft-notes part, another part or a drawer not opened by the key keep the bag pill', () => {
	const r = run();
	assert.deepEqual( [ rowOf( r, 'Root/5#0' ).action, rowOf( r, 'Root/5#0' ).rule ], [ 'absorbed', 'drawerOpener' ], 'the menu drawer is its own surface: the navigation takes its opener' );
	const kept = ( o, why ) => assert.notEqual( nodeOf( run( o ), 'Root/6#0' )?.name, 'sgs/cart', why );
	kept( { pageMap: [] }, 'no page map' );
	kept( { kind: 'page' }, 'a page\'s own link to the drawer stays a link' );
	kept( { pill: { click: 'closeBag' } }, 'a handler writing only closing values opens nothing' );
	kept( { pill: { tag: 'span' } }, 'only a button or link is a control' );
	kept( { pageMap: [ CART( { owner: 'draft-notes' } ) ] }, 'a part the draft notes own is no block part' );
	kept( { pageMap: [ CART( { draftId: 'Root.dc.html:9:3 <div aria-label="Filters">' } ) ] }, 'a part naming another element is another surface' );
	kept( { pageMap: [ { ...CART(), template: 'page' } ] }, 'a row whose template names no owning block' );
	kept( { surfaces: SURFACES( [ { name: 'open', state_keys: { menu: true } } ] ) }, 'a drawer no state of which holds the written key' );
	kept( { edit: ( R ) => delete R.blockPartOpener }, 'the rule removed' );
} );

// rules.drawerOpener by the handler's state write (FR-48-6): the drawer's opened_by words name no handler ("Menu button
// (below 1060px)"), so only the handler's write of a key a drawer state holds at true says the burger opens it.
const UNNAMED = { 'S-05': 'Menu button (below 1060px)', 'S-24': 'Bag button' };
const MENU_VALS = `${ VALS }, showMenu: () => this.setState( { menu: true } ), closeMenu: () => this.setState( { menu: false } ), openSize: () => this.setState( { size: true } ), setWidth: () => this.setState( { w: 375 } )`;
// The header with one more button (element 9) whose click handler is `click`.
const WITH = ( click, tag = 'button' ) => [ ...HEADER(), [ 9, 1, tag, '', { click, attrs: { 'aria-label': 'Other' } } ] ];
const SIZE = { 'S-25': { id: 'S-25', kind: 'modal', name: 'Size guide', dc: 'Root', parent: null, roots: [ 'Root/50' ], parts: [], states: [ { name: 'open', state_keys: { size: true } } ] } };
const burgered = ( r, k ) => [ rowOf( r, k )?.action, rowOf( r, k )?.rule, rowOf( r, k )?.into ];

test( 'MUST FAIL: a burger whose drawer\'s opened_by words name no handler is the navigation\'s burger when its handler writes a key the drawer opens on (a toggle, or a plain true)', () => {
	assert.deepEqual( burgered( run( { openers: UNNAMED } ), 'Root/5#0' ), [ 'absorbed', 'drawerOpener', 'Root/2#0' ], 'toggleMenu toggles menu, which S-05\'s open state holds at true' );
	assert.deepEqual( burgered( run( { openers: UNNAMED, header: WITH( 'showMenu' ), logic: LOGIC( MENU_VALS ) } ), 'Root/9#0' ), [ 'absorbed', 'drawerOpener', 'Root/2#0' ], 'a handler writing menu: true' );
} );

test( 'NEGATIVE: with no handler named, a closing handler, a modal\'s opener and a key no drawer opens on stay; the bag pill stays the cart; the name match still opens', () => {
	const at = ( click, o = {} ) => rowOf( run( { openers: UNNAMED, header: WITH( click ), logic: LOGIC( MENU_VALS ), ...o } ), 'Root/9#0' ).rule;
	assert.notEqual( at( 'closeMenu' ), 'drawerOpener', 'a handler writing only menu: false opens nothing' );
	assert.notEqual( at( 'openSize', { surfaces: { ...SURFACES(), ...SIZE } } ), 'drawerOpener', 'a modal, not a drawer' );
	assert.notEqual( at( 'setWidth' ), 'drawerOpener', 'a key no drawer state holds at true' );
	const named = ( header ) => rowOf( run( { header, logic: LOGIC( MENU_VALS ) } ), 'Root/9#0' ).rule;
	assert.notEqual( named( WITH( 'toggleMenu', 'span' ) ), 'drawerOpener', 'only a button or link is the burger, whatever its handler' );
	assert.notEqual( named( WITH( undefined ) ), 'drawerOpener', 'a button with no click handler opens nothing' );
	const r = run( { openers: UNNAMED } );
	assert.equal( nodeOf( r, 'Root/6#0' )?.name, 'sgs/cart', 'the control opening the block-owned bag drawer is the cart, never the burger' );
	assert.equal( rowOf( r, 'Root/6#0' ).rule, 'blockPartOpener' );
	assert.deepEqual( burgered( run( { logic: LOGIC( VALS.replace( '( s ) => ( { menu: ! s.menu } )', '{ x: 1 }' ) ) } ), 'Root/5#0' ), [ 'absorbed', 'drawerOpener', 'Root/2#0' ], 'the opened_by words naming toggleMenu still open, whatever it writes' );
	assert.notEqual( rowOf( run( { openers: UNNAMED, edit: ( R ) => delete R.drawerOpener } ), 'Root/5#0' ).rule, 'drawerOpener', 'the rule removed' );
} );

test( 'handlerOpens, opensOn and blockPartSurfaces read structure, never names', () => {
	const { repo, hash } = draftRepo( LOGIC( `${ VALS }, clear: () => this.setState( { a: 0, b: '', c: undefined, d: null } ), [ 'x' + 1 ]: () => this.setState( { bag: true } )` ) );
	const at = ( handler ) => [ ...handlerOpens( { folder: path.join( repo, 'sites', 'fixture-client', 'handoff' ), record: { sources: { files: { 'Root.dc.html': hash } } }, component: 'Root', handler } ) ];
	assert.deepEqual( at( 'openBag' ), [ 'bag' ] );
	assert.deepEqual( at( 'closeBag' ), [], 'false and null close' );
	assert.deepEqual( at( 'toggleMenu' ), [ 'menu' ], 'a function returning the patch' );
	assert.deepEqual( at( 'clear' ), [], 'every falsy literal' );
	assert.deepEqual( at( 'missing' ), [] );
	assert.deepEqual( [ ...handlerOpens( { folder: path.join( repo, 'sites', 'fixture-client', 'handoff' ), record: { sources: { files: {} } }, component: 'Root', handler: 'openBag' } ) ], [], 'a component the record names no file for' );
	assert.equal( opensOn( SURFACES()[ 'S-24' ], new Set( [ 'bag' ] ) ), true );
	assert.equal( opensOn( SURFACES()[ 'S-24' ], new Set( [ 'menu' ] ) ), false );
	assert.equal( opensOn( { states: [ { state_keys: { bag: 'yes' } } ] }, new Set( [ 'bag' ] ) ), false, 'only a key held at true' );
	const elements = { 'Root/40': rec( 40, null, 'div' ), 'Root/41': rec( 41, 40, 'div', { attrs: { 'aria-label': 'Your bag' } }, [ 'Root/40' ] ), 'Root/30': rec( 30, null, 'aside', { attrs: { 'aria-label': 'Menu' } } ) };
	assert.deepEqual( blockPartSurfaces( { pageMap: [ CART() ], surfaces: SURFACES(), elements } ).map( ( d ) => [ d.surface.id, d.row.slug, d.part.label ] ), [ [ 'S-24', 'cart', 'Your bag' ] ] );
	assert.deepEqual( blockPartSurfaces( { pageMap: [ CART() ], surfaces: SURFACES(), elements, kind: 'modal' } ), [], 'a part is a surface of its own kind only' );
	assert.deepEqual( blockPartSurfaces( { pageMap: [], surfaces: SURFACES(), elements } ), [] );
} );

test( 'decisionsProblems refuses a block-owned part trigger naming a setting its block lacks', () => {
	assert.deepEqual( decisionsProblems( facts( REPO ) ), [] );
	const bad = decisionsProblems( facts( REPO, ( R ) => ( R.blockOwnedPart.byTemplate.cart.trigger.label = 'noSuchSetting' ) ) );
	assert.ok( bad.some( ( p ) => /blockOwnedPart\.byTemplate\.cart\.trigger\.label/.test( p ) ) );
	assert.ok( decisionsProblems( facts( REPO, ( R ) => delete R.blockOwnedPart.byTemplate.cart.trigger.style ) ).some( ( p ) => /trigger\.style/.test( p ) ) );
	assert.ok( decisionsProblems( facts( REPO, ( R ) => ( R.blockOwnedPart.byTemplate.cart.trigger.styleMobile = 'noSuchSetting' ) ) ).some( ( p ) => /trigger\.styleMobile/.test( p ) ), 'a phone style naming a setting the block lacks is refused' );
	assert.ok( decisionsProblems( facts( REPO, ( R ) => ( R.blockOwnedPart.byTemplate.cart.trigger.showWord = 'noSuchSetting' ) ) ).some( ( p ) => /trigger\.showWord/.test( p ) ), 'a per-device word setting naming a setting the block lacks is refused' );
} );

// A drawer surface: its top row holds the logo, a heading and a close button (a row with a heading is no top row the block draws,
// rules.drawerTopRow, so the close is recognised on its own); its body a worded link.
const DRAWER = ( close = {} ) => [
	[ 30, null, 'aside', '', { depth: 0, attrs: { 'aria-label': 'Menu' } } ],
	[ 31, 30, 'div', '', { display: 'flex' } ],
	[ 32, 31, 'img', '', { depth: 2, attrs: { src: 'logo.png', alt: 'Logo' } } ],
	[ 35, 31, 'h2', 'Menu', { depth: 2 } ],
	[ 33, 31, 'button', close.words ?? '×', { depth: 2, click: close.click ?? 'closeMenu', attrs: { 'aria-label': 'Close menu' } } ],
	[ 34, 30, 'a', 'Shop all', { click: 'closeMenu', attrs: { href: '/shop/' } } ],
];
function runDrawer( o = {} ) {
	const list = o.list ?? DRAWER( o.close );
	const draft = draftRepo( o.logic ?? LOGIC( `${ VALS }, closeMenu: () => this.setState( { menu: false } ), noop: () => this.setState( { seen: true } ), toggleSeen: () => this.setState( ( s ) => ( { seen: ! s.seen } ) ), flip: () => this.setState( ( s ) => ( { menu: ! s.seen } ) )` ) );
	const elements = Object.fromEntries( list.map( ( [ n, p, tag, , x ] ) => [ `Root/${ n }`, rec( n, p, tag, x, chainOf( list, n ) ) ] ) );
	const factRecord = { schema: '1', client: 'fixture-client', elements, surfaces: SURFACES(), sources: { files: { 'Root.dc.html': draft.hash } } };
	const inventory = { checks: {}, source: 'fixture', root: 'aside', generated: 'fixture', elements: list.map( ( [ n, p, tag, words, x ] ) => el( n, p, tag, words, x ) ) };
	return proposeSkeleton( { inventory, facts: facts( draft.repo, o.edit ), surface: 'drawer-menu', surfaceKind: o.kind ?? 'drawer', surfaceName: 'Menu', db, ...( o.calSettings ? { calSettings: o.calSettings } : {} ), ...( o.carried ? { carried: o.carried } : {} ), factRecord, openers: { 'S-05': 'Menu button (toggleMenu)' }, pageMap: [] } );
}

test( 'MUST FAIL: a drawer\'s glyph-only button whose handler closes the drawer is the drawer block\'s own close part, absorbed into the drawer root', () => {
	const row = rowOf( runDrawer(), 'Root/33#0' );
	assert.deepEqual( [ row.action, row.rule, row.into ], [ 'absorbed', 'drawerClose', 'Root/30#0' ] );
} );

test( "MUST FAIL: a drawer's glyph-only button whose handler toggles the key the drawer opens on is the drawer's close part", () => {
	const row = rowOf( runDrawer( { close: { click: 'toggleMenu' } } ), 'Root/33#0' );
	assert.deepEqual( [ row.action, row.rule, row.into ], [ 'absorbed', 'drawerClose', 'Root/30#0' ] );
} );

test( 'NEGATIVE: a toggle of a key no drawer opens on, and a key written as the negation of another key, close nothing', () => {
	assert.notEqual( rowOf( runDrawer( { close: { click: 'toggleSeen' } } ), 'Root/33#0' ).rule, 'drawerClose' );
	assert.notEqual( rowOf( runDrawer( { close: { click: 'flip' } } ), 'Root/33#0' ).rule, 'drawerClose' );
} );

test( 'NEGATIVE: a worded link that also shuts the drawer, a button whose handler opens nothing it closes, a header\'s close and the rule removed keep the control as its own block', () => {
	assert.notEqual( rowOf( runDrawer(), 'Root/34#0' ).rule, 'drawerClose', 'a menu link that closes the drawer as it navigates is a link' );
	assert.notEqual( rowOf( runDrawer( { close: { click: 'noop' } } ), 'Root/33#0' ).rule, 'drawerClose', 'a handler writing an opening value closes nothing' );
	assert.notEqual( rowOf( runDrawer( { close: { words: 'Close' } } ), 'Root/33#0' ).rule, 'drawerClose', 'a worded button is a button' );
	assert.notEqual( rowOf( runDrawer( { kind: 'page' } ), 'Root/33#0' ).rule, 'drawerClose', 'only on a drawer surface' );
	assert.notEqual( rowOf( runDrawer( { edit: ( R ) => delete R.drawerClose } ), 'Root/33#0' ).rule, 'drawerClose', 'the rule removed' );
	const f = facts( REPO );
	assert.deepEqual( decisionsProblems( f ), [], 'the decisions file stays sound' );
} );

// The draft's handlers as members of the component, named by renderVals (`closeMenu: this.closeMenu`): a class property whose
// arrow closes the drawer after its exit animation, a class method that opens it and one that toggles it.
const MEMBER_LOGIC = `class Component {
	state = { bag: false, menu: false };
	closeMenu = () => {
		const el = this._el;
		if ( ! el ) { this.setState( { menu: false } ); return; }
		el.animate( [], 300 ).onfinish = () => this.setState( { menu: false } );
	};
	openMenu() { this.setState( { menu: true } ); }
	flipMenu() { this.setState( ( s ) => ( { menu: ! s.menu } ) ); }
	renderVals() {
		return { ${ VALS }, closeMenu: this.closeMenu, openMenu: this.openMenu, flipMenu: this.flipMenu, noop: this.noSuchMember };
	}
}`;

test( 'MUST FAIL: a drawer close button whose handler names a member of the component (closeMenu: this.closeMenu) is the drawer block\'s own close part', () => {
	const row = rowOf( runDrawer( { logic: MEMBER_LOGIC } ), 'Root/33#0' );
	assert.deepEqual( [ row.action, row.rule, row.into ], [ 'absorbed', 'drawerClose', 'Root/30#0' ] );
	assert.notEqual( rowOf( runDrawer( { logic: MEMBER_LOGIC, close: { click: 'noop' } } ), 'Root/33#0' ).rule, 'drawerClose', 'a member the component does not have closes nothing' );
	assert.notEqual( rowOf( runDrawer( { logic: MEMBER_LOGIC, close: { click: 'openMenu' } } ), 'Root/33#0' ).rule, 'drawerClose', 'a member that opens closes nothing' );
	assert.equal( rowOf( runDrawer( { logic: MEMBER_LOGIC, close: { click: 'flipMenu' } } ), 'Root/33#0' ).rule, 'drawerClose', 'a member that toggles the key the drawer opens on closes it' );
} );

test( 'MUST FAIL: handlerCloses, handlerOpens and handlerToggles read the class property or method a handler names', () => {
	const { repo, hash } = draftRepo( MEMBER_LOGIC );
	const o = { folder: path.join( repo, 'sites', 'fixture-client', 'handoff' ), record: { sources: { files: { 'Root.dc.html': hash } } }, component: 'Root' };
	assert.deepEqual( [ ...handlerCloses( { ...o, handler: 'closeMenu' } ) ], [ 'menu' ] );
	assert.deepEqual( [ ...handlerOpens( { ...o, handler: 'openMenu' } ) ], [ 'menu' ] );
	assert.deepEqual( [ ...handlerCloses( { ...o, handler: 'openMenu' } ) ], [], 'an opening member closes nothing' );
	assert.deepEqual( [ ...handlerCloses( { ...o, handler: 'noop' } ) ], [], 'a member the component lacks' );
	assert.deepEqual( [ ...handlerCloses( { ...o, handler: 'closeBag' } ) ], [ 'bag', 'toast' ], 'an inline handler is read as before' );
	assert.deepEqual( [ ...handlerToggles( { ...o, handler: 'flipMenu' } ) ], [ 'menu' ] );
	assert.deepEqual( [ ...handlerToggles( { ...o, handler: 'openMenu' } ) ], [], 'an opening member toggles nothing' );
} );

test( 'handlerCloses reads the keys a handler writes with a falsy literal, never names', () => {
	const { repo, hash } = draftRepo( LOGIC( `${ VALS }, clear: () => this.setState( { a: 0, b: '', c: undefined, d: null, e: true } )` ) );
	const at = ( handler ) => [ ...handlerCloses( { folder: path.join( repo, 'sites', 'fixture-client', 'handoff' ), record: { sources: { files: { 'Root.dc.html': hash } } }, component: 'Root', handler } ) ].sort();
	assert.deepEqual( at( 'closeBag' ), [ 'bag', 'toast' ] );
	assert.deepEqual( at( 'openBag' ), [], 'an opening value closes nothing' );
	assert.deepEqual( at( 'clear' ), [ 'a', 'b', 'c', 'd' ] );
	assert.deepEqual( at( 'missing' ), [] );
} );

test( 'handlerToggles reads the keys a handler writes as their own negation, never names', () => {
	const { repo, hash } = draftRepo( LOGIC( `${ VALS }, kinds: () => this.setState( ( s ) => ( { a: ! s.a, b: ! s.c, d: typeof s.d, e: s.e } ) ), both: () => this.setState( ( st ) => ( { menu: ! st.menu, bag: false } ) )` ) );
	const at = ( handler ) => [ ...handlerToggles( { folder: path.join( repo, 'sites', 'fixture-client', 'handoff' ), record: { sources: { files: { 'Root.dc.html': hash } } }, component: 'Root', handler } ) ].sort();
	assert.deepEqual( at( 'toggleMenu' ), [ 'menu' ] );
	assert.deepEqual( at( 'kinds' ), [ 'a' ], 'another key negated, another operator and a plain copy are no toggle' );
	assert.deepEqual( at( 'both' ), [ 'menu' ] );
	assert.deepEqual( at( 'closeBag' ), [] );
} );

test( 'MUST FAIL: the basket control that is the cart block is read at the cart’s trigger part (its padding, radius and pill border); with no calibrated trigger, or the rule’s selfPart removed, no slot', () => {
	const CAL = { triggerPadding: { slot: '.sgs-cart__trigger' }, triggerBorderRadius: { slot: '.sgs-cart__trigger' }, pillBorderWidth: { slot: '.sgs-cart__trigger' }, iconBg: { slot: '.sgs-cart__trigger::after' } };
	const cart = nodeOf( run( { calSettings: ( b ) => ( 'sgs/cart' === b ? CAL : {} ) } ), 'Root/6#0' );
	assert.deepEqual( cart.draftSlots?.[ '.sgs-cart__trigger' ], { tpl: 'Root/6#0' }, 'the control itself is the trigger' );
	assert.equal( nodeOf( run(), 'Root/6#0' ).draftSlots?.[ '.sgs-cart__trigger' ], undefined, 'negative control: no calibration, no slot' );
	assert.equal( nodeOf( run( { calSettings: ( b ) => ( 'sgs/cart' === b ? CAL : {} ), edit: ( R ) => delete R.blockPartOpener.selfPart } ), 'Root/6#0' ).draftSlots?.[ '.sgs-cart__trigger' ], undefined, 'the selfPart entry removed' );
} );

// The count is the trigger's badge by role: the rule's verdict names which children are the label and the count
// (rules.blockPartOpener.selfPartRoles maps the count to the block's `badge` part), so the count is read at the badge's calibrated
// slot whichever sibling position it stands in, where the structural walk cannot pick one of several siblings.
const BADGE = '.sgs-cart__trigger > .sgs-cart__badge';
const BADGE_CAL = { pillBorderWidth: { slot: '.sgs-cart__trigger' }, badgeTextColour: { slot: BADGE }, badgeFontSize: { slot: BADGE }, badgeColour: { slot: `${ BADGE }::after` }, iconSize: { slot: '.sgs-cart__trigger > .sgs-cart__icon' } };
const withBadge = ( o = {} ) => run( { calSettings: ( b ) => ( 'sgs/cart' === b ? BADGE_CAL : {} ), ...o } );

test( 'MUST FAIL: the painted count of the basket pill is read at the cart block\'s badge part, before or after the label, and its pseudo layer is not a slot', () => {
	const after = nodeOf( withBadge(), 'Root/6#0' );
	assert.deepEqual( after.draftSlots?.[ BADGE ], { tpl: 'Root/8#0' }, 'the count is the badge' );
	assert.deepEqual( Object.keys( after.draftSlots ).filter( ( k ) => k.includes( '::' ) ), [], 'a pseudo layer is read from its element, never a slot of its own' );
	const list = HEADER();
	const [ label, count ] = [ list.findIndex( ( x ) => 7 === x[ 0 ] ), list.findIndex( ( x ) => 8 === x[ 0 ] ) ];
	[ list[ label ], list[ count ] ] = [ list[ count ], list[ label ] ];
	assert.deepEqual( nodeOf( withBadge( { header: list } ), 'Root/6#0' ).draftSlots?.[ BADGE ], { tpl: 'Root/8#0' }, 'the count first: still the badge, by role not position' );
	const spans = HEADER();
	spans.splice( spans.length - 2, 0, [ 9, 6, 'span', 'Basket', { depth: 2 } ] );
	assert.deepEqual( nodeOf( withBadge( { header: spans } ), 'Root/6#0' ).draftSlots?.[ BADGE ], { tpl: 'Root/8#0' }, 'two label spans and a count: the count is still the badge' );
} );

test( 'negative controls: a trigger with no count has no badge slot; a count that paints nothing is still the badge (its type and colour are read there); the selfPartRoles entry removed, or no calibrated badge, reads nothing', () => {
	const none = withBadge( { pill: { count: false } } );
	assert.equal( nodeOf( none, 'Root/6#0' ).draftSlots?.[ BADGE ], undefined, 'no count, no badge: the lone label span is never taken for it' );
	assert.ok( ( rowOf( none, 'Root/6#0' ).slotNotes || [] ).some( ( n ) => n.startsWith( `${ BADGE }: the draft draws no element` ) ), 'the missing count is said' );
	assert.deepEqual( nodeOf( withBadge( { pill: { countStyle: [] } } ), 'Root/6#0' ).draftSlots?.[ BADGE ], { tpl: 'Root/8#0' }, 'an unpainted count is the badge too' );
	assert.equal( nodeOf( withBadge( { edit: ( R ) => delete R.blockPartOpener.selfPartRoles } ), 'Root/6#0' ).draftSlots?.[ BADGE ], undefined, 'the roles entry removed' );
	assert.equal( nodeOf( run( { calSettings: ( b ) => ( 'sgs/cart' === b ? { pillBorderWidth: { slot: '.sgs-cart__trigger' } } : {} ) } ), 'Root/6#0' ).draftSlots?.[ BADGE ], undefined, 'no calibrated badge setting, no slot' );
	assert.equal( nodeOf( withBadge( { pill: { count: false, label: false } } ), 'Root/6#0' ).draftSlots?.[ BADGE ], undefined, 'an icon-only control has no badge' );
	const self = HEADER( { count: false, label: false } ).map( ( x ) => ( 6 === x[ 0 ] ? [ x[ 0 ], x[ 1 ], x[ 2 ], '2', x[ 4 ] ] : x ) );
	assert.equal( nodeOf( withBadge( { header: self } ), 'Root/6#0' ).draftSlots?.[ BADGE ], undefined, 'a control whose own words are the number is not its own badge' );
} );

// The drawer's top row (rules.drawerTopRow): the row holding the drawer's own close control and a logo is the drawer block's own
// top row, so the row, the close and the logo are the block's chrome, close and chrome-logo parts read at their calibrated slots,
// and no container or second logo block is built beside the block's own top row (Mama's MM-014, Indus IN-009, Eye Care EC-014).
const CHROME = '.sgs-nav-drawer__chrome';
const CLOSE = `${ CHROME } > .sgs-nav-drawer__close`;
const LOGO_BOX = `${ CHROME } > .sgs-nav-drawer__chrome-logo`;
const LOGO_IMG = `${ LOGO_BOX } > .sgs-media-el`;
const DRAWER_CAL = {
	chromeRowPadding: { slot: CHROME }, chromeRowBorder: { slot: CHROME }, chromeRowHeight: { slot: CHROME },
	closeBg: { slot: CLOSE }, closeSize: { slot: CLOSE }, closeRadius: { slot: CLOSE },
	chromeLogoBoxBg: { slot: LOGO_BOX }, chromeLogoBoxPadding: { slot: LOGO_BOX }, chromeLogoWidth: { slot: LOGO_IMG },
	chromeSlotColour: { slot: `${ CHROME } > .sgs-nav-drawer__chrome-slot` },
};
const cal = ( b ) => ( 'sgs/nav-drawer' === b ? DRAWER_CAL : {} );
const SLOT = `${ CHROME } > .sgs-nav-drawer__chrome-slot`;
const BODY = [ 34, 30, 'a', 'Shop all', { attrs: { href: '/shop/' } } ];
const ASIDE = [ 30, null, 'aside', '', { depth: 0, attrs: { 'aria-label': 'Menu' } } ];
const CLOSE_BTN = ( n, parent ) => [ n, parent, 'button', '×', { depth: 2, click: 'closeMenu', attrs: { 'aria-label': 'Close menu' } } ];
const IMG = ( n, parent ) => [ n, parent, 'img', '', { depth: 2, attrs: { src: 'logo.png', alt: 'Logo' } } ];

test( 'MUST FAIL: the row holding the drawer\'s close and logo is the block\'s own top row: all three absorbed, each read at its part, no container or logo block built', () => {
	const r = runDrawer( { list: [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), CLOSE_BTN( 33, 31 ), BODY ], calSettings: cal } );
	for ( const k of [ 'Root/31#0', 'Root/32#0', 'Root/33#0' ] ) {
		assert.deepEqual( [ rowOf( r, k ).action, rowOf( r, k ).rule, rowOf( r, k ).into ], [ 'absorbed', 'drawerTopRow', 'Root/30#0' ], k );
	}
	assert.deepEqual( all( r.skeleton ).map( ( n ) => n.name ), [ 'sgs/nav-drawer', 'sgs/button' ], 'only the drawer and the body link are built' );
	const slots = nodeOf( r, 'Root/30#0' ).draftSlots;
	assert.deepEqual( slots[ CHROME ], { tpl: 'Root/31#0' }, 'the row is the chrome part' );
	assert.deepEqual( slots[ CLOSE ], { tpl: 'Root/33#0' } );
	assert.deepEqual( slots[ LOGO_BOX ], { tpl: 'Root/32#0' }, 'the logo is the chrome logo part' );
	assert.deepEqual( slots[ LOGO_IMG ], { tpl: 'Root/32#0' }, 'the picture is the one inner element the block draws its media at' );
	assert.equal( slots[ SLOT ], undefined, 'the row draws no free slot' );
} );

test( 'NEGATIVE: the picture is read as the block\'s inner media element only when that is the one calibrated path below the logo part', () => {
	const two = ( b ) => ( 'sgs/nav-drawer' === b ? { ...DRAWER_CAL, chromeLogoWidth: { slot: LOGO_IMG }, chromeLogoBoxShadow: { slot: `${ LOGO_BOX } > .sgs-nav-drawer__chrome-logo-mark` } } : {} );
	const r = runDrawer( { list: [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), CLOSE_BTN( 33, 31 ), BODY ], calSettings: two } );
	assert.equal( nodeOf( r, 'Root/30#0' ).draftSlots[ LOGO_IMG ], undefined, 'two inner paths: which one the picture is stays unknown' );
	assert.deepEqual( nodeOf( r, 'Root/30#0' ).draftSlots[ LOGO_BOX ], { tpl: 'Root/32#0' }, 'the box is still read at the logo' );
} );

test( 'MUST FAIL: a row holding only the close is the chrome with no logo: the close is never read as the logo or the free slot', () => {
	const list = [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], CLOSE_BTN( 33, 31 ), BODY ];
	const r = runDrawer( { list, calSettings: cal } );
	assert.equal( rowOf( r, 'Root/31#0' ).rule, 'drawerTopRow' );
	const slots = nodeOf( r, 'Root/30#0' ).draftSlots;
	assert.deepEqual( [ slots[ CHROME ], slots[ CLOSE ] ], [ { tpl: 'Root/31#0' }, { tpl: 'Root/33#0' } ] );
	assert.deepEqual( [ slots[ LOGO_BOX ], slots[ LOGO_IMG ], slots[ SLOT ] ], [ undefined, undefined, undefined ], 'the roles the draft does not draw stay unread' );
} );

test( 'MUST FAIL: a logo alone inside a link in the top row is the chrome logo, and the link is absorbed with it', () => {
	const list = [ ASIDE, [ 41, 30, 'div', '', { display: 'flex' } ], [ 42, 41, 'a', '', { attrs: { href: '/' } } ], IMG( 43, 42 ), CLOSE_BTN( 44, 41 ), BODY ];
	const r = runDrawer( { list, calSettings: cal } );
	assert.deepEqual( [ 'Root/41#0', 'Root/42#0', 'Root/43#0', 'Root/44#0' ].map( ( k ) => rowOf( r, k ).rule ), Array( 4 ).fill( 'drawerTopRow' ) );
	assert.deepEqual( nodeOf( r, 'Root/30#0' ).draftSlots[ LOGO_BOX ], { tpl: 'Root/43#0' }, 'the logo, not its link' );
} );

test( 'MUST FAIL: a top-row logo a custom element draws inside a painted link: the link is the logo part, read for its pill, and the part carries the file the element draws', () => {
	const PILL = 'display: inline-flex; background: rgb(255, 255, 255); padding: 8px 10px;';
	const list = ( look, tag = 'x-logo' ) => [ ASIDE, [ 41, 30, 'div', '', { display: 'flex' } ], [ 42, 41, 'a', '', { attrs: { href: '/', ...( look ? { style: look } : {} ) } } ], [ 43, 42, tag, '', { depth: 3, attrs: { 'aria-label': 'Logo', alt: 'Logo', src: 'logo.png' } } ], CLOSE_BTN( 44, 41 ), BODY ];
	const asked = [];
	const carried = { logo: ( e ) => ( asked.push( e.key ), { id: 81, asset: 'logo', url: 'https://x.test/logo.svg' } ), menu: () => null };
	const pill = nodeOf( runDrawer( { list: list( PILL ), calSettings: cal, carried } ), 'Root/30#0' );
	assert.deepEqual( pill.draftSlots[ LOGO_BOX ], { tpl: 'Root/42#0' }, 'the painted link is the box the block draws round its logo' );
	assert.deepEqual( pill.draftSlots[ LOGO_IMG ], { tpl: 'Root/43#0' }, 'the drawing inside it is the block\'s picture' );
	assert.equal( pill.attributes.chromeLogoSource?.desktop?.id, 81, JSON.stringify( pill.attributes ) );
	assert.deepEqual( [ ...new Set( asked ) ], [ 'Root/43#0' ], 'the file asked for is the logo\'s, not the link\'s' );
	const plain = nodeOf( runDrawer( { list: list( '' ), calSettings: cal, carried } ), 'Root/30#0' );
	assert.deepEqual( plain.draftSlots[ LOGO_BOX ], { tpl: 'Root/43#0' }, 'a link that paints nothing leaves the part to the logo' );
	const img = nodeOf( runDrawer( { list: list( '', 'img' ), calSettings: cal, carried } ), 'Root/30#0' );
	assert.equal( img.attributes?.chromeLogoSource, undefined, 'an image is read with the rest of the draft\'s media' );
	const lost = runDrawer( { list: list( PILL ), calSettings: cal, carried: { ...carried, logo: () => ( { reason: 'logo.svg is not in the media map' } ) } } );
	assert.ok( lost.problems.some( ( p ) => /no chromeLogoSource is carried: logo\.svg is not in the media map/.test( p ) ), JSON.stringify( lost.problems ) );
} );

test( 'NEGATIVE: a row with anything else in it, two logos, a row not at the root, a page surface and the rule removed keep the row a container', () => {
	const heading = [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), [ 35, 31, 'h2', 'Menu', { depth: 2 } ], CLOSE_BTN( 33, 31 ), BODY ];
	assert.notEqual( rowOf( runDrawer( { list: heading } ), 'Root/31#0' ).rule, 'drawerTopRow', 'a heading in the row is not the block\'s top row' );
	assert.equal( rowOf( runDrawer( { list: heading } ), 'Root/33#0' ).rule, 'drawerClose', 'the close is still the drawer\'s own close' );
	const two = [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), IMG( 36, 31 ), CLOSE_BTN( 33, 31 ), BODY ];
	assert.notEqual( rowOf( runDrawer( { list: two } ), 'Root/31#0' ).rule, 'drawerTopRow', 'two logos are not one logo' );
	const nested = [ ASIDE, [ 37, 30, 'div', '', { display: 'flex' } ], [ 31, 37, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), CLOSE_BTN( 33, 31 ), BODY ];
	assert.notEqual( rowOf( runDrawer( { list: nested } ), 'Root/31#0' ).rule, 'drawerTopRow', 'a row inside another wrapper is not the root\'s top row' );
	const logoOnly = [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), CLOSE_BTN( 33, 30 ), BODY ];
	assert.notEqual( rowOf( runDrawer( { list: logoOnly } ), 'Root/31#0' ).rule, 'drawerTopRow', 'a row that holds no close is a container' );
	assert.notEqual( rowOf( runDrawer( { kind: 'page', list: [ ASIDE, [ 31, 30, 'div', '', { display: 'flex' } ], IMG( 32, 31 ), CLOSE_BTN( 33, 31 ), BODY ] } ), 'Root/31#0' ).rule, 'drawerTopRow', 'only on a drawer surface' );
	assert.notEqual( rowOf( runDrawer( { edit: ( R ) => delete R.drawerTopRow } ), 'Root/31#0' ).rule, 'drawerTopRow', 'the rule removed' );
	assert.deepEqual( decisionsProblems( facts( REPO ) ), [], 'the decisions file stays sound' );
} );
