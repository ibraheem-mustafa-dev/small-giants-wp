// A glyph is sized by the ink it draws, not by its box. A draft's icon is often an image or a typed character whose drawing fills less
// than its box (a 21px img of a 24-unit mark that spans 2 to 22 draws 17.5px; a typed plus in a 22px font box draws about 13px), while the
// block's own glyph is a drawing that fills a known share of its box, so writing the draft's box into the block's size setting draws the
// glyph too large. The size that draws the same ink is the draft's ink divided by the share the block's glyph fills.
//   - the draft's ink: a typed glyph's canvas ink box (lib/fill-read-collect.mjs::collectMany `glyphInk.text`, px), or an svg asset's
//     (an img of an svg file, or an inline svg: `glyphInk.markup`) share of its viewBox from lib/fill-icon.mjs::svgInkExtent times the
//     size the draft draws that box at (the value being written);
//   - the live glyph's share of its box (lib/apply-chrome-closeicon.mjs::inkShare), for the drawing the block paints in that part:
//     data/glyph-parts.json names it (a registry brand, or the Lucide icon one of the block's own settings names).
// The ink is taken as the larger side of the drawing and the glyph as square, so width and height of one size setting get one value
// (a conflict row between them is never made). A part the data does not name, a draft read with no ink, or a share that cannot be read
// leaves the box value as it was.
import fs from 'node:fs';
import { brandBySlug } from './brand-registry.mjs';
import { inkShare, lucideSvg } from './apply-chrome-closeicon.mjs';
import { svgInkExtent } from './fill-icon.mjs';

const PARTS = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;

// The svg a block's part paints (data/glyph-parts.json), or null where the part is not a named glyph part. `slot` is the calibrated slot
// (its last step names the part); `attributes` the node's saved settings; `glyph` whether the skeleton read the draft's own glyph at the
// slot (the target's `glyph`).
export function liveGlyphSvg( { block, slot, attributes = {}, glyph = false } ) {
	const part = String( slot ?? '' ).split( /\s*>\s*|\s+/ ).filter( Boolean ).pop()?.replace( /^\./, '' );
	const entry = PARTS[ block ]?.[ part ];
	if ( ! entry || ( 'glyph' === entry.whenRead && ! glyph ) ) {
		return null;
	}
	if ( entry.brand ) {
		return brandBySlug( entry.brand )?.glyph?.svg ?? null;
	}
	return entry.lucide ? lucideSvg( attributes[ entry.lucide.attr ] || entry.lucide.default ) : null;
}

// The share of its viewBox a draft svg's ink fills (the larger side of its drawing over the larger side of the viewBox), or null.
export function draftInkShare( markup ) {
	const ink = svgInkExtent( markup );
	return ink ? Math.max( ink.w, ink.h ) / Math.max( ink.box[ 2 ], ink.box[ 3 ] ) : null;
}

const HALF = ( v ) => Math.round( v * 2 ) / 2;

// The size per width that draws the live glyph's ink as large as the draft's. `draft`: width -> the value being written for `prop` (a px
// length: the size the draft draws its glyph's box at); `snaps`: width -> the draft read (its `glyphInk`). Returns { draft, notes }: the
// draft with the widths this sizes replaced, and one note naming each (the box value it replaced, the shares).
export function sizeByInk( { block, slot, attributes, glyph = false, prop, draft, snaps } ) {
	const out = { draft, notes: [] };
	if ( ! [ 'width', 'height' ].includes( prop ) ) {
		return out;
	}
	const svg = liveGlyphSvg( { block, slot, attributes, glyph } );
	const live = svg ? inkShare( svg ) : null;
	if ( ! ( live > 0 ) ) {
		return out;
	}
	const sized = { ...draft };
	for ( const [ w, value ] of Object.entries( draft ) ) {
		const px = /^(\d+(?:\.\d+)?)px$/.exec( String( value ).trim() )?.[ 1 ];
		const read = snaps?.[ w ]?.glyphInk;
		const share = read?.markup ? draftInkShare( read.markup ) : null;
		const ink = read?.text ? Math.max( read.text.w, read.text.h ) : share > 0 && px ? share * Number( px ) : null;
		if ( ! ( ink > 0 ) ) {
			continue;
		}
		const size = HALF( ink / live );
		if ( `${ size }px` !== String( value ).trim() ) {
			sized[ w ] = `${ size }px`;
			out.notes.push( `at ${ w }: the draft glyph draws ${ Math.round( ink * 100 ) / 100 }px of ink${ read.text ? '' : ` (${ Math.round( share * 1000 ) / 10 }% of its ${ value } box)` }; the block's own glyph fills ${ Math.round( live * 1000 ) / 10 }% of its size, so ${ size }px` );
		}
	}
	out.draft = sized;
	return out;
}
