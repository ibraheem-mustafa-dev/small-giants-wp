// Which part of the draft each part of the clone is, for Apply's last pass (apply-space.mjs, apply-looks.mjs, apply-ink.mjs). Parts that
// say the same and stand in the same place are partners; then the rest of the worded parts, by their words. A part with no words has
// only its place to tell it from its neighbours: it is paired with the part of its kind standing there, or has no partner. "There" is
// among the words round it and, for one those do not place, under its own block's top left corner (`blocks`: each side's block).
import { driftAt, pairPlaces, pairWords } from '../../parity/lib/visitor-diff.mjs';

// An icon, an empty box, a dot, a drop-down or a field with no placeholder: its name is its kind alone (apply-space.mjs spaceRead).
const mute = ( part ) => /^[a-z]+:$/.test( part.name );

export function partners( draft, clone, blocks ) {
	const worded = [ draft, clone ].map( ( list ) => list.filter( ( p ) => ! mute( p ) ) );
	const drift = driftAt( pairWords( ...worded ).pairs.filter( ( [ d ] ) => 'words' === d.kind ) );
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
	const pairs = [ ...here, ...said.pairs, ...shown, ...held ];
	const [ left, right ] = unpaired( [ draft, clone ], pairs );
	return { pairs, left, right };
}
