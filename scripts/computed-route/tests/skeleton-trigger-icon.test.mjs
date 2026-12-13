// The header basket pill shows its bag icon where the draft draws it. Mama's SiteHeader.dc.html draws, at 1440, a bordered pill
// holding a 22px bag icon, the word "Basket" and the count; at tablet and phone the control is a borderless icon button (the same
// control, its word and border hidden). The skeleton's trigger rule (lib/skeleton-rules.mjs::triggerOf, with the entry's showIcon and
// showWord settings) writes pillShowIcon as the opposite of "the word is drawn" per device, so at 1440, where the word is drawn, the icon
// is written off and the clone's pill carries sgs-cart--pill-icon-off-lg. Harness copied from tests/skeleton-block-part-opener.test.mjs.
// Run: node tools/run-tests.mjs tests/fix-R217.test.mjs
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


const BORDER = [ [ 'border-top-width', '2px' ], [ 'border-top-style', 'solid' ], [ 'border-bottom-width', '2px' ], [ 'border-bottom-style', 'solid' ] ];
const withIcon = ( pill ) => {
	const list = HEADER( pill );
	// The bag icon (an svg, no words) is the pill's first child, drawn at every width.
	list.splice( 6, 0, [ 9, 6, 'svg', '', { depth: 2 } ] );
	return list;
};

test( 'a pill that draws its icon at every width and its word only at desktop writes the icon on at desktop too', () => {
	const pill = { ctrlStyle: BORDER, labelVisible: { 375: false, 768: false, 1440: true } };
	const node = nodeOf( run( { header: withIcon( pill ) } ), 'Root/6#0' );
	assert.deepEqual( node.attributes.pillShowWord, { desktop: true, tablet: false, mobile: false }, 'the word is drawn at desktop only' );
	assert.deepEqual( node.attributes.pillShowIcon, { desktop: true, tablet: true, mobile: true }, `the draft draws the bag icon at every width, so it is shown at every width (got ${ JSON.stringify( node.attributes.pillShowIcon ) })` );
} );

test( 'control: a pill whose icon is drawn only where its word is hidden keeps the icon off where the word shows', () => {
	const pill = { ctrlStyle: BORDER, labelVisible: { 375: false, 768: false, 1440: true } };
	const list = HEADER( pill );
	list.splice( 6, 0, [ 9, 6, 'svg', '', { depth: 2, visible: { 375: true, 768: true, 1440: false } } ] );
	const node = nodeOf( run( { header: list } ), 'Root/6#0' );
	assert.deepEqual( node.attributes.pillShowIcon, { desktop: false, tablet: true, mobile: true } );
} );

test( 'a pill that draws no icon of its own shows the block\'s icon where the word is hidden, and a picture counts as the icon the draft draws', () => {
	const pill = { ctrlStyle: BORDER, labelVisible: { 375: false, 768: false, 1440: true } };
	assert.deepEqual( nodeOf( run( { header: HEADER( pill ) } ), 'Root/6#0' ).attributes.pillShowIcon, { desktop: false, tablet: true, mobile: true } );
	const list = HEADER( pill );
	list.splice( 6, 0, [ 9, 6, 'img', '', { depth: 2, visible: { 375: false, 768: true, 1440: true } } ] );
	assert.deepEqual( nodeOf( run( { header: list } ), 'Root/6#0' ).attributes.pillShowIcon, { desktop: true, tablet: true, mobile: false } );
} );
