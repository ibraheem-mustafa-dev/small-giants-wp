// The shared pieces of the post-passes that act on a gap row Fill's generic resolver left (lib/fill-width-ladder.mjs,
// lib/fill-dimensions.mjs): the row's node and element, the draft's per-width values for it, one re-resolution of a changed
// draft through the same resolver Fill uses (so a value is formatted, snapped to a token and checked against the setting's
// type exactly as in the first pass), and the write record.
import { resolveProperty } from './fill-prop.mjs';
import { setAttr } from './tree.mjs';
import { widthMap, statedWidths } from './fill-row-widths.mjs';

export const WIDTHS = [ 375, 768, 1440 ];
export const TIER_OF = { 375: 'mobile', 768: 'tablet', 1440: 'desktop' };
const NO_BASELINE = '(not painted)';

// The skeleton node and target an unmapped row names, or null.
export function rowTarget( { nodes, flat, refOf }, row ) {
	const rec = nodes.find( ( n ) => refOf( flat[ n.index ] ) === row.node );
	const target = rec?.targets.find( ( t ) => ( t.slot ?? '' ) === ( row.slot ?? '' ) );
	return rec && target ? { rec, target } : null;
}

// A row's per-width values: { 375: v, 768: v, 1440: v } for the widths the row holds ("{\"375\":\"a\"}"), every width for a
// plain value (lib/fill-row-widths.mjs: a plain value with a `widths` list holds those). A width the row omits takes the
// draft's rendered value there (reads.widths) when the row's property is a style Fill reads: it places the cut between the
// widths the row states and the ones it does not, and is no value of the row (lib/fill-residual-css.mjs writes the stated
// widths only). A row of one mode's widths (`modeWidths`, lib/fill-device-mode.mjs) holds those widths only.
export function rowValues( row, reads, target ) {
	if ( Array.isArray( row.modeWidths ) ) {
		const own = rowValues( { ...row, modeWidths: undefined }, reads, target );
		return Object.fromEntries( Object.entries( own ).filter( ( [ w ] ) => row.modeWidths.includes( Number( w ) ) ) );
	}
	const found = widthMap( row );
	const held = found && Object.keys( found ).every( ( k ) => WIDTHS.includes( Number( k ) ) ) ? found : null;
	const listed = held ? null : statedWidths( row );
	const out = {};
	for ( const w of WIDTHS ) {
		const read = reads.widths?.[ w ]?.[ target.id ];
		const v = held ? held[ w ] : listed && ! listed.includes( w ) ? undefined : row.value;
		out[ w ] = undefined !== v ? v : read?.styles?.[ row.property ];
	}
	return Object.fromEntries( Object.entries( out ).filter( ( [ , v ] ) => undefined !== v && '' !== v ) );
}

// The draft's rendered box at a width: { w, h } or null.
export const rectAt = ( reads, target, w ) => {
	const r = reads.widths?.[ w ]?.[ target.id ]?.rect;
	return r && Number.isFinite( r.w ) ? r : null;
};

// The box as layout places it, every tilt and shift taken off (`layoutRect`), for judging where boxes stand against each other: a
// tilted neighbour's drawn top is off by a few px and its row would read as another. The drawn box where no layout box was read.
export const layoutAt = ( reads, target, w ) => {
	const r = reads.widths?.[ w ]?.[ target.id ]?.layoutRect;
	return r && Number.isFinite( r.w ) ? r : rectAt( reads, target, w );
};

// The element's `background-clip` per width, the one sibling reading the resolver asks of every background-image
// (lib/resolve-side-effects.mjs::backgroundBehindBox): a gradient the draft clips to its box is not a text gradient.
const clipOf = ( ctx, target ) => {
	const clip = Object.fromEntries( WIDTHS.map( ( w ) => [ w, ctx.reads.widths?.[ w ]?.[ target.id ]?.styles?.[ 'background-clip' ] ] ).filter( ( [ , v ] ) => v ) );
	return Object.keys( clip ).length ? { 'background-clip': clip } : {};
};

// The element's `top` and `bottom` per width: the offsets that name the edge a sticky element sticks to
// (lib/resolve-enum.mjs::pinEdges).
const offsetsOf = ( ctx, target ) => Object.fromEntries( [ 'top', 'bottom' ].map( ( p ) => [ p, Object.fromEntries( WIDTHS.map( ( w ) => [ w, ctx.reads.widths?.[ w ]?.[ target.id ]?.styles?.[ p ] ] ).filter( ( [ , v ] ) => v ) ) ] ).filter( ( [ , v ] ) => Object.keys( v ).length ) );

// The element's read width and height per width: a setting that paints one length onto several properties is tied to a row
// only where the element's exact sizes agree with that length (lib/resolve.mjs::otherSizeAgrees), as on Fill's own pass.
const sizesOf = ( ctx, target ) => Object.fromEntries( [ 'width', 'height' ].map( ( p ) => [ p, Object.fromEntries( WIDTHS.map( ( w ) => [ w, ctx.reads.widths?.[ w ]?.[ target.id ]?.styles?.[ p ] ] ).filter( ( [ , v ] ) => v ) ) ] ).filter( ( [ , v ] ) => Object.keys( v ).length ) );

// Runs the resolver on { width: value } for `prop` on the element at `slot`. The generic resolver's own entry point
// (lib/fill-prop.mjs::resolveProperty), with no baseline, so every width given is judged. The font size an em value is read
// against is `target`'s, else `fallback`'s (the row's own element, when `target` is the written element and has no font-size
// read). `siblings` ({ property: { width: value } }) is what else the caller knows the draft draws on the element, which settles a tie
// between two settings' values. Returns its result.
export function reresolve( { rec, node, target, fallback = null, slot, prop, draft, ctx, state = null, siblings = {}, resolver = resolveProperty } ) {
	const calibration = ctx.calFor?.( rec.name, rec ) ?? null;
	const fontOf = ( t ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, parseFloat( ctx.reads.widths?.[ w ]?.[ t.id ]?.styles?.[ 'font-size' ] ) ] ).filter( ( [ , v ] ) => v ) );
	const own = fontOf( target );
	const fontPx = Object.keys( own ).length || ! fallback ? own : fontOf( fallback );
	return resolver( { node, block: rec.name, prop, draft, baseline: () => NO_BASELINE, state, slots: [ slot ], calibration, db: ctx.db, snapshot: ctx.snapshot ?? null, log: [], fontPx, siblings: { ...clipOf( ctx, target ), ...offsetsOf( ctx, target ), ...sizesOf( ctx, target ), ...siblings }, ...( state ? {} : { look: lookOf( ctx, target ) } ), fluid: null, declared: {} } );
}

// Every property the draft computes on the element, per width: { prop: { width: value } }.
function lookOf( ctx, target ) {
	const look = {};
	for ( const w of WIDTHS ) {
		for ( const [ p, v ] of Object.entries( ctx.reads?.widths?.[ w ]?.[ target.id ]?.styles || {} ) ) {
			( look[ p ] ??= {} )[ w ] = v;
		}
	}
	return look;
}

// Writes a resolver result into the node and records each write (with the row's state, when it is a state look); returns the number of settings changed.
export function commit( out, { rec, node, row, prop, res, how, note } ) {
	let changed = 0;
	for ( const w of res.writes ) {
		if ( JSON.stringify( w.value ) === JSON.stringify( node.attributes?.[ w.attr ] ) ) {
			continue;
		}
		const { before, after } = setAttr( node, w );
		changed++;
		out.writes.push( { node: row.node, index: rec.index, block: rec.name, slot: row.slot ?? '', prop, ...( row.state ? { state: row.state } : {} ), attr: w.attr, before, after, widths: Object.keys( res.included || {} ).map( Number ), how, ...( note ? { note } : {} ), ...( w.unit ? { unit: true } : {} ) } );
	}
	return changed;
}


// A row UNMAPPED raises once for several nodes (`nodes`, lib/fill-row-lift.mjs::liftChildren) as one row per node, so a
// pass reads and writes each node it names; regroup() joins the rows a pass leaves back into one row per look and reason.
const GROUP = Symbol( 'group' );
export function perNode( rows ) {
	return rows.flatMap( ( r, i ) => {
		if ( ! ( r.nodes?.length > 1 ) ) {
			return [ r ];
		}
		const { nodes, ...one } = r;
		return nodes.map( ( node ) => ( { ...one, node, [ GROUP ]: i } ) );
	} );
}
export function regroup( rows ) {
	const out = [];
	const at = new Map();
	for ( const r of rows ) {
		if ( undefined === r[ GROUP ] ) {
			out.push( r );
			continue;
		}
		const k = JSON.stringify( [ r[ GROUP ], r.reason ] );
		const { [ GROUP ]: _g, ...row } = r;
		if ( at.has( k ) ) {
			const prior = out[ at.get( k ) ];
			out[ at.get( k ) ] = { ...prior, node: row.node, nodes: [ ...prior.nodes, row.node ] };
		} else {
			at.set( k, out.length );
			out.push( { ...row, nodes: [ row.node ] } );
		}
	}
	return out.map( ( r ) => ( 1 === r.nodes?.length && undefined !== r.nodes ? ( ( { nodes, ...one } ) => one )( r ) : r ) );
}

// What a pass answered for a row: { node, block, slot, readSlot?, property, value, state, widths }, the entry
// lib/fill-report.mjs::passSettled turns into a settled row naming the pass.
export const answer = ( row, widths ) => ( { node: row.node, block: row.block, slot: row.slot ?? '', ...( row.readSlot ? { readSlot: row.readSlot } : {} ), property: row.property, value: row.value, state: row.state ?? null, widths: [ ...new Set( widths.map( Number ) ) ].sort( ( a, b ) => a - b ) } );
