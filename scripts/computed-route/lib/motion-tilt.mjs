// The tilt recognisers of lib/motion-behaviours.mjs (Spec 48 FR-48-77): a script-written rotation from the pointer's
// position is Follow pointer (Spec 38A FR-38A-41), the pointer position it writes into custom properties for a highlight
// is that Follow pointer's glare layer, and a Web Animation back to no rotation on pointer leave is its reset.

import { props, nameOf, words, triggerOf, TIMES, NUMBER, number, round, durationOf, easingOf, compact } from './motion-record-text.mjs';
import { colourOf } from './motion-effect-element.mjs';

// Whether a pointer handler wrote the property from the pointer's position (an x and y in the element, or a client
// coordinate), as against a fixed value: the property's own formula and value only, never the rest of the statement
// that writes it (a fixed `pointer-events: none` beside it says nothing of this property).
export const fromPointer = ( p ) => /client[XY]|pointer|\bx\b[^.]*\by\b|\(x\b|\by\b/i.test( words( p.formula, p.to ) );

// The rotation's magnitude written as the pointer's distance from the centre times a factor
// (`Math.hypot(x - 0.5, y - 0.5) * 16`): the factor.
const HYPOT = new RegExp( `hypot\\(\\s*\\w+\\s*[-\\u2212]\\s*0?\\.5\\s*,\\s*\\w+\\s*[-\\u2212]\\s*0?\\.5\\s*\\)\\s*${ TIMES }\\s*${ NUMBER }`, 'i' );

// The tilt's largest angle, as SGS's follow-pointer layer holds it: per axis, reached at an edge (fx-follow-pointer.js
// turns each axis by up to `--sgs-tilt-max`, so a corner turns about √2 times as far). A rotation of the distance from
// the centre times a factor (`Math.hypot(x - 0.5, y - 0.5) * 16`) reaches an edge at half its factor (8deg) and a corner
// at √0.5 of it (11.3deg), as the per-axis maximum of 8 does; else a stated maximum (`max ≈ 11.3deg`) or a factor of
// degrees (`× 12deg`). Null when the formula states none of them.
function angleOf( f ) {
	const stated = number( new RegExp( `max\\s*[\\u2248~=]\\s*${ NUMBER }\\s*deg`, 'i' ).exec( f )?.[ 1 ] ) ?? number( new RegExp( `${ TIMES }\\s*${ NUMBER }\\s*deg`, 'i' ).exec( f )?.[ 1 ] );
	const k = number( HYPOT.exec( f )?.[ 1 ] );
	return null === k ? stated : Math.round( k * 0.5 * 10 ) / 10;
}

// Unless the element holds an edge of its own, fx-follow-pointer.js reaches the largest angle FOLLOW_EDGE in from each side
// of the box, where a draft's formula reaches it at the side itself: the angle saved is the draft's less that share, so the
// two turn alike across the card.
export const FOLLOW_EDGE = 0.05;
const followAngle = ( deg ) => null === deg ? null : Math.round( deg * ( 1 - 2 * FOLLOW_EDGE ) * 10 ) / 10;

// The angle written as nothing but the distance from the centre times a factor: HYPOT as one whole term of the rotation's
// text, no other term scaling it. BENT is what makes a formula's angle leave that straight line (a function, a power, a
// choice) or states a maximum of its own.
const WHOLE = new RegExp( String.raw`(?:^|=|\$\{|['"\x60]\s*\+)[\s(]*(?:Math\.)?${ HYPOT.source }[\s)]*(?:\.toFixed\(\s*\d*\s*\)[\s)]*)?(?:$|\}|\+\s*['"\x60]|deg)`, 'i' );
const BENT = /\b(?!hypot\b|toFixed\b)[a-z]\w*\s*\(|\*\*|\?|\bmax\b/i;

// The tilt values a rotation formula gives: { maxAngle, followEdge }. A straight line from the centre to the side holds the
// draft's own angle at the side itself (`followEdge` 0); every other formula its angle less FOLLOW_EDGE's share and no edge.
function tiltValuesOf( f ) {
	const straight = WHOLE.test( f ) && ! BENT.test( f );
	return { maxAngle: straight ? angleOf( f ) : followAngle( angleOf( f ) ), followEdge: straight ? 0 : null };
}

// A script-written rotation from the pointer's position: a tilt (the hover state's followPointer), with a glare layer
// when the same handler writes the pointer position into custom properties for a highlight. `glareValues` are read from
// the draft's glare layers (glareValuesOf); `rows` name what could not be read ({ field, reason }).
export function tiltOf( r, ctx = {} ) {
	const list = props( r );
	const rot = list.find( ( q ) => /^rotate$/.test( nameOf( q ) ) || ( 'transform' === nameOf( q ) && /rotate[xy]/i.test( words( q.formula, q.to ) ) ) );
	if ( 'js-style-write' !== r.mechanism || 'pointer-move' !== triggerOf( r ) || ! rot || ! fromPointer( rot ) ) {
		return null;
	}
	const f = words( rot.formula );
	const { maxAngle: angle, followEdge } = tiltValuesOf( f );
	const own = list.filter( ( q ) => /^--/.test( nameOf( q ) ) && fromPointer( q ) );
	const companions = ( ctx.records || [] ).filter( ( o ) => o !== r && pointerVarsOf( o ) && sameElement( o, r ) );
	const glare = own.length > 0 || companions.length > 0;
	const rows = null === angle ? [ { field: 'maxAngle', reason: `the tilt's formula "${ f }" states no largest angle Follow pointer can hold, so its own default angle stands` } ] : [];
	const read = glare ? glareValuesOf( r, ctx, [ ...own, ...companions.flatMap( props ) ].map( nameOf ) ) : { values: {}, hostValues: {}, rows: [] };
	return { hoverState: compact( { followEdge, followPointer: true, maxAngle: angle } ), glare, glareValues: read.values, hostValues: read.hostValues, rows: [ ...rows, ...read.rows ] };
}

// The highlight a glare layer paints, from its declared `background`: `radial-gradient( <shape> at <x> <y>, <colour>,
// <a colour at no alpha> <size>% )`. A declaration kept as written places it by one of `names` (the custom properties
// the glare position records write); one the fact record expanded has its `var()` fallbacks in their place, so there
// the layer is the one filling its element (absolute, no inset). { glareColour, glareOpacity, glareSize }, plus, for a
// layer the draft shows while the pointer is away, glareRestingOpacity / Left / Top. Null for any other element.
function glareLayerValues( style, names ) {
	const own = Object.fromEntries( style.map( ( [ n, v ] ) => [ n, String( v ).trim() ] ) );
	const [ name, value, kept ] = style.find( ( [ n ] ) => /^background(?:-image)?$/.test( n ) ) ?? [];
	const m = /^radial-gradient\((.*)\)$/i.exec( String( value ?? '' ).trim() );
	const args = m ? m[ 1 ].split( /,(?![^(]*\))/ ).map( ( x ) => x.trim() ) : [];
	const fills = 'absolute' === own.position && [ 'top', 'right', 'bottom', 'left' ].every( ( side ) => /^0(?:px)?$/.test( own[ side ] ?? own.inset ?? '' ) );
	const placed = 'unexpanded' === kept || /var\(/.test( args[ 0 ] ?? '' ) ? names.some( ( n ) => args[ 0 ]?.includes( `var(${ n }` ) ) : name && fills;
	if ( 3 !== args.length || ! placed ) {
		return null;
	}
	const first = /^(.*?\))(?:\s+0%)?$/.exec( args[ 1 ] );
	const last = /^(.*?\))\s+(\d*\.?\d+)%$/.exec( args[ 2 ] );
	const paint = first ? colourOf( first[ 1 ] ) : null;
	const fade = last ? colourOf( last[ 1 ] ) : null;
	if ( ! paint || ! fade || 0 !== fade.alpha ) {
		return null;
	}
	const at = /\bat\s+(?:var\([\w-]+\s*,\s*)?(-?[\d.]+)%\)?\s+(?:var\([\w-]+\s*,\s*)?(-?[\d.]+)%/.exec( args[ 0 ] );
	const shown = 'none' !== own.display && 'hidden' !== own.visibility ? round( paint.alpha * Number( own.opacity || 1 ) ) : 0;
	return {
		glareColour: paint.hex, glareOpacity: round( paint.alpha ), glareSize: Number( last[ 2 ] ),
		...( at && shown > 0 ? { glareRestingOpacity: shown, glareRestingLeft: Number( at[ 1 ] ), glareRestingTop: Number( at[ 2 ] ) } : {} ),
	};
}

// The glare values of a tilt from the draft's own glare layers: the child of each element carrying the hook the tilt
// record finds its element by, whose background is that highlight (`ctx.template`, lib/fill-behaviour.mjs::templateOf).
// `values` holds what every such layer states alike; `hostValues` each element's own, which the node written from it
// takes (the draft's cards need not agree). A host with no glare layer to read is a named row. With no template given
// nothing is read and no row is raised. { values, hostValues, rows: [ { field, reason } ] }.
function glareValuesOf( r, ctx, names ) {
	const elements = ctx.template?.elements;
	const hook = /\[(data-[a-z0-9-]+)\]/i.exec( words( r.element?.selector, r.trigger?.detail ) )?.[ 1 ];
	if ( ! elements || ! hook ) {
		return { values: {}, hostValues: {}, rows: [] };
	}
	const layerOf = ( key ) => Object.values( elements ).filter( ( e ) => e.parent === key ).map( ( e ) => glareLayerValues( e.style?.static || [], names ) ).find( Boolean ) ?? null;
	const read = Object.keys( elements ).filter( ( key ) => hook in ( elements[ key ].attrs || {} ) ).map( ( key ) => ( { key, values: layerOf( key ) } ) );
	const rows = read.filter( ( h ) => ! h.values ).map( ( h ) => ( { field: 'glare', reason: `the [${ hook }] element ${ h.key } has no glare layer painted as a radial highlight at the pointer position (${ names.join( ', ' ) }), so its glare's colour, strength and size are not read` } ) );
	const found = read.filter( ( h ) => h.values );
	const values = Object.fromEntries( Object.entries( found[ 0 ]?.values ?? {} ).filter( ( [ field, v ] ) => found.every( ( h ) => h.values[ field ] === v ) ) );
	return { values, hostValues: Object.fromEntries( found.map( ( h ) => [ h.key, h.values ] ) ), rows };
}

// Whether two records write the same element from the same handler: the same draft and element expression, written by
// the same function of the same file (a tilt's glare position is set by the handler that rotates it; an unrelated pointer
// write on the same element, from a handler of its own, is not its glare). Two records naming no function are not known
// to share a handler.
const sameElement = ( a, b ) => null != a.element?.selector && a.element.selector === b.element?.selector && ( a.element?.dc ?? null ) === ( b.element?.dc ?? null )
	&& null != a.source?.function && a.source.function === b.source?.function && ( a.source?.file ?? null ) === ( b.source?.file ?? null );

// A pointer handler that writes only custom properties, each from the pointer's position: a position for a highlight or
// a reveal to read. True or false.
function pointerVarsOf( r ) {
	const list = props( r );
	return 'js-style-write' === r.mechanism && 'pointer-move' === triggerOf( r ) && list.length > 0 && list.every( ( q ) => /^--/.test( nameOf( q ) ) && fromPointer( q ) );
}

// The glare of a tilt written by a handler of its own: pointer-written custom properties on the very element a tilt record
// rotates are the highlight position the glare layer reads (the tilt record carries the glare), never a cursor field.
// The tilt record's id, or null.
export function tiltGlareHostOf( r, ctx ) {
	if ( ! pointerVarsOf( r ) ) {
		return null;
	}
	return ( ctx.records || [] ).find( ( o ) => o !== r && sameElement( o, r ) && tiltOf( o ) )?.id ?? null;
}

// The spring back of a tilt: a Web Animation on pointer leave that returns the rotation to zero.
export function tiltResetOf( r ) {
	const p = props( r ).find( ( q ) => 'rotate' === nameOf( q ) );
	if ( 'pointer-leave' !== triggerOf( r ) || ! p || 'waapi' !== r.mechanism || ! /^(?:0 0 1 )?0(?:deg)?$|^0 0 1 0deg$/.test( String( p.to ).trim() ) ) {
		return null;
	}
	return { resetDuration: durationOf( r ), resetEasing: easingOf( r ) };
}
