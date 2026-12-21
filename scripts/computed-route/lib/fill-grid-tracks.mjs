// A grid node's explicit tracks against what the clone puts in them (Spec 48 FR-48-8, the post-Fill track check). Fill writes a
// grid node's `gridTemplateColumns` from the draft element's tracks, one track for each cell the draft draws in its row. When a
// cell is dissolved (the skeleton unwraps the cell's wrapper, or the host block takes the cell's picture) the cell's children
// join the grid as items of their own, so the draft's tracks no longer describe what the grid holds: the hero's words, four
// items promoted from one cell, sat in the first of two tracks beside a picture the hero draws itself.
// The tracks are re-derived from what each draft cell became:
//   - a cell the host block draws itself (a draft element the node reads as one of its own parts: a split hero's content column
//     and its picture) holds that one part, whatever it holds inside, so the node's tracks are the host's own and stay;
//   - a cell that kept one item keeps its track, a cell that kept none (absorbed by its host) loses it, unless an item of the node
//     that no draft element is paired to (a child with no draft reference: a wrapper the skeleton adds, a block the draft has no
//     element for) stands in the row where it sits, among the items that are paired: it takes the first cell after its
//     predecessor's that holds none, so that cell keeps its track;
//   - items promoted from one cell, when it is the only cell left with items, stack in that cell's one track;
//   - anything else (two cells left, one of them promoting several items) no track list holds: a row says so.
// Only a single-row grid is re-derived (the draft shows as many cells as it has tracks at that width, each cell the track at its
// place in the row); a grid that wraps or leaves a track empty keeps its tracks. Pure
// over the node's skeleton children and the draft inventory model: no browser, no site.
// The tracks also keep the floor the draft's own cells hold (floorTracks): a header row of `1fr auto 1fr` whose right cell the draft
// draws wider than its left (its buttons' own widths hold the cell open, 94px against 63px at 375) is written with a content floor
// on that track, because the header row sets `min-width: 0` on its children and so the clone's equal shares would shrink it.
import { gridTracks } from './skeleton-record.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const TIER_WIDTH = { desktop: 1440, tablet: 768, mobile: 375 };
// The widths a rewrite of a tier reaches: its own, and those of the narrower tiers that hold no value and inherit it.
function reached( value, widths ) {
	const out = new Set( widths );
	let source = null;
	for ( const [ tier, width ] of Object.entries( TIER_WIDTH ) ) {
		if ( undefined !== value?.[ tier ] && '' !== value[ tier ] ) {
			source = width;
		} else if ( null !== source && out.has( source ) ) {
			out.add( width );
		}
	}
	return [ ...out ];
}
const within = ( m, key, ancestor ) => {
	for ( let p = m.byKey[ key ]; p; p = m.byKey[ p.parentKey ] ) {
		if ( p === ancestor ) {
			return true;
		}
	}
	return false;
};

/**
 * @param {Object}   o
 * @param {string}   o.value     The written `gridTemplateColumns` at one tier.
 * @param {Object}   o.element   The node's draft element (an inventory element).
 * @param {string[]} o.children  The draft element keys of the node's skeleton children shown at the tier's width.
 * @param {Array<string|null>} [o.order] The node's skeleton children in order, each as its draft element key, or null for a child with
 *                               no draft reference of its own; it holds the children shown at the tier's width and every null.
 * @param {string[]} [o.parts]   The draft element keys the node reads as parts of its own (its draftSlots finders).
 * @param {number}   o.width     375, 768 or 1440.
 * @param {Object}   o.m         lib/skeleton-model.mjs::inventoryModel.
 * @return {{ok:true}|{ok:true, value:string, count:number, why:string}|{ok:false, why:string}} Nothing to change, the new
 *         tracks, or why no track list holds the children.
 */
export function retrack( { value, element, children, parts = [], order = children, width, m } ) {
	const tracks = gridTracks( value );
	// Every cell the draft draws at this width, one that shows only at some widths (a phone-only cell) included: such a cell is
	// an alternative of the grid for the reference width, but it holds items at its own.
	const cells = [ ...m.blockKids( element ), ...m.widthKids( element ) ].filter( ( k ) => k.visible?.[ width ] );
	// The track a cell sits in is read from its place in the row, which only holds while each track has one cell.
	if ( tracks.length < 2 || ! cells.length || cells.length !== tracks.length ) {
		return { ok: true };
	}
	const held = cells.map( ( cell ) => ( parts.some( ( key ) => within( m, key, cell ) ) ? 1 : children.filter( ( key ) => within( m, key, cell ) ).length ) );
	const orphans = children.filter( ( key ) => ! cells.some( ( cell ) => within( m, key, cell ) ) );
	if ( orphans.length ) {
		return { ok: false, why: `${ orphans.length } item${ 1 === orphans.length ? '' : 's' } of the node (${ orphans.join( ', ' ) }) sit${ 1 === orphans.length ? 's' : '' } in none of the ${ cells.length } cells the draft's ${ tracks.length } tracks hold` };
	}
	// A child with no draft reference takes the first cell after its predecessor's that holds nothing.
	let at = -1;
	for ( const key of order ) {
		if ( null === key ) {
			const cell = held.findIndex( ( n, i ) => i > at && 0 === n );
			cell >= 0 && ( held[ cell ] = 1, at = cell );
		} else {
			at = Math.max( at, cells.findIndex( ( cell ) => within( m, key, cell ) ) );
		}
	}
	if ( held.every( ( n ) => 1 === n ) ) {
		return { ok: true };
	}
	const left = cells.map( ( cell, i ) => i ).filter( ( i ) => held[ i ] > 0 );
	if ( ! left.length ) {
		return { ok: true };
	}
	if ( left.length > 1 && left.some( ( i ) => held[ i ] > 1 ) ) {
		return { ok: false, why: `the draft's ${ cells.length } cells hold ${ held.join( ', ' ) } items here, so the ${ tracks.length } tracks (${ value }) hold neither the cells nor their items` };
	}
	const next = left.map( ( i ) => tracks[ i ] ).join( ' ' );
	return { ok: true, value: next, count: left.length, why: `the draft's ${ cells.length } cells hold ${ held.join( ', ' ) } items here: ${ left.length } track${ 1 === left.length ? '' : 's' } (${ next }) instead of ${ tracks.length }` };
}

const FR = /^(\d*\.?\d+)fr$/;
// The tracks with a content floor (`minmax(min-content, <track>)`) on the tracks at these indices.
const withFloors = ( value, floored ) => gridTracks( value ).map( ( t, i ) => ( floored.includes( i ) ? `minmax(min-content, ${ t })` : t ) ).join( ' ' );
/**
 * The tracks with a content floor on each fr track the draft draws wider than its share. A grid's fr tracks split what is left in
 * proportion to their factors, except that a track never goes under its cell's content (a grid item's automatic minimum): when the
 * draft's cells show widths that are not in the ratio of their factors, the wider ones are held open by their content. The clone's
 * grid children do not hold themselves open (a header row sets `min-width: 0` on its children so they can shrink), so the same
 * floor is written on the track: `minmax(min-content, 1fr)`.
 *
 * @param {Object}   o
 * @param {string}   o.value     The written `gridTemplateColumns` at one tier.
 * @param {Object[]} o.cells     Each track's draft cell box at the tier's width, in track order: `{ w }`, or null when it is not drawn there.
 * @return {{value:string, floored:number[]}|null} The new tracks and the tracks floored, or null when no floor shows.
 */
export function floorTracks( { value, cells } ) {
	const tracks = gridTracks( value );
	if ( tracks.length < 2 || cells.length !== tracks.length || cells.some( ( c ) => ! c || ! ( c.w > 0 ) ) ) {
		return null;
	}
	const share = tracks.map( ( t, i ) => ( FR.test( t ) ? cells[ i ].w / Number( FR.exec( t )[ 1 ] ) : null ) );
	// With one fr track the least share is its own, so nothing is wider than it.
	const least = Math.min( ...share.filter( ( x ) => null !== x ) );
	const floored = share.map( ( x, i ) => i ).filter( ( i ) => null !== share[ i ] && share[ i ] > least * 1.02 + PX_TOL );
	return floored.length ? { value: withFloors( value, floored ), floored } : null;
}

// The widths each tier answers for: the block's tablet tier ends below 1024px and its mobile tier below 768px.
const TIER_RANGE = { mobile: [ 0, 767 ], tablet: [ 768, 1023 ], desktop: [ 1024, Infinity ] };

/**
 * The tracks with a content floor on each fr track the draft's own used tracks show held open at any width of the tier. The draft
 * grid's used tracks (the swept `grid-template-columns` of its element, one series over every width the sweep reads) show the floor
 * at the widths between the three full reads too: a header row of `1fr auto 1fr` whose right cell holds a phone number and links
 * is wider than its share only from 1168px, so the 1440 read shows equal tracks and a floor there alone is never seen.
 *
 * @param {Object}   o
 * @param {string}   o.value   The written `gridTemplateColumns` at one tier.
 * @param {Object[]} o.series  The element's swept `grid-template-columns`: `[ { width, value } ]`, each value the used tracks in px.
 * @param {string}   o.tier    desktop, tablet or mobile.
 * @return {{value:string, floored:number[], widths:number[]}|null} The new tracks, the tracks floored and the widths that showed them, or null.
 */
export function floorTracksOverTier( { value, series, tier } ) {
	const [ low, high ] = TIER_RANGE[ tier ] ?? [ 0, 0 ];
	const floored = new Set();
	const widths = [];
	for ( const { width, value: used } of series || [] ) {
		const cells = String( used ?? '' ).trim().split( /\s+/ ).map( ( t ) => ( /^\d*\.?\d+px$/.test( t ) ? { w: parseFloat( t ) } : null ) );
		const floor = width >= low && width <= high ? floorTracks( { value, cells } ) : null;
		floor && widths.push( width ) && floor.floored.forEach( ( i ) => floored.add( i ) );
	}
	if ( ! floored.size ) {
		return null;
	}
	const held = [ ...floored ].sort( ( a, b ) => a - b );
	return { value: withFloors( value, held ), floored: held, widths };
}

/**
 * The re-derived tracks of every grid node that wrote explicit ones, applied to the node's settings and to Fill's writes.
 *
 * @param {Object}   o
 * @param {Object[]} o.nodes    lib/fill-skeleton.mjs::skeletonNodes.
 * @param {Object[]} o.flat     The tree's nodes by index.
 * @param {Function} o.refOf    The node's ref.
 * @param {Object}   o.m        lib/skeleton-model.mjs::inventoryModel of the surface.
 * @param {Object[]} o.writes   Fill's writes (a rewritten tier is updated in place).
 * @param {Object}   [o.reads]   The draft reads (`widths[ width ][ target id ]`): the cells' boxes the floors are judged by.
 * @return {{writes:Object[], unmapped:Object[], notes:string[]}} Rewritten tiers, rows no track list answers, notes.
 */
export function gridTrackWrites( { nodes, flat, refOf, m, writes, reads = null } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const rewritten = [];
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const tracks = node?.attributes?.gridTemplateColumns;
		const element = m.byKey[ rec.node?.draftRef?.tpl ];
		if ( ! tracks || 'object' !== typeof tracks || ! element ) {
			continue;
		}
		const parts = Object.values( rec.node?.draftSlots || {} ).map( ( f ) => f?.tpl ).filter( ( key ) => m.byKey[ key ] );
		for ( const [ tier, width ] of Object.entries( TIER_WIDTH ) ) {
			const value = tracks[ tier ];
			if ( 'string' !== typeof value ) {
				continue;
			}
			const own = rec.children.map( ( i ) => nodes[ i ].node?.draftRef?.tpl || null );
			const children = own.filter( ( key ) => m.byKey[ key ]?.visible?.[ width ] );
			const order = own.filter( ( key ) => null === key || m.byKey[ key ]?.visible?.[ width ] );
			const r = retrack( { value, element, children, parts, order, width, m } );
			if ( ! r.ok ) {
				out.unmapped.push( { node: refOf( node ), block: rec.name, slot: '', property: 'grid-template-columns', value, widths: [ width ], reason: `tracks: ${ r.why }` } );
			} else if ( undefined !== r.value && r.value !== value ) {
				rewritten.push( { node, rec, attr: 'gridTemplateColumns', width, before: structuredClone( tracks ) } );
				tracks[ tier ] = r.value;
				// The count setting that held the draft's track count holds the new one.
				const counts = node.attributes.columns;
				if ( counts && 'object' === typeof counts && gridTracks( value ).length === Number( counts[ tier ] ) ) {
					rewritten.push( { node, rec, attr: 'columns', width, before: structuredClone( counts ) } );
					counts[ tier ] = r.count;
				}
				out.notes.push( `${ refOf( node ) } ${ rec.name } grid-template-columns at ${ width }px: ${ r.why }` );
			}
			// The floor the draft's cells hold, judged on the tracks as they now stand: each child node's own draft element is its cell.
			const cells = reads ? rec.children.map( ( i ) => reads.widths?.[ width ]?.[ nodes[ i ].targets.find( ( t ) => '' === ( t.slot ?? '' ) )?.id ]?.rect ?? null ) : [];
			// and the tracks the draft's used tracks show held open at any width of the tier (the sweep reads between the full widths).
			const series = reads?.sweep?.[ `${ rec.index }:` ]?.[ 'grid-template-columns' ] ?? [];
			const bySweep = r.ok && reads ? floorTracksOverTier( { value: tracks[ tier ], series, tier } ) : null;
			const byCells = r.ok && reads ? floorTracks( { value: tracks[ tier ], cells } ) : null;
			const floored = [ ...new Set( [ ...( byCells?.floored ?? [] ), ...( bySweep?.floored ?? [] ) ] ) ].sort( ( a, b ) => a - b );
			if ( floored.length ) {
				const value = withFloors( tracks[ tier ], floored );
				rewritten.push( { node, rec, attr: 'gridTemplateColumns', width, before: structuredClone( tracks ) } );
				tracks[ tier ] = value;
				const seen = byCells ? `the draft's cells are ${ cells.map( ( c ) => Math.round( c.w ) ).join( ', ' ) }px` : `the draft's used tracks show it at ${ bySweep.widths.length } swept width${ 1 === bySweep.widths.length ? '' : 's' } (${ bySweep.widths[ 0 ] } to ${ bySweep.widths.at( -1 ) }px)`;
				out.notes.push( `${ refOf( node ) } ${ rec.name } grid-template-columns at ${ width }px: ${ seen }, wider than their fr shares in track${ 1 === floored.length ? '' : 's' } ${ floored.map( ( i ) => i + 1 ).join( ', ' ) }: held open by their content, so ${ value } (the row's children shrink below their content otherwise)` );
			}
		}
	}
	// A rewritten setting is the write Fill already made with its new value, kept under its own `how` and judged against the draft
	// only at the widths no rewrite reached (`retracked`: the draft's own tracks are the cells' tracks); a setting no write names
	// is a write of its own.
	for ( const w of rewritten ) {
		const ref = refOf( w.node );
		const now = structuredClone( w.node.attributes[ w.attr ] );
		const prior = writes.filter( ( x ) => x.node === ref && w.attr === x.attr );
		const hit = reached( now, [ w.width ] );
		prior.forEach( ( x ) => Object.assign( x, { after: now, retracked: [ ...new Set( [ ...( x.retracked || [] ), ...hit ] ) ] } ) );
		if ( ! prior.length ) {
			const mine = out.writes.find( ( x ) => x.node === ref && w.attr === x.attr );
			mine ? Object.assign( mine, { after: now, widths: [ ...new Set( [ ...mine.widths, ...hit ] ) ] } )
				: out.writes.push( { node: ref, index: w.rec.index, block: w.rec.name, slot: '', prop: 'grid-template-columns', attr: w.attr, before: w.before, after: now, widths: hit, how: 'grid-tracks' } );
		}
	}
	return out;
}

/**
 * Fill's writes as the confirm check reads them: a write a rewrite reached is judged only at the widths it did not reach.
 *
 * @param {Object[]} writes Fill's writes.
 * @return {Object[]} The writes to judge against the draft.
 */
export function confirmable( writes ) {
	return writes.map( ( w ) => ( w.retracked ? { ...w, widths: ( w.widths || [] ).filter( ( x ) => ! w.retracked.includes( x ) ) } : w ) ).filter( ( w ) => ! w.retracked || w.widths.length );
}
