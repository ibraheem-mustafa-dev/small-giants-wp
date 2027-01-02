// Which motion target (the block's root or a part its motion_targets name) each draft animate call belongs to. A call
// on the paired element itself is the root's. A call that lands on a descendant of a hero belongs to the hero's picture
// parts, by the element the draft moves (heroPicturePart): in a split hero the picture itself is `split-image` where the
// block offers that part, else `split-media`, the image element (`.sgs-hero__media .sgs-media-el`); the frame round it is
// the `media` column (`.sgs-hero__media`), whose loops stay on `split-media`, where the block's parallax and float settings
// sit. A hero that is not a split has the single `media` part. The part names come from the framework DB
// (lib/motion-db.mjs::targetsOf). Fill places a picture slot's entrance with the same picker (placeLayers).
import { endless } from './apply-motion-calls.mjs';
import { MEDIA } from './apply-chrome-drawer-look.mjs';
import { staticStyle } from './motion-behaviour-settings.mjs';

const WIDTHS = [ 1440, 768, 375 ];
const empty = () => Object.fromEntries( WIDTHS.map( ( w ) => [ w, { one: [], loops: [], inner: [] } ] ) );

const PICTURE_PARTS = [ 'media', 'split-media', 'split-image' ];
const isSplit = ( block, saved, names ) => block.endsWith( '/hero' ) && 'split' === saved.variant && names.has( 'split-media' );

// Whether the draft element `key` is the picture itself: a picture tag, a box painting a picture of its own, or a box with
// no element inside it. A box holding other elements is a frame. An element the template does not record counts as the picture.
export function movesPicture( template, key ) {
	const e = template?.elements?.[ key ];
	return ! e || MEDIA.test( e.tag ?? '' ) || /url\(/.test( String( staticStyle( e, 'background-image' ) ?? '' ) ) || ! Object.values( template.elements ).some( ( x ) => x.parent === key );
}

// The hero part holding a movement of one draft element, or null where the block has no part for it.
export function heroPicturePart( { names, split, picture, loop = false } ) {
	if ( ! split ) {
		return names.has( 'media' ) ? 'media' : null;
	}
	if ( picture ) {
		return names.has( 'split-image' ) ? 'split-image' : 'split-media';
	}
	return ! loop && names.has( 'media' ) ? 'media' : 'split-media';
}

// A slot's motion layers by the part holding each: [ [ part, layers ] ]. A split hero's picture slot is read from one draft
// element, so its entrance goes to the part that element picks (`picture()`: movesPicture); every other layer, and every
// other slot, stays on the slot's own part.
export function placeLayers( { block, saved, mdb, target, layers, picture } ) {
	const names = new Set( mdb.targetsOf( block ).map( ( t ) => t.target ) );
	const { entrance, ...rest } = layers;
	if ( ! entrance || ! PICTURE_PARTS.includes( target ) || ! isSplit( block, saved, names ) ) {
		return [ [ target, layers ] ];
	}
	const part = heroPicturePart( { names, split: true, picture: picture() } );
	return part === target ? [ [ target, layers ] ] : [ [ part, { entrance } ], [ target, rest ] ];
}

// { part: { calls: { width: { one, loops, inner } }, tpls: Set } } for a target's calls. `picture( tpl )`: movesPicture for
// the element a descendant call is on.
export function splitParts( { block, saved, mdb, calls, picture } ) {
	const names = new Set( mdb.targetsOf( block ).map( ( t ) => t.target ) );
	const parts = { root: { calls, tpls: new Set() } };
	const inner = WIDTHS.flatMap( ( w ) => ( calls[ w ]?.inner || [] ).map( ( c ) => ( { w, c } ) ) ).filter( ( { c } ) => c.tpl );
	if ( ! inner.length || ! PICTURE_PARTS.some( ( n ) => names.has( n ) ) || ! block.endsWith( '/hero' ) ) {
		return parts;
	}
	const split = isSplit( block, saved, names );
	for ( const { w, c } of inner ) {
		const loop = endless( c );
		const name = heroPicturePart( { names, split, picture: split && picture( c.tpl ), loop } );
		if ( ! name ) {
			continue;
		}
		parts[ name ] ??= { calls: empty(), tpls: new Set(), ...( 'media' === name && split ? { entranceOnly: true } : {} ) };
		parts[ name ].calls[ w ][ loop ? 'loops' : 'one' ].push( c );
		parts[ name ].tpls.add( c.tpl );
		// The column carries only an entrance: what else the draft's frame declares is read on the image's part too.
		if ( 'media' === name && split ) {
			parts[ 'split-media' ] ??= { calls: empty(), tpls: new Set() };
			parts[ 'split-media' ].tpls.add( c.tpl );
		}
	}
	// A descendant call the root's own list carried is now a part's.
	parts.root = { calls: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { ...( calls[ w ] || { one: [], loops: [] } ), inner: [] } ] ) ), tpls: new Set() };
	return parts;
}
