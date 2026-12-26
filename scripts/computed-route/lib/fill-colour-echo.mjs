// One setting that paints a colour on several parts (Spec 48 FR-48-8): a burger's colour setting sits on the button and reaches
// its bars, which draw their ground from currentColor. The draft reads each part on its own, so the two can disagree: the button's
// text colour is the browser's own default (black; the draft declares none) while each bar declares its own ground (#141414).
// Writing the button's read paints the bars black. A colour the draft DECLARES on a part the setting reaches beats a colour the
// element only has from the browser's default, so the setting takes the declared one. Where the element declares its own colour and
// a reached part declares another, or the reached parts declare different ones, nothing is replaced and a conflict row names both.
import { defaultPaint, notPainted } from './fill-prop.mjs';
import { paintedProps, longhandsOf } from './css-families.mjs';
import { LOOSE } from './slot-key.mjs';
import { belowBreakpointReads } from './fill-width-gate.mjs';

// The properties a part's own colour can be drawn from currentColor in.
export const FOLLOW_PROPS = [ 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'text-decoration-color' ];

// Whether a computed colour paints something (not transparent).
export const opaque = ( v ) => /^rgba?\(/i.test( String( v ?? '' ).trim() ) && ! /^rgba\([^)]*,\s*0(\.0+)?\s*\)$/i.test( String( v ).trim() );

// The parts one colour setting of an element reaches: the record's `reaches` of every setting that paints `color` on the
// element's own slot at rest, minus the element itself. A set of LOOSE slot keys.
export function reachedSlots( cal, slot ) {
	const reached = new Set();
	for ( const s of Object.values( cal?.settings ?? {} ) ) {
		if ( paintedProps( s ).includes( 'color' ) && ! s.state && ( s.slots || [ s.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( slot ) ) ) {
			( s.reaches || [] ).forEach( ( r ) => reached.add( LOOSE( r ) ) );
		}
	}
	reached.delete( LOOSE( slot ) );
	return reached;
}

// Whether a setting of the block paints `prop` on the slot at rest, by name or through a shorthand (border-color paints
// border-top-color): such a part is that setting's to write, not a follower.
const paintedHere = ( cal, slot, prop ) => Object.values( cal?.settings ?? {} ).some( ( s ) => ! s?.state && paintedProps( s ).some( ( p ) => p === prop || longhandsOf( p ).includes( prop ) ) && ( s.slots || [ s.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === LOOSE( slot ) ) );

// The parts that draw their own colour from the element's colour: each other target of the node whose slot the colour setting
// reaches, for each colour property where the draft declares an opaque value, the block's own default paints the element's default
// colour (so the property follows currentColor) and no setting paints that property on the part.
// Returns [ { slot, id, prop, at: { width: { value, declared } } } ].
export function echoFollowers( { st, rec, target, cal, ownAt, widths } ) {
	const reached = reachedSlots( cal, target.slot );
	if ( ! reached.size ) {
		return [];
	}
	const out = [];
	for ( const t of rec.targets ) {
		if ( t.id === target.id || t.state || ! reached.has( LOOSE( t.slot ) ) ) {
			continue;
		}
		// A part drawn only below its block's own breakpoint (the burger's bars) holds the read of the widest width it is drawn at, at the
		// tiers the element itself is widened to (lib/fill-width-gate.mjs::belowBreakpointReads).
		const drawn = Object.fromEntries( widths.map( ( w ) => [ w, st.reads.widths?.[ w ]?.[ t.id ] ] ).filter( ( [ , r ] ) => r && ! r.missing ) );
		const snaps = belowBreakpointReads( { db: st.db, block: rec.name, attributes: st.flat?.[ rec.index ]?.attributes, snaps: drawn, readWidths: widths } );
		const from = Object.fromEntries( Object.keys( snaps ).map( ( w ) => [ w, Object.keys( drawn ).find( ( k ) => drawn[ k ] === snaps[ w ] ) ] ) );
		for ( const prop of FOLLOW_PROPS ) {
			if ( paintedHere( cal, t.slot, prop ) ) {
				continue;
			}
			const at = {};
			for ( const w of widths ) {
				const read = snaps[ w ];
				const value = read?.styles?.[ prop ];
				const declared = st.reads.declared?.[ from[ w ] ]?.[ t.id ]?.[ prop ];
				const base = ownAt( w );
				if ( read && null != declared && opaque( value ) && undefined !== base && defaultPaint( cal, t.slot, w, prop ) === base && ! ( 'background-color' !== prop && notPainted( prop, read.styles || {}, read ) ) ) {
					at[ w ] = { value, declared: String( declared ) };
				}
			}
			Object.keys( at ).length && out.push( { slot: t.slot, id: t.id, prop, at } );
		}
	}
	return out;
}

const sameColour = ( a, b ) => String( a ).replace( /\s+/g, '' ) === String( b ).replace( /\s+/g, '' );
const holdsValue = ( v ) => undefined !== v && null !== v && '' !== v;

// The shorthands that state a follow property's colour.
const SHORTHANDS = { 'background-color': [ 'background' ], 'outline-color': [ 'outline' ], 'text-decoration-color': [ 'text-decoration' ] };

// Whether a part takes `prop` from the colour of another element of its block: the block's stylesheet draws the property from
// currentColor on the part (stated( slot ): its declarations there, lib/fill-part-css.mjs::restingPaint), a colour setting the node saves
// on that element reaches the part, no setting paints the property on the part itself, and at each width in `widths` the draft
// draws the part in that element's colour. Written as a rule of its own, such a colour stays put while the element's hover or
// pressed colour changes. Returns { slot, attr } of the element it follows, or null.
export function followsTextColour( { rec, node, target, cal, reads, prop, widths, stated } ) {
	if ( ! FOLLOW_PROPS.includes( prop ) || ! widths.length || paintedHere( cal, target.slot, prop ) ) {
		return null;
	}
	const own = stated( target.slot );
	const borders = prop.startsWith( 'border-' ) ? [ 'border', 'border-color', prop.replace( '-color', '' ) ] : [];
	if ( ! [ prop, ...( SHORTHANDS[ prop ] ?? [] ), ...borders ].some( ( p ) => /\bcurrentcolor\b/i.test( own[ p ] ?? '' ) ) ) {
		return null;
	}
	for ( const [ attr, s ] of Object.entries( cal?.settings ?? {} ) ) {
		const home = 'string' === typeof s.slot ? LOOSE( s.slot ) : null;
		if ( s.state || null === home || home === LOOSE( target.slot ) || ! paintedProps( s ).includes( 'color' ) || ! holdsValue( node.attributes?.[ attr ] ) || ! ( s.reaches ?? [] ).some( ( r ) => LOOSE( r ) === LOOSE( target.slot ) ) ) {
			continue;
		}
		const host = rec.targets.find( ( t ) => ! t.state && LOOSE( t.slot ) === home );
		const follows = !! host && widths.every( ( w ) => {
			const [ mine, theirs ] = [ reads.widths?.[ w ]?.[ target.id ], reads.widths?.[ w ]?.[ host.id ] ];
			const text = theirs && ( theirs.ownColour ?? theirs.styles?.color );
			const value = mine?.styles?.[ prop ];
			return !! value && !! text && sameColour( value, text );
		} );
		if ( follows ) {
			return { slot: host.slot, attr };
		}
	}
	return null;
}

// The element's colour per width after the reached parts' declared colours are weighed in.
//   draft: { width: colour } the element's read; ownDeclared: ( width ) => the colour the draft declares on the element (null: none);
//   followers: echoFollowers' list.
// Returns { draft, taken: [ { width, value, was, from: [ 'slot prop' ] } ], conflicts: [ { widths, reason } ] }.
export function colourEcho( { draft, ownDeclared, followers } ) {
	const out = { draft: { ...draft }, taken: [], conflicts: [] };
	const clash = new Map();
	for ( const w of Object.keys( draft ) ) {
		const seen = followers.filter( ( f ) => f.at[ w ] ).map( ( f ) => ( { from: `${ f.slot } ${ f.prop }`, value: f.at[ w ].value } ) );
		const values = [ ...new Set( seen.map( ( s ) => s.value ) ) ];
		if ( ! values.length || ( 1 === values.length && values[ 0 ] === draft[ w ] ) ) {
			continue;
		}
		const own = ownDeclared( w );
		if ( null == own && 1 === values.length ) {
			out.draft[ w ] = values[ 0 ];
			out.taken.push( { width: w, value: values[ 0 ], was: draft[ w ], from: seen.map( ( s ) => s.from ) } );
			continue;
		}
		const reason = null != own
			? `the element declares ${ own } (read ${ draft[ w ] }) and ${ seen.map( ( s ) => `${ s.from } declares ${ s.value }` ).join( ', ' ) }`
			: `the parts it reaches declare ${ seen.map( ( s ) => `${ s.value } on ${ s.from }` ).join( ', ' ) }`;
		clash.set( reason, [ ...( clash.get( reason ) ?? [] ), Number( w ) ] );
	}
	out.conflicts = [ ...clash ].map( ( [ reason, widths ] ) => ( { widths, reason } ) );
	return out;
}

// The colour a state hold takes as the element's resting colour (lib/fill-state.mjs::restingOf reads `ownColour` as the colour the
// element holds): the colour the setting was given from the parts it reaches, not the browser's default the element was read at.
// A hover held at the read colour would turn the burger #000000 over bars the draft draws #141414.
export function holdEchoedColour( { reads, id, taken } ) {
	for ( const t of taken ) {
		const snap = reads?.widths?.[ t.width ]?.[ id ];
		snap && ! snap.missing && ( snap.ownColour = t.value );
	}
}

// What the echo took, as the origin map records it for Solve (lib/solve-colour-echo.mjs): { node, slot, prop, at: { width: colour } },
// the element's slot and the colour each width took from the parts the setting reaches.
export const echoRecord = ( { node, slot, prop, taken } ) => ( { node, slot, prop, at: Object.fromEntries( taken.map( ( t ) => [ String( t.width ), t.value ] ) ) } );

// The origin map with each echo added to its node's `echo` list (a node the map does not name, a hand-authored skeleton's, gets none).
// Returns the map.
export function withEchoes( origin, echoes ) {
	for ( const { node, ...rest } of echoes || [] ) {
		origin[ node ] && ( origin[ node ].echo = [ ...( origin[ node ].echo || [] ).filter( ( e ) => e.slot !== rest.slot || e.prop !== rest.prop ), rest ] );
	}
	return origin;
}
