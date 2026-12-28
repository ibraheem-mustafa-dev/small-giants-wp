// G42 (IN-126, IN-135): an element the intake review removed as "absorbed into its parent block" that the block draws as a setting of
// its own reaches that setting: the pull quote's mark glyph becomes the quote block's mark text, and a row of words-only buttons just
// before a post grid turns the grid's filter bar on. Each such element is re-recorded as absorbed (into the block's node), so paint
// conservation and the part pairing read it as the block's part.
import test from 'node:test';
import assert from 'node:assert/strict';
import { removedConsumers } from '../lib/skeleton-removed-consumers.mjs';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';

const CFG = { marks: [ { block: 'sgs/quote', text: 'quoteMarkGlyph' } ], chips: [ { block: 'sgs/post-grid', settings: { showFilters: true } } ] };
const el = ( key, tag, parentKey, words = '' ) => ( { key, tag, parentKey, words } );
const model = ( els ) => ( { byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ), kids: ( x ) => els.filter( ( e ) => e.parentKey === x.key ), isPart: () => false, words: ( x ) => x.words } );
const decidedRow = ( key ) => ( { key, action: 'remove', source: 'client decision', reason: 'Bean marked remove in the intake review: the element is absorbed into its parent block' } );

const quoteEls = [ el( 'q', 'blockquote', 'root' ), el( 'q-mark', 'span', 'q', '\u201C' ), el( 'q-text', 'span', 'q', 'The aim is simple.' ) ];
test( 'G42 mark: the removed glyph inside a quote block becomes its mark text and the element is absorbed into the block (MUST FAIL when the glyph is not written)', () => {
	const m = model( quoteEls );
	const node = { name: 'sgs/quote', attributes: {} };
	const rowOf = { q: { key: 'q', action: null }, 'q-mark': decidedRow( 'q-mark' ), 'q-text': { key: 'q-text', block: 'sgs/text' } };
	const out = removedConsumers( { cfg: CFG, nodes: new Map( [ [ 'q', node ] ] ), m, rowOf } );
	assert.equal( node.attributes.quoteMarkGlyph, '\u201C' );
	assert.equal( rowOf.q.attributes.quoteMarkGlyph, '\u201C', 'the block row carries it too' );
	assert.equal( rowOf[ 'q-mark' ].action, 'absorbed' );
	assert.equal( rowOf[ 'q-mark' ].into, 'q', 'the pairing finds its host through `into`' );
	assert.deepEqual( out.absorbed, [ 'q-mark' ] );
	assert.equal( rowOf[ 'q-text' ].action, undefined, 'control: the quote words are untouched' );
} );

test( 'G42 mark: only a decided removal that is a childless glyph is the mark (MUST FAIL when any removed child is taken)', () => {
	const m = model( [ el( 'q', 'blockquote', 'root' ), el( 'w', 'span', 'q', 'Removed words' ), el( 'one', 'span', 'q', 'A' ), el( 'k', 'span', 'q', '\u201C' ), el( 'kk', 'i', 'k', 'x' ) ] );
	const node = { name: 'sgs/quote', attributes: {} };
	const rowOf = { w: decidedRow( 'w' ), one: decidedRow( 'one' ), k: decidedRow( 'k' ) };
	removedConsumers( { cfg: CFG, nodes: new Map( [ [ 'q', node ] ] ), m, rowOf } );
	assert.deepEqual( node.attributes, {}, 'words and a single letter are not a mark, and a glyph that holds an element is not childless' );
	assert.equal( rowOf.w.action, 'remove' );
	const m2 = model( quoteEls );
	const node2 = { name: 'sgs/quote', attributes: {} };
	removedConsumers( { cfg: CFG, nodes: new Map( [ [ 'q', node2 ] ] ), m: m2, rowOf: { 'q-mark': { key: 'q-mark', action: 'remove', source: null, reason: 'inside a removed element (x)' } } } );
	assert.deepEqual( node2.attributes, {}, 'a removal that is not the client decision is not read' );
} );

test( 'G42 mark: a block without the text setting is a note and nothing is written (MUST FAIL when the setting is not checked)', () => {
	const m = model( quoteEls );
	const node = { name: 'sgs/quote', attributes: {} };
	const rowOf = { 'q-mark': decidedRow( 'q-mark' ) };
	const out = removedConsumers( { cfg: CFG, nodes: new Map( [ [ 'q', node ] ] ), m, rowOf, has: () => false } );
	assert.deepEqual( node.attributes, {} );
	assert.equal( rowOf[ 'q-mark' ].action, 'remove' );
	assert.match( out.notes[ 0 ].note, /no quoteMarkGlyph setting/ );
} );

const blogEls = [ el( 'wrap', 'div', 'root' ), el( 'bar', 'div', 'wrap' ), el( 'b0', 'button', 'bar', 'All' ), el( 'b1', 'button', 'bar', 'Products' ), el( 'grid', 'div', 'wrap' ) ];
const blogRows = () => ( { bar: decidedRow( 'bar' ), b0: { key: 'b0', action: 'remove', reason: 'inside a removed element (bar)' }, b1: { key: 'b1', action: 'remove', reason: 'inside a removed element (bar)' }, grid: { key: 'grid', block: 'sgs/post-grid' } } );
test( 'G42 chips: a removed row of words-only buttons before a post grid turns its filter bar on and the row is absorbed (MUST FAIL when showFilters is not written)', () => {
	const node = { name: 'sgs/post-grid', attributes: { layout: 'grid' } };
	const rowOf = blogRows();
	const out = removedConsumers( { cfg: CFG, nodes: new Map( [ [ 'grid', node ] ] ), m: model( blogEls ), rowOf } );
	assert.deepEqual( node.attributes, { layout: 'grid', showFilters: true }, 'the setting joins the grid\'s own' );
	assert.deepEqual( [ rowOf.bar.action, rowOf.b0.action, rowOf.b1.action ], [ 'absorbed', 'absorbed', 'absorbed' ] );
	assert.equal( rowOf.b0.into, 'grid' );
	assert.deepEqual( out.absorbed, [ 'bar', 'b0', 'b1' ] );
} );

test( 'G42 chips: a row after the grid, a single button, a link or a row that is not a decided removal is not the filter bar (MUST FAIL when any is taken)', () => {
	const run = ( els, rows ) => {
		const node = { name: 'sgs/post-grid', attributes: {} };
		removedConsumers( { cfg: CFG, nodes: new Map( [ [ 'grid', node ] ] ), m: model( els ), rowOf: rows } );
		return node.attributes;
	};
	assert.deepEqual( run( [ blogEls[ 0 ], blogEls[ 4 ], blogEls[ 1 ], blogEls[ 2 ], blogEls[ 3 ] ], blogRows() ), {}, 'after the grid' );
	assert.deepEqual( run( blogEls.filter( ( e ) => 'b1' !== e.key ), blogRows() ), {}, 'one button' );
	assert.deepEqual( run( blogEls.map( ( e ) => ( 'b1' === e.key ? { ...e, tag: 'a' } : e ) ), blogRows() ), {}, 'a link' );
	const kept = blogRows();
	kept.bar = { key: 'bar', block: 'sgs/container' };
	assert.deepEqual( run( blogEls, kept ), {}, 'a row the review kept' );
} );

test( 'G42: a rule naming a block or setting the framework lacks is a decisions problem (MUST FAIL when the rule is not checked)', () => {
	const facts = { decisions: { rules: { removedConsumers: CFG } }, composition: { 'sgs/quote': {}, 'sgs/post-grid': {} }, q: () => [ 1 ], attr: ( b, a ) => 'showFilters' === a };
	const bad = decisionsProblems( facts );
	assert.ok( bad.some( ( p ) => /rules\.removedConsumers\.marks\[0\] names quoteMarkGlyph, which sgs\/quote does not have/.test( p ) ), bad.join( '\n' ) );
	assert.ok( ! bad.some( ( p ) => /chips/.test( p ) ), 'control: the chips setting exists' );
	const bad2 = decisionsProblems( { ...facts, attr: () => true, decisions: { rules: { removedConsumers: { chips: [ { block: 'sgs/post-grid', settings: { noSuch: 1 } } ] } } } } );
	assert.deepEqual( bad2.filter( ( p ) => /removedConsumers/.test( p ) ), [] , 'every setting known is no problem' );
} );

test( 'G42 mark: the glyph is read at the mark setting\'s slot, so its colour, size, weight and font are read (MUST FAIL when no draft slot is recorded)', () => {
	const cfg = { marks: [ { block: 'sgs/quote', slot: 'quoteMarkSize', text: 'quoteMarkGlyph' } ] };
	const run = ( settings ) => {
		const node = { name: 'sgs/quote', attributes: {} };
		const rowOf = { q: { key: 'q', action: null }, 'q-mark': decidedRow( 'q-mark' ) };
		const out = removedConsumers( { cfg, nodes: new Map( [ [ 'q', node ] ] ), m: model( quoteEls ), rowOf, settings: () => settings, finder: ( e ) => `ref-${ e.key }` } );
		return { node, rowOf, out };
	};
	const read = run( { quoteMarkSize: { slot: 'span' } } );
	assert.deepEqual( read.node.draftSlots, { span: 'ref-q-mark' } );
	assert.deepEqual( read.rowOf.q.slots, { span: 'ref-q-mark' } );
	assert.deepEqual( read.out.notes, [] );
	const unread = run( {} );
	assert.equal( unread.node.draftSlots, undefined, 'a record with no slot for the mark names none' );
	assert.equal( unread.node.attributes.quoteMarkGlyph, '\u201C', 'the glyph is still written' );
	assert.match( unread.out.notes[ 0 ].note, /no element slot for quoteMarkSize/ );
} );

const CHIP_LOOK = { rest: { filterBackground: 'background-color', filterBorderWidth: 'border-top-width' }, active: { filterActiveBackground: 'background-color' }, padding: 'filterPadding' };
const PAD = 'border-top-width:1px;padding-top:10px;padding-right:16px;padding-bottom:10px;padding-left:16px';
const chipEl = ( key, words, bg ) => ( { ...el( key, 'button', 'bar', words ), attrs: { style: `background-color:${ bg };${ PAD }` } } );
test( 'the filter chips take the draft row\'s resting look, the odd one out its pressed look (MUST FAIL when the look is not read)', () => {
	const node = { name: 'sgs/post-grid', attributes: {} };
	const m = model( [ el( 'wrap', 'div', 'root' ), el( 'bar', 'div', 'wrap' ), chipEl( 'b0', 'All', 'blue' ), chipEl( 'b1', 'Products', 'white' ), chipEl( 'b2', 'Industry', 'white' ), el( 'grid', 'div', 'wrap' ) ] );
	removedConsumers( { cfg: { chips: [ { block: 'sgs/post-grid', settings: { showFilters: true }, look: CHIP_LOOK } ] }, nodes: new Map( [ [ 'grid', node ] ] ), m, rowOf: blogRows() } );
	assert.equal( node.decided.filterBackground, 'white' );
	assert.equal( node.decided.filterActiveBackground, 'blue' );
	assert.equal( node.decided.filterBorderWidth, '1px' );
	assert.deepEqual( node.decided.filterPadding, { desktop: { top: '10px', right: '16px', bottom: '10px', left: '16px' } } );
	assert.deepEqual( node.attributes, { showFilters: true }, 'paint values are decided, never skeleton attributes' );
} );

const tall = ( h ) => ( { box: { 375: { h }, 1440: { h } }, visible: { 375: true, 1440: true }, resolved: { 1440: {} } } );
const chipHeight = ( h ) => {
	const node = { name: 'sgs/post-grid', attributes: {} };
	const cfg = { chips: [ { block: 'sgs/post-grid', look: { rest: {}, height: { setting: 'filterMinHeight', floor: 44 } } } ] };
	removedConsumers( { cfg, nodes: new Map( [ [ 'grid', node ] ] ), m: model( blogEls.map( ( e ) => ( 'button' === e.tag ? { ...e, ...tall( h ) } : e ) ) ), rowOf: blogRows() } );
	return node.decided?.filterMinHeight;
};

test( 'filter chips the draft draws under the block\'s minimum keep the draft\'s height; taller ones leave the setting alone', () => {
	assert.equal( chipHeight( 42 ), '42px' );
	assert.equal( chipHeight( 46 ), undefined );
} );

test( 'G42 chips: a hover the grid draws by itself is held at the resting chip where the draft states none for that property (MUST FAIL when not held)', () => {
	const tag = '<button style="x" style-hover="border-color:#0A7EA8" data-dc-tpl="603">';
	const chip = ( key, ground, snippet ) => ( { ...el( key, 'button', 'bar', key ), snippet, resolved: { 1440: { 'background-color': ground, color: 'rgb(30, 42, 60)' } } } );
	const hold = { filterBackgroundHover: 'background-color', filterTextColourHover: 'color' };
	const run = ( snippet ) => {
		const els = [ el( 'wrap', 'div', 'root' ), el( 'bar', 'div', 'wrap' ), chip( 'b0', 'rgb(10, 126, 168)', snippet ), chip( 'b1', 'rgb(255, 255, 255)', snippet ), chip( 'b2', 'rgb(255, 255, 255)', snippet ), el( 'grid', 'div', 'wrap' ) ];
		const node = { name: 'sgs/post-grid', attributes: {} };
		removedConsumers( { cfg: { chips: [ { ...CFG.chips[ 0 ], look: { rest: { filterBackground: 'background-color' }, hold } } ] }, nodes: new Map( [ [ 'grid', node ] ] ), m: model( els ), rowOf: blogRows() } );
		return [ node.decided.filterBackgroundHover, node.decided.filterTextColourHover ];
	};
	assert.deepEqual( run( tag ), [ 'rgb(255, 255, 255)', 'rgb(30, 42, 60)' ], 'a border hover alone leaves fill and text held' );
	assert.deepEqual( run( '<button style-hover="background:#000">' ), [ '#000', 'rgb(30, 42, 60)' ], 'a fill the draft moves is saved, not held' );
	assert.deepEqual( run( '<button style-hover="color:red;background-color:#000">' ), [ '#000', 'red' ] );
	assert.deepEqual( run( '<button style-hover="background:url(a.png) center;color:var(--ink)">' ), [ undefined, undefined ], 'a hover no colour setting takes is neither saved nor held' );
	assert.deepEqual( run( '<button style="padding:1px' ), [ undefined, undefined ], 'a cut-off start tag holds nothing' );
} );

test( 'filter chips: a border colour the draft states on hover is saved, and none is held where it states none (MUST FAIL when not saved)', () => {
	const chip = ( key, snippet ) => ( { ...el( key, 'button', 'bar', key ), snippet, resolved: { 1440: { 'border-top-color': 'rgba(30, 42, 60, 0.16)' } } } );
	const hover = { filterBorderColourHover: 'border-top-color' };
	const run = ( snippet ) => {
		const node = { name: 'sgs/post-grid', attributes: {} };
		const els = [ el( 'wrap', 'div', 'root' ), el( 'bar', 'div', 'wrap' ), chip( 'b0', snippet ), chip( 'b1', snippet ), el( 'grid', 'div', 'wrap' ) ];
		removedConsumers( { cfg: { chips: [ { ...CFG.chips[ 0 ], look: { rest: {}, hover } } ] }, nodes: new Map( [ [ 'grid', node ] ] ), m: model( els ), rowOf: blogRows() } );
		return node.decided?.filterBorderColourHover;
	};
	assert.equal( run( '<button style-hover="border-color:#0A7EA8">' ), '#0A7EA8' );
	assert.equal( run( '<button style-hover="border-color:rgb(10, 126, 168) red">' ), 'rgb(10, 126, 168)', 'the shorthand\'s first value is the top side' );
	assert.equal( run( '<button style-hover="border-top-color:red">' ), 'red' );
	assert.equal( run( '<button style-hover="color:red">' ), undefined );
} );

