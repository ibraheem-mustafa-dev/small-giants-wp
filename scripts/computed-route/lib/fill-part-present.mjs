// Whether the part a calibrated slot names is in a node (Spec 48 FR-48-81). A slot path can run through a child block the
// block's own render does not draw: the mega panel's group tile, `.sgs-mega-panel__content > .sgs-mega-group`, exists only
// where the panel holds an `sgs/mega-group`. A setting at such a slot paints nothing on a node without that child, so a look
// the block would change there needs no hold. The child blocks a block accepts are the framework DB's
// (`block_composition.accepts_allowed_blocks`); a block a render draws for itself (a composite block's container) is not one.
import { LOOSE } from './slot-key.mjs';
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

// A link step (`a`) inside a words attribute's element, behind inline or paragraph wrappers only, is drawn only where those
// words hold a link. cal.text is calibration's { attr: { path } } of the block's words attributes. True for any other path.
const WRAPPERS = /^(?:p|span|strong|em|b|i|li|ul|ol)$/;
function linkInWords( path, node, cal ) {
	const split = ( p ) => LOOSE( p ).split( /\s*>\s*|\s+/ ).filter( Boolean );
	const steps = split( path );
	if ( ! /^a(?:::?(?:before|after))?$/.test( steps.pop() ?? '' ) ) {
		return true;
	}
	const attrs = Object.entries( cal?.text || {} ).filter( ( [ , t ] ) => {
		const words = split( t?.path );
		return words.every( ( s, i ) => steps[ i ] === s ) && steps.slice( words.length ).every( ( s ) => WRAPPERS.test( s.replace( /:.*$/, '' ) ) );
	} ).map( ( [ attr ] ) => attr );
	return ! attrs.length || attrs.some( ( attr ) => /<a[\s>]/.test( String( node?.attributes?.[ attr ] ?? '' ) ) );
}

// path: a calibrated element path; block: the node's block name; node: the tree node (its innerBlocks); db: the framework
// DB. False where a step of the path is another block's class (its root, an element or a modifier), that block is one the
// node's block accepts as a child, and the node holds none at any depth.
export function partPresent( { path, block, node, db, cal } ) {
	if ( ! linkInWords( String( path ?? '' ), node, cal ) ) {
		return false;
	}
	const accepted = acceptedChildren( db, block );
	return [ ...String( path ?? '' ).matchAll( SEGMENT ) ].map( ( [ , name ] ) => `sgs/${ name }` ).every( ( other ) => other === block || ! accepted.has( other ) || holds( node, other ) );
}
