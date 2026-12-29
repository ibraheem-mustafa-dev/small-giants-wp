// Icons for Fill (FR-48-39, the inline-SVG part): the one writer for a whole `<svg>` subtree. The draft's SVG reaches Fill
// as markup with its painted values resolved (lib/fill-read.mjs `svg`: the computed fill, stroke and stroke width on each
// drawing element, a colour equal to the icon's own colour as `currentColor`), and the block that draws it is `sgs/icon`:
// The source is decided from the draft's mark alone, never from the iconSource the node already holds (a skeleton-made brand
// icon, or a value an earlier write left):
//   1. a mark that is a registry brand glyph with its own SVG is that brand (iconSource "brand" and its brandName);
//   2. a stroke mark that is a Lucide icon drawn the way Lucide draws it (2 wide, round caps and joins) is that icon
//      (iconSource "lucide" and its iconName);
//   3. anything else is the client's own mark: iconSource "custom" and the sanitised markup as iconSvg, with iconFill for a
//      filled mark; a link binding the node holds stays.
// One exception to "decided from the mark alone": a node the skeleton made a Site Info brand row (a brandName with a link
// bound to `sgs/site-info`; its iconSource may already have been turned to another value by an earlier write of the same
// run, so it is not part of the test) stays that brand, iconSource "brand" written back, when the draft mark is that brand by the registry: its glyph, the host
// of the address the mark links to, or its name in the mark's title or label or in the aria-label the node already holds
// from the draft's link (a draft's icon links often point at `/` or `#`). A bound row is never re-pointed at another
// brand's glyph: a mark that is not that brand is case 3. A bound brand drawn as an outline other than the library's (the
// registry's SVG, else the Lucide icon it names, drawn Lucide's way) is case 3 too, the draft's own drawing with the Site
// Info link kept; a solid drawing of the brand keeps the library's glyph and is named in a note.
// The sanitiser is the block's own: the tags and attributes `sgs_svg_kses_allowed_tags()` keeps, read from
// plugins/sgs-blocks/includes/helpers-svg-kses.php; a tag it would drop (script, foreignObject, style, animation) is a named
// UNMAPPED row and is left out of the markup, never written for the page to discard.
// Returns { writes: [{ attr, value, merge }], unmapped: [{ property, value, slot, reason }], notes }.
import fs from 'node:fs';
import path from 'node:path';
import { SaxesParser } from 'saxes';
import { REPO } from './capabilities.mjs';
import { brandBySlug, brandOwnsAddress } from './brand-registry.mjs';

// The clone-coverage IDs this module writes (lib/clone-coverage.mjs::declaredWrites holds each entry's write to it).
export const COVERAGE_WRITES = [
	'svg:a',
	'svg:circle',
	'svg:clipPath',
	'svg:defs',
	'svg:desc',
	'svg:ellipse',
	'svg:feBlend',
	'svg:feColorMatrix',
	'svg:feComposite',
	'svg:feDisplacementMap',
	'svg:feGaussianBlur',
	'svg:feMerge',
	'svg:feMergeNode',
	'svg:feOffset',
	'svg:filter',
	'svg:g',
	'svg:image',
	'svg:line',
	'svg:linearGradient',
	'svg:marker',
	'svg:mask',
	'svg:path',
	'svg:pattern',
	'svg:polygon',
	'svg:polyline',
	'svg:radialGradient',
	'svg:rect',
	'svg:stop',
	'svg:svg',
	'svg:symbol',
	'svg:text',
	'svg:textPath',
	'svg:title',
	'svg:tspan',
	'svg:use',
];

const PLUGIN = path.join( REPO, 'plugins', 'sgs-blocks', 'includes' );
export const KSES_FILE = path.join( PLUGIN, 'helpers-svg-kses.php' );
export const LUCIDE_FILE = path.join( PLUGIN, 'lucide-icons.php' );
export const BRAND_FILE = path.join( PLUGIN, 'data', 'brand-registry.json' );

const SHAPES = [ 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon' ];
const GEOMETRY = [ 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points' ];
// What the draft's CSS decided that the markup no longer has a stylesheet for.
const DROPPED_ATTRS = [ 'class', 'style' ];

// The allowed tags and attributes of the block's sanitiser: { tag(lower case): Set(attribute, lower case) }, parsed from the
// PHP source so the writer keeps exactly what the page keeps. `$core_attrs` and `$presentation_attrs` are the shared sets.
let ksesCache = null;
export function allowedSvg( file = KSES_FILE ) {
	if ( ksesCache?.file === file ) {
		return ksesCache.allowed;
	}
	const src = fs.readFileSync( file, 'utf8' );
	const keys = ( text ) => [ ...text.matchAll( /'([A-Za-z0-9:_-]+)'\s*=>\s*true/g ) ].map( ( m ) => m[ 1 ].toLowerCase() );
	const [ head, body ] = src.split( /return\s+array\(/ );
	const presentation = new Set( keys( head.slice( head.indexOf( '$presentation_attrs' ), head.indexOf( '$core_attrs' ) ) ) );
	const core = new Set( [ ...presentation, ...keys( head.slice( head.indexOf( '$core_attrs' ) ) ) ] );
	const allowed = {};
	let tag = null;
	for ( const line of body.split( '\n' ) ) {
		const t = /^\t\t'([a-z0-9]+)'\s*=>/.exec( line );
		if ( t ) {
			tag = t[ 1 ];
			allowed[ tag ] = new Set();
		}
		if ( tag ) {
			keys( line ).forEach( ( k ) => allowed[ tag ].add( k ) );
			/\$core_attrs\b/.test( line ) && core.forEach( ( k ) => allowed[ tag ].add( k ) );
			/\$presentation_attrs\b/.test( line ) && presentation.forEach( ( k ) => allowed[ tag ].add( k ) );
		}
	}
	ksesCache = { file, allowed };
	return allowed;
}

const esc = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( /"/g, '&quot;' );

// Markup to a tree of { name, attrs, children, text } (XML: the draft's SVG is serialised as XML), or null when it is not well-formed.
function parseTree( markup ) {
	const parser = new SaxesParser( { xmlns: false } );
	const root = { children: [] };
	const stack = [ root ];
	let bad = false;
	parser.on( 'error', () => ( bad = true ) );
	parser.on( 'opentag', ( n ) => {
		const el = { name: n.name, attrs: { ...n.attributes }, children: [], text: '' };
		stack[ stack.length - 1 ].children.push( el );
		stack.push( el );
	} );
	parser.on( 'closetag', () => stack.pop() );
	parser.on( 'text', ( t ) => ( stack[ stack.length - 1 ].text += t ) );
	parser.write( markup ).close();
	return bad || 1 !== root.children.length ? null : root.children[ 0 ];
}

const render = ( el ) => `<${ el.name }${ Object.entries( el.attrs ).map( ( [ k, v ] ) => ` ${ k }="${ esc( v ) }"` ).join( '' ) }>${ el.text.trim() ? esc( el.text ) : '' }${ el.children.map( render ).join( '' ) }</${ el.name }>`;

// The tree kept by the block's sanitiser: drops tags it would drop (collected in `refused`, once each), the attributes it would
// drop, the draft's class and style (their effect is already in the resolved paint attributes) and a root width and height
// (the block sizes the icon). An address other than an in-document `#id` is dropped.
function clean( el, allowed, refused, top = true ) {
	const lower = el.name.toLowerCase();
	if ( ! allowed[ lower ] ) {
		refused.add( el.name );
		return null;
	}
	const attrs = {};
	for ( const [ k, v ] of Object.entries( el.attrs ) ) {
		const name = k.toLowerCase();
		const isRef = /^(?:xlink:)?href$/.test( name );
		if ( ! allowed[ lower ].has( name ) || DROPPED_ATTRS.includes( name ) || name.startsWith( 'on' ) || ( isRef && ! /^#/.test( v ) ) || ( top && [ 'width', 'height' ].includes( name ) ) ) {
			continue;
		}
		attrs[ k ] = String( v ).replace( /url\(\s*["']?(#[^)"']*?)["']?\s*\)/g, 'url($1)' );
	}
	return { ...el, attrs, children: el.children.map( ( c ) => clean( c, allowed, refused, false ) ).filter( Boolean ) };
}

// Draft SVG markup as the icon's sanitiser keeps it (well-formed, its tags and attributes allowed, class, style and a root
// width and height dropped), or null when nothing drawable is left.
export function keptSvg( markup, allowed = allowedSvg() ) {
	const tree = parseTree( String( markup ?? '' ) );
	const kept = tree ? clean( tree, allowed, new Set() ) : null;
	return kept && shapesOf( kept ).length ? render( kept ) : null;
}

// The size in pixels the draft's SVG states on its root (`width="15" height="15"`, `px` or none), or null when it states none,
// states only one side, states the two sides differently, or states a length that is not plain pixels. keptSvg drops the root's
// width and height (the block sizes the icon), so a stated size is read from the markup before it is kept.
export function statedSvgSize( markup ) {
	const tree = parseTree( String( markup ?? '' ) );
	const px = ( v ) => {
		const m = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec( String( v ?? '' ) );
		return m ? Number( m[ 1 ] ) : null;
	};
	const [ w, h ] = [ px( tree?.attrs?.width ), px( tree?.attrs?.height ) ];
	return null !== w && w > 0 && w === h ? w : null;
}

// The drawing elements of a tree in document order.
const shapesOf = ( el ) => [ ...( SHAPES.includes( el.name ) ? [ el ] : [] ), ...el.children.flatMap( shapesOf ) ];

// The shape signature of a mark: each drawing element's tag and geometry, so the same drawing matches however it is painted.
export function signature( root ) {
	return shapesOf( root ).map( ( s ) => `${ s.name }${ GEOMETRY.filter( ( g ) => g in s.attrs ).map( ( g ) => `${ g }=${ String( s.attrs[ g ] ).trim().replace( /\s+/g, ' ' ) }` ).join( ',' ) }` ).join( '|' );
}

let lucideCache = null;
// { signature: icon name } for every Lucide icon the block ships, read from includes/lucide-icons.php.
export function lucideSignatures( file = LUCIDE_FILE ) {
	if ( lucideCache?.file === file ) {
		return lucideCache.map;
	}
	const map = new Map();
	for ( const m of fs.readFileSync( file, 'utf8' ).matchAll( /^\t\t\t'([a-z0-9-]+)'\s*=>\s*'(?:<!--.*?-->)?(<svg.*?<\/svg>)',$/gm ) ) {
		const tree = parseTree( m[ 2 ].replace( /\\'/g, "'" ) );
		const sig = tree ? signature( tree ) : '';
		sig && ! map.has( sig ) && map.set( sig, m[ 1 ] );
	}
	lucideCache = { file, map };
	return map;
}

// The numbers and command letters of a path's `d` (or of any other geometry value), as tokens.
const geometryTokens = ( value ) => String( value ).match( /[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g ) || [];

// How far apart two drawing elements are: Infinity unless they are the same tag drawn with the same geometry attributes and, in a
// path, the same commands in the same order; else the largest difference between two matching numbers.
function shapeGap( a, b ) {
	if ( a.name !== b.name ) {
		return Infinity;
	}
	let gap = 0;
	for ( const k of GEOMETRY.filter( ( g ) => g in a.attrs || g in b.attrs ) ) {
		const [ x, y ] = [ geometryTokens( a.attrs[ k ] ?? '' ), geometryTokens( b.attrs[ k ] ?? '' ) ];
		for ( let i = 0; i < Math.max( x.length, y.length ); i++ ) {
			const [ nx, ny ] = [ Number( x[ i ] ), Number( y[ i ] ) ];
			if ( Number.isNaN( nx ) || Number.isNaN( ny ) ) {
				if ( x[ i ] !== y[ i ] ) {
					return Infinity;
				}
			} else {
				gap = Math.max( gap, Math.abs( nx - ny ) );
			}
		}
	}
	return gap;
}

// ---------------------------------------------------------------- outline matching

// The Lucide frame every outline is compared in: a mark drawn in another viewBox (a 20 by 20 pin) is scaled to it first.
const FRAME = 24;
const NUMBER = /[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g;

// The points an SVG arc passes through (SVG 1.1 F.6.5: end point to centre form), from (x1, y1) to (x2, y2).
function arcPoints( x1, y1, rx, ry, turn, large, sweep, x2, y2, steps = 16 ) {
	if ( ( x1 === x2 && y1 === y2 ) || 0 === rx || 0 === ry ) {
		return [ [ x2, y2 ] ];
	}
	const phi = ( turn * Math.PI ) / 180;
	const [ c, sn ] = [ Math.cos( phi ), Math.sin( phi ) ];
	const [ dx, dy ] = [ ( x1 - x2 ) / 2, ( y1 - y2 ) / 2 ];
	const [ px, py ] = [ c * dx + sn * dy, -sn * dx + c * dy ];
	let [ ax, ay ] = [ Math.abs( rx ), Math.abs( ry ) ];
	const grow = ( px * px ) / ( ax * ax ) + ( py * py ) / ( ay * ay );
	grow > 1 && ( ( ax *= Math.sqrt( grow ) ), ( ay *= Math.sqrt( grow ) ) );
	const num = ax * ax * ay * ay - ax * ax * py * py - ay * ay * px * px;
	const den = ax * ax * py * py + ay * ay * px * px;
	const k = ( large === sweep ? -1 : 1 ) * Math.sqrt( Math.max( 0, num / den ) );
	const [ cxp, cyp ] = [ ( k * ax * py ) / ay, ( -k * ay * px ) / ax ];
	const [ cx, cy ] = [ c * cxp - sn * cyp + ( x1 + x2 ) / 2, sn * cxp + c * cyp + ( y1 + y2 ) / 2 ];
	const angle = ( ux, uy, vx, vy ) => Math.atan2( ux * vy - uy * vx, ux * vx + uy * vy );
	const start = angle( 1, 0, ( px - cxp ) / ax, ( py - cyp ) / ay );
	let span = angle( ( px - cxp ) / ax, ( py - cyp ) / ay, ( -px - cxp ) / ax, ( -py - cyp ) / ay );
	! sweep && span > 0 && ( span -= 2 * Math.PI );
	sweep && span < 0 && ( span += 2 * Math.PI );
	return Array.from( { length: steps }, ( _, i ) => {
		const t = start + ( span * ( i + 1 ) ) / steps;
		return [ c * ax * Math.cos( t ) - sn * ay * Math.sin( t ) + cx, sn * ax * Math.cos( t ) + c * ay * Math.sin( t ) + cy ];
	} );
}

// The points along a path's `d`: its lines, curves (cubic, quadratic and their shorthands) and arcs, sampled, in the path's own units.
// Arc flags must be separated from their neighbours by a space or comma, as Lucide and design tools write them.
export function pathPoints( d, steps = 12 ) {
	const tokens = String( d ?? '' ).match( NUMBER ) || [];
	const out = [];
	let [ i, cmd, x, y, sx, sy, cx2, cy2, qx, qy ] = [ 0, '', 0, 0, 0, 0, null, null, null, null ];
	const next = () => Number( tokens[ i++ ] );
	const take = ( n ) => Array.from( { length: n }, next );
	const curve = ( f ) => Array.from( { length: steps }, ( _, k ) => f( ( k + 1 ) / steps ) );
	while ( i < tokens.length ) {
		/^[a-zA-Z]$/.test( tokens[ i ] ) && ( cmd = tokens[ i++ ] );
		const rel = cmd === cmd.toLowerCase();
		const upper = cmd.toUpperCase();
		const [ ox, oy ] = rel ? [ x, y ] : [ 0, 0 ];
		let reflected = false;
		if ( 'Z' === upper ) {
			out.push( [ sx, sy ] );
			[ x, y ] = [ sx, sy ];
		} else if ( 'M' === upper || 'L' === upper ) {
			const [ a, b ] = take( 2 );
			[ x, y ] = [ ox + a, oy + b ];
			'M' === upper && ( [ sx, sy ] = [ x, y ] );
			out.push( [ x, y ] );
			'M' === upper && ( cmd = rel ? 'l' : 'L' );
		} else if ( 'H' === upper ) {
			x = ox + next();
			out.push( [ x, y ] );
		} else if ( 'V' === upper ) {
			y = oy + next();
			out.push( [ x, y ] );
		} else if ( 'C' === upper || 'S' === upper ) {
			const [ a, b ] = 'C' === upper ? take( 2 ) : [ null, null ];
			const first = 'C' === upper ? [ ox + a, oy + b ] : null !== cx2 ? [ 2 * x - cx2, 2 * y - cy2 ] : [ x, y ];
			const [ c1, c2, e1, e2 ] = take( 4 );
			const [ p1, p2 ] = [ [ ox + c1, oy + c2 ], [ ox + e1, oy + e2 ] ];
			const [ x0, y0 ] = [ x, y ];
			out.push( ...curve( ( t ) => {
				const u = 1 - t;
				return [ u ** 3 * x0 + 3 * u * u * t * first[ 0 ] + 3 * u * t * t * p1[ 0 ] + t ** 3 * p2[ 0 ], u ** 3 * y0 + 3 * u * u * t * first[ 1 ] + 3 * u * t * t * p1[ 1 ] + t ** 3 * p2[ 1 ] ];
			} ) );
			[ cx2, cy2 ] = [ p1[ 0 ], p1[ 1 ] ];
			[ x, y ] = p2;
			reflected = true;
		} else if ( 'Q' === upper || 'T' === upper ) {
			const ctl = 'Q' === upper ? ( ( [ a, b ] ) => [ ox + a, oy + b ] )( take( 2 ) ) : null !== qx ? [ 2 * x - qx, 2 * y - qy ] : [ x, y ];
			const [ e1, e2 ] = take( 2 );
			const [ x0, y0, end ] = [ x, y, [ ox + e1, oy + e2 ] ];
			out.push( ...curve( ( t ) => {
				const u = 1 - t;
				return [ u * u * x0 + 2 * u * t * ctl[ 0 ] + t * t * end[ 0 ], u * u * y0 + 2 * u * t * ctl[ 1 ] + t * t * end[ 1 ] ];
			} ) );
			[ qx, qy ] = ctl;
			[ x, y ] = end;
		} else if ( 'A' === upper ) {
			const [ rx, ry, turn, large, sweep, e1, e2 ] = take( 7 );
			out.push( ...arcPoints( x, y, rx, ry, turn, 1 === large, 1 === sweep, ox + e1, oy + e2, steps + 4 ) );
			[ x, y ] = [ ox + e1, oy + e2 ];
		} else {
			return out;
		}
		! reflected && ( [ cx2, cy2 ] = [ null, null ] );
		! [ 'Q', 'T' ].includes( upper ) && ( [ qx, qy ] = [ null, null ] );
	}
	return out;
}

// The points along the outline of one drawing element, in its own units: a path, circle, ellipse, rect, line, polyline or polygon.
function shapePoints( el ) {
	const n = ( k ) => Number( el.attrs[ k ] ?? 0 );
	const ring = ( cx, cy, rx, ry ) => Array.from( { length: 32 }, ( _, k ) => [ cx + rx * Math.cos( ( k / 32 ) * 2 * Math.PI ), cy + ry * Math.sin( ( k / 32 ) * 2 * Math.PI ) ] );
	const along = ( pts ) => pts.flatMap( ( p, k ) => ( k ? Array.from( { length: 6 }, ( _, j ) => [ pts[ k - 1 ][ 0 ] + ( ( p[ 0 ] - pts[ k - 1 ][ 0 ] ) * ( j + 1 ) ) / 6, pts[ k - 1 ][ 1 ] + ( ( p[ 1 ] - pts[ k - 1 ][ 1 ] ) * ( j + 1 ) ) / 6 ] ) : [ p ] ) );
	switch ( el.name ) {
		case 'path':
			return along( pathPoints( el.attrs.d ) );
		case 'circle':
			return ring( n( 'cx' ), n( 'cy' ), n( 'r' ), n( 'r' ) );
		case 'ellipse':
			return ring( n( 'cx' ), n( 'cy' ), n( 'rx' ), n( 'ry' ) );
		case 'rect':
			return along( [ [ n( 'x' ), n( 'y' ) ], [ n( 'x' ) + n( 'width' ), n( 'y' ) ], [ n( 'x' ) + n( 'width' ), n( 'y' ) + n( 'height' ) ], [ n( 'x' ), n( 'y' ) + n( 'height' ) ], [ n( 'x' ), n( 'y' ) ] ] );
		case 'line':
			return along( [ [ n( 'x1' ), n( 'y1' ) ], [ n( 'x2' ), n( 'y2' ) ] ] );
		default: {
			const pts = ( String( el.attrs.points ?? '' ).match( /-?\d*\.?\d+/g ) || [] ).map( Number );
			const list = Array.from( { length: Math.floor( pts.length / 2 ) }, ( _, k ) => [ pts[ 2 * k ], pts[ 2 * k + 1 ] ] );
			return along( 'polygon' === el.name && list.length ? [ ...list, list[ 0 ] ] : list );
		}
	}
}

// The scale from a mark's own viewBox to the Lucide frame (a mark with no square viewBox is taken as drawn in the frame).
function frameScale( tree ) {
	const box = String( tree?.attrs?.viewBox ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	return 4 === box.length && box.every( Number.isFinite ) && box[ 2 ] > 0 && box[ 2 ] === box[ 3 ] ? { k: FRAME / box[ 2 ], x: box[ 0 ], y: box[ 1 ] } : { k: 1, x: 0, y: 0 };
}

// A stroke width in user units: a bare number or one in px; NaN for anything else (calc(), em, %, empty).
export const strokeWidthOf = ( raw ) => {
	const m = /^(\d+(?:\.\d+)?|\.\d+)(?:px)?$/.exec( String( raw ).trim() );
	return m ? Number( m[ 1 ] ) : NaN;
};

// The ink an svg mark draws, in the units of its viewBox: { w, h, box: [ x, y, w, h ] }, or null where the markup is not one svg with a
// viewBox and drawing elements, or draws through a transform, a use, an image or a nested viewport (whose geometry is then not the
// root's). The extent is the sampled outline of every drawing element (lines, curves and arcs included: shapePoints) widened by one stroke
// width where the mark is stroked (a stroke on the svg or on the element, other than none; width 1 where none is stated), so a filled
// brand mark and a Lucide stroke icon are both read as they draw. The one reader of a glyph's drawn extent: lib/apply-chrome-closeicon.mjs::
// inkShare is its share of the viewBox, lib/fill-glyph-ink.mjs sizes a glyph by it.
export function svgInkExtent( markup ) {
	const tree = parseTree( String( markup ?? '' ) );
	const box = String( tree?.attrs?.viewBox ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	if ( ! tree || 'svg' !== tree.name || 4 !== box.length || box.some( ( v ) => ! Number.isFinite( v ) ) || ! ( box[ 2 ] > 0 ) || ! ( box[ 3 ] > 0 ) ) {
		return null;
	}
	const all = [ tree, ...( ( n ) => { const out = []; const walk = ( e ) => e.children.forEach( ( c ) => { out.push( c ); walk( c ); } ); walk( n ); return out; } )( tree ) ];
	if ( all.some( ( e, i ) => ( i && 'svg' === e.name ) || [ 'use', 'image', 'foreignObject' ].includes( e.name ) || 'transform' in e.attrs ) ) {
		return null;
	}
	const shapes = shapesOf( tree );
	const points = shapes.flatMap( shapePoints ).filter( ( p ) => p.every( Number.isFinite ) );
	if ( ! shapes.length || ! points.length ) {
		return null;
	}
	const stroked = ( e ) => 'none' !== String( e.attrs.stroke ?? tree.attrs.stroke ?? 'none' ).trim();
	// A stroke width is a number of user units, bare or in px (a page read gives "2px"). Any other form (a calc(), em or % length, an empty
	// value) is no width this reader can resolve, so the extent is not read and the box stands.
	const widths = shapes.filter( stroked ).map( ( e ) => strokeWidthOf( e.attrs[ 'stroke-width' ] ?? tree.attrs[ 'stroke-width' ] ?? 1 ) );
	if ( widths.some( ( v ) => ! Number.isFinite( v ) ) ) {
		return null;
	}
	const line = Math.max( 0, ...widths );
	const [ xs, ys ] = [ points.map( ( p ) => p[ 0 ] ), points.map( ( p ) => p[ 1 ] ) ];
	return { x: Math.min( ...xs ) - line / 2, y: Math.min( ...ys ) - line / 2, w: Math.max( ...xs ) - Math.min( ...xs ) + line, h: Math.max( ...ys ) - Math.min( ...ys ) + line, box };
}

// Whether an svg mark draws its own ground: a filled shape that spans the whole viewBox (95% on both axes) with other shapes drawn on
// it (a badge: a green disc with a white tick). Such a mark is the icon's tile as much as its glyph, so its ink is not its size.
export function drawsOwnGround( markup ) {
	const tree = parseTree( String( markup ?? '' ) );
	const box = String( tree?.attrs?.viewBox ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	if ( ! tree || 'svg' !== tree.name || 4 !== box.length || box.some( ( v ) => ! Number.isFinite( v ) ) || ! ( box[ 2 ] > 0 ) || ! ( box[ 3 ] > 0 ) ) {
		return false;
	}
	const shapes = shapesOf( tree );
	return shapes.length > 1 && shapes.some( ( e ) => {
		if ( 'none' === String( e.attrs.fill ?? tree.attrs.fill ?? 'currentColor' ).trim() ) {
			return false;
		}
		const pts = shapePoints( e ).filter( ( p ) => p.every( Number.isFinite ) );
		const span = ( k ) => ( pts.length ? Math.max( ...pts.map( ( p ) => p[ k ] ) ) - Math.min( ...pts.map( ( p ) => p[ k ] ) ) : 0 );
		return span( 0 ) >= 0.95 * box[ 2 ] && span( 1 ) >= 0.95 * box[ 3 ];
	} );
}

const outlineCache = new WeakMap();
// A shape's outline points in the Lucide frame, cached on the shape.
function outlineOf( shape, scale ) {
	if ( ! outlineCache.has( shape ) ) {
		outlineCache.set( shape, shapePoints( shape ).filter( ( p ) => p.every( Number.isFinite ) ).map( ( [ px, py ] ) => [ ( px - scale.x ) * scale.k, ( py - scale.y ) * scale.k ] ) );
	}
	return outlineCache.get( shape );
}

// How far apart two outlines are: the largest distance from a point of either to the other outline (Hausdorff), Infinity for an empty one.
function outlineGap( a, b ) {
	if ( ! a.length || ! b.length ) {
		return Infinity;
	}
	const reach = ( from, to ) => Math.max( ...from.map( ( p ) => Math.min( ...to.map( ( q ) => Math.hypot( p[ 0 ] - q[ 0 ], p[ 1 ] - q[ 1 ] ) ) ) ) );
	return Math.max( reach( a, b ), reach( b, a ) );
}

let lucideShapesCache = null;
// { name, shapes } for every Lucide icon the block ships, read from includes/lucide-icons.php.
function lucideShapes( file = LUCIDE_FILE ) {
	if ( lucideShapesCache?.file === file ) {
		return lucideShapesCache.list;
	}
	const list = [];
	for ( const m of fs.readFileSync( file, 'utf8' ).matchAll( /^\t\t\t'([a-z0-9-]+)'\s*=>\s*'(?:<!--.*?-->)?(<svg.*?<\/svg>)',$/gm ) ) {
		const tree = parseTree( m[ 2 ].replace( /\\'/g, "'" ) );
		tree && list.push( { name: m[ 1 ], shapes: shapesOf( tree ) } );
	}
	lucideShapesCache = { file, list };
	return list;
}

// The Lucide icon a draft mark is drawn after: the one icon whose every drawing element has a counterpart in the mark (same tag,
// the same geometry attributes and path commands, every number within `tolerance` of the other, in any order of drawing), or null
// when none does, or two different icons are equally close. An exact drawing is found by lucideSignatures; this reads a hand-drawn
// copy of an icon (a circle of radius 7 and a path "m20 20-4-4" for Lucide's search). markup is the mark's `<svg>` source.
export function lucideNearest( markup, tolerance = 1, file = LUCIDE_FILE, outline = 0 ) {
	const tree = parseTree( String( markup ?? '' ) );
	const mine = tree ? shapesOf( tree ) : [];
	if ( ! mine.length ) {
		return null;
	}
	const scored = [];
	for ( const icon of sameCount( file, mine ) ) {
		const free = [ ...icon.shapes ];
		let worst = 0;
		for ( const s of mine ) {
			let best = -1;
			let bestGap = Infinity;
			free.forEach( ( c, i ) => {
				const g = shapeGap( s, c );
				g < bestGap && ( ( best = i ), ( bestGap = g ) );
			} );
			if ( best < 0 || bestGap > tolerance ) {
				worst = Infinity;
				break;
			}
			free.splice( best, 1 );
			worst = Math.max( worst, bestGap );
		}
		Number.isFinite( worst ) && scored.push( { name: icon.name, worst } );
	}
	const named = nearestOf( scored );
	return named ?? ( outline > 0 && ! scored.length ? lucideByOutline( tree, mine, outline, file ) : null );
}

// The Lucide icon whose drawing the mark follows though it is built from other commands (a pin drawn in a 20 by 20 box with
// smooth curves where Lucide uses arcs): every drawing element of the mark has an outline within `outline` units (of the 24 unit
// Lucide frame) of one of the icon's, and the mark scaled to that frame. The one icon that is nearest wins; two equally near, or
// none within the limit, name none.
function lucideByOutline( tree, mine, outline, file ) {
	const scale = frameScale( tree );
	const scored = [];
	for ( const icon of sameCount( file, mine ) ) {
		const free = [ ...icon.shapes ];
		let worst = 0;
		for ( const s of mine ) {
			const gaps = free.map( ( c ) => outlineGap( outlineOf( s, scale ), outlineOf( c, { k: 1, x: 0, y: 0 } ) ) );
			const best = gaps.indexOf( Math.min( ...gaps ) );
			if ( best < 0 || gaps[ best ] > outline ) {
				worst = Infinity;
				break;
			}
			worst = Math.max( worst, gaps[ best ] );
			free.splice( best, 1 );
		}
		Number.isFinite( worst ) && scored.push( { name: icon.name, worst } );
	}
	return nearestOf( scored );
}

// The Lucide icons drawn with as many elements as the mark.
const sameCount = ( file, mine ) => lucideShapes( file ).filter( ( icon ) => icon.shapes.length === mine.length );

// The name of the one nearest of the scored icons ({ name, worst }), or null when none scored or two are equally near.
function nearestOf( scored ) {
	scored.sort( ( a, b ) => a.worst - b.worst || ( a.name < b.name ? -1 : 1 ) );
	return scored.length && ( 1 === scored.length || scored[ 0 ].worst < scored[ 1 ].worst ) ? scored[ 0 ].name : null;
}

// { signature: brand slug } for each registry brand whose glyph is its own SVG, and { slug: signature } the other way round.
export function brandSignatures( file = BRAND_FILE ) {
	const bySig = new Map();
	const bySlug = new Map();
	for ( const b of JSON.parse( fs.readFileSync( file, 'utf8' ) ).brands || [] ) {
		const tree = b.glyph?.svg ? parseTree( b.glyph.svg ) : null;
		if ( tree ) {
			bySig.set( signature( tree ), b.slug );
			bySlug.set( b.slug, signature( tree ) );
		}
	}
	return { bySig, bySlug };
}

const num = ( v ) => ( Number.isFinite( parseFloat( v ) ) ? parseFloat( v ) : null );
const paintOf = ( s ) => ( { fill: s.attrs.fill ?? 'black', stroke: s.attrs.stroke ?? 'none' } );

// The kind of mark: 'stroke' (every drawing element is stroked and unfilled), 'filled' (none is stroked, every one is
// filled) or 'mixed'; and whether it is drawn the way Lucide draws (stroke width 2, round caps and joins).
export function markKind( root ) {
	const shapes = shapesOf( root );
	const paints = shapes.map( paintOf );
	const stroke = shapes.length && paints.every( ( p ) => 'none' === p.fill && 'none' !== p.stroke );
	const filled = shapes.length && paints.every( ( p ) => 'none' === p.stroke && 'none' !== p.fill );
	const lucideStyle = !! stroke && shapes.every( ( s ) => 2 === num( s.attrs[ 'stroke-width' ] ) && 'round' === s.attrs[ 'stroke-linecap' ] && 'round' === s.attrs[ 'stroke-linejoin' ] );
	return { kind: stroke ? 'stroke' : filled ? 'filled' : 'mixed', lucideStyle };
}

// Whether a mark is drawn as an outline: the kind 'stroke', or a 'mixed' mark whose stroked shapes are all unfilled and outnumber its
// filled shapes (an outline with a solid dot, a camera's ring and lens with its flash dot).
export function outlineLed( root ) {
	const { kind } = markKind( root );
	if ( 'stroke' === kind ) {
		return true;
	}
	const paints = shapesOf( root ).map( paintOf );
	const stroked = paints.filter( ( p ) => 'none' !== p.stroke );
	return 'mixed' === kind && stroked.length > 0 && stroked.every( ( p ) => 'none' === p.fill ) && stroked.length > paints.length - stroked.length;
}

// Which side of the label the draft draws the icon on (`svg.position`, read from where each paints), as the block's
// `iconPosition` setting when the block declares one: written when it differs from what the node holds or the setting's
// default; a position the setting's enum (when it lists values) does not hold is a named row.
function iconPosition( { svg, schema, attributes, out } ) {
	const spec = schema?.iconPosition;
	if ( ! svg?.position || ! spec ) {
		return;
	}
	if ( Array.isArray( spec.enum ) && ! spec.enum.includes( svg.position ) ) {
		out.unmapped.push( { property: 'svg', value: svg.position, slot: '', reason: `the draft draws the icon ${ svg.position } the label, and iconPosition holds only ${ spec.enum.join( ', ' ) }` } );
		return;
	}
	if ( svg.position !== ( attributes.iconPosition ?? spec.default ) ) {
		out.writes.push( { attr: 'iconPosition', value: svg.position, merge: 'replace' } );
		out.notes.push( `the draft draws the icon ${ svg.position } the label: iconPosition ${ svg.position }` );
	}
}

// The brand a skeleton-made Site Info row stands for (its brandName), or null for any other node.
const boundBrand = ( attributes ) => ( attributes.brandName && Object.values( attributes.metadata?.bindings || {} ).some( ( b ) => 'sgs/site-info' === b?.source ) ? String( attributes.brandName ) : null );

// The kind of mark the registry draws for a brand ('stroke', 'filled' or 'mixed', markKind), or null where its glyph is no SVG of its own.
function registryKind( slug ) {
	const svg = brandBySlug( slug )?.glyph?.svg;
	const tree = svg ? parseTree( svg ) : null;
	return tree ? markKind( tree ).kind : null;
}

// Whether a mark (its signature, its kind and whether it is drawn Lucide's way) is the drawing the block shows for a brand:
// the registry's own SVG, else the Lucide icon the registry names for it.
function drawsBrandGlyph( slug, sig, kind, lucideStyle ) {
	const glyph = brandBySlug( slug )?.glyph;
	if ( glyph?.svg ) {
		return brandSignatures().bySlug.get( slug ) === sig && registryKind( slug ) === kind;
	}
	const named = lucideStyle ? lucideShapes().find( ( i ) => i.name === glyph?.lucide ) : null;
	return !! named && signature( { name: 'svg', attrs: {}, children: named.shapes } ) === sig;
}

// Whether the draft mark is the registry brand `slug`: the mark links to an address the brand owns, or its title, label or the node's aria-label names it.
function markIsBrand( slug, tree, href, ariaLabel = '' ) {
	const brand = brandBySlug( slug );
	if ( ! brand ) {
		return false;
	}
	if ( brandOwnsAddress( brand, href ) ) {
		return true;
	}
	const names = [ brand.slug, brand.label ].filter( Boolean ).map( ( n ) => String( n ).toLowerCase() );
	const titles = [];
	const collect = ( el ) => {
		'title' === el.name.toLowerCase() && titles.push( el.text );
		el.children.forEach( collect );
	};
	collect( tree );
	return [ tree.attrs[ 'aria-label' ], ariaLabel, ...titles ].filter( Boolean ).some( ( t ) => names.includes( String( t ).trim().toLowerCase() ) );
}

// The paint of the drawing a draft icon's own outline sets on its svg element (fill, stroke and its line, the drawing's height and width)
// that a Custom CSS rule must not write onto the block's glyph: the registry's brand glyph and a written custom mark each carry their own
// paint, and the draft's outline paint over a solid registry mark gave a heavy solid shape with an extra stroke (two clients' social
// icons). Applies to an icon whose source is brand or custom, on the glyph's svg element, when the rows of that element show an outline
// (`fill: none`, or a stroke that paints); a solid draft mark's fill colour and size stay rules. `siblings`: the property and values
// each other row on the element states.
const OTHER_DRAWING_PAINT = /^(fill|fill-opacity|stroke|stroke-(width|linejoin|linecap|dasharray|dashoffset|miterlimit|opacity)|height|width|aspect-ratio)$/;
const ON_GLYPH_SVG = /(^|\s>\s|\s)(svg|\.[\w-]+__svg)$/;
export function otherDrawingPaint( { attributes, slot, prop, siblings } ) {
	if ( ! [ 'brand', 'custom' ].includes( attributes?.iconSource ) || ! ON_GLYPH_SVG.test( String( slot ?? '' ).trim() ) || ! OTHER_DRAWING_PAINT.test( prop ) ) {
		return null;
	}
	const none = ( v ) => 'none' === String( v ).trim().toLowerCase();
	const outline = siblings.some( ( { property, values } ) => ( 'fill' === property && values.length > 0 && values.every( none ) ) || ( 'stroke' === property && values.some( ( v ) => ! none( v ) ) ) );
	return outline ? `the draft draws an outline, and the ${ attributes.iconSource } glyph is another drawing with its own paint` : null;
}

// The icon a draft mark is for a block whose icon is one drawing beside the label (the form's button icon): { slug } for a Lucide
// icon drawn the way Lucide draws it (the test iconDecisions' lucide branch applies), { svg } for any other drawing that is drawable
// (the markup the icon's sanitiser keeps, the way sgs/button's `iconSvg` holds it), or { reason } for markup that does not parse or
// holds no drawing element the sanitiser keeps.
export function navIconOf( markup ) {
	const tree = markup ? parseTree( markup ) : null;
	const kept = tree ? clean( tree, allowedSvg(), new Set() ) : null;
	if ( ! kept || ! shapesOf( kept ).length ) {
		return { reason: 'the draft icon has no drawing element the icon keeps' };
	}
	const { lucideStyle } = markKind( kept );
	const slug = lucideStyle ? lucideSignatures().get( signature( kept ) ) : null;
	return slug ? { slug } : { svg: render( kept ) };
}

// The settings iconDecisions can write: the icon's source, its brand, its Lucide name, its own markup, whether the markup is
// filled and which side of the label it sits. The decisions write nothing for a block that declares no `iconSvg`, and only
// the settings the block declares; lib/content-coverage.mjs asks here which settings a re-clone writes.
export const ICON_SETTINGS = [ 'iconSource', 'brandName', 'iconName', 'iconSvg', 'iconFill', 'iconPosition' ];
export const iconSettings = ( schema ) => ( schema && 'iconSvg' in schema ? ICON_SETTINGS.filter( ( a ) => a in schema ) : [] );

// svg: the element's read ({ markup, position }) or null. schema: the block's settings. attributes: what the node already holds.
// href: the address the mark links to in the draft (or ''), the evidence a Site Info brand row is that brand. requireSvg
// false reads a mark for settings that hold no `iconSvg` (a list item's iconSource and iconName, lib/fill-list-marker.mjs):
// a mark that is neither a brand nor a Lucide icon is then a named row.
export function iconDecisions( { svg, schema, attributes = {}, allowed = null, href = '', requireSvg = true } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	if ( ! svg?.markup || ! ( requireSvg ? iconSettings( schema ).length : ICON_SETTINGS.some( ( a ) => a in ( schema || {} ) ) ) ) {
		return out;
	}
	const tree = parseTree( svg.markup );
	if ( ! tree ) {
		out.unmapped.push( { property: 'svg', value: String( svg.markup ).slice( 0, 60 ), slot: '', reason: 'the draft SVG is not well-formed markup, so no icon is written' } );
		return out;
	}
	const refused = new Set();
	const kept = clean( tree, allowed || allowedSvg(), refused );
	for ( const name of [ ...refused ].sort() ) {
		out.unmapped.push( { property: 'svg', value: `<${ name }>`, slot: '', reason: `<${ name }> is not kept by the icon's sanitiser (sgs_svg_kses_allowed_tags), so it is left out of the written markup` } );
	}
	if ( ! kept || ! shapesOf( kept ).length ) {
		out.unmapped.push( { property: 'svg', value: '<svg>', slot: '', reason: 'the draft SVG has no drawing element the icon keeps (path, circle, ellipse, rect, line, polyline, polygon)' } );
		return out;
	}
	const sig = signature( kept );
	const { kind, lucideStyle } = markKind( kept );
	// Only a setting the node's own block declares is written; any other is a named row (a button drawing an inline icon
	// holds its own icon settings, not the icon block's).
	// `decided` holds every value the draft's mark settles, written or already held, so no styling answer changes it.
	out.decided = {};
	const put = ( attr, value ) => {
		if ( ! ( attr in schema ) ) {
			out.unmapped.push( { property: 'svg', value: attr, slot: '', reason: `the block declares no ${ attr }, so the draft icon's ${ attr } is not written` } );
			return;
		}
		out.decided[ attr ] = value;
		if ( JSON.stringify( attributes[ attr ] ) !== JSON.stringify( value ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		}
	};
	const bound = boundBrand( attributes );
	const keepsBrand = bound && ( brandSignatures().bySig.get( sig ) === bound || markIsBrand( bound, tree, href, attributes.ariaLabel ) );
	// An outline (see outlineLed) the draft draws for a brand that the library draws otherwise is written as the draft's own mark (iconSource
	// custom), which keeps the Site Info link and the colour mode: the library glyph would show another shape or another line weight.
	const otherOutline = !! keepsBrand && outlineLed( kept ) && ! drawsBrandGlyph( bound, sig, kind, lucideStyle );
	const brand = bound ? null : brandSignatures().bySig.get( sig );
	const lucide = lucideStyle ? lucideSignatures().get( sig ) : null;
	if ( keepsBrand && ! otherOutline ) {
		put( 'iconSource', 'brand' );
		! drawsBrandGlyph( bound, sig, kind, lucideStyle ) && out.notes.push( `the draft draws its own ${ bound } glyph; the icon is bound to Site Info, so it stays the ${ bound } brand icon and the registry glyph shows` );
	} else if ( brand ) {
		put( 'iconSource', 'brand' );
		put( 'brandName', brand );
	} else if ( lucide && ! otherOutline ) {
		put( 'iconSource', 'lucide' );
		put( 'iconName', lucide );
	} else {
		put( 'iconSource', 'custom' );
		put( 'iconSvg', render( kept ) );
		'filled' === kind && 'iconFill' in schema && put( 'iconFill', true );
		'mixed' === kind && out.notes.push( 'the draft SVG mixes stroked and filled shapes, so it is written as the client\'s own mark with its painted values kept' );
	}
	iconPosition( { svg, schema, attributes, out } );
	return out;
}
