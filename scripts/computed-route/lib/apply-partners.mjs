// Which part of the draft each part of the clone is, for Apply's last pass (apply-space.mjs, apply-looks.mjs, apply-ink.mjs). Parts that
// say the same and stand in the same place are partners; then the rest of the worded parts, by their words. A part with no words has
// only its place to tell it from its neighbours: it is paired with the part of its kind standing there, or has no partner. "There" is
// among the words round it and, for one those do not place, under the top left corner of its own block (the innermost paired part
// around it, else the block read: `blocks`, each side's) or moved as a word of its own row has moved.
import { driftAt, pairPlaces, pairWords } from '../../parity/lib/visitor-diff.mjs';

// An icon, an empty box, a dot, a drop-down or a field with no placeholder: its name is its kind alone (apply-space.mjs spaceRead).
const mute = ( part ) => /^[a-z]+:$/.test( part.name );

const centre = ( p ) => ( { x: p.x + p.w / 2, y: p.y + p.h / 2 } );

// Where a part the words round it do not place may stand, as how far down from its place under its block's corner. Its own block is
// the innermost paired part around it (`pairs`), so it stands as it did under that part's corner; or it has moved as a word of its own
// row (one its height crosses) has, where that puts it nearer a part of its kind of the clone. The word nearest a part can be another
// row's, or a repeated one ("4") matched elsewhere on the page. `words`: the paired words; `others`: the clone's parts still to pair;
// `blocks`: each side's block.
const placedBy = ( words, pairs, others, blocks ) => ( part ) => {
	const [ left, top ] = [ part.x + blocks[ 0 ].x, part.y + blocks[ 0 ].y ];
	const moved = ( [ d, c ] ) => c.y - d.y - blocks[ 1 ].y + blocks[ 0 ].y;
	const size = ( p ) => p.w * p.h;
	const holds = ( p ) => p.x <= left && p.y <= top && p.x + p.w >= left + part.w && p.y + p.h >= top + part.h && size( p ) > size( part );
	const [ around ] = pairs.filter( ( [ d ] ) => holds( d ) ).sort( ( [ a ], [ b ] ) => size( a ) - size( b ) );
	const row = words.filter( ( [ d ] ) => d.y < top + part.h && top < d.y + d.h ).map( moved );
	const places = others.filter( ( c ) => c.kind === part.kind ).map( ( c ) => centre( { ...c, ...c.box } ) ).map( ( c ) => ( { x: c.x - blocks[ 1 ].x, y: c.y - blocks[ 1 ].y } ) );
	const miss = ( by ) => Math.min( ...places.map( ( c ) => Math.hypot( c.x - centre( part ).x, c.y - centre( part ).y - by ) ) );
	return row.reduce( ( best, by ) => ( miss( by ) < miss( best ) ? by : best ), around ? moved( around ) : 0 );
};

const unpaired = ( lists, pairs ) => lists.map( ( list, side ) => list.filter( ( p ) => ! pairs.some( ( pair ) => p === pair[ side ] ) ) );

// The parts of each side that answer `key` alike, paired in page order where both sides have as many (every card's Black). `uneven` says
// what an uneven count is paired by.
const inOrder = ( [ draft, clone ], key, uneven = () => [] ) => [ ...new Set( draft.map( key ) ) ].flatMap( ( k ) => {
	const [ x, y ] = [ draft, clone ].map( ( list ) => list.filter( ( p ) => k === key( p ) ) );
	return x.length === y.length ? x.map( ( p, i ) => [ p, y[ i ] ] ) : uneven( x, y );
} );

// A typed field with a hint or a label asks for something; with neither, its cue is its type alone (apply-space.mjs spaceRead).
const asks = ( part ) => 'field' === part.kind && part.cue && ! part.cue.startsWith( 'type=' );

export function partners( draft, clone, blocks ) {
	// Typed fields are first paired by what they ask for, shown or not: one side may write it inside the box and the other over it.
	const asked = inOrder( [ draft, clone ].map( ( list ) => list.filter( asks ) ), ( p ) => p.cue.toLowerCase() );
	const open = unpaired( [ draft, clone ], asked );
	const worded = open.map( ( list ) => list.filter( ( p ) => ! mute( p ) ) );
	const words = pairWords( ...worded ).pairs.filter( ( [ d ] ) => 'words' === d.kind );
	const drift = driftAt( words );
	// An icon read by its drawing (apply-ink.mjs) stands where its box does.
	const placed = ( a, b, from = [], by = drift ) => pairPlaces( ...[ a, b ].map( ( list, side ) => list.map( ( p ) => {
		const q = { ...p, ...p.box, of: p };
		return { ...q, x: q.x - ( from[ side ]?.x ?? 0 ), y: q.y - ( from[ side ]?.y ?? 0 ) };
	} ) ), by ).pairs.map( ( pair ) => pair.map( ( p ) => p.of ) );
	// The parts of each side that answer `key` alike, paired by where they stand.
	const alike = ( [ a, b ], key, ...how ) => [ ...new Set( a.map( key ) ) ].flatMap( ( k ) => placed( a.filter( ( p ) => k === key( p ) ), b.filter( ( p ) => k === key( p ) ), ...how ) );
	const here = alike( worded, ( p ) => p.name );
	const said = pairWords( ...unpaired( worded, here ) );
	const wordless = open.map( ( list ) => list.filter( mute ) );
	// A part that carries a name (a swatch's colour) is its namesake's partner, however far the row it sits in has moved.
	// As many of one name on each side are paired in page order; an uneven count is left to place.
	const named = inOrder( wordless.map( ( list ) => list.filter( ( p ) => p.label ) ), ( p ) => `${ p.kind }|${ p.label.toLowerCase() }`, ( x, y ) => placed( x, y ) );
	const shown = [ ...named, ...alike( unpaired( wordless, named ), ( p ) => p.kind ) ];
	const rest = unpaired( wordless, shown );
	// Boxes first, so that a box placed here is the block of what stands in it.
	const known = [ ...asked, ...here, ...said.pairs, ...shown ];
	for ( const kind of blocks ? [ ...new Set( rest[ 0 ].map( ( p ) => p.kind ) ) ].sort( ( a, b ) => ( 'box' === b ) - ( 'box' === a ) ) : [] ) {
		const of = rest.map( ( list ) => list.filter( ( p ) => kind === p.kind ) );
		known.push( ...placed( ...of, blocks, placedBy( words, [ ...known ], of[ 1 ], blocks ) ) );
	}
	const pairs = known;
	const [ left, right ] = unpaired( [ draft, clone ], pairs );
	return { pairs, left, right };
}
