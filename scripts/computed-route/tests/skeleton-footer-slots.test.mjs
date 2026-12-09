// rules.footerSlots (Spec 48 §3.4): the footer block always holds exactly three row blocks, top, columns and bottom. The
// grid of link groups is the columns row; an in-flow child stacked above it is the top row, one stacked below it the bottom
// row; a floating element (fixed or absolute), inside the footer root or read beside it, goes in the bottom row. Synthetic
// inventories in the reader's shape (lib/skeleton-inventory.mjs); the proposed tree is also run through
// scripts/lib/surface-tree-shape.js::slottedRootProblems, the check wp-build-page.js applies before the browser opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { skeletonProblems } from '../lib/fill-skeleton.mjs';
import { lintSkeleton } from '../lint.mjs';
import { footerPlan, sideBySide, rootAnchored } from '../lib/skeleton-footer-slots.mjs';
import { anchorFor } from '../lib/layer-box.mjs';

const require = createRequire( import.meta.url );
const shape = require( '../../lib/surface-tree-shape.js' );
const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w, h ) => { const b = { x, y, w, h }; return { 375: b, 768: b, 1440: b }; };
const FIXED = { 375: 'fixed', 768: 'fixed', 1440: 'fixed' };
const ABS = { 375: 'absolute', 768: 'absolute', 1440: 'absolute' };
const REL = { 375: 'relative', 768: 'relative', 1440: 'relative' };
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100, 400, 100 ), visible: { 375: true, 768: true, 1440: true }, display: x.display || 'block', flexDirection: 'row', screenshots: {}, ...( x.position ? { position: x.position } : {} ), ...( x.strip ? { strip: x.strip } : {} ) } );

// A link group: a column div (n) holding a heading (n+1) and a link (n+2), drawn at the given box.
const column = ( n, parent, box, label = 'Shop', depth = 2 ) => [ el( `Root/${ n }#0`, parent, 'div', '', { depth, box } ), el( `Root/${ n + 1 }#0`, `Root/${ n }#0`, 'h4', label, { depth: depth + 1, box } ), el( `Root/${ n + 2 }#0`, `Root/${ n }#0`, 'a', `${ label } link`, { depth: depth + 1, box, attrs: { href: `/${ label }` } } ) ];
const root = () => el( 'Root/1#0', null, 'footer', '', { depth: 0, box: place( 0, 100, 400, 300 ) } );
// A grid child (Root/2) of two columns side by side.
const grid = () => [ el( 'Root/2#0', 'Root/1#0', 'div', '', { box: place( 0, 100, 400, 100 ), display: 'grid' } ), ...column( 3, 'Root/2#0', place( 0, 100, 100, 100 ), 'Shop' ), ...column( 6, 'Root/2#0', place( 150, 100, 100, 100 ), 'Help' ) ];
// A strip child of the footer root holding one text, stacked at y.
const strip = ( n, y, words ) => [ el( `Root/${ n }#0`, 'Root/1#0', 'div', '', { box: place( 0, y, 400, 30 ) } ), el( `Root/${ n + 1 }#0`, `Root/${ n }#0`, 'span', words, { depth: 2, box: place( 0, y, 400, 30 ) } ) ];
const fixedKid = ( n ) => [ el( `Root/${ n }#0`, 'Root/1#0', 'a', 'Chat', { box: place( 340, 340, 40, 40 ), attrs: { href: 'https://wa.me/1' }, position: FIXED } ) ];
const stripRoot = ( key, side ) => el( key, null, 'div', '', { strip: { side, distance: 1 }, box: place( 340, 340, 40, 40 ), position: FIXED } );
const near = ( key, side, o = {} ) => ( { key, side, distance: 1, position: 'fixed', renders: true, holdsOtherRoot: false, ...o } );
const inv = ( elements, beside = [] ) => ( { generated: 'fixture', source: 'fixture', root: 'footer', checks: { rootKey: 'Root/1#0' }, elements, ...( beside.length ? { beside } : {} ) } );
const run = ( inventory, f = facts() ) => proposeSkeleton( { inventory, facts: f, surface: 'footer', surfaceKind: 'footer', surfaceName: 'Footer', db } );
const rows = ( r ) => r.skeleton[ 0 ].innerBlocks;
const flat = ( list ) => list.flatMap( ( n ) => [ n, ...flat( n.innerBlocks || [] ) ] );
const slotOf = ( r, tpl ) => rows( r ).find( ( n ) => n.draftRef?.tpl === tpl || flat( n.innerBlocks ).some( ( c ) => c.draftRef?.tpl === tpl ) )?.attributes.rowSlot ?? null;
// footerPlan run directly on an inventory's elements, from the footer root's children.
const footerPlanOf = ( els ) => {
	const kidsOf = ( x ) => els.filter( ( e ) => e.parentKey === x.key );
	const subtree = ( x ) => [ x, ...kidsOf( x ).flatMap( subtree ) ];
	return footerPlan( kidsOf( els[ 0 ] ), { subtree, kidsOf } );
};
const shaped = ( r ) => assert.deepEqual( shape.slottedRootProblems( structuredClone( r.skeleton ) ), [], 'the tree passes the wp-build-page surface shape check' );

test( 'the decisions entry is sound: its blocks exist, its slot attribute is one the row block has, and its slots are the footer template\'s', () => {
	assert.deepEqual( decisionsProblems( facts() ), [] );
	const F = facts().decisions.rules.footerSlots;
	assert.deepEqual( F.slots, [ 'top', 'columns', 'bottom' ] );
	assert.deepEqual( shape.slottedContainers().get( 'sgs/site-footer' ).map( ( r ) => r.rowSlot ), F.slots );
	assert.ok( F.taughtBy.client && F.taughtBy.key && F.taughtBy.runtime_sha256 && F.confirm );
} );

test( 'MUST FAIL: the decisions check refuses a footer rule that does not name three slots', () => {
	const f = facts();
	const two = { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, footerSlots: { ...f.decisions.rules.footerSlots, slots: [ 'top', 'bottom' ] } } } };
	assert.ok( decisionsProblems( two ).some( ( p ) => /rules\.footerSlots must name three slots/.test( p ) ) );
} );

test( 'MUST FAIL: the grid is the columns row (the element is the row, its link groups the children) and the other two rows are empty', () => {
	const r = run( inv( [ root(), ...grid() ] ) );
	assert.equal( r.skeleton[ 0 ].name, 'sgs/site-footer' );
	assert.deepEqual( rows( r ).map( ( n ) => [ n.name, n.attributes.rowSlot ] ), [ [ 'sgs/site-footer-row', 'top' ], [ 'sgs/site-footer-row', 'columns' ], [ 'sgs/site-footer-row', 'bottom' ] ] );
	assert.equal( rows( r )[ 1 ].draftRef.tpl, 'Root/2#0' );
	assert.equal( rows( r )[ 1 ].innerBlocks.length, 2, 'the two link groups are the row\'s children' );
	assert.deepEqual( [ rows( r )[ 0 ], rows( r )[ 2 ] ].map( ( n ) => [ n.innerBlocks.length, n.draftRef ] ), [ [ 0, undefined ], [ 0, undefined ] ] );
	assert.deepEqual( r.problems, [] );
	shaped( r );
	assert.deepEqual( skeletonProblems( r.skeleton ), [] );
	assert.deepEqual( lintSkeleton( r.skeleton, db ), [] );
} );

test( 'MUST FAIL: a strip stacked above the grid is the top row and one stacked below it is the bottom row', () => {
	const r = run( inv( [ root(), ...strip( 10, 60, 'Join our newsletter' ), ...grid(), ...strip( 20, 300, 'Registered charity 12345' ) ] ) );
	assert.deepEqual( [ slotOf( r, 'Root/10#0' ), slotOf( r, 'Root/2#0' ), slotOf( r, 'Root/20#0' ) ], [ 'top', 'columns', 'bottom' ] );
	assert.equal( rows( r )[ 0 ].draftRef.tpl, 'Root/10#0', 'a single strip is the row' );
	assert.equal( rows( r )[ 2 ].draftRef.tpl, 'Root/20#0' );
	assert.deepEqual( r.problems, [] );
	shaped( r );
} );

test( 'MUST FAIL: more than one strip on a side all go inside that row, in document order, and there is no fourth row', () => {
	const r = run( inv( [ root(), ...strip( 10, 20, 'First' ), ...strip( 12, 60, 'Second' ), ...grid(), ...strip( 20, 300, 'Third' ), ...strip( 22, 340, 'Fourth' ) ] ) );
	assert.equal( rows( r ).length, 3 );
	assert.deepEqual( [ 'Root/10#0', 'Root/12#0' ].map( ( t ) => slotOf( r, t ) ), [ 'top', 'top' ] );
	assert.deepEqual( [ 'Root/20#0', 'Root/22#0' ].map( ( t ) => slotOf( r, t ) ), [ 'bottom', 'bottom' ] );
	assert.deepEqual( rows( r )[ 0 ].innerBlocks.map( ( n ) => n.draftRef?.tpl ), [ 'Root/10#0', 'Root/12#0' ], 'document order' );
	assert.equal( rows( r )[ 0 ].draftRef, undefined, 'a row holding two strips is keyless' );
	assert.deepEqual( r.problems, [] );
	shaped( r );
} );

test( 'MUST FAIL: a floating element that is a child of the footer root goes in the bottom row, after the bottom strips', () => {
	const r = run( inv( [ root(), ...grid(), ...fixedKid( 30 ), ...strip( 20, 300, 'Legal' ) ] ) );
	assert.equal( slotOf( r, 'Root/30#0' ), 'bottom' );
	assert.equal( slotOf( r, 'Root/20#0' ), 'bottom' );
	assert.equal( rows( r )[ 2 ].draftRef?.tpl, 'Root/20#0', 'the one bottom strip is the row itself' );
	assert.equal( rows( r )[ 2 ].innerBlocks.at( -1 ).draftRef?.tpl, 'Root/30#0', 'its content first, then the floating element' );
	assert.equal( slotOf( r, 'Root/2#0' ), 'columns', 'the floating element is not in the columns' );
	shaped( r );
	const alone = run( inv( [ root(), ...grid(), ...fixedKid( 30 ) ] ) );
	assert.deepEqual( [ slotOf( alone, 'Root/30#0' ), alone.problems ], [ 'bottom', [] ], 'a floating element alone still makes the bottom row' );
} );

test( 'MUST FAIL: a floating sibling read beside the footer goes in the bottom row and its surface is absorbed (stripRoots); one holding another surface\'s root, a hidden one and an in-flow one do not', () => {
	const beside = [ stripRoot( 'Root/50#0', 'after' ), el( 'Root/51#0', 'Root/50#0', 'a', 'Back to top', { depth: 2, attrs: { href: '#top' } } ) ];
	const r = run( inv( [ root(), ...grid(), ...beside ], [ near( 'Root/50#0', 'after' ) ] ) );
	assert.equal( slotOf( r, 'Root/50#0' ), 'bottom' );
	assert.deepEqual( r.proposal.stripRoots, [ 'Root/50#0' ] );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/51#0' === x.key ).strip, 'Root/50#0' );
	shaped( r );
	const holds = run( inv( [ root(), ...grid(), ...beside ], [ near( 'Root/50#0', 'after', { holdsOtherRoot: true } ) ] ) );
	assert.deepEqual( [ holds.proposal.stripRoots, rows( holds )[ 2 ].innerBlocks.length ], [ [], 0 ] );
	const hidden = run( inv( [ root(), ...grid(), ...beside ], [ near( 'Root/50#0', 'after', { renders: false } ) ] ) );
	assert.deepEqual( hidden.proposal.stripRoots, [] );
	const flow = run( inv( [ root(), ...grid(), ...beside ], [ near( 'Root/50#0', 'after', { position: 'static' } ) ] ) );
	assert.deepEqual( flow.proposal.stripRoots, [], 'an in-flow sibling is not the footer\'s' );
} );

test( 'MUST FAIL: an empty footer, and one with no grid, are still three rows; with no grid everything in flow is in the columns row', () => {
	const empty = run( inv( [ root() ] ) );
	assert.deepEqual( rows( empty ).map( ( n ) => [ n.attributes.rowSlot, n.innerBlocks.length ] ), [ [ 'top', 0 ], [ 'columns', 0 ], [ 'bottom', 0 ] ] );
	shaped( empty );
	const plain = run( inv( [ root(), ...strip( 10, 60, 'Above' ), ...strip( 20, 300, 'Below' ) ] ) );
	assert.deepEqual( rows( plain ).map( ( n ) => n.attributes.rowSlot ), [ 'top', 'columns', 'bottom' ] );
	assert.deepEqual( [ slotOf( plain, 'Root/11#0' ), slotOf( plain, 'Root/21#0' ) ], [ 'columns', 'columns' ], 'with no grid nothing is split off' );
	assert.deepEqual( [ rows( plain )[ 0 ].innerBlocks.length, rows( plain )[ 2 ].innerBlocks.length ], [ 0, 0 ] );
	shaped( plain );
} );

test( 'MUST FAIL: a wrapper of stacked bands is read through: a band of links above the grid is the top row, the grid with the most links the columns, a strip below the wrapper the bottom row', () => {
	// Root/1 > [ Root/30 wrapper > [ Root/40 contact band (two link cards side by side), Root/2 grid (three columns) ], Root/20 strip ].
	const wrap = el( 'Root/30#0', 'Root/1#0', 'div', '', { box: place( 0, 60, 400, 240 ) } );
	const band = [ el( 'Root/40#0', 'Root/30#0', 'div', '', { depth: 2, box: place( 0, 60, 400, 40 ) } ), ...column( 41, 'Root/40#0', place( 0, 60, 100, 40 ), 'Call', 3 ), ...column( 44, 'Root/40#0', place( 150, 60, 100, 40 ), 'Email', 3 ) ];
	const g = [ el( 'Root/2#0', 'Root/30#0', 'div', '', { depth: 2, box: place( 0, 100, 400, 100 ), display: 'grid' } ), ...column( 3, 'Root/2#0', place( 0, 100, 100, 100 ), 'Shop', 3 ), ...column( 6, 'Root/2#0', place( 150, 100, 100, 100 ), 'Help', 3 ), ...column( 50, 'Root/2#0', place( 300, 100, 100, 100 ), 'About', 3 ) ];
	const r = run( inv( [ root(), wrap, ...band, ...g, ...strip( 20, 300, 'Copyright' ) ] ) );
	assert.deepEqual( [ slotOf( r, 'Root/40#0' ), slotOf( r, 'Root/2#0' ), slotOf( r, 'Root/20#0' ) ], [ 'top', 'columns', 'bottom' ] );
	assert.equal( rows( r )[ 1 ].draftRef.tpl, 'Root/2#0', 'the grid with the most links is the columns row itself' );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/30#0' === x.key )?.action, 'unwrap', 'the wrapper read through is recorded as unwrapped' );
	const withChat = run( inv( [ root(), wrap, ...band, ...g, ...strip( 20, 300, 'Copyright' ), ...fixedKid( 60 ) ] ) );
	assert.equal( rows( withChat )[ 2 ].draftRef?.tpl, 'Root/20#0', 'one bottom strip stays the row itself when a floating element joins it' );
	assert.ok( flat( rows( withChat )[ 2 ].innerBlocks ).some( ( n ) => 'Root/60#0' === n.draftRef?.tpl ), 'the floating element is inside it' );
	assert.deepEqual( r.problems, [] );
	shaped( r );
} );

// A painted band (Root/30) around a width wrapper (Root/31) holding a call to action (Root/32), the link grid (Root/2) and a
// legal line (Root/34), all stacked, below two stacked strips (Root/10, Root/12): the grid is two levels down.
const bandAround = () => [
	el( 'Root/30#0', 'Root/1#0', 'div', '', { box: place( 0, 100, 400, 260 ) } ),
	el( 'Root/31#0', 'Root/30#0', 'div', '', { depth: 2, box: place( 20, 120, 360, 220 ) } ),
	el( 'Root/32#0', 'Root/31#0', 'div', '', { depth: 3, box: place( 20, 120, 360, 40 ) } ), el( 'Root/33#0', 'Root/32#0', 'h2', 'Hungry?', { depth: 4, box: place( 20, 120, 360, 40 ) } ),
	el( 'Root/2#0', 'Root/31#0', 'div', '', { depth: 3, box: place( 20, 170, 360, 100 ), display: 'grid' } ), ...column( 3, 'Root/2#0', place( 20, 170, 100, 100 ), 'Shop', 4 ), ...column( 6, 'Root/2#0', place( 170, 170, 100, 100 ), 'Help', 4 ),
	el( 'Root/34#0', 'Root/31#0', 'div', '', { depth: 3, box: place( 20, 290, 360, 30 ) } ), el( 'Root/35#0', 'Root/34#0', 'span', '(c) 2026', { depth: 4, box: place( 20, 290, 360, 30 ) } ),
];

test( 'MUST FAIL: with no grid among the root\'s children, the child holding the grid deeper down (a painted band) is the columns row and the strips stacked above it are the top row', () => {
	const els = [ root(), ...strip( 10, 20, 'Instagram' ), ...strip( 12, 60, 'Marquee' ), ...bandAround() ];
	const plan = footerPlanOf( els );
	assert.deepEqual( [ plan.mode, plan.top.map( ( x ) => x.key ), plan.columns.map( ( x ) => x.key ), plan.bottom ], [ 'holds', [ 'Root/10#0', 'Root/12#0' ], [ 'Root/30#0' ], [] ] );
	const r = run( inv( els ) );
	assert.equal( rows( r )[ 1 ].draftRef?.tpl, 'Root/30#0', 'the band is the columns row itself, so its paint is the row\'s' );
	assert.deepEqual( [ slotOf( r, 'Root/10#0' ), slotOf( r, 'Root/12#0' ), slotOf( r, 'Root/2#0' ), slotOf( r, 'Root/34#0' ) ], [ 'top', 'top', 'columns', 'columns' ] );
	assert.deepEqual( r.problems, [] );
	shaped( r );
} );

test( 'MUST FAIL: a row with no layout of its own whose children the draft stacks takes the rule\'s stackedRow settings (a keyless row of two strips, and a band row in block flow)', () => {
	const F = facts().decisions.rules.footerSlots;
	assert.deepEqual( F.stackedRow, { layout: 'grid', columns: { desktop: 1, tablet: 1, mobile: 1 } } );
	const r = run( inv( [ root(), ...strip( 10, 20, 'Instagram' ), ...strip( 12, 60, 'Marquee' ), ...bandAround() ] ) );
	const pick = ( n ) => Object.fromEntries( Object.keys( F.stackedRow ).map( ( k ) => [ k, n.attributes[ k ] ] ) );
	assert.deepEqual( pick( rows( r )[ 0 ] ), F.stackedRow, 'the keyless top row stacks its two strips' );
	assert.deepEqual( pick( rows( r )[ 1 ] ), F.stackedRow, 'the band row (display block) stacks its call to action, grid and legal line' );
	assert.deepEqual( rows( r )[ 2 ].attributes, { rowSlot: 'bottom' }, 'an empty row takes nothing' );
	assert.deepEqual( decisionsProblems( facts() ), [] );
	const f = facts();
	const bad = { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, footerSlots: { ...F, stackedRow: { noSuchSetting: 1 } } } } };
	assert.ok( decisionsProblems( bad ).some( ( p ) => /stackedRow\.noSuchSetting must name a structural setting/.test( p ) ) );
	const styled = { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, footerSlots: { ...F, stackedRow: { gap: { desktop: '0px' } } } } } };
	assert.ok( decisionsProblems( styled ).some( ( p ) => /stackedRow\.gap must name a structural setting/.test( p ) ), 'a style setting is refused' );
	assert.deepEqual( lintSkeleton( r.skeleton, db ), [] );
	shaped( r );
} );

test( 'a row whose element is a grid keeps its own layout, and a row whose children sit side by side takes no stackedRow (the stacking rule does not fire)', () => {
	const r = run( inv( [ root(), ...grid() ] ) );
	assert.equal( rows( r )[ 1 ].attributes.layout, 'grid' );
	assert.equal( rows( r )[ 1 ].attributes.columns, undefined );
	const flexStrip = [ el( 'Root/20#0', 'Root/1#0', 'div', '', { box: place( 0, 300, 400, 30 ), display: 'flex' } ), el( 'Root/21#0', 'Root/20#0', 'span', 'Legal', { depth: 2, box: place( 0, 300, 400, 30 ) } ) ];
	const legal = run( inv( [ root(), ...grid(), ...flexStrip ] ) );
	assert.deepEqual( [ rows( legal )[ 2 ].attributes.layout, rows( legal )[ 2 ].attributes.columns ], [ 'flex', undefined ], 'a flex strip row keeps its flex layout though its one child stacks' );
	const pair = [ el( 'Root/10#0', 'Root/1#0', 'div', '', { box: place( 0, 60, 180, 30 ) } ), el( 'Root/11#0', 'Root/10#0', 'span', 'Left', { depth: 2, box: place( 0, 60, 180, 30 ) } ), el( 'Root/12#0', 'Root/1#0', 'div', '', { box: place( 200, 60, 180, 30 ) } ), el( 'Root/13#0', 'Root/12#0', 'span', 'Right', { depth: 2, box: place( 200, 60, 180, 30 ) } ) ];
	const side = run( inv( [ root(), ...pair ] ) );
	assert.equal( rows( side )[ 1 ].innerBlocks.length, 2 );
	assert.equal( rows( side )[ 1 ].attributes.columns, undefined, 'two strips side by side are not stacked' );
} );

test( 'a grid that floats inside an in-flow child, or no grid at all, leaves the footer in one columns row (the holding rule does not fire)', () => {
	const floatingGrid = [ el( 'Root/40#0', 'Root/1#0', 'div', '', { box: place( 0, 300, 400, 100 ) } ), el( 'Root/2#0', 'Root/40#0', 'div', '', { depth: 2, box: place( 0, 300, 400, 100 ), display: 'grid', position: FIXED } ), ...column( 3, 'Root/2#0', place( 0, 300, 100, 100 ), 'Shop', 3 ), ...column( 6, 'Root/2#0', place( 150, 300, 100, 100 ), 'Help', 3 ) ];
	const plan = footerPlanOf( [ root(), ...strip( 10, 20, 'Above' ), ...strip( 12, 60, 'Below' ), ...floatingGrid ] );
	assert.deepEqual( [ plan.mode, plan.columns.map( ( x ) => x.key ) ], [ 'none', [ 'Root/10#0', 'Root/12#0', 'Root/40#0' ] ] );
	const stackedOnly = footerPlanOf( [ root(), ...strip( 10, 20, 'Above' ), el( 'Root/30#0', 'Root/1#0', 'div', '', { box: place( 0, 100, 400, 100 ) } ), ...column( 3, 'Root/30#0', place( 0, 100, 100, 50 ), 'Shop', 2 ), ...column( 6, 'Root/30#0', place( 0, 150, 100, 50 ), 'Help', 2 ) ] );
	assert.equal( stackedOnly.mode, 'none', 'link groups stacked inside a child are not a grid it holds' );
} );

test( 'a link column (a heading over its links, stacked) is never read through: the band of the root\'s own columns stays whole', () => {
	const cols = [ ...column( 3, 'Root/1#0', place( 0, 100, 100, 100 ), 'Shop', 1 ), ...column( 6, 'Root/1#0', place( 150, 100, 100, 100 ), 'Help', 1 ) ];
	const plan = footerPlanOf( [ root(), ...cols ] );
	assert.deepEqual( plan.columns.map( ( x ) => x.key ), [ 'Root/3#0', 'Root/6#0' ] );
} );

test( 'MUST FAIL: link groups that are children of the root itself, side by side, are the columns (the band) with strips around them', () => {
	const cols = [ ...column( 3, 'Root/1#0', place( 0, 100, 100, 100 ), 'Shop', 1 ), ...column( 6, 'Root/1#0', place( 150, 100, 100, 100 ), 'Help', 1 ) ];
	const r = run( inv( [ root(), ...strip( 10, 60, 'Above' ), ...cols, ...strip( 20, 300, 'Below' ) ] ) );
	assert.deepEqual( [ slotOf( r, 'Root/10#0' ), slotOf( r, 'Root/3#0' ), slotOf( r, 'Root/6#0' ), slotOf( r, 'Root/20#0' ) ], [ 'top', 'columns', 'columns', 'bottom' ] );
	shaped( r );
} );

test( 'the plan\'s signals: side by side needs separate horizontal extents with shared vertical extent; a stacked pair is not a grid', () => {
	const a = { key: 'a', box: place( 0, 0, 100, 50 ) };
	const b = { key: 'b', box: place( 150, 0, 100, 50 ) };
	const c = { key: 'c', box: place( 0, 100, 100, 50 ) };
	assert.deepEqual( sideBySide( [ a, b ] ).map( ( x ) => x.key ), [ 'a', 'b' ] );
	assert.deepEqual( sideBySide( [ a, c ] ), [] );
	assert.deepEqual( sideBySide( [ a, { key: 'd', box: place( 150, 100, 100, 50 ) } ] ), [], 'diagonal: apart horizontally but not on one row' );
	const kids = [ { key: 'k', tag: 'div', box: place( 0, 0, 400, 100 ) } ];
	assert.equal( footerPlan( kids, { subtree: ( x ) => [ x ], kidsOf: () => [] } ).mode, 'none' );
} );

test( 'with the rule\'s slot attribute removed, the footer is built as before and each element that would have had a row is raised', () => {
	const f = facts();
	const nulled = { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, footerSlots: { ...f.decisions.rules.footerSlots, slotAttribute: null } } } };
	const r = run( inv( [ root(), ...grid(), ...fixedKid( 30 ) ] ), nulled );
	assert.ok( r.problems.some( ( p ) => p.startsWith( 'Root/30#0' ) && /no row: rules\.footerSlots names no slot attribute/.test( p ) ), JSON.stringify( r.problems ) );
	assert.ok( rows( r ).every( ( n ) => undefined === n.attributes?.rowSlot ) );
	assert.ok( flat( r.skeleton ).some( ( n ) => 'Root/2#0' === n.draftRef?.tpl ), 'the content is still built' );
} );

// A footer root the draft positions (position: relative), and bare layers inside it: a 5px gradient bar along its top edge and a
// glow disc off its top-right corner, both absolute against the root.
const posRoot = () => el( 'Root/1#0', null, 'footer', '', { depth: 0, box: place( 0, 100, 400, 300 ), position: REL } );
const layer = ( n, parent, style, x = {} ) => el( `Root/${ n }#0`, parent, 'span', '', { depth: x.depth ?? 1, attrs: { 'aria-hidden': 'true', style }, position: x.position ?? ABS, box: x.box ?? place( 0, 100, 400, 5 ) } );
const BAR = 'position: absolute; left: 0px; right: 0px; top: 0px; height: 5px; background: linear-gradient(90deg, rgb(216, 202, 80) 0%, rgb(10, 126, 168) 100%);';
const GLOW = 'position: absolute; right: -180px; top: -180px; width: 520px; height: 520px; border-radius: 50%; background: radial-gradient(circle, rgba(46, 173, 226, 0.16), rgba(46, 173, 226, 0) 70%); pointer-events: none;';
const onRoot = ( r ) => r.skeleton[ 0 ].innerBlocks.filter( ( n ) => 'sgs/site-footer-row' !== n.name );

test( 'MUST FAIL: a decorative layer the footer root positions stays on the root after the three rows, drawn against the whole footer, not in the bottom row', () => {
	// The bar stops short of the footer's sides, so it is no edge strip (lib/skeleton-edge-border.mjs): it stays a layer.
	const r = run( inv( [ posRoot(), layer( 60, 'Root/1#0', BAR, { box: place( 20, 100, 360, 5 ) } ), layer( 61, 'Root/1#0', GLOW, { box: place( 220, -80, 520, 520 ) } ), ...grid(), ...strip( 20, 300, 'Legal' ) ] ) );
	assert.deepEqual( rows( r ).map( ( n ) => n.name ), [ 'sgs/site-footer-row', 'sgs/site-footer-row', 'sgs/site-footer-row', 'sgs/decorative-image', 'sgs/decorative-image' ], 'the rows, then the layers in document order' );
	assert.deepEqual( onRoot( r ).map( ( n ) => n.draftRef?.tpl ), [ 'Root/60#0', 'Root/61#0' ] );
	assert.deepEqual( [ slotOf( r, 'Root/60#0' ), slotOf( r, 'Root/61#0' ) ], [ null, null ], 'no row holds a layer' );
	assert.equal( rows( r )[ 2 ].draftRef?.tpl, 'Root/20#0', 'the bottom row is the strip alone' );
	assert.deepEqual( rows( r )[ 2 ].innerBlocks.map( ( n ) => n.draftRef?.tpl ).filter( ( t ) => /Root\/6[01]#/.test( t ) ), [] );
	assert.deepEqual( r.problems, [] );
	shaped( r );
	assert.deepEqual( skeletonProblems( r.skeleton ), [] );
	assert.deepEqual( lintSkeleton( r.skeleton, db ), [] );
	assert.equal( anchorFor( r.skeleton[ 0 ].name ), 'section', 'Fill anchors a layer on the footer to the whole footer (anchorTo section), which the footer lifts to its root' );
	assert.equal( anchorFor( 'sgs/site-footer-row' ), null, 'a layer inside a row is placed against its row' );
} );

test( 'a fixed layer, a layer under an unpositioned root and a floating control the footer does not accept stay in the bottom row (the root rule does not fire)', () => {
	const fixed = run( inv( [ posRoot(), layer( 60, 'Root/1#0', BAR.replace( 'absolute', 'fixed' ), { position: FIXED } ), ...grid() ] ) );
	assert.deepEqual( [ slotOf( fixed, 'Root/60#0' ), onRoot( fixed ).length ], [ 'bottom', 0 ], 'a fixed layer paints against the screen' );
	const unpositioned = run( inv( [ root(), layer( 60, 'Root/1#0', BAR ), ...grid() ] ) );
	assert.deepEqual( [ slotOf( unpositioned, 'Root/60#0' ), onRoot( unpositioned ).length ], [ 'bottom', 0 ], 'an unpositioned root is not the layer\'s containing block' );
	const control = run( inv( [ posRoot(), el( 'Root/60#0', 'Root/1#0', 'a', 'Back to top', { attrs: { href: '#top' }, position: ABS, box: place( 340, 340, 40, 40 ) } ), ...grid() ] ) );
	assert.deepEqual( [ slotOf( control, 'Root/60#0' ), onRoot( control ).length ], [ 'bottom', 0 ], 'a control is no block the footer takes beside its rows' );
	shaped( fixed );
	shaped( control );
} );

test( 'MUST FAIL: rootAnchored: absolute at every drawn width, never fixed, with the root positioned and every element between static', () => {
	const r = posRoot();
	const mid = ( pos ) => el( 'Root/70#0', 'Root/1#0', 'div', '', { position: pos } );
	const deep = layer( 71, 'Root/70#0', BAR, { depth: 2 } );
	const byKey = ( ...els ) => new Map( els.map( ( x ) => [ x.key, x ] ) );
	const direct = layer( 60, 'Root/1#0', BAR );
	assert.equal( rootAnchored( direct, r, { byKey: byKey( r, direct ) } ), true, 'a child of the root' );
	assert.equal( rootAnchored( deep, r, { byKey: byKey( r, mid( { 375: 'static', 768: 'static', 1440: 'static' } ), deep ) } ), true, 'through a static element' );
	assert.equal( rootAnchored( deep, r, { byKey: byKey( r, mid( REL ), deep ) } ), false, 'a positioned element between is its containing block' );
	assert.equal( rootAnchored( deep, r, { byKey: byKey( r, mid( { 375: 'static', 768: 'relative', 1440: 'static' } ), deep ) } ), false, 'at one width is enough' );
	const unpos = { ...r, position: { 375: 'relative', 768: 'static', 1440: 'relative' } };
	assert.equal( rootAnchored( direct, unpos, { byKey: byKey( unpos, direct ) } ), false, 'the root must be positioned at every width the layer is drawn' );
	const once = { ...direct, position: { 375: 'static', 768: 'absolute', 1440: 'absolute' } };
	assert.equal( rootAnchored( once, r, { byKey: byKey( r, once ) } ), false, 'absolute at only some widths' );
	const hidden = { ...once, visible: { 375: false, 768: true, 1440: true } };
	assert.equal( rootAnchored( hidden, r, { byKey: byKey( r, hidden ) } ), true, 'a width the layer is not drawn at does not count' );
	assert.equal( rootAnchored( direct, r, { byKey: byKey( r, direct ), declared: () => 'fixed' } ), false, 'declared fixed' );
	const stray = layer( 62, 'Root/99#0', BAR );
	assert.equal( rootAnchored( stray, r, { byKey: byKey( r, stray ) } ), false, 'an element outside the root' );
	assert.equal( rootAnchored( direct, null, { byKey: byKey( r, direct ) } ), false, 'no root' );
} );

test( 'MUST FAIL: the surface shape check takes a block the root\'s allowedBlocks names beside its rows and refuses any other', () => {
	const rowsOf = ( extra ) => [ { name: 'sgs/site-footer', innerBlocks: [ ...[ 'top', 'columns', 'bottom' ].map( ( s ) => ( { name: 'sgs/site-footer-row', attributes: { rowSlot: s }, innerBlocks: [] } ) ), extra ] } ];
	assert.deepEqual( shape.besideBlocks( 'sgs/site-footer' ), [ 'sgs/decorative-image' ] );
	assert.deepEqual( shape.slottedRootProblems( rowsOf( { name: 'sgs/decorative-image', attributes: {}, innerBlocks: [] } ) ), [] );
	assert.ok( shape.slottedRootProblems( rowsOf( { name: 'sgs/text', attributes: {}, innerBlocks: [] } ) ).some( ( p ) => /holds row 4 \(sgs\/text\), but its only rows are sgs\/site-footer-row/.test( p ) ) );
	assert.deepEqual( shape.besideBlocks( 'sgs/site-header' ).includes( 'sgs/decorative-image' ), false, 'the header takes no layer' );
} );
