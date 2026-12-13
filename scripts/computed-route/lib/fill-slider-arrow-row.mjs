// A slider's arrows in the section's header row (Spec 48 FR-48-8; sgs/testimonial-slider `arrowPlacement` and `arrowHeaderGap`,
// Spec 02). A draft that draws the two arrows in the row above the track (beside the section's title, at the end edge) leaves them
// entirely above the track's box. The block draws them beside the track by default, so a draft's header-row arrows are written as
// `arrowPlacement: header`, and the space between the arrows' bottom edge and the track's top edge as `arrowHeaderGap`.
//
// The arrows are the node's targets at the arrow part's slot (the draft buttons that call the slider's step handlers,
// lib/skeleton-current-slide.mjs::controlSlots); the track is the node's own element (slot ''). The arrows are in the header row
// at a width when every drawn arrow's bottom edge is at or above the track's top edge and its centre lies in the track's end half
// (the block puts the row flush with the end edge). Placement is one value for every width, so it is written only when every width
// the arrows are drawn at agrees; the gap is read at the widest width. A slider whose arrows sit beside, inside or below the track,
// one that already holds a placement, or one that draws no arrows writes nothing.
import { setAttr } from './tree.mjs';

export const ARROW_PLACEMENT = 'arrowPlacement';
export const ARROW_GAP = 'arrowHeaderGap';
const ARROW = /__arrow(?::nth-of-type\(\d+\))?$/;
const TOL = 0.5;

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
// declares( block, attr ): whether the block has that setting; defaultOf( block, attr ): its default or undefined.
// Returns { writes, notes }.
export function sliderArrowRowWrites( { nodes, flat, refOf, reads, declares, defaultOf = () => undefined } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		if ( ! declares( rec.name, ARROW_PLACEMENT ) || undefined !== node.attributes?.[ ARROW_PLACEMENT ] || false === node.attributes?.arrows ) {
			continue;
		}
		const arrows = rec.targets.filter( ( t ) => ARROW.test( String( t.slot ?? '' ) ) );
		const track = rec.targets.find( ( t ) => ! t.slot );
		if ( ! arrows.length || ! track ) {
			continue;
		}
		const verdicts = Object.keys( reads?.widths || {} ).map( Number ).sort( ( a, b ) => b - a ).map( ( w ) => [ w, rowAt( { arrows: arrows.map( ( t ) => reads.widths[ w ]?.[ t.id ] ), track: reads.widths[ w ]?.[ track.id ] } ) ] ).filter( ( [ , v ] ) => v );
		if ( ! verdicts.length ) {
			continue;
		}
		const ref = refOf( node );
		const beside = verdicts.filter( ( [ , v ] ) => ! v.above );
		if ( beside.length ) {
			verdicts.some( ( [ , v ] ) => v.above ) && out.notes.push( `${ ref } ${ rec.name }: the draft's arrows are in the header row at ${ verdicts.filter( ( [ , v ] ) => v.above ).map( ( [ w ] ) => w ).join( ', ' ) } but not at ${ beside.map( ( [ w ] ) => w ).join( ', ' ) }, and ${ ARROW_PLACEMENT } is one value for every width, so the arrows stay beside the track` );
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
		out.notes.push( `${ ref } ${ rec.name }: the draft draws its arrows in the header row, ${ verdicts[ 0 ][ 1 ].gap }px above the track at ${ verdicts[ 0 ][ 0 ] }, so ${ ARROW_PLACEMENT } is header and ${ ARROW_GAP } is ${ value }` );
	}
	return out;
}
