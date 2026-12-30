// A picture the draft paints as a box's own background (`<div style="background-image:url(x.jpg); background-size:cover">`,
// a card photo drawn with CSS), copied by a block that draws its picture as a replaced element (an <img> part). The media
// writer already takes the box's picture as the block's Source (lib/fill-read-collect.mjs reads it as the element's own
// image); this pass makes the picture's look reach the settings of the part that draws it.
//   - The part: the one element of the block's calibrated default paint that is a replaced picture (`_tag` img) and that a
//     calibrated setting paints object-fit on (the part a fit setting holds). A block with none gains nothing.
//   - A part paired with its own box: a part target whose draft element paints a picture as its own background (a photo
//     drawn as a `<div>` inside the card) is read there the same way, so the part takes the box's background-size as its
//     object-fit and never the box's own object-fit (`fill`, which stretches the block's photo).
//   - The read: a node whose draft element is read at its root only, and paints exactly one url() picture there, gains a
//     target at that part reading the same element, with the picture's fit and position as object-fit and object-position:
//     background-size cover and contain are those fits, `100% 100%` is fill and `auto` is none; background-position is the
//     same place (both properties place the picture in its box by the same rules).
//   - The background longhands that describe the picture (its image, size, position, and its repeat when the picture covers
//     the box) leave the root's read: the block draws the picture at the part, so no background setting answers them.
//   - A size no fit draws: a picture drawn at a width (`background-size: 62%`, `100px auto`), once, centred across, in a box with no
//     padding of its own, is the picture contained inside side padding that leaves exactly that width (`pictureSize`): the part reads
//     object-fit contain and padding-left and padding-right of half of what the box holds beyond the picture, and the root's read
//     loses the size and the repeat. Contain fits inside the padded box at its width, so the picture is as wide as the draft's wherever
//     its height fits the box (a picture taller than the box at that width is cropped by a background, shrunk by contain).
//   - Any other size (two lengths, a repeated or off-centre picture, one wider than its box) and the repeat beside it stay in the
//     root's read, so they are reported as before; the part's read carries no background longhand.
//   - The box's own object-fit and an `auto` aspect-ratio are no look of the picture (a box that is no replaced element draws
//     nothing with object-fit, and its auto ratio means "sized by its box", where a picture's means "its file's"): the part's
//     read drops them, so a size no fit draws writes no fit and the picture keeps the block's ratio.
// Never a block name or a slot name: the part comes from the calibration. Mutates reads.widths, reads.declared and the nodes'
// targets in place; returns one entry per node changed ({ index, slot, fits: { width: object-fit }, sizes?: { width: side padding in px } }).
import { READ_WIDTHS } from './fill-read.mjs';
import { paintedProps } from './css-families.mjs';

export const SINGLE_URL = /^url\(\s*(["']?)([^"')]+)\1\s*\)$/;
const PICTURE_TAGS = new Set( [ 'img' ] );
const PADDING = [ 'padding-top', 'padding-right', 'padding-bottom', 'padding-left' ];
const BG_LOOK = [ 'background-image', 'background-size', 'background-position-x', 'background-position-y', 'background-position' ];

// The object-fit that draws a picture the way a background-size does, or null when no fit does.
export function fitOfBackgroundSize( size ) {
	const v = String( size ?? '' ).trim().toLowerCase().replace( /\s+/g, ' ' );
	if ( 'cover' === v || 'contain' === v ) {
		return v;
	}
	if ( '100% 100%' === v ) {
		return 'fill';
	}
	return 'auto' === v || 'auto auto' === v ? 'none' : null;
}

// The picture's own drawn width read from a background (`background-size: 62%` or `100px auto`: one width, a height of auto), as the
// contain fit and side padding that draw it the same way, or null: { fit: 'contain', padX } with padX in px. The picture must sit once
// (no-repeat), centred across (an x of 50%), in a box that pads nothing itself (the part copies the root's padding), and be narrower than
// the box (a wider one is cropped by a background and cannot be padded). The box is the exact border box the read holds (snap.rect.w).
export function pictureSize( snap ) {
	const t = String( snap?.styles?.[ 'background-size' ] ?? '' ).trim().toLowerCase().split( /\s+/ );
	const m = /^(\d*\.?\d+)(%|px)$/.exec( t[ 0 ] );
	const boxW = snap?.rect?.w;
	if ( ! m || t.length > 2 || ( 2 === t.length && 'auto' !== t[ 1 ] ) || ! ( boxW > 0 ) ) {
		return null;
	}
	const drawn = '%' === m[ 2 ] ? ( parseFloat( m[ 1 ] ) / 100 ) * boxW : parseFloat( m[ 1 ] );
	const still = 'no-repeat' === String( snap.styles[ 'background-repeat' ] ?? '' ).trim() && '50%' === String( snap.styles[ 'background-position-x' ] ?? '' ).trim();
	const padded = PADDING.some( ( p ) => 0 !== parseFloat( snap.styles[ p ] ?? 0 ) );
	return still && ! padded && drawn > 0 && drawn < boxW ? { fit: 'contain', padX: +( ( boxW - drawn ) / 2 ).toFixed( 2 ) } : null;
}

const tagOf = ( cal, slot ) => Object.values( cal?.elements?.[ slot ] || {} ).find( ( v ) => v?._tag )?._tag ?? null;

// The block's one replaced-picture part that a calibrated resting setting paints object-fit on, or null.
export function picturePart( cal ) {
	const fitSlots = new Set( Object.values( cal?.settings || {} ).filter( ( s ) => paintedProps( s ).includes( 'object-fit' ) && ! s.state ).flatMap( ( s ) => s.slots || [ s.slot ] ) );
	const parts = [ ...fitSlots ].filter( ( slot ) => '' !== slot && PICTURE_TAGS.has( tagOf( cal, slot ) ) );
	return 1 === parts.length ? parts[ 0 ] : null;
}

// Whether a read paints one picture as its own background: one url() background layer, and that address is the one picture
// the read lists (lib/fill-read-collect.mjs lists a background as the element's picture only for a wordless, childless box).
export function paintsOwnPicture( snap ) {
	const m = SINGLE_URL.exec( String( snap?.styles?.[ 'background-image' ] ?? '' ).trim() );
	const media = snap?.media || [];
	return !! ( m && ! snap.missing && 1 === media.length && media[ 0 ].src === m[ 2 ] );
}

// The part's read of the same element: the root's read with the picture's look as object-fit and object-position.
function asPicture( snap, fit, size ) {
	const styles = { ...snap.styles };
	[ ...BG_LOOK, 'background-repeat' ].forEach( ( p ) => delete styles[ p ] );
	const x = snap.styles[ 'background-position-x' ];
	const y = snap.styles[ 'background-position-y' ];
	fit ? ( styles[ 'object-fit' ] = fit ) : delete styles[ 'object-fit' ];
	undefined !== x && undefined !== y && ( styles[ 'object-position' ] = `${ x } ${ y }` );
	/^auto$/i.test( String( styles[ 'aspect-ratio' ] ?? '' ).trim() ) && delete styles[ 'aspect-ratio' ];
	size && ( styles[ 'padding-left' ] = styles[ 'padding-right' ] = `${ size.padX }px` );
	return { ...snap, styles };
}

// The root's read once the part holds the picture: the background longhands the part's settings answer are gone.
function withoutPicture( styles, fit, sized ) {
	const out = { ...styles };
	[ 'background-image', 'background-position-x', 'background-position-y', 'background-position' ].forEach( ( p ) => delete out[ p ] );
	if ( fit ) {
		delete out[ 'background-size' ];
		( 'cover' === fit || 'fill' === fit || sized ) && delete out[ 'background-repeat' ];
	}
	return out;
}

// The same, for the author-declared longhands of one read (lib/fill-declared.mjs), when the draft declared any.
function declaredAs( declared, fit, own, sized ) {
	if ( ! declared ) {
		return declared;
	}
	if ( own ) {
		return withoutPicture( declared, fit, sized );
	}
	const out = { ...declared };
	[ ...BG_LOOK, 'background-repeat' ].forEach( ( p ) => delete out[ p ] );
	fit && undefined !== declared[ 'background-size' ] && ( out[ 'object-fit' ] = fit );
	undefined !== declared[ 'background-position-x' ] && undefined !== declared[ 'background-position-y' ] && ( out[ 'object-position' ] = `${ declared[ 'background-position-x' ] } ${ declared[ 'background-position-y' ] }` );
	return out;
}

// A part target on its own draft box that paints the picture: its read, and what the draft declared, become the picture's
// look. Returns the entry pictureBoxReads reports, or null.
function partBoxRead( reads, rec, target ) {
	const widths = READ_WIDTHS.filter( ( w ) => paintsOwnPicture( reads.widths?.[ w ]?.[ target.id ] ) );
	const fits = {};
	const sizes = {};
	for ( const w of widths ) {
		const snap = reads.widths[ w ][ target.id ];
		const size = pictureSize( snap );
		const fit = size ? size.fit : fitOfBackgroundSize( snap.styles[ 'background-size' ] );
		fits[ w ] = fit;
		size && ( sizes[ w ] = size.padX );
		reads.widths[ w ][ target.id ] = asPicture( snap, fit, size );
		const declared = reads.declared?.[ w ]?.[ target.id ];
		declared && ( reads.declared[ w ][ target.id ] = declaredAs( declared, fit, false, !! size ) );
	}
	if ( ! widths.length ) {
		return null;
	}
	const entry = { index: rec.index, slot: target.slot, fits };
	return Object.keys( sizes ).length ? { ...entry, sizes } : entry;
}

/**
 * @param {Object}   reads  lib/fill-read.mjs::readDraft's result ({ widths, declared }).
 * @param {Object[]} nodes  lib/fill-skeleton.mjs::skeletonNodes.
 * @param {Function} calFor ( block ) => the block's calibration with its default paint's `elements`.
 * @return {Object[]} { index, slot, fits } per node given the part's read.
 */
export function pictureBoxReads( reads, nodes, calFor ) {
	const changed = [];
	for ( const rec of nodes ) {
		const root = rec.targets.find( ( t ) => '' === t.slot );
		if ( ! root ) {
			continue;
		}
		const cal = calFor( rec.name );
		const slot = picturePart( cal );
		// Parts the skeleton paired with boxes of their own; a part on the root's own element is the root's picture, read below.
		for ( const t of rec.targets ) {
			const own = '' !== t.slot && ! t.derived && PICTURE_TAGS.has( tagOf( cal, t.slot ) ) && JSON.stringify( t.finder ) !== JSON.stringify( root.finder );
			const entry = own ? partBoxRead( reads, rec, t ) : null;
			entry && changed.push( entry );
		}
		// A target already at the part stands unless it is the derived graphic target (lib/part-derive.mjs: a search inside the node's
		// element for a drawing) and it stands for nothing: it sits on the root's own element, or the draft draws no picture element
		// inside the box at any width it is read at (its read is missing there). A draft box that paints its picture as a background
		// has that element as the root, and its picture read replaces the derived one.
		const held = rec.targets.find( ( t ) => t.slot === slot );
		const emptyGraphic = ( t ) => 'graphic' === t.derived && ( JSON.stringify( t.finder ) === JSON.stringify( root.finder ) || READ_WIDTHS.every( ( w ) => true === reads.widths?.[ w ]?.[ t.id ]?.missing ) );
		if ( null === slot || ( held && ! emptyGraphic( held ) ) ) {
			continue;
		}
		const widths = READ_WIDTHS.filter( ( w ) => paintsOwnPicture( reads.widths?.[ w ]?.[ root.id ] ) );
		if ( ! widths.length ) {
			continue;
		}
		const id = `${ rec.index }:${ slot }`;
		const fits = {};
		const sizes = {};
		for ( const w of READ_WIDTHS ) {
			const snap = reads.widths?.[ w ]?.[ root.id ];
			if ( ! snap ) {
				continue;
			}
			if ( ! widths.includes( w ) ) {
				reads.widths[ w ][ id ] = snap.missing ? { missing: true } : snap;
				continue;
			}
			const size = pictureSize( snap );
			const fit = size ? size.fit : fitOfBackgroundSize( snap.styles[ 'background-size' ] );
			fits[ w ] = fit;
			size && ( sizes[ w ] = size.padX );
			reads.widths[ w ][ id ] = asPicture( snap, fit, size );
			reads.widths[ w ][ root.id ] = { ...snap, styles: withoutPicture( snap.styles, fit, !! size ) };
			const declared = reads.declared?.[ w ]?.[ root.id ];
			if ( declared ) {
				reads.declared[ w ][ id ] = declaredAs( declared, fit, false, !! size );
				reads.declared[ w ][ root.id ] = declaredAs( declared, fit, true, !! size );
			}
		}
		held && rec.targets.splice( rec.targets.indexOf( held ), 1 );
		rec.targets.push( { id, index: rec.index, slot, finder: root.finder, scoped: true, state: null } );
		changed.push( Object.keys( sizes ).length ? { index: rec.index, slot, fits, sizes } : { index: rec.index, slot, fits } );
	}
	return changed;
}
