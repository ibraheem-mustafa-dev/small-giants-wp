// A slider's arrows in the section's header row (Spec 48 FR-48-8; the carousel package's `arrowPlacement` and `arrowHeaderGap`, Spec 02
// "Carousel arrow placement"). A draft that draws the two arrows in the row above the track (beside the section's title, at the end
// edge) leaves them entirely above the track's box. The block draws them beside the track by default, so a draft's header-row arrows
// are written as `arrowPlacement: header`, and the space between the arrows' bottom edge and the track's top edge as `arrowHeaderGap`.
//
// What a block's arrows and row are comes from its kit declaration (block.json `supports.sgs.builtinButtons`, the `arrow` entry with the
// `placement` group), never from a class pattern or a per-block list here: the arrows are the entry's `part` and `elements` (less the
// sibling `pause` control), the show attribute that switches them off is `arrowRow.showAttr`, and `arrowRow.host` is the part the block
// prints its row above (the block's own element when it names none: google-reviews prints it above its slider part, below the
// aggregate header). The arrows are the node's targets at those parts' slots (the draft buttons that call the slider's step handlers,
// lib/skeleton-current-slide.mjs::controlSlots); the host is the node's target at the host part's slot, or the node's own element
// (slot ''). The arrows are in the header row at a width when every drawn arrow's bottom edge is at or above the host's top edge and
// its centre lies in the host's end half (the block puts the row flush with the end edge). Placement is one value for every width, so
// it is written only when every width the arrows are drawn at agrees; the gap is read at the widest width. A slider whose arrows sit
// beside, inside or below the host, one that already holds a placement, one whose arrows are switched off, one whose host part the
// draft read no element for, or a block that prints its row above a part while the draft's arrows sit above the whole block, writes
// nothing (the last two are reported).
import fs from 'node:fs';
import path from 'node:path';
import { setAttr } from './tree.mjs';
import { fileURLToPath } from 'node:url';

export const ARROW_PLACEMENT = 'arrowPlacement';
export const ARROW_GAP = 'arrowHeaderGap';
const TOL = 0.5;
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

let declaredIndex = null;
// arrowRowFacts for a block name (read from the block's block.json under the plugin's src/blocks).
export function declaredArrowRow( block ) {
	if ( ! declaredIndex ) {
		declaredIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const file = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( file ) ) {
				const json = JSON.parse( fs.readFileSync( file, 'utf8' ) );
				declaredIndex[ json.name ] = arrowRowFacts( json );
			}
		}
	}
	return declaredIndex[ block ] ?? null;
}

// A target's slot names the part when its last step is that part's class element (an arrow's `:nth-of-type` position is allowed).
const atPart = ( slot, block, part ) => String( slot ?? '' ).split( ' > ' ).pop().replace( /:nth-of-type\(\d+\)$/, '' ) === `.sgs-${ block.replace( /^sgs\//, '' ) }__${ part }`;

const drawn = ( s ) => !! s && ! s.missing && Number( s.rect?.w ) > 0 && Number( s.rect?.h ) > 0;

// The verdict at one width: { above, gap } where above says the arrows are in the header row and gap is the track top minus the
// lowest arrow bottom in px; null when the arrows or the track are not drawn at this width.
export function rowAt( { arrows, track } ) {
	const seen = arrows.filter( drawn );
	if ( ! seen.length || ! drawn( track ) ) {
		return null;
	}
	const bottom = Math.max( ...seen.map( ( s ) => s.rect.y + s.rect.h ) );
	const middle = track.rect.x + track.rect.w / 2;
	const above = bottom <= track.rect.y + TOL && seen.every( ( s ) => s.rect.x + s.rect.w / 2 > middle );
	return { above, gap: Math.max( 0, Math.round( ( track.rect.y - bottom ) * 100 ) / 100 ) };
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; reads: Fill's draft reads;
// declares( block, attr ): whether the block has that setting; defaultOf( block, attr ): its default or undefined; arrowRowOf( block ):
// the block's kit declaration (arrowRowFacts). Returns { writes, notes }.
export function sliderArrowRowWrites( { nodes, flat, refOf, reads, declares, defaultOf = () => undefined, arrowRowOf = declaredArrowRow } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const kit = declares( rec.name, ARROW_PLACEMENT ) ? arrowRowOf( rec.name ) : null;
		if ( ! kit || undefined !== node.attributes?.[ ARROW_PLACEMENT ] || false === ( node.attributes?.[ kit.showAttr ] ?? defaultOf( rec.name, kit.showAttr ) ) ) {
			continue;
		}
		const arrows = rec.targets.filter( ( t ) => kit.parts.some( ( part ) => atPart( t.slot, rec.name, part ) ) );
		const root = rec.targets.find( ( t ) => ! t.slot );
		const track = kit.host ? rec.targets.find( ( t ) => atPart( t.slot, rec.name, kit.host ) ) : root;
		const ref = refOf( node );
		if ( ! arrows.length || ! root ) {
			continue;
		}
		if ( ! track ) {
			out.notes.push( `${ ref } ${ rec.name }: the block prints its arrows row above its ${ kit.host } part and the draft read no element for the ${ kit.host } part, so ${ ARROW_PLACEMENT } is not written` );
			continue;
		}
		const where = kit.host ? `the ${ kit.host } part` : 'the track';
		const verdicts = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a ).map( ( w ) => [ w, rowAt( { arrows: arrows.map( ( t ) => reads.widths[ w ]?.[ t.id ] ), track: reads.widths[ w ]?.[ track.id ] } ) ] ).filter( ( [ , v ] ) => v );
		if ( ! verdicts.length ) {
			continue;
		}
		// A block that prints its row above a part inside it cannot put the row above its own top edge: arrows drawn above the whole block are the draft's own row outside it.
		const outside = kit.host ? verdicts.filter( ( [ w ] ) => { const r = reads.widths[ w ]?.[ root.id ]; return drawn( r ) && arrows.every( ( t ) => { const a = reads.widths[ w ]?.[ t.id ]; return ! drawn( a ) || a.rect.y + a.rect.h <= r.rect.y + TOL; } ); } ) : [];
		if ( outside.length ) {
			out.notes.push( `${ ref } ${ rec.name }: the draft's arrows are above the whole block at ${ outside.map( ( [ w ] ) => w ).join( ', ' ) }, and the block prints its row above its ${ kit.host } part inside it, so ${ ARROW_PLACEMENT } is not written` );
			continue;
		}
		const beside = verdicts.filter( ( [ , v ] ) => ! v.above );
		if ( beside.length ) {
			verdicts.some( ( [ , v ] ) => v.above ) && out.notes.push( `${ ref } ${ rec.name }: the draft's arrows are in the header row at ${ verdicts.filter( ( [ , v ] ) => v.above ).map( ( [ w ] ) => w ).join( ', ' ) } but not at ${ beside.map( ( [ w ] ) => w ).join( ', ' ) }, and ${ ARROW_PLACEMENT } is one value for every width, so the arrows stay beside ${ where }` );
			continue;
		}
		const placed = setAttr( node, { attr: ARROW_PLACEMENT, value: 'header', merge: 'replace' } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'position', attr: ARROW_PLACEMENT, before: placed.before, after: placed.after, widths: verdicts.map( ( [ w ] ) => w ), how: 'slider-arrow-row' } );
		const gap = verdicts[ 0 ][ 1 ].gap;
		const value = `${ gap }px`;
		if ( declares( rec.name, ARROW_GAP ) && undefined === node.attributes?.[ ARROW_GAP ] && value !== defaultOf( rec.name, ARROW_GAP ) && gap > 0 ) {
			const set = setAttr( node, { attr: ARROW_GAP, value, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'margin-bottom', attr: ARROW_GAP, before: set.before, after: set.after, widths: [ verdicts[ 0 ][ 0 ] ], how: 'slider-arrow-row' } );
		}
		out.notes.push( `${ ref } ${ rec.name }: the draft draws its arrows in the header row, ${ verdicts[ 0 ][ 1 ].gap }px above ${ where } at ${ verdicts[ 0 ][ 0 ] }, so ${ ARROW_PLACEMENT } is header and ${ ARROW_GAP } is ${ value }` );
	}
	return out;
}
