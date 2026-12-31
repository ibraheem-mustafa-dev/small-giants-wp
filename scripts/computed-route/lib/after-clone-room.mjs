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
const LEVEL = 1.5;
// A picture drawn in its own shape has a height of its own; one that is cropped takes the height it is given.
const ownShape = ( i ) => !! i.ratio && Math.abs( i.w / i.h / i.ratio - 1 ) < 0.02;
// The thing a part that shows is part of.
const real = ( i ) => i.of ?? i;
const lineBox = ( i ) => ( i.lead ? { y: i.y + i.h / 2 - i.lines * i.lead / 2, h: i.lines * i.lead } : i );

// The part of a thing that shows, as { …, of: the thing }; null where none does. What a panel or a sliding row holds out of sight is laid out over
// what stands beside it, so in a box in full view only what shows counts; a box that is not is taken as it is laid out.
function shown( i, box ) {
	const inSight = ! box.away && ( ! box.cut || '0 0 0 0' === box.cut );
	if ( i.rolls && i.away && inSight ) {
		return null;
	}
	if ( ! i.cut || '0 0 0 0' === i.cut || ! inSight ) {
		return i;
	}
	const [ l, t, r, b ] = i.cut.split( ' ' ).map( Number );
	// Line boxes stand round whole letters only.
	return { ...i, x: i.x + l, y: i.y + t, w: i.w - l - r, h: i.h - t - b, ...( t || b ? { lead: 0 } : {} ), of: i };
}

// What is drawn in a box on one side, as much of it as shows; null where a box laid over the edge hides which of the things there are whose.
function inside( box, items, end = 'foot' ) {
	const seen = items.filter( ( i ) => i !== box && ! i.roughly && ! i.moving && 'all' !== i.cut && ! i.held === ! box.held && over( i, box, 'x', 'w' ) > 1 && over( i, box, 'y', 'h' ) > 1 ).map( ( i ) => shown( i, box ) ).filter( Boolean );
	// A box laid across the edge measured to, as a bar fixed over the page is, hides which of the things there are whose.
	const across = seen.filter( ( o ) => 'box' === o.kind && o.w * o.h <= box.w * box.h && ! holds( box, o ) && ( 'foot' === end ? foot( o ) > foot( box ) + 1 : o.y < box.y - 1 ) );
	// Out of sight itself, a list that rolls in the box cannot be told from what stands under it: their words lie over one another.
	const laid = seen.filter( ( i ) => 'words' === i.kind && i.away && holds( box, i ) );
	if ( seen.some( ( i ) => holds( box, i ) && across.some( ( o ) => holds( o, i ) ) ) || laid.some( ( i ) => laid.some( ( o ) => o !== i && over( o, i, 'x', 'w' ) > 4 && over( o, i, 'y', 'h' ) > 4 ) ) ) {
		return null;
	}
	return seen.filter( ( i ) => holds( box, i ) && i.w * i.h < box.w * box.h * 0.98 );
}

const slides = ( i ) => 'sliding row' === i.kind;
// The room at one end of a box on one side: to the line boxes, to the letters, and the thing it is measured to. A box in it that reaches that end and
// has things in it is looked through. `given`: what reaches the end takes whatever height it is given, so the room says nothing about the height.
// `none`: the box holds nothing. `through`: a sliding row is measured by the things showing in it, not by the edge it slides under.
export function roomOf( box, items, end = 'foot', through = false ) {
	const all = inside( box, items, end );
	const things = through ? all?.filter( ( i ) => ! slides( i ) || ! all.some( ( o ) => o !== i && holds( i, o ) ) ) : all;
	if ( things && ! things.length ) {
		return { none: true };
	}
	const gap = ( i ) => ( 'foot' === end ? foot( box ) - foot( i ) : i.y - box.y );
	const solid = things?.filter( ( i ) => 'box' !== i.kind || gap( i ) > 1 || ! things.some( ( o ) => o !== i && holds( i, o ) && o.w * o.h < i.w * i.h ) );
	if ( ! solid?.length ) {
		return null;
	}
	const last = solid.reduce( ( a, i ) => ( gap( i ) < gap( a ) ? i : a ) );
	const flush = things.filter( ( i ) => 'box' === i.kind && gap( i ) <= 1 );
	return { flush: flush.map( real ), lines: Math.min( ...solid.map( ( i ) => gap( lineBox( i ) ) ) ), letters: gap( last ), last, given: gap( last ) <= 1 && ( 'box' === last.kind || ( 'picture' === last.kind && ! ownShape( last ) ) ) };
}

// The thing that gives a box its height by standing in its row; null where nothing is shown to. A row makes the things in it as tall as the tallest
// of them, so the box and the tallest begin and end level; what is level at one end alone stands in another column, by chance. The tallest takes its
// own height from what is in it: it has less room than the box, and as much at both ends as on the other side (`mateOf`, `otherItems`). Room it gained
// as well may be the box's doing, and one that the other side does not draw cannot be told.
function heldUpBy( box, room, items, end, mateOf, otherItems ) {
	const beside = ( i ) => i !== box && over( i, box, 'x', 'w' ) <= 1 && Math.abs( i.y - box.y ) <= LEVEL && Math.abs( foot( i ) - foot( box ) ) <= LEVEL;
	const spare = ( i ) => {
		const mate = mateOf( i );
		if ( ! mate ) {
			return Infinity;
		}
		if ( 'box' !== i.kind ) {
			return 'words' === i.kind || ( 'picture' === i.kind && ownShape( i ) ) ? 0 : Infinity;
		}
		const ends = [ end, 'foot' === end ? 'top' : 'foot' ].map( ( e ) => [ roomOf( i, items, e ), roomOf( mate, otherItems, e ) ] );
		return ends.every( ( [ r, m ] ) => r && m && ! r.none && ! m.none && Math.abs( r.letters - m.letters ) < 1 ) && ! ends[ 0 ][ 0 ].given ? ends[ 0 ][ 0 ].letters : Infinity;
	};
	const [ least ] = items.filter( ( i ) => ! i.roughly && ! i.moving && 'all' !== i.cut && ! i.held === ! box.held && beside( i ) ).map( ( i ) => ( { i, left: spare( i ) } ) ).sort( ( p, q ) => p.left - q.left );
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

// A round shape laid behind the page holds none of the words on it, which run past its edge.
const isRound = ( box ) => Math.abs( box.w - box.h ) <= 1 && String( box.corners ?? '' ).split( ' ' ).every( ( v ) => Number( v ) >= box.w / 2 - 1 );
function behind( box, items ) {
	const from = ( x, y ) => Math.hypot( x - box.x - box.w / 2, y - box.y - box.h / 2 ) - box.w / 2;
	return items.some( ( i ) => 'words' === i.kind && 'all' !== i.cut && ! i.held === ! box.held && over( i, box, 'x', 'w' ) > 4 && over( i, box, 'y', 'h' ) > 4 && [ i.x, i.x + i.w ].some( ( x ) => [ i.y, foot( i ) ].some( ( y ) => from( x, y ) > 4 ) ) );
}

// Every one of the boxes (`n.pair`) with its answer at one end, `is`:
//   'same'       its room there does not differ, or only as its size says already;
//   'own'        it differs, and is the box's own: room: [ draft, clone ], last: what it is measured to;
//   'stretched'  it differs because `by` (on `side`) made the box taller;
//   'unknown'    it cannot be measured, and `why`: a person looks.
// A box of one height on both sides has at its foot only what its content leaves, and at its top too where its foot is kept; one of another
// size in the same shape follows its width.
// `pairs`: every paired thing. The two boxes must hold the same lowest thing or have lost it: where it stands outside the other side's box, or one
// box is only the upper piece of a card drawn in several, they do not end in the same place and there is nothing to compare.
export function roomsAt( end, boxes, draft, clone, pairs = [] ) {
	const atFoot = 'foot' === end;
	const out = [];
	const answer = ( n, is, more = {} ) => out.push( { n, is, ...more } );
	const mates = [ new Map( pairs ), new Map( pairs.map( ( [ d, c ] ) => [ c, d ] ) ) ];
	const open = ( i ) => {
		const side = String( i.border ?? '' ).split( ' / ' );
		const [ here, there ] = atFoot ? [ 2, 0 ] : [ 0, 2 ];
		return 4 === side.length && '0' === side[ here ] && '0' !== side[ there ] && '0' !== side[ 1 ] && '0' !== side[ 3 ];
	};
	for ( const n of boxes ) {
		const [ d, c ] = n.pair;
		const alike = Math.abs( c.h - d.h ) <= DRAWN_PX;
		if ( ( atFoot && alike ) || ( Math.abs( c.w - d.w ) > DRAWN_PX && Math.abs( c.w / c.h / ( d.w / d.h ) - 1 ) < 0.01 ) ) {
			answer( n, 'same' );
			continue;
		}
		// A row that slides on one side and wraps on the other has an edge on one side only.
		const sliding = n.pair.map( ( box, s ) => [ draft, clone ][ s ].items.some( ( i ) => slides( i ) && holds( box, i ) ) );
		const through = sliding[ 0 ] !== sliding[ 1 ];
		const rooms = [ roomOf( d, draft.items, end, through ), roomOf( c, clone.items, end, through ) ];
		if ( rooms.includes( null ) ) {
			answer( n, 'unknown', { why: 'something else lies over its edge' } );
			continue;
		}
		// With nothing in it on either side a box is its size alone; what one side alone draws in a box of one height is listed itself.
		if ( rooms.some( ( r ) => r.none ) ) {
			alike || rooms.every( ( r ) => r.none ) ? answer( n, 'same' ) : answer( n, 'unknown', { why: `it holds nothing on the ${ rooms[ 0 ].none ? 'draft' : 'clone' }` } );
			continue;
		}
		const [ lines, letters ] = [ rooms.map( ( r ) => r.lines ), rooms.map( ( r ) => r.letters ) ];
		// Under a pixel, or the line boxes one way and the letters the other, is the rounding of a line of words; the outline of a turned box is rounder still.
		if ( Math.abs( off( lines ) ) < ( d.turn || c.turn ? 2 : 1 ) || kept( letters ) || off( lines ) * off( letters ) < 0 ) {
			answer( n, 'same' );
			continue;
		}
		if ( open( d ) !== open( c ) ) {
			answer( n, 'unknown', { why: 'one side draws it in several pieces' } );
			continue;
		}
		// The same box reaching the end of both: they have no room there, and what is under its things is its own to say.
		if ( rooms[ 0 ].flush.some( ( i ) => rooms[ 1 ].flush.includes( mates[ 0 ].get( i ) ) ) ) {
			answer( n, 'same' );
			continue;
		}
		if ( rooms.some( ( r, s ) => { const m = mates[ s ].get( real( r.last ) ); return m && ! ( m.rolls && m.away ) && ! holds( n.pair[ 1 - s ], m ); } ) ) {
			answer( n, 'unknown', { why: `what stands at its ${ end } on one side stands outside it on the other` } );
			continue;
		}
		// What is measured to on one side is as near the edge on the other, in the last row or scrolled out of sight there, beside things of its size that
		// reach a little further: a pressed button that lifts, alone in a row that wraps here.
		const asNear = ( r, s ) => {
			const [ m, box, there ] = [ mates[ s ].get( real( r.last ) ), n.pair[ 1 - s ], rooms[ 1 - s ].last ];
			return m && ( ( m.rolls && m.away ) || ( kept( [ m.h, there.h ] ) && over( m, there, 'y', 'h' ) > m.h / 2 ) ) && kept( [ r.letters, atFoot ? foot( box ) - foot( m ) : m.y - box.y ] );
		};
		if ( rooms.some( asNear ) ) {
			answer( n, 'same' );
			continue;
		}
		// A ground drawn round one line of words and no more is no box to have room in.
		if ( rooms.some( ( r, s ) => 'words' === r.last.kind && r.last.h > n.pair[ s ].h * 0.9 ) ) {
			answer( n, 'same' );
			continue;
		}
		// Things in the middle of the box, with as much more room above them: the box is another height, which its height says.
		const others = [ d, c ].map( ( box, s ) => roomOf( box, [ draft, clone ][ s ].items, atFoot ? 'top' : 'foot', through ) );
		const readable = others.every( ( r ) => r && ! r.none );
		const middle = ( other ) => [ 0, 1 ].every( ( s ) => Math.abs( other( s ) - rooms[ s ].letters ) <= 2 );
		// Under a band one side alone has over it in a box in full view, the last thing is in the middle only by chance.
		const inBoth = ( i, s ) => { const m = mates[ s ].get( real( i ) ); return m && holds( n.pair[ 1 - s ], m ); };
		const alone = ! atFoot || rooms.every( ( r, s ) => ( n.pair[ s ].cut && '0 0 0 0' !== n.pair[ s ].cut ) || ! inside( n.pair[ s ], [ draft, clone ][ s ].items )?.some( ( i ) => foot( i ) <= r.last.y && ! inBoth( i, s ) ) );
		if ( ( readable && middle( ( s ) => others[ s ].letters ) ) || ( alone && middle( ( s ) => ( atFoot ? rooms[ s ].last.y - n.pair[ s ].y : foot( n.pair[ s ] ) - foot( rooms[ s ].last ) ) ) ) ) {
			answer( n, 'same' );
			continue;
		}
		// What stands on the foot of a box of one height leaves at its top whatever it does not fill itself.
		const footKept = readable && kept( others.map( ( r ) => r.letters ) );
		if ( ! atFoot && alike && footKept ) {
			answer( n, 'same' );
			continue;
		}
		// The highest thing both sides draw stands where it did: only what one side alone has over it makes the other room, and that is listed itself. Boxes
		// with nothing in them that both draw hold other things, and where it keeps its place from the middle of a box of another height with the same room
		// at its foot, that places it.
		const highest = atFoot ? null : pairs.filter( ( p ) => 'box' !== p[ 0 ].kind && [ 0, 1 ].every( ( s ) => p[ s ] !== n.pair[ s ] && holds( n.pair[ s ], p[ s ] ) ) ).reduce( ( a, p ) => ( a && a[ 0 ].y <= p[ 0 ].y ? a : p ), null );
		const fromMiddle = highest?.map( ( i, s ) => i.y + i.h / 2 - n.pair[ s ].y - n.pair[ s ].h / 2 );
		if ( ! atFoot && ! highest ) {
			answer( n, 'unknown', { why: 'its two sides hold different things' } );
			continue;
		}
		if ( ! atFoot && ( kept( highest.map( ( i, s ) => i.y - n.pair[ s ].y ) ) || ( footKept && kept( fromMiddle ) ) ) ) {
			answer( n, 'same' );
			continue;
		}
		// A thing whose place is only estimated is not measured to; where it stands lower, and as near the edge as the other side's last thing, it is what gives
		// the box its height.
		const rough = [ draft.items, clone.items ].map( ( items, s ) => items.filter( ( i ) => ( i.roughly || i.moving ) && 'all' !== i.cut && holds( n.pair[ s ], i ) ).map( ( i ) => ( { i, gap: atFoot ? foot( n.pair[ s ] ) - foot( i ) : i.y - n.pair[ s ].y } ) ).filter( ( r ) => r.gap < letters[ s ] ).sort( ( a, b ) => a.gap - b.gap )[ 0 ] );
		const nearest = letters.map( ( v, s ) => rough[ s ]?.gap ?? v );
		if ( rough.some( Boolean ) && kept( nearest ) ) {
			const s = rough[ 1 ] ? 1 : 0;
			answer( n, 'stretched', { room: lines, last: rooms.map( ( r ) => real( r.last ) ), by: rough[ s ].i, side: [ 'draft', 'clone' ][ s ] } );
			continue;
		}
		// Spare room can only make a box's own room look larger than it is, so it excuses the side with more of it.
		const more = off( letters ) > 0 ? 1 : 0;
		const views = [ draft.items, clone.items ];
		// At its top it has more only where its things are held to its foot: a taller neighbour pushes nothing down.
		const taller = atFoot || footKept ? heldUpBy( n.pair[ more ], letters[ more ], views[ more ], end, ( i ) => mates[ more ].get( i ), views[ 1 - more ] ) : null;
		// It is the box's own all the same where the other side has the two side by side and does not make them level, or gives the box its spare room
		// over its last row, as a price kept at the foot of every card in a row is, and this side under it.
		const then = taller && mates[ more ].get( taller );
		const here = n.pair[ 1 - more ];
		const apart = then && over( then, here, 'x', 'w' ) <= 1 && over( then, here, 'y', 'h' ) > 1 && Math.abs( atFoot ? foot( then ) - foot( here ) : then.y - here.y ) > LEVEL;
		const spareOver = ( s, by1 ) => {
			const [ own, its ] = [ overLast( n.pair[ s ], views[ s ] ), overLast( by1, views[ s ] ) ];
			return null === own || null === its ? 0 : own - its;
		};
		const heldOver = atFoot && then && ! apart ? spareOver( 1 - more, then ) : 0;
		if ( n.pair.every( isRound ) && n.pair.some( ( box, s ) => behind( box, views[ s ] ) ) ) {
			answer( n, 'unknown', { why: 'it is a round shape and the words on it run past its edge' } );
			continue;
		}
		const by = apart || ( heldOver > 1 && Math.abs( heldOver - spareOver( more, taller ) - Math.abs( off( letters ) ) ) <= 1 ) ? null : taller;
		answer( n, by ? 'stretched' : 'own', { room: lines, last: rooms.map( ( r ) => real( r.last ) ), ...( by ? { by, side: [ 'draft', 'clone' ][ more ] } : {} ) } );
	}
	return out;
}
