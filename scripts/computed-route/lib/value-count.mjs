// How many values a filled page saves, counted apart from the comparison's own reader (lib/fill-diff.mjs): a reader that lost a kind of value would lose it on
// both sides of a change alike, and nothing would differ. tools/value-check.mjs holds each Fill's count against what the reader made of it, and against the
// count of the clone's own last Fill.

// A setting's values: every end point of an object, a list and an empty object one each.
const ends = ( v ) => {
	const inner = v && 'object' === typeof v && ! Array.isArray( v ) ? Object.values( v ) : [];
	return inner.length ? inner.reduce( ( n, x ) => n + ends( x ), 0 ) : 1;
};
// A block's class says nothing when it only marks the draft element the block stands for.
const onlyMarks = ( words ) => 'string' === typeof words && words.split( /\s+/ ).every( ( w ) => ! w || /^cr-ref-.*\d$/.test( w ) );

// tree: filled.tree.json. The settings of every block, and what the tree tells the site build beside them.
export function savedCount( tree ) {
	let n = 0;
	const left = [ ...( Array.isArray( tree ) ? tree : tree?.blocks ?? [] ) ];
	while ( left.length ) {
		const { name, attributes, innerBlocks, ...beside } = left.pop();
		n += Object.keys( beside ).length + Object.entries( attributes ?? {} ).filter( ( [ k, v ] ) => 'className' !== k || ! onlyMarks( v ) ).reduce( ( m, [ , v ] ) => m + ends( v ), 0 );
		left.push( ...( innerBlocks ?? [] ) );
	}
	return n;
}
