// A declared height on a block that holds both a height and a minimum height (Spec 48 FR-48-8; Bean, 2026-12-04: minimum
// height preferred). The generic resolver writes a draft's `height` to the block's height setting. Where the draft's content
// fits inside the box at every read width and the box neither crops nor scrolls, a minimum height paints the same box and
// lets it grow when a client's content grows, so this pass moves the write to the block's minimum. The fixed height stays
// where only it paints the draft:
//   - the content is taller than the box at any read width (the draft overflows it), or its height is unknown;
//   - the box crops or scrolls (`overflow-y` other than visible);
//   - the height is not a plain length the draft declares at every read width (a percentage resolves against the parent's
//     height and a minimum of it does not; an expression or an undeclared height is a layout result);
//   - at any read width the box is a flex or grid item its parent stretches along the height axis (a flex row or a grid whose
//     effective alignment is stretch: the box's own align-self, else the parent's align-items, being stretch or normal; a
//     fixed height is not stretched, a minimum height grows to the tallest sibling), or its parent's layout was not read;
//     a flex column parent lays the height out along its main axis, so the box keeps the fixed height only where its
//     flex-grow is above 0 (a minimum height changes the basis the free space is shared from);
//   - an in-flow child of the box declares its height as a percentage at any read width (a percentage height resolves against
//     a fixed height and collapses against a minimum);
//   - the draft states a minimum of its own, the block has no minimum setting at rest on that element, or the minimum
//     cannot hold the value.
// The minimum is formatted and checked by the generic resolver (lib/fill-prop.mjs::resolveProperty). The node's attributes are
// copied once before any height write is touched: the minimum is asked with the height settings back at the value before
// Fill's first height write, and that copy returns whole when the minimum cannot hold the length. A unit write for the same
// element's height (`unit` rows) moves with the height. Returns { dropped (the height and height-unit writes removed, the same
// objects as in `writes`), writes (the minimum writes), notes }.
import { rowTarget, rectAt, reresolve, commit, WIDTHS } from './fill-regap.mjs';
import { calibratedAt, contentExtent, physical } from './fill-dimensions.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

// A length that means the same on a minimum as on a height: a number with an absolute, font or viewport unit.
const PLAIN_LENGTH = /^\d*\.?\d+(px|rem|em|vh|svh|lvh|dvh|vw|svw|lvw|dvw)$/i;
const VISIBLE = new Set( [ '', 'visible' ] );
const FLEX = /(^|-)flex$/;
const GRID = /(^|-)grid$/;
// Alignment values under which a flex or grid item is stretched along the cross (block) axis.
const STRETCHES = new Set( [ '', 'normal', 'stretch' ] );

// The target of the element holding `target`'s element: the parent node's root for a node's root element, the element one
// step up the slot path for an inner one (lib/fill-held.mjs::elementContext). Null at the top of the surface; undefined where
// the node holds no target for it.
export function holderTarget( nodes, rec, target ) {
	if ( '' === ( target.slot ?? '' ) ) {
		return null === rec.parent || undefined === rec.parent ? null : ( nodes[ rec.parent ]?.targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) );
	}
	const steps = target.slot.split( /\s*>\s*/ );
	return ( rec.targets || [] ).find( ( t ) => ( t.slot ?? '' ) === steps.slice( 0, -1 ).join( ' > ' ) );
}

// Why the box's parent lays it out so that a minimum height paints differently from the fixed height at one width, or null.
// parent: its read (null at the top of the surface, undefined where unread); own: the box's own styles.
export function layoutHold( parent, own ) {
	if ( null === parent ) {
		return null;
	}
	if ( undefined === parent || parent.missing || ! parent.styles ) {
		return 'the box\'s parent layout was not read';
	}
	const display = String( parent.layoutDisplay || parent.styles.display || '' ).trim();
	const align = String( own[ 'align-self' ] ?? '' ).trim();
	const effective = [ 'auto', '' ].includes( align ) ? String( parent.styles[ 'align-items' ] ?? '' ).trim() : align;
	if ( FLEX.test( display ) && 'column' === String( parent.styles[ 'flex-direction' ] ?? 'row' ).replace( /-reverse$/, '' ) ) {
		return parseFloat( own[ 'flex-grow' ] ) > 0 ? 'the box is an item of a flex column that grows along its height (flex-grow above 0)' : null;
	}
	if ( ( FLEX.test( display ) || GRID.test( display ) ) && STRETCHES.has( effective ) ) {
		return `the box is a ${ GRID.test( display ) ? 'grid' : 'flex' } item its parent stretches to the tallest item beside it (align ${ effective || 'normal' })`;
	}
	return null;
}

// The elements directly inside the box that a percentage height resolves against it: the child nodes' roots and the node's own
// targets one step below the box's slot.
function childTargets( nodes, rec, target ) {
	const at = ( target.slot ?? '' ) ? target.slot.split( /\s*>\s*/ ) : [];
	const inner = ( rec.targets || [] ).filter( ( t ) => {
		const steps = ( t.slot ?? '' ) ? t.slot.split( /\s*>\s*/ ) : [];
		return steps.length === at.length + 1 && at.every( ( x, i ) => x === steps[ i ] );
	} );
	return [ ...( rec.children || [] ).flatMap( ( i ) => ( nodes[ i ]?.targets || [] ).filter( ( t ) => '' === ( t.slot ?? '' ) ) ), ...inner ];
}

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
		const units = writes.filter( ( w ) => w.unit && 'height' === physical( w.prop ?? '' ) && ! w.state && w.node === ref && ( w.slot ?? '' ) === slot );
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
		const holder = holderTarget( nodes, rec, target );
		const held = widths.map( ( w ) => [ w, layoutHold( null === holder ? null : holder ? reads.widths?.[ w ]?.[ holder.id ] : undefined, reads.widths?.[ w ]?.[ target.id ]?.styles || {} ) ] ).filter( ( [ , why ] ) => why );
		if ( held.length ) {
			say( `and ${ [ ...new Set( held.map( ( [ , why ] ) => why ) ) ].join( ' / ' ) } (at ${ held.map( ( [ w ] ) => w ).join( ', ' ) }), so the fixed height stays` );
			continue;
		}
		const percent = childTargets( nodes, rec, target ).filter( ( t ) => WIDTHS.some( ( w ) => /%/.test( String( reads.declared?.[ w ]?.[ t.id ]?.height ?? '' ) ) && false !== reads.widths?.[ w ]?.[ t.id ]?.inFlow ) );
		if ( percent.length ) {
			say( 'and a child of the box declares its height as a percentage, which resolves against a fixed height and collapses against a minimum, so the fixed height stays' );
			continue;
		}
		// One copy of the node's attributes before any height write is touched. The minimum is asked with the height settings back
		// at the value before Fill's first height write (each setting's earliest `before`, whatever later writes did to it), and
		// the copy returns whole if the minimum cannot hold the length.
		const attributesBefore = structuredClone( node.attributes ?? {} );
		const first = new Map();
		for ( const w of [ ...own, ...units ].sort( ( a, b ) => writes.indexOf( a ) - writes.indexOf( b ) ) ) {
			first.has( w.attr ) || first.set( w.attr, w.before );
		}
		node.attributes ??= {};
		for ( const [ attr, before ] of first ) {
			if ( null === before || undefined === before ) {
				delete node.attributes[ attr ];
			} else {
				node.attributes[ attr ] = structuredClone( before );
			}
		}
		const res = reresolve( { rec, node, target, slot, prop: 'min-height', draft: declared, ctx, resolver } );
		if ( 'written' !== res.status && 'equal' !== res.status ) {
			Object.assign( node.attributes, attributesBefore );
			continue;
		}
		const why = 'and the content fits at every width, so it is the block\'s minimum (the box paints the same and grows with longer content)';
		'written' === res.status && commit( out, { rec, node, row: { node: ref, slot }, prop: 'min-height', res, how: 'height-floor', note: `the draft declares height ${ widths.map( ( w ) => declared[ w ] ).join( ' / ' ) } ${ why }` } );
		out.dropped.push( ...own, ...units );
		say( why );
	}
	return out;
}
