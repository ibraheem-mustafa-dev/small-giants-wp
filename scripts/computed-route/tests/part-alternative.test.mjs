// A block that draws a part of its own where the draft draws another element (the navigation block draws the burger the draft puts in a
// cell of its compact bar, beside the desktop navigation that is the block's element) takes its root's layout at those widths from that
// cell (Spec 48 FR-48-6; lib/skeleton-part-slots.mjs::droppedAlternative, the node's `widthAlternatives`, read by
// lib/fill-read-alternates.mjs). Before this the cell was dropped with nothing read from it, so the block's root kept the desktop
// navigation's centred `justify-content` at tablet and mobile and the burger sat in the middle of its column (Mama's header,
// 2026-12-12: the burger's left edge 136px from the screen edge at 768 against the draft's 20px, 38px against 8px at 375).
// Skeleton side: the burger's wrapper that held only the burger. Gate side: the navigation's collapse width comes from the cell.
// Read side: a real browser over a planted draft. Pure functions, a temporary folder and a headless browser: no site.
// Mutation list: tests/part-alternative.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { skeletonProblems, skeletonNodes } from '../lib/fill-skeleton.mjs';
import { droppedAlternative } from '../lib/skeleton-part-slots.mjs';
import { widthGateWrites } from '../lib/fill-width-gate.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Example Co' } );
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
const idOf = ( n ) => n.variantKey ?? n.draftRef?.tpl;
const nodeAt = ( r, key ) => nodes( r.skeleton ).find( ( n ) => idOf( n ) === key );
const at = ( x, y, w = 100 ) => ( { x, y, w, h: 20 } );
const el = ( id, parent, tag, words, x = {} ) => {
	const shown = x.widths || [ 375, 768, 1440 ];
	const vis = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, shown.includes( w ) ] ) );
	const box = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, vis[ w ] ? x.box : null ] ) );
	return { key: `Root/${ id }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth: x.depth ?? 1, tag, template: 'Root', tpl: id, attrs: x.attrs || {}, words, allText: x.allText ?? words, membership: [], srcTag: tag, srcOwnText: words, snippet: x.snippet ?? `<${ tag } data-dc-tpl="${ id }">${ words }</${ tag }>`, visible: vis, box, display: x.display || 'block', position: 'static', flexDirection: 'row', screenshots: {} };
};
const inv = ( elements ) => ( { checks: {}, source: 'fixture', root: 'header', generated: 'fixture', elements } );
const DRAWER = { elements: {}, surfaces: { 'S-09': { id: 'S-09', kind: 'drawer', name: 'Mobile menu', parent: null } } };
const run = ( elements ) => proposeSkeleton( { inventory: inv( elements ), facts, surface: 'header', surfaceKind: 'header', surfaceName: 'Header', db, factRecord: DRAWER, openers: { 'S-09': 'Burger button (toggleMobile) on tablet and mobile' } } );
const BURGER = '<button data-dc-tpl="59" sc-camel-on-click="{{ toggleMobile }}"></button>';
// A header row (40, its inner box 41): a logo link (42), the compact bar's cell (56) holding the burger (59) and, with `withButton`, a tablet-only button
// (58), the desktop navigation (45, drawn at `navAt`) and a desktop-only button (54).
const ROW = ( { navAt = [ 1440 ], withButton = false, cellAt = [ 375, 768 ] } = {} ) => [
	el( 1, null, 'header', '', { depth: 0, box: at( 0, 0, 1000 ) } ),
	el( 40, 1, 'div', '', { depth: 1, box: at( 0, 0, 1000 ) } ),
	el( 41, 40, 'div', '', { depth: 2, box: at( 0, 0, 1000 ), display: 'flex' } ),
	el( 42, 41, 'a', 'Home page', { depth: 3, box: at( 0, 0 ), attrs: { href: '/' } } ),
	el( 56, 41, 'div', '', { depth: 3, widths: cellAt, box: at( 500, 0, 160 ), display: 'flex' } ),
	...( withButton ? [ el( 58, 56, 'a', 'Register now', { depth: 4, widths: [ 768 ], box: at( 500, 0 ), attrs: { href: '/apply' } } ) ] : [] ),
	el( 59, 56, 'button', '', { depth: 4, widths: cellAt, box: at( 610, 0, 48 ), snippet: BURGER } ),
	el( 45, 41, 'nav', '', { depth: 3, widths: navAt, box: at( 200, 0, 400 ), display: 'flex', allText: 'Home About' } ),
	el( 46, 45, 'a', 'Home', { depth: 4, widths: navAt, box: at( 200, 0, 50 ), attrs: { href: '/' } } ),
	el( 47, 45, 'a', 'About', { depth: 4, widths: navAt, box: at( 260, 0, 50 ), attrs: { href: '/about' } } ),
	el( 54, 41, 'a', 'Register today', { depth: 3, widths: [ 1440 ], box: at( 700, 0 ), attrs: { href: '/apply' } } ),
];

test( 'MUST FAIL: the navigation takes the burger\'s cell as its element at the widths the cell is drawn, and the cell is no node of its own', () => {
	const r = run( ROW() );
	const nav = nodeAt( r, 'Root/45#0' );
	assert.equal( nav.name, 'sgs/nav-bar-menu' );
	assert.deepEqual( nav.widthAlternatives, [ { key: 'Root/56#0', shown: [ 375, 768 ] } ] );
	assert.equal( nodeAt( r, 'Root/56#0' ), undefined, 'the cell held only the burger: no block of its own' );
	assert.deepEqual( skeletonProblems( r.skeleton ), [] );
	const jobs = skeletonNodes( r.skeleton ).find( ( n ) => 'sgs/nav-bar-menu' === n.name );
	assert.deepEqual( jobs.node.widthAlternatives.map( ( a ) => a.key ), [ 'Root/56#0' ] );
} );

test( 'negative controls: a cell that keeps other content, a navigation drawn at every width, a cell drawn where the navigation is', () => {
	assert.equal( nodeAt( run( ROW( { withButton: true } ) ), 'Root/45#0' ).widthAlternatives, undefined, 'a cell that holds a button besides the burger stays a node of its own' );
	assert.equal( nodeAt( run( ROW( { navAt: [ 375, 768, 1440 ] } ) ), 'Root/45#0' ).widthAlternatives, undefined, 'a navigation drawn at the cell\'s widths reads its own element there' );
	assert.equal( nodeAt( run( ROW( { navAt: [ 768, 1440 ] } ) ), 'Root/45#0' ).widthAlternatives, undefined, 'a cell drawn where the navigation is (768) is no alternative to it' );
} );

test( 'droppedAlternative: a cell and an element that share no width, widths shared, no cell, no key', () => {
	const m = { shownAt: ( e ) => e.shown };
	const finder = ( e ) => ( e.key ? { tpl: e.key } : null );
	const cell = ( shown, key = 'Root/56#0' ) => ( { shown, key } );
	assert.deepEqual( droppedAlternative( { cell: cell( [ 375, 768 ] ), own: { shown: [ 1440 ] }, m, finder } ), { key: 'Root/56#0', shown: [ 375, 768 ] } );
	assert.equal( droppedAlternative( { cell: cell( [ 375, 768 ] ), own: { shown: [ 768, 1440 ] }, m, finder } ), null );
	assert.equal( droppedAlternative( { cell: cell( [] ), own: { shown: [ 1440 ] }, m, finder } ), null );
	assert.equal( droppedAlternative( { cell: null, own: { shown: [ 1440 ] }, m, finder } ), null );
	assert.equal( droppedAlternative( { cell: cell( [ 375 ] ), own: null, m, finder } ), null );
	assert.equal( droppedAlternative( { cell: cell( [ 375 ], null ), own: { shown: [ 1440 ] }, m, finder } ), null );
} );

// ---- the width gate: the navigation keeps the collapse width it took from its own gate ----
const gate = ( key, width ) => [ key, { template: { tag: 'sc-if', membership: { scIf: [] } }, logic: { holes: {}, width, via: 'isD' } } ];
const leaf = ( key, scIf, chain = [] ) => [ key, { template: { tag: 'div', parentChain: chain, membership: { scIf: scIf.map( ( k ) => ( { key: k, value: '{{ x }}' } ) ) } }, logic: { holes: {} } } ];
const gateFacts = () => ( { elements: Object.fromEntries( [ leaf( 'Page/20', [] ), gate( 'Page/30', { w: '>=', n: 1024 } ), leaf( 'Page/45', [ 'Page/30' ], [ 'Page/30', 'Page/20' ] ), gate( 'Page/31', { w: '<', n: 1024 } ), leaf( 'Page/56', [ 'Page/31' ], [ 'Page/31', 'Page/20' ] ) ] ) } );
const gated = ( alternatives ) => {
	const flat = [ { name: 'sgs/nav-bar-menu', attributes: {}, innerBlocks: [], ref: 'r0' } ];
	const list = [ { index: 0, name: 'sgs/nav-bar-menu', parent: null, node: { draftRef: { tpl: 'Page/45#0' }, ...( alternatives ? { widthAlternatives: alternatives } : {} ) }, children: [], targets: [] } ];
	return { flat, ...widthGateWrites( { nodes: list, flat, refOf: ( n ) => n.ref, facts: gateFacts(), db, scope: 'header', entries: [], date: '2026-12-13' } ) };
};

test( 'MUST FAIL: with the cell as its alternative the navigation still takes the draft\'s own collapse width and is hidden at no width; without one it does as before', () => {
	const alt = gated( [ { key: 'Page/56#0', shown: [ 375, 768 ] } ] );
	assert.deepEqual( alt.flat[ 0 ].attributes, { collapsePoint: 1024 } );
	assert.deepEqual( alt.ledger, [] );
	const plain = gated( null );
	assert.deepEqual( plain.flat[ 0 ].attributes, { collapsePoint: 1024 }, 'the same value comes from the navigation\'s own gate' );
} );

// ---- read side: a real browser over a planted draft ----
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 }
.bar { display: grid; grid-template-columns: 1fr auto 1fr; padding: 0 8px }
.cell { display: flex; align-items: center }
nav { display: none; justify-content: center }
@media (min-width: 1024px) { .cell { display: none } nav { display: flex } }
</style></head><body><div class="sc-host" data-sc-name="Root"><header class="bar">
<div class="cell" data-dc-tpl="56"><button data-dc-tpl="59">=</button></div>
<nav data-dc-tpl="45"><a>Shop</a><a>Help</a></nav>
</header></div></body></html>`;
const TREE = [ { name: 'sgs/nav-bar-menu', attributes: {}, innerBlocks: [], draftRef: { tpl: 'Root/45#0' }, widthAlternatives: [ { key: 'Root/56#0', shown: [ 375, 768 ] } ] } ];
let served;
let read;
let plain;
let list;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'part-alt-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	list = skeletonNodes( TREE );
	read = await readDraft( { url: served.url, nodes: list, headless: true, sweep: false } );
	plain = await readDraft( { url: served.url, nodes: skeletonNodes( [ { ...TREE[ 0 ], widthAlternatives: undefined } ] ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const justify = ( r, w ) => r.widths[ w ][ list[ 0 ].targets[ 0 ].id ]?.styles?.[ 'justify-content' ];

test( 'MUST FAIL: at 375 and 768 the navigation root reads the burger cell\'s layout (start), at 1440 its own (centre)', () => {
	assert.equal( justify( read, 1440 ), 'center' );
	for ( const w of [ 375, 768 ] ) {
		assert.notEqual( justify( read, w ), 'center', `${ w }: the desktop navigation's centring is not the cell's layout` );
		assert.equal( read.widths[ w ][ list[ 0 ].targets[ 0 ].id ].styles.display, 'flex', `${ w }: the cell is a drawn flex box` );
	}
	assert.equal( plain.widths[ 375 ][ list[ 0 ].targets[ 0 ].id ].styles.display, 'none', 'without the alternative the root reads the hidden desktop navigation' );
	assert.ok( ! JSON.stringify( read.widths ).includes( '>alt:' ) );
} );
