// An accordion's search box and chips the draft draws inside the section above it (lib/fill-filter-band.mjs): Mama's help page draws
// them at the foot of its pink title section, and the clone drew them below it, on the page's own colour.
// Run: node --test tests/fill-filter-band.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BAR_GAP, BAR_MARGIN, CLEAR_CROSS_CSS, filterBandWrites, filterClearCrossWrites } from '../lib/fill-filter-band.mjs';

const W = [ 1440, 768, 375 ];
const TOP = { 1440: { search: 321, chips: 401, count: 541, hero: [ 0, 485 ], h1: 301, items: 575, pad: 56 }, 768: { search: 267, chips: 347, count: 471, hero: [ 0, 427 ], h1: 247, items: 505, pad: 44 }, 375: { search: 239, chips: 319, count: 427, hero: [ 0, 395 ], h1: 219, items: 461, pad: 32 } };
const snap = ( y, h, styles = {} ) => ( { rect: { x: 0, y, w: 900, h }, styles } );
const help = ( over = {} ) => {
	const nodes = [
		{ index: 0, name: 'sgs/container', parent: null },
		{ index: 1, name: 'sgs/hero', parent: 0 },
		{ index: 2, name: 'sgs/container', parent: 1 },
		{ index: 3, name: 'sgs/heading', parent: 2 },
		{ index: 4, name: 'sgs/container', parent: 0 },
		{ index: 5, name: 'sgs/accordion', parent: 4 },
		{ index: 6, name: 'sgs/accordion-item', parent: 5 },
	].map( ( n ) => ( { ...n, targets: [ { id: `${ n.index }:`, slot: '' } ] } ) );
	const flat = nodes.map( () => ( { attributes: {} } ) );
	const box = ( t, r, b, l ) => ( { top: t, right: r, bottom: b, left: l } );
	Object.assign( flat[ 1 ].attributes, { backgroundColour: 'pink', borderWidth: box( '0px', '0px', '2px', '0px' ), padding: { desktop: box( '64px', '40px', '30px', '40px' ), mobile: box( '32px', '20px', '22px', '20px' ) } } );
	Object.assign( flat[ 4 ].attributes, { padding: { desktop: box( '56px', '40px', '64px', '40px' ) } } );
	Object.assign( flat[ 5 ].attributes, { filterChipsPadding: { desktop: box( '2px', '2px', '6px', '2px' ) } } );
	over.flat?.( flat );
	const widths = Object.fromEntries( W.map( ( w ) => {
		const t = TOP[ w ];
		return [ w, {
			'0:': snap( 0, 2000 ), '1:': snap( t.hero[ 0 ], t.hero[ 1 ], { 'background-color': 'rgb(255, 200, 210)', 'border-bottom-width': '2px' } ),
			'2:': snap( 64, t.chips + 52 - 64 ), '3:': snap( t.h1 - 76, 76 ), '4:': snap( t.hero[ 1 ], 1000 ), '5:': snap( t.hero[ 1 ] + t.pad, 900, { 'row-gap': '12px' } ), '6:': snap( t.items, 70 ),
		} ];
	} ) );
	const part = ( f ) => Object.fromEntries( W.map( ( w ) => [ w, [ { box: f( TOP[ w ], w ) } ] ] ) );
	const located = {
		searchwrap: part( ( t, w ) => ( { x: 375 === w ? 20 : 400, y: t.search, w: 375 === w ? 335 : 640, h: 62 } ) ),
		chips: part( ( t, w ) => ( { x: 375 === w ? 20 : 270, y: t.chips, w: 375 === w ? 335 : 900, h: 52 } ) ),
		count: part( ( t ) => ( { x: 270, y: t.count, w: 900, h: 18 } ) ),
	};
	over.located?.( located );
	over.widths?.( widths );
	const out = filterBandWrites( { nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, reads: { widths }, filter: { node: 5, located, sizes: { count: { 1440: 15, 768: 15, 375: 15 } } }, scope: 'help', entries: over.entries || [], date: '2026-12-19' } );
	return { ...out, at: ( i ) => flat[ i ].attributes };
};

test( 'MUST FAIL: the search box and chips at the foot of the section above are painted as the accordion\'s band', () => {
	const { at } = help();
	assert.equal( at( 5 ).filterBandBackground, 'pink' );
	assert.equal( at( 5 ).filterBandFullWidth, true );
	assert.equal( at( 5 ).filterBandBorderWidth.bottom, '2px' );
	assert.deepEqual( [ 'desktop', 'tablet', 'mobile' ].map( ( t ) => [ at( 5 ).filterBandPadding[ t ].top, at( 5 ).filterBandPadding[ t ].bottom ] ), [ [ '0px', '30px' ], [ '0px', '26px' ], [ '0px', '22px' ] ] );
	assert.equal( at( 5 ).filterChipsPadding.desktop.top, '8px', 'the 18px between them, less the bar\'s own 12px, on the row\'s own 2px' );
	assert.equal( at( 5 ).filterChipsPadding.mobile.bottom, '6px', 'the row keeps its other sides at every device' );
	assert.deepEqual( at( 5 ).filterSearchAlign, { desktop: 'center' } );
} );

test( 'MUST FAIL: the two sections give up the room and the line the band now draws, and the count line takes the rest', () => {
	const { at, ledger } = help();
	assert.deepEqual( [ 'desktop', 'tablet', 'mobile' ].map( ( t ) => at( 1 ).padding[ t ].bottom ), [ '20px', '20px', '20px' ], 'the room above the search box is the foot of the section, not the top of the band' );
	assert.equal( at( 1 ).padding.mobile.top, '32px', 'the other sides stay' );
	assert.equal( at( 1 ).padding.tablet.top, '64px', 'a device left out keeps the wider one\'s' );
	assert.equal( at( 1 ).borderWidth.bottom, '0px' );
	assert.equal( at( 4 ).padding.desktop.top, '0px' );
	assert.equal( at( 4 ).padding.desktop.bottom, '64px' );
	const css = at( 5 ).sgsCustomCss;
	assert.match( css, /\(min-width: 1024px\) \{ & \.sgs-accordion__count \{ margin-top: 28px; margin-bottom: 4px; font-size: 15px; \} \}/ );
	assert.match( css, /\(min-width: 768px\) and \(max-width: 1023px\) \{ & \.sgs-accordion__count \{ margin-top: 16px;/ );
	assert.match( css, /@media \(max-width: 767px\) \{ & \.sgs-accordion__count \{ margin-top: 4px;/ );
	assert.deepEqual( ledger.map( ( e ) => [ e.node, e.property, e.expected.value ] ), [ [ 'n1', 'padding-bottom', '20px' ], [ 'n1', 'border-bottom-width', '0px' ], [ 'n4', 'padding-top', '0px' ] ] );
	assert.equal( new Set( ledger.map( ( e ) => e.id ) ).size, 3 );
	assert.deepEqual( help( { entries: ledger } ).ledger, [], 'a second run adds nothing' );
} );

test( 'MUST FAIL: a border the section saves per device loses its bottom line at each of them', () => {
	const side = { top: '0px', right: '0px', bottom: '2px', left: '0px' };
	const { at } = help( { flat: ( flat ) => ( flat[ 1 ].attributes.borderWidth = { desktop: side, mobile: { ...side, bottom: '1px' } } ) } );
	assert.deepEqual( at( 1 ).borderWidth, { desktop: { ...side, bottom: '0px' }, mobile: { ...side, bottom: '0px' } } );
} );

test( 'negative control: a filter drawn in the accordion\'s own section, a section with no fill, or a filter not read writes nothing', () => {
	const below = help( { located: ( l ) => W.forEach( ( w ) => {
		l.searchwrap[ w ][ 0 ].box.y += 400;
		l.chips[ w ][ 0 ].box.y += 400;
	} ) } );
	assert.deepEqual( [ below.writes, below.ledger, below.notes ], [ [], [], [] ], 'a filter in its own section is not looked at' );
	const oneWidth = help( { located: ( l ) => ( l.chips[ 375 ][ 0 ].box.y += 400 ) } );
	assert.deepEqual( oneWidth.writes, [], 'every width must draw it there' );
	assert.deepEqual( help( { flat: ( f ) => delete f[ 1 ].attributes.backgroundColour } ).writes, [] );
	assert.deepEqual( filterBandWrites( { nodes: [], flat: [], refOf: () => '', reads: {}, filter: null, scope: 'x' } ), { writes: [], notes: [], ledger: [] } );
} );

test( 'content of that section below the search box leaves it alone, with a note', () => {
	const { writes, notes } = help( { widths: ( r ) => ( r[ 768 ][ '3:' ] = snap( 360, 40 ) ) } );
	assert.deepEqual( writes, [] );
	assert.match( notes[ 0 ], /no band is written/ );
} );

test( 'a draft with no count line keeps the room above its answers as the section\'s padding', () => {
	const { at, ledger } = help( { located: ( l ) => delete l.count } );
	assert.equal( at( 4 ).padding.desktop.top, '56px' );
	assert.equal( at( 5 ).sgsCustomCss, undefined );
	assert.ok( ! ledger.some( ( e ) => 'n4' === e.node ) );
} );

test( 'the band\'s own spacing is the framework stylesheet\'s', () => {
	const css = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/assets/css/accordion-filter.css', import.meta.url ), 'utf8' );
	const bar = /\.sgs-js \.sgs-accordion__filter \{([^}]*)\}/.exec( css )[ 1 ];
	assert.equal( 16 * parseFloat( /[^-]gap: ([\d.]+)rem/.exec( bar )[ 1 ] ), BAR_GAP );
	assert.equal( 16 * parseFloat( /margin-block-end: ([\d.]+)rem/.exec( bar )[ 1 ] ), BAR_MARGIN );
} );

test( 'MUST FAIL: Fill runs the pass after the filter is read and keeps its values out of the draft check', () => {
	const code = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( code, /filterBandWrites\( \{ nodes, flat, refOf, reads, filter: partModes\.placed\[ 'accordion-filter' \]/ );
	assert.match( code, /'centred-line', PASS_FILTER_BAND,/ );
	assert.ok( code.indexOf( 'filterBandWrites( {' ) < code.indexOf( 'residualCssWrites( {' ) );
} );

test( 'invented: a room that differs per width is kept per width, and each width has its own ledger entry', () => {
	const { at, ledger } = help( { widths: ( widths ) => { widths[ 375 ][ '3:' ] = { rect: { x: 0, y: 133, w: 900, h: 76 }, styles: {} }; } } );
	assert.equal( at( 5 ).filterBandPadding.mobile.top, '0px' );
	assert.equal( at( 1 ).padding.mobile.bottom, '30px' );
	assert.equal( at( 1 ).padding.desktop.bottom, '20px' );
	const rooms = ledger.filter( ( e ) => 'padding-bottom' === e.property ).map( ( e ) => [ e.expected.value, e.widths ] );
	assert.deepEqual( rooms, [ [ '20px', [ 1440, 768 ] ], [ '30px', [ 375 ] ] ] );
} );

const clearCross = ( attrs, { ref = { dc: 'Root', tpl: '18' }, attributes = {} } = {} ) => {
	const nodes = [ { index: 0, name: 'sgs/accordion', node: ref ? { draftFilter: { 'accordion-filter-search': ref } } : {} } ];
	const flat = [ { attributes } ];
	const facts = { elements: { 'Help/18': { template: { tag: 'input', attrs } } } };
	const { writes } = filterClearCrossWrites( { nodes, flat, refOf: () => 'n0', facts, rootComponent: 'Help' } );
	return { writes, at: flat[ 0 ].attributes };
};

test( 'MUST FAIL: a draft field with no type hides the browser\'s clear cross, after any rule the block already holds', () => {
	assert.equal( clearCross( {} ).at.sgsCustomCss, CLEAR_CROSS_CSS );
	assert.equal( clearCross( { type: 'text' } ).at.sgsCustomCss, CLEAR_CROSS_CSS );
	const { at } = clearCross( {}, { attributes: { sgsCustomCss: '& a { color: red; }', sgsCustomCssId: 'abc' } } );
	assert.equal( at.sgsCustomCss, `& a { color: red; } ${ CLEAR_CROSS_CSS }` );
	assert.equal( at.sgsCustomCssId, 'abc' );
} );

test( 'a search-type draft field keeps the browser\'s cross, and an accordion the draft draws no search box for is left alone', () => {
	assert.equal( clearCross( { type: 'search' } ).writes.length, 0 );
	assert.equal( clearCross( {}, { ref: null } ).writes.length, 0 );
	assert.equal( clearCross( {}, { ref: { dc: 'Root', tpl: '99' } } ).writes.length, 0 );
} );

// The search box fills its row on phones, where its place cannot be read off the page: the column round it (`2:`) states it.
const stated = ( at ) => ( { widths: ( widths ) => W.forEach( ( w ) => ( widths[ w ][ '2:' ] = { rect: { ...widths[ w ][ '2:' ].rect, w: 1440 }, styles: { display: 'flex', 'flex-direction': 'column', 'align-items': at[ w ] } } ) ) } );

test( 'a search box that fills its row on phones is aligned there as the draft states', () => {
	assert.deepEqual( help( stated( { 1440: 'center', 768: 'center', 375: 'start' } ) ).at( 5 ).filterSearchAlign, { desktop: 'center', mobile: 'left' } );
	assert.deepEqual( help( stated( { 1440: 'center', 768: 'center', 375: 'flex-end' } ) ).at( 5 ).filterSearchAlign, { desktop: 'center', mobile: 'right' } );
} );

test( 'a draft that centres it at every width, or whose rule names no side, saves one value', () => {
	assert.deepEqual( help( stated( { 1440: 'center', 768: 'center', 375: 'center' } ) ).at( 5 ).filterSearchAlign, { desktop: 'center' } );
	assert.deepEqual( help( stated( { 1440: 'center', 768: 'center', 375: 'normal' } ) ).at( 5 ).filterSearchAlign, { desktop: 'center' } );
} );

test( 'a device where the box is narrower than its row keeps the place it is drawn at, and a value already saved stands', () => {
	assert.deepEqual( help( stated( { 1440: 'center', 768: 'start', 375: 'center' } ) ).at( 5 ).filterSearchAlign, { desktop: 'center' } );
	const saved = help( { ...stated( { 1440: 'center', 768: 'center', 375: 'start' } ), flat: ( f ) => ( f[ 5 ].attributes.filterSearchAlign = { desktop: 'right' } ) } );
	assert.deepEqual( saved.at( 5 ).filterSearchAlign, { desktop: 'right' } );
} );
