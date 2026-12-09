// A product's pick group (Spec 48 FR-48-92, Spec 27 FR-27-PS1): a choice the shopper picks several options of (a
// multi-choice: its state starts as an array, lib/catalogue-options.mjs::keyOptions) is an attribute that creates no
// variations, with the flags the buy box's Pick a set mode reads (`_sgs_attribute_flags`), read from the draft code alone:
//   - least, most and overflow: the tests on the list's length in the functions whose `setState` writes the key
//     (lib/choice-flow-limit.mjs::pickRule): `if ( a.length > 1 ) a = a.filter( … )` gives least 1,
//     `a.push( f ); if ( a.length > 3 ) a.shift()` most 3 and overflow `replace`, a test that refuses the add `refuse`; with
//     no test on the most, every option may be picked and a pick past it is refused;
//   - startWith: the option the key's first value starts with (`flav: [ 'strawberry' ]`);
//   - share: `equal` when the code splits the pack between the picks, the pack's own key divided by the number picked
//     (`Math.floor( S.size / fl.length )`, the list counted being read from the key), else `none`.
// The plugin keeps most between SGS_PICKS_MOST_MIN and SGS_PICKS_MOST_MAX (includes/configurator-picks/functions.php):
// a rule that allows one pick is no pick group, and a most above the cap is held at the cap with a note.
import { isFn, propName, resolveName } from './intake-ast.mjs';
import { pickRule } from './choice-flow-limit.mjs';
import { stateKey, written } from './catalogue-options.mjs';

export const MOST_MIN = 2;
export const MOST_MAX = 12;

const parentOf = ( src, n ) => src.idx.parent.get( n );
const inside = ( src, node ) => src.idx.all.filter( ( n ) => n.start >= node.start && n.end <= node.end );

// The functions holding a `setState` that writes `key`.
function writersOf( src, key ) {
	const out = new Set();
	for ( const n of src.idx.all ) {
		if ( 'CallExpression' !== n.type || 'setState' !== propName( n.callee ) ) {
			continue;
		}
		const obj = written( n );
		if ( ! ( 'ObjectExpression' === obj?.type && obj.properties.some( ( p ) => 'ObjectProperty' === p.type && ! p.computed && ( p.key.name ?? p.key.value ) === key ) ) ) {
			continue;
		}
		let up = parentOf( src, n );
		while ( up && ! isFn( up ) ) {
			up = parentOf( src, up );
		}
		up && out.add( up );
	}
	return [ ...out ];
}

// Whether `node` counts the picks of `key`: `<list>.length` where the list is the key's state read (`S.flav`) or a name
// whose value reads it (`fl = S.flav.map( … )`).
function countsPicks( ctx, src, node, key ) {
	if ( 'length' !== propName( node ) ) {
		return false;
	}
	const list = node.object;
	if ( stateKey( ctx, src, list ) === key ) {
		return true;
	}
	const r = 'Identifier' === list.type ? resolveName( src.idx, list ) : null;
	return Boolean( 'var' === r?.kind && r.init && inside( src, r.init ).some( ( x ) => stateKey( ctx, src, x ) === key ) );
}

// How the pack is shared between the picks of `key`: `equal` when the code divides the pack key by the number picked, else
// `none`.
export function shareOf( ctx, src, key, packKey ) {
	if ( ! packKey ) {
		return 'none';
	}
	const splits = src.idx.all.some( ( n ) => 'BinaryExpression' === n.type && '/' === n.operator && stateKey( ctx, src, n.left ) === packKey && countsPicks( ctx, src, n.right, key ) );
	return splits ? 'equal' : 'none';
}

// The pick group of a multi-choice `choice` ({ key, options, first }), read in `src` (the basket line's draft): { least,
// most, overflow, startWith (the option value the first value starts with, or null), share, notes } or { problem }.
// `packKey`: the state key of the product's pack-size attribute, or null.
export function pickGroupOf( ctx, src, choice, packKey ) {
	const fns = writersOf( src, choice.key );
	if ( ! fns.length ) {
		return { problem: 'no function the code holds writes it' };
	}
	const rule = pickRule( src.idx, fns );
	const count = choice.options.length;
	const notes = [];
	let most = rule.most ?? ( rule.several ? count : 1 );
	if ( most < MOST_MIN ) {
		return { problem: `its handler takes ${ most } pick at a time, which is a single choice, not several` };
	}
	if ( most > MOST_MAX ) {
		notes.push( `the draft lets the shopper pick ${ most }; the buy box holds at most ${ MOST_MAX }` );
		most = MOST_MAX;
	}
	const least = Math.max( 1, Math.min( most, rule.least ?? 1 ) );
	const first = Array.isArray( choice.first ) ? choice.first[ 0 ] : undefined;
	const start = choice.options.find( ( o ) => o.value === first ) ?? null;
	return { least, most, overflow: rule.overflow ?? 'refuse', startWith: start ? start.value : null, share: shareOf( ctx, src, choice.key, packKey ), notes };
}
