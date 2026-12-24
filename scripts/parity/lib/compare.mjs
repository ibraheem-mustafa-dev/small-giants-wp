// Compares one pair's draft and live snapshots and returns the differences.
import { compareFocus } from './focus.mjs';
import { sameRatio, sameTracks } from './ratio.mjs';
import { layoutComparable, PAINT_PROPS } from './paint.mjs';
import { sameTransitions, isTimingLonghand, parseTransitions, readCovers } from './transitions.mjs';
import { TRANSFORM_PARTS, comparePose } from './transform.mjs';
import { compareParts } from './parts.mjs';
import { CONTEXT_PROPS } from './collect.mjs';
import { TEXT_CARRIED } from './ref-trace.mjs';
import { acceptShrunk } from './text-shrink.mjs';

const PX = /^-?\d+(\.\d+)?px$/;
// The identity transform in both forms the computed style gives (2D and 3D), whitespace removed.
const IDENTITY = new Set( [ 'matrix(1,0,0,1,0,0)', 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)' ] );

// First family only, unquoted and lower-case: "Inter", sans-serif == inter, system-ui.
const firstFamily = ( v ) => v.split( ',' )[ 0 ].replace( /["']/g, '' ).trim().toLowerCase();

// Colour values reduced to rgba numbers so rgb(0, 0, 0) == rgba(0, 0, 0, 1) ==
// color(srgb 0 0 0), the form Chrome reports for colour-mix() and relative colours.
function normColour( v ) {
	return v.replace( /color\(srgb ([^)]+)\)/g, ( m, inner ) => {
		const [ rgb, alpha ] = inner.split( '/' );
		const c = rgb.trim().split( /\s+/ ).map( ( n ) => Math.round( Number( n ) * 255 ) );
		return `rgba(${ c.join( ',' ) },${ alpha ? Number( alpha ) : 1 })`;
	} ).replace( /rgba?\(([^)]+)\)/g, ( m, inner ) => {
		const parts = inner.split( /[\s,/]+/ ).filter( Boolean ).map( Number );
		if ( parts.length === 3 ) {
			parts.push( 1 );
		}
		return `rgba(${ parts.map( ( n ) => Math.round( n * 1000 ) / 1000 ).join( ',' ) })`;
	} );
}

// Transition shorthands ordered by property so "color .2s, background .2s" matches in either order.
const normTransition = ( v ) => v.split( /,(?![^(]*\))/ ).map( ( s ) => s.trim() ).sort().join( ', ' );
// One transition that names no property (Chrome prints "all 0.25s" as "0.25s") covers a list whose every part has
// the same timing: the listed properties animate the same way.
const PROPLESS = /^(-?\d|cubic-bezier|steps|ease|linear)/;
const timing = ( part ) => ( PROPLESS.test( part ) ? part : part.replace( /^\S+\s+/, '' ) );
const allCovers = ( a, b ) => {
	const pa = normTransition( a ).split( ', ' );
	const pb = normTransition( b ).split( ', ' );
	const one = ( p ) => 1 === p.length && ( PROPLESS.test( p[ 0 ] ) || /^all\s/.test( p[ 0 ] ) );
	const [ all, list ] = one( pa ) ? [ pa, pb ] : ( one( pb ) ? [ pb, pa ] : [ null, null ] );
	return !! all && list.every( ( part ) => timing( part ) === timing( all[ 0 ] ) );
};

// A motion timing longhand lists one value per transition or animation: compared as the set of distinct values, so
// "0.25s, 0.25s" (two properties, one timing) matches "0.25s" (all).
const TIMING = /^(transition|animation)-(duration|delay|timing-function)$/;
export const timingSet = ( v ) => [ ...new Set( v.split( /,(?![^(]*\))/ ).map( ( x ) => x.trim() ) ) ].sort().join( ', ' );

export function sameValue( prop, a, b, pxTol ) {
	if ( a === b ) {
		return true;
	}
	if ( a === undefined || b === undefined ) {
		return false;
	}
	if ( TIMING.test( prop ) ) {
		return timingSet( a ) === timingSet( b );
	}
	if ( prop === 'font-family' ) {
		return firstFamily( a ) === firstFamily( b );
	}
	// The identity matrix paints exactly as no transform (a finished reveal animation leaves it behind on one side);
	// any other matrix still compares by value.
	if ( prop === 'transform' ) {
		const flat = ( v ) => ( IDENTITY.has( v.replace( /\s+/g, '' ) ) ? 'none' : v );
		return flat( a ) === flat( b );
	}
	// Ratios paint the same when equal as numbers ("16 / 9" and "1.77778 / 1").
	if ( prop === 'aspect-ratio' ) {
		return sameRatio( a, b );
	}
	// Grid tracks in px compare as proportions (sameTracks): their widths follow the container's.
	if ( prop === 'grid-template-columns' && sameTracks( a, b ) ) {
		return true;
	}
	if ( PX.test( a ) && PX.test( b ) ) {
		return Math.abs( parseFloat( a ) - parseFloat( b ) ) <= pxTol;
	}
	// Space-separated lists of px values (grid-template-columns, border-radius corners).
	const la = a.split( ' ' );
	const lb = b.split( ' ' );
	if ( la.length === lb.length && la.length > 1 && la.every( ( x ) => PX.test( x ) ) && lb.every( ( x ) => PX.test( x ) ) ) {
		return la.every( ( x, i ) => Math.abs( parseFloat( x ) - parseFloat( lb[ i ] ) ) <= pxTol );
	}
	if ( prop === 'transition' ) {
		return normTransition( normColour( a ) ) === normTransition( normColour( b ) ) || allCovers( normColour( a ), normColour( b ) );
	}
	// A single colour: each channel within 2/255 (rounding in colour-mix and relative colours).
	const ca = normColour( a ).match( /^rgba\(([^)]+)\)$/ );
	const cb = normColour( b ).match( /^rgba\(([^)]+)\)$/ );
	if ( ca && cb ) {
		const x = ca[ 1 ].split( ',' ).map( Number );
		const y = cb[ 1 ].split( ',' ).map( Number );
		return x.slice( 0, 3 ).every( ( n, i ) => Math.abs( n - y[ i ] ) <= 2 ) && Math.abs( x[ 3 ] - y[ 3 ] ) <= 0.02;
	}
	return normColour( a ) === normColour( b );
}

// An underline is "<line> <colour>": the lines must be equal and the colours within the usual 2/255.
const splitDecoration = ( v ) => v.match( /^(.*?)\s+((?:rgba?|color)\(.*)$/ )?.slice( 1 ) || [ v, '' ];
export const sameDecoration = ( a = 'none', b = 'none' ) => {
	const [ la, ca ] = splitDecoration( a );
	const [ lb, cb ] = splitDecoration( b );
	return la === lb && ( 'none' === la || sameValue( 'color', ca, cb, 0 ) );
};

// Straight and typographic quotes are one character: WordPress prints curly quotes for straight ones (wptexturize), so a
// static draft's "they're" is a live "they’re" with the same words.
const normText = ( t ) => ( t || '' ).replace( /[\u2018\u2019\u201a\u2032]/g, "'" ).replace( /[\u201c\u201d\u201e\u2033]/g, '"' ).replace( /\s+/g, ' ' ).trim().toLowerCase();

// The same words in another DOM order are the same text; where they sit on screen is
// judged by the box sizes and the side-by-side screenshots.
const sameWords = ( a, b ) => normText( a ).split( ' ' ).sort().join( ' ' ) === normText( b ).split( ' ' ).sort().join( ' ' );

// An edge has a border width where its width is above 0 (a snapshot that did not read a width counts as having one, so a
// missing read never hides a row); it paints where its style is also not none or hidden.
const hasBorderWidth = ( s, edge ) => parseFloat( s[ `border-${ edge }-width` ] ?? '1' ) > 0;
const paintsBorder = ( s, edge ) => hasBorderWidth( s, edge ) && ! /^(none|hidden)$/.test( s[ `border-${ edge }-style` ] ?? 'solid' );

// A border colour is compared only where the draft paints a border on that edge: where it paints none, the width (or
// style) row already says the live border must go and the draft's colour is only its inherited text colour; where the
// draft paints one and live does not, the colour is part of what live lacks. A border style is compared where either side
// has a width there (a none against a solid is a style row; only two 0 widths make it paint nothing on both sides).
export function borderColourIrrelevant( p, d, l ) {
	const m = p.match( /^border-(top|bottom|left|right)-(color|style)$/ );
	if ( ! m ) {
		return false;
	}
	if ( 'color' === m[ 2 ] ) {
		return ! paintsBorder( d, m[ 1 ] );
	}
	return ! ( hasBorderWidth( d, m[ 1 ] ) || hasBorderWidth( l, m[ 1 ] ) );
}

// Parts that paint nothing on their own: an underline's colour, thickness and offset while either side
// has no underline (the line row says it), an outline's width, colour and offset while either side's
// style is none, an icon colour where one side has no svg (presence is the inventory's job), and a min-height the
// draft does not set.
function partIrrelevant( p, d, l ) {
	if ( /^(text-decoration-(color|thickness)|text-underline-offset)$/.test( p ) ) {
		return 'none' === d[ 'text-decoration-line' ] || 'none' === l[ 'text-decoration-line' ];
	}
	if ( /^outline-(width|color|offset)$/.test( p ) ) {
		return 'none' === d[ 'outline-style' ] || 'none' === l[ 'outline-style' ];
	}
	// A min-height is a difference only where the draft sets one: a live floor the draft lacks (a 44px touch target)
	// shows in the box rows when it changes the height.
	if ( 'min-height' === p ) {
		return ! ( parseFloat( d[ p ] ) > 0 );
	}
	return /^icon-/.test( p ) && ( undefined === d[ p ] || undefined === l[ p ] );
}

// Whether a side's element changes anything between rest and a state it was read in (hover, focus, pressed): a state
// property read at rest with a different value. A property with no resting read (filter) is not a change.
const moves = ( x ) => [ x.hover, x.focus, x.active ].some( ( st ) => st && 'object' === typeof st && Object.entries( st ).some( ( [ k, v ] ) => undefined !== x.styles?.[ k ] && String( v ) !== String( x.styles[ k ] ) ) );
// Whether a side's states were read at all: a hover end state, or a phone run, which has no hover (state-passes.mjs::hoverPass).
const statesRead = ( x ) => undefined !== x.hover || true === x.noHover;
// The properties that move in a state read on either side (what a transition can animate), or null while either side's
// states are unread (lib/transitions.mjs::sameTransitions then compares an `all` as itself).
export const changed = ( d, l ) => ( statesRead( d ) && statesRead( l ) ? [ ...new Set( [ d, l ].flatMap( ( x ) => [ x.hover, x.focus, x.active ].flatMap( ( st ) => ( st && 'object' === typeof st ? Object.keys( st ).filter( ( k ) => String( st[ k ] ) !== String( x.styles?.[ k ] ?? st[ k ] ) ) : [] ) ) ) ) ] : null );

// Motion timings that run nothing: an animation's while neither side animates (no keyframes), a transition's delay and
// easing while neither side's transition takes any time, and any transition timing while neither side's element changes
// in any state read on both sides (a heading carrying the site's hover timing with no hover effect paints no motion).
// Where every state walked at this width is known (`every`, lib/state-changes.mjs::everyStateChanges), "changes" means
// in any of them, so a row whose scrolled state collapses keeps its timing rows though its hover moves nothing; and
// "nothing changes" holds only for what the walk read: every property either side transitions must be in `every.read`
// (an `all`, a custom property or an unread `visibility` entry may animate something no read saw).
const transitionsRead = ( x, read ) => {
	const m = parseTransitions( x.motion?.transition );
	return !! m && [ ...m.keys() ].every( ( k ) => 'all' !== k && readCovers( k, read ) );
};
function timingIrrelevant( p, d, l, every = null ) {
	if ( /^transition-/.test( p ) && ( every ? ! every.changes.length && transitionsRead( d, every.read ) && transitionsRead( l, every.read ) : statesRead( d ) && statesRead( l ) && ! moves( d ) && ! moves( l ) ) ) {
		return true;
	}
	// Animation timings compare only where both sides animate with CSS keyframes: a side animating from script (the
	// Web Animations API, an SGS entrance) leaves no CSS timing, and the keyframes motion row already reports the
	// difference in technique.
	if ( /^animation-/.test( p ) ) {
		return 'none' === ( d.keyframes ?? 'none' ) || 'none' === ( l.keyframes ?? 'none' );
	}
	const still = ( x ) => timingSet( x.styles[ 'transition-duration' ] ?? '0s' ) === '0s';
	return /^transition-(delay|timing-function)$/.test( p ) && still( d ) && still( l );
}

// A single-line control (an input or a select) centres its text, so while its min-height sets its height on both
// pages its top and bottom padding paint nothing.
function controlPaddingIrrelevant( p, d, l ) {
	if ( ! /^padding-(top|bottom)$/.test( p ) ) {
		return false;
	}
	const floored = ( s ) => /^(input|select)$/.test( s.tag || '' ) && Math.abs( s.box.h - parseFloat( s.styles[ 'min-height' ] ) ) <= 1;
	return floored( d ) && floored( l );
}

// Text properties (and the text row) of a pair whose icon is a font glyph on one side and an svg or dashicon on the other:
// the glyph paints as text and the svg does not, so the text keys exist on one side only. The icon's colour is compared
// as `icon-colour`, one concept for a glyph's text colour and an svg's fill or stroke.
const GLYPH_TEXT = new Set( [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color', 'text-shadow', 'text-decoration-line', 'text-decoration-color', 'text-decoration-thickness', 'text-underline-offset' ] );
const iconMixed = ( d, l ) => !! d.iconKind && !! l.iconKind && d.iconKind !== l.iconKind && ( 'glyph' === d.iconKind || 'glyph' === l.iconKind );
// The properties of a pair that no stable value compares: those an infinite animation drives on either side.
const loopSet = ( d, l ) => new Set( [ ...( d.loops || [] ), ...( l.loops || [] ) ] );

const SAME = { 'text-align': [ [ 'start', 'left' ] ] };
// On a flex container (CSS Box Alignment): justify-content normal lays out as flex-start, align-items normal as stretch.
const FLEX_SAME = { 'justify-content': [ [ 'normal', 'flex-start', 'start' ] ], 'align-items': [ [ 'normal', 'stretch' ] ] };
const equivalent = ( p, a, b, flex = false ) => [ ...( SAME[ p ] || [] ), ...( flex ? FLEX_SAME[ p ] || [] : [] ) ].some( ( set ) => set.includes( a ) && set.includes( b ) );

// Tag classes (GAP-CHECKLIST.md section 20): what an element is, for the guard against comparing different things. A
// draft <div> against a live <img>, or a <span> against an <h1>, shares no style, box or hover meaning, so every row
// between them would be false. Different classes give one `tag` row and nothing else.
const MEDIA_TAGS = new Set( [ 'img', 'picture', 'video', 'canvas', 'svg', 'iframe' ] );
const CONTROL_TAGS = new Set( [ 'input', 'select', 'textarea' ] );
const INLINE_TAGS = new Set( [ 'span', 'em', 'strong', 'b', 'i', 'small', 'abbr', 'code', 'label' ] );
export function tagClass( tag ) {
	const t = String( tag || '' ).toLowerCase();
	if ( MEDIA_TAGS.has( t ) ) {
		return 'media';
	}
	if ( CONTROL_TAGS.has( t ) ) {
		return 'control';
	}
	return INLINE_TAGS.has( t ) ? 'inline text' : 'block';
}
// A text-run or group finder measures a set of text nodes or a union box: its recorded tag is the wrapper's, not the thing measured.
const wrapperFinder = ( f ) => !! ( f && 'object' === typeof f && ( f.textRun || f.group ) );

// A pass-through box (GAP-CHECKLIST 31): a draft box that paints nothing, laid on the cross axis of a single-line flex
// container (a `height: 100%` nav in an 84px row whose 42px links the row centres), against a live box of another size on
// that axis. The draft box is larger than its items' union there, neither side paints the box, the container keeps its length on that axis, and every item (interactive,
// text run, other in-flow element or positioned layer, collect.mjs::collectPair `passThrough`) keeps its extent from the container's start,
// each side's set of extents found in the other's: the box's own size shows nothing, so it is no `w` / `h` row. The draft box
// lies within the container on that axis, and each kind of item is as many on both sides, except that the live side may
// hold more interactive items when they tile the draft's along the other axis (a submenu toggle split from the draft item
// carrying its caret: the live link and toggle fill exactly the draft item's span, no gap, nothing outside). Items that move, a box
// that paints on either side, a draft box overflowing the container, a count of items that differs, a container of
// another length or no such container on either side keep the row.
export function passThroughHeld( k, d, l, tol ) {
	const [ a, b ] = [ d.passThrough, l.passThrough ];
	if ( ! a || ! b || a.paints || b.paints || ! a.self || ! b.self || ! a.items.length || ! a.line?.[ k ] || ! b.line?.[ k ] ) {
		return false;
	}
	// Each extent is read from its own side's container start, so a container placed elsewhere on the page (a sticky
	// header at another scroll) is its own pair's row; an extent matches when its start and its length do.
	const span = ( it, s ) => ( 'h' === k ? [ it[ 0 ], it[ 1 ] ] : [ it[ 2 ], it[ 3 ] ] ).map( ( v ) => v - s.line[ k ][ 0 ] );
	const same = ( x, y ) => Math.abs( x[ 0 ] - y[ 0 ] ) <= tol.box && Math.abs( x[ 1 ] - x[ 0 ] - ( y[ 1 ] - y[ 0 ] ) ) <= tol.box;
	const within = ( from, fs, to, ts ) => from.every( ( it ) => to.some( ( o ) => same( span( it, fs ), span( o, ts ) ) ) );
	const len = ( s ) => s.line[ k ][ 1 ] - s.line[ k ][ 0 ];
	// The draft box passes space through: it is larger on that axis than its items' union, so its size is not theirs (a
	// logo box hugging its link is the link's size, and that is a row).
	const ends = a.items.map( ( it ) => ( 'h' === k ? [ it[ 0 ], it[ 1 ] ] : [ it[ 2 ], it[ 3 ] ] ) );
	const union = Math.max( ...ends.map( ( e ) => e[ 1 ] ) ) - Math.min( ...ends.map( ( e ) => e[ 0 ] ) );
	// The draft box lies within its container on that axis: one overflowing it shows its own size past the container's edge.
	const own = span( a.self, a );
	const inside = own[ 0 ] >= -tol.box && own[ 1 ] <= len( a ) + tol.box;
	const count = ( s ) => s.items.reduce( ( m, it ) => m.set( it[ 4 ], ( m.get( it[ 4 ] ) ?? 0 ) + 1 ), new Map() );
	const [ ca, cb ] = [ count( a ), count( b ) ];
	const counted = [ ...new Set( [ ...ca.keys(), ...cb.keys() ] ) ].every( ( t ) => 'interactive' === t || ca.get( t ) === cb.get( t ) );
	// More live interactive items tile the draft's along the other axis, read from each side's own box start: every live
	// item lies inside one draft item, and the live items inside each draft item start at its start, end at its end and
	// leave no gap between them (three draft links against one live link leave two draft items empty).
	const across = ( it, s ) => ( 'h' === k ? [ it[ 2 ], it[ 3 ] ] : [ it[ 0 ], it[ 1 ] ] ).map( ( v ) => v - ( 'h' === k ? s.self[ 2 ] : s.self[ 0 ] ) );
	const [ ia, ib ] = [ a, b ].map( ( s ) => s.items.filter( ( it ) => 'interactive' === it[ 4 ] ).map( ( it ) => across( it, s ) ) );
	const holds = ( o, x ) => x[ 0 ] >= o[ 0 ] - tol.box && x[ 1 ] <= o[ 1 ] + tol.box;
	const tiles = ( o ) => {
		const parts = ib.filter( ( x ) => holds( o, x ) ).sort( ( x, y ) => x[ 0 ] - y[ 0 ] );
		return parts.length > 0 && Math.abs( parts[ 0 ][ 0 ] - o[ 0 ] ) <= tol.box && Math.abs( parts[ parts.length - 1 ][ 1 ] - o[ 1 ] ) <= tol.box &&
			parts.every( ( x, i ) => 0 === i || x[ 0 ] - parts[ i - 1 ][ 1 ] <= tol.box );
	};
	const tiled = ia.length === ib.length || ( ib.every( ( x ) => ia.some( ( o ) => holds( o, x ) ) ) && ia.every( tiles ) );
	return d.box[ k ] - union > tol.box && inside && counted && tiled && Math.abs( len( a ) - len( b ) ) <= tol.box && within( a.items, a, b.items, b ) && within( b.items, b, a.items, a );
}

// A declared aspect ratio paints only through the box it sizes (GAP-CHECKLIST 36): a draft `3741 / 848` on a logo element
// against a live `auto` box sized by its image's own ratio is no row while both boxes agree on width and height within
// tol.box. Where either length differs the ratio row stays beside the box rows.
const ratioHeld = ( p, d, l, tol ) => 'aspect-ratio' === p && [ 'w', 'h' ].every( ( k ) => Math.abs( d.box[ k ] - l.box[ k ] ) <= tol.box );

// A text property in a state (GAP-CHECKLIST 35): an element holding no text on either side (`textFrom` `none`: no text
// carrier, collect.mjs::collectPair, never a property the pair's own `props` list left unread) has its state colour read
// from the element itself (collect.mjs::hoverStyles' fallback), which paints only where something inside follows it. So
// such a property is not compared only when each side's element shows nothing a colour or font size can reach
// (`textless`): replaced elements only (`replaced`, a logo image), or its one svg (`svg`) for `color`, the svg's colour
// being judged by the state's icon read (`icon`): both sides read an icon in the state and at rest (the icon rows below
// compare them), or this side's icon keeps its resting fill and stroke. Anything else on either side (burger bars drawn
// with `background: currentColor`, a ::before glyph, two svgs, nothing read) keeps the row.
const iconJudged = ( x, y, field, mixed, tol ) => {
	const read = ( s ) => !! s[ field ]?.icon && [ 'icon-fill', 'icon-stroke' ].every( ( k ) => undefined !== s.styles?.[ k ] );
	return read( x ) && ( ( read( y ) && ! mixed ) || [ 'icon-fill', 'icon-stroke' ].every( ( k ) => sameValue( k, x[ field ].icon[ k ], x.styles[ k ], tol.px ) ) );
};
const stateTextNone = ( p, d, l, field, mixed, tol ) => TEXT_CARRIED.includes( p ) && [ [ d, l ], [ l, d ] ].every( ( [ x, y ] ) => 'none' === x.textFrom &&
	( 'replaced' === x.textless || ( 'svg' === x.textless && 'color' === p && iconJudged( x, y, field, mixed, tol ) ) ) );

// A side margin is a difference only where it shows. It is held equal, however each side writes it (auto against its used
// pixels, or against a margin of 0 where the parent does the centring), only where both boxes have the same x and width and
// on neither side does the margin move anything else (collect.mjs::collectPair `marginShows`, proved on each page).
const sideMarginHeld = ( p, d, l ) => ( 'margin-left' === p || 'margin-right' === p ) && false === d.marginShows?.[ p ] && false === l.marginShows?.[ p ] && [ 'x', 'w' ].every( ( k ) => d.box[ k ] === l.box[ k ] );

// Returns [{ kind, key, draft, live }] for one pair in one state at one width. `every` is the pair's change and read sets
// across every state walked at this width ({ changes, read }, lib/state-changes.mjs::everyStateChanges), or null where
// they are not known; the transition comparison then uses this state's hover, focus and pressed changes only.
export function comparePair( pair, d, l, tol, every = null ) {
	const diffs = [];
	const add = ( kind, key, draft, live ) => diffs.push( { kind, key, draft, live } );
	if ( d.missing || l.missing ) {
		if ( d.missing !== l.missing ) {
			add( 'presence', 'element', d.missing ? 'missing' : 'present', l.missing ? 'missing' : 'present' );
		}
		return diffs;
	}
	if ( d.tag && l.tag && ! wrapperFinder( pair.draft ) && ! wrapperFinder( pair.live ) && tagClass( d.tag ) !== tagClass( l.tag ) ) {
		add( 'tag', 'tag', `<${ d.tag }> (${ tagClass( d.tag ) })`, `<${ l.tag }> (${ tagClass( l.tag ) })` );
		return diffs;
	}
	const mixed = iconMixed( d, l );
	const loops = loopSet( d, l );
	const everyState = Array.isArray( every?.changes ) && Array.isArray( every?.read );
	const changes = everyState ? every.changes : changed( d, l );
	const read = everyState ? every.read : null;
	if ( pair.text !== false && ! mixed && ! sameWords( d.text, l.text ) ) {
		add( 'text', 'text', d.text, l.text );
	}
	for ( const k of pair.box || [ 'w', 'h' ] ) {
		if ( Math.abs( d.box[ k ] - l.box[ k ] ) > tol.box && ! passThroughHeld( k, d, l, tol ) ) {
			add( 'box', k, d.box[ k ], l.box[ k ] );
		}
		// The size of the element painting the ground and shape, where either side paints on another element than the pair's.
		const [ pd, pl ] = [ d.paintBox, l.paintBox ];
		if ( pd && pl && ! ( pd.own && pl.own ) && Math.abs( pd[ k ] - pl[ k ] ) > tol.box ) {
			add( 'box', `paint-${ k }`, pd[ k ], pl[ k ] );
		}
	}
	// Text on one side read from a nested block no pair measures (paint.mjs::textCarrier, `textFrom`), and no text at all on
	// the other (a wordmark drawn as an image): one `text presence` row, and no text property row in any state. Both sides
	// painting text compare as usual.
	const froms = [ d.textFrom, l.textFrom ];
	const textAlone = froms.includes( 'nested' ) && froms.includes( 'none' ) && [ ...GLYPH_TEXT ].some( ( p ) => p in d.styles || p in l.styles );
	if ( textAlone ) {
		add( 'style', 'text presence', 'none' === d.textFrom ? 'none' : 'text', 'none' === l.textFrom ? 'none' : 'text' );
	}
	// translate, rotate, scale and transform are one row per state: the composed pose (lib/transform.mjs::comparePose).
	const poseRows = comparePose( d, l, tol, loops );
	diffs.push( ...poseRows.filter( ( r ) => 'style' === r.kind ) );
	// A paint row (ground, shape, border) the draft paints on a child of the pair's element (a ring inside a button that paints nothing)
	// is that child's, never the root's: the live side painting on its own box reads another element, so no row on the pair's root
	// (the reverse, a draft root painting where the live block paints on an inner shape, is the same circle and still compares).
	const paintOwners = d.paintBox && l.paintBox && ! d.paintBox.own && l.paintBox.own;
	for ( const p of new Set( [ ...Object.keys( d.styles ), ...Object.keys( l.styles ) ] ) ) {
		if ( TRANSFORM_PARTS.includes( p ) || CONTEXT_PROPS.has( p ) || ( paintOwners && PAINT_PROPS.includes( p ) ) ) {
			continue;
		}
		// icon-colour is its own row only across a glyph and an svg; elsewhere icon-fill and icon-stroke carry the icon's colour.
		if ( 'icon-colour' === p ? ! mixed : ( loops.has( p ) || ( ( mixed || textAlone ) && GLYPH_TEXT.has( p ) ) || ( mixed && /^icon-(fill|stroke)$/.test( p ) ) ) ) {
			continue;
		}
		if ( borderColourIrrelevant( p, d.styles, l.styles ) || partIrrelevant( p, d.styles, l.styles ) || ratioHeld( p, d, l, tol ) || sideMarginHeld( p, d, l ) || timingIrrelevant( p, d, l, everyState ? every : null ) || equivalent( p, d.styles[ p ], l.styles[ p ], [ d, l ].every( ( x ) => /(^|-)flex$/.test( x.layoutDisplay || '' ) ) ) || ! layoutComparable( p, d, l ) || controlPaddingIrrelevant( p, d, l ) ) {
			continue;
		}
		// A transition timing compares per animated property where both sides transition something (lib/transitions.mjs).
		const shorthands = [ d.motion?.transition, l.motion?.transition ];
		const byName = isTimingLonghand( p ) && shorthands.every( ( t ) => t && 'none' !== t ) ? sameTransitions( ...shorthands, p, changes, read ) : null;
		if ( ! ( byName ?? sameValue( p, d.styles[ p ], l.styles[ p ], tol.px ) ) ) {
			add( 'style', p, d.styles[ p ], l.styles[ p ] );
		}
	}
	// A text run's rows (an opening-hours list): the same number of rows on both sides spaced differently is a row-gap row.
	if ( d.rows && l.rows && d.rows.count === l.rows.count && d.rows.count > 1 && Math.abs( d.rows.space - l.rows.space ) > tol.box ) {
		add( 'style', 'row-gap', `${ d.rows.space }px`, `${ l.rows.space }px` );
	}
	// Painting ::before / ::after layers: a layer on one side only is one content row; on both, each property compared.
	if ( pair.pseudo !== false ) {
		for ( const ps of new Set( [ ...Object.keys( d.pseudo || {} ), ...Object.keys( l.pseudo || {} ) ] ) ) {
			const [ a, b ] = [ d.pseudo?.[ ps ], l.pseudo?.[ ps ] ];
			if ( ! a || ! b ) {
				diffs.push( { kind: 'style', key: 'content', pseudo: ps, draft: a?.content ?? 'none', live: b?.content ?? 'none' } );
				continue;
			}
			for ( const p of Object.keys( a ) ) {
				if ( ! borderColourIrrelevant( p, a, b ) && ! sameValue( p, a[ p ], b[ p ], tol.px ) ) {
					diffs.push( { kind: 'style', key: p, pseudo: ps, draft: a[ p ], live: b[ p ] } );
				}
			}
		}
	}
	if ( pair.motion !== false ) {
		if ( d.keyframes !== l.keyframes ) {
			add( 'motion', 'keyframes', d.keyframes, l.keyframes );
		}
		for ( const k of [ 'animation', 'transition' ] ) {
			// A transition compares per animated property; raw text only where either side cannot be parsed.
			const byName = 'transition' === k ? sameTransitions( d.motion[ k ], l.motion[ k ], null, changes, read ) : null;
			if ( ! ( byName ?? sameValue( k, d.motion[ k ], l.motion[ k ], 0 ) ) ) {
				add( 'motion', k, d.motion[ k ], l.motion[ k ] );
			}
		}
		const rd = ( d.running || [] ).join( ' | ' );
		const rl = ( l.running || [] ).join( ' | ' );
		if ( rd !== rl ) {
			add( 'motion', 'running-after-action', rd || 'none', rl || 'none' );
		}
	}
	// A hover row is a difference in what hovering changes: where neither side's hover end state moves a property off
	// its rest value, a difference there is the rest row's (a rest colour that differs is not also a hover colour).
	// The same judgement for the pressed state (:active, GAP-CHECKLIST.md section 23): rows of kind `active`.
	// A border colour is judged on the border width read in the same state (the state passes read both), so an element
	// with no border in that state is no row whatever its currentColor.
	for ( const [ kind, field ] of [ [ 'hover', 'hover' ], [ 'active', 'active' ] ] ) {
		if ( d[ field ] && l[ field ] ) {
			const still = ( s, p ) => undefined !== s.styles?.[ p ] && sameValue( p, s[ field ][ p ], s.styles[ p ], tol.px );
			diffs.push( ...poseRows.filter( ( r ) => kind === r.kind ) );
			for ( const p of Object.keys( d[ field ] ) ) {
				if ( TRANSFORM_PARTS.includes( p ) || 'icon' === p ) {
					continue;
				}
				if ( loops.has( p ) || stateTextNone( p, d, l, field, mixed, tol ) || ( ( mixed || textAlone ) && GLYPH_TEXT.has( p ) ) || borderColourIrrelevant( p, { ...d.styles, ...d[ field ] }, { ...l.styles, ...l[ field ] } ) || ( still( d, p ) && still( l, p ) ) ) {
					continue;
				}
				if ( ! sameValue( p, d[ field ][ p ], l[ field ][ p ], tol.px ) ) {
					add( kind, p, d[ field ][ p ], l[ field ][ p ] );
				}
			}
			// The icon's fill and stroke in the state, where both sides read an icon at rest and in the state (an svg on each,
			// not a glyph against an svg): a row where either side's icon changes and the two differ.
			const [ di, li ] = [ d[ field ].icon, l[ field ].icon ];
			for ( const p of di && li && ! mixed ? Object.keys( di ) : [] ) {
				const iconStill = ( s, v ) => undefined !== s.styles?.[ p ] && sameValue( p, v, s.styles[ p ], tol.px );
				if ( undefined !== d.styles?.[ p ] && undefined !== l.styles?.[ p ] && ! ( iconStill( d, di[ p ] ) && iconStill( l, li[ p ] ) ) && ! sameValue( p, di[ p ], li[ p ], tol.px ) ) {
					add( kind, p, di[ p ], li[ p ] );
				}
			}
		}
	}
	// A hover no pointer could reach (a pass that did not move the pointer onto the element) is a row, so that it is never
	// read as a hover that changed nothing; the full check reports its own (chrome-walk.mjs::compareChrome).
	if ( d.hoverUnreached || l.hoverUnreached ) {
		add( 'hover', 'reached', d.hoverUnreached ? 'unreached' : 'hovered', l.hoverUnreached ? 'unreached' : 'hovered' );
	}
	diffs.push( ...compareFocus( d.focus, l.focus, sameValue, tol.px ), ...compareLines( d.lines, l.lines ), ...compareParts( d.parts, l.parts, tol ) );
	return acceptShrunk( diffs, d, l );
}

// Line counts (GAP-CHECKLIST.md section 25): the number of lines a pair's text wraps to, sampled during a state's action
// (state-passes.mjs::sampleLines at 30, 120, 250 and 450ms) and once settled. `lines@<t>ms` rows are a count that differs at
// that instant (a title wrapping to 2 lines for 300ms during a header's shrink on one side only); `lines` is the settled
// count. A count either side could not read (the pair gone mid-action) is no row.
export function compareLines( d, l ) {
	const rows = [];
	if ( ! d || ! l ) {
		return rows;
	}
	for ( const t of Object.keys( d.at || {} ).filter( ( k ) => k in ( l.at || {} ) ) ) {
		if ( null != d.at[ t ] && null != l.at[ t ] && d.at[ t ] !== l.at[ t ] ) {
			rows.push( { kind: 'lines', key: `lines@${ t }ms`, draft: d.at[ t ], live: l.at[ t ] } );
		}
	}
	if ( null != d.settled && null != l.settled && d.settled !== l.settled ) {
		rows.push( { kind: 'lines', key: 'lines', draft: d.settled, live: l.settled } );
	}
	return rows;
}

// Scroll-in: the element's opacity and transform before it is scrolled to, after it
// settles in view, and the animations started by reaching it.
export function compareScroll( d, l ) {
	const diffs = [];
	if ( ! d || ! l ) {
		return diffs;
	}
	for ( const phase of [ 'pre', 'post' ] ) {
		for ( const p of Object.keys( d[ phase ] || {} ) ) {
			if ( ! sameValue( p, d[ phase ][ p ], l[ phase ]?.[ p ], 0.02 ) ) {
				diffs.push( { kind: 'scroll', key: `${ phase }:${ p }`, draft: d[ phase ][ p ], live: l[ phase ]?.[ p ] } );
			}
		}
	}
	const rd = ( d.running || [] ).join( ' | ' ) || 'none';
	const rl = ( l.running || [] ).join( ' | ' ) || 'none';
	if ( rd !== rl ) {
		diffs.push( { kind: 'scroll', key: 'running-on-reveal', draft: rd, live: rl } );
	}
	return diffs;
}

// An accepted difference matches on pair, key and optionally state, width, kind and a
// when(diff) test (e.g. "the texts are equal once pennies are dropped"). An entry with
// notPainted: true (a property that differs without changing the pixels) only applies
// while the pair's box matches or every box difference is itself accepted: an
// unexplained box difference may be what the property moved.
// The config's accepts decide first; then the one shared rule every surface carries (measuredInert).
export function isAccepted( accept, ctx, diff ) {
	const holds = ( a ) => ( ! a.notPainted || ctx.boxMatches ) &&
		( a.pseudo ?? null ) === ( diff.pseudo ?? null ) &&
		( ! a.pair || a.pair === ctx.pair ) &&
		( ! a.key || a.key === diff.key ) &&
		( ! a.kind || a.kind === diff.kind ) &&
		( ! a.state || a.state === ctx.state ) &&
		( ! a.width || a.width === ctx.width ) &&
		( ! a.when || a.when( diff ) );
	return accept.find( holds ) || measuredInert( ctx, diff );
}

// The shared rule: a tested layout row whose draft value, set on the live element in this state and width
// (ctx.inert, lib/neutralise.mjs::neutralisePass), moved nothing, or moved only the pair's own box while that box matches
// the draft. A matching box alone accepts nothing, and neither does a value that moves only what is inside the pair.
const NEUTRAL_REASON = 'Layout property that paints nothing: the draft value set on the live element moves no box and no text in the pair or after it (neutralised in the walk, GAP-CHECKLIST 8)';
export const EQUIVALENT_REASON = 'Layout property reached another way: the box of the pair already matches the draft, and the draft value set on the live element would move it (neutralised in the walk, GAP-CHECKLIST 8)';
function measuredInert( ctx, diff ) {
	if ( 'style' !== diff.kind || diff.pseudo || ! INERT_LAYOUT.includes( diff.key ) ) {
		return null;
	}
	const v = ctx.inert?.[ diff.key ];
	if ( 'inert' === v ) {
		return { kind: 'style', key: diff.key, reason: NEUTRAL_REASON };
	}
	return 'breaks-box' === v && ctx.boxMatches ? { kind: 'style', key: diff.key, reason: EQUIVALENT_REASON } : null;
}

// The layout properties the walk tests for paint (lib/neutralise.mjs::NEUTRALISED). Every surface is judged by this one
// list; a client config never repeats it.
export { NEUTRALISED as INERT_LAYOUT } from './neutralise.mjs';
import { NEUTRALISED as INERT_LAYOUT } from './neutralise.mjs';

// Box-held properties: padding, margin and border widths, and a flex-grow, move only boxes and text. Where the pair and
// every pair measured inside it keep their painted box and text position, the difference paints nothing (a draft that
// pads an outer element where live pads an inner one by the same amount). Transition timing is never box-held: it
// changes how motion feels, which no box can prove.
export const BOX_HELD = /^(?:(?:padding|margin)-(?:top|right|bottom|left)|border-(?:top|right|bottom|left)-width|flex-grow)$/;
const HELD_REASON = 'Box-held property that paints nothing: the pair and every pair inside it keep their painted box and text position (GAP-CHECKLIST 8)';
const near = ( a, b, tol ) => null != a && null != b && Math.abs( a - b ) <= tol;

// Whether a pair paints where its draft twin does: both boxes read with the same size, its text at the same inset (or
// no text on either side), and no box row of its own left open.
export function pairSettled( p, tol ) {
	const d = p?.draft;
	const l = p?.live;
	if ( ! d?.box || ! l?.box || d.missing || l.missing || ! near( d.box.w, l.box.w, tol ) || ! near( d.box.h, l.box.h, tol ) ) {
		return false;
	}
	for ( const k of [ 'textX', 'textY' ] ) {
		const a = d.extras?.[ k ];
		const b = l.extras?.[ k ];
		if ( ( null == a ) !== ( null == b ) || ( null != a && ! near( a, b, tol ) ) ) {
			return false;
		}
	}
	return ( p.diffs || [] ).every( ( x ) => 'box' !== x.kind || x.accepted );
}

// Whether the live element traced as q sits inside the one traced as p (the same block deeper down, or a block whose
// owner frame on p's block lies under p's element).
export function inside( q, p ) {
	if ( ! q || ! p || ( q.ref === p.ref && q.path === p.path ) ) {
		return false;
	}
	const under = ( path ) => '' === p.path || String( path ).startsWith( `${ p.path } > ` );
	if ( q.ref === p.ref ) {
		return '' === p.path ? '' !== q.path : under( q.path );
	}
	return ( q.owners || [] ).some( ( o ) => o.ref === p.ref && under( o.path ) );
}

// One state's pass after every pair is judged: a layout row accepted as reached another way (the pair's own box
// matches and the draft value would move it) holds only while every pair measured inside it is settled too. A pair
// inside whose box or text still sits elsewhere means the matching outer box hides a layout that differs, so the row
// is reopened.
export function holdEquivalent( pairs, tol ) {
	const named = Object.entries( pairs ).filter( ( [ n, p ] ) => ! n.startsWith( '(' ) && p?.live?.trace );
	for ( const [ , p ] of named ) {
		const held = ( p.diffs || [] ).filter( ( x ) => EQUIVALENT_REASON === x.accepted );
		if ( held.length && named.some( ( [ , q ] ) => q !== p && inside( q.live.trace, p.live.trace ) && ! pairSettled( q, tol ) ) ) {
			held.forEach( ( x ) => ( x.accepted = null ) );
		}
	}
	return pairs;
}

// One state's box-held pass, after every pair is judged: an open box-held style row is accepted on a settled pair whose
// every pair inside it is settled too.
export function acceptHeld( pairs, tol ) {
	const named = Object.entries( pairs ).filter( ( [ n, p ] ) => ! n.startsWith( '(' ) && p?.live?.trace );
	for ( const [ , p ] of named ) {
		const open = ( p.diffs || [] ).filter( ( x ) => 'style' === x.kind && ! x.accepted && BOX_HELD.test( x.key ) );
		if ( ! open.length || ! pairSettled( p, tol ) ) {
			continue;
		}
		if ( named.every( ( [ , q ] ) => q === p || ! inside( q.live.trace, p.live.trace ) || pairSettled( q, tol ) ) ) {
			open.forEach( ( x ) => ( x.accepted = HELD_REASON ) );
		}
	}
	return pairs;
}
