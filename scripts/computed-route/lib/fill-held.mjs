// The "already held" classifier (Spec 48 Fill, UNMAPPED finalisation). A row is raised when no setting writes the property;
// that is decided by name. Some of those rows are not missing settings at all: the element already renders the draft's value
// whatever the settings hold. This module separates them from the real gaps, decided from what was written and what
// calibration measured, never from a table of property names. Two reasons, each stated in the report:
//   covered    a setting written on this element paints this value at this width (judged per tier, paintedAt): a shorthand
//              setting whose parts include the property (and whose written part equals the draft's), a setting calibration
//              saw change the property as a side effect, or an sgsMotion state that carries the transform and the transition;
//   inherited  a font longhand on a leaf that prints no text and no generated content, equal to what its parent renders, or an
//              inherited property on an element that holds no text of its own (a container whose descendants state their
//              own text looks), equal to what its parent renders, where the block's own stylesheet sets no value of it on
//              that element (lib/fill-resolve-state.mjs::ownPaint, as Fill's baseline prefers it): such an element shows
//              its own value, never the parent's;
//   inert      the equivalence engine judged the value to paint nothing at every width it states (the resolver's `code`
//              'held:inert', lib/css-equivalence/inert.mjs), listed with the engine's reason.
// A value the block paints by default is never judged here (the engine's 'held:default' row stays raised): the calibration page is not the page being built, where a
// parent can change it (a grid cell's padding). Such a row stays raised and the live read of the built page judges it
// (lib/confirm-live.mjs::judgeUnmapped).
// A row is held only when every width it states is. A value that differs by one unit, or that holds at one width only, stays
// raised. Held rows are listed under their reason in fill-report.md, never dropped.
import { sameValue } from '../../parity/lib/compare.mjs';
import { LOOSE } from './resolve.mjs';
import { refOf } from './tree.mjs';
import { INHERITED, canon, defaultPaint } from './fill-prop.mjs';
import { snapsOf, ownPaint } from './fill-resolve-state.mjs';
import { familyOf, expand, physicalOf, partKey, isCssProperty, paintedProps } from './css-families.mjs';
import { propertyChannels, IDENTITY } from './motion-channels.mjs';
import { clientTokens } from './motion-tokens.mjs';
import { layerGives, rootLayerTimings } from './census-conservation.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const TOL = PX_TOL;
// The properties that paint only through text (every font longhand is inherited).
const TEXT_ONLY = /^font-/;
export const HELD_REASONS = [ 'covered', 'inherited', 'inert' ];
// The engine's reason, as the resolver wrote it into the row (lib/resolve.mjs::noSetting).
const inertDetail = ( row ) => /held \(inert\): (.*)$/.exec( String( row.reason ) )?.[ 1 ] ?? 'the equivalence engine judged the value to paint nothing';
// The reasons a resolver gave for a property it could not place; any other reason (a conflict, a not-plain value, an
// ambiguity, an uncalibrated block) is a real gap and is never judged here.
export const RESOLVER_GAP = /^(?:no-setting|shape):/;

const same = ( prop, a, b, ctx = {} ) => undefined !== a && undefined !== b && sameValue( prop, canon( prop, a, ctx ), canon( prop, b, ctx ), TOL );

// A read element that clips or scrolls its content (overflow other than visible on either axis).
const clipsContent = ( s ) => [ 'overflow-x', 'overflow-y' ].some( ( p ) => ! [ undefined, '', 'visible' ].includes( s?.styles?.[ p ] ) );

// Two drawn boxes ({ x, y, w, h }) that share no area. A box with no size, or no box, is never apart.
const apart = ( a, b ) => !! a && !! b && a.w > 0 && a.h > 0 && b.w > 0 && b.h > 0 && ( a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y );

// The draft element's context at a width for canon() ({ parentDisplay, position, direction }, each where the read has it).
// The parent of a node's root element is the element laying out the parent node's children (its read layoutDisplay, else
// its display), unless the node's element lies in flow wholly outside a parent that does not clip; the parent of an inner element is the element one
// step up its slot path (the root for a first step), where the node has a target there. An unread parent leaves
// parentDisplay undefined, so canon() stays undecided.
export function elementContext( st, rec, target, w ) {
	const own = st.reads.widths?.[ w ]?.[ target.id ];
	const readAt = ( id ) => {
		const s = st.reads.widths?.[ w ]?.[ id ];
		return s && ! s.missing ? s : null;
	};
	let parentDisplay;
	if ( '' === target.slot ) {
		const up = null === rec.parent ? null : ( st.nodes[ rec.parent ]?.targets || [] ).find( ( t ) => '' === t.slot );
		const s = up ? readAt( up.id ) : null;
		// An element in flow lies inside its parent's box. One wholly outside the parent node's element is not laid out by it:
		// the node reads another copy's element (a closed accordion item's answer reads the open item's, the only one the draft
		// draws), so the parent node's display says nothing about it and stays undecided. A parent that clips or scrolls its
		// content still lays out a child it hides past its edge (a carousel's off-screen slide), so it keeps its display.
		const outside = !! s && false !== own?.inFlow && ! clipsContent( s ) && apart( own?.rect, s.rect );
		parentDisplay = s && ! outside ? s.layoutDisplay || s.styles?.display : undefined;
	} else {
		const steps = target.slot.split( /\s*>\s*/ );
		const upSlot = steps.slice( 0, -1 ).join( ' > ' );
		const up = ( rec.targets || [] ).find( ( t ) => t.slot === upSlot );
		parentDisplay = up ? readAt( up.id )?.styles?.display : undefined;
	}
	return {
		...( undefined !== parentDisplay ? { parentDisplay } : {} ),
		...( own && ! own.missing && own.position ? { position: own.position } : {} ),
		...( own && ! own.missing && own.styles?.direction ? { direction: own.styles.direction } : {} ),
	};
}

// The row's value per width: a { width: value } JSON, or one value at every width the element was read at.
function valuesOf( row, snaps ) {
	let parsed = null;
	try {
		parsed = JSON.parse( row.value );
	} catch {
		parsed = null;
	}
	if ( parsed && 'object' === typeof parsed && ! Array.isArray( parsed ) && Object.keys( parsed ).length && Object.keys( parsed ).every( ( k ) => /^\d+$/.test( k ) ) ) {
		return Object.fromEntries( Object.entries( parsed ).map( ( [ w, v ] ) => [ Number( w ), String( v ) ] ).filter( ( [ w ] ) => WIDTHS.includes( w ) ) );
	}
	return Object.fromEntries( WIDTHS.filter( ( w ) => snaps[ w ] ).map( ( w ) => [ w, String( row.value ) ] ) );
}

export const TIER_OF = { 375: 'mobile', 768: 'tablet', 1440: 'desktop' };
const WIDTH_OF = { mobile: 375, tablet: 768, desktop: 1440 };
const isTiered = ( value ) => value && 'object' === typeof value && [ 'desktop', 'tablet', 'mobile' ].some( ( t ) => t in value );

// What a written attribute paints at a width: { value }, or null where the write paints nothing there. A tier object
// paints its own tier at the width; an empty tier is judged by the block's calibrated paint per width, never by an assumed
// cascade: where the block's default paint of the property changes between the nearest stated wider tier's width and this
// one, the block keeps a fallback of its own at this width (a multi-button's 8px mobile gap under a 12px desktop one) and
// the write paints nothing there; where it is unchanged the stated tier carries down; where calibration never measured
// the property at either width nothing is known and the write paints nothing. A value with no tiers paints every width
// when written as one value, and only the widths it was written at otherwise.
export function paintedAt( w, x, prop, defaultAt ) {
	if ( ! isTiered( w.after ) ) {
		return 'single' === w.how || ( w.widths || [] ).includes( x ) ? { value: w.after } : null;
	}
	if ( TIER_OF[ x ] in w.after ) {
		return { value: w.after[ TIER_OF[ x ] ] };
	}
	const wider = [ 'tablet', 'desktop' ].filter( ( t ) => WIDTH_OF[ t ] > x ).find( ( t ) => t in w.after );
	if ( undefined === wider ) {
		return null;
	}
	// same() refuses an unmeasured side, so a width calibration never read carries nothing down.
	return same( prop, defaultAt( x ), defaultAt( WIDTH_OF[ wider ] ) ) ? { value: w.after[ wider ] } : null;
}

// Whether a calibrated setting's property, or a side effect calibration recorded for it, reaches the row's property on the row's element.
function reaches( c, row, slot ) {
	const paths = [ ...( c.slots || [ c.slot ] ), ...( c.reaches || [] ) ].map( LOOSE );
	if ( ! paths.includes( LOOSE( slot ) ) ) {
		return false;
	}
	const prop = physicalOf( row.property );
	const sets = ( stored ) => stored.split( ',' ).map( ( s ) => s.trim() ).flatMap( ( s ) => expand( s ) ).includes( prop );
	if ( paintedProps( c ).some( sets ) ) {
		return true;
	}
	return ( c.effects || [] ).some( ( e ) => {
		const [ path, effect ] = [ e.slice( 0, e.lastIndexOf( '|' ) ), e.slice( e.lastIndexOf( '|' ) + 1 ) ];
		return LOOSE( path ) === LOOSE( slot ) && sets( effect );
	} );
}

// A written palette slug as the colour it paints (`primary` → `rgb(10, 126, 168)`), from the site's tokens
// (lib/normalise.mjs's snapshot shape: palette [{ slug, colour: { r, g, b, a } }]); any other value unchanged.
export function slugColour( value, palette = [] ) {
	const c = 'string' === typeof value ? palette.find( ( t ) => t.slug === value )?.colour : null;
	return c ? ( c.a < 1 ? `rgba(${ c.r }, ${ c.g }, ${ c.b }, ${ c.a })` : `rgb(${ c.r }, ${ c.g }, ${ c.b })` ) : value;
}

// covered, by a written setting: at every width the row states, what the write paints there (paintedAt) equals the draft's,
// compared in the element's context there (contextAt( width ), elementContext); a palette slug is compared as its colour.
export function coveredBySetting( row, values, writes, cal, contextAt = () => ( {} ), palette = [] ) {
	const fam = familyOf( row.property );
	const defaultAt = ( x ) => defaultPaint( cal, row.slot, x, row.property );
	// A setting not in force at the row's widths (`notInForce`: the block draws another mode there, lib/fill-device-mode.mjs)
	// paints nothing there, whatever it was written.
	const off = new Set( row.notInForce || [] );
	for ( const w of writes ) {
		const c = off.has( w.attr ) ? null : cal?.settings?.[ w.attr ];
		if ( ! c || ( c.state ?? null ) !== ( row.state ?? null ) || ! reaches( c, row, row.slot ) ) {
			continue;
		}
		const ok = Object.keys( values ).map( Number ).every( ( x ) => {
			const painted = paintedAt( w, x, row.property, defaultAt );
			if ( null === painted ) {
				return false;
			}
			// A shape setting by the corner or side the row states, any other by its value. A value that cannot be compared
			// (a padding box against a height a side effect moves) covers nothing.
			const written = slugColour( painted.value, palette );
			const part = written && 'object' === typeof written ? ( fam && 'mixed' !== fam.kind ? written[ 'corner' === fam.kind ? partKey( fam.part ) : fam.part ] : undefined ) : written;
			return undefined !== part && null !== part && same( row.property, String( part ), values[ x ], contextAt( x ) );
		} );
		if ( ok ) {
			return `${ w.attr } was written for this element and paints ${ row.property } at the draft's value`;
		}
	}
	return null;
}

// covered, by the sgsMotion layers written on the node: the timing longhands by every timing the root's layers give them
// (lib/census-conservation.mjs::layerGives: duration, paint and shadow durations, easings and delays), and the transform
// channels by one layer's state values.
export function coveredByMotion( row, values, writes, tokens ) {
	if ( '' !== row.slot ) {
		return null;
	}
	const motion = writes.filter( ( w ) => 'motion' === w.how && w.after?.elements?.root );
	if ( TIMING.includes( row.property ) ) {
		const w = motion.find( ( x ) => Object.values( values ).every( ( raw ) => layerGives( row.property, raw, rootLayerTimings( x.after )[ row.property ], tokens ) ) );
		return w ? `${ w.attr } carries it in its layers` : null;
	}
	const states = motion.flatMap( ( w ) => Object.entries( w.after.elements.root ).filter( ( [ , v ] ) => v?.state?.values ).map( ( [ k, v ] ) => ( { attr: w.attr, key: k, values: v.state.values } ) ) );
	for ( const s of states ) {
		const ok = Object.values( values ).every( ( raw ) => {
			const { channels, unsupported = [], other } = propertyChannels( row.property, raw );
			return ! other && ! unsupported.length && Object.keys( channels ).length > 0 && Object.entries( channels ).every( ( [ k, v ] ) => 'number' === typeof ( s.values[ k ] ?? IDENTITY[ k ] ) && Math.abs( ( s.values[ k ] ?? IDENTITY[ k ] ) - v ) <= Math.max( 0.005, 0.005 * Math.abs( v ) ) );
		} );
		if ( ok ) {
			return `${ s.attr } carries it in its ${ s.key } state`;
		}
	}
	return null;
}

const TIMING = [ 'transition-duration', 'transition-timing-function', 'transition-delay' ];

// Builds the classifier for one Fill run. st: the Fill run state (lib/fill-resolve-state.mjs::makeState).
// Returns settle( { unmapped, writes } ) → { unmapped (the rows still raised), alreadyHeld ([ row + { reason, detail } ]) }.
export function makeSettle( st ) {
	const tokens = clientTokens( st.rawSnapshot );
	const recOf = new Map( st.nodes.map( ( rec ) => [ refOf( st.flat[ rec.index ] ), rec ] ) );
	return function settle( { unmapped, writes } ) {
		const kept = [];
		const alreadyHeld = [];
		for ( const row of unmapped ) {
			if ( 'held:inert' === row.code && RESOLVER_GAP.test( String( row.reason ) ) ) {
				alreadyHeld.push( { ...row, heldReason: 'inert', heldDetail: inertDetail( row ) } );
				continue;
			}
			const rec = recOf.get( row.node );
			const target = rec?.targets.find( ( t ) => t.slot === ( row.slot ?? '' ) );
			const held = rec && target && RESOLVER_GAP.test( String( row.reason ) ) && isCssProperty( row.property ) ? classify( { ...row, slot: row.slot ?? '' }, rec, target ) : null;
			held ? alreadyHeld.push( { ...row, heldReason: held.reason, heldDetail: held.detail } ) : kept.push( row );
		}
		return { unmapped: kept, alreadyHeld };

		function classify( row, rec, target ) {
			const snaps = snapsOf( st, target.id );
			const values = valuesOf( row, snaps );
			if ( ! Object.keys( values ).length ) {
				return null;
			}
			const cal = st.calFor( rec.name, rec );
			const mine = writes.filter( ( w ) => w.node === row.node );
			const contextAt = ( w ) => elementContext( st, rec, target, w );
			const covered = coveredBySetting( row, values, mine, cal, contextAt, st.snapshot?.palette ) ?? coveredByMotion( row, values, mine, tokens );
			if ( covered ) {
				return { reason: 'covered', detail: covered };
			}
			if ( row.state ) {
				return null;
			}
			const widths = Object.keys( values ).map( Number );
			// inherited: no text of its own (its text lives in child nodes), no paint of its own from the block's stylesheet,
			// and the parent renders the same value.
			const own = ( w ) => ownPaint( cal, row.slot, w, row.property, parseFloat( snaps[ w ]?.styles?.[ 'font-size' ] ) || undefined );
			if ( INHERITED.includes( row.property ) && rec.children.length > 0 && widths.every( ( w ) => undefined === own( w ) && same( row.property, values[ w ], parentValue( rec, '' === row.slot ? null : row.slot, row.property, w ), contextAt( w ) ) ) ) {
				return { reason: 'inherited', detail: `${ row.property } is inherited and this element holds no text of its own; its parent renders the same value` };
			}
			// A font longhand on a leaf that prints no text at any width it states and paints no generated content (a `::before` or
			// `::after` with content, an icon font's glyph) shows nothing the value could change, and where its parent renders the
			// same value the leaf only inherits it. A value that differs from the parent is a design value (font-size sets the em
			// basis of the leaf's own sizes) and stays raised: the Fill read carries no shadow-root origin, so a design tool's reset
			// is not told from a design value.
			const paintsNothing = ( w ) => '' === ( snaps[ w ]?.words ?? null ) && ! Object.keys( snaps[ w ]?.pseudo || {} ).length;
			if ( TEXT_ONLY.test( row.property ) && 0 === rec.children.length && widths.every( ( w ) => paintsNothing( w ) && undefined === own( w ) && same( row.property, values[ w ], parentValue( rec, '' === row.slot ? null : row.slot, row.property, w ), contextAt( w ) ) ) ) {
				return { reason: 'inherited', detail: `${ row.property } is inherited and this element prints no text of the block's content and no generated content; its parent renders the same value` };
			}
			return null;
		}

		// What the parent renders: for the node's own root element the parent node's root, for an inner element the node's root; at
		// the top of the surface the theme's page value.
		function parentValue( rec, inner, prop, w ) {
			if ( null !== inner ) {
				return snapsOf( st, `${ rec.index }:` )[ w ]?.styles?.[ prop ];
			}
			if ( null !== rec.parent ) {
				return snapsOf( st, `${ rec.parent }:` )[ w ]?.styles?.[ prop ];
			}
			const root = snapsOf( st, `${ rec.index }:` )[ w ];
			return st.page( st.calFor( rec.name, rec )?.elements?.[ '' ]?._tag ).value( prop, w, parseFloat( root?.styles?.[ 'font-size' ] ) || 16 );
		}
	};
}

// Counts of held rows by reason, every reason present.
export const heldCounts = ( held ) => Object.fromEntries( HELD_REASONS.map( ( r ) => [ r, held.filter( ( h ) => h.heldReason === r ).length ] ) );
