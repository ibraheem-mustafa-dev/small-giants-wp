// A gap the draft puts between an element's stacked children, painted by the margin one of the block's settings puts under the
// child above (an item whose name sits over its count with a 6px gap, where the block spaces the name from the line below with
// `titleMarginBottom`): same look, different setting (lib/fill-equivalents.mjs's second kind). The row is the element's `row-gap`,
// which no setting of the block paints on that element. Written only where every gap the render shows between the element's
// consecutive children is the draft's gap at every width the draft stacks them at (at least one) and each child above has a
// margin-bottom setting of its own, so no gap is left unspaced and a gap the draft's own margins make is never doubled. A width
// where the children sit side by side takes each child's own margin.
import fs from 'fs';
import { resolveProperty } from './fill-prop.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';
import { refOf } from './tree.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { LOOSE } from './slot-key.mjs';

// The tree nodes `gapUnheld` gave a margin for space beneath their draft box, each with that margin per width ({ width: px }).
const stoodIn = new WeakMap();

// The bottom margin a node takes for space its draft element's margin does not state ({ width: px }), or null:
// lib/fill-config.mjs::liveReads holds the clone's from Solve, which would write the draft's own margin back.
export const gapMarginOf = ( node ) => stoodIn.get( node ) ?? null;
export const standIn = ( node, perWidth ) => stoodIn.set( node, { ...stoodIn.get( node ), ...perWidth } );

// The column parts whose own gap spaces the blocks placed inside them (data/skeleton-decisions.json).
export const gapColumns = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.gapColumns?.elements ?? [];

// The host part whose margin spaces a list of steps, and the blocks that draw themselves as one of those steps (the same file).
export const stepBlocks = () => {
	const rule = JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.stepBlocks ?? {};
	return { elements: rule.elements ?? [], blocks: rule.blocks ?? [] };
};

const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};

// The element's paired children, in the draft's top-to-bottom order at width `w`: the node's targets inside the element's slot
// at the shallowest depth, with a measured box. null where a width is unread for one of them.
function stackAt( st, rec, target, w ) {
	const below = rec.targets.filter( ( t ) => t.id !== target.id && t.slot.startsWith( `${ target.slot } > ` ) && ! t.slot.includes( '::' ) );
	const depth = Math.min( ...below.map( ( t ) => t.slot.split( ' > ' ).length ) );
	const peers = below.filter( ( t ) => t.slot.split( ' > ' ).length === depth );
	const rects = peers.map( ( t ) => ( { t, r: st.reads.widths?.[ w ]?.[ t.id ]?.rect } ) );
	return rects.every( ( x ) => x.r && Number.isFinite( x.r.y ) && Number.isFinite( x.r.h ) ) ? rects.sort( ( a, b ) => a.r.y - b.r.y ) : null;
}

// Whether every write of a read of the child's own margin-bottom is a setting `gapAsChildMargin` already wrote at that child (or at
// another copy of it: one setting holds every copy of a repeated item):
// the gap it wrote is the whole space the draft puts under the child (the measured distance between the boxes, the child's own
// margin included), so the child's own read of its margin (0 beside a 6px row gap) is held by that write and replacing it would
// drop the gap. Returns the held settings' names, or null when any write is not one.
export function heldByGapMargin( st, rec, target, writes ) {
	const ref = refOf( st.flat[ rec.index ] );
	const held = ( w ) => st.out.writes.some( ( o ) => 'equivalent:gap-as-margin' === o.how && o.node === ref && LOOSE( o.slot ) === LOOSE( target.slot ) && o.attr === w.attr && undefined === o.supersededBy );
	return writes?.length && writes.every( held ) ? writes.map( ( w ) => w.attr ) : null;
}

// Whether a block round this one holds the gap of a draft field grid read into it (`formGrid`).
function gridAbove( st, rec ) {
	const at = ( index ) => st.nodes?.find( ( r ) => r.index === index );
	for ( let up = at( rec.parent ); up; up = at( up.parent ) ) {
		if ( up.formGrid ) {
			return true;
		}
	}
	return false;
}

// Whether an SGS block has no setting that paints a gap: a gap handed to it would be written nowhere. Only an SGS block is asked,
// the database records no core block's own gap support.
export const noGapSetting = ( db, block ) => String( block ).startsWith( 'sgs/' ) && ! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND css_property IN ( 'gap', 'row-gap', 'column-gap' )" ).get( block );

// Whether the block's parent in the tree is paired with no draft element and has no gap setting of its own (a placed block inside
// another plugin's wrapper, such as a shop template's): nothing writes that parent's gap. A form's step is spaced by its form, which
// takes the gap of the draft's field grid (lib/fill-form-inset.mjs::formGridWrites).
const gapUnwritten = ( st, rec ) => null !== rec.parent && undefined !== rec.parent && ! gridAbove( st, rec )
	&& ! Object.values( st.reads.widths ).some( ( at ) => at?.[ `${ rec.parent }:` ] && ! at[ `${ rec.parent }:` ].missing )
	&& ! st.db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND css_property IN ( 'gap', 'row-gap' )" ).get( st.flat[ rec.parent ]?.name ?? '' );

// The space a draft puts below a node's box that no setting reads from its element, added to its bottom margin: the draft parent's
// row gap on a zero margin where nothing writes that gap (`gapBelow`), and the room of the line the box sits on (`roomBelow`,
// both read by lib/fill-read.mjs::flexItemsInPage) unless the parent's gap already takes that margin's place (`st.margins`).
// Returns the draft's per-width values.
export function gapUnheld( st, rec, target, prop, draft ) {
	if ( 'margin-bottom' !== prop || '' !== target.slot ) {
		return draft;
	}
	const unwritten = gapUnwritten( st, rec );
	return Object.fromEntries( Object.entries( draft ).map( ( [ w, v ] ) => {
		const read = st.reads.widths[ w ]?.[ target.id ];
		const own = px( v );
		const room = st.margins?.get( rec.index )?.[ w ]?.includes( 'margin-bottom' ) ? 0 : read?.roomBelow ?? 0;
		const space = ( unwritten && 0 === own ? read?.gapBelow ?? 0 : 0 ) + room;
		if ( ! space || null === own ) {
			return [ w, v ];
		}
		const node = st.flat[ rec.index ];
		stoodIn.set( node, { ...stoodIn.get( node ), [ w ]: own + space } );
		return [ w, `${ own + space }px` ];
	} ) );
}

// Takes the bottom side out of the per-device margin at holder[ key ], and the setting with it where nothing else is left.
const dropBottom = ( holder, key ) => {
	const left = Object.entries( holder[ key ] ?? {} )
		.map( ( [ tier, { bottom, ...sides } ] ) => [ tier, sides ] )
		.filter( ( [ , sides ] ) => Object.keys( sides ).length );
	left.length ? ( holder[ key ] = Object.fromEntries( left ) ) : delete holder[ key ];
};

// A column gap written above such a node (a basket page's items column, written by the part reader after the node's margin) already
// spaces it, so its margin goes back to the draft's zero wherever it equals that gap: the two together would double the distance.
// A node that draws itself as a step of its host (`steps`: the checkout's gift step) takes the host's step margin like every other
// step, so its own margin is not written: the block's own would replace the host's.
export function dropGapTwins( { writes, flat, columns = gapColumns(), steps = stepBlocks() } ) {
	const under = ( node ) => ( node?.innerBlocks ?? [] ).flatMap( ( c ) => [ c, ...under( c ) ] );
	const TIERS = { 375: [ 'mobile', 'tablet', 'desktop' ], 768: [ 'tablet', 'desktop' ] };
	for ( const step of writes.filter( ( w ) => 'margin' === w.prop && steps.elements.includes( w.slot ) && ! w.state ) ) {
		for ( const node of under( flat[ step.index ] ).filter( ( n ) => stoodIn.has( n ) && steps.blocks.includes( n.name ) ) ) {
			const own = writes.filter( ( o ) => 'margin-bottom' === o.prop && flat[ o.index ] === node && '' === ( o.slot ?? '' ) );
			own.forEach( ( o ) => {
				writes.splice( writes.indexOf( o ), 1 );
				dropBottom( node.attributes, o.attr );
				writes.filter( ( x ) => flat[ x.index ] === node && x.attr === o.attr ).forEach( ( x ) => dropBottom( x, 'after' ) );
			} );
			const at = ( w ) => px( ( TIERS[ w ] ?? [ 'desktop' ] ).map( ( t ) => step.after?.[ t ]?.bottom ).find( ( v ) => undefined !== v ) );
			own.length && stoodIn.set( node, Object.fromEntries( Object.keys( stoodIn.get( node ) ).map( ( w ) => [ w, at( w ) ?? 0 ] ) ) );
		}
	}
	for ( const gap of writes.filter( ( w ) => 'gap' === w.prop && columns.includes( w.slot ) ) ) {
		const inside = new Set( under( flat[ gap.index ] ).filter( ( n ) => stoodIn.has( n ) ) );
		for ( const w of writes.filter( ( o ) => 'margin-bottom' === o.prop && inside.has( flat[ o.index ] ) ) ) {
			const marginOf = ( value ) => ( 'style' === w.attr ? value?.spacing?.margin : value );
			for ( const box of [ marginOf( flat[ w.index ].attributes?.[ w.attr ] ), marginOf( w.after ) ] ) {
				for ( const [ tier, sides ] of Object.entries( box ?? {} ) ) {
					const held = gap.after?.[ tier ] ?? ( 'mobile' === tier ? gap.after?.tablet : undefined ) ?? gap.after?.desktop;
					if ( sides?.bottom && px( sides.bottom ) === px( held ) ) {
						sides.bottom = '0px';
					}
				}
			}
		}
	}
}

// Returns the resolver's 'written' result, or null where the rule does not apply. h: { baselineFn, apply } as fillEquivalent's.
export function gapAsChildMargin( st, rec, target, prop, draft, h ) {
	if ( 'row-gap' !== prop || '' === target.slot ) {
		return null;
	}
	const cal = st.calFor( rec.name, rec );
	const widths = Object.keys( draft ).map( Number );
	const stacks = widths.map( ( w ) => [ w, stackAt( st, rec, target, w ) ] );
	if ( ! cal || ! widths.length || stacks.some( ( [ , s ] ) => ! s || s.length < 2 ) ) {
		return null;
	}
	// The gap is judged only where the children sit one under the other: side by side (a date circle beside its text on a
	// phone) a row gap spaces nothing, and each child's own margin is the value there.
	const stacked = stacks.filter( ( [ , s ] ) => s.slice( 1 ).every( ( x, i ) => x.r.y >= s[ i ].r.y + s[ i ].r.h - PX_TOL ) );
	if ( ! stacked.length ) {
		return null;
	}
	// The children above another one: the same elements at every width.
	const above = stacked[ 0 ][ 1 ].slice( 0, -1 ).map( ( x ) => x.t );
	const spaced = stacked.every( ( [ w, s ] ) => {
		const g = px( draft[ w ] );
		return null !== g && s.slice( 0, -1 ).every( ( x, i ) => x.t.id === above[ i ]?.id && Math.abs( s[ i + 1 ].r.y - ( x.r.y + x.r.h ) - g ) <= PX_TOL );
	} );
	if ( ! spaced ) {
		return null;
	}
	const gapWidths = new Set( stacked.map( ( [ w ] ) => w ) );
	const marginDraft = ( t ) => Object.fromEntries( widths.map( ( w ) => [ w, gapWidths.has( w ) ? draft[ w ] : st.reads.widths[ w ]?.[ t.id ]?.styles?.[ 'margin-bottom' ] ] ).filter( ( [ , v ] ) => undefined !== v ) );
	const results = above.map( ( t ) => {
		const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'margin-bottom', draft: marginDraft( t ), baseline: h.baselineFn( st, rec, cal, 'margin-bottom' ), slots: [ t.slot ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps, fontPx: {}, siblings: {} } );
		return { t, res };
	} );
	if ( results.some( ( { res } ) => 'written' !== res.status ) ) {
		return null;
	}
	const ref = refOf( st.flat[ rec.index ] );
	for ( const { t, res } of results ) {
		const before = st.out.writes.length;
		h.apply( st, rec, ref, { slot: t.slot }, 'margin-bottom', { ...res, how: 'equivalent:gap-as-margin' }, t.slot );
		st.out.writes.slice( before ).forEach( ( w ) => Object.assign( w, { from: { index: rec.index, slot: target.slot } } ) );
	}
	return { ...results.at( -1 ).res, condition: 'children-stacked' };
}
