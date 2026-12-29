// A slider whose draft shows one review at a time: the visible card is the slide's wrapper (lib/skeleton-current-slide.mjs,
// lib/fill-list-items.mjs::currentFieldElements). The slider is a client decision with no `slides` in the draft's markup, so
// the slide block was placed by Fill with words only and the card's colour, corners, padding and parts were read nowhere
// (Indus Home: the card stood white, the draft's is gold).
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, run, find, row } from './fixtures/skeleton-widgets/build.mjs';
import { currentFieldElements } from '../lib/fill-list-items.mjs';
import { applyChildren, expandTemplate, listDecisions } from '../lib/fill-list-content.mjs';
import { currentSlide, absorbDecidedRemovals, cardMark, dotFinder, controlSlots, cardSlot, readByState } from '../lib/skeleton-current-slide.mjs';
import { cleanTree, dropRefusedLayers, skeletonProblems } from '../lib/fill-skeleton.mjs';

const LOGIC = `class Component { state = { i: 0 }; renderVals() { return { reviews: [ { text: 'a', name: 'Ann' }, { text: 'b', name: 'Bo' } ] }; } }`;
const CAL = { quoteFontSize: { slot: '.sgs-testimonial__quote' }, nameFontWeight: { slot: '.n > .name' } };
const page = ( { fields = true, dots = false } = {} ) => N( 'section', {}, [
	N( 'div', {}, [
		N( 'div', { style: 'display:flex' }, [
			N( 'button', { attrs: { 'aria-label': 'Previous' }, words: '<' } ),
			N( 'div', { style: 'background:#D8CA50;border-radius:16px;padding:24px' }, [
				N( 'span', { words: '\u201c' } ),
				N( 'p', fields ? { text: 'cur.text', words: 'Lovely service.' } : { words: 'Lovely service.' } ),
				N( 'span', fields ? { text: 'cur.name', words: 'Ann' } : { words: 'Ann' } ),
			] ),
			N( 'button', { attrs: { 'aria-label': 'Next' }, words: '>' } ),
		] ),
		...( dots ? [ N( 'div', { style: 'display:flex;gap:8px' }, [ N( 'button', { loop: { list: 'dots', as: 'd', copies: 3 }, attrs: { 'aria-label': 'Show' }, style: ( at ) => ( 1 === at ? 'width:28px;background:#D8CA50' : 'width:8px;background:#ccc' ) } ) ] ) ] : [] ),
	] ),
] );
// As in the intake review: the slider is a client decision and the row of arrows and card is absorbed into it.
const decide = { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/testimonial-slider' }, 'Root/3#0': { remove: true, reason: 'absorbed into its parent block' } } } };
const slider = ( r ) => find( r.skeleton, ( x ) => 'sgs/testimonial-slider' === x.name )[ 0 ];
const go = ( root, o = {} ) => run( root, LOGIC, { clientDecisions: decide, calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? CAL : {} ), ...o } );

test( 'MUST FAIL: the one visible card of a current-item slider is the slide node, read at its own element, standing for every item', () => {
	const s = slider( go( page() ) );
	assert.equal( s.innerBlocks.length, 1 );
	const slide = s.innerBlocks[ 0 ];
	assert.equal( slide.name, 'sgs/testimonial' );
	assert.equal( slide.itemTemplate, true );
	assert.equal( slide.draftRef.tpl, 'Root/5#0', 'the card (the lowest element holding the words and the name), not the row or the slider' );
	assert.deepEqual( Object.keys( slide.draftSlots || {} ).sort(), [ '.n > .name', '.sgs-testimonial__quote' ] );
} );

test( 'MUST FAIL BEFORE: the controls and card parts the decision removed are absorbed, the card’s parts into the card, the rest into the slider', () => {
	const r = go( page() );
	const at = ( k ) => ( ( x ) => [ x?.action, x?.into ?? null ] )( row( r, k ) );
	assert.deepEqual( at( 'Root/3#0' ), [ 'absorbed', 'Root/2#0' ], 'the decided row of arrows and card' );
	assert.deepEqual( at( 'Root/4#0' ), [ 'absorbed', 'Root/2#0' ], 'the previous arrow is the slider’s' );
	assert.deepEqual( at( 'Root/9#0' ), [ 'absorbed', 'Root/2#0' ], 'the next arrow is the slider’s' );
	assert.deepEqual( at( 'Root/5#0' ), [ 'absorbed', 'Root/2#0' ], 'the card is the slide’s wrapper' );
	assert.deepEqual( at( 'Root/6#0' ), [ 'absorbed', 'Root/5#0' ], 'the quote mark is the slide’s part' );
	assert.equal( row( r, 'Root/6#0' ).source, null, 'no longer a site decision, so conservation pairs it' );
	assert.equal( row( r, 'Root/3#0' ).source, null, 'the decided row itself is no longer a site decision' );
	assert.match( row( r, 'Root/3#0' ).stale ?? '', /client decision for Root\/3#0 \(remove\)/ );
} );

test( 'negative control: a row a rule removed, and a kept row, are left alone', () => {
	const kids = { a: [ { key: 'r' } ], r: [ { key: 'c' }, { key: 'x' } ], c: [ { key: 'm' } ], m: [], x: [] };
	const rowOf = { r: { action: 'remove', source: 'client decision' }, c: { action: 'remove', reason: 'inside a removed element (r)' }, m: { action: 'remove', reason: 'brief-only line (B-1): gone' }, x: { action: null, block: 'sgs/text' } };
	const done = absorbDecidedRemovals( { e: { key: 'a' }, card: { key: 'c' }, block: 'S', slideBlock: 'T', rowOf, kids: ( x ) => kids[ x.key ] } );
	assert.deepEqual( done, [ 'r', 'c' ] );
	assert.equal( rowOf.m.action, 'remove', 'a brief-only line stays removed' );
	assert.equal( rowOf.x.action, null, 'a kept block stays' );
} );

test( 'negative control: a draft whose elements print no item field gets no slide node', () => {
	assert.equal( slider( go( page( { fields: false } ) ) ).innerBlocks.length, 0 );
} );

test( 'negative control: a block that is not a listed slider block gets none, though it too accepts one child block', () => {
	const r = go( page(), { clientDecisions: { surfaces: { fixture: { 'Root/2#0': { block: 'sgs/feature-grid' }, 'Root/3#0': { remove: true } } } } } );
	assert.equal( find( r.skeleton, ( x ) => 'sgs/feature-grid' === x.name ).length, 1 );
	assert.equal( find( r.skeleton, ( x ) => x.itemTemplate ).length, 0 );
} );

// The fact record keys its elements by template key (`Root/<n>`), the inventory by instance key (`Root/<n>#<copy>`).
const rec = ( n, path, tag = 'p' ) => [ `Root/${ n }`, { template: { key: `Root/${ n }`, tag, realTag: tag, holes: path ? [ { where: 'text', path } ] : [], membership: { scFor: [] } } } ];
const el = ( n, parent, extra = {} ) => ( { key: `Root/${ n }#0`, parentKey: parent ? `Root/${ parent }#0` : null, words: 'x', membership: [], ...extra } );
const look = ( els, paths ) => currentFieldElements( { inventory: { elements: els }, facts: { elements: Object.fromEntries( paths.map( ( [ n, path ] ) => rec( n, path ) ) ) }, rootKey: 'Root/1#0', rootComponent: 'Root' } );

test( 'MUST FAIL: currentFieldElements names the lowest element holding every field as the card', () => {
	// root 1 > row 2 > card 3 > [ box 4 > words 5, name 6 ]: the card is above the first field's own parent
	const got = look( [ el( 1 ), el( 2, 1 ), el( 3, 2 ), el( 4, 3 ), el( 5, 4 ), el( 6, 3 ) ], [ [ 1 ], [ 2 ], [ 3 ], [ 4 ], [ 5, 'cur.text' ], [ 6, 'cur.name' ] ] );
	assert.equal( got.card.key, 'Root/3#0' );
	assert.deepEqual( got.fields.map( ( f ) => f.name ), [ 'text', 'name' ] );
	assert.equal( got.head, 'cur' );
} );

test( 'negative controls: two different heads, fields sharing only the root, one field, and a loop variable name no card', () => {
	const flat = [ el( 1 ), el( 2, 1 ), el( 3, 1 ), el( 4, 1 ), el( 5, 1 ) ];
	const nested = [ el( 1 ), el( 2, 1 ), el( 3, 2 ), el( 4, 2 ), el( 5, 2 ), el( 6, 2 ) ];
	assert.equal( look( nested, [ [ 1 ], [ 2 ], [ 3, 'a.text' ], [ 4, 'a.name' ], [ 5, 'b.text' ], [ 6, 'b.name' ] ] ), null, 'two heads, each with a card of its own' );
	assert.equal( look( flat.slice( 0, 3 ), [ [ 1 ], [ 2, 'a.text' ], [ 3, 'a.name' ] ] ), null, 'the fields share only the root' );
	assert.equal( look( [ el( 1 ), el( 2, 1 ), el( 3, 2 ) ], [ [ 1 ], [ 2 ], [ 3, 'a.text' ] ] ), null, 'one field is no item' );
	const looped = [ el( 1 ), el( 2, 1 ), el( 3, 2, { membership: [ { kind: 'sc-for', as: 'a', tpl: 'f9' } ] } ), el( 4, 2, { membership: [ { kind: 'sc-for', as: 'a', tpl: 'f9' } ] } ) ];
	assert.equal( look( looped, [ [ 1 ], [ 2 ], [ 3, 'a.text' ], [ 4, 'a.name' ] ] ), null, 'a loop variable is a loop, not a current item' );
} );

test( 'MUST FAIL: Fill gives every item a copy of the template slide; only the first keeps the draft element reference', () => {
	const template = { name: 'sgs/testimonial', attributes: { className: 'cr-ref-home-9 keep', backgroundColour: 'gold' }, innerBlocks: [] };
	const items = [ { name: 'sgs/testimonial', attributes: { quote: 'a' } }, { name: 'sgs/testimonial', attributes: { quote: 'b' } }, { name: 'sgs/testimonial', attributes: { quote: 'c' } } ];
	const made = expandTemplate( template, items );
	assert.deepEqual( made.map( ( m ) => m.attributes.quote ), [ 'a', 'b', 'c' ] );
	assert.ok( made.every( ( m ) => 'gold' === m.attributes.backgroundColour ), 'each copy carries the card look' );
	assert.deepEqual( made.map( ( m ) => m.attributes.className ), [ 'cr-ref-home-9 keep', 'keep', 'keep' ] );
	const flat = [ { innerBlocks: [ template ] } ];
	applyChildren( flat, [ { index: 0, nodes: items, template: true } ] );
	assert.equal( flat[ 0 ].innerBlocks.length, 3 );
	const plain = [ { innerBlocks: [] } ];
	applyChildren( plain, [ { index: 0, nodes: items } ] );
	assert.equal( plain[ 0 ].innerBlocks, items, 'negative control: no template flag, the items are placed as they are' );
	assert.equal( flat[ 0 ].innerBlocks[ 1 ].attributes.backgroundColour, 'gold', 'the placed copies carry the look' );
} );

const TARGET = { kind: 'children', child: 'sgs/testimonial', keys: [ { key: 'quote', type: 'string', role: 'text-content', html: false } ] };
const LIST = { items: [ { text: 'a' }, { text: 'b' }, { text: 'c' } ], fields: [ { name: 'text', image: false } ], source: 'current item cur of a 3-item list' };

test( 'MUST FAIL: the template slide is no item: three items make three children, not "the items are not placed"', () => {
	const node = { innerBlocks: [ { name: 'sgs/testimonial', attributes: { backgroundColour: 'gold' } } ] };
	const d = listDecisions( { block: 'sgs/testimonial-slider', target: TARGET, node, list: LIST, template: true } );
	assert.deepEqual( d.children.map( ( c ) => c.attributes.quote ), [ 'a', 'b', 'c' ] );
	const plain = listDecisions( { block: 'sgs/testimonial-slider', target: TARGET, node, list: LIST } );
	assert.equal( plain.children, null, 'negative control: without the flag one skeleton child against three items is refused' );
	assert.match( plain.rows[ 0 ].reason, /are not placed/ );
} );

test( 'the template key stays out of the built tree', () => {
	const tree = cleanTree( [ { name: 'sgs/testimonial-slider', attributes: {}, innerBlocks: [ { name: 'sgs/testimonial', attributes: {}, itemTemplate: true, draftRef: { tpl: 'Root/5#0' }, innerBlocks: [] } ] } ] );
	assert.equal( Object.hasOwn( tree[ 0 ].innerBlocks[ 0 ], 'itemTemplate' ), false );
} );

test( 'currentSlide takes the words of the item into the slide block content settings and leaves a picture field to the list pass', () => {
	const mk = ( n, parent, tag, hole ) => [ { key: `Root/${ n }#0`, parentKey: parent ? `Root/${ parent }#0` : null, words: 'x', membership: [] }, [ `Root/${ n }`, { template: { key: `Root/${ n }`, tag, realTag: tag, holes: hole ? [ hole ] : [], membership: { scFor: [] } } } ] ];
	const parts = [ mk( 1, 0, 'div' ), mk( 2, 1, 'div' ), mk( 3, 2, 'p', { where: 'text', path: 'cur.text' } ), mk( 4, 2, 'image-slot', { where: 'attr:id', path: 'cur.avatar' } ) ];
	const q = () => [ { attr_name: 'quote', attr_type: 'string', role: 'text-content' }, { attr_name: 'avatarSource', attr_type: 'object', role: 'image-object' } ];
	const got = currentSlide( { facts: { q }, factRecord: { elements: Object.fromEntries( parts.map( ( p ) => p[ 1 ] ) ) }, inventory: { elements: parts.map( ( p ) => p[ 0 ] ) }, rootKey: 'Root/1#0', rootComponent: 'Root', slideBlock: 'sgs/testimonial', entry: ( e ) => ( { template: { key: e.key.replace( /#0$/, '' ) } } ) } );
	assert.equal( got.card.key, 'Root/2#0' );
	assert.deepEqual( got.slideFields, [ { key: 'quote', element: 'Root/3' } ] );
	assert.equal( currentSlide( { facts: { q }, factRecord: null, inventory: { elements: [] }, rootKey: 'Root/1#0', slideBlock: 'sgs/testimonial', entry: () => null } ), null );
} );

// The slider's own controls and the card's mark (rules.slider.controlSlots, rules.slider.cardMark): the arrows, the row holding
// them, the first dot and the dots' row are read at the slider's calibrated slots, and the card's glyph over its fields at the
// slide's mark slot with its characters as the slide's mark text (Indus Home: the arrows, dots and quote mark were read nowhere).
const SLIDER_CAL = { arrowColourBorder: { slots: [ '.st > .arrow:nth-of-type(2)', '.st > .arrow:nth-of-type(1)' ] }, dotColour: { slots: [ '.dots > .dot:nth-of-type(2)::before', '.dots > .dot:nth-of-type(1)::before' ] }, dotGap: { slot: '.dots' } };
const MARK_CAL = { ...CAL, quoteMarkSize: { slot: '.sgs-testimonial__mark' } };
// As in the intake review: the dots row, like the row of arrows and card, is absorbed into the slider.
const decideDots = { surfaces: { fixture: { ...decide.surfaces.fixture, 'Root/10#0': { remove: true, reason: 'absorbed into its parent block' } } } };
const goControls = () => go( page( { dots: true } ), { clientDecisions: decideDots, calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? MARK_CAL : 'sgs/testimonial-slider' === slug ? SLIDER_CAL : {} ) } );

test( 'MUST FAIL BEFORE: a current-item slider reads its arrows, their row, its first dot and the dots row at its calibrated slots', () => {
	const s = slider( goControls() );
	const at = Object.fromEntries( Object.entries( s.draftSlots || {} ).map( ( [ p, f ] ) => [ p, f.tpl ?? f.js ] ) );
	assert.deepEqual( at, { '.st > .arrow:nth-of-type(1)': 'Root/4#0', '.st > .arrow:nth-of-type(2)': 'Root/9#0', '.st': 'Root/3#0', '.dots > .dot:nth-of-type(1)::before': dotFinder( 'Root/11#1', true ).js, '.dots > .dot:nth-of-type(1)': dotFinder( 'Root/11#0', false ).js, '.dots > .dot:nth-of-type(2)::before': dotFinder( 'Root/11#0', false ).js, '.dots': 'Root/10#0' }, 'the current dot at the first dot layer, a resting dot at the second and at the button box (one size for every dot), each found where it is read' );
	const copies = [ { tpl: 'Root/11#0' }, { tpl: 'Root/11#1' }, { tpl: 'Root/11#2' } ];
	assert.deepEqual( s.draftLayers, { '.dots > .dot:nth-of-type(1)::before': copies, '.dots > .dot:nth-of-type(2)::before': copies }, 'the draft’s dots are read as the block’s dot layer, at any of their copies' );
	assert.deepEqual( s.draftSlotStates, { '.dots > .dot:nth-of-type(1)::before': 'current' }, 'the button box is read at a resting dot, in no state' );
} );

// A stand-in for the draft page: the top import host `Root` holding dots stamped from template 11, one drawn unlike the others,
// and a nested host stamping its own 11s.
const fakeDots = ( styles ) => {
	const el = ( o ) => ( { getAttribute: () => '', dataset: {}, ...o } );
	const top = el( { dataset: { scName: 'Root' }, parentElement: null } );
	const nested = el( { dataset: { scName: 'Card', dcTpl: '5' }, parentElement: { closest: () => top } } );
	const ds = styles.map( ( s, i ) => el( { i, getAttribute: () => s, dataset: { dcTpl: '11' }, parentElement: { closest: () => top } } ) );
	const stray = el( { i: 'nested', getAttribute: () => 'w:99', dataset: { dcTpl: '11' }, parentElement: { closest: () => nested } } );
	top.querySelectorAll = ( sel ) => ( '[data-dc-tpl="11"]' === sel ? [ ...ds, stray ] : '.sc-host' === sel ? [ nested ] : [] );
	return { querySelectorAll: ( sel ) => ( '.sc-host' === sel ? [ top, nested ] : [] ) };
};
const run1 = ( f, root ) => new Function( 'root', `return (${ f.js })(root);` )( root );

test( 'MUST FAIL BEFORE: the dot finders pick the current dot and a resting one where the draft is read, wherever its index has moved', () => {
	assert.equal( run1( dotFinder( 'Root/11#0', true ), fakeDots( [ 'w:8', 'w:8', 'w:28', 'w:8' ] ) ).i, 2, 'the current dot moved to the third' );
	assert.equal( run1( dotFinder( 'Root/11#0', false ), fakeDots( [ 'w:28', 'w:8', 'w:8', 'w:8' ] ) ).i, 1, 'a resting dot is never the current one' );
	assert.equal( run1( dotFinder( 'Root/11#0', true ), fakeDots( [ 'w:8', 'w:8', 'w:8' ] ) ), null, 'negative control: no dot drawn unlike the others (the nested stamp is not one of them), no current dot' );
	assert.equal( run1( dotFinder( 'Root/11#0', true ), fakeDots( [ 'a', 'b' ] ) ), null, 'negative control: two dots cannot say which is current' );
	assert.equal( run1( dotFinder( 'Root/12#0', true ), fakeDots( [ 'w:8', 'w:28', 'w:8' ] ) ), null, 'negative control: another template’s stamps are not dots' );
	assert.equal( dotFinder( 'not a key', true ), null );
} );

test( 'MUST FAIL: the resting dot read is the one after the current, never the one the current just left and is still fading', () => {
	assert.equal( run1( dotFinder( 'Root/11#0', false ), fakeDots( [ 'w:8', 'w:28', 'w:8', 'w:8' ] ) ).i, 2, 'the dot after the current one' );
	assert.equal( run1( dotFinder( 'Root/11#0', false ), fakeDots( [ 'w:8', 'w:8', 'w:28' ] ) ).i, 0, 'after the last dot comes the first' );
	assert.equal( run1( dotFinder( 'Root/11#0', false ), fakeDots( [ 'w:8', 'w:8', 'w:8' ] ) ).i, 0, 'negative control: with no current dot any resting dot is the first' );
} );

test( 'MUST FAIL BEFORE: Fill keeps a layer slot its node reads as a layer, and refuses one it does not', () => {
	const sk = () => [ { name: 'sgs/testimonial-slider', draftRef: { tpl: 'Root/2#0' }, draftSlots: { '.dot:nth-of-type(1)::before': { tpl: 'Root/11#1' }, '.dot:nth-of-type(2)::before': { tpl: 'Root/11#0' } }, draftLayers: { '.dot:nth-of-type(1)::before': [ { tpl: 'Root/11#1' } ] }, innerBlocks: [] } ];
	const tree = sk();
	assert.deepEqual( skeletonProblems( sk() ).filter( ( p ) => /nth-of-type\(1\)/.test( p ) ), [], 'the named layer is sound' );
	assert.match( skeletonProblems( sk() ).join( ' | ' ), /nth-of-type\(2\)::before" names a pseudo layer/, 'negative control: a layer slot no draftLayers names is refused' );
	dropRefusedLayers( tree );
	assert.deepEqual( Object.keys( tree[ 0 ].draftSlots ), [ '.dot:nth-of-type(1)::before' ] );
	assert.match( skeletonProblems( [ { ...sk()[ 0 ], draftLayers: { '.dot': [] } } ] ).join( ' | ' ), /draftLayers must map draftSlots paths/ );
	assert.match( skeletonProblems( [ { ...sk()[ 0 ], draftLayers: { '.dot:nth-of-type(1)::before': [ '.x' ] } } ] ).join( ' | ' ), /draftLayers must map/, 'copies are tpl finders' );
	assert.equal( cleanTree( sk() )[ 0 ].draftLayers, undefined, 'a draft key, never in the built tree' );
} );

test( 'MUST FAIL BEFORE: the card’s glyph over its fields is the slide’s mark, read at the mark slot, its characters the mark text', () => {
	const slide = slider( goControls() ).innerBlocks[ 0 ];
	assert.equal( slide.draftSlots?.[ '.sgs-testimonial__mark' ]?.tpl, 'Root/6#0' );
	assert.equal( slide.attributes.quoteMarkGlyph, '“' );
} );

test( 'negative controls: no arrow slots read with no controls, no mark from words or from a glyph after the fields', () => {
	const s = slider( go( page(), { calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? CAL : {} ) } ) );
	assert.deepEqual( Object.keys( s.draftSlots || {} ), [], 'the slider has no calibrated control slots, so it reads none' );
	const kids = { c: [ { key: 'w', words: 'A' }, { key: 'q', words: 'Lovely' }, { key: 'g', words: '”' } ], c2: [ { key: 'g2', words: '“' }, { key: 'q' } ], w: [], q: [], g: [], g2: [] };
	const m = { kids: ( x ) => kids[ x.key ] || [], isPart: () => false, words: ( x ) => x.words };
	const r = cardMark( { cfg: { slot: 'quoteMarkSize', text: 'quoteMarkGlyph' }, card: { key: 'c' }, m, finder: ( x ) => ( { tpl: x.key } ), settings: { quoteMarkSize: { slot: '.mark' } }, fieldKeys: [ 'q' ], entry: ( x ) => ( { template: { key: x.key } } ) } );
	assert.deepEqual( r, { slots: {}, attributes: {}, notes: [] }, 'a letter is no mark, and a glyph after the first field is not the mark over it' );
	const r2 = cardMark( { cfg: { slot: 'quoteMarkSize', text: 'quoteMarkGlyph' }, card: { key: 'c2' }, m, finder: ( x ) => ( { tpl: x.key } ), settings: { quoteMarkSize: { slot: '.mark::before' } }, fieldKeys: [ 'q' ], entry: ( x ) => ( { template: { key: x.key } } ) } );
	assert.deepEqual( r2.slots, {}, 'a pseudo-element slot is no element to read the mark at' );
	assert.match( r2.notes.join( ' ' ), /no element slot for quoteMarkSize/ );
} );

test( 'MUST FAIL BEFORE: with no dot layer, the first dot is read at the dot setting’s element, its pseudo-element left off', () => {
	const loop = [ { kind: 'sc-for' } ];
	const kids = { e: [ { key: 'row' } ], row: [ { key: 'd0', tag: 'button', parentKey: 'row', membership: loop }, { key: 'd1', tag: 'button', parentKey: 'row', membership: loop } ] };
	const byKey = { row: { key: 'row' } };
	const m = { kids: ( x ) => kids[ x.key ] || [], isPart: () => false, byKey };
	const out = controlSlots( { cfg: { dot: 'dotColour', dotRow: 'dotGap' }, e: { key: 'e' }, card: { key: 'card' }, m, finder: ( x ) => ( { tpl: x.key } ), settings: { dotColour: { slot: '.dots > .dot:nth-of-type(1)::before' }, dotGap: { slot: '.dots' } } } );
	assert.deepEqual( out.slots, { '.dots > .dot:nth-of-type(1)': { tpl: 'd0' }, '.dots': { tpl: 'row' } } );
	assert.deepEqual( [ out.layers, out.states ], [ {}, {} ], 'no layer is named without dotLayer' );
} );

// G15 (MM-061, MM-161, MM-178): the slider's card setting is calibrated at the slide block's box inside the slide wrapper, so the
// draft's slide card is the finder at that slot.
const CARD_SLOT = '.s__stage > .s__track > .s__slide:nth-of-type(1) > .sgs-testimonial';
test( 'G15 cardSlot: the slide card is read at the slot the slider\'s card setting is calibrated at (MUST FAIL when no finder names it)', () => {
	const out = cardSlot( { cfg: { setting: 'cardStyle' }, card: { key: 'Root/224#0' }, finder: ( x ) => ( { tpl: x.key } ), settings: { cardStyle: { slot: CARD_SLOT } } } );
	assert.deepEqual( out.slots, { [ CARD_SLOT ]: { tpl: 'Root/224#0' } } );
	assert.deepEqual( out.notes, [] );
} );

test( 'G15 cardSlot: a setting with no element slot, a pseudo-element slot or no rule reads nothing (MUST FAIL when a pseudo slot is read)', () => {
	const read = ( cfg, settings ) => cardSlot( { cfg, card: { key: 'c' }, finder: ( x ) => ( { tpl: x.key } ), settings } );
	assert.deepEqual( read( { setting: 'cardStyle' }, {} ).slots, {} );
	assert.match( read( { setting: 'cardStyle' }, {} ).notes[ 0 ], /no element slot for cardStyle/ );
	assert.deepEqual( read( { setting: 'cardStyle' }, { cardStyle: { slot: '.x::before' } } ).slots, {} );
	assert.deepEqual( read( { setting: 'cardStyle' }, { cardStyle: { slot: '' } } ).slots, {} );
	assert.deepEqual( read( undefined, { cardStyle: { slot: CARD_SLOT } } ), { slots: {}, notes: [] }, 'no rule, no read' );
} );

test( 'G15: the one visible card is read at the slider\'s card setting slot, so the setting\'s draft element is read (MUST FAIL when the wiring is removed)', () => {
	const r = go( page(), { calSettings: ( slug ) => ( 'sgs/testimonial' === slug ? CAL : 'sgs/testimonial-slider' === slug ? { cardStyle: { slot: CARD_SLOT } } : {} ) } );
	const s = slider( r );
	assert.equal( s.draftSlots?.[ CARD_SLOT ]?.tpl, 'Root/5#0', 'the card, the slide\'s wrapper' );
	assert.equal( row( r, 'Root/2#0' ).slots?.[ CARD_SLOT ]?.tpl, 'Root/5#0', 'the slider\'s row holds it too' );
	assert.equal( slider( go( page() ) ).draftSlots?.[ CARD_SLOT ], undefined, 'control: a calibration with no card slot reads none' );
} );

test( 'a mark closing the flex line the stars are on is placed on the rating row; one above the stars is not', () => {
	const cfg = { slot: 'quoteMarkSize', text: 'quoteMarkGlyph', starsRow: { setting: 'quoteMarkPlacement', value: 'rating-row' } };
	const read = ( style ) => {
		const row = { key: 'row', parentKey: 'c', attrs: { style } };
		const kids = { c: [ row, { key: 'q', words: 'Lovely' } ], row: [ { key: 's', words: '★★★★★' }, { key: 'g', parentKey: 'row', words: '“' } ], q: [], s: [], g: [] };
		const m = { byKey: { row }, kids: ( x ) => kids[ x.key ] || [], isPart: () => false, words: ( x ) => x.words ?? '' };
		return cardMark( { cfg, card: { key: 'c' }, m, finder: ( x ) => ( { tpl: x.key } ), settings: { quoteMarkSize: { slot: '.mark' } }, fieldKeys: [ 'q' ], entry: ( x ) => ( { template: { key: x.key } } ), skip: [ 's' ], stars: { key: 's' } } ).attributes;
	};
	assert.deepEqual( read( 'display: flex; justify-content: space-between;' ), { quoteMarkGlyph: '“', quoteMarkPlacement: 'rating-row' } );
	assert.deepEqual( read( 'display: flex; flex-direction: column;' ), { quoteMarkGlyph: '“' } );
	assert.deepEqual( read( '' ), { quoteMarkGlyph: '“' } );
} );

test( 'MUST FAIL: a slider\'s dots found by their state are never read at a fixed copy beside it', () => {
	const dots = [ 0, 1, 2 ].map( ( n ) => ( { tpl: `Root/11#${ n }` } ) );
	const layers = { '.dot:nth-of-type(1)::before': dots };
	assert.deepEqual( [ ...readByState( { draftSlots: { '.dot:nth-of-type(1)::before': dotFinder( 'Root/11#1', true ) }, draftLayers: layers } ) ], dots.map( ( d ) => d.tpl ) );
	assert.equal( readByState( { draftSlots: { '.dot:nth-of-type(1)::before': dots[ 0 ] }, draftLayers: layers } ).size, 0, 'a layer read at one named copy leaves the others free' );
	assert.equal( readByState( {} ).size, 0 );
} );
