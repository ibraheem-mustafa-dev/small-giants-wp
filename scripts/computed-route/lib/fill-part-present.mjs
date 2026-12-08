// Whether the part a calibrated slot names is in a node (Spec 48 FR-48-81). A slot path can run through a child block the
// block's own render does not draw: the mega panel's group tile, `.sgs-mega-panel__content > .sgs-mega-group`, exists only
// where the panel holds an `sgs/mega-group`. A setting at such a slot paints nothing on a node without that child, so a look
// the block would change there needs no hold. The child blocks a block accepts are the framework DB's
// (`block_composition.accepts_allowed_blocks`); a block a render draws for itself (a composite block's container) is not one.
const SEGMENT = /\.sgs-([a-z0-9-]+?)(?=__|--|[^a-z0-9-]|$)/g;
const ACCEPTS = new WeakMap();

// The child blocks a block accepts, read once per DB and block.
function acceptedChildren( db, block ) {
	ACCEPTS.has( db ) || ACCEPTS.set( db, new Map() );
	const byBlock = ACCEPTS.get( db );
	if ( ! byBlock.has( block ) ) {
		const row = db.prepare( 'SELECT accepts_allowed_blocks FROM block_composition WHERE block_slug = ?' ).get( block );
		byBlock.set( block, new Set( JSON.parse( row?.accepts_allowed_blocks || '[]' ) || [] ) );
	}
	return byBlock.get( block );
}

const holds = ( node, name ) => ( node?.innerBlocks || [] ).some( ( c ) => c.name === name || holds( c, name ) );

// path: a calibrated element path; block: the node's block name; node: the tree node (its innerBlocks); db: the framework
// DB. False where a step of the path is another block's class (its root, an element or a modifier), that block is one the
// node's block accepts as a child, and the node holds none at any depth.
export function partPresent( { path, block, node, db } ) {
	const accepted = acceptedChildren( db, block );
	return [ ...String( path ?? '' ).matchAll( SEGMENT ) ].map( ( [ , name ] ) => `sgs/${ name }` ).every( ( other ) => other === block || ! accepted.has( other ) || holds( node, other ) );
}
