import { glyphSpace, trailingGlyph } from '../lib/fill-item-gate.mjs';
// The items of a strip the draft draws at some widths only (lib/fill-item-gate.mjs, Spec 48 FR-48-50): each is hidden at the
// widths the draft does not draw it at by a scoped @media rule on its own position in the block's Additional CSS. The widths come from
// the draft's own condition (exact, snapped to a tier within 5%) or, where its script decides, from the 16px sweep of whether the
// element is drawn; a claim worded differently by width is also bounded to the widths its wording is drawn at.
// Pure functions over synthetic reads. Mutation list: tests/fill-item-gate.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { presenceRanges, foldItemGate, itemGateWrites } from '../lib/fill-item-gate.mjs';
import { skeletonNodes, ITEM_SLOT } from '../lib/fill-skeleton.mjs';

const PART = '.sgs-trust-bar__badge';
const SEP = '.sgs-trust-bar__separator';
const finders = ( n ) => Object.fromEntries( Array.from( { length: n }, ( _, i ) => [ `${ ITEM_SLOT }${ i + 1 }`, { tpl: `Root/${ 20 + i }#0` } ] ) );
const tree = ( { items, draftItems = {}, attributes = {} } ) => [ { name: 'sgs/trust-bar', ref: 'cr-ref-header-2', draftRef: { tpl: 'Root/11#0' }, draftSlots: finders( items ), draftItems: { part: PART, ...draftItems }, attributes, innerBlocks: [] } ];
const SWEEP = Array.from( { length: 101 }, ( _, i ) => 320 + 16 * i );
// The sweep series of an element drawn at the widths `drawn` says.
const series = ( drawn ) => SWEEP.map( ( width ) => ( { width, value: drawn( width ) ? 'present' : 'absent' } ) );
const everywhere = () => true;
// Reads for n items: `drawn[i]` is the width test of item i + 1. The three read widths hold each item's own snapshot.
function readsOf( drawn ) {
	const widths = { 375: {}, 768: {}, 1440: {} };
	const sweep = {};
	drawn.forEach( ( at, i ) => {
		const id = `0:${ ITEM_SLOT }${ i + 1 }`;
		Object.keys( widths ).forEach( ( w ) => ( widths[ w ][ id ] = at( Number( w ) ) ? { rect: { x: 0, y: 0, w: 10, h: 10 } } : { missing: true } ) );
		sweep[ id ] = { '(rendered)': series( at ) };
	} );
	return { widths, declared: { 375: {}, 768: {}, 1440: {} }, sweep };
}
const gate = ( t, drawn, { facts = null, entries = [] } = {} ) => {
	const nodes = skeletonNodes( t );
	const reads = readsOf( drawn );
	const lines = foldItemGate( reads, nodes );
	const flat = nodes.map( ( n ) => n.node );
	const r = itemGateWrites( { nodes, flat, refOf: ( n ) => n.ref, facts, scope: 'header', entries, date: '2026-12-21' } );
	return { nodes, reads, lines, flat, ...r };
};
const css = ( r ) => r.flat[ 0 ].attributes.sgsCustomCss;

test( 'presenceRanges: an edge is the tier inside the swept step, else the first swept width of the new state', () => {
	assert.deepEqual( presenceRanges( series( everywhere ) ), [ [ 0, Infinity ] ] );
	assert.deepEqual( presenceRanges( series( ( w ) => w < 768 || w >= 1060 ) ), [ [ 0, 768 ], [ 1072, Infinity ] ], 'a threshold at 1060 is swept as 1072: no tier lies in (1056, 1072]' );
	assert.deepEqual( presenceRanges( series( ( w ) => w >= 1010 ) ), [ [ 1024, Infinity ] ], 'the tier 1024 lies in (1008, 1024]' );
	assert.deepEqual( presenceRanges( series( ( w ) => w >= 1030 ) ), [ [ 1040, Infinity ] ], 'the tier 1024 lies outside (1024, 1040]: the evidence stands' );
	assert.deepEqual( presenceRanges( series( ( w ) => w >= 490 ) ), [ [ 496, Infinity ] ], 'a tier above the step never moves the edge' );
	assert.deepEqual( presenceRanges( [ { width: 700, value: 'absent' }, { width: 800, value: 'present' } ] ), [ [ 768, Infinity ] ], 'a step that is not on the 16px grid still takes the tier inside it' );
	assert.deepEqual( presenceRanges( series( () => false ) ), [] );
	assert.equal( presenceRanges( [] ), null );
} );

test( 'MUST FAIL: claims the draft script drops on a laptop and a tablet are hidden there, each from its own swept width, and the item reads are taken off the draft reads', () => {
	const r = gate( tree( { items: 4 } ), [ everywhere, everywhere, ( w ) => w < 768 || w >= 1060, ( w ) => w < 768 || w >= 1400 ] );
	assert.equal( css( r ), '@media (min-width: 768px) and (max-width: 1071px) { & .sgs-trust-bar__badge:nth-of-type(3) { display: none; } } @media (min-width: 768px) and (max-width: 1407px) { & .sgs-trust-bar__badge:nth-of-type(4) { display: none; } }' );
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.how ] ), [ [ 'sgsCustomCss', 'item-gate' ], [ 'sgsCustomCssId', 'item-gate' ], [ 'sgsCustomCssNote', 'item-gate' ] ] );
	assert.match( r.flat[ 0 ].attributes.sgsCustomCssNote, /item 3 hidden at 768-1071px; item 4 hidden at 768-1407px/ );
	assert.deepEqual( r.ledger, [], 'a swept edge snaps nothing' );
	assert.deepEqual( r.nodes[ 0 ].targets.map( ( t ) => t.slot ), [ '' ], 'the item targets are gone before anything resolves' );
	assert.ok( Object.keys( r.reads.sweep ).length === 0 && Object.values( r.reads.widths ).every( ( at ) => ! Object.keys( at ).length ) );
	assert.equal( r.lines.length, 1 );
	assert.match( r.lines[ 0 ], /item 3 drawn at 0-767px, 1072px and up; item 4 drawn at 0-767px, 1408px and up/ );
} );

test( 'negative control: items drawn at every width write nothing, and a second run on a node that holds the rules writes nothing more', () => {
	const none = gate( tree( { items: 3 } ), [ everywhere, everywhere, everywhere ] );
	assert.deepEqual( none.writes, [] );
	assert.equal( none.flat[ 0 ].attributes.sgsCustomCss, undefined );
	assert.match( none.lines[ 0 ], /every item drawn at every width/ );
	const first = gate( tree( { items: 2 } ), [ everywhere, ( w ) => w >= 1024 ] );
	const again = itemGateWrites( { nodes: first.nodes, flat: first.flat, refOf: ( n ) => n.ref, facts: null, scope: 'header', date: '2026-12-21' } );
	assert.deepEqual( again.writes, [] );
} );

test( 'MUST FAIL: a claim the draft shows under an sc-if on a width is hidden at the exact range, snapped to a tier within 5% with its ledger entry', () => {
	const facts = ( n ) => ( { elements: { 'Root/22': { template: { tag: 'span', membership: { scIf: [ { key: 'Root/9', value: 'isD' } ] } }, logic: { holes: {} } }, 'Root/9': { template: { tag: 'sc-if', membership: { scIf: [] } }, logic: { holes: {}, width: { w: '>=', n }, via: 'isD' } } } } );
	const exact = gate( tree( { items: 3 } ), [ everywhere, everywhere, everywhere ], { facts: facts( 1024 ) } );
	assert.equal( css( exact ), '@media (max-width: 1023px) { & .sgs-trust-bar__badge:nth-of-type(3) { display: none; } }' );
	assert.deepEqual( exact.ledger, [] );
	const snapped = gate( tree( { items: 3 } ), [ everywhere, everywhere, everywhere ], { facts: facts( 1060 ) } );
	assert.equal( css( snapped ), '@media (max-width: 1023px) { & .sgs-trust-bar__badge:nth-of-type(3) { display: none; } }' );
	assert.equal( snapped.ledger.length, 1 );
	assert.deepEqual( [ snapped.ledger[ 0 ].property, snapped.ledger[ 0 ].snap.draft, snapped.ledger[ 0 ].snap.tier ], [ 'breakpoint', 1060, 1024 ] );
	const far = gate( tree( { items: 3 } ), [ everywhere, everywhere, everywhere ], { facts: facts( 1260 ) } );
	assert.equal( css( far ), '@media (max-width: 1259px) { & .sgs-trust-bar__badge:nth-of-type(3) { display: none; } }' );
	assert.deepEqual( far.ledger, [] );
} );

test( 'MUST FAIL: a claim worded differently by width is one item per wording, each hidden where its wording is not drawn; the glyph sits only between claims that show', () => {
	// Items: 1 wide wording (768 and up), 2 phone wording (375), 3 a claim drawn from 1024 up, 4 wide wording, 5 phone wording.
	const t = tree( { items: 5, draftItems: { separator: SEP, shown: { 1: [ 768, 1440 ], 2: [ 375 ], 4: [ 768, 1440 ], 5: [ 375 ] } }, attributes: { textBadgeSeparator: '·' } } );
	const r = gate( t, [ everywhere, everywhere, ( w ) => w >= 1024, everywhere, everywhere ] );
	const rules = css( r ).split( /(?<=\}) (?=@media|&)/ ).map( ( x ) => x.trim() );
	const has = ( rule ) => assert.ok( rules.includes( rule ), `${ rule }\n--- in ---\n${ rules.join( '\n' ) }` );
	const hide = ( range, sel ) => {
		const rule = `& ${ PART }:nth-of-type(${ sel[ 0 ] })${ sel[ 1 ] ? ` + ${ SEP }` : '' } { display: none; }`;
		return range ? `@media ${ range } { ${ rule } }` : rule;
	};
	has( hide( '(max-width: 767px)', [ 1 ] ) );
	has( hide( '(min-width: 768px)', [ 2 ] ) );
	has( hide( '(max-width: 1023px)', [ 3 ] ) );
	has( hide( '(max-width: 767px)', [ 4 ] ) );
	has( hide( '(min-width: 768px)', [ 5 ] ) );
	// A glyph shows after an item only while the item and a later one both show.
	has( hide( '(max-width: 767px)', [ 1, true ] ) );
	has( hide( '(min-width: 768px)', [ 2, true ] ) );
	has( hide( '(max-width: 1023px)', [ 3, true ] ) );
	// The wide wording (4) is never followed by a later item that shows with it, and the last item has nothing after it: neither glyph ever shows.
	has( hide( null, [ 4, true ] ) );
	has( hide( null, [ 5, true ] ) );
} );

test( 'a grid strip prints its glyph inside each item, so no sibling glyph rule is written for it; a strip with no glyph writes none', () => {
	const grid = gate( tree( { items: 2, draftItems: { separator: SEP }, attributes: { textBadgeSeparator: '·', layout: 'grid' } } ), [ everywhere, ( w ) => w >= 1024 ] );
	assert.ok( ! css( grid ).includes( SEP ) );
	const bare = gate( tree( { items: 2, draftItems: { separator: SEP } } ), [ everywhere, ( w ) => w >= 1024 ] );
	assert.ok( ! css( bare ).includes( SEP ) );
	assert.match( css( bare ), /nth-of-type\(2\)/ );
} );

test( 'an item drawn at no width is never hidden by a rule that would also hide the rest: it is named, nothing is written for it', () => {
	const r = gate( tree( { items: 2 } ), [ everywhere, () => false ] );
	assert.equal( r.unmapped.length, 1 );
	assert.match( r.unmapped[ 0 ].reason, /item 2 is drawn at no width/ );
	assert.deepEqual( r.writes, [] );
} );

test( 'a node with no item targets is left alone', () => {
	const nodes = skeletonNodes( [ { name: 'sgs/button', ref: 'cr-ref-header-3', draftRef: { tpl: 'Root/30#0' }, attributes: {}, innerBlocks: [] } ] );
	assert.deepEqual( foldItemGate( { widths: {}, sweep: {} }, nodes ), [] );
	assert.deepEqual( itemGateWrites( { nodes, flat: nodes.map( ( n ) => n.node ), refOf: ( n ) => n.ref, facts: null, scope: 'header' } ).writes, [] );
} );

const STRIP = '.s__badge:nth-of-type(1)';
const stripReads = ( glyphX ) => ( { 1440: {
	[ STRIP ]: { rect: { x: 0, y: 0, w: 200, h: 30 }, styles: { 'column-gap': '28px', 'padding-right': '28px', 'padding-left': '0px' } },
	[ `${ STRIP } > .s__separator` ]: { rect: { x: glyphX, y: 0, w: 20, h: 30 }, styles: {} },
} } );

test( 'MUST FAIL: a glyph trailing inside the draft item keeps the space after it: the gap takes it on both sides', () => {
	const attributes = { textBadgeSeparator: '*', flexWrap: 'nowrap', gap: { desktop: '0px' }, itemPadding: { desktop: { right: '28px' } } };
	const glyph = trailingGlyph( { attributes, readsAt: stripReads( 152 ) } );
	const space = glyphSpace( { glyph, attributes } );
	assert.deepEqual( space.gap, { desktop: '28px' } );
	assert.deepEqual( space.itemPadding, { desktop: { right: '0px' } } );
	assert.deepEqual( space.widths, { 1440: 28 } );
} );

test( 'a glyph that does not end its draft item, or no glyph setting, changes nothing', () => {
	assert.equal( trailingGlyph( { attributes: { textBadgeSeparator: '*' }, readsAt: stripReads( 100 ) } ), null );
	assert.equal( trailingGlyph( { attributes: {}, readsAt: stripReads( 152 ) } ), null );
} );
