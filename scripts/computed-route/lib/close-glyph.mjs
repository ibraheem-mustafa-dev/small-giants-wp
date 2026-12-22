// The geometry of a close glyph drawn as straight strokes, and the size and line thickness that draw a given cross with it: what
// lib/apply-chrome-closeicon.mjs (the nav drawer's close) and lib/fill-part-look.mjs (the basket's) both fit. A module of its own so
// either can import it without importing the other's route.
import fs from 'node:fs';
import { LUCIDE_FILE } from './fill-icon.mjs';

export const attr = ( tag, name ) => new RegExp( `\\b${ name }="([^"]*)"`, 'i' ).exec( tag )?.[ 1 ];

// The straight strokes of an svg as [x1, y1, x2, y2]: path data of the move, line, horizontal and vertical commands (absolute and
// relative; numbers after a move are lines) and line elements. null when any other shape or command is drawn.
export function strokes( svg ) {
	const out = [];
	for ( const m of svg.matchAll( /<path\b[^>]*>/gi ) ) {
		const d = attr( m[ 0 ], 'd' ) ?? '';
		if ( /[a-df-z]/i.test( d.replace( /[MLHVZ]/gi, '' ) ) ) {
			return null;
		}
		let at = null;
		for ( const seg of d.matchAll( /([MLHVZ])([^MLHVZ]*)/gi ) ) {
			const cmd = seg[ 1 ];
			const n = seg[ 2 ].trim().split( /[\s,]+/ ).filter( Boolean ).map( Number );
			if ( /z/i.test( cmd ) ) {
				continue;
			}
			const pair = /[ML]/i.test( cmd );
			if ( ! n.length || ( pair && n.length < 2 ) || n.some( ( v ) => ! Number.isFinite( v ) ) ) {
				return null;
			}
			const relative = cmd === cmd.toLowerCase();
			if ( ! at && ! /m/i.test( cmd ) ) {
				return null;
			}
			for ( let i = 0; i < n.length; i += pair ? 2 : 1 ) {
				const base = relative ? ( at ?? [ 0, 0 ] ) : null;
				const p = /h/i.test( cmd ) ? [ relative ? base[ 0 ] + n[ i ] : n[ i ], at[ 1 ] ]
					: /v/i.test( cmd ) ? [ at[ 0 ], relative ? base[ 1 ] + n[ i ] : n[ i ] ]
						: [ relative ? base[ 0 ] + n[ i ] : n[ i ], relative ? base[ 1 ] + n[ i + 1 ] : n[ i + 1 ] ];
				if ( at && ( ! /m/i.test( cmd ) || i > 0 ) ) {
					out.push( [ ...at, ...p ] );
				}
				at = p;
			}
		}
	}
	for ( const m of svg.matchAll( /<line\b[^>]*>/gi ) ) {
		const v = [ 'x1', 'y1', 'x2', 'y2' ].map( ( k ) => Number( attr( m[ 0 ], k ) ) );
		if ( v.some( ( x ) => ! Number.isFinite( x ) ) ) {
			return null;
		}
		out.push( v );
	}
	return /<(circle|rect|polyline|polygon|ellipse)\b/i.test( svg ) ? null : out;
}

// The Lucide icon's svg by name from the plugin's own icon file, or null.
export function lucideSvg( name, file = LUCIDE_FILE ) {
	const m = new RegExp( `^\\t\\t\\t'${ String( name ).replace( /[^a-z0-9-]/g, '' ) }'\\s*=>\\s*'(?:<!--.*?-->)?(<svg.*?</svg>)',$`, 'm' ).exec( fs.readFileSync( file, 'utf8' ) );
	return m ? m[ 1 ].replace( /\\'/g, "'" ) : null;
}

// The size and line thickness at which a glyph of straight strokes draws a cross `line` px thick whose ink is `ink` px wide (a text cross) or
// whose strokes are `bar` px long, ends included: { size, stroke } with `stroke` in the glyph's viewBox units. null where the glyph is not
// straight strokes or the line fills the whole ink.
export function crossFit( { svg, ink = null, bar = null, line } ) {
	const tag = /<svg\b[^>]*>/i.exec( svg ?? '' )?.[ 0 ] ?? '';
	const box = ( attr( tag, 'viewBox' ) ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	const list = svg ? strokes( svg ) : null;
	if ( 4 !== box.length || ! ( box[ 2 ] > 0 ) || ! list?.length || ! ( line > 0 ) ) {
		return null;
	}
	const extent = ( i ) => Math.max( ...list.flatMap( ( s ) => [ s[ i ], s[ i + 2 ] ] ) ) - Math.min( ...list.flatMap( ( s ) => [ s[ i ], s[ i + 2 ] ] ) );
	const longest = Math.max( ...list.map( ( [ a, b, c, d ] ) => Math.hypot( c - a, d - b ) ) );
	const cap = 'butt' === ( attr( tag, 'stroke-linecap' ) ?? 'butt' ) ? 0 : line;
	const drawn = null !== bar ? ( bar - cap ) / longest : ( ink - line ) / Math.max( extent( 0 ), extent( 1 ) );
	const size = Math.round( drawn * box[ 2 ] * 2 ) / 2;
	return size > 0 ? { size, stroke: Math.round( ( ( line * box[ 2 ] ) / size ) * 100 ) / 100 } : null;
}
