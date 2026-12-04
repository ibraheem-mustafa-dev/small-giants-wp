// A declared height on a block that holds both a height and a minimum height (Spec 48 FR-48-8; Bean, 2026-12-04: minimum
// height preferred). The generic resolver writes a draft's `height` to the block's height setting. Where the draft's content
// fits inside the box at every read width and the box neither crops nor scrolls, a minimum height paints the same box and
// lets it grow when a client's content grows, so this pass moves the write to the block's minimum. The fixed height stays
// where only it paints the draft:
//   - the content is taller than the box at any read width (the draft overflows it), or its height is unknown;
//   - the box crops or scrolls (`overflow-y` other than visible);
//   - the height is not a plain length the draft declares at every read width (a percentage resolves against the parent's
//     height and a minimum of it does not; an expression or an undeclared height is a layout result);
//   - the draft states a minimum of its own, the block has no minimum setting at rest on that element, or the minimum
//     cannot hold the value.
// The minimum is formatted and checked by the generic resolver (lib/fill-prop.mjs::resolveProperty). Returns { dropped (the
// height writes removed, the same objects as in `writes`), writes (the minimum writes), notes }.
import { rowTarget, rectAt, reresolve, commit, WIDTHS } from './fill-regap.mjs';
import { calibratedAt, contentExtent, physical } from './fill-dimensions.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

// A length that means the same on a minimum as on a height: a number with an absolute, font or viewport unit.
const PLAIN_LENGTH = /^\d*\.?\d+(px|rem|em|vh|svh|lvh|dvh|vw|svw|lvw|dvw)$/i;
const VISIBLE = new Set( [ '', 'visible' ] );

export function heightFloorWrites( { nodes, flat, refOf, reads, db, writes, calFor = () => null, snapshot = null, resolver } ) {
	const out = { dropped: [], writes: [], notes: [] };
	const ctx = { reads, db, calFor, snapshot };
	const isHeight = ( w ) => 'height' === physical( w.prop ?? '' ) && ! w.state && ! w.unit;
	const boxes = new Map();
	for ( const w of writes.filter( isHeight ) ) {
		const key = `${ w.node }|${ w.slot ?? '' }`;
		boxes.set( key, [ ...( boxes.get( key ) || [] ), w ] );
	}
	for ( const own of boxes.values() ) {
		const { node: ref, slot = '', block } = own[ 0 ];
		const hit = rowTarget( { nodes, flat, refOf }, { node: ref, slot } );
		if ( ! hit ) {
			continue;
		}
		const { rec, target } = hit;
		const node = flat[ rec.index ];
		const cal = calFor( rec.name, rec );
		const statedFloor = writes.some( ( w ) => w.node === ref && ( w.slot ?? '' ) === slot && 'min-height' === physical( w.prop ?? '' ) && ! w.state );
		if ( statedFloor || ! calibratedAt( cal, slot, 'min-height' ) ) {
			continue;
		}
		const widths = WIDTHS.filter( ( w ) => Number.isFinite( rectAt( reads, target, w )?.h ) );
		const declared = Object.fromEntries( widths.map( ( w ) => [ w, String( reads.declared?.[ w ]?.[ target.id ]?.height ?? '' ).trim() ] ) );
		if ( ! widths.length || ! widths.every( ( w ) => PLAIN_LENGTH.test( declared[ w ] ) ) ) {
			continue;
		}
		const say = ( why ) => out.notes.push( `${ ref } ${ block }${ slot ? ` (${ slot })` : '' } height: the draft declares height ${ widths.map( ( w ) => declared[ w ] ).join( ' / ' ) } ${ why }` );
		const cropping = widths.map( ( w ) => [ w, String( reads.widths?.[ w ]?.[ target.id ]?.styles?.[ 'overflow-y' ] ?? '' ).trim() ] ).filter( ( [ , v ] ) => ! VISIBLE.has( v ) );
		if ( cropping.length ) {
			say( `on a box that crops or scrolls (overflow-y ${ [ ...new Set( cropping.map( ( [ , v ] ) => v ) ) ].join( ' / ' ) }), so the fixed height stays` );
			continue;
		}
		const taller = widths.map( ( w ) => [ w, contentExtent( { nodes, reads }, rec, target, 'h', w ), rectAt( reads, target, w ).h ] ).filter( ( [ , e, h ] ) => null === e || e > h + PX_TOL );
		if ( taller.length ) {
			say( `and the content is ${ taller.map( ( [ w, e, h ] ) => ( null === e ? `of unknown height at ${ w }` : `${ Math.round( e ) }px at ${ w } against a box of ${ Math.round( h ) }px` ) ).join( ', ' ) }, so the fixed height stays` );
			continue;
		}
		// The minimum is asked with the height setting back at its value before Fill wrote it, and that value returns if the
		// minimum cannot hold the length.
		const held = own.map( ( w ) => [ w.attr, node.attributes?.[ w.attr ] ] );
		for ( const w of own ) {
			if ( null === w.before || undefined === w.before ) {
				delete node.attributes[ w.attr ];
			} else {
				node.attributes[ w.attr ] = w.before;
			}
		}
		const res = reresolve( { rec, node, target, slot, prop: 'min-height', draft: declared, ctx, resolver } );
		if ( 'written' !== res.status && 'equal' !== res.status ) {
			held.forEach( ( [ attr, value ] ) => {
				node.attributes[ attr ] = value;
			} );
			continue;
		}
		const why = 'and the content fits at every width, so it is the block\'s minimum (the box paints the same and grows with longer content)';
		'written' === res.status && commit( out, { rec, node, row: { node: ref, slot }, prop: 'min-height', res, how: 'height-floor', note: `the draft declares height ${ widths.map( ( w ) => declared[ w ] ).join( ' / ' ) } ${ why }` } );
		out.dropped.push( ...own );
		say( why );
	}
	return out;
}
