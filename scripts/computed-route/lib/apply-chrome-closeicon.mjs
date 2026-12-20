// The nav drawer's close glyph size (closeIconSize): the draft draws the cross as two rotated bars of a set length; the live glyph is
// the svg saved in the block's closeIcon (source custom), drawn in its viewBox and scaled to the size setting, so the size that gives
// a bar the draft's length is that length divided by the drawn stroke length per viewBox unit (its centreline plus one stroke width
// for round caps). The glyph geometry comes from the saved svg; a glyph that is not a saved custom svg of straight strokes is no-setting.
// A draft that draws the cross as text (a close button holding a cross character, no drawing) is sized by its ink: the size at which the
// live glyph's ink box (its strokes' extent plus one stroke width, over its viewBox: `inkShare`) is as wide as the text's ink box,
// measured on the draft (lib/apply-read.mjs::factsOf `ink`, the close button read as an aux element: `closeGlyph`). A read that carries
// no measured ink is a no-setting row: the ink of a character depends on the draft's font, so none is assumed.
// The thickness of the cross's lines (closeIconStrokeWidth) comes from the same read: the bars' declared height, or the measured thickness
// of the text's strokes (`ink.line`). The setting is in the glyph's own viewBox units, so size and thickness are solved together (crossFit):
// a glyph's ink is its strokes' extent at the size plus one painted line.
import fs from 'node:fs';
import { settle } from './apply-chrome-records.mjs';
import { LUCIDE_FILE, svgInkExtent } from './fill-icon.mjs';
import { TIER_WIDTHS } from './fill-prop.mjs';

const attr = ( tag, name ) => new RegExp( `\\b${ name }="([^"]*)"`, 'i' ).exec( tag )?.[ 1 ];

// The straight strokes of an svg as [x1, y1, x2, y2]: path data of the move, line, horizontal and vertical commands (absolute and
// relative; numbers after a move are lines) and line elements. null when any other shape or command is drawn.
function strokes( svg ) {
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

// Drawn length of the glyph's longest stroke per viewBox unit, or null when the svg's geometry cannot be read.
export function strokeLengthPerUnit( svg ) {
	const tag = /<svg\b[^>]*>/i.exec( svg )?.[ 0 ] ?? '';
	const box = ( attr( tag, 'viewBox' ) ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	const list = strokes( svg );
	if ( 4 !== box.length || ! ( box[ 2 ] > 0 ) || ! list?.length ) {
		return null;
	}
	const width = Number( attr( tag, 'stroke-width' ) ?? 1 );
	const cap = 'butt' === ( attr( tag, 'stroke-linecap' ) ?? 'butt' ) ? 0 : width;
	const longest = Math.max( ...list.map( ( [ a, b, c, d ] ) => Math.hypot( c - a, d - b ) ) );
	return ( longest + cap ) / box[ 2 ];
}

// The Lucide icon's svg by name from the plugin's own icon file, or null.
export function lucideSvg( name, file = LUCIDE_FILE ) {
	const m = new RegExp( `^\\t\\t\\t'${ String( name ).replace( /[^a-z0-9-]/g, '' ) }'\\s*=>\\s*'(?:<!--.*?-->)?(<svg.*?</svg>)',$`, 'm' ).exec( fs.readFileSync( file, 'utf8' ) );
	return m ? m[ 1 ].replace( /\\'/g, "'" ) : null;
}

// The points a straight-stroke path visits: M, L, H, V (absolute) and m, l, h, v (relative), an extra pair after M or L a line to. null when
// any other command (a curve, an arc) is drawn.
function pathPoints( d ) {
	const points = [];
	let at = [ 0, 0 ];
	for ( const seg of d.matchAll( /([MLHVZmlhvz])([^MLHVZmlhvz]*)/g ) ) {
		const cmd = seg[ 1 ];
		const n = seg[ 2 ].trim().split( /[\s,]+/ ).filter( Boolean ).map( Number );
		if ( n.some( ( v ) => ! Number.isFinite( v ) ) ) {
			return null;
		}
		const rel = cmd === cmd.toLowerCase();
		const step = 'h' === cmd.toLowerCase() || 'v' === cmd.toLowerCase() ? 1 : 2;
		for ( let i = 0; 'z' !== cmd.toLowerCase() && i + step <= n.length; i += step ) {
			const [ dx, dy ] = 'h' === cmd.toLowerCase() ? [ n[ i ], rel ? 0 : at[ 1 ] ] : 'v' === cmd.toLowerCase() ? [ rel ? 0 : at[ 0 ], n[ i ] ] : [ n[ i ], n[ i + 1 ] ];
			at = rel ? [ at[ 0 ] + dx, at[ 1 ] + dy ] : [ dx, dy ];
			points.push( at );
		}
	}
	return /[^MLHVZmlhvz\d\s,.eE+-]/.test( d ) ? null : points;
}

// The share of its box a glyph's ink fills. A glyph of straight strokes (M, L, H, V and line strokes) is its strokes' extent plus one stroke
// width (round caps; the width the svg's own tag states, 1 where it states none) over the viewBox side. Any other (curves, arcs, filled
// brand marks, circles, rects) is read by lib/fill-icon.mjs::svgInkExtent: the sampled outline widened by the stroke only where the mark is
// stroked. null when neither reads the svg (a transform, a use, no viewBox).
export function inkShare( svg ) {
	const tag = /<svg\b[^>]*>/i.exec( svg )?.[ 0 ] ?? '';
	const box = ( attr( tag, 'viewBox' ) ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	const points = [];
	let straight = true;
	for ( const m of svg.matchAll( /<path\b[^>]*>/gi ) ) {
		const got = pathPoints( attr( m[ 0 ], 'd' ) ?? '' );
		got ? points.push( ...got ) : ( straight = false );
	}
	for ( const m of svg.matchAll( /<line\b[^>]*>/gi ) ) {
		const v = [ 'x1', 'y1', 'x2', 'y2' ].map( ( k ) => Number( attr( m[ 0 ], k ) ) );
		v.every( Number.isFinite ) && points.push( [ v[ 0 ], v[ 1 ] ], [ v[ 2 ], v[ 3 ] ] );
	}
	if ( ! straight || ! points.length || /<(circle|rect|polyline|polygon|ellipse)\b/i.test( svg ) ) {
		const ink = svgInkExtent( svg );
		return ink ? Math.max( ink.w, ink.h ) / Math.max( ink.box[ 2 ], ink.box[ 3 ] ) : null;
	}
	if ( 4 !== box.length || ! ( box[ 2 ] > 0 ) ) {
		return null;
	}
	const xs = points.map( ( p ) => p[ 0 ] );
	const ys = points.map( ( p ) => p[ 1 ] );
	return ( Math.max( Math.max( ...xs ) - Math.min( ...xs ), Math.max( ...ys ) - Math.min( ...ys ) ) + Number( attr( tag, 'stroke-width' ) ?? 1 ) ) / box[ 2 ];
}

// The draft's close bars: two siblings inside the drawer, rotated plus and minus 45 degrees, each a set px long. Returns the length or null.
export const insideOf = ( inventory, target ) => ( e ) => {
	for ( let k = e.parentKey, hops = 0; k && hops < 12; hops++ ) {
		if ( k === target.tpl ) {
			return true;
		}
		k = inventory.find( ( p ) => p.key === k )?.parentKey;
	}
	return false;
};

export function draftBarLength( inventory, target ) {
	const within = insideOf( inventory, target );
	const bars = inventory.filter( ( e ) => 'span' === e.tag && /rotate\(-?45deg\)/.test( e.attrs?.style ?? '' ) && within( e ) );
	const sides = new Set( bars.map( ( e ) => /rotate\((-?)45deg\)/.exec( e.attrs.style )[ 1 ] ) );
	const lengths = [ ...new Set( bars.map( ( e ) => /(?:^|[\s;])width:\s*([\d.]+)px/.exec( e.attrs.style )?.[ 1 ] ) ) ];
	return 2 === sides.size && 1 === lengths.length && lengths[ 0 ] ? Number( lengths[ 0 ] ) : null;
}

// The height the draft's close bars share, or null: the thickness of the cross they draw.
export function draftBarHeight( inventory, target ) {
	const within = insideOf( inventory, target );
	const heights = [ ...new Set( inventory.filter( ( e ) => 'span' === e.tag && /rotate\(-?45deg\)/.test( e.attrs?.style ?? '' ) && within( e ) ).map( ( e ) => /(?:^|[\s;])height:\s*([\d.]+)px/.exec( e.attrs.style )?.[ 1 ] ) ) ];
	return 1 === heights.length && heights[ 0 ] ? Number( heights[ 0 ] ) : null;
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

// A button is the draft's close when its text is one cross character, or its accessible name (aria-label, title) or class says close.
const CROSS_CHARACTER = /^[\u00d7xX\u2715\u2716\u2717\u2718\u2573\u2a2f]$/;
const SAYS_CLOSE = /close/i;
export const isClose = ( e ) => CROSS_CHARACTER.test( String( e.words ?? '' ).trim() ) || [ e.attrs?.[ 'aria-label' ], e.attrs?.title, e.attrs?.class ].some( ( v ) => SAYS_CLOSE.test( String( v ?? '' ) ) );

// The draft's text cross: the first close button inside the drawer that holds one or two characters and no drawing, as its inventory
// record, or null (a "+" expander button, or a close drawn as an svg, is not one).
export function draftTextCross( inventory, target ) {
	const within = insideOf( inventory, target );
	const text = ( e ) => [ ...String( e.words ?? '' ).trim() ];
	return inventory.find( ( e ) => 'button' === e.tag && within( e ) && text( e ).length >= 1 && text( e ).length <= 2 && isClose( e ) && ! inventory.some( ( k ) => k.parentKey === e.key && /^(?:svg|img|picture|canvas)$/.test( k.tag ) ) ) ?? null;
}

// The close button as an aux element to read beside the drawer ({ key, tpl }), or none where the draft draws bars or no text cross.
export function closeGlyph( { target, clientData } ) {
	const inventory = clientData?.inventory ?? [];
	const cross = null === draftBarLength( inventory, target ) ? draftTextCross( inventory, target ) : null;
	return cross ? [ { key: `${ target.key ?? target.ref }~${ cross.key }`, tpl: cross.key, ink: true } ] : [];
}

const TIER_NAMES = Object.fromEntries( [ [ 0, 'desktop' ], [ 1, 'tablet' ], [ 2, 'mobile' ] ].map( ( [ i, t ] ) => [ TIER_WIDTHS[ i ], t ] ) );

// The size that draws the live glyph's ink as wide as the draft's text cross, per tier: { tier: px } for the tiers whose read carries a
// measured ink width, and the line thickness of the first tier that measured one (`stroke`, one value for every device).
function sizeByInk( { share, svg, aux } ) {
	const read = Object.values( aux ?? {} ).find( Boolean ) ?? {};
	const sizes = {};
	let stroke = null;
	for ( const [ w, tier ] of Object.entries( TIER_NAMES ) ) {
		const ink = Number( read[ w ]?.ink?.w );
		const fit = ink > 0 ? crossFit( { svg, ink, line: read[ w ].ink.line } ) : null;
		ink > 0 && ( sizes[ tier ] = fit?.size ?? Math.round( ( ink / share ) * 2 ) / 2 );
		stroke ??= fit?.stroke ?? null;
	}
	return { sizes, stroke };
}

// The row for the line thickness, or none where the read gave no line or the glyph already draws it.
function strokeRow( { saved, target, svg, stroke } ) {
	const own = Number( attr( /<svg\b[^>]*>/i.exec( svg )?.[ 0 ] ?? '', 'stroke-width' ) ?? 1 );
	return null === stroke || ( undefined === saved.closeIconStrokeWidth && stroke === own ) ? [] : [ settle( { prop: 'closeIconStrokeWidth', why: `${ target.tpl } the draft's close cross is drawn with lines ${ stroke } units thick on the glyph's grid (its own are ${ own })`, saved, writes: [ { attr: 'closeIconStrokeWidth', value: `${ stroke }px` } ] } ) ];
}

// The live close glyph's svg: the saved closeIcon's, the block's own Lucide x where none is saved, or null.
function liveSvg( saved ) {
	const icon = saved.closeIcon ?? { source: 'lucide', name: 'x' };
	return ( 'custom' === icon.source ? String( icon.svg ?? '' ) : 'lucide' === icon.source ? lucideSvg( icon.name ) : null ) || null;
}

function textCrossSize( { saved, target, cross, aux } ) {
	const svg = liveSvg( saved );
	const share = svg ? inkShare( svg ) : null;
	if ( ! share ) {
		return [ { status: 'no-setting', prop: 'closeIconSize', why: `${ target.tpl } the draft draws its close cross as text; the saved closeIcon's ink share is not readable from its svg, so the size that matches the text's ink is not known` } ];
	}
	const { sizes, stroke } = sizeByInk( { share, svg, aux } );
	if ( ! sizes.desktop ) {
		return [ { status: 'no-setting', prop: 'closeIconSize', why: `${ target.tpl } the draft draws its close cross as text (${ cross.key }) and the read holds no measured ink for it, which depends on the draft's font` } ];
	}
	const value = { ...( saved.closeIconSize ?? {} ), desktop: `${ sizes.desktop }px` };
	[ 'tablet', 'mobile' ].forEach( ( t ) => sizes[ t ] && ( sizes[ t ] !== sizes.desktop || saved.closeIconSize?.[ t ] ) && ( value[ t ] = `${ sizes[ t ] }px` ) );
	return [ settle( { prop: 'closeIconSize', why: `${ target.tpl } the draft close cross is text (${ cross.key }) whose measured ink fills ${ ( share * 100 ).toFixed( 1 ) }% of the saved glyph's size at ${ value.desktop }`, saved, writes: [ { attr: 'closeIconSize', value } ] } ), ...strokeRow( { saved, target, svg, stroke } ) ];
}

export function closeIconSize( { saved, target, clientData, aux } ) {
	const bar = draftBarLength( clientData?.inventory ?? [], target );
	if ( null === bar ) {
		const cross = draftTextCross( clientData?.inventory ?? [], target );
		return cross ? textCrossSize( { saved, target, cross, aux } ) : [];
	}
	const svg = liveSvg( saved );
	const per = svg ? strokeLengthPerUnit( svg ) : null;
	if ( ! per ) {
		return [ { status: 'no-setting', prop: 'closeIconSize', why: `${ target.tpl } the draft close glyph is two ${ bar }px bars; the close icon is not a drawing of straight strokes, so its drawn length per pixel of size is not in the saved settings` } ];
	}
	const fit = crossFit( { svg, bar, line: draftBarHeight( clientData?.inventory ?? [], target ) } );
	const px = `${ fit?.size ?? Math.round( ( bar / per ) * 2 ) / 2 }px`;
	const tiers = [ 'desktop', ...[ 'tablet', 'mobile' ].filter( ( t ) => saved.closeIconSize?.[ t ] ) ];
	const value = { ...( saved.closeIconSize ?? {} ), ...Object.fromEntries( tiers.map( ( t ) => [ t, px ] ) ) };
	return [ settle( { prop: 'closeIconSize', why: `${ target.tpl } the draft close bars are ${ bar }px long; the saved glyph draws ${ ( per * 100 ).toFixed( 1 ) }% of its size as stroke length, so ${ px } draws ${ bar }px`, saved, writes: [ { attr: 'closeIconSize', value } ] } ), ...strokeRow( { saved, target, svg, stroke: fit?.stroke ?? null } ) ];
}
