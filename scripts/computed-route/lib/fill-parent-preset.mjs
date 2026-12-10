// What a block above a node paints on its text (Spec 48 FR-48-116). A block's stylesheet can restyle the child blocks placed in
// it: sgs/mega-panel's columns style prints an eyebrow preset (uppercase, mono, tracked, muted) on every sgs/heading directly inside
// a mega group (includes/mega-panel-eyebrow-css.php), at a specificity between the heading's unset look and its own setting. Fill
// judged a heading's draft value against the heading's own look, so a draft `text-transform: none` equal to that look was left
// unwritten and the preset showed.
//
// The site look of the block above renders the nodes below it as its stylesheet paints them, and marks as `_own:<property>` each
// property a stylesheet declares on an element (lib/fill-resolve-state.mjs::ownPaint). A node whose chain of blocks below an
// ancestor is the chain of blocks on a path of that ancestor's look reads the preset there: the value that path's element declares
// where the same block alone does not declare it. The nearest ancestor with a look path of that chain answers; paths that disagree
// answer nothing. The path's last element is the child's own root, and the child's own look declares nothing of the property.
const BLOCK_CLASS = /^wp-block-([a-z0-9]+)-([a-z0-9-]+)$/;

// The blocks along a look path, outermost first: the block named by the wp-block-<namespace>-<name> class of each element of the
// path (an element that is no block's root, such as a block's own part, adds none). `above`: the block whose look it is, whose own
// root class is skipped. `classes`: the look's pathClasses.
export function pathBlocks( classes, path, above ) {
	const own = `wp-block-${ String( above ).replace( '/', '-' ) }`;
	const steps = String( path ).split( /\s*>\s*/ ).filter( Boolean );
	return steps.flatMap( ( _, i ) => {
		const m = ( classes?.[ steps.slice( 0, i + 1 ).join( ' > ' ) ] || [] ).filter( ( c ) => c !== own ).map( ( c ) => BLOCK_CLASS.exec( c ) ).find( Boolean );
		return m ? [ `${ m[ 1 ] }/${ m[ 2 ] }` ] : [];
	} );
}

// Each look path with its blocks, once per look (a look holds hundreds of paths and Fill asks for every node, property and width).
const INDEX = new WeakMap();
function indexOf( cal, above ) {
	if ( ! INDEX.has( cal ) ) {
		const own = `wp-block-${ String( above ).replace( '/', '-' ) }`;
		// Only an element that is a child block's own root answers for that block's root: a part inside it is another element.
		const atRoot = ( path ) => ( cal.pathClasses?.[ path ] || [] ).some( ( c ) => c !== own && BLOCK_CLASS.test( c ) );
		INDEX.set( cal, Object.keys( cal.elements || {} ).filter( ( p ) => '' !== p && ! p.includes( '::' ) && atRoot( p ) ).map( ( path ) => ( { path, blocks: pathBlocks( cal.pathClasses, path, above ) } ) ) );
	}
	return INDEX.get( cal );
}

// The value an ancestor block's stylesheet paints on a node's root for a text property at a width, or undefined where it paints
// none, its look has no path of the node's chain, or the paths disagree. nodes: Fill's node records ({ name, parent }); rec: the
// node; calFor( block ): a block's look alone; ownPaint( cal, slot, width, prop, fontPx ): lib/fill-resolve-state.mjs::ownPaint.
export function parentPresetPaint( { nodes, rec, calFor, ownPaint, prop, width, fontPx } ) {
	const below = [ rec.name ];
	for ( let up = rec.parent; null !== up && undefined !== up; up = nodes[ up ].parent ) {
		const above = nodes[ up ].name;
		const cal = calFor( above );
		const chain = [ ...below ].reverse();
		const matching = cal ? indexOf( cal, above ).filter( ( e ) => e.blocks.length === chain.length && e.blocks.every( ( n, i ) => n === chain[ i ] ) ) : [];
		const values = matching.map( ( e ) => ownPaint( cal, e.path, width, prop, fontPx ) );
		if ( values.length && values.every( ( v ) => undefined !== v ) && values.every( ( v ) => String( v ).trim() === String( values[ 0 ] ).trim() ) ) {
			// A property the child's own stylesheet declares is the child's own look, whatever the parent paints beside it: the preset is
			// the sole painter only where the block alone declares nothing.
			return undefined !== ownPaint( calFor( rec.name ), '', width, prop, fontPx ) ? undefined : values[ 0 ];
		}
		below.push( above );
	}
	return undefined;
}
