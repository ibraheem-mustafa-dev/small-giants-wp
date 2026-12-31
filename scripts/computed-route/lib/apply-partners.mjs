// Which part of the draft each part of the clone is, for Apply's last pass (apply-space.mjs, apply-looks.mjs, apply-ink.mjs). Parts that
// say the same and stand in the same place are partners; then the rest of the worded parts, by their words. A part with no words has
// only its place to tell it from its neighbours: it is paired with the part of its kind standing there, or has no partner. "There" is
// among the words round it and, for one those do not place, under its own block's top left corner (`blocks`: each side's block); last,
// exactly as far from any one of those words as the draft's stands from it.
import { driftAt, pairPlaces, pairWords } from '../../parity/lib/visitor-diff.mjs';

// An icon, an empty box, a dot, a drop-down or a field with no placeholder: its name is its kind alone (apply-space.mjs spaceRead).
const mute = ( part ) => /^[a-z]+:$/.test( part.name );

const centre = ( p ) => ( { x: p.x + p.w / 2, y: p.y + p.h / 2 } );

// Content of another height can stand between a part and its nearest word, or that word can be in a bar fixed to the window, so its
// shift is not the part's. A part still unpaired is the clone's of its kind that stands, within 8px and at its size, where one of the
// words within 200px of the draft's puts it: the closest fit first.
function byAnyWord( draft, clone, words ) {
	const fits = [];
	draft.forEach( ( part ) => {
		const d = { ...part, ...part.box };
		const at = centre( d );
		const shifts = words.map( ( [ w, v ] ) => ( { far: Math.abs( centre( w ).y - at.y ) + Math.abs( centre( w ).x - at.x ) * 0.3, by: v.y - w.y } ) ).filter( ( s ) => s.far < 200 );
		clone.filter( ( c ) => c.kind === part.kind ).forEach( ( other ) => {
			const c = { ...other, ...other.box };
			if ( Math.abs( d.w - c.w ) > 8 || Math.abs( d.h - c.h ) > 8 || Math.abs( at.x - centre( c ).x ) > 8 ) {
				return;
			}
			const off = Math.min( ...shifts.map( ( s ) => Math.abs( at.y + s.by - centre( c ).y ) ) );
			if ( off <= 8 ) {
				fits.push( [ off + Math.abs( at.x - centre( c ).x ), part, other ] );
			}
		} );
	} );
	const taken = new Set();
	return fits.sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).filter( ( [ , d, c ] ) => ! taken.has( d ) && ! taken.has( c ) && taken.add( d ).add( c ) ).map( ( [ , d, c ] ) => [ d, c ] );
}

export function partners( draft, clone, blocks ) {
	const worded = [ draft, clone ].map( ( list ) => list.filter( ( p ) => ! mute( p ) ) );
	const words = pairWords( ...worded ).pairs.filter( ( [ d ] ) => 'words' === d.kind );
	const drift = driftAt( words );
	// An icon read by its drawing (apply-ink.mjs) stands where its box does.
	const placed = ( a, b, from = [], by = drift ) => pairPlaces( ...[ a, b ].map( ( list, side ) => list.map( ( p ) => {
		const q = { ...p, ...p.box, of: p };
		return { ...q, x: q.x - ( from[ side ]?.x ?? 0 ), y: q.y - ( from[ side ]?.y ?? 0 ) };
	} ) ), by ).pairs.map( ( pair ) => pair.map( ( p ) => p.of ) );
	// The parts of each side that answer `key` alike, paired by where they stand.
	const alike = ( [ a, b ], key, ...how ) => [ ...new Set( a.map( key ) ) ].flatMap( ( k ) => placed( a.filter( ( p ) => k === key( p ) ), b.filter( ( p ) => k === key( p ) ), ...how ) );
	const unpaired = ( lists, pairs ) => lists.map( ( list, side ) => list.filter( ( p ) => ! pairs.some( ( pair ) => p === pair[ side ] ) ) );
	const here = alike( worded, ( p ) => p.name );
	const said = pairWords( ...unpaired( worded, here ) );
	const wordless = [ draft, clone ].map( ( list ) => list.filter( mute ) );
	const shown = alike( wordless, ( p ) => p.kind );
	const held = blocks ? alike( unpaired( wordless, shown ), ( p ) => p.kind, blocks, () => 0 ) : [];
	const round = byAnyWord( ...unpaired( unpaired( wordless, shown ), held ), words );
	const pairs = [ ...here, ...said.pairs, ...shown, ...held, ...round ];
	const [ left, right ] = unpaired( [ draft, clone ], pairs );
	return { pairs, left, right };
}
