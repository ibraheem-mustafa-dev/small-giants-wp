// The empty room at the foot and the top of a box, measured on each side straight from what is drawn in it: the box's edge less the edge of the
// lowest (highest) thing in it, whichever side draws that thing and whatever else in the box changed. It is never worked out from totals.
//
// A box made taller by a neighbour in its row has room to spare that is not its own: where something level with its foot has less room than it, that
// neighbour gives it its height, and a difference made only by that is a knock-on, returned with the neighbour's name.
import { DRAWN_PX } from '../../parity/lib/visitor-diff.mjs';

const foot = ( i ) => i.y + i.h;
const off = ( [ d, c ] ) => c - d;
const kept = ( v ) => Math.abs( off( v ) ) <= DRAWN_PX;
const holds = ( a, b, by = 1 ) => a.x <= b.x + by && a.y <= b.y + by && a.x + a.w >= b.x + b.w - by && foot( a ) >= foot( b ) - by;
const over = ( a, b, at, size ) => Math.min( a[ at ] + a[ size ], b[ at ] + b[ size ] ) - Math.max( a[ at ], b[ at ] );
const level = ( a, b ) => a.x <= b.x + 1 && a.x + a.w >= b.x + b.w - 1;
const LEVEL = 1.5;
// A picture drawn in its own shape has a height of its own; one that is cropped takes the height it is given.
const ownShape = ( i ) => !! i.ratio && Math.abs( i.w / i.h / i.ratio - 1 ) < 0.02;
const lineBox = ( i ) => ( i.lead ? { y: i.y + i.h / 2 - i.lines * i.lead / 2, h: i.lines * i.lead } : i );

// What is drawn in a box on one side; null where part of it is out of sight below or above, as in a list that rolls.
function inside( box, items, end = 'foot' ) {
	const seen = items.filter( ( i ) => i !== box && ! i.roughly && ! i.moving && 'all' !== i.cut && ! i.held === ! box.held && over( i, box, 'x', 'w' ) > 1 && over( i, box, 'y', 'h' ) > 1 );
	// A box laid across the edge measured to, as a bar fixed over the page is, hides which of the things there are whose.
	const across = seen.filter( ( o ) => 'box' === o.kind && o.w * o.h < box.w * box.h && ! holds( box, o ) && ( 'foot' === end ? foot( o ) > foot( box ) + 1 : o.y < box.y - 1 ) );
	if ( seen.some( ( i ) => holds( box, i ) && across.some( ( o ) => holds( o, i ) ) ) || seen.some( ( i ) => ( i.rolls && ! box.rolls ) || ( i.cut && '0 0 0 0' !== i.cut && ( foot( i ) > foot( box ) + 1 || i.y < box.y - 1 ) && level( box, i ) && i.w * i.h < box.w * box.h ) ) ) {
		return null;
	}
	return seen.filter( ( i ) => holds( box, i ) && i.w * i.h < box.w * box.h * 0.98 );
}

// The room at one end of a box on one side: to the line boxes, to the letters, and the thing it is measured to. A box in it that reaches that end and
// has things in it is looked through. `given`: what reaches the end takes whatever height it is given, so the room says nothing about the height.
export function roomOf( box, items, end = 'foot' ) {
	const things = inside( box, items, end );
	const gap = ( i ) => ( 'foot' === end ? foot( box ) - foot( i ) : i.y - box.y );
	const solid = things?.filter( ( i ) => 'box' !== i.kind || gap( i ) > 1 || ! things.some( ( o ) => o !== i && holds( i, o ) && o.w * o.h < i.w * i.h ) );
	if ( ! solid?.length ) {
		return null;
	}
	const last = solid.reduce( ( a, i ) => ( gap( i ) < gap( a ) ? i : a ) );
	const flush = things.filter( ( i ) => 'box' === i.kind && gap( i ) <= 1 );
	return { flush, lines: Math.min( ...solid.map( ( i ) => gap( lineBox( i ) ) ) ), letters: gap( last ), last, given: gap( last ) <= 1 && ( 'box' === last.kind || ( 'picture' === last.kind && ! ownShape( last ) ) ) };
}

// The thing beside a box, level with its foot, that has the least room and less than it, and so gives both their height; null where the box is as tall as its own
// content makes it, or where nothing says otherwise.
function heldUpBy( box, room, items ) {
	const beside = items.filter( ( i ) => i !== box && ! i.roughly && 'all' !== i.cut && ! i.held === ! box.held && Math.abs( foot( i ) - foot( box ) ) <= LEVEL && over( i, box, 'x', 'w' ) <= 1 && over( i, box, 'y', 'h' ) > 1 );
	const spare = ( i ) => {
		if ( 'box' === i.kind ) {
			const r = roomOf( i, items );
			return ! r || r.given ? Infinity : r.letters;
		}
		return 'words' === i.kind || ( 'picture' === i.kind && ownShape( i ) ) ? 0 : Infinity;
	};
	const [ least ] = beside.filter( ( i ) => ! beside.some( ( o ) => o !== i && holds( o, i ) && o.w * o.h > i.w * i.h ) ).map( ( i ) => ( { i, left: spare( i ) } ) ).sort( ( a, b ) => a.left - b.left );
	return least && least.left < room - DRAWN_PX ? least.i : null;
}

// The space over the lowest row of things in a box; null where that row is all there is.
function overLast( box, items ) {
	const things = inside( box, items )?.filter( ( i ) => 'box' !== i.kind || i.h < box.h / 2 ).sort( ( a, b ) => foot( b ) - foot( a ) ) ?? [];
	let top = Infinity;
	for ( const i of things ) {
		if ( Infinity !== top && foot( i ) <= top ) {
			return top - foot( i );
		}
		top = Math.min( top, i.y );
	}
	return null;
}

// Every paired box whose room at the foot differs: { n, foot: [ draft, clone ] } where it is the box's own, { n, foot, by } where the neighbour `by`
// made it. A box of one height on both sides has only what its content leaves; one of another size in the same shape follows its width.
// `pairs`: every paired thing. The two boxes must hold the same lowest thing or have lost it: where it stands outside the other side's box, or one
// box is only the upper piece of a card drawn in several, they do not end in the same place and there is nothing to compare.
export function footRooms( boxes, draft, clone, pairs = [] ) {
	const out = [];
	const mates = [ new Map( pairs ), new Map( pairs.map( ( [ d, c ] ) => [ c, d ] ) ) ];
	const open = ( i ) => {
		const side = String( i.border ?? '' ).split( ' / ' );
		return 4 === side.length && '0' === side[ 2 ] && '0' !== side[ 0 ] && '0' !== side[ 1 ] && '0' !== side[ 3 ];
	};
	for ( const n of boxes ) {
		const [ d, c ] = n.pair;
		if ( Math.abs( c.h - d.h ) <= DRAWN_PX || ( Math.abs( c.w - d.w ) > DRAWN_PX && Math.abs( c.w / c.h / ( d.w / d.h ) - 1 ) < 0.01 ) ) {
			continue;
		}
		const rooms = [ roomOf( d, draft.items ), roomOf( c, clone.items ) ];
		if ( rooms.includes( null ) ) {
			continue;
		}
		const [ lines, letters ] = [ rooms.map( ( r ) => r.lines ), rooms.map( ( r ) => r.letters ) ];
		// Under a pixel, or the line boxes one way and the letters the other, is the rounding of a line of words; the outline of a turned box is rounder still.
		if ( Math.abs( off( lines ) ) < ( d.turn || c.turn ? 2 : 1 ) || kept( letters ) || off( lines ) * off( letters ) < 0 || open( d ) !== open( c ) ) {
			continue;
		}
		// The same box reaching the end of both: they have no room there, and what is under its things is its own to say.
		if ( rooms[ 0 ].flush.some( ( i ) => rooms[ 1 ].flush.includes( mates[ 0 ].get( i ) ) ) ) {
			continue;
		}
		if ( rooms.some( ( r, s ) => { const m = mates[ s ].get( r.last ); return m && ! holds( n.pair[ 1 - s ], m ); } ) ) {
			continue;
		}
		// A ground drawn round one line of words and no more is no box to have room in.
		if ( rooms.some( ( r, s ) => 'words' === r.last.kind && r.last.h > n.pair[ s ].h * 0.9 ) ) {
			continue;
		}
		// Things in the middle of the box, with as much more room above them: the box is another height, which its height says.
		const tops = [ roomOf( d, draft.items, 'top' ), roomOf( c, clone.items, 'top' ) ];
		const middle = ( top ) => [ 0, 1 ].every( ( s ) => Math.abs( top( s ) - rooms[ s ].letters ) <= 2 );
		if ( ( ! tops.includes( null ) && middle( ( s ) => tops[ s ].letters ) ) || middle( ( s ) => rooms[ s ].last.y - n.pair[ s ].y ) ) {
			continue;
		}
		// Spare room can only make a box's own room look larger than it is, so it excuses the side with more of it.
		const more = off( letters ) > 0 ? 1 : 0;
		const views = [ draft.items, clone.items ];
		const taller = heldUpBy( n.pair[ more ], letters[ more ], views[ more ] );
		// It is the box's own all the same where the other side has the two side by side and does not make them level, or gives the box its spare room
		// over its last row, as a price kept at the foot of every card in a row is, and this side under it.
		const then = taller && mates[ more ].get( taller );
		const here = n.pair[ 1 - more ];
		const apart = then && over( then, here, 'x', 'w' ) <= 1 && over( then, here, 'y', 'h' ) > 1 && Math.abs( foot( then ) - foot( here ) ) > LEVEL;
		const spareOver = ( s, by1 ) => {
			const [ own, its ] = [ overLast( n.pair[ s ], views[ s ] ), overLast( by1, views[ s ] ) ];
			return null === own || null === its ? 0 : own - its;
		};
		const heldOver = then && ! apart ? spareOver( 1 - more, then ) : 0;
		const by = apart || ( heldOver > 1 && Math.abs( heldOver - spareOver( more, taller ) - Math.abs( off( letters ) ) ) <= 1 ) ? null : taller;
		out.push( { n, foot: lines, last: rooms.map( ( r ) => r.last ), ...( by ? { by, side: [ 'draft', 'clone' ][ more ] } : {} ) } );
	}
	return out;
}
