// Applier: a draft drawer that scrolls its middle and keeps its ends in place. The draft's panel is a fixed flex column: a header row
// that does not shrink, a middle region (`flex: 1; min-height: 0; overflow-y: auto`) that scrolls, and a footer band outside the
// region, so the footer stays at the bottom while the list scrolls. The block does this with two settings it already has:
//   - sgs/nav-drawer `chromeSticky`: the dialog stops scrolling and the body becomes the scrolling area, the top row stays above it;
//   - sgs/container `pinEdge` 'bottom' on the footer's container: it sticks to the bottom of that scrolling body.
// The draft's middle region then no longer scrolls in the clone, and content passes behind the pinned band, so two values copied for
// the draft's own flow are undone (scrollerHeightItem, pinnedGroundItem).
// Both are read from the draft's own flow (`facts.flow`, lib/apply-read.mjs::factsOf), never from a position the draft declares
// (the footer is `position: relative`, pinned only by the column it sits in).

import { parseColour, toHex } from './normalise.mjs';

const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const OUT_OF_FLOW = /^(?:absolute|fixed)$/;

// A child that scrolls inside a flex column: it grows into the free height and scrolls its own overflow.
export const scrolls = ( kid ) => !! kid && /^(?:auto|scroll)$/.test( kid.oy ?? '' ) && Number( kid.g ) > 0 && ! OUT_OF_FLOW.test( kid.pos ?? '' );

export const column = ( box ) => !! box && /flex/.test( box.display ?? '' ) && 'column' === box.fd;

const drawn = ( facts ) => !! facts?.flow && facts.box?.w > 0 && facts.box?.h > 0;

// The widths a read element is drawn at.
const drawnAt = ( reads ) => Object.keys( reads ?? {} ).filter( ( w ) => drawn( reads[ w ] ) );

// True when the element's own flex column has a scrolling region among its in-flow children.
export const holdsScrollRegion = ( facts ) => !! facts && column( facts.flow?.own ) && ( facts.flow.own.kids ?? [] ).some( scrolls );

// True when the element is a flex-column child of a fixed panel that comes after the panel's scrolling region and does not shrink
// away from it: the footer band of a drawer.
export function isFooterBand( facts ) {
	const parent = facts?.flow?.parent;
	if ( ! column( parent ) || 'fixed' !== parent.pos ) {
		return false;
	}
	const kids = parent.kids ?? [];
	const self = kids[ parent.index ];
	return !! self && ! OUT_OF_FLOW.test( self.pos ?? '' ) && ! scrolls( self ) && 0 === Number( self.s ) && kids.slice( 0, parent.index ).some( scrolls );
}

// The nav drawer's `chromeSticky` item for the draft panel read at `draft` ({ width: facts }): on when the panel scrolls a middle
// region, at every width it is drawn.
export function chromeStickyItem( { draft, saved, block } ) {
	if ( 'sgs/nav-drawer' !== block ) {
		return [];
	}
	const widths = drawnAt( draft );
	if ( ! widths.length || ! widths.every( ( w ) => holdsScrollRegion( draft[ w ] ) ) ) {
		return [];
	}
	if ( true === saved?.chromeSticky ) {
		return [ { status: 'equal', prop: 'chromeSticky', why: 'the drawer already scrolls its body and keeps its top row in place' } ];
	}
	return [ {
		status: 'op',
		prop: 'chromeSticky',
		why: `the draft's panel scrolls a middle region (flex-grow, overflow-y auto) between its header and footer at ${ widths.join( ', ' ) }, so the body scrolls and the top row stays`,
		writes: [ { attr: 'chromeSticky', value: true } ],
		checks: [],
	} ];
}

// The container's `pinEdge` item for a footer band the draft keeps at the bottom of its panel: 'bottom' at each width the band is
// drawn there and pinned by its column, 'none' at a drawn width where it is not.
export function footerPinItem( { target, draft, live, saved, block } ) {
	if ( 'sgs/container' !== block ) {
		return [];
	}
	const widths = drawnAt( draft ).filter( ( w ) => TIER_OF[ w ] );
	const at = widths.filter( ( w ) => isFooterBand( draft[ w ] ) );
	if ( ! at.length ) {
		return [];
	}
	if ( at.every( ( w ) => 'sticky' === live?.[ w ]?.styles?.position && /px$/.test( live[ w ].styles.bottom ?? '' ) ) ) {
		return [ { status: 'equal', prop: 'position', why: 'the live block pins its bottom band' } ];
	}
	const pinEdge = Object.fromEntries( widths.map( ( w ) => [ TIER_OF[ w ], at.includes( w ) ? 'bottom' : 'none' ] ) );
	return [ {
		status: 'op',
		prop: 'position',
		why: `${ target.tpl } is the footer band of a fixed panel whose middle region scrolls, so it pins to the bottom at ${ at.join( ', ' ) }`,
		writes: [ { attr: 'pinEdge', value: pinEdge } ],
		checks: at.map( ( w ) => ( { width: Number( w ), prop: 'position', want: 'sticky' } ) ),
	} ];
}

// Whether an element is the scrolling middle region of a fixed flex-column panel: the region whose scrolling moves to the drawer's body.
export function isScrollingMiddle( facts ) {
	const parent = facts?.flow?.parent;
	return column( parent ) && 'fixed' === parent.pos && scrolls( parent.kids?.[ parent.index ] );
}

// A block's own settings (no part but its wrapper) painting `property` in `state` ('' at rest), from the framework DB.
const ownSettings = ( db, block, property, state = '' ) => db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_property = ? AND COALESCE( css_state, '' ) = ? AND ( css_element IS NULL OR css_element IN ( '', 'wrapper' ) )" ).all( block, property, state ).map( ( r ) => r.attr_name );

const allZero = ( v ) => ( v && 'object' === typeof v ? Object.values( v ).length > 0 && Object.values( v ).every( allZero ) : /^0(?:px)?$/.test( String( v ?? '' ) ) );

// The zero `min-height` a draft's scrolling region carries so that it may shrink and scroll: once the drawer's body scrolls instead,
// it only lets the region shrink under its own content, so it goes.
export function scrollerHeightItem( { draft, saved, block, db } ) {
	const widths = drawnAt( draft ).filter( ( w ) => isScrollingMiddle( draft[ w ] ) );
	const attrs = db && widths.length ? ownSettings( db, block, 'min-height' ).filter( ( a ) => allZero( saved?.[ a ] ) ) : [];
	if ( ! attrs.length ) {
		return [];
	}
	return [ {
		status: 'op',
		prop: 'min-height',
		why: `the draft's middle region has a zero min-height only so that it can scroll (at ${ widths.join( ', ' ) }); the drawer's body scrolls in the clone, so the region keeps its content's height`,
		writes: attrs.map( ( attr ) => ( { attr, unset: true } ) ),
		checks: widths.map( ( w ) => ( { width: Number( w ), prop: 'min-height', want: 'auto' } ) ),
	} ];
}

const rgbText = ( c ) => `rgb(${ Math.round( c.r ) }, ${ Math.round( c.g ) }, ${ Math.round( c.b ) })`;
const mix = ( over, under, t ) => ( { r: over.r * t + under.r * ( 1 - t ), g: over.g * t + under.g * ( 1 - t ), b: over.b * t + under.b * ( 1 - t ), a: 1 } );

// The arguments of a CSS function, split at its top-level commas.
const args = ( text ) => text.split( /,(?![^(]*\))/ ).map( ( a ) => a.trim() );
const SIDE_ANGLE = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 };

// The opaque colour one linear-gradient of colour stops (computed form) paints at (x, y) of a w × h box, or null for another image.
export function gradientColourAt( image, w, h, x, y ) {
	const body = /^linear-gradient\((.*)\)$/.exec( String( image ?? '' ).trim() )?.[ 1 ];
	if ( ! body ) {
		return null;
	}
	const parts = args( body );
	const head = /^(-?[\d.]+)deg$/.exec( parts[ 0 ] )?.[ 1 ] ?? SIDE_ANGLE[ parts[ 0 ] ];
	const angle = ( ( undefined === head ? 180 : Number( head ) ) * Math.PI ) / 180;
	const length = Math.abs( w * Math.sin( angle ) ) + Math.abs( h * Math.cos( angle ) );
	// The line runs through the box's centre, so a point there is half way along it.
	const at = ( ( x - w / 2 ) * Math.sin( angle ) - ( y - h / 2 ) * Math.cos( angle ) + length / 2 ) / length;
	const stops = parts.slice( undefined === head ? 0 : 1 ).map( ( p ) => {
		const m = /^(rgba?\([^)]*\)|#[0-9a-f]+)(?:\s+(-?[\d.]+)(%|px))?$/i.exec( p );
		return m ? { colour: parseColour( m[ 1 ] ), at: undefined === m[ 2 ] ? null : Number( m[ 2 ] ) / ( '%' === m[ 3 ] ? 100 : length ) } : null;
	} );
	if ( stops.length < 2 || stops.some( ( s ) => ! s?.colour || s.colour.a < 1 ) ) {
		return null;
	}
	stops[ 0 ].at ??= 0;
	stops[ stops.length - 1 ].at ??= 1;
	for ( let i = 1; i < stops.length - 1; i++ ) {
		if ( null === stops[ i ].at ) {
			const next = stops.findIndex( ( s, j ) => j > i && null !== s.at );
			stops[ i ].at = stops[ i - 1 ].at + ( stops[ next ].at - stops[ i - 1 ].at ) / ( next - i + 1 );
		}
	}
	const after = stops.findIndex( ( s ) => s.at >= at );
	if ( after <= 0 ) {
		return 0 === after ? stops[ 0 ].colour : stops[ stops.length - 1 ].colour;
	}
	const [ from, to ] = [ stops[ after - 1 ], stops[ after ] ];
	return to.at === from.at ? to.colour : mix( to.colour, from.colour, ( at - from.at ) / ( to.at - from.at ) );
}

// The opaque colour the draft shows where a see-through band lies on its panel, at the band's middle; null where the panel's paint
// is neither one opaque colour nor one linear-gradient.
export function shownColour( facts, band ) {
	const ground = facts?.flow?.parent?.ground;
	if ( ! ground || ! facts.box ) {
		return null;
	}
	const base = parseColour( ground.colour );
	const under = 'none' === ground.image ? ( 1 === base?.a ? base : null ) : gradientColourAt( ground.image, ground.w, ground.h, facts.box.x + facts.box.w / 2 - ground.x, facts.box.y + facts.box.h / 2 - ground.y );
	return under ? mix( band, under, band.a ) : null;
}

const sameColour = ( a, b ) => !! a && !! b && [ 'r', 'g', 'b' ].every( ( k ) => Math.abs( a[ k ] - b[ k ] ) < 1 ) && Math.abs( a.a - b.a ) < 0.01;

// A footer band the draft fills with a see-through colour has nothing behind it there; pinned in the clone, the list scrolls behind
// it. Every saved fill of the block that is that see-through colour (resting, or a hover held at it) takes the solid colour the
// draft shows.
export function pinnedGroundItem( { target, draft, saved, block, db, surface } ) {
	const widths = drawnAt( draft ).filter( ( w ) => isFooterBand( draft[ w ] ) );
	const widest = [ ...widths ].sort( ( a, b ) => b - a )[ 0 ];
	const band = widest ? parseColour( draft[ widest ].styles?.[ 'background-color' ] ?? '' ) : null;
	if ( ! db || ! band || ! ( band.a > 0 && band.a < 1 ) ) {
		return [];
	}
	const holding = ( state ) => ownSettings( db, block, 'background-color', state ).filter( ( a ) => 'string' === typeof saved?.[ a ] && sameColour( parseColour( saved[ a ] ), band ) );
	const attrs = [ ...holding( '' ), ...holding( 'hover' ) ];
	if ( ! attrs.length ) {
		return [];
	}
	const solid = shownColour( draft[ widest ], band );
	if ( ! solid ) {
		return [ { status: 'no-setting', prop: 'background-color', why: `${ target.tpl } is a see-through band that content scrolls behind once pinned, and the panel behind it paints no single colour or linear gradient to make it solid from` } ];
	}
	return [ {
		status: 'op',
		prop: 'background-color',
		why: `${ target.tpl } is a see-through band (${ draft[ widest ].styles[ 'background-color' ] }) that content scrolls behind once pinned, so it takes the solid colour the draft shows there, ${ rgbText( solid ) }`,
		writes: attrs.map( ( attr ) => ( { attr, value: toHex( solid ) } ) ),
		checks: holding( '' ).length ? widths.map( ( w ) => ( { width: Number( w ), prop: 'background-color', want: rgbText( solid ) } ) ) : [],
		// A value other than the draft's, saved on purpose: once it has landed it is named among the client's agreed differences
		// (lib/apply-write.mjs), so no later step puts the draft's see-through colour back.
		...( target.ref && holding( '' ).length ? { names: { scope: surface?.name ?? surface ?? '*', node: target.ref, state: '*', property: 'background-color', part: 'root', expected: { value: rgbText( solid ) }, reason: `The draft's band is see-through (${ draft[ widest ].styles[ 'background-color' ] }); pinned, the list scrolls behind it, so it holds the solid colour the draft shows there.`, decided: `${ new Date().toISOString().slice( 0, 10 ) } FR-48-94`, by: 'drawerpin' } } : {} ),
	} ];
}
