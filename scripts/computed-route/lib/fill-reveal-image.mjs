// The picture a card's cursor-field image reveal draws (Spec 48 FR-48-6, `rules.cursorRevealLayer`). The skeleton absorbs the
// reveal's layer into the card and names the layer's picture element on the card node (`draftSlots[ REVEAL_IMAGE_SLOT ]`,
// lib/skeleton-propose.mjs); Fill reads it as a target of its own. This pass, made on the draft reads before Fill resolves anything
// (fill.mjs, beside foldHostWrappers), takes that read off the node: the address the draft paints in the picture (an uploaded file, or
// a stock preview the draft sets at run time) is held per node, and the card's cursor-field effect writes the attachment the media map
// holds for it (lib/fill-behaviour.mjs::applyBehaviours, `revealImage`). Mutates `reads` and the records' targets.
import { REVEAL_IMAGE_SLOT } from './fill-skeleton.mjs';
import { resolveMedia } from './fill-media.mjs';

// The address the picture is drawn from at one width: the first media the element shows (the picture an <image-slot> draws in its
// shadow root counts), '' when it shows none.
const drawnSrc = ( snap ) => ( snap && ! snap.missing ? ( snap.media || [] ).find( ( x ) => x.src )?.src ?? '' : '' );

// Returns { images: Map<node index, { src: string } | { empty: true, placeholder }>, lines }.
export function takeRevealImages( reads, nodes ) {
	const images = new Map();
	const lines = [];
	for ( const rec of nodes ) {
		const t = rec.targets.find( ( x ) => REVEAL_IMAGE_SLOT === x.slot );
		if ( ! t ) {
			continue;
		}
		const widths = Object.keys( reads?.widths || {} ).sort( ( a, b ) => b - a );
		const src = widths.map( ( w ) => drawnSrc( reads.widths[ w ]?.[ t.id ] ) ).find( Boolean ) ?? '';
		const placeholder = widths.map( ( w ) => reads.widths[ w ]?.[ t.id ]?.emptyPictures?.[ 0 ]?.placeholder ).find( Boolean ) ?? null;
		images.set( rec.index, src ? { src } : { empty: true, placeholder } );
		lines.push( `node ${ rec.index }: the reveal's picture is ${ src ? src : 'drawn with no address (an image placeholder the client fills later)' }` );
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			reads.widths[ w ] && delete reads.widths[ w ][ t.id ];
			reads.declared?.[ w ] && delete reads.declared[ w ][ t.id ];
		}
		reads.sweep && delete reads.sweep[ t.id ];
		rec.targets = rec.targets.filter( ( x ) => x !== t );
	}
	return { images, lines };
}

// What the card's cursor-field effect writes for its picture: { id } the attachment the media map holds for it, or { reason } the
// named row when it cannot be written. read: one entry of takeRevealImages().images (undefined when the node reads none).
// media: { map, site, origin }.
export function revealImageFor( read, media ) {
	if ( ! read ) {
		return null;
	}
	if ( read.empty ) {
		return { reason: `the draft draws this picture with no address${ read.placeholder ? ` (placeholder "${ read.placeholder }")` : '' }: an image placeholder the client fills later, so there is no attachment to write; the cursor field's Image setting takes it` };
	}
	const got = resolveMedia( read.src, media );
	return got.hit ? { id: got.hit.id } : { reason: got.reason };
}
