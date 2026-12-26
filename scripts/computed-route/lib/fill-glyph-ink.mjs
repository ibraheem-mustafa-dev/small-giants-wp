// A glyph is sized by the ink it draws, not by its box. A draft's icon is often an image or a typed character whose drawing fills less
// than its box (a 21px img of a 24-unit mark that spans 2 to 22 draws 17.5px; a typed plus in a 22px font box draws about 13px), while the
// block's own glyph is a drawing that fills a known share of its box, so writing the draft's box into the block's size setting draws the
// glyph too large. The size that draws the same ink is the draft's ink divided by the share the block's glyph fills.
//   - the draft's ink: a typed glyph's canvas ink box (lib/fill-read-collect.mjs::collectMany `glyphInk.text`, px), or an svg asset's
//     (an img of an svg file, or an inline svg: `glyphInk.markup`) share of its viewBox from lib/fill-icon.mjs::svgInkExtent times the
//     size the draft draws that box at (the value being written);
//   - the live glyph's share of its box (lib/apply-chrome-closeicon.mjs::inkShare), for the drawing the block paints in that part:
//     data/glyph-parts.json names it (a registry brand, the Lucide icon one of the block's own settings names, or, for a block whose
//     glyph source is a setting (sgs/icon), the drawing that source setting selects: a registry brand, a Lucide icon or a saved svg).
// One rule for every icon the clone draws: the visible icon is what has to match, so each glyph part is sized by ink, whatever the
// drawing (a brand mark, a Lucide icon, a typed character, an outline the draft's own asset draws).
// The ink is taken as the larger side of the drawing and the glyph as square, so width and height of one size setting get one value
// (a conflict row between them is never made). A part the data does not name, a draft read with no ink, or a share that cannot be read
// leaves the box value as it was.
import fs from 'node:fs';
import { brandBySlug } from './brand-registry.mjs';
import { inkShare, lucideSvg } from './apply-chrome-closeicon.mjs';
import { svgInkExtent, drawsOwnGround } from './fill-icon.mjs';
import { paintedProps } from './css-families.mjs';
import { LOOSE } from './resolve.mjs';

// The setting of an icon, or of the row holding it, that says whether brand colours apply (blocks/icon/render.php).
const COLOUR_MODE = 'colourMode';
const PARTS = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;

// The svg a block's part paints (data/glyph-parts.json), or null where the part is not a named glyph part. `slot` is the calibrated slot
// (its last step names the part); `attributes` the node's saved settings; `glyph` whether the skeleton read the draft's own glyph at the
// slot (the target's `glyph`).
export function liveGlyphSvg( { block, slot, attributes = {}, glyph = false } ) {
	const entry = partEntry( block, slot );
	if ( ! entry || ( 'glyph' === entry.whenRead && ! glyph ) ) {
		return null;
	}
	if ( entry.brand ) {
		return brandBySlug( entry.brand )?.glyph?.svg ?? null;
	}
	if ( entry.icon ) {
		return selectedGlyphSvg( entry.icon, attributes );
	}
	return entry.lucide ? lucideSvg( attributes[ entry.lucide.attr ] || entry.lucide.default ) : null;
}

// The data/glyph-parts.json entry of the part a calibrated slot names (its last class step; a trailing `svg` or `img` step is the drawing
// inside the part, `.sgs-icon__glyph > svg`), or undefined.
function partEntry( block, slot ) {
	const steps = String( slot ?? '' ).split( /\s*>\s*|\s+/ ).filter( Boolean );
	while ( steps.length > 1 && /^(?:svg|img)$/i.test( steps.at( -1 ) ) ) {
		steps.pop();
	}
	return PARTS[ block ]?.[ steps.pop()?.replace( /^\./, '' ) ];
}

// The svg a block draws when one of its settings picks the glyph's source (data/glyph-parts.json `icon`: `source` names the setting that
// holds the source, `sourceDefault` the one it takes when unset, and `brand`, `lucide` and `custom` the settings that hold each source's
// glyph; a block with no `source` setting (sgs/button) draws the saved svg where it has one, else its Lucide icon). A source that draws
// no svg (an emoji, a dashicon font glyph), or a glyph the plugin does not ship, is null: the box stands.
function selectedGlyphSvg( icon, attributes ) {
	// A typed character is text, not a drawing: no ink is sized from it (lib/fill-typed-glyph.mjs sizes it as letters).
	if ( icon.character && attributes[ icon.character ] ) {
		return null;
	}
	const savedSvg = icon.custom && /<svg\b/i.test( String( attributes[ icon.custom ] ?? '' ) );
	const source = icon.source ? attributes[ icon.source ] || icon.sourceDefault : savedSvg ? 'custom' : 'lucide';
	if ( 'brand' === source && icon.brand ) {
		// The block draws the registry's own mark (its fixed-colour `glyphBrand` in every colour mode but `theme`, where the brand has one),
		// else the Lucide icon the registry names for the brand, else its own Lucide icon.
		const brand = brandBySlug( String( attributes[ icon.brand ] ?? '' ).toLowerCase().replace( /[^a-z0-9-]/g, '' ) );
		const glyph = 'theme' !== attributes[ COLOUR_MODE ] && brand?.glyphBrand?.svg ? brand.glyphBrand : brand?.glyph;
		return String( glyph?.svg ?? '' ).startsWith( '<svg ' ) ? glyph.svg : lucideSvg( glyph?.lucide || attributes[ icon.lucide ] || icon.lucideDefault );
	}
	if ( 'lucide' === source && icon.lucide ) {
		return lucideSvg( attributes[ icon.lucide ] || icon.lucideDefault || '' );
	}
	const saved = 'custom' === source && icon.custom ? String( attributes[ icon.custom ] ?? '' ) : '';
	return /<svg\b/i.test( saved ) ? saved : null;
}

// The share of its viewBox a draft svg's ink fills (the larger side of its drawing over the larger side of the viewBox), or null.
export function draftInkShare( markup ) {
	const ink = svgInkExtent( markup );
	return ink ? Math.max( ink.w, ink.h ) / Math.max( ink.box[ 2 ], ink.box[ 3 ] ) : null;
}

const HALF = ( v ) => Math.round( v * 2 ) / 2;

// The size that draws a draft glyph's ink, for one width: `read` the draft's glyphInk, `box` its box in px (or null), `live` the share the
// block's own glyph fills of its box. Returns { size, ink, share } or { held } (why the box stands, as the note's reason) or null where there is no ink
// to size by.
function judge( read, box, live, tiled ) {
	// An icon that draws its own tile (a visible background or border on the glyph element, or a mark whose own shapes include a filled
	// disc across the whole viewBox) is sized by its box: the tile is part of what is seen, so its ink is not its size. A typed glyph
	// whose tile is another part of the block (`tiled`: a plus typed straight into its circle, where the block sizes the circle apart)
	// is only the glyph, so it is sized by ink.
	if ( read.boxed && ! ( tiled && read.text ) ) {
		return { held: 'the draft glyph element paints a background or border of its own' };
	}
	if ( read.markup && drawsOwnGround( read.markup ) ) {
		return { held: 'the draft svg draws its own filled ground across its whole viewBox' };
	}
	const share = read.markup ? draftInkShare( read.markup ) : null;
	if ( read.markup && ! ( share > 0 ) ) {
		return { held: 'the ink of the draft svg could not be read (a transform, a use, or a stroke width that is not a number or px)' };
	}
	if ( share > 1 ) {
		return { held: `the draft svg draws ${ Math.round( share * 1000 ) / 10 }% of its viewBox, which is more than a glyph fills` };
	}
	const ink = read.text ? Math.max( read.text.w, read.text.h ) : share > 0 && box ? share * box : null;
	return ink > 0 ? { size: HALF( ink / live ), ink, share } : null;
}

// The size that draws the ink of one read glyph in a block's part: { size, ink, share }, { held } or null (judge, above).
export function sizeOfInk( { block, slot, attributes, read, box } ) {
	const svg = read && ( read.markup || read.text ) ? liveGlyphSvg( { block, slot, attributes, glyph: true } ) : null;
	const live = svg ? inkShare( svg ) : null;
	return live > 0 ? judge( read, box, live, true ) : null;
}

// The size per width that draws the live glyph's ink as large as the draft's. `draft`: width -> the value being written for `prop` (a px
// length: the size the draft draws its glyph's box at); `snaps`: width -> the draft read (its `glyphInk`). Returns { draft, notes }: the
// draft with the widths this sizes replaced, and one note naming each (the box value it replaced, the shares). `tiled`: the draft
// element is also read as another part of the block that has a size of its own (tileIsOwnPart).
// The attributes a glyph is drawn from, with the parent's colour mode where the node sets none of its own (an icon on `inherit` takes
// its row's), for a node list `nodes` (each with its `children` indexes) and their attributes `flat`.
export function drawnAttributes( nodes, flat, index ) {
	const own = flat?.[ index ]?.attributes;
	if ( own?.[ COLOUR_MODE ] && 'inherit' !== own[ COLOUR_MODE ] ) {
		return own;
	}
	const parent = nodes?.find( ( r ) => r.children?.includes( index ) );
	const inherited = parent ? flat[ parent.index ]?.attributes?.[ COLOUR_MODE ] : undefined;
	return inherited ? { ...own, [ COLOUR_MODE ]: inherited } : own;
}

export function sizeByInk( { block, slot, attributes, glyph = false, tiled = false, prop, draft, snaps } ) {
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
		const read = snaps?.[ w ]?.glyphInk;
		if ( ! read || ( ! read.markup && ! read.text ) ) {
			continue;
		}
		// The box in px: the declared px length, or, for rem, em, % and the like, the box the page rendered at this width.
		const declared = /^(\d+(?:\.\d+)?)px$/.exec( String( value ).trim() )?.[ 1 ];
		const rendered = snaps?.[ w ]?.rect?.[ 'height' === prop ? 'h' : 'w' ];
		const box = declared ? Number( declared ) : Number.isFinite( rendered ) && rendered > 0 ? rendered : null;
		const j = judge( read, box, live, tiled );
		if ( j?.held ) {
			out.notes.push( `at ${ w }: the box ${ value } stands: ${ j.held }` );
			continue;
		}
		if ( ! j ) {
			continue;
		}
		// A draft box the page rendered (not a px length) that the ink already fills keeps the length the draft declared.
		if ( `${ j.size }px` !== String( value ).trim() && ! ( ! declared && box && Math.abs( j.size - box ) < 0.25 ) ) {
			sized[ w ] = `${ j.size }px`;
			out.notes.push( `at ${ w }: the draft glyph draws ${ Math.round( j.ink * 100 ) / 100 }px of ink${ read.text ? '' : ` (${ Math.round( j.share * 1000 ) / 10 }% of its ${ value } box${ declared ? '' : `, ${ box }px as drawn` }` }) so the block's glyph (${ Math.round( live * 1000 ) / 10 }% of its box) is ${ j.size }px` );
		}
	}
	out.draft = sized;
	return out;
}

// Whether the element read for a glyph part is also read as another part of the block that a width setting of its own sizes (an
// accordion's toggle: one draft element is the circle and the plus, and the block sizes the circle and the icon apart). `targets`: the
// node's targets; `target` the glyph's; `cal` the block's calibration.
export function tileIsOwnPart( { targets = [], target, cal } ) {
	const own = JSON.stringify( target.finder ?? null );
	const twins = 'null' === own ? [] : targets.filter( ( t ) => t !== target && '' !== ( t.slot ?? '' ) && t.slot !== target.slot && JSON.stringify( t.finder ?? null ) === own ).map( ( t ) => LOOSE( t.slot ) );
	return twins.length > 0 && Object.values( cal?.settings || {} ).some( ( s ) => ! s.state && paintedProps( s ).includes( 'width' ) && ( s.slots?.length ? s.slots : [ s.slot ] ).some( ( p ) => 'string' === typeof p && twins.includes( LOOSE( p ) ) ) );
}

// ---- The space the ink sizing takes from the box ----
// The block's glyph is sized by ink, so it fills its box where the draft's box held ink and air: a 21px draft box of 17.5px ink becomes a 17.5px
// glyph, and the button is 3.5px narrower. The draft centres its ink in its box, so the lost space is (box - size)/2 on each side of the glyph:
// on the side of the button the glyph sits at (that side's padding), and on the side towards the label (the gap between them); an icon on its
// own gets it on all four paddings. The same on the height where the glyph sets the button's height. A glyph part carries `inset` in
// data/glyph-parts.json where its block holds the glyph between the padding and the gap of one element (`inset.slot`, the calibrated slot of that
// element); the padding and gap props there take the lost space.

// The glyph target and the element that holds it, for a node whose block lists an `inset`: { glyph, holder, live } or null.
function insetTargets( { block, attributes, targets } ) {
	for ( const t of targets ?? [] ) {
		const entry = partEntry( block, t.slot );
		const live = entry?.inset ? inkShare( liveGlyphSvg( { block, slot: t.slot, attributes, glyph: !! t.glyph } ) ?? '' ) : null;
		const holder = entry?.inset ? targets.find( ( h ) => h.slot === entry.inset.slot ) : null;
		if ( live > 0 && holder ) {
			return { glyph: t, holder, live };
		}
	}
	return null;
}

const SIDE = /^padding-(top|right|bottom|left)$/;
const GAPS = [ 'gap', 'row-gap', 'column-gap' ];
const px = ( v ) => ( /^-?\d*\.?\d+px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : NaN );
const round2 = ( v ) => Math.round( v * 100 ) / 100;

// The padding or gap value of the element that holds the glyph, with the space ink sizing took from the glyph's box added back. `reads`: the
// draft read per width (`reads.widths[ w ][ target id ]`), `target` the element being resolved, `prop` the property, `draft` width -> value
// (a px length). Returns { draft, notes } with the widths changed replaced; unchanged where the block lists no inset, the property is not one
// the space lands on, the glyph was held by its box, or the draft's box was no larger than the glyph the block draws.
export function insetByInk( { block, attributes, targets, target, prop, draft, reads } ) {
	const out = { draft, notes: [] };
	const side = SIDE.exec( prop )?.[ 1 ];
	if ( ! side && ! GAPS.includes( prop ) ) {
		return out;
	}
	const found = insetTargets( { block, attributes, targets } );
	if ( ! found || found.holder.id !== target.id ) {
		return out;
	}
	const next = { ...draft };
	for ( const [ w, value ] of Object.entries( draft ) ) {
		const root = reads.widths?.[ w ]?.[ target.id ];
		const g = reads.widths?.[ w ]?.[ found.glyph.id ];
		const read = g?.glyphInk;
		const held = px( value );
		if ( ! root || ! g || ! read || ! ( held >= 0 ) || ! ( root.rect?.w > 0 ) || ! ( g.rect?.w > 0 ) ) {
			continue;
		}
		const j = judge( read, g.rect.w, found.live );
		const lost = j?.size > 0 ? g.rect.w - j.size : 0;
		if ( ! ( lost > 0.25 ) ) {
			continue;
		}
		// What else the element holds: nothing (an icon on its own), or a label and a gap on one side of the glyph.
		const pad = ( k ) => px( root.styles?.[ `padding-${ k }` ] ) || 0;
		const wide = root.rect.w - pad( 'left' ) - pad( 'right' ) - g.rect.w;
		const iconOnly = wide <= 1;
		const outer = g.rect.x + g.rect.w / 2 < root.rect.x + root.rect.w / 2 ? 'left' : 'right';
		const tall = root.rect.h - pad( 'top' ) - pad( 'bottom' ) - g.rect.h <= 1;
		const lostH = g.rect.h - j.size;
		const give = side
			? ( 'top' === side || 'bottom' === side ? ( tall && lostH > 0.25 ? lostH / 2 : 0 ) : iconOnly || side === outer ? lost / 2 : 0 )
			: iconOnly ? 0 : lost / 2;
		if ( give > 0 ) {
			next[ w ] = `${ round2( held + give ) }px`;
			out.notes.push( `at ${ w }: ${ prop } ${ value } becomes ${ next[ w ] }: the ${ g.rect.w }px glyph box is drawn ${ j.size }px by ink, and the space goes to the ${ side ? 'padding' : 'gap' }` );
		}
	}
	out.draft = next;
	return out;
}
