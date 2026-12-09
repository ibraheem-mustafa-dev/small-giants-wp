// A strip the draft draws along one edge of a block is that block's border on that side (Bean, 2026-12-09: a footer's
// coloured top bar is the footer's own top border, never a layer of its own nor the top row's border).
//
// The criterion is the draft's structure, for any block and any side: an element that holds nothing (no words, no children),
// placed absolutely (never fixed) by its parent at every width it is drawn, flush against one edge of the parent and spanning
// the parent's whole length on that edge, no thicker than rules.edgeBorder.maxThicknessPx and as thick at every width,
// painting one flat colour or one linear gradient that runs along the strip, and nothing else (no shadow, outline, radius,
// opacity, transform, filter or animation: rules.edgeBorder.refuseProperties). The parent paints no border of its own on that
// side and no rounded corner (a border would follow the curve the strip does not), and its block has a border width, style
// and colour (or gradient) setting at its root, found in the framework database by CSS property. Anything that fails (a
// strip inset from the edge, a short one, a thick one, one holding content, one with a glow below it) stays a decorative layer.
//
// The verdict removes the strip and hands its parent's node the border as `decided` values (lib/skeleton-write-slots.mjs::hostSlot)
// and `draftEdgeBorder` ({ side, px, inset }): `inset` names the elements whose padding on that side the strip was drawn over,
// the parent first and then its in-flow child flush against that edge, so Fill takes the border's width out of the first that
// pads that much (lib/fill-edge-border.mjs) and the content stays where the draft draws it.
import { isFloating } from './skeleton-footer-slots.mjs';

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const ACROSS = { top: 'x', bottom: 'x', left: 'y', right: 'y' };
const drawn = ( el, w ) => !! el?.box?.[ w ] && el.box[ w ].w > 0 && el.box[ w ].h > 0 && false !== el.visible?.[ w ];
const near = ( a, b, tol ) => Math.abs( a - b ) <= tol;
const round = ( n ) => Math.round( n * 100 ) / 100;

// The side of `p`'s box that `b` (a box inside it) lies flush against and spans, with the strip's thickness, or null.
function sideAt( b, p, tol ) {
	const spansX = near( b.x, p.x, tol ) && near( b.x + b.w, p.x + p.w, tol );
	const spansY = near( b.y, p.y, tol ) && near( b.y + b.h, p.y + p.h, tol );
	const at = {
		top: spansX && near( b.y, p.y, tol ) ? b.h : null,
		bottom: spansX && near( b.y + b.h, p.y + p.h, tol ) ? b.h : null,
		left: spansY && near( b.x, p.x, tol ) ? b.w : null,
		right: spansY && near( b.x + b.w, p.x + p.w, tol ) ? b.w : null,
	};
	const hits = SIDES.filter( ( s ) => null !== at[ s ] );
	return 1 === hits.length ? { side: hits[ 0 ], thickness: at[ hits[ 0 ] ] } : null;
}

// A gradient's direction in degrees modulo 180 (CSS: no direction is `to bottom`, 180deg), or null when it cannot be read.
export function gradientAxis( gradient ) {
	const inner = /^linear-gradient\((.*)\)$/i.exec( String( gradient ).trim() )?.[ 1 ];
	if ( undefined === inner ) {
		return null;
	}
	const first = inner.split( /,(?![^(]*\))/ )[ 0 ].trim().toLowerCase();
	const angle = /^(-?[\d.]+)(deg|turn|rad|grad)$/.exec( first );
	if ( angle ) {
		const per = { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[ angle[ 2 ] ];
		return ( ( ( Number( angle[ 1 ] ) * per ) % 180 ) + 180 ) % 180;
	}
	const to = /^to\s+([a-z]+)(?:\s+([a-z]+))?$/.exec( first );
	if ( to ) {
		return to[ 2 ] ? null : { top: 0, bottom: 0, left: 90, right: 90 }[ to[ 1 ] ] ?? null;
	}
	return 0;
}

const CLEAR = /^(?:none|transparent|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)|initial|unset)$/i;
const toHex = ( c ) => {
	const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec( String( c ).trim() );
	if ( ! m ) {
		return String( c ).trim();
	}
	const part = ( n ) => Math.round( Number( n ) ).toString( 16 ).padStart( 2, '0' );
	const alpha = undefined === m[ 4 ] || 1 === Number( m[ 4 ] ) ? '' : part( Number( m[ 4 ] ) * 255 );
	return `#${ [ 1, 2, 3 ].map( ( i ) => part( m[ i ] ) ).join( '' ) }${ alpha }`.toUpperCase();
};

// The strip's one paint, from its declared style: { gradient } or { colour }, or null (two paints, a picture, a token the
// lookup could not resolve, a gradient that is not linear or runs across the strip, or no paint at all).
export function stripPaint( st, side ) {
	const bg = String( st.background ?? '' ).trim();
	const image = String( st[ 'background-image' ] ?? '' ).trim();
	const colour = String( st[ 'background-color' ] ?? '' ).trim();
	if ( /url\(|var\(|\{\{/i.test( `${ bg } ${ image } ${ colour }` ) ) {
		return null;
	}
	const gradients = [ bg, image ].filter( ( x ) => /gradient\(/i.test( x ) );
	const flat = [ colour, /gradient\(/i.test( bg ) ? '' : bg ].filter( ( x ) => x && ! CLEAR.test( x ) );
	if ( gradients.length > 1 || ( gradients.length && flat.length ) || flat.length > 1 ) {
		return null;
	}
	if ( gradients.length ) {
		const g = gradients[ 0 ];
		const along = 'x' === ACROSS[ side ] ? 90 : 0;
		return /^linear-gradient\(.*\)$/i.test( g ) && gradientAxis( g ) === along ? { gradient: g } : null;
	}
	return flat.length && ! /\s(?![^(]*\))/.test( flat[ 0 ] ) ? { colour: toHex( flat[ 0 ] ) } : null;
}

// Whether a declared style paints a border on `side` or rounds a corner (any declared non-zero width or radius naming that
// side or every side).
const ZERO = /^(?:0(?:px|r?em|%)?|none)(?:\s|$)/i;
function parentRefuses( pst, side ) {
	return Object.entries( pst ).some( ( [ k, val ] ) => {
		const v = String( val ).trim();
		if ( /radius/.test( k ) ) {
			return ! /^0(?:px|r?em|%)?(?:\s+0(?:px|r?em|%)?)*$/.test( v );
		}
		const names = [ 'border', 'border-width', 'border-style', `border-${ side }`, `border-${ side }-width`, `border-${ side }-style` ];
		return names.includes( k ) && ! ZERO.test( v );
	} );
}

// The border a strip draws on its parent, or null when the strip fails the criterion: { side, px, paint, inset: [ keys ] }.
// `e` is the strip, `p` its parent (inventory elements), `st` and `pst` their declared styles, `kids( x )` x's element
// children, `R` the decisions entry rules.edgeBorder.
export function edgeStrip( { e, p, st, pst, kids, R } ) {
	if ( ! R || ! p ) {
		return null;
	}
	const refuse = R.refuseProperties || [];
	if ( Object.keys( st ).some( ( k ) => refuse.some( ( r ) => k === r || k.startsWith( `${ r }-` ) ) ) ) {
		return null;
	}
	const widths = Object.keys( e.box || {} ).filter( ( w ) => drawn( e, w ) );
	const tol = R.tolerancePx ?? 0.5;
	if ( ! widths.length || ! widths.every( ( w ) => 'absolute' === String( e.position?.[ w ] ?? '' ).trim() && drawn( p, w ) && 'static' !== String( p.position?.[ w ] ?? 'static' ).trim() ) ) {
		return null;
	}
	const at = widths.map( ( w ) => sideAt( e.box[ w ], p.box[ w ], tol ) );
	const [ first ] = at;
	if ( ! first || ! at.every( ( x ) => x && x.side === first.side && near( x.thickness, first.thickness, tol ) ) || first.thickness > ( R.maxThicknessPx ?? 8 ) || parentRefuses( pst, first.side ) ) {
		return null;
	}
	const paint = stripPaint( st, first.side );
	if ( ! paint ) {
		return null;
	}
	// The in-flow child of the parent whose box meets the same edge at every width (the content the strip was drawn over).
	const edgeOf = ( b, side ) => ( { top: b.y, bottom: b.y + b.h, left: b.x, right: b.x + b.w } )[ side ];
	const flush = kids( p ).find( ( k ) => k !== e && ! isFloating( k ) && widths.every( ( w ) => drawn( k, w ) && near( edgeOf( k.box[ w ], first.side ), edgeOf( p.box[ w ], first.side ), tol ) ) );
	return { side: first.side, px: round( first.thickness ), paint, inset: [ p.key, ...( flush ? [ flush.key ] : [] ) ] };
}

// The host block's root border settings, by CSS property (the framework database): { width, style, colour, gradient }, each
// the setting's name or null. `q` is lib/skeleton-facts.mjs's query; `element` the css_element the block's root paints at.
export function borderSettingsOf( q, block, element ) {
	const rows = q( "SELECT attr_name, css_property, css_state FROM block_attributes WHERE block_slug = ? AND css_element = ? AND css_property IN ( 'border-width', 'border-style', 'border-color', 'border-color-gradient' ) ORDER BY rowid", block, element );
	const of = ( prop ) => rows.find( ( r ) => prop === r.css_property && ! r.css_state )?.attr_name ?? null;
	return { width: of( 'border-width' ), style: of( 'border-style' ), colour: of( 'border-color' ), gradient: of( 'border-color-gradient' ) };
}

// The verdict's parts for a strip that meets the criterion on a block offering the settings its paint needs, or null:
// { decided, edgeBorder, conserve }. `strip` is edgeStrip's answer, `host` the parent's key, `settings` borderSettingsOf's.
export function edgeBorderParts( { strip, host, settings } ) {
	const paintSetting = strip?.paint.gradient ? settings?.gradient : settings?.colour;
	if ( ! strip || ! settings?.width || ! settings.style || ! paintSetting ) {
		return null;
	}
	const width = Object.fromEntries( SIDES.map( ( s ) => [ s, s === strip.side ? `${ strip.px }px` : '0px' ] ) );
	const decided = {
		[ settings.width ]: width,
		[ settings.style ]: { desktop: 'solid' },
		[ paintSetting ]: { desktop: strip.paint.gradient ?? strip.paint.colour },
	};
	return {
		decided,
		edgeBorder: { host, side: strip.side, px: strip.px, inset: strip.inset },
		conserve: [
			{ kind: 'setting', node: host, setting: paintSetting, looks: [ 'background' ] },
			{ kind: 'setting', node: host, setting: settings.width, looks: [ 'x' === ACROSS[ strip.side ] ? 'height' : 'width' ] },
		],
	};
}
