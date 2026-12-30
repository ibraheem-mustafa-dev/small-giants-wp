// A carousel that draws its own sliding track (lib/fill-carousel-track.mjs): where the draft draws the slider as one box that
// scrolls its row of items, its item gap is the list's setting, its side padding the track's room setting, and its scrolling
// is the block's own track, never Custom CSS. Unit rules with the real framework database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carouselTrack, isSidewaysRow, trackSettings } from '../lib/fill-carousel-track.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const BLOCK = 'sgs/testimonial-slider';
const ROW = { display: 'grid', 'grid-auto-flow': 'column', 'overflow-x': 'auto', 'column-gap': '22px', 'padding-left': '20px', 'padding-right': '20px' };

const run = ( styles, block = BLOCK, attributes = { gap: { desktop: '22px' } } ) => {
	const node = { attributes: structuredClone( attributes ) };
	const st = {
		db, flat: [ node ],
		reads: { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t: { styles: styles( w ) } } ] ) ) },
		out: {
			writes: [ { node: 'n', index: 0, block, slot: '', prop: 'column-gap', attr: 'gap', before: null, after: { desktop: '22px' } } ],
			unmapped: [ 'overflow-x', 'scroll-snap-type', 'scroll-padding-left', 'scrollbar-width', 'color' ].map( ( property ) => ( { node: 'n', slot: '', property, value: 'x' } ) ),
		},
	};
	const written = carouselTrack( st, { index: 0, name: block, targets: [ { slot: '', id: 't' } ] }, 'n' );
	return { written, node, st };
};

test( 'trackSettings: the room and gap settings the database ties to a track and a list; none for a block with neither', () => {
	assert.deepEqual( trackSettings( db, BLOCK ), { room: 'slideBleed', gap: 'slideGap' } );
	assert.equal( trackSettings( db, 'sgs/container' ), null );
} );

test( 'MUST FAIL: the row\'s gap is the list\'s, its side padding the track\'s room, and its scrolling no Custom CSS', () => {
	const { written, node, st } = run( () => ROW );
	assert.deepEqual( written, [ 'slideGap', 'slideBleed' ] );
	assert.deepEqual( node.attributes.slideGap, { desktop: '22px' } );
	assert.deepEqual( node.attributes.slideBleed, { desktop: '20px' } );
	assert.equal( 'gap' in node.attributes, false, 'the wrapper gap the root was given is taken back' );
	assert.deepEqual( st.out.writes.map( ( w ) => w.attr ), [ 'slideGap', 'slideBleed' ] );
	assert.deepEqual( st.out.unmapped.map( ( u ) => u.property ), [ 'color' ] );
	assert.equal( st.out.settled.length, 4 );
} );

test( 'per device: a narrower tier with its own value is written; a tier that repeats the wider one is not', () => {
	const { node } = run( ( w ) => ( 375 === w ? { ...ROW, 'column-gap': '12px', 'padding-left': '0px', 'padding-right': '0px' } : ROW ) );
	assert.deepEqual( node.attributes.slideGap, { desktop: '22px', mobile: '12px' } );
	assert.deepEqual( node.attributes.slideBleed, { desktop: '20px', mobile: '0px' } );
} );

test( 'opposite: a box that does not scroll sideways, a wrapping row and a block with no track keep the wrapper gap', () => {
	for ( const [ styles, block ] of [ [ { ...ROW, 'overflow-x': 'visible' }, BLOCK ], [ { ...ROW, display: 'flex', 'flex-wrap': 'wrap' }, BLOCK ], [ ROW, 'sgs/container' ] ] ) {
		const { written, node, st } = run( () => styles, block );
		assert.deepEqual( written, [] );
		assert.deepEqual( node.attributes, { gap: { desktop: '22px' } } );
		assert.equal( st.out.unmapped.length, 5 );
	}
} );

test( 'a scrolling flex row with no gap and no padding writes neither setting and still writes no scrolling Custom CSS', () => {
	const { written, node, st } = run( () => ( { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'overflow-x': 'scroll', 'column-gap': 'normal', 'padding-left': '0px', 'padding-right': '0px' } ) );
	assert.deepEqual( written, [] );
	assert.deepEqual( node.attributes, { gap: { desktop: '22px' } } );
	assert.deepEqual( st.out.unmapped.map( ( u ) => u.property ), [ 'color' ] );
	assert.equal( isSidewaysRow( {} ), false );
} );

const GRID = { display: 'grid', 'grid-auto-flow': 'row', 'overflow-x': 'visible', 'column-gap': '14px', 'padding-left': '40px', 'padding-right': '40px' };

test( 'MUST FAIL: a slider that scrolls at one width and is a grid at the others keeps the grid\'s item gap there, and no room from it', () => {
	const { node, st } = run( ( w ) => ( 375 === w ? ROW : GRID ) );
	assert.deepEqual( node.attributes.slideGap, { desktop: '14px', mobile: '22px' } );
	assert.deepEqual( node.attributes.slideBleed, { mobile: '20px' } );
	assert.deepEqual( st.out.writes.map( ( w ) => [ w.attr, w.widths ] ), [ [ 'slideGap', [ 375, 768, 1440 ] ], [ 'slideBleed', [ 375 ] ] ] );
} );

test( 'invented: each grid width keeps its own gap, and a grid with no gap writes none for that width', () => {
	const gaps = { 375: '20px', 768: '32px', 1440: 'normal' };
	const { node } = run( ( w ) => ( 375 === w ? ROW : { ...GRID, 'column-gap': gaps[ w ] } ) );
	assert.deepEqual( node.attributes.slideGap, { tablet: '32px', mobile: '22px' } );
} );

test( 'opposite: a slider that is a grid at every width scrolls nowhere, so it is left alone', () => {
	const { written, node } = run( () => GRID );
	assert.deepEqual( written, [] );
	assert.deepEqual( node.attributes, { gap: { desktop: '22px' } } );
} );

// A snapping row with side padding and no scroll-padding: the first card (tilted 1 degree) rests 17px past the padding edge.
const SNAP = { ...ROW, 'scroll-snap-type': 'x mandatory', 'scroll-padding-left': 'auto' };
const resting = ( { row = SNAP, cardX = -0.199, grid = false } = {} ) => {
	const node = { attributes: { padding: { mobile: { top: '6px', right: '20px', bottom: '14px', left: '20px' } } } };
	const snap = ( w ) => ( {
		t: { styles: grid && w > 375 ? { display: 'grid', 'padding-left': '20px', 'padding-right': '20px' } : row, rect: { x: 0, y: 0, w: 375, h: 389 } },
		c: { styles: {}, rect: { x: cardX, y: 4, w: 294.493, h: 374.128 }, layoutRect: { x: 0, y: 6, w: 288.094, h: 369.156 } },
	} );
	const st = {
		db, flat: [ node, { attributes: {} } ], nodes: [ null, { targets: [ { slot: '', id: 'c' } ] } ],
		reads: { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, snap( w ) ] ) ) },
		out: { writes: [], unmapped: [] },
	};
	const written = carouselTrack( st, { index: 0, name: BLOCK, targets: [ { slot: '', id: 't' } ], children: [ 1 ] }, 'n' );
	return { written, node, writes: st.out.writes };
};

test( 'MUST FAIL: a snapping row that rests off its padding moves the side padding by the resting offset and widens the room', () => {
	const { written, node, writes } = resting( { grid: true } );
	assert.deepEqual( writes.filter( ( w ) => ! w.standIn ).map( ( w ) => w.attr ), [], 'worked out, not copied: Solve leaves all three (lib/solve-loop-body.mjs::decidedByRef)' );
	assert.deepEqual( written, [ 'padding', 'slideGap', 'slideBleed' ] );
	assert.deepEqual( node.attributes.padding, { mobile: { top: '6px', right: '37px', bottom: '14px', left: '3px' } } );
	assert.deepEqual( node.attributes.slideBleed, { mobile: '37px' } );
} );

test( 'opposite: a row that states its scroll-padding, one with no snap and one resting on its padding keep the padding', () => {
	for ( const given of [ { row: { ...SNAP, 'scroll-padding-left': '20px' } }, { row: { ...SNAP, 'scroll-snap-type': 'none' } }, { cardX: 16.8 } ] ) {
		const { written, node } = resting( given );
		assert.equal( written.includes( 'padding' ), false );
		assert.deepEqual( node.attributes.padding.mobile.left, '20px' );
		assert.deepEqual( node.attributes.slideBleed, { desktop: '20px' } );
	}
} );
