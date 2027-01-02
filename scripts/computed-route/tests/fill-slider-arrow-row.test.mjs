// A slider whose draft draws its arrows in the header row above the track (lib/fill-slider-arrow-row.mjs): Mama's product reviews draw two 52px arrows
// in the row beside the section's title, 38px above the track. The block's default draws them beside the track; arrowPlacement header and arrowHeaderGap put them
// where the draft does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { arrowIconWrites, sliderArrowRowWrites, rowAt, roomLeft, arrowRowFacts, declaredArrowRow, rangeEdge, arrowRowEdges } from '../lib/fill-slider-arrow-row.mjs';

const R = ( x, y, w, h ) => ( { rect: { x, y, w, h } } );
const NAME = 'sgs/testimonial-slider';
const DEFAULTS = { arrowPlacement: 'beside', arrowHeaderGap: '' };
// What each block's kit declaration says (block.json supports.sgs.builtinButtons, the arrow entry): the show attribute, the arrow
// classes and the part its row is printed above. The real declarations are checked against block.json in the last test.
const FACTS = {
	'sgs/testimonial-slider': { showAttr: 'showArrows', parts: [ 'arrow' ], host: null },
	'sgs/google-reviews': { showAttr: 'showArrows', parts: [ 'arrow' ], host: 'slider' },
	'sgs/post-grid': { showAttr: 'carouselShowArrows', parts: [ 'arrow', 'carousel-prev', 'carousel-next' ], host: null },
};
const slug = ( name ) => name.replace( /^sgs\//, '' );
const nth = ( name, cls, n ) => `.sgs-${ slug( name ) }__${ cls }:nth-of-type(${ n })`;
function run( { widths, set = {}, name = NAME, declared = [ 'arrowPlacement', 'arrowHeaderGap' ], gapDefault, targets, showDefault = true, edges } = {} ) {
	const nodes = [ { index: 0, name, targets: targets ?? [ { id: 'track', slot: '' }, { id: 'a1', slot: nth( name, 'arrow', 1 ) }, { id: 'a2', slot: nth( name, 'arrow', 2 ) } ] } ];
	const flat = [ { ref: 's', attributes: { ...set } } ];
	const reads = { widths };
	const out = sliderArrowRowWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, edges, declares: ( b, a ) => name === b && declared.includes( a ), defaultOf: ( b, a ) => ( FACTS[ b ]?.showAttr === a ? showDefault : 'arrowHeaderGap' === a ? gapDefault ?? DEFAULTS[ a ] : DEFAULTS[ a ] ), arrowRowOf: ( b ) => FACTS[ b ] ?? null } );
	return { out, attrs: flat[ 0 ].attributes };
}
// Track at y 400, x 100 to 1300; the arrows in the header row, their bottom at y 362 (38px above the track), at the track's end edge.
const header = { track: R( 100, 400, 1200, 500 ), a1: R( 1180, 310, 52, 52 ), a2: R( 1248, 310, 52, 52 ) };
const beside = { track: R( 100, 400, 1000, 500 ), a1: R( 1140, 600, 52, 52 ), a2: R( 1248, 600, 52, 52 ) };

test( 'MUST FAIL: arrows 38px above the track at its end edge write arrowPlacement header and a 38px gap', () => {
	const { out, attrs } = run( { widths: { 1440: header } } );
	assert.equal( attrs.arrowPlacement, 'header' );
	assert.equal( attrs.arrowHeaderGap, '38px' );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.how ] ), [ [ 'arrowPlacement', 'slider-arrow-row' ], [ 'arrowHeaderGap', 'slider-arrow-row' ] ] );
	assert.match( out.notes[ 0 ], /38px above the track at 1440/ );
} );

test( 'the gap is read from the lowest arrow bottom at the widest width, and the placement needs every drawn width to agree', () => {
	const stacked = { ...header, a2: R( 1248, 318, 52, 52 ) };
	assert.equal( run( { widths: { 1440: stacked } } ).attrs.arrowHeaderGap, '30px' );
	const at375 = { track: R( 0, 300, 375, 400 ), a1: R( 250, 230, 44, 44 ), a2: R( 300, 230, 44, 44 ) };
	assert.equal( run( { widths: { 1440: header, 375: at375 } } ).attrs.arrowPlacement, 'header' );
	const mixed = run( { widths: { 1440: header, 375: { track: R( 0, 300, 375, 400 ), a1: R( 250, 710, 44, 44 ), a2: R( 300, 710, 44, 44 ) } } } );
	assert.equal( mixed.attrs.arrowPlacement, undefined, 'arrows below the track at 375 keep one placement for every width: beside' );
	assert.match( mixed.out.notes[ 0 ], /header row at 1440 but not at 375/ );
} );

test( 'negative controls: arrows beside, inside or at the start edge, a set placement, a block without the setting, no arrows and a default gap write nothing or less', () => {
	assert.deepEqual( run( { widths: { 1440: beside } } ).out, { writes: [], notes: [] } );
	assert.equal( run( { widths: { 1440: { ...header, a1: R( 1180, 450, 52, 52 ), a2: R( 1248, 450, 52, 52 ) } } } ).attrs.arrowPlacement, undefined, 'arrows over the track are not in the header row' );
	assert.equal( run( { widths: { 1440: { ...header, a1: R( 100, 310, 52, 52 ), a2: R( 1248, 310, 52, 52 ) } } } ).attrs.arrowPlacement, undefined, 'arrows at opposite ends are not one row' );
	assert.equal( run( { widths: { 1440: header }, set: { arrowPlacement: 'beside' } } ).attrs.arrowHeaderGap, undefined );
	assert.deepEqual( run( { widths: { 1440: header }, declared: [] } ).out, { writes: [], notes: [] } );
	assert.deepEqual( run( { widths: { 1440: { track: header.track } } } ).out, { writes: [], notes: [] }, 'arrows not read' );
	assert.equal( run( { widths: { 1440: header }, set: { showArrows: false } } ).attrs.arrowPlacement, undefined, 'arrows switched off (the kit\'s show attribute) get no placement' );
	const sixteen = run( { widths: { 1440: { ...header, a1: R( 1180, 332, 52, 52 ), a2: R( 1248, 332, 52, 52 ) } }, gapDefault: '16px' } );
	assert.equal( sixteen.attrs.arrowPlacement, 'header' );
	assert.equal( sixteen.attrs.arrowHeaderGap, undefined, 'a gap the block already paints is not written' );
} );

test( 'rowAt: an arrow whose bottom edge touches the track top is in the header row with a zero gap, and a missing read says nothing', () => {
	assert.deepEqual( rowAt( { arrows: [ R( 1200, 348, 52, 52 ) ], track: header.track } ), { above: true, gap: 0, align: 'end', offset: 48 } );
	assert.equal( rowAt( { arrows: [ { missing: true } ], track: header.track } ), null );
} );

// Fault 1: the row is printed above the part the block's kit declaration names, not always above the block root. Reviews put it above
// `.sgs-google-reviews__slider`, below the aggregate header, so the gap is read to the slider.
const GR = 'sgs/google-reviews';
const grTargets = [ { id: 'root', slot: '' }, { id: 'slider', slot: '.sgs-google-reviews__slider' }, { id: 'a1', slot: `.sgs-google-reviews__slider > ${ nth( GR, 'arrow', 1 ) }` }, { id: 'a2', slot: `.sgs-google-reviews__slider > ${ nth( GR, 'arrow', 2 ) }` } ];
// The block starts at y 100 with its aggregate header; the slider starts at y 300; the arrows' bottom is at y 270 (30px above the slider).
const grDraft = { root: R( 100, 100, 1200, 700 ), slider: R( 100, 300, 1200, 500 ), a1: R( 1180, 218, 52, 52 ), a2: R( 1248, 218, 52, 52 ) };

test( 'MUST FAIL: a block that prints its row above its slider part reads the gap to that part, not to the block root', () => {
	const { out, attrs } = run( { name: GR, targets: grTargets, widths: { 1440: grDraft } } );
	assert.equal( attrs.arrowPlacement, 'header' );
	assert.equal( attrs.arrowHeaderGap, '30px', 'the gap to the slider (300 - 270), not to the root (100 - 270 is not above)' );
	assert.match( out.notes[ 0 ], /30px above the slider part at 1440/ );
} );

test( 'MUST FAIL: arrows above the whole block are reported, not written as a gap to the slider', () => {
	const above = { ...grDraft, a1: R( 1180, 20, 52, 52 ), a2: R( 1248, 20, 52, 52 ) };
	const { out, attrs } = run( { name: GR, targets: grTargets, widths: { 1440: above } } );
	assert.equal( attrs.arrowPlacement, undefined );
	assert.equal( attrs.arrowHeaderGap, undefined );
	assert.deepEqual( out.writes, [] );
	assert.match( out.notes[ 0 ], /above the whole block/ );
} );

test( 'a block whose slider part the draft read no element for writes nothing and says why', () => {
	const { out, attrs } = run( { name: GR, targets: grTargets.filter( ( t ) => 'slider' !== t.id ), widths: { 1440: grDraft } } );
	assert.equal( attrs.arrowPlacement, undefined );
	assert.match( out.notes[ 0 ], /no element for the slider part/ );
} );

// Fault 2: the arrows-off guard reads the kit's show attribute (showArrows, carouselShowArrows), which is what blocks call it.
test( 'MUST FAIL: arrows switched off write no placement, whatever the block calls the setting', () => {
	assert.equal( run( { widths: { 1440: header }, set: { showArrows: false } } ).attrs.arrowPlacement, undefined );
	const PG = 'sgs/post-grid';
	const pgTargets = [ { id: 'track', slot: '' }, { id: 'a1', slot: '.sgs-post-grid__carousel-prev' }, { id: 'a2', slot: '.sgs-post-grid__carousel-next' } ];
	assert.equal( run( { name: PG, targets: pgTargets, widths: { 1440: header }, set: { carouselShowArrows: false } } ).attrs.arrowPlacement, undefined );
	assert.equal( run( { name: PG, targets: pgTargets, widths: { 1440: header }, set: { showArrows: false } } ).attrs.arrowPlacement, 'header', 'post-grid has no showArrows: only its own show attribute counts' );
	assert.equal( run( { widths: { 1440: header }, showDefault: false } ).attrs.arrowPlacement, undefined, 'arrows the block does not draw by default and the draft leaves unset are off' );
} );

// Fault 3: the arrow parts are the kit's (the entry's part and elements, less the pause control), not one class pattern.
test( 'MUST FAIL: post-grid\'s carousel-prev and carousel-next are its arrows, so it is cloned as header', () => {
	const PG = 'sgs/post-grid';
	const targets = [ { id: 'track', slot: '' }, { id: 'a1', slot: '.sgs-post-grid__carousel-prev' }, { id: 'a2', slot: '.sgs-post-grid__carousel-next' } ];
	const { attrs } = run( { name: PG, targets, widths: { 1440: header } } );
	assert.equal( attrs.arrowPlacement, 'header' );
	assert.equal( attrs.arrowHeaderGap, '38px' );
} );

test( 'the pause control and an arrow\'s icon are not arrows', () => {
	const targets = [ { id: 'track', slot: '' }, { id: 'a1', slot: nth( NAME, 'arrow', 1 ) }, { id: 'a2', slot: nth( NAME, 'arrow', 2 ) }, { id: 'p', slot: '.sgs-testimonial-slider__pause' }, { id: 'i', slot: '.sgs-testimonial-slider__arrow > .sgs-testimonial-slider__arrow-icon' } ];
	const stray = { ...header, p: R( 100, 560, 40, 40 ), i: R( 1190, 320, 20, 20 ) };
	assert.equal( run( { targets, widths: { 1440: stray } } ).attrs.arrowPlacement, 'header', 'a pause button below the header row does not turn the arrows beside' );
	assert.equal( run( { targets: targets.filter( ( t ) => 'a1' !== t.id && 'a2' !== t.id ), widths: { 1440: stray } } ).attrs.arrowPlacement, undefined, 'a pause control and an icon alone are no arrows' );
} );

// The declaration is read from each block's own block.json (the kit's arrow entry), never a cloner dictionary.
test( 'arrowRowFacts reads the arrow entry: show attribute, arrow parts without the pause control, and the host part', () => {
	const entry = ( extra ) => ( { supports: { sgs: { builtinButtons: [ { prefix: 'color', part: 'x', label: 'x' }, { prefix: 'arrow', part: 'arrow', label: 'Arrows', groups: [ 'placement' ], elements: [ 'carousel-prev', 'carousel-next', 'pause' ], arrowRow: { showAttr: 'carouselShowArrows', ...extra } } ] } } } );
	assert.deepEqual( arrowRowFacts( entry( {} ) ), { showAttr: 'carouselShowArrows', parts: [ 'arrow', 'carousel-prev', 'carousel-next' ], host: null } );
	assert.equal( arrowRowFacts( entry( { host: 'slider' } ) ).host, 'slider' );
	assert.equal( arrowRowFacts( { supports: { sgs: { builtinButtons: [ { prefix: 'arrow', part: 'arrow', label: 'a', groups: [ 'colour' ] } ] } } } ), null, 'an arrow entry without the placement group offers no placement' );
	assert.equal( arrowRowFacts( { supports: {} } ), null );
} );

test( 'the real declarations: google-reviews prints its row above the slider, post-grid reads carouselShowArrows and its prev and next, testimonial-slider is the block root', () => {
	assert.deepEqual( declaredArrowRow( 'sgs/google-reviews' ), { showAttr: 'showArrows', parts: [ 'arrow' ], host: 'slider' } );
	assert.deepEqual( declaredArrowRow( 'sgs/post-grid' ), { showAttr: 'carouselShowArrows', parts: [ 'arrow', 'carousel-prev', 'carousel-next' ], host: null } );
	assert.deepEqual( declaredArrowRow( 'sgs/testimonial-slider' ), { showAttr: 'showArrows', parts: [ 'arrow' ], host: null } );
	assert.equal( declaredArrowRow( 'sgs/heading' ), null );
} );

test( 'with no declaration passed, each block\'s own block.json is read: post-grid\'s prev and next write header, a block with no placement writes nothing', () => {
	const run1 = ( name, targets, set = {} ) => {
		const flat = [ { ref: 's', attributes: { ...set } } ];
		const out = sliderArrowRowWrites( { nodes: [ { index: 0, name, targets } ], flat, refOf: ( n ) => n.ref, reads: { widths: { 1440: header } }, declares: () => true, defaultOf: ( b, a ) => ( /^(show|carouselShow)Arrows$/.test( a ) ? true : undefined ) } );
		return { out, attrs: flat[ 0 ].attributes };
	};
	const pg = [ { id: 'track', slot: '' }, { id: 'a1', slot: '.sgs-post-grid__carousel-prev' }, { id: 'a2', slot: '.sgs-post-grid__carousel-next' } ];
	assert.equal( run1( 'sgs/post-grid', pg ).attrs.arrowPlacement, 'header' );
	assert.equal( run1( 'sgs/post-grid', pg, { carouselShowArrows: false } ).attrs.arrowPlacement, undefined );
	assert.deepEqual( run1( 'sgs/heading', pg ).out, { writes: [], notes: [] } );
} );

const PLACED = [ 'arrowPlacement', 'arrowHeaderGap', 'arrowHeaderAlign', 'arrowPosition', 'arrowInsetLeft', 'arrowInsetRight', 'arrowHeaderSpacing' ];
// A draft whose title row wraps: the arrows end 20px in from the track's end edge at 1440, sit 205px in from its start on their own
// line at 768, and 56px in from its end at 375.
const wrapping = {
	1440: { track: R( 80, 400, 1280, 350 ), a1: R( 1226, 320, 52, 52 ), a2: R( 1288, 320, 52, 52 ) },
	768: { track: R( 12, 400, 744, 370 ), a1: R( 217, 320, 52, 52 ), a2: R( 279, 320, 52, 52 ) },
	375: { track: R( 0, 400, 375, 420 ), a1: R( 205, 320, 52, 52 ), a2: R( 267, 320, 52, 52 ) },
};

test( 'MUST FAIL: a row the draft moves between widths is judged at each width: the header row, its alignment and its inset per device', () => {
	const { out, attrs } = run( { widths: wrapping, declared: PLACED } );
	assert.equal( attrs.arrowPlacement, 'header' );
	assert.deepEqual( attrs.arrowHeaderAlign, { tablet: 'start', mobile: 'end' } );
	assert.deepEqual( attrs.arrowPosition, { desktop: 'relative' } );
	assert.deepEqual( attrs.arrowInsetRight, { desktop: '20px', mobile: '56px' } );
	assert.deepEqual( attrs.arrowInsetLeft, { tablet: '205px', mobile: 'auto' } );
	assert.equal( attrs.arrowHeaderSpacing, '10px' );
	assert.equal( out.writes.length, 7 );
} );

test( 'a flush end row writes no alignment or inset; a centred row writes its alignment alone; a set inset and a block without the float settings keep theirs', () => {
	const flush = run( { widths: { 1440: header }, declared: PLACED } ).attrs;
	assert.equal( flush.arrowPlacement, 'header' );
	assert.deepEqual( [ flush.arrowHeaderAlign, flush.arrowPosition, flush.arrowInsetRight ], [ undefined, undefined, undefined ] );
	const centred = run( { widths: { 1440: { track: R( 100, 400, 1200, 500 ), a1: R( 644, 320, 52, 52 ), a2: R( 704, 320, 52, 52 ) } }, declared: PLACED } ).attrs;
	assert.deepEqual( centred.arrowHeaderAlign, { desktop: 'center' } );
	assert.equal( centred.arrowPosition, undefined );
	const set = run( { widths: wrapping, declared: PLACED, set: { arrowInsetRight: { desktop: '4px' } } } ).attrs;
	assert.deepEqual( [ set.arrowPosition, set.arrowInsetRight, set.arrowInsetLeft ], [ undefined, { desktop: '4px' }, undefined ] );
	const paused = run( { widths: wrapping, declared: PLACED, set: { pauseButton: true } } ).attrs;
	assert.deepEqual( [ paused.arrowHeaderAlign, paused.arrowPosition ], [ { tablet: 'start', mobile: 'end' }, undefined ], 'the arrow position would move the pause button too' );
	const noFloat = run( { widths: wrapping, declared: PLACED.slice( 0, 3 ) } ).attrs;
	assert.deepEqual( [ noFloat.arrowHeaderAlign, noFloat.arrowPosition ], [ { tablet: 'start', mobile: 'end' }, undefined ] );
} );

// The arrows' drawings (Indus draws one arrow and turns the previous one by CSS).
const icons = ( a1, a2, set = {} ) => {
	const nodes = [ { index: 0, name: NAME, targets: [ { id: 'a1', slot: nth( NAME, 'arrow', 1 ) }, { id: 'a2', slot: nth( NAME, 'arrow', 2 ) } ] } ];
	const flat = [ { ref: 's', attributes: { ...set } } ];
	const out = arrowIconWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths: { 1440: { a1: { svg: { markup: a1 } }, a2: { svg: { markup: a2 } } } } }, declares: () => true, defaultOf: ( b, a ) => ( 'arrowIconPrev' === a ? 'chevron-left' : 'chevron-right' ) } );
	return { out, attrs: flat[ 0 ].attributes };
};
const svg = ( body, box = '0 0 16 16' ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ box }">${ body }</svg>`;
const ARROW = svg( '<line x1="3" y1="8" x2="12" y2="8"/><polyline points="8.5,4.5 12,8 8.5,11.5"/>' );
const CHEVRON = ( d ) => svg( `<path d="${ d }"/>`, '0 0 24 24' );

test( 'one arrow drawing turned by CSS writes the left and right forms of the icon it is drawn after', () => {
	assert.deepEqual( icons( ARROW, ARROW ).attrs, { arrowIconPrev: 'arrow-left', arrowIconNext: 'arrow-right' } );
} );

test( 'two chevrons drawn as the block already draws them write nothing, and a held icon stays', () => {
	assert.deepEqual( icons( CHEVRON( 'm15 18-6-6 6-6' ), CHEVRON( 'm9 18 6-6-6-6' ) ).attrs, {} );
	assert.deepEqual( icons( ARROW, ARROW, { arrowIconNext: 'move-right' } ).attrs, { arrowIconPrev: 'arrow-left', arrowIconNext: 'move-right' } );
} );

test( 'a drawing after no Lucide icon is reported, not written', () => {
	const odd = svg( '<path d="M1 1 L2 9 L9 3 L4 4 L8 15 L15 1"/>' );
	const { out, attrs } = icons( odd, odd );
	assert.deepEqual( attrs, {} );
	assert.match( out.notes.join( ' ' ), /no Lucide icon/ );
} );

test( 'MUST FAIL: the drawing inside each arrow is written at the width the draft draws it, per device where it changes; a block with no setting for it takes none', () => {
	const run = ( declares ) => {
		const nodes = [ { index: 0, name: 'sgs/testimonial-slider', targets: [ { id: 'a1', slot: '.sgs-testimonial-slider__arrow:nth-of-type(1)' }, { id: 'a2', slot: '.sgs-testimonial-slider__arrow:nth-of-type(2)' } ] } ];
		const flat = [ { attributes: {} } ];
		const drawn = ( w ) => ( { svg: { markup: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', size: { w, h: w } } } );
		const at = ( w ) => ( { a1: drawn( w ), a2: drawn( w ) } );
		return arrowIconWrites( { nodes, flat, refOf: () => 'r', reads: { widths: { 1440: at( 15 ), 768: at( 15 ), 375: at( 12 ) } }, declares, nameOf: () => null } ).writes;
	};
	assert.deepEqual( run( () => true ).map( ( w ) => [ w.attr, w.after ] ), [ [ 'arrowIconSize', { desktop: '15px', mobile: '12px' } ] ] );
	assert.deepEqual( run( ( block, attr ) => 'arrowIconSize' !== attr ), [] );
} );

// The box that held the arrows in the draft keeps their room once they move into the slider's row.
const FLEX = { display: 'flex', 'flex-direction': 'row', 'margin-right': '0px', 'margin-left': '0px' };
const box = ( x, y, w, h, styles = FLEX ) => ( { rect: { x, y, w, h }, styles } );
// 0 slider; 1 the group { rating link, the arrows' wrapper }, 2 the link; 3 the section holding the slider and the group.
function room( { widths, group = 'group', set = {} } = {} ) {
	const nodes = [
		{ index: 0, name: NAME, targets: [ { id: 'track', slot: '' }, { id: 'a1', slot: nth( NAME, 'arrow', 1 ) }, { id: 'a2', slot: nth( NAME, 'arrow', 2 ) } ] },
		{ index: 1, name: 'sgs/container', targets: [ { id: group, slot: '' } ], children: [ 2 ] },
		{ index: 2, name: 'sgs/text', targets: [ { id: 'link', slot: '' } ] },
		{ index: 3, name: 'sgs/container', targets: [ { id: 'section', slot: '' } ], children: [ 0, 1 ] },
	];
	const flat = [ { ref: 's', attributes: {} }, { ref: 'g', attributes: { ...set } }, { ref: 'l', attributes: {} }, { ref: 'x', attributes: {} } ];
	const out = sliderArrowRowWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths }, declares: ( b, a ) => ( NAME === b && 'arrowPlacement' === a ) || ( 'sgs/container' === b && 'margin' === a ), arrowRowOf: ( b ) => FACTS[ b ] ?? null } );
	return { out, attrs: flat[ 1 ].attributes };
}
const grouped = { ...header, group: box( 1000, 310, 300, 52 ), link: box( 1000, 326, 162, 20 ), section: box( 100, 200, 1200, 800 ) };

test( 'MUST FAIL: the flex row that held the arrows beside other content takes their width and gap as a margin on that side', () => {
	const { out, attrs } = room( { widths: { 1440: grouped } } );
	assert.deepEqual( attrs.margin, { desktop: { right: '138px' } } );
	assert.deepEqual( out.writes.filter( ( w ) => 'margin' === w.attr ).map( ( w ) => [ w.node, w.prop, w.how ] ), [ [ 'g', 'margin-right', 'slider-arrow-row' ] ] );
} );

test( 'arrows that lead the row give a left margin; a width where they have their own line takes it back; a saved margin keeps its other sides', () => {
	const lead = { ...grouped, a1: R( 1000, 310, 52, 52 ), a2: R( 1062, 310, 52, 52 ), link: box( 1132, 326, 168, 20 ), track: R( 1000, 400, 300, 400 ) };
	assert.deepEqual( room( { widths: { 1440: lead }, set: { margin: { desktop: { top: '4px' } } } } ).attrs.margin, { desktop: { top: '4px', left: '132px' } } );
	const own = { ...grouped, link: box( 1000, 270, 162, 20 ) };
	assert.deepEqual( room( { widths: { 1440: grouped, 375: own } } ).attrs.margin, { desktop: { right: '138px' }, mobile: { right: '0px' } } );
} );

test( 'opposite: arrows alone on their line, between other content, in a block box or in the slider\'s own wrapper leave no margin', () => {
	assert.equal( room( { widths: { 1440: { ...grouped, link: box( 1000, 270, 162, 20 ) } } } ).attrs.margin, undefined );
	const between = { ...grouped, a1: R( 1060, 310, 52, 52 ), a2: R( 1122, 310, 52, 52 ), link: box( 1000, 326, 300, 20 ) };
	assert.equal( room( { widths: { 1440: between } } ).attrs.margin, undefined );
	assert.equal( room( { widths: { 1440: { ...grouped, group: box( 1000, 310, 300, 52, { display: 'block' } ) } } } ).attrs.margin, undefined );
	assert.equal( room( { widths: { 1440: { ...header, section: box( 100, 200, 1200, 800 ) } } } ).attrs.margin, undefined, 'only a wrapper of the slider holds the arrows' );
	// A wrapper of the slider is never the holder, even a row with other content beside the arrows' line.
	const wrapped = room( { widths: { 1440: { ...header, group: box( 100, 330, 200, 20 ), section: box( 100, 200, 1200, 800 ) } } } );
	assert.deepEqual( wrapped.out.writes.filter( ( w ) => 'margin' === w.attr ), [] );
	assert.equal( roomLeft( { rec: { index: 0, targets: [] }, nodes: [], reads: { widths: {} }, arrows: [], widths: [ 1440 ] } ), null );
} );

// Arrows the draft types: the character's ink, not a drawing, names and sizes the icon.
const typedRun = ( a, b, set = {} ) => {
	const read = ( words, w ) => ( { rect: { x: 0, y: 0, w: 52, h: 52 }, words, glyphInk: { text: { w, h: 10 } } } );
	const nodes = [ { index: 0, name: NAME, targets: [ { id: 'a1', slot: nth( NAME, 'arrow', 1 ) }, { id: 'a2', slot: nth( NAME, 'arrow', 2 ) } ] } ];
	const flat = [ { ref: 's', attributes: { ...set } } ];
	const out = arrowIconWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths: { 1440: { a1: read( a, 15 ), a2: read( b, 15 ) }, 375: { a1: read( a, 12 ), a2: read( b, 12 ) } } }, declares: () => true, defaultOf: ( block, attr ) => ( 'arrowIconPrev' === attr ? 'chevron-left' : 'chevron-right' ) } );
	return { out, attrs: flat[ 0 ].attributes };
};

test( 'MUST FAIL: typed arrows are written as the library arrows pointing the same way, sized by their ink', () => {
	const { attrs } = typedRun( '\u2190', '\u2192' );
	assert.deepEqual( attrs, { arrowIconPrev: 'arrow-left', arrowIconNext: 'arrow-right', arrowIconSize: { desktop: '22.5px', mobile: '18px' } } );
} );

test( 'typed chevrons keep the block chevrons and take the size; an unknown character is reported', () => {
	assert.deepEqual( Object.keys( typedRun( '\u2039', '\u203a' ).attrs ), [ 'arrowIconSize' ] );
	const { attrs, out } = typedRun( '<', '>' );
	assert.deepEqual( attrs, {} );
	assert.match( out.notes.join( ' ' ), /no library arrow/ );
} );

test( 'MUST FAIL: a row that was as tall as its arrows keeps that height; a row taller than them takes none', () => {
	const at = ( rowHeight ) => {
		const nodes = [
			{ index: 0, name: NAME, targets: [ { id: 'track', slot: '' }, { id: 'a1', slot: nth( NAME, 'arrow', 1 ) }, { id: 'a2', slot: nth( NAME, 'arrow', 2 ) } ] },
			{ index: 1, name: 'sgs/container', targets: [ { id: 'group', slot: '' } ], children: [ 2 ] },
			{ index: 2, name: 'sgs/text', targets: [ { id: 'link', slot: '' } ] },
		];
		const flat = [ { ref: 's', attributes: {} }, { ref: 'g', attributes: {} }, { ref: 'l', attributes: {} } ];
		const flex = { display: 'flex', 'flex-direction': 'row' };
		const reads = { widths: { 1440: { track: R( 100, 400, 1200, 500 ), a1: R( 1180, 310, 52, 52 ), a2: R( 1248, 310, 52, 52 ), group: { rect: { x: 900, y: 310, w: 400, h: rowHeight }, styles: flex }, link: R( 900, 342, 200, 20 ) } } };
		sliderArrowRowWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, declares: ( b, a ) => ( NAME === b && 'arrowPlacement' === a ) || ( 'sgs/container' === b && 'minHeight' === a ), arrowRowOf: ( b ) => FACTS[ b ] ?? null, dotsRowOf: () => null } );
		return flat[ 1 ].attributes.minHeight;
	};
	assert.deepEqual( at( 52 ), { desktop: '52px' } );
	assert.equal( at( 90 ), undefined );
} );

test( 'MUST FAIL: the space between the cards and the dots is written to the dots row setting, less the press box half', () => {
	const at = ( { dotY = 624, set = {}, row } = {} ) => {
		const nodes = [
			{ index: 0, name: NAME, targets: [ { id: 'd', slot: `.sgs-testimonial-slider__controls > .sgs-testimonial-slider__dots > ${ nth( NAME, 'dot', 1 ) }::before` } ], children: [ 1 ] },
			{ index: 1, name: 'sgs/testimonial', targets: [ { id: 'card', slot: '' } ] },
		];
		const flat = [ { ref: 's', attributes: { dotButtonSize: { desktop: '12px' }, ...set } }, { ref: 'c', attributes: {} } ];
		const reads = { widths: { 1440: { d: R( 500, dotY, 8, 8 ), card: R( 100, 300, 400, 300 ) } } };
		sliderArrowRowWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, declares: () => true, defaultOf: () => undefined, arrowRowOf: () => null, ...( row ? { dotsRowOf: row } : {} ) } );
		return flat[ 0 ].attributes.gap;
	};
	assert.deepEqual( at(), { desktop: '22px' } );
	assert.equal( at( { dotY: 500 } ), undefined );
	assert.equal( at( { set: { showDots: false } } ), undefined );
	assert.equal( at( { row: () => null } ), undefined );
} );

test( 'MUST FAIL: the dots gap is measured from the cards\' laid-out foot, and the row padding it holds leaves the block padding', () => {
	const at = ( { dotY = 624, rowBottom = 24, padding = { desktop: { top: '14px', bottom: '24px' } }, narrow = null } = {} ) => {
		const nodes = [
			{ index: 0, name: NAME, targets: [ { id: 'row', slot: '' }, { id: 'd', slot: `.sgs-testimonial-slider__controls > .sgs-testimonial-slider__dots > ${ nth( NAME, 'dot', 1 ) }::before` } ], children: [ 1 ] },
			{ index: 1, name: 'sgs/testimonial', targets: [ { id: 'card', slot: '' } ] },
		];
		const flat = [ { ref: 's', attributes: { dotButtonSize: { desktop: '12px' }, padding: structuredClone( padding ) } }, { ref: 'c', attributes: {} } ];
		const read = ( y, pad ) => ( { row: { ...R( 80, 280, 440, 344 ), styles: { 'padding-bottom': `${ pad }px` } }, d: R( 500, y, 12, 12 ), card: { rect: { x: 98, y: 296, w: 404, h: 308 }, layoutRect: { x: 100, y: 300, w: 400, h: 300 } } } );
		const reads = { widths: { 1440: read( dotY, rowBottom ), ...( narrow ? { 375: read( narrow.dotY, narrow.rowBottom ) } : {} ) } };
		const { writes } = sliderArrowRowWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, declares: () => true, defaultOf: () => undefined, arrowRowOf: () => null } );
		assert.deepEqual( writes.filter( ( w ) => ! w.standIn ).map( ( w ) => w.attr ), [], 'worked out, not copied: Solve leaves both' );
		return [ flat[ 0 ].attributes.gap, flat[ 0 ].attributes.padding ];
	};
	assert.deepEqual( at(), [ { desktop: '24px' }, { desktop: { top: '14px', bottom: '0px' } } ] );
	// Opposite: a row with no bottom padding, and dots that stand inside the row's own padded box.
	assert.deepEqual( at( { rowBottom: 0 } )[ 1 ], { desktop: { top: '14px', bottom: '24px' } } );
	assert.deepEqual( at( { dotY: 610 } )[ 1 ], { desktop: { top: '14px', bottom: '24px' } } );
	// A narrower width whose dots stand inside the row keeps its padding.
	assert.deepEqual( at( { narrow: { dotY: 610, rowBottom: 24 } } )[ 1 ], { desktop: { top: '14px', bottom: '0px' }, mobile: { bottom: '24px' } } );
} );

// A device range's place is judged at its two ends, not at the one width read for it. The boxes are the real draft's product-review
// slider (fixtures/arrow-row-edges): 205px from the left across phones down to 336px, where the row drops to the right; 205px from
// the left on tablets; 225px from the left up to 1051px and at the right from 1052px.
const DRAWN = JSON.parse( fs.readFileSync( new URL( './fixtures/arrow-row-edges/reviews-slider.json', import.meta.url ), 'utf8' ) );
const RANGE = { mobile: [ 320, 767 ], tablet: [ 768, 1023 ], desktop: [ 1024, 1440 ] };
const edgesFrom = async ( at ) => Object.fromEntries( await Promise.all( Object.entries( RANGE ).map( async ( [ tier, range ] ) => [ tier, await rangeEdge( range, at ) ] ) ) );
const drawnEdges = () => edgesFrom( ( w ) => rowAt( DRAWN.boxes[ w ] ) );
const asRead = ( w ) => ( { track: DRAWN.boxes[ w ].track, a1: DRAWN.boxes[ w ].arrows[ 0 ], a2: DRAWN.boxes[ w ].arrows[ 1 ] } );
const FLOAT = [ 'arrowPlacement', 'arrowHeaderAlign', 'arrowPosition', 'arrowInsetLeft', 'arrowInsetRight', 'sgsCustomCss' ];

test( 'MUST FAIL: each range keeps the edge that holds at its narrowest and widest width, and the width the row drops at is found', async () => {
	assert.deepEqual( await drawnEdges(), {
		mobile: { align: 'start', offset: 205, lower: { below: 336, align: 'end', offset: 20 } },
		tablet: { align: 'start', offset: 205, lower: null },
		desktop: { align: 'end', offset: 20, lower: { below: 1052, align: 'start', offset: 205 } },
	} );
} );

test( 'MUST FAIL: the saved edge is the range\'s own, not the one width\'s nearer edge, and the part below the drop takes its own rule', async () => {
	const widths = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, asRead( w ) ] ) );
	const { out, attrs } = run( { widths, declared: FLOAT, edges: { 0: await drawnEdges() } } );
	assert.equal( attrs.arrowInsetRight.mobile, undefined, 'at 375 the row is nearer the right, but it keeps its distance from the left' );
	assert.deepEqual( attrs.arrowInsetLeft, { tablet: '205px', mobile: '205px' } );
	assert.deepEqual( attrs.arrowHeaderAlign, { tablet: 'start' } );
	assert.match( attrs.sgsCustomCss, /@media \(max-width: 335px\) \{[^@]*inset-inline-end: 0;[^@]*\.sgs-carousel-arrows > button \{ left: auto; right: 20px; \}/ );
	assert.match( attrs.sgsCustomCss, /@media \(min-width: 1024px\) and \(max-width: 1051px\) \{[^@]*inset-inline-start: 0;[^@]*\.sgs-carousel-arrows > button \{ left: 205px; right: auto; \}/ );
	assert.ok( out.writes.some( ( w ) => 'sgsCustomCssId' === w.attr ) );
} );

test( 'opposite: a row that keeps one edge across every range is saved as read, with no rule of its own', async () => {
	const row = ( w ) => ( { arrows: [ R( w - 130, 310, 52, 52 ), R( w - 68, 310, 52, 52 ) ], track: R( 0, 400, w, 500 ) } );
	const edges = await edgesFrom( ( w ) => rowAt( row( w ) ) );
	assert.deepEqual( edges, Object.fromEntries( Object.keys( RANGE ).map( ( tier ) => [ tier, { align: 'end', offset: 16, lower: null } ] ) ) );
	const widths = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { track: row( w ).track, a1: row( w ).arrows[ 0 ], a2: row( w ).arrows[ 1 ] } ] ) );
	const attributes = ( more ) => run( { widths, declared: FLOAT, ...more } ).attrs;
	assert.deepEqual( attributes( { edges: { 0: edges } } ), attributes( {} ) );
	assert.equal( attributes( {} ).sgsCustomCss, undefined );
} );

test( 'invented: one arrow beside a wide row that centres under 613px and stops being above the track under 400px', async () => {
	const at = ( w ) => rowAt( { arrows: [ w >= 613 ? R( 40, 310, 40, 40 ) : R( w / 2 - 20, w < 400 ? 600 : 310, 40, 40 ) ], track: R( 0, 400, w, 500 ) } );
	assert.equal( await rangeEdge( [ 320, 767 ], at ), null, 'not above the track at the narrow end: the widths read stand' );
	assert.deepEqual( await rangeEdge( [ 480, 900 ], at ), { align: 'start', offset: 40, lower: { below: 613, align: 'center', offset: 0 } } );
} );

test( 'arrowRowEdges reads only a slider whose arrows go in the header row and whose alignment is unset', async () => {
	const targets = [ { id: 'track', slot: '', finder: { tpl: 'Root/3#0' } }, { id: 'a1', slot: nth( NAME, 'arrow', 1 ), finder: { tpl: 'Root/1#0' } }, { id: 'a2', slot: nth( NAME, 'arrow', 2 ), finder: { tpl: 'Root/2#0' } } ];
	const asked = [];
	const ask = ( { set = {}, boxes = header } ) => arrowRowEdges( { nodes: [ { index: 0, name: NAME, targets } ], flat: [ { ref: 's', attributes: set } ], reads: { widths: { 1440: boxes } }, declares: () => true, arrowRowOf: ( b ) => FACTS[ b ], read: {}, edgesOf: async ( read, finders ) => ( asked.push( finders ), {} ) } );
	await ask( { boxes: beside } );
	await ask( { set: { arrowHeaderAlign: { desktop: 'end' } } } );
	await ask( { set: { arrowPlacement: 'beside' } } );
	assert.equal( asked.length, 0 );
	assert.deepEqual( await ask( {} ), { 0: {} } );
	assert.deepEqual( asked, [ { arrows: [ { tpl: 'Root/1#0' }, { tpl: 'Root/2#0' } ], track: { tpl: 'Root/3#0' } } ] );
} );
