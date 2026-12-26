// A setting that holds ONE track of the block's own grid template (a media or sidebar column beside a flexible one). The record
// tried it with single lengths only (lib/setting-record.mjs::holdsOneTrack), so the draft's track list is never written into it:
// the setting takes its own track's share of the draft's list. Its track is the one the element the setting also sizes stands in
// (a child of the grid the record also lists for the setting); without one, the single track the draft declares as a fixed length. A list the track
// cannot be told apart in, or one with more than two tracks, is not written.
import { paintedProps } from './css-families.mjs';
import { listedTracks } from './normalise.mjs';

const TIER_OF = { 375: 'mobile', 768: 'tablet', 1440: 'desktop' };
const FIXED = /^-?\d*\.?\d+(px|em|rem|%|vw|vh|ch)$/;
const boxOf = ( s ) => s?.layoutRect || s?.rect;
const px = ( v ) => parseFloat( v ) || 0;

// The one-track setting that alone paints the column template at a slot, or null.
export function oneTrackSetting( cal, slot ) {
	const hits = Object.entries( cal?.settings || {} ).filter( ( [ , e ] ) => paintedProps( e ).includes( 'grid-template-columns' ) && ( e.slots || [] ).includes( slot ) );
	return 1 === hits.length && hits[ 0 ][ 1 ].oneTrack ? hits[ 0 ][ 0 ] : null;
}

// Which of two used tracks the element at `box` stands in, from its centre.
function trackAt( box, holder, styles, tracks ) {
	const centre = box.x + box.w / 2 - boxOf( holder ).x - px( styles[ 'padding-left' ] ) - px( styles[ 'border-left-width' ] );
	return centre < tracks[ 0 ] + px( styles[ 'column-gap' ] ) / 2 ? 0 : 1;
}

/**
 * The length the setting holds at one width: the draft's own track, as the fixed length the draft declares, else its share
 * against the other (flexible) track in `fr`.
 *
 * @param {Object} o
 * @param {string} o.used      The computed track list ("528px 432px").
 * @param {string} o.declared  The list the draft's code declares, or undefined.
 * @param {number} o.index     The setting's track, or null when no element says.
 * @return {?string} The value, or null when the track cannot be told.
 */
export function trackLength( { used, declared, index } ) {
	const tracks = String( used ?? '' ).trim().split( /\s+/ ).map( ( t ) => ( /^\d*\.?\d+px$/.test( t ) ? parseFloat( t ) : NaN ) );
	if ( 2 !== tracks.length || tracks.some( ( t ) => ! ( t > 0 ) ) ) {
		return null;
	}
	const list = listedTracks( declared );
	const fixed = 2 === list?.length ? [ 0, 1 ].filter( ( i ) => FIXED.test( list[ i ] ) ) : [];
	const own = index ?? ( 1 === fixed.length ? fixed[ 0 ] : null );
	if ( null === own ) {
		return null;
	}
	return fixed.includes( own ) ? list[ own ] : `${ Math.round( ( tracks[ own ] / tracks[ 1 - own ] ) * 1000 ) / 1000 }fr`;
}

/**
 * The write for a column template read at a slot a one-track setting paints.
 *
 * @return {?Object} null when the setting at the slot is not a one-track one; else { attr, value, widths, unheld }, `value`
 *                   null when no width gave a length.
 */
export function oneTrackWrite( { st, cal, rec, target, draft, declared } ) {
	const attr = oneTrackSetting( cal, target.slot );
	if ( ! attr ) {
		return null;
	}
	// The record's slots name the grids and the child the setting sizes (`entry 1`, `entry 1 > media`).
	const slots = cal.settings[ attr ].slots;
	const sized = slots.flatMap( ( s ) => slots.filter( ( child ) => child.startsWith( `${ s } > ` ) ).map( ( child ) => child.slice( s.length ) ) );
	const element = rec.targets.find( ( t ) => ! t.state && sized.some( ( tail ) => t.slot === `${ target.slot }${ tail }` ) );
	const value = { ...( st.flat[ rec.index ].attributes?.[ attr ] || {} ) };
	const widths = [];
	const unheld = [];
	for ( const [ w, used ] of Object.entries( draft ) ) {
		const holder = st.reads.widths?.[ w ]?.[ target.id ];
		const at = element ? st.reads.widths?.[ w ]?.[ element.id ] : null;
		const tracks = String( used ).trim().split( /\s+/ ).map( parseFloat );
		const index = at && ! at.missing && boxOf( at ) && boxOf( holder ) ? trackAt( boxOf( at ), holder, holder.styles || {}, tracks ) : null;
		const length = trackLength( { used, declared: declared?.[ w ]?.[ target.id ]?.[ 'grid-template-columns' ], index } );
		if ( null === length || ! TIER_OF[ w ] ) {
			// A stacked width (one track, or none) has no column to size.
			tracks.length > 1 && unheld.push( Number( w ) );
			continue;
		}
		value[ TIER_OF[ w ] ] = length;
		widths.push( Number( w ) );
	}
	return { attr, value: widths.length ? value : null, widths, unheld };
}
