// A slider's arrows in the section's header row (Spec 48 FR-48-8; the carousel package's `arrowPlacement`, `arrowHeaderGap`,
// `arrowHeaderSpacing` and `arrowHeaderAlign`, Spec 02 "Carousel arrow placement"). A draft that draws the two arrows together above the track (beside the
// section's title, or on their own line once that row wraps) leaves them entirely above the track's box. The block draws them
// beside the track by default, so a draft's header-row arrows are written as `arrowPlacement: header`, and the space between the
// arrows' bottom edge and the track's top edge as `arrowHeaderGap`. Where the row sits along the track is judged at each width:
// the edge the arrows are nearer (or the centre) is `arrowHeaderAlign` for that device, and their distance in from it is the arrow
// button kit's per-device `arrowPosition: relative` with `arrowInsetLeft` or `arrowInsetRight`, on a block that declares them.
//
// What a block's arrows and row are comes from its kit declaration (block.json `supports.sgs.builtinButtons`, the `arrow` entry with the
// `placement` group), never from a class pattern or a per-block list here: the arrows are the entry's `part` and `elements` (less the
// sibling `pause` control), the show attribute that switches them off is `arrowRow.showAttr`, and `arrowRow.host` is the part the block
// prints its row above (the block's own element when it names none: google-reviews prints it above its slider part, below the
// aggregate header). The arrows are the node's targets at those parts' slots (the draft buttons that call the slider's step handlers,
// lib/skeleton-current-slide.mjs::controlSlots); the host is the node's target at the host part's slot, or the node's own element
// (slot ''). The arrows are in the header row at a width when every drawn arrow's bottom edge is at or above the host's top edge and
// they stand together (the space between them no wider than one arrow: the block draws them as one row). Placement is one value for
// every width, so it is written only when every width the arrows are drawn at agrees; the gap is read at the widest width. A slider
// whose arrows sit beside, inside or below the host or apart from each other, one that already holds a placement, one whose arrows are switched off, one whose host part the
// draft read no element for, or a block that prints its row above a part while the draft's arrows sit above the whole block, writes
// nothing (the last two are reported).
//
// The arrows lifted into the block's row leave the box that held them in the draft. Where that box is a flex row of the tree (not
// the slider or one of its wrappers) that shared the arrows' line with other content, its margin on the arrows' side takes the room
// they and their gap had there, so the content keeps its place and the arrows do not land on it (roomLeft). Where the arrows were
// the tallest thing in that row, the row keeps their height as its minimum height.
//
// A device alignment and inset hold over the device's whole width range, which the three device reads do not show: a row that keeps
// its distance from one edge sits elsewhere at another width when that distance is read from the other edge. So the draft is also
// read at each range's narrowest and widest width, and the edge whose distance is the same at both is saved. Where neither is, the
// row drops somewhere inside the range: the width is searched for, the widest width's edge is saved, and the part below it takes its
// own Custom CSS rule up to the width found.
//
// A block whose dots declaration names a row setting (`supports.sgs.carouselDots.rowGapAttr`) prints it as the space between its
// cards and the dots row under them: the draft's distance is written there, less the half of the dot's press box above the dot.
import fs from 'node:fs';
import path from 'node:path';
import { setAttr } from './tree.mjs';
import { TIER_OF } from './fill-held.mjs';
import { lucideNearest } from './fill-icon.mjs';
import { inkShare, lucideSvg } from './apply-chrome-closeicon.mjs';
import { fileURLToPath } from 'node:url';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { pageInputs } from './fill-read-cache.mjs';
import { mediaRule } from './fill-width-gate.mjs';
import { scopedCssPuts } from './scoped-css-puts.mjs';

export const ARROW_PLACEMENT = 'arrowPlacement';
export const ARROW_GAP = 'arrowHeaderGap';
export const ARROW_ALIGN = 'arrowHeaderAlign';
export const ARROW_SPACING = 'arrowHeaderSpacing';
const TIERS = [ 'desktop', 'tablet', 'mobile' ];
// Start and end distances this close are a centred row.
const CENTRE_TOL = 4;
const TOL = 0.5;
// Each device's width range: its narrowest and widest draft width.
const RANGES = { mobile: [ 320, 767 ], tablet: [ 768, 1023 ], desktop: [ 1024, 1440 ] };
const BLOCKS_DIR = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../../plugins/sgs-blocks/src/blocks' );
// The kit's sibling pause control is declared among the arrow entry's `elements` and is not an arrow.
const PAUSE = 'pause';

// The kit's declaration of a block's arrow row, from its parsed block.json: { showAttr, parts, host } or null for a block that offers
// no placement. `parts` are the class elements the arrows are drawn as (`sgs-<block>__<part>`), `host` the part the row is printed
// above (null: the block's own element).
export function arrowRowFacts( json ) {
	const entry = ( json?.supports?.sgs?.builtinButtons || [] ).find( ( b ) => 'arrow' === b.prefix && ( b.groups || [] ).includes( 'placement' ) && b.arrowRow?.showAttr );
	if ( ! entry ) {
		return null;
	}
	return { showAttr: entry.arrowRow.showAttr, parts: [ entry.part, ...( entry.elements || [] ) ].filter( ( p ) => PAUSE !== p ), host: entry.arrowRow.host ?? null };
}

// The kit's declaration of a block's dots row, from its parsed block.json: { prefix, part, gapAttr, showAttr } or null for a block
// that names no setting for the space above the row.
export function dotsRowFacts( json ) {
	const dots = json?.supports?.sgs?.carouselDots;
	return dots?.rowGapAttr ? { prefix: dots.prefix, part: dots.part, gapAttr: dots.rowGapAttr, showAttr: ( dots.showWhen || [] ).find( ( c ) => c.attr )?.attr } : null;
}

let declaredIndex = null;
// The arrow and dots declarations of a block name (read from the block's block.json under the plugin's src/blocks).
function declared( block ) {
	if ( ! declaredIndex ) {
		declaredIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const file = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( file ) ) {
				const json = JSON.parse( fs.readFileSync( file, 'utf8' ) );
				declaredIndex[ json.name ] = { arrows: arrowRowFacts( json ), dots: dotsRowFacts( json ) };
			}
		}
	}
	return declaredIndex[ block ] ?? null;
}

export const declaredArrowRow = ( block ) => declared( block )?.arrows ?? null;
export const declaredDotsRow = ( block ) => declared( block )?.dots ?? null;

// A target's slot names the part when its last step is that part's class element (an arrow's `:nth-of-type` position is allowed).
export const atPart = ( slot, block, part ) => String( slot ?? '' ).split( ' > ' ).pop().replace( /:nth-of-type\(\d+\)$/, '' ) === `.sgs-${ block.replace( /^sgs\//, '' ) }__${ part }`;

const drawn = ( s ) => !! s && ! s.missing && Number( s.rect?.w ) > 0 && Number( s.rect?.h ) > 0;

// The verdict at one width: { above, gap, align, offset } where above says the arrows are in the header row, gap is the track top
// minus the lowest arrow bottom, align is the track edge the row is nearer ('start', 'end' or 'center') and offset its distance in
// from that edge (0 when centred), all px; null when the arrows or the track are not drawn at this width.
export function rowAt( { arrows, track } ) {
	const seen = arrows.filter( drawn );
	if ( ! seen.length || ! drawn( track ) ) {
		return null;
	}
	const bottom = Math.max( ...seen.map( ( s ) => s.rect.y + s.rect.h ) );
	const left = Math.min( ...seen.map( ( s ) => s.rect.x ) );
	const right = Math.max( ...seen.map( ( s ) => s.rect.x + s.rect.w ) );
	const widths = seen.map( ( s ) => s.rect.w );
	const together = right - left <= widths.reduce( ( a, b ) => a + b, 0 ) + Math.max( ...widths ) + TOL;
	const above = bottom <= track.rect.y + TOL && together;
	const fromStart = left - track.rect.x;
	const fromEnd = track.rect.x + track.rect.w - right;
	const align = Math.abs( fromStart - fromEnd ) <= CENTRE_TOL ? 'center' : fromStart < fromEnd ? 'start' : 'end';
	const offset = 'center' === align ? 0 : Math.round( 'start' === align ? fromStart : fromEnd );
	const out = { above, gap: Math.max( 0, Math.round( ( track.rect.y - bottom ) * 100 ) / 100 ), align, offset };
	Object.defineProperty( out, 'from', { value: { start: fromStart, end: fromEnd, center: fromStart - fromEnd } } );
	const [ first, second ] = [ ...seen ].sort( ( a, b ) => a.rect.x - b.rect.x );
	if ( second ) {
		out.spacing = Math.max( 0, Math.round( second.rect.x - first.rect.x - first.rect.w ) );
	}
	return out;
}

// The per-device values that place the header row along the track, from the verdicts at the three device widths: { align, position,
// left, right }, each a tier object holding only what differs from what that device would otherwise get. A wider device's inset is
// inherited, so a device aligned to another edge hands the start inset back as `auto` (a set start inset outranks an end one).
export function rowPlace( verdicts ) {
	const by = Object.fromEntries( verdicts.filter( ( [ w ] ) => TIER_OF[ w ] ).map( ( [ w, v ] ) => [ TIER_OF[ w ], v ] ) );
	const seen = TIERS.filter( ( tier ) => by[ tier ] );
	const out = { align: {}, position: {}, left: {}, right: {} };
	let current = 'end';
	for ( const tier of seen ) {
		if ( by[ tier ].align !== current ) {
			current = out.align[ tier ] = by[ tier ].align;
		}
	}
	if ( ! seen.some( ( tier ) => by[ tier ].offset > 1 ) ) {
		return out;
	}
	out.position.desktop = 'relative';
	for ( const tier of seen ) {
		const { align, offset } = by[ tier ];
		const leftHeld = Object.keys( out.left ).length > 0;
		const rightHeld = Object.keys( out.right ).length > 0;
		if ( 'start' === align ) {
			out.left[ tier ] = `${ offset }px`;
		} else if ( 'end' === align ) {
			out.right[ tier ] = `${ offset }px`;
			leftHeld && ( out.left[ tier ] = 'auto' );
		} else {
			leftHeld && ( out.left[ tier ] = 'auto' );
			rightHeld && ( out.right[ tier ] = 'auto' );
		}
	}
	return out;
}

// The edge a device range keeps, from `at( width )`'s rowAt verdicts: { align, offset, lower: null | { below, align, offset } }, or
// null where the row is not in the header at an end of the range. `lower` is the place under the width `below`, where the row drops.
export async function rangeEdge( [ lo, hi ], at ) {
	const [ low, high ] = [ await at( lo ), await at( hi ) ];
	if ( ! low?.above || ! high?.above ) {
		return null;
	}
	const same = ( edge, v ) => Math.abs( v.from[ edge ] - high.from[ edge ] ) <= CENTRE_TOL;
	const placed = ( align, v ) => ( { align, offset: 'center' === align ? 0 : Math.max( 0, Math.round( v.from[ align ] ) ) } );
	const held = [ high.align, 'start', 'end' ].find( ( edge ) => same( edge, low ) );
	if ( held ) {
		return { ...placed( held, high ), lower: null };
	}
	// `from` holds the widest width's distance, `to` does not: halve the gap until they are neighbours.
	let [ to, from ] = [ lo, hi ];
	while ( from - to > 1 ) {
		const mid = Math.floor( ( from + to ) / 2 );
		const v = await at( mid );
		[ to, from ] = v?.above && same( high.align, v ) ? [ to, mid ] : [ mid, from ];
	}
	return { ...placed( high.align, high ), lower: { below: from, align: low.align, offset: low.offset } };
}

// In the draft page: the boxes of the arrows and the track, as the width reads record them.
function boxesOf( { arrows, track, resolveSrc } ) {
	const resolve = new Function( `return (${ resolveSrc })` )();
	const box = ( finder ) => {
		const r = resolve( finder )?.getBoundingClientRect();
		return r ? { rect: { x: r.x, y: r.y, w: r.width, h: r.height } } : { missing: true };
	};
	return { arrows: arrows.map( box ), track: box( track ) };
}

async function edgesInDraft( read, { arrows, track } ) {
	const { withDraftPage } = await import( './fill-read.mjs' );
	return withDraftPage( read, async ( page ) => {
		const height = page.viewportSize()?.height || 900;
		const at = async ( width ) => {
			await page.setViewportSize( { width, height } );
			await settleAnimations( page, { floor: 300, cap: 3000 } );
			return rowAt( await page.evaluate( boxesOf, { arrows, track, resolveSrc: resolveFinder.toString() } ) );
		};
		const out = {};
		for ( const tier of TIERS ) {
			out[ tier ] = await rangeEdge( RANGES[ tier ], at );
		}
		return out;
	} );
}

// The place below a width inside a device range, as the block's Custom CSS: the row's own three place properties and the arrows' inset.
function lowerRule( { align, offset }, inset ) {
	const row = { start: [ '0', 'auto', 'none' ], center: [ '50%', 'auto', '-50% 0' ], end: [ 'auto', '0', 'none' ] }[ align ];
	const arrows = ! inset ? '' : ` & .sgs-carousel-arrows > button { left: ${ 'start' === align ? `${ offset }px` : 'auto' }; right: ${ 'end' === align ? `${ offset }px` : 'auto' }; }`;
	return `& .sgs-carousel-arrows { inset-inline-start: ${ row[ 0 ] }; inset-inline-end: ${ row[ 1 ] }; translate: ${ row[ 2 ] }; }${ arrows }`;
}

const inside = ( a, box ) => a.x >= box.x - TOL && a.y >= box.y - TOL && a.x + a.w <= box.x + box.w + TOL && a.y + a.h <= box.y + box.h + TOL;
const union = ( rects ) => {
	const x = Math.min( ...rects.map( ( r ) => r.x ) );
	const y = Math.min( ...rects.map( ( r ) => r.y ) );
	return { x, y, w: Math.max( ...rects.map( ( r ) => r.x + r.w ) ) - x, h: Math.max( ...rects.map( ( r ) => r.y + r.h ) ) - y };
};

// The room the lifted arrows leave in the flex row that held them: { holder, side, room: { width: px } } (0 px at a width where they
// had a line to themselves), or null. `holder` is the innermost record whose box holds the arrows at the widest width, outside the
// slider's own branch; `side` the margin side the arrows were on.
export function roomLeft( { rec, nodes, reads, arrows, widths } ) {
	const holds = ( r, index ) => r.index === index || ( r.children || [] ).some( ( i ) => nodes[ i ] && holds( nodes[ i ], index ) );
	const own = ( w, r ) => {
		const t = r.targets.find( ( x ) => ! x.slot );
		const read = t && reads.widths[ w ]?.[ t.id ];
		return drawn( read ) ? read : null;
	};
	const arrowsAt = ( w ) => {
		const rects = arrows.map( ( t ) => reads.widths[ w ]?.[ t.id ] ).filter( drawn ).map( ( s ) => s.rect );
		return rects.length ? union( rects ) : null;
	};
	const first = arrowsAt( widths[ 0 ] );
	const holder = first && nodes
		.filter( ( r ) => ! holds( r, rec.index ) && ! holds( rec, r.index ) && own( widths[ 0 ], r ) && inside( first, own( widths[ 0 ], r ).rect ) )
		.sort( ( a, b ) => own( widths[ 0 ], a ).rect.w * own( widths[ 0 ], a ).rect.h - own( widths[ 0 ], b ).rect.w * own( widths[ 0 ], b ).rect.h )[ 0 ];
	if ( ! holder ) {
		return null;
	}
	const room = {};
	// The height the row needs at a width where the arrows were the tallest thing in it and something else stays.
	const height = {};
	const sides = new Set();
	for ( const w of widths ) {
		const box = own( w, holder );
		const a = arrowsAt( w );
		if ( ! box || ! a || ! /flex$/.test( box.styles?.display ?? '' ) || ! /^row/.test( box.styles?.[ 'flex-direction' ] ?? 'row' ) ) {
			continue;
		}
		const beside = ( holder.children || [] ).map( ( i ) => nodes[ i ] && own( w, nodes[ i ] )?.rect ).filter( ( r ) => r && r.y < a.y + a.h && r.y + r.h > a.y );
		room[ w ] = 0;
		const pad = ( parseFloat( box.styles?.[ 'padding-top' ] ) || 0 ) + ( parseFloat( box.styles?.[ 'padding-bottom' ] ) || 0 );
		beside.length && Math.abs( box.rect.h - a.h - pad ) <= TOL * 2 && ( height[ w ] = Math.round( a.h + pad ) );
		if ( beside.length && beside.every( ( r ) => r.x + r.w <= a.x + TOL ) ) {
			sides.add( 'right' );
			room[ w ] = Math.round( a.x + a.w - Math.max( ...beside.map( ( r ) => r.x + r.w ) ) );
		} else if ( beside.length && beside.every( ( r ) => r.x >= a.x + a.w - TOL ) ) {
			sides.add( 'left' );
			room[ w ] = Math.round( Math.min( ...beside.map( ( r ) => r.x ) ) - a.x );
		}
	}
	return 1 === sides.size ? { holder, side: [ ...sides ][ 0 ], room, height } : null;
}

// The holder's per-device margin on that side: the draft's own margin there plus the room, written only where it differs from the
// wider device's.
function roomWrite( { out, rec, nodes, flat, refOf, reads, arrows, widths, declares } ) {
	const left = roomLeft( { rec, nodes, reads, arrows, widths } );
	if ( ! left ) {
		return;
	}
	const { holder, side, room, height } = left;
	heightWrite( { out, holder, height, flat, refOf, widths, declares } );
	if ( ! declares( holder.name, 'margin' ) ) {
		return;
	}
	const id = holder.targets.find( ( t ) => ! t.slot ).id;
	const value = {};
	let before = null;
	for ( const w of widths.filter( ( x ) => TIER_OF[ x ] && undefined !== room[ x ] ) ) {
		const px = `${ ( parseFloat( reads.widths[ w ][ id ].styles?.[ `margin-${ side }` ] ) || 0 ) + room[ w ] }px`;
		px !== before && ( null !== before || '0px' !== px ) && ( value[ TIER_OF[ w ] ] = { [ side ]: px } );
		before = px;
	}
	if ( ! Object.keys( value ).length ) {
		return;
	}
	const node = flat[ holder.index ];
	const set = setAttr( node, { attr: 'margin', value, merge: 'deep' } );
	out.writes.push( { node: refOf( node ), index: holder.index, block: holder.name, slot: '', prop: `margin-${ side }`, attr: 'margin', before: set.before, after: set.after, widths, how: 'slider-arrow-row', note: `the room the slider's arrows had in this row before they moved to the slider's own row (lib/fill-slider-arrow-row.mjs)` } );
}

// The holder's per-device minimum height, so the row stays as tall as it was with the arrows in it.
function heightWrite( { out, holder, height, flat, refOf, widths, declares } ) {
	const node = flat[ holder.index ];
	const value = tiers( widths, ( w ) => ( height[ w ] ? `${ height[ w ] }px` : null ) );
	if ( ! Object.keys( value ).length || ! declares( holder.name, 'minHeight' ) || undefined !== node.attributes?.minHeight ) {
		return;
	}
	const set = setAttr( node, { attr: 'minHeight', value, merge: 'replace' } );
	out.writes.push( { node: refOf( node ), index: holder.index, block: holder.name, slot: '', prop: 'min-height', attr: 'minHeight', before: set.before, after: set.after, widths, how: 'slider-arrow-row', note: `the height the slider's arrows gave this row before they moved to the slider's own row (lib/fill-slider-arrow-row.mjs)` } );
}

// A tier object from the widths' values (widest first), holding a tier only where its value differs from the wider device's.
function tiers( widths, valueAt ) {
	const out = {};
	let before = null;
	for ( const w of widths.filter( ( x ) => TIER_OF[ x ] ) ) {
		const value = valueAt( w );
		null !== value && value !== before && ( out[ TIER_OF[ w ] ] = value, before = value );
	}
	return out;
}

// The dot's press box where the block saves no size for it (the block's style.css).
const DOT_BOX = 44;

// The bottom padding of the draft's cards row (the block's own element as read) where the dots stand below that row: the space
// measured from the cards to the dots then holds it.
function paddingInGap( row, dot ) {
	return drawn( row ) && row.rect.y + row.rect.h <= dot.rect.y + TOL ? parseFloat( row.styles?.[ 'padding-bottom' ] ) || 0 : 0;
}

// Takes that padding off the block's own bottom padding, which would otherwise hold it a second time under the dots. `held`:
// per width the padding now inside the gap; a width with none measured keeps the wider one's. A tier is written where its
// result differs from what it would inherit.
function takeHeldPadding( { out, node, rec, ref, held, widths } ) {
	const saved = node.attributes?.padding;
	if ( ! saved || ! Object.values( held ).some( Boolean ) ) {
		return;
	}
	const next = structuredClone( saved );
	let [ own, inGap, written ] = [ null, 0, null ];
	for ( const w of widths.filter( ( x ) => TIER_OF[ x ] ) ) {
		const tier = TIER_OF[ w ];
		own = saved[ tier ]?.bottom ?? own;
		inGap = held[ w ] ?? inGap;
		const px = /^(\d*\.?\d+)px$/.exec( String( own ?? '' ) );
		const value = px ? `${ Math.max( 0, Math.round( 100 * ( px[ 1 ] - inGap ) ) / 100 ) }px` : own;
		if ( px && value !== ( written ?? own ) || saved[ tier ]?.bottom !== undefined ) {
			next[ tier ] = { ...( next[ tier ] || {} ), bottom: value };
		}
		written = value;
	}
	if ( JSON.stringify( next ) === JSON.stringify( saved ) ) {
		return;
	}
	const set = setAttr( node, { attr: 'padding', value: next, merge: 'replace' } );
	out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'padding-bottom', attr: 'padding', before: set.before, after: set.after, widths, how: 'slider-arrow-row', standIn: 'padding-bottom', note: 'the cards row\'s bottom padding, now inside the dots gap' } );
}

// The space between the cards and the dots under them, on a block whose dots declaration names the setting that holds it. The
// cards are the block's child records; where the dots stand above a card's foot, or are not drawn, nothing is written. A card's
// foot is its laid-out one (`layoutRect`), not that of a tilted card's drawn box.
function dotsGapWrites( { out, nodes, flat, refOf, reads, declares, defaultOf, dotsRowOf } ) {
	const widths = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const row = declares( rec.name, 'gap' ) ? dotsRowOf( rec.name ) : null;
		if ( ! row || ! declares( rec.name, row.gapAttr ) || false === ( node.attributes?.[ row.showAttr ] ?? defaultOf( rec.name, row.showAttr ) ) ) {
			continue;
		}
		const dots = rec.targets.filter( ( t ) => atPart( String( t.slot ?? '' ).replace( /::(before|after)$/, '' ), rec.name, row.part ) );
		const cards = ( rec.children || [] ).map( ( i ) => nodes[ i ]?.targets.find( ( t ) => ! t.slot ) ).filter( Boolean );
		const root = rec.targets.find( ( t ) => ! t.slot && ! t.state );
		const held = {};
		let box = DOT_BOX;
		const value = tiers( widths, ( w ) => {
			box = parseFloat( node.attributes?.[ `${ row.prefix }ButtonSize` ]?.[ TIER_OF[ w ] ] ) || box;
			const dot = dots.map( ( t ) => reads.widths[ w ]?.[ t.id ] ).find( drawn );
			const feet = cards.map( ( t ) => reads.widths[ w ]?.[ t.id ] ).filter( drawn ).map( ( s ) => ( s.layoutRect ?? s.rect ) ).map( ( r ) => r.y + r.h );
			const space = dot && feet.length ? dot.rect.y - Math.max( ...feet ) : -1;
			if ( space >= 0 ) {
				held[ w ] = paddingInGap( root && reads.widths[ w ]?.[ root.id ], dot );
			}
			return space >= 0 ? `${ Math.max( 0, Math.round( space - Math.max( 0, box - dot.rect.h ) / 2 ) ) }px` : null;
		} );
		if ( ! Object.keys( value ).length ) {
			continue;
		}
		const set = setAttr( node, { attr: row.gapAttr, value, merge: 'replace' } );
		out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'margin-top', attr: row.gapAttr, before: set.before, after: set.after, widths, how: 'slider-arrow-row', standIn: 'margin-top', note: 'the space between the cards and the dots row under them' } );
		declares( rec.name, 'padding' ) && takeHeldPadding( { out, node, rec, ref: refOf( node ), held, widths } );
	}
}

// The arrows row a record's block can put in its header: { kit, arrows, track, where, verdicts } (verdicts: [ width, rowAt ],
// widest first, every one above the track), { note } where the draft draws it there and the block cannot, else null.
function headerRowOf( { rec, node, ref, reads, declares, defaultOf, arrowRowOf } ) {
	const kit = declares( rec.name, ARROW_PLACEMENT ) ? arrowRowOf( rec.name ) : null;
	if ( ! kit || undefined !== node.attributes?.[ ARROW_PLACEMENT ] || false === ( node.attributes?.[ kit.showAttr ] ?? defaultOf( rec.name, kit.showAttr ) ) ) {
		return null;
	}
	const arrows = rec.targets.filter( ( t ) => kit.parts.some( ( part ) => atPart( t.slot, rec.name, part ) ) );
	const root = rec.targets.find( ( t ) => ! t.slot );
	const track = kit.host ? rec.targets.find( ( t ) => atPart( t.slot, rec.name, kit.host ) ) : root;
	if ( ! arrows.length || ! root ) {
		return null;
	}
	if ( ! track ) {
		return { note: `${ ref } ${ rec.name }: the block prints its arrows row above its ${ kit.host } part and the draft read no element for the ${ kit.host } part, so ${ ARROW_PLACEMENT } is not written` };
	}
	const where = kit.host ? `the ${ kit.host } part` : 'the track';
	const verdicts = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a ).map( ( w ) => [ w, rowAt( { arrows: arrows.map( ( t ) => reads.widths[ w ]?.[ t.id ] ), track: reads.widths[ w ]?.[ track.id ] } ) ] ).filter( ( [ , v ] ) => v );
	if ( ! verdicts.length ) {
		return null;
	}
	// A block that prints its row above a part inside it cannot put the row above its own top edge: arrows drawn above the whole block are the draft's own row outside it.
	const outside = kit.host ? verdicts.filter( ( [ w ] ) => { const r = reads.widths[ w ]?.[ root.id ]; return drawn( r ) && arrows.every( ( t ) => { const a = reads.widths[ w ]?.[ t.id ]; return ! drawn( a ) || a.rect.y + a.rect.h <= r.rect.y + TOL; } ); } ) : [];
	if ( outside.length ) {
		return { note: `${ ref } ${ rec.name }: the draft's arrows are above the whole block at ${ outside.map( ( [ w ] ) => w ).join( ', ' ) }, and the block prints its row above its ${ kit.host } part inside it, so ${ ARROW_PLACEMENT } is not written` };
	}
	const beside = verdicts.filter( ( [ , v ] ) => ! v.above );
	if ( beside.length ) {
		return verdicts.some( ( [ , v ] ) => v.above ) ? { note: `${ ref } ${ rec.name }: the draft's arrows are in the header row at ${ verdicts.filter( ( [ , v ] ) => v.above ).map( ( [ w ] ) => w ).join( ', ' ) } but not at ${ beside.map( ( [ w ] ) => w ).join( ', ' ) }, and ${ ARROW_PLACEMENT } is one value for every width, so the arrows stay beside ${ where }` } : null;
	}
	return { kit, arrows, track, where, verdicts };
}

// The edge each device range keeps for each slider whose arrows go in the header row, read from the draft at the ranges' ends:
// { [ record index ]: { desktop, tablet, mobile } } (rangeEdge). `read`: the draft page to drive; `cache`: Fill's read cache.
export async function arrowRowEdges( { nodes, flat, reads, declares, defaultOf = () => undefined, arrowRowOf = declaredArrowRow, read, cache = null, edgesOf = edgesInDraft } ) {
	const out = {};
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const row = headerRowOf( { rec, node, ref: '', reads, declares, defaultOf, arrowRowOf } );
		if ( ! row?.arrows || ! declares( rec.name, ARROW_ALIGN ) || undefined !== node.attributes?.[ ARROW_ALIGN ] ) {
			continue;
		}
		const finders = { arrows: row.arrows.map( ( t ) => t.finder ), track: row.track.finder };
		if ( ! finders.track || finders.arrows.some( ( f ) => ! f ) ) {
			continue;
		}
		const readIt = () => edgesOf( read, finders );
		out[ rec.index ] = cache ? await cache.run( 'slider arrow edges', { inputs: { ...pageInputs( read ), ...finders, ranges: RANGES, read: 1 }, read: readIt } ) : await readIt();
	}
	return out;
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; reads: Fill's draft reads;
// declares( block, attr ): whether the block has that setting; defaultOf( block, attr ): its default or undefined; arrowRowOf( block ):
// the block's kit declaration (arrowRowFacts); dotsRowOf( block ): its dots declaration (dotsRowFacts); edges: what arrowRowEdges read. Returns { writes, notes }.
export function sliderArrowRowWrites( { nodes, flat, refOf, reads, declares, defaultOf = () => undefined, arrowRowOf = declaredArrowRow, dotsRowOf = declaredDotsRow, edges = {} } ) {
	const out = { writes: [], notes: [] };
	dotsGapWrites( { out, nodes, flat, refOf, reads, declares, defaultOf, dotsRowOf } );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const ref = refOf( node );
		const row = headerRowOf( { rec, node, ref, reads, declares, defaultOf, arrowRowOf } );
		row?.note && out.notes.push( row.note );
		if ( ! row?.arrows ) {
			continue;
		}
		const { arrows, where, verdicts } = row;
		const placed = setAttr( node, { attr: ARROW_PLACEMENT, value: 'header', merge: 'replace' } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'position', attr: ARROW_PLACEMENT, before: placed.before, after: placed.after, widths: verdicts.map( ( [ w ] ) => w ), how: 'slider-arrow-row' } );
		const gap = verdicts[ 0 ][ 1 ].gap;
		const value = `${ gap }px`;
		if ( declares( rec.name, ARROW_GAP ) && undefined === node.attributes?.[ ARROW_GAP ] && value !== defaultOf( rec.name, ARROW_GAP ) && gap > 0 ) {
			const set = setAttr( node, { attr: ARROW_GAP, value, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'margin-bottom', attr: ARROW_GAP, before: set.before, after: set.after, widths: [ verdicts[ 0 ][ 0 ] ], how: 'slider-arrow-row' } );
		}
		const spacing = verdicts[ 0 ][ 1 ].spacing;
		if ( spacing > 0 && declares( rec.name, ARROW_SPACING ) && undefined === node.attributes?.[ ARROW_SPACING ] ) {
			const set = setAttr( node, { attr: ARROW_SPACING, value: `${ spacing }px`, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'column-gap', attr: ARROW_SPACING, before: set.before, after: set.after, widths: [ verdicts[ 0 ][ 0 ] ], how: 'slider-arrow-row' } );
		}
		const ranges = edges[ rec.index ] ?? {};
		const place = rowPlace( verdicts.map( ( [ w, v ] ) => {
			const edge = ranges[ TIER_OF[ w ] ];
			return [ w, edge ? { ...v, align: edge.align, offset: edge.offset } : v ];
		} ) );
		// The kit's arrow position also moves a pause button that wears the arrows' look, so a slider that draws one takes no offset.
		const held = node.attributes?.pauseButton || [ 'arrowPosition', 'arrowInsetLeft', 'arrowInsetRight' ].some( ( attr ) => undefined !== node.attributes?.[ attr ] );
		const offsets = held ? [] : [ [ 'arrowPosition', 'position', place.position ], [ 'arrowInsetLeft', 'left', place.left ], [ 'arrowInsetRight', 'right', place.right ] ];
		for ( const [ attr, prop, tiers ] of [ [ ARROW_ALIGN, 'inset-inline-start', place.align ], ...offsets ] ) {
			if ( ! Object.keys( tiers ).length || ! declares( rec.name, attr ) || undefined !== node.attributes?.[ attr ] ) {
				continue;
			}
			const set = setAttr( node, { attr, value: tiers, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop, attr, before: set.before, after: set.after, widths: verdicts.map( ( [ w ] ) => w ), how: 'slider-arrow-row' } );
		}
		const lower = TIERS.filter( ( tier ) => ranges[ tier ]?.lower );
		if ( lower.length && declares( rec.name, 'sgsCustomCss' ) ) {
			const css = lower.map( ( tier ) => mediaRule( [ 'mobile' === tier ? 0 : RANGES[ tier ][ 0 ], ranges[ tier ].lower.below ], lowerRule( ranges[ tier ].lower, ! held && !! place.position.desktop ) ) ).join( ' ' );
			for ( const { attr, value: put, prop } of scopedCssPuts( node, { css, index: rec.index, why: 'slider arrow row', label: 'The arrows row below the width where the draft moves it' } ) ) {
				const set = setAttr( node, { attr, value: put, merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop, attr, before: set.before, after: set.after, widths: lower.map( ( tier ) => RANGES[ tier ][ 0 ] ), how: 'slider-arrow-row' } );
			}
		}
		roomWrite( { out, rec, nodes, flat, refOf, reads, arrows, widths: verdicts.map( ( [ w ] ) => w ), declares } );
		out.notes.push( `${ ref } ${ rec.name }: the draft draws its arrows in the header row, ${ verdicts[ 0 ][ 1 ].gap }px above ${ where } at ${ verdicts[ 0 ][ 0 ] }, so ${ ARROW_PLACEMENT } is header and ${ ARROW_GAP } is ${ value }` );
	}
	return out;
}

// The arrows' drawings. A block that names the Lucide icon of each arrow (`arrowIconPrev`, `arrowIconNext`) takes the icon each
// draft arrow is drawn after (lib/fill-icon.mjs::lucideNearest, by outline where the draft drew it from other commands), read from the
// arrows at the widest width both are drawn. A draft that draws both arrows from one icon and turns one by CSS gives the same name
// twice: a name that points left or right is then written pointing left for the previous arrow and right for the next one. An
// arrow that already holds an icon, or whose drawing is after no Lucide icon (reported), is left as it is. A block that sizes the drawing
// by itself (`arrowIconSize`) takes the width the draft draws it at, per device where it changes.
//
// An arrow the draft types as a character is written as the library's arrow of the same kind (data/skeleton-decisions.json
// `trailingGlyph.glyphs`; a character that points left takes its right-pointing twin's name turned left), sized so its drawn ink
// is as wide as the character's.
const ICONS = [ 'arrowIconPrev', 'arrowIconNext' ];
const SIDEWAYS = /(?<=^|-)(?:left|right)(?=-|$)/g;
const pointing = ( name, side ) => name.replace( SIDEWAYS, side );
const nthOf = ( slot ) => Number( /:nth-of-type\((\d+)\)$/.exec( slot )?.[ 1 ] ?? 0 );
const TYPED = JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).rules.trailingGlyph.glyphs;
// The characters that point left, each with its right-pointing twin.
const LEFTWARD = { '\u2190': '\u2192', '\u2039': '\u203a', '\u00ab': '\u00bb' };
const typedName = ( char ) => ( LEFTWARD[ char ] ? TYPED[ LEFTWARD[ char ] ] && pointing( TYPED[ LEFTWARD[ char ] ], 'left' ) : TYPED[ char ] ) ?? null;

// The names and sizes of two typed arrows, or null where the draft types neither.
function typedArrows( { arrows, reads, widths } ) {
	const typed = ( w, t ) => {
		const s = reads.widths[ w ]?.[ t.id ];
		return drawn( s ) && s.glyphInk?.text && s.words ? { char: s.words, ink: Math.max( s.glyphInk.text.w, s.glyphInk.text.h ) } : null;
	};
	const width = widths.find( ( w ) => arrows.every( ( t ) => typed( w, t ) ) );
	if ( undefined === width ) {
		return null;
	}
	const names = arrows.map( ( t ) => typedName( typed( width, t ).char ) );
	const share = names[ 0 ] && lucideSvg( names[ 0 ] ) ? inkShare( lucideSvg( names[ 0 ] ) ) : null;
	const size = {};
	for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
		const ink = share && typed( w, arrows[ 0 ] )?.ink;
		const px = ink > 0 ? `${ Math.round( ( ink / share ) * 2 ) / 2 }px` : null;
		px && px !== Object.values( size ).at( -1 ) && ( size[ tier ] = px );
	}
	return { width, names, size };
}

export function arrowIconWrites( { nodes, flat, refOf, reads, declares, defaultOf = () => undefined, nameOf = ( markup ) => lucideNearest( markup, 1, undefined, 2 ) } ) {
	const out = { writes: [], notes: [] };
	const widths = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		if ( ! ICONS.every( ( attr ) => declares( rec.name, attr ) ) ) {
			continue;
		}
		const arrows = rec.targets.filter( ( t ) => atPart( t.slot, rec.name, 'arrow' ) ).sort( ( a, b ) => nthOf( a.slot ) - nthOf( b.slot ) );
		if ( 2 !== arrows.length ) {
			continue;
		}
		const markupAt = ( w, t ) => reads.widths[ w ]?.[ t.id ]?.svg?.markup;
		let width = widths.find( ( w ) => arrows.every( ( t ) => markupAt( w, t ) ) );
		let names;
		let size = {};
		const typed = undefined === width ? typedArrows( { arrows, reads, widths } ) : null;
		if ( typed ) {
			( { width, names, size } = typed );
		} else if ( undefined === width ) {
			continue;
		} else {
			const read = arrows.map( ( t ) => nameOf( markupAt( width, t ) ) );
			const turned = read[ 0 ] && read[ 0 ] === read[ 1 ] && SIDEWAYS.test( read[ 0 ] );
			SIDEWAYS.lastIndex = 0;
			names = turned ? [ pointing( read[ 0 ], 'left' ), pointing( read[ 0 ], 'right' ) ] : read;
			for ( const [ w, tier ] of [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ] ) {
				const px = reads.widths[ w ]?.[ arrows[ 0 ].id ]?.svg?.size?.w;
				px > 0 && `${ px }px` !== Object.values( size ).at( -1 ) && ( size[ tier ] = `${ px }px` );
			}
		}
		if ( declares( rec.name, 'arrowIconSize' ) && Object.keys( size ).length && undefined === node.attributes?.arrowIconSize ) {
			const set = setAttr( node, { attr: 'arrowIconSize', value: size, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'width', attr: 'arrowIconSize', before: set.before, after: set.after, widths, how: 'slider-arrow-row' } );
		}
		ICONS.forEach( ( attr, i ) => {
			if ( ! names[ i ] ) {
				out.notes.push( `${ refOf( node ) } ${ rec.name }: the draft's ${ i ? 'next' : 'previous' } arrow ${ typed ? 'is a character with no library arrow' : 'is drawn after no Lucide icon' }, so ${ attr } is not written` );
				return;
			}
			if ( undefined !== node.attributes?.[ attr ] || names[ i ] === defaultOf( rec.name, attr ) ) {
				return;
			}
			const set = setAttr( node, { attr, value: names[ i ], merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'd', attr, before: set.before, after: set.after, widths: [ width ], how: 'slider-arrow-row' } );
		} );
	}
	return out;
}
