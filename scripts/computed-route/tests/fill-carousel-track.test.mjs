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
