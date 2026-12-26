import test from 'node:test';
import assert from 'node:assert/strict';
import { glyphMarkWrites, floorHeld } from '../lib/fill-glyph-mark.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const HEADER = '.sgs-accordion-item__header';
const MARK = `${ HEADER } > .sgs-accordion-item__icon-open`;
const INK = 'rgb(20, 30, 40)';

// A question row whose mark is typed (`glyphInk.text`) or drawn (`svg`), read at every width.
function run( { attributes = {}, mark, header = {}, slot = MARK, declared = {} } ) {
	const node = { name: 'sgs/accordion', attributes: { ...attributes } };
	const rec = { index: 0, name: node.name, targets: [ { id: 'h', slot: HEADER }, { id: 'm', slot } ] };
	const at = () => ( {
		h: { rect: { w: 700, h: 70 }, styles: { color: INK, 'padding-top': '20px', 'padding-bottom': '20px', 'min-height': '56px', ...header } },
		m: mark,
	} );
	const reads = { widths: Object.fromEntries( WIDTHS.map( ( w ) => [ w, at() ] ) ), declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, declared ] ) ) };
	const out = glyphMarkWrites( { nodes: [ rec ], flat: [ node ], refOf: () => 'n', reads, declares: () => true } );
	return { out, set: node.attributes };
}

const typed = ( extra = {} ) => ( { rect: { w: 16, h: 30 }, styles: { color: INK }, glyphInk: { text: { w: 13, h: 13, stroke: 1.5 }, markup: null, ...extra } } );
const drawn = () => ( {
	rect: { w: 16, h: 16 },
	styles: { color: INK },
	svg: { followsColour: true },
	stroke: { width: 2, viewBox: [ 24, 24 ], size: [ 16, 16 ] },
	glyphInk: { text: null, markup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>' },
} );

test( 'MUST FAIL: a typed plus gives the drawn icon its size, line, the words\' colour and the row its line', () => {
	const { set } = run( { attributes: { iconColour: 'ink', iconColourHover: 'brand', headerMinHeight: { desktop: 56 } }, mark: typed() } );
	assert.ok( set.iconSize?.desktop > 0 && set.iconSize.desktop < 30, `size ${ JSON.stringify( set.iconSize ) }` );
	assert.ok( set.iconStrokeWidth > 1 && set.iconStrokeWidth < 2, `a thin draft line is thinner than the drawing default: ${ set.iconStrokeWidth }` );
	assert.equal( set.iconColour, 'currentColor' );
	assert.equal( set.iconColourHover, '' );
	assert.deepEqual( set.headerMinHeight, { desktop: 70 } );
} );

test( 'MUST FAIL: a drawn plus sizes by its ink and leaves the row height alone', () => {
	const { set } = run( { mark: drawn(), slot: `${ MARK } > svg` } );
	assert.ok( set.iconSize?.desktop > 0, 'size' );
	assert.equal( set.headerMinHeight, undefined, 'a drawn mark holds no line' );
} );

test( 'negative controls: a ring, a boxed mark and a mark with its own colour', () => {
	const ringed = run( { attributes: { iconCircleSize: '32px' }, mark: typed() } ).set;
	assert.equal( ringed.headerMinHeight, undefined, 'the ring holds the row' );
	const boxed = run( { mark: typed( { boxed: true } ) } ).set;
	assert.equal( boxed.headerMinHeight, undefined, 'a boxed glyph is sized by its box' );
	const own = run( { attributes: { iconColour: 'brand' }, mark: typed(), declared: { m: { color: '#0a7ea8' } } } ).set;
	assert.equal( own.iconColour, 'brand' );
	const short = run( { mark: typed(), header: { 'min-height': '90px' } } ).set;
	assert.equal( short.headerMinHeight, undefined, 'a row already taller than the line stands' );
} );

test( 'MUST FAIL: a raised floor holds each row under the block, and no other row or property', () => {
	const flat = [ { name: 'sgs/accordion' }, { name: 'sgs/accordion-item' }, { name: 'sgs/label' } ];
	const nodes = [ { index: 0 }, { index: 1, parent: 0 }, { index: 2 } ];
	const row = ( node, property, slot = HEADER ) => ( { node, block: 'sgs/accordion-item', slot, property, value: '56px', widths: [ 1440 ], reason: 'no setting' } );
	const unmapped = [ row( 'n1', 'min-height' ), row( 'n1', 'line-height' ), row( 'n1', 'min-height', '.sgs-accordion-item__content' ), row( 'n2', 'min-height' ) ];
	const out = floorHeld( { unmapped, nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, floors: [ { index: 0, part: 'sgs-accordion-item__header' } ] } );
	assert.deepEqual( out.unmapped, unmapped.slice( 1 ) );
	assert.equal( out.answered.length, 1 );
	assert.equal( out.answered[ 0 ].node, 'n1' );
} );
