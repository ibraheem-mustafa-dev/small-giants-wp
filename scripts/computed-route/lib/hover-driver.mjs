// What sets off a hover effect (Spec 38A §6.2, Source; Spec 48 FR-48-78): the one reading of what the draft states about
// it, and the one decision of which element's hover the clone listens to and how the block says so. Fill and Apply both
// call it, and lint.mjs::secondHoverDeciders refuses a second copy of either.
import { idOfTpl } from './apply-owned.mjs';

// --- What the draft states ---
// A hover record names an ancestor as its driver in Claude Design's wording (`parent-driven: --ax set by :hover on tpl
// 160`), which intake writes too (parentDrivenDetail). A record a state read made carries `ancestorDriven: { id }`: a
// browser saw an ancestor's hover move the element (lib/fill-state-inherited.mjs).
const NAMED = /set by :hover on tpl (\d+)/g;
const ANCESTOR = /\bparent-driven\b|set by :hover on tpl\b|\bthe parent's style-hover\b/;
const OWN = /style-hover/;
const detailOf = ( record ) => String( record?.trigger?.detail ?? '' );
const NEVER_RUNS = [ 'dead-code', 'no-op' ];

// The trigger detail of a move an ancestor's hover gives an element through the custom properties `vars`.
export const parentDrivenDetail = ( vars, id ) => `parent-driven: ${ vars.map( ( v ) => `${ v } set by :hover on tpl ${ id }` ).join( '; ' ) }`;

// The draft ids a record names as the elements whose hover drives it.
export const namedDrivers = ( record ) => [ ...new Set( [ ...detailOf( record ).matchAll( NAMED ) ].map( ( m ) => Number( m[ 1 ] ) ) ) ];
export const drivenBy = ( record, id ) => namedDrivers( record ).includes( Number( id ) );
export const isAncestorDriven = ( record ) => ANCESTOR.test( detailOf( record ) ) || Boolean( record?.ancestorDriven );
// A `style-hover` on the element itself.
export const isOwnStyleHover = ( record ) => OWN.test( detailOf( record ) ) && ! isAncestorDriven( record );

// What one element's hover records (and animation effects) state together: { ancestor: whether an ancestor's hover drives
// it, ids: the driver ids they name, seen: whether a browser read saw it }.
export function statedDrivers( records ) {
	const from = ( records || [] ).filter( ( r ) => r && ( 'hover' === r.trigger?.type || r.ancestorDriven ) && ! NEVER_RUNS.includes( r.status ) && isAncestorDriven( r ) );
	const ids = from.flatMap( ( r ) => [ ...namedDrivers( r ), ...( r.ancestorDriven?.id ? [ Number( r.ancestorDriven.id ) ] : [] ) ] );
	return { ancestor: from.length > 0, ids: [ ...new Set( ids ) ], seen: from.some( ( r ) => r.ancestorDriven ) };
}

// --- How the block says it ---
// Whether a block is a hover group, as the renderer decides it (includes/motion/class-sgs-motion-renderer.php::render).
export const isHoverGroup = ( attrs ) => Boolean( attrs?.sgsBlockLink || attrs?.sgsBlockLinkSource || attrs?.sgsBlockLinkAuto || attrs?.hoverAsCard );

// A hover layer listening to `source`; none given is the element's own hover, the schema's default.
export function withHoverSource( layer, source ) {
	const { source: _held, ...rest } = layer;
	return source ? { ...rest, source } : rest;
}

// The decision for one element. stated: statedDrivers(). chain: [ the block that draws the element, the block round it,
// ... ], each { block, attrs, draws( draftId ) }. part: the motion target ('root', or a part of the block). isItemHost:
// the block draws repeated items (supports.sgs.animationItems). canHoverAsCard( block ): it can be made a hover group.
// Returns { source: null (the element's own hover) | 'root' | 'group' | 'item', host: the chain entry whose hover group
// it listens to, makeCard: the host still needs `hoverAsCard`, unplaced: an ancestor drives it and no block can say so,
// why }.
export function hoverDriver( { stated, chain, part = 'root', isItemHost = false, canHoverAsCard = () => false } ) {
	if ( ! stated?.ancestor ) {
		return { source: null, why: 'the element\'s own hover' };
	}
	const drives = ( n ) => stated.ids.some( ( id ) => n.draws( id ) );
	const [ me, ...ups ] = chain;
	if ( me && drives( me ) ) {
		// A part of a block that draws repeated items follows the item, not the whole block.
		if ( isItemHost && 'root' !== part ) {
			return { source: 'item', why: 'an item the block draws' };
		}
		return { source: 'root' === part ? null : 'root', why: 'the block\'s own hover' };
	}
	const none = ( why ) => ( { source: null, unplaced: true, why } );
	const group = ( host ) => {
		const nearer = [ me, ...ups.slice( 0, ups.indexOf( host ) ) ].find( ( n ) => isHoverGroup( n.attrs ) );
		if ( nearer ) {
			return none( `${ nearer.block } between the element and its driver is a hover group, so it would answer that one` );
		}
		if ( isHoverGroup( host.attrs ) ) {
			return { source: 'group', host, why: 'its row or card' };
		}
		return canHoverAsCard( host.block ) ? { source: 'group', host, makeCard: true, why: 'its row or card' } : none( `the ${ host.block } that draws the driver cannot be a hover group` );
	};
	const drawn = ups.find( drives );
	if ( drawn ) {
		return group( drawn );
	}
	if ( isItemHost ) {
		return { source: 'item', why: 'an item the block draws' };
	}
	// No block draws the named driver. A browser that saw an ancestor move the element, or a record that names no id, takes
	// the nearest box round it that is or can be a hover group.
	if ( stated.seen || ! stated.ids.length ) {
		const box = ups.find( ( n ) => isHoverGroup( n.attrs ) || canHoverAsCard( n.block ) );
		return box ? group( box ) : none( 'the block declares no item host and no block round the element can be a hover group' );
	}
	return none( `the block declares no item host and no block round the element draws the driver (tpl ${ stated.ids.join( ', ' ) })` );
}

// --- The chains Fill and Apply hold ---
// The part of an instance key before `<tpl>#<copy>`: the component instance it is in.
const instanceOf = ( tpl ) => String( tpl ?? '' ).replace( /\d+#\d+$/, '' );

// Apply's chain, from the saved blocks (`parent`: scripts/local-wp/read-block-attrs.php): the target's block and the blocks
// round it, each drawing its pairs' draft elements and the ids they own, in the target's own component instance.
export function savedChain( { ref, tpl, pairs, blocks } ) {
	const chain = [];
	for ( let at = ref; at && blocks?.[ at ] && chain.length < 50; at = blocks[ at ].parent ) {
		const ids = new Set( ( pairs || [] ).filter( ( p ) => p.ref === at && instanceOf( p.tpl ) === instanceOf( tpl ) ).flatMap( ( p ) => [ idOfTpl( p.tpl ), ...( p.owns || [] ).map( Number ) ] ) );
		chain.push( { ref: at, block: blocks[ at ].block, attrs: blocks[ at ].attrs, draws: ( id ) => ids.has( Number( id ) ) } );
	}
	return chain;
}

// Fill's chain, from the skeleton's nodes (lib/fill-skeleton.mjs::skeletonNodes) and the tree being written. keysOf( node ):
// the template keys of the draft elements the node is read from; keyFor( id ): the template key of a driver id in the
// element's own component.
export function treeChain( { node, nodes, flat, keysOf, keyFor } ) {
	const chain = [];
	for ( let n = node; n; n = nodes[ n.parent ] ) {
		const keys = new Set( keysOf( n ) );
		chain.push( { index: n.index, block: n.name, attrs: flat[ n.index ].attributes, draws: ( id ) => keys.has( keyFor( id ) ) } );
	}
	return chain;
}
