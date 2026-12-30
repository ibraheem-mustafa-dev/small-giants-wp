// Looks of a part a block draws itself (a form control, a margin between its own parts, a fixed-size box) that the general
// writers do not carry.

import { LOOSE } from './slot-key.mjs';

// The widths a draft textarea read by one of these targets is an inline-block: the box it sits in keeps the room of its line under
// it, which a block box loses. The field saves that display on its textarea (lib/fill-residual-css.mjs), so the room is never also
// a margin under the field (lib/fill-resolve-element.mjs).
export function inlineTextarea( { reads, targets } ) {
	return Object.keys( reads.widths || {} ).filter( ( w ) => targets.some( ( t ) => {
		const at = reads.widths[ w ]?.[ t.id ];
		return 'textarea' === at?.form?.tag && 'inline-block' === ( at.styles?.display ?? at.layoutDisplay );
	} ) ).map( Number );
}

// The selector a textarea's own display is written on where the draft draws it inline-block; null for every other display row.
export function textareaBox( { prop, state, values, reads, target, slot } ) {
	if ( 'display' !== prop || state || ! /^\.[\w-]+$/.test( slot ) || ! values.length || ! values.every( ( v ) => 'inline-block' === String( v ).trim() ) ) {
		return null;
	}
	return inlineTextarea( { reads, targets: [ target ] } ).length ? `textarea${ slot }` : null;
}

// The margins along each axis, and the children each one stands between: after the first child, before the last.
const AXIS = {
	column: [ [ 'margin-top', ( i ) => i > 0 ], [ 'margin-bottom', ( i, n ) => i < n - 1 ] ],
	row: [ [ 'margin-left', ( i ) => i > 0 ], [ 'margin-right', ( i, n ) => i < n - 1 ] ],
};

// The axes a written gap spaces children along, by how the block's part lays them out.
function gapAxes( prop, look ) {
	const display = String( look?.display ?? '' );
	if ( /grid$/.test( display ) ) {
		return [ 'column-gap' !== prop && 'column', 'row-gap' !== prop && 'row' ].filter( Boolean );
	}
	if ( ! /flex$/.test( display ) ) {
		return [];
	}
	const axis = String( look[ 'flex-direction' ] ?? '' ).startsWith( 'column' ) ? 'column' : 'row';
	return 'gap' === prop || prop === ( 'column' === axis ? 'row-gap' : 'column-gap' ) ? [ axis ] : [];
}

// A margin the block itself puts between two children of a row or column is added to a gap written there, and a child the draft
// has no partner for is never read: its margin is written as nothing with the gap. Returns [ { slot, prop } ].
export function ownMarginsInGap( { prop, slot, cal, widths, targets, reads } ) {
	if ( ! /^(row-|column-)?gap$/.test( prop ) || slot.includes( '::' ) ) {
		return [];
	}
	const path = LOOSE( slot );
	const looks = new Map( Object.entries( cal?.elements || {} ).map( ( [ k, v ] ) => [ LOOSE( k ), v ] ) );
	const children = [ ...looks.keys() ].filter( ( k ) => {
		const rest = ! path ? k : k.startsWith( `${ path } > ` ) ? k.slice( path.length + 3 ) : '';
		return rest && ! rest.includes( ' > ' ) && ! rest.includes( '::' );
	} );
	const partnered = ( k ) => targets.some( ( t ) => LOOSE( t.slot ) === k && Object.values( reads.widths || {} ).some( ( at ) => at[ t.id ]?.styles ) );
	const out = new Map();
	for ( const width of widths ) {
		const at = 1920 === width ? 1440 : width;
		for ( const axis of gapAxes( prop, looks.get( path )?.[ at ] ) ) {
			children.forEach( ( k, i ) => {
				for ( const [ side, between ] of AXIS[ axis ] ) {
					if ( between( i, children.length ) && parseFloat( looks.get( k )[ at ]?.[ side ] ) > 0 && ! partnered( k ) ) {
						const child = ! path ? k : k.slice( path.length + 3 );
						out.set( `${ k } ${ side }`, { slot: `${ slot } > ${ child }`.replace( /^ > /, '' ), prop: side } );
					}
				}
			} );
		}
	}
	return [ ...out.values() ];
}
