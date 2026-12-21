// A header strip whose claims the draft's code words or drops by width (rules.headerStripBar): one trust bar holding one item per
// claim and per wording, each item named with the draft element it reads (`>item:<n>`) and, for a claim worded differently by
// width, the widths its wording is drawn at (`draftItems.shown`). Fill then hides each item where the draft does not draw it
// (lib/fill-item-gate.mjs). Synthetic inventories in the reader's shape, as tests/skeleton-header-slots.test.mjs builds them.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { skeletonProblems, skeletonNodes, originMap, cleanTree, ITEM_SLOT } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );
const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const boxes = ( y, h = 20, w = 100, x = 0 ) => { const b = { x, y, w, h }; return { 375: b, 768: b, 1440: b }; };
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || boxes( 100 ), visible: x.visible || { 375: true, 768: true, 1440: true }, display: x.display || 'block', flexDirection: 'row', screenshots: {}, ...( x.wordsAt ? { wordsAt: x.wordsAt } : {} ), ...( x.strip ? { strip: x.strip } : {} ) } );
const stripRoot = ( key, side ) => el( key, null, 'div', '', { strip: { side, distance: 1 }, box: boxes( 'before' === side ? 0 : 300 ) } );
const near = ( key, side ) => ( { key, side, distance: 1, position: 'relative', renders: true, holdsOtherRoot: false } );
const header = () => [ el( 'Root/1#0', null, 'header', '', { depth: 0, box: boxes( 90, 60 ) } ), el( 'Root/2#0', 'Root/1#0', 'div', '', { depth: 1, display: 'flex' } ), el( 'Root/3#0', 'Root/2#0', 'nav', '', { depth: 2 } ), el( 'Root/4#0', 'Root/3#0', 'a', 'Shop', { depth: 3, attrs: { href: '/shop' } } ), el( 'Root/5#0', 'Root/3#0', 'a', 'Help', { depth: 3, attrs: { href: '/help' } } ) ];
const inv = ( elements, beside = [] ) => ( { generated: 'fixture', source: 'fixture', root: 'header', checks: { rootKey: 'Root/1#0' }, elements, ...( beside.length ? { beside } : {} ) } );
// The calibration of the trust bar's item settings, as the route reads it: the first item's own box and its label.
const calibrated = () => ( { itemGap: { slot: '.sgs-trust-bar__badge:nth-of-type(1)' }, labelFontSize: { slot: '.sgs-trust-bar__badge:nth-of-type(1) > .sgs-trust-bar__badge-label' } } );
const run = ( inventory ) => proposeSkeleton( { inventory, facts: facts(), surface: 'header', surfaceKind: 'header', surfaceName: 'Header', db, calSettings: calibrated } );
const rows = ( r ) => r.skeleton[ 0 ].innerBlocks;
const ALL = { 375: true, 768: true, 1440: true };

// A strip of three words-only claims between "·" glyphs, as Mama's header strip draws them: the first and last claim are worded
// differently on a phone, the middle claim is drawn at the widest width only.
function strip( { wordsAt = true } = {} ) {
	const wide = { 375: false, 768: false, 1440: true };
	const out = [ stripRoot( 'Root/10#0', 'before' ), el( 'Root/11#0', 'Root/10#0', 'div', '', { depth: 2, display: 'flex' } ) ];
	const at = ( short, long ) => ( wordsAt ? { wordsAt: { 375: short, 768: long, 1440: long } } : {} );
	out.push( el( 'Root/12#0', 'Root/11#0', 'span', 'Baked fresh', { depth: 3, box: boxes( 0, 20, 100, 0 ), ...at( 'Baked', 'Baked fresh' ) } ) );
	out.push( el( 'Root/13#0', 'Root/11#0', 'span', '·', { depth: 3, box: boxes( 0, 20, 10, 110 ), visible: wide } ) );
	out.push( el( 'Root/14#0', 'Root/11#0', 'span', 'With you in 3 days', { depth: 3, box: boxes( 0, 20, 100, 130 ), visible: wide } ) );
	out.push( el( 'Root/15#0', 'Root/11#0', 'span', '·', { depth: 3, box: boxes( 0, 20, 10, 240 ) } ) );
	out.push( el( 'Root/16#0', 'Root/11#0', 'span', 'Free UK delivery', { depth: 3, box: boxes( 0, 20, 100, 260 ), ...at( 'Free delivery', 'Free UK delivery' ) } ) );
	return out;
}
const bar = ( r ) => rows( r )[ 0 ].innerBlocks[ 0 ];

test( 'MUST FAIL: a claim the draft words differently by width is one item per wording, each with the widths its wording is drawn at; every item names its draft element', () => {
	const r = run( inv( [ ...header(), ...strip() ], [ near( 'Root/10#0', 'before' ) ] ) );
	const b = bar( r );
	assert.equal( b.name, 'sgs/trust-bar' );
	assert.deepEqual( b.attributes.items.map( ( x ) => x.label ), [ 'Baked fresh', 'Baked', 'With you in 3 days', 'Free UK delivery', 'Free delivery' ] );
	assert.deepEqual( b.draftItems.shown, { 1: [ 768, 1440 ], 2: [ 375 ], 4: [ 768, 1440 ], 5: [ 375 ] }, 'the middle claim has one wording: its presence is read from the draft, not listed' );
	assert.equal( b.draftItems.part, '.sgs-trust-bar__badge' );
	assert.equal( b.draftItems.separator, '.sgs-trust-bar__separator', 'a row prints its glyph as a sibling after each item: Fill hides it with its item' );
	const named = Object.fromEntries( Object.entries( b.draftSlots ).filter( ( [ k ] ) => k.startsWith( ITEM_SLOT ) ).map( ( [ k, f ] ) => [ k, f.tpl ] ) );
	assert.deepEqual( named, { '>item:1': 'Root/12#0', '>item:2': 'Root/12#0', '>item:3': 'Root/14#0', '>item:4': 'Root/16#0', '>item:5': 'Root/16#0' } );
	assert.deepEqual( r.problems.filter( ( p ) => /draftItems|strip|row/i.test( p ) ), [] );
	// The tree the skeleton checks accept, the origin map leaves the read-only item slots out, and Fill reads each item as a target.
	const tree = structuredClone( r.skeleton );
	assert.deepEqual( skeletonProblems( tree ), [] );
	const nodes = skeletonNodes( tree );
	const strips = nodes.find( ( n ) => 'sgs/trust-bar' === n.name );
	assert.deepEqual( strips.targets.filter( ( t ) => t.slot.startsWith( ITEM_SLOT ) ).map( ( t ) => t.slot ), [ 1, 2, 3, 4, 5 ].map( ( n ) => `${ ITEM_SLOT }${ n }` ) );
	const refs = addRefs( tree );
	const origin = originMap( skeletonNodes( tree ), refs );
	assert.ok( Object.values( origin ).every( ( o ) => ! Object.keys( o.slots || {} ).some( ( k ) => k.startsWith( ITEM_SLOT ) ) ), 'the origin map holds no item slot' );
	assert.equal( JSON.stringify( cleanTree( tree ) ).includes( 'draftItems' ), false, 'the built tree carries no draft key' );
} );

test( 'negative control: claims worded the same at every width are one item each, with no wording list; each is still read for where the draft draws it', () => {
	const r = run( inv( [ ...header(), ...strip( { wordsAt: false } ) ], [ near( 'Root/10#0', 'before' ) ] ) );
	const b = bar( r );
	assert.deepEqual( b.attributes.items.map( ( x ) => x.label ), [ 'Baked fresh', 'With you in 3 days', 'Free UK delivery' ] );
	assert.equal( b.draftItems.shown, undefined );
	assert.deepEqual( Object.keys( b.draftSlots ).filter( ( k ) => k.startsWith( ITEM_SLOT ) ), [ 1, 2, 3 ].map( ( n ) => `${ ITEM_SLOT }${ n }` ) );
} );

test( 'a claim drawn at one width only with words that differ is not split: one wording is no version', () => {
	const els = strip();
	els.find( ( e ) => 'Root/16#0' === e.key ).visible = { 375: false, 768: false, 1440: true };
	const b = bar( run( inv( [ ...header(), ...els ], [ near( 'Root/10#0', 'before' ) ] ) ) );
	assert.deepEqual( b.attributes.items.map( ( x ) => x.label ), [ 'Baked fresh', 'Baked', 'With you in 3 days', 'Free UK delivery' ] );
} );

test( 'a width the draft\'s read left no words at takes the widest wording, so it adds no empty-worded item', () => {
	const els = strip();
	els.find( ( e ) => 'Root/12#0' === e.key ).wordsAt = { 375: 'Baked', 768: '', 1440: 'Baked fresh' };
	const b = bar( run( inv( [ ...header(), ...els ], [ near( 'Root/10#0', 'before' ) ] ) ) );
	assert.deepEqual( b.attributes.items.slice( 0, 2 ).map( ( x ) => x.label ), [ 'Baked fresh', 'Baked' ] );
	assert.deepEqual( b.draftItems.shown[ 1 ], [ 768, 1440 ] );
	assert.deepEqual( b.draftItems.shown[ 2 ], [ 375 ] );
} );

test( 'the draftItems check refuses an item list that names no target, a part that is no class and a wording for an item that is not there', () => {
	const r = run( inv( [ ...header(), ...strip() ], [ near( 'Root/10#0', 'before' ) ] ) );
	const broken = ( change ) => { const t = structuredClone( r.skeleton ); change( t[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ] ); return skeletonProblems( t ); };
	assert.ok( broken( ( n ) => { n.draftItems.part = 'badge'; } ).some( ( p ) => /draftItems must be/.test( p ) ) );
	assert.ok( broken( ( n ) => { n.draftItems.shown[ 9 ] = [ 375 ]; } ).some( ( p ) => /draftItems must be/.test( p ) ) );
	assert.ok( broken( ( n ) => { n.draftItems.shown[ 1 ] = []; } ).some( ( p ) => /draftItems must be/.test( p ) ) );
	assert.deepEqual( broken( () => {} ), [] );
} );
