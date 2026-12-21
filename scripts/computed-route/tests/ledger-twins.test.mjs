// The clone ledger's twins (lib/ledger-twins.mjs): draft elements no node, slot or part names, paired so each is read like any pair. Each case that must fail
// without the code has a negative control beside it. Pure functions: no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { staticPaint, twinPlan, twinWanted, twinItems, twinMissing, norm } from '../lib/ledger-twins.mjs';

const root = { id: '0', index: 0, ref: 'cr-ref-header-0', block: 'sgs/site-header', slot: '', top: true, draftFinder: { tpl: 'a' }, draftKey: 'R/1', liveRoot: '.cr-ref-header-0' };
const inventory = { elements: [ { key: 'R/1', parentKey: null }, { key: 'R/2', parentKey: 'R/1', tag: 'div' }, { key: 'R/3', parentKey: 'R/2', tag: 'path' }, { key: 'R/4', parentKey: 'R/1', tag: 'span', srcOwnText: 'Menu', words: 'Menu' } ] };
const item = ( key, extra = {} ) => ( { key, element: inventory.elements.find( ( e ) => e.key === key ), row: null, owner: null, problems: [], ...extra } );

test( 'static paint: words, media, a ground or border the record holds, any other element by its draft read; a drawing\'s inner shape none', () => {
	assert.equal( staticPaint( { tag: 'span', srcOwnText: 'Menu', words: 'Menu' } ), 'words' );
	assert.equal( staticPaint( { tag: 'svg' } ), 'media' );
	assert.equal( staticPaint( { tag: 'div', resolved: { 375: { 'background-color': 'red' } } } ), 'box' );
	assert.equal( staticPaint( { tag: 'div', resolved: { 375: { 'max-width': '10px' } } } ), 'box', 'a wrapper the record holds no paint for is looked for too: its draft read says whether it paints' );
	assert.equal( staticPaint( { tag: 'path' } ), null, 'negative control: the inside of a drawing has no paint of its own' );
	assert.equal( norm( '  A  b \n' ), 'a b' );
} );

test( 'twin plan: a removed element is not applicable with the row\'s reason; a block the proposal names that one draftless node carries is adopted; the rest become twins in the nearest paired block', () => {
	const draftless = { id: '1', index: 1, ref: 'cr-ref-header-1', block: 'sgs/site-header-row', slot: '', draftFinder: null, draftKey: null, liveRoot: '.cr-ref-header-1' };
	const plan = twinPlan( {
		list: [ item( 'R/2', { row: { action: 'remove', reason: 'folded into the row' } } ), item( 'R/4', { row: { block: 'sgs/site-header-row' } } ), item( 'R/3', { row: { block: 'sgs/other' } } ) ],
		targets: [ root, draftless ], inventory,
	} );
	assert.deepEqual( plan.notApplicable.map( ( x ) => x.key ), [ 'R/2' ] );
	assert.match( plan.notApplicable[ 0 ].reason, /removes this element on purpose.*folded into the row/ );
	assert.deepEqual( plan.adopt.map( ( a ) => [ a.target.ref, a.key ] ), [ [ 'cr-ref-header-1', 'R/4' ] ] );
	assert.equal( plan.twins.length, 0, 'the inner shape of a drawing is no twin' );
	// Negative control: with two draftless nodes of that block the row cannot name one, so the element is a twin.
	const two = twinPlan( { list: [ item( 'R/4', { row: { block: 'sgs/site-header-row' } } ) ], targets: [ root, draftless, { ...draftless, id: '2', index: 2, ref: 'cr-ref-header-2' } ], inventory } );
	assert.equal( two.adopt.length, 0 );
	assert.deepEqual( two.twins.map( ( t ) => [ t.twin.kind, t.liveRoot, t.draftKey, t.liveNth ] ), [ [ 'words', '.cr-ref-header-0', 'R/4', 0 ] ] );
} );

test( 'a twin is looked for by its own words, else by its tag and drawn size; a hidden draft element is looked for by nothing', () => {
	assert.deepEqual( twinWanted( { shown: true, snap: { text: ' Menu ', textFrom: 'own', tag: 'span', box: { w: 40, h: 20 } } } ), { words: 'menu' } );
	assert.deepEqual( twinWanted( { shown: true, snap: { text: 'x', textFrom: 'child', tag: 'DIV', box: { w: 40, h: 20 } } } ), { tag: 'div', size: { w: 40, h: 20 } } );
	assert.equal( twinWanted( { shown: false, snap: { text: 'Menu', textFrom: 'own' } } ), null );
	const plan = twinPlan( { list: [ item( 'R/4' ) ], targets: [ root ], inventory } );
	const targets = [ root, ...plan.twins ];
	const wanted = twinItems( targets, [ { shown: true }, { shown: true, snap: { text: 'Menu', textFrom: 'own', tag: 'span' } } ] );
	assert.deepEqual( wanted, [ { n: 1, liveRoot: '.cr-ref-header-0', liveTwin: { words: 'menu' } } ], 'only the twin target is asked for' );
	assert.deepEqual( twinItems( targets, [ { shown: true }, { shown: false } ] ), [], 'negative control: nothing is asked for a twin the draft does not show' );
} );

test( 'a twin the live block holds no element for names where it was looked for and how', () => {
	const plan = twinPlan( { list: [ item( 'R/4' ) ], targets: [ root ], inventory } );
	const lost = twinMissing( plan.twins[ 0 ] );
	assert.ok( lost.stage );
	assert.match( lost.proof.lookedFor, /inside \.cr-ref-header-0 with its own words/ );
	assert.match( lost.proof.live.selector, /^\.cr-ref-header-0 \[words twin of R\/4\]$/ );
} );

test( 'a twin is looked for in the live block of its nearest paired ancestor, not the surface\'s top block', () => {
	const second = { id: '3', index: 3, ref: 'cr-ref-header-3', block: 'sgs/nav-bar-menu', slot: '', top: false, draftFinder: { tpl: 'b' }, draftKey: 'R/2', liveRoot: '.cr-ref-header-3' };
	const plan = twinPlan( { list: [ item( 'R/4', { element: { ...inventory.elements[ 3 ], parentKey: 'R/2' } } ) ], targets: [ root, second ], inventory: { elements: [ ...inventory.elements.slice( 0, 3 ), { ...inventory.elements[ 3 ], parentKey: 'R/2' } ] } } );
	assert.equal( plan.twins[ 0 ].liveRoot, '.cr-ref-header-3' );
	assert.equal( plan.twins[ 0 ].index, 3 );
} );
