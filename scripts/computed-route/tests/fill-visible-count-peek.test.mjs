// The next card's edge beside one card (lib/fill-visible-count.mjs): the peek setting takes the share of the track left
// beside the card, so the card keeps that share on the clone's track.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as vc from '../lib/fill-visible-count.mjs';

const R = ( x, w ) => ( { x, y: 0, w, h: 200 } );
const card = ( x, w, view ) => ( { rect: R( x, w ), inFlow: true, view } );
const track = ( x, w, styles = {} ) => ( { rect: R( x, w ), styles } );

test( 'MUST FAIL: a track showing one card with the next peeking writes the peek setting at that width', () => {
	const at = ( w, t, cards ) => [ w, Object.fromEntries( [ [ 't', t ], ...cards.map( ( c, i ) => [ `c${ i }`, c ] ) ] ) ];
	const st = {
		db: { prepare: ( sql ) => ( { all: () => [ { attr_name: sql.includes( 'Peek' ) ? 'slidePeek' : 'slidesVisible' } ] } ) },
		flat: [ { attributes: {} } ],
		nodes: [ null, { targets: [ { slot: '', id: 'c0' } ] }, { targets: [ { slot: '', id: 'c1' } ] } ],
		reads: { widths: Object.fromEntries( [
			at( 1440, track( 0, 600 ), [ card( 0, 289 ), card( 311, 289 ) ] ),
			at( 768, track( 0, 600 ), [ card( 0, 289 ), card( 311, 289 ) ] ),
			at( 375, track( 0, 375, { 'padding-left': '20px', 'padding-right': '20px' } ), [ card( 20, 288.094 ), card( 330.094, 288.094 ) ] ),
		] ) },
		out: { writes: [], unmapped: [] },
	};
	const rec = { name: 'sgs/testimonial-slider', index: 0, targets: [ { slot: '', id: 't' } ], children: [ 1, 2 ] };
	const done = vc.fillVisibleCount( st, rec, 'n', { settings: { slidesVisible: { slot: '' } } } );
	assert.equal( done.peek, 'slidePeek' );
	assert.deepEqual( st.flat[ 0 ].attributes.slidePeek, { mobile: '14%' } );
} );

test( 'a card that fills the track, with the next past its edge, peeks nothing', () => {
	assert.equal( vc.peekShare( track( 0, 335 ), [ card( 0, 335 ), card( 357, 335 ) ] ), null );
} );

test( 'a fade slider\'s resting card stacked on the first is no peek', () => {
	assert.equal( vc.peekShare( track( 0, 400 ), [ card( 0, 300 ), card( 0, 300, { opacity: 0 } ) ] ), null );
} );

test( 'a single card narrower than its track, with no next card, peeks nothing', () => {
	assert.equal( vc.peekShare( track( 0, 400 ), [ card( 0, 300 ) ] ), null );
} );

test( 'the share is measured inside the track\'s padding', () => {
	assert.equal( vc.peekShare( track( 0, 440, { 'padding-left': '20px', 'padding-right': '20px' } ), [ card( 20, 300 ), card( 340, 300 ) ] ), '25%' );
} );
