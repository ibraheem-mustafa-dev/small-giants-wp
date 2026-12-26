// Where a part sits, how it is turned and how it moves, as the values of a block's settings: the `from` kinds of a mode rule
// (lib/part-look-modes.mjs::evaluateModes) that read a place or a movement instead of words or paint.
//
//   from.tilt         { part }: the turn of the part in degrees to one decimal (negative turns left); an upright part writes nothing
//   from.inset        { part, within, axis }: how far the part stands from the nearer edge of the positioned box it sits in
//                     (`within`), across (`x`) or down (`y`), as the px length the draft's own left, right, top or bottom computes to; one
//                     length for every width that draws it, else a gap
//   from.shift        { part, axis, hover }: how far the part is moved from its place across or down, as a px length: at rest, or with
//                     `hover` when pointed at (`shifts`: hoverShiftsOf( intake records )); an unmoved part writes nothing
//   from.hoverStill   { part }: every copy's draft hover moves it and changes nothing else about it: the rule's `value`
//   from.spaceAbove   { part, under }: the space between the foot of `under` and the top of the part beneath it, as a px length; one
//                     length (to a pixel of rounding) for every width that draws both, else a gap
//                     With `toContent`, to the top of what the part holds: its own top border and padding count as space.
//   from.ownPadding   { part, side }: the padding the part holds on that side, as a px length, the same on every copy and width that
//                     draws it; none writes nothing
//   from.stickyBelow  { part }: how far below the draft's pinned header the part's own sticky `top` leaves it, as a px length (the part's
//                     `sticky:below` read, lib/fill-part-look-page.mjs::stickyBelowHeader), at the widest width that draws it pinned; a
//                     part that is not pinned there writes nothing
//   from.barAtRest    { part, button }: the rule's `value` where a width draws `part` inside the first screen before any scroll while
//                     `button` is below it (a bar that does not wait for its button to be scrolled past); anything else writes nothing
//   from.equalRow     { part }: how many copies each row of them holds where, at every width that draws them, the copies an element
//                     holds stand on one row in equal widths (to a pixel): { desktop: n }; rows of different sizes are a gap, anything else
//                     writes nothing
//   from.stripAcross  { part, holder }: every copy of `part` paints a ground and is as wide as the room inside the `holder` copy round
//                     it (to a pixel), at every width that draws them: true; anything else writes nothing
//   from.columns      { part }: the number of columns of the grid the draft draws the part as, per device, a tier only where it differs
//                     from the one above; a part that is no grid at the widest width writes nothing
//
// A part whose copies disagree is a gap: the setting holds one value for all of them. Pure: the reads in, the answer out
// ({ value, evidence } | { code } | { gap, evidence }).
import { transformMatrix } from './css-matrix.mjs';

const WIDTHS = [ 1440, 768, 375 ];
const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
const drawn = ( i ) => i?.box && i.box.w > 0 && i.box.h > 0;
const copies = ( reads, part, w ) => ( reads[ part ]?.[ w ] || [] ).filter( drawn );
const widest = ( reads, part ) => WIDTHS.map( ( w ) => copies( reads, part, w ) ).find( ( l ) => l.length ) || [];
const px = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;
const PX = /^-?\d*\.?\d+px$/;
// The height of the screen the draft is read on (lib/part-look-run.mjs).
const SCREEN = 900;

// The matrix a computed `transform` is, as its six numbers; `none` (or no reading) is no change.
function matrixOf( transform ) {
	const t = String( transform ?? '' ).trim();
	const m = /^matrix\(([^)]+)\)$/.exec( t );
	return m ? m[ 1 ].split( ',' ).map( Number ) : ( '' === t || 'none' === t ? [ 1, 0, 0, 1, 0, 0 ] : null );
}

// How far one copy is moved from its place: its `translate` and the shift in its `transform` together.
function movedBy( styles ) {
	const m = matrixOf( styles?.transform );
	const [ x = '0px', y = '0px' ] = String( styles?.translate ?? 'none' ).trim().replace( /^none$/, '' ).split( /\s+/ ).filter( Boolean );
	return m && PX.test( x ) && PX.test( y ) ? { x: m[ 4 ] + parseFloat( x ), y: m[ 5 ] + parseFloat( y ) } : null;
}

// One `transform` value of a record as a 4x4 matrix, however it is spelled. A whole `{{ }}` placeholder is a resting value the record
// cannot tell (read as no change) and `var(--x, fallback)` is its fallback; null where the value cannot be read.
function spelled( text ) {
	const t = String( text ?? 'none' ).trim().replace( /^\{\{[^}]*\}\}$/, 'none' );
	return transformMatrix( t.replace( /var\(\s*--[\w-]+\s*,\s*((?:[^()]|\([^()]*\))*)\)/g, '$1' ) );
}

// The `translate` property's value as { x, y }, or null where it is no px length.
function offsetOf( text ) {
	const [ x = '0px', y = '0px' ] = String( text ?? 'none' ).trim().replace( /^none$/, '' ).split( /\s+/ ).filter( Boolean ).map( ( v ) => ( '0' === v ? '0px' : v ) );
	return PX.test( x ) && PX.test( y ) ? { x: parseFloat( x ), y: parseFloat( y ) } : null;
}

// How far a hover's changed properties take an element from where it rests: `transform` and `translate` together, as { x, y }.
// Null where they move nothing, cannot be read, or also turn or grow the element between the two.
function hoverMoveOf( changed ) {
	const find = ( name ) => changed.find( ( p ) => name === p.property );
	if ( [ 'scale', 'rotate' ].some( ( name ) => find( name ) && String( find( name ).from ?? 'none' ) !== String( find( name ).to ) ) ) {
		return null;
	}
	const [ rest, over ] = [ 'from', 'to' ].map( ( side ) => {
		const t = find( 'transform' );
		const m = spelled( t?.[ side ] );
		const o = offsetOf( find( 'translate' )?.[ side ] );
		return m && o ? { m, x: m[ 12 ] + o.x, y: m[ 13 ] + o.y } : null;
	} );
	if ( ! rest || ! over || rest.m.some( ( v, i ) => ( i < 12 || 15 === i ) && Math.abs( v - over.m[ i ] ) > 0.001 ) ) {
		return null;
	}
	const [ x, y ] = [ over.x - rest.x, over.y - rest.y ].map( ( n ) => Math.round( n * 100 ) / 100 );
	return x || y ? { x, y } : null;
}

// The move a draft element makes on hover, from its css-transition records: a map `<component>|<template number>` -> { x, y, only },
// `only` where the hover changes nothing else about it.
export function hoverShiftsOf( records ) {
	const out = new Map();
	for ( const r of records || [] ) {
		if ( 'css-transition' !== r.mechanism || 'hover' !== r.trigger?.type ) {
			continue;
		}
		// A property the draft's logic sets (no `to`) or the press rule sets (`... :active`) is not the hover's.
		const changed = ( r.properties || [] ).filter( ( p ) => p.to && ! /:active$/.test( p.property ) );
		const move = hoverMoveOf( changed );
		for ( const tpl of [ r.element?.template_tpl_id ].flat().filter( ( v ) => null !== v && undefined !== v ) ) {
			move && out.set( `${ r.element.dc }|${ tpl }`, { ...move, only: changed.every( ( p ) => 'transform' === p.property || 'translate' === p.property ) } );
		}
	}
	return out;
}

const agreed = ( list ) => list.every( ( v ) => v === list[ 0 ] );
const split = ( part, list ) => ( { gap: 'the copies of the part differ and the block holds one value for all of them', evidence: `${ part }: ${ JSON.stringify( [ ...new Set( list ) ] ) }` } );

const READERS = {
	tilt( { part }, { reads } ) {
		const turns = widest( reads, part ).map( ( i ) => matrixOf( i.styles?.transform ) ).map( ( m ) => ( m ? Math.round( Math.atan2( m[ 1 ], m[ 0 ] ) * 1800 / Math.PI ) / 10 : null ) );
		if ( ! turns.length || turns.includes( null ) ) {
			return { code: 'notDrawn' };
		}
		if ( ! agreed( turns ) ) {
			return split( part, turns );
		}
		return turns[ 0 ] ? { value: turns[ 0 ], evidence: `the draft turns its ${ part } by ${ turns[ 0 ] } degrees` } : { code: 'upright' };
	},
	inset( { part, within, axis }, { reads } ) {
		const seen = WIDTHS.flatMap( ( w ) => copies( reads, part, w ).map( ( i ) => ( { i, frame: copies( reads, within, w ).find( ( f ) => String( i.key ).startsWith( `${ f.key }>` ) ) } ) ) ).filter( ( c ) => c.frame );
		if ( ! seen.length ) {
			return { code: 'notDrawn' };
		}
		const [ at, size, near, far ] = 'x' === axis ? [ 'x', 'w', 'left', 'right' ] : [ 'y', 'h', 'top', 'bottom' ];
		const lengths = seen.map( ( { i, frame } ) => {
			const v = String( i.styles?.[ i.box[ at ] + i.box[ size ] / 2 < frame.box[ at ] + frame.box[ size ] / 2 ? near : far ] ?? '' ).trim();
			return PX.test( v ) ? px( parseFloat( v ) ) : null;
		} );
		if ( lengths.includes( null ) ) {
			return { code: 'notPlaced' };
		}
		return agreed( lengths ) ? { value: lengths[ 0 ], evidence: `the draft's ${ part } stands ${ lengths[ 0 ] } from the nearer ${ 'x' === axis ? 'side' : 'top or bottom' } edge of its ${ within }` } : split( part, lengths );
	},
	spaceAbove( { part, under, toContent }, { reads } ) {
		// With `toContent`, to where the part's own contents start: its top border and padding are part of the space.
		const inner = ( i ) => ( toContent ? ( parseFloat( i.styles?.[ 'padding-top' ] ) || 0 ) + ( parseFloat( i.styles?.[ 'border-top-width' ] ) || 0 ) : 0 );
		const spaces = WIDTHS.map( ( w ) => [ copies( reads, part, w )[ 0 ], copies( reads, under, w )[ 0 ] ] ).filter( ( [ a, b ] ) => a && b ).map( ( [ a, b ] ) => Math.round( a.box.y + inner( a ) - b.box.y - b.box.h ) );
		if ( ! spaces.length || spaces.some( ( n ) => n < 0 ) ) {
			return { code: 'notPlaced' };
		}
		return spaces.every( ( n ) => Math.abs( n - spaces[ 0 ] ) <= 1 ) ? { value: px( Math.max( ...spaces ) ), evidence: `the draft's ${ part } starts ${ Math.max( ...spaces ) }px under its ${ under }` } : split( part, spaces );
	},
	ownPadding( { part, side }, { reads } ) {
		const lengths = WIDTHS.flatMap( ( w ) => copies( reads, part, w ) ).map( ( i ) => String( i.styles?.[ `padding-${ side }` ] ?? '' ).trim() );
		if ( ! lengths.length || lengths.some( ( v ) => ! PX.test( v ) ) ) {
			return { code: 'notDrawn' };
		}
		if ( ! agreed( lengths ) ) {
			return split( part, lengths );
		}
		return parseFloat( lengths[ 0 ] ) > 0 ? { value: px( parseFloat( lengths[ 0 ] ) ), evidence: `the draft's ${ part } holds ${ lengths[ 0 ] } of ${ side } padding` } : { code: 'none' };
	},
	shift( { part, axis, hover }, { reads, shifts } ) {
		const moves = widest( reads, part ).map( ( i ) => ( hover ? shifts?.get( `${ i.host }|${ i.tpl }` ) ?? null : movedBy( i.styles ) ) );
		if ( ! moves.length || moves.includes( null ) ) {
			return { code: hover ? 'noHover' : 'notDrawn' };
		}
		const lengths = moves.map( ( m ) => px( m[ axis ] ) );
		if ( ! agreed( lengths ) ) {
			return split( part, lengths );
		}
		return '0px' === lengths[ 0 ] ? { code: 'still' } : { value: lengths[ 0 ], evidence: `the draft moves its ${ part } ${ lengths[ 0 ] } ${ 'x' === axis ? 'across' : 'down' }${ hover ? ' when pointed at' : '' }` };
	},
	hoverStill( { part }, { reads, shifts } ) {
		const moves = widest( reads, part ).map( ( i ) => shifts?.get( `${ i.host }|${ i.tpl }` ) ?? null );
		return moves.length && moves.every( ( m ) => m?.only ) ? { evidence: `the draft's ${ part } only moves when pointed at (${ moves.length } read)` } : { code: 'noHover' };
	},
	stickyBelow( { part }, { reads } ) {
		const seen = widest( reads, part );
		if ( ! seen.length ) {
			return { code: 'notDrawn' };
		}
		const gaps = seen.map( ( i ) => String( i.styles?.[ 'sticky:below' ] ?? '' ).trim() );
		if ( gaps.some( ( g ) => ! g ) ) {
			return { code: 'notPinned' };
		}
		const lengths = gaps.map( ( g ) => px( parseFloat( g ) ) );
		if ( ! agreed( lengths ) ) {
			return split( part, lengths );
		}
		return parseFloat( lengths[ 0 ] ) > 0 ? { value: lengths[ 0 ], evidence: `the draft pins its ${ part } ${ lengths[ 0 ] } below its pinned header` } : { code: 'flush' };
	},
	barAtRest( { part, button }, { reads } ) {
		const shown = WIDTHS.some( ( w ) => {
			const [ bar, add ] = [ copies( reads, part, w )[ 0 ], copies( reads, button, w )[ 0 ] ];
			return !! bar && !! add && bar.box.y >= 0 && bar.box.y + bar.box.h <= SCREEN + 1 && add.box.y >= SCREEN;
		} );
		return shown ? { evidence: `the draft shows its ${ part } before any scroll, while its ${ button } is below the screen` } : { code: 'notAtRest' };
	},
	equalRow( { part }, { reads } ) {
		let count = null;
		for ( const w of WIDTHS ) {
			const groups = new Map();
			for ( const i of copies( reads, part, w ) ) {
				const holder = String( i.key ).replace( />[^>]*$/, '' );
				groups.set( holder, [ ...( groups.get( holder ) || [] ), i ] );
			}
			for ( const group of groups.values() ) {
				const [ first ] = group;
				if ( group.length < 2 || group.some( ( i ) => Math.abs( i.box.y - first.box.y ) > 1 || Math.abs( i.box.w - first.box.w ) > 1 ) ) {
					return { code: 'notEqualRow' };
				}
				if ( null !== count && group.length !== count ) {
					return split( part, [ count, group.length ] );
				}
				count = group.length;
			}
		}
		return count ? { value: { desktop: count }, evidence: `the draft keeps its ${ count } ${ part } copies in equal columns on one row at every width` } : { code: 'notDrawn' };
	},
	stripAcross( { part, holder }, { reads } ) {
		let seen = false;
		for ( const w of WIDTHS ) {
			for ( const i of copies( reads, part, w ) ) {
				const held = copies( reads, holder, w ).find( ( h ) => String( i.key ).startsWith( `${ h.key }>` ) );
				if ( ! held ) {
					return { code: 'notHeld' };
				}
				const room = held.box.w - [ 'padding-left', 'padding-right', 'border-left-width', 'border-right-width' ].reduce( ( sum, p ) => sum + ( parseFloat( held.styles?.[ p ] ) || 0 ), 0 );
				const ground = String( i.styles?.[ 'background-color' ] ?? '' );
				if ( Math.abs( i.box.w - room ) > 1 || '' === ground || 'transparent' === ground || /^rgba\(.*,\s*0\)$/.test( ground ) ) {
					return { code: 'notFilling' };
				}
				seen = true;
			}
		}
		return seen ? { value: true, evidence: `the draft paints a ground behind each ${ part } and runs it across the whole ${ holder }` } : { code: 'notDrawn' };
	},
	columns( { part }, { reads } ) {
		const value = {};
		let above = null;
		for ( const [ tier, w ] of TIERS ) {
			const counts = copies( reads, part, w ).map( ( i ) => ( /grid/.test( String( i.styles?.display ) ) && /px/.test( String( i.styles?.[ 'grid-template-columns' ] ) ) ? i.styles[ 'grid-template-columns' ].trim().split( /\s+/ ).length : null ) );
			if ( ! counts.length || counts.includes( null ) ) {
				if ( 'desktop' === tier ) {
					return { code: 'notGrid' };
				}
				continue;
			}
			if ( ! agreed( counts ) ) {
				return split( part, counts );
			}
			counts[ 0 ] !== above && ( value[ tier ] = counts[ 0 ] );
			above = counts[ 0 ];
		}
		return { value, evidence: `the draft lays its ${ part } out in ${ JSON.stringify( value ) } columns` };
	},
};

// The kind of a rule's `from` this module reads, or undefined.
export const placeKindOf = ( from ) => Object.keys( READERS ).find( ( k ) => from?.[ k ] );
export const placeRead = ( from, ctx ) => READERS[ placeKindOf( from ) ]( from[ placeKindOf( from ) ], ctx );
