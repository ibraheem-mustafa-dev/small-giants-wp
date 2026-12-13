// What a block above a node paints on its text (Spec 48 FR-48-117). A block's stylesheet can restyle the child blocks placed in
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
//
// A part of the child (a list's row) answers the same way for the box spacing a stylesheet above prints on it (sgs/mega-panel's columns
// style pads every `.sgs-icon-list__item`): the look of the block above holds the part's painted padding on the path of the child's root
// followed by the part's own steps, and the child's look alone holds the padding the part has without the block above (R234).
import { sameCanonical } from './css-equivalence/values.mjs';
import { defaultPaint } from './fill-prop.mjs';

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

// The spacing properties a block above can print on a part of the block placed in it, read from the painted values of both looks.
export const PART_PROPS = [ 'padding-top', 'padding-right', 'padding-bottom', 'padding-left' ];

// The steps of a part's path below the child's root element: the part's slot in the child's look alone, after the step that carries the
// block's own wp-block class (the look's own first step is the element the block's fixture drew it in).
function partTail( cal, block, slot ) {
	const own = `wp-block-${ String( block ).replace( '/', '-' ) }`;
	const steps = String( slot ).split( /\s*>\s*/ ).filter( Boolean );
	const at = steps.findIndex( ( _, i ) => ( cal?.pathClasses?.[ steps.slice( 0, i + 1 ).join( ' > ' ) ] || [] ).includes( own ) );
	return steps.slice( at + 1 );
}

// The value the nearest ancestor block's look gives a node, or undefined: `read( cal, entry )` reads one path of that look that holds the
// node's chain of blocks (undefined where the look marks nothing there); the answer is the nearest look whose paths all read one value.
function nearestAgreed( { nodes, rec, calFor, read } ) {
	const below = [ rec.name ];
	for ( let up = rec.parent; null !== up && undefined !== up; up = nodes[ up ].parent ) {
		const above = nodes[ up ].name;
		const cal = calFor( above );
		const chain = [ ...below ].reverse();
		const matching = cal ? indexOf( cal, above ).filter( ( e ) => e.blocks.length === chain.length && e.blocks.every( ( n, i ) => n === chain[ i ] ) ) : [];
		const values = matching.map( ( e ) => read( cal, e ) );
		if ( values.length && values.every( ( v ) => undefined !== v ) && values.every( ( v ) => String( v ).trim() === String( values[ 0 ] ).trim() ) ) {
			return { value: values[ 0 ] };
		}
		below.push( above );
	}
	return undefined;
}

// The value an ancestor block's stylesheet paints on a node's root for a text property at a width, or undefined where it paints
// none, its look has no path of the node's chain, or the paths disagree. nodes: Fill's node records ({ name, parent }); rec: the
// node; calFor( block ): a block's look alone; ownPaint( cal, slot, width, prop, fontPx ): lib/fill-resolve-state.mjs::ownPaint.
// `slot` names a part of the node: the box spacing a block above prints on it (parentPartPaint).
export function parentPresetPaint( { nodes, rec, calFor, ownPaint, prop, width, fontPx, slot = '' } ) {
	if ( '' !== slot ) {
		return parentPartPaint( { nodes, rec, calFor, prop, width, slot } );
	}
	const found = nearestAgreed( { nodes, rec, calFor, read: ( cal, e ) => ownPaint( cal, e.path, width, prop, fontPx ) } );
	// A property the child's own stylesheet declares is the child's own look, whatever the parent paints beside it: the preset is
	// the sole painter only where the block alone declares nothing.
	return found && undefined === ownPaint( calFor( rec.name ), '', width, prop, fontPx ) ? found.value : undefined;
}

// The value an ancestor block's stylesheet paints on a part of a node for a spacing property at a width, or undefined where the property
// is no spacing one, no look above holds the part on a path of the node's chain, the painted value is the one the block alone paints
// there, or the paths disagree. The nearest ancestor with such a path answers. `slot`: the part's path in the node block's own look.
export function parentPartPaint( { nodes, rec, calFor, prop, width, slot } ) {
	if ( ! PART_PROPS.includes( prop ) ) {
		return undefined;
	}
	const alone = calFor( rec.name );
	const tail = partTail( alone, rec.name, slot ).join( ' > ' );
	const was = defaultPaint( alone, slot, width, prop );
	if ( ! tail || undefined === was ) {
		return undefined;
	}
	const at = String( 1920 === width ? 1440 : width );
	const found = nearestAgreed( { nodes, rec, calFor, read: ( cal, e ) => cal.elements?.[ `${ e.path } > ${ tail }` ]?.[ at ]?.[ prop ] } );
	return found && ! sameCanonical( prop, found.value, was ) ? found.value : undefined;
}
