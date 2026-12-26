// Layer 4 of the equivalence engine (Spec 48 FR-48-86): the setting's measured effect replaces its declared name.
// Calibration (lib/calibrate.mjs) records, per setting, the computed longhand it paints and the part it paints it on
// (`property`, `slots`, `reaches`), the other longhands it changed as a side effect (`effects`, "part|longhand"), and, for a
// setting with no css_property, what each of its values changed (`discovered`). A draft longhand is matched against every
// one of those under each of its spellings (lib/css-families.mjs: itself, its standard name, its shorthands, its
// longhands), the shared extensions included (wrapper, typography, sgsChildSizing, the visibility toggles, sgsMotion,
// sticky): they are calibrated like any other setting. A value is written only where calibration measured it (a
// discovered value equal to the draft at every width the draft and the measurement share); a setting whose effect reaches
// the longhand but whose emitted value nothing predicts (FR-48-76) is named as the home, never written.
import { canonicalName, shorthandsOf, longhandsOf, physicalOf, expand, paintedProps, storedKeys } from '../css-families.mjs';
import { attrsFor, attrRow, listedProperties } from '../db.mjs';
import { projectLonghand, sameCanonical } from './values.mjs';
import { mayAnswer, LAYOUT_EFFECTS, layoutContradicts, outvoted, heldElsewhere } from '../discovered-layout.mjs';
import { shownThrough } from '../resolve.mjs';
import { LOOSE, keyOfSlot } from '../slot-key.mjs';
import { readAt, valueNames, recordsOf } from '../discovered-reads.mjs';

export const WIDTHS = [ 375, 768, 1440 ];

// The form two part paths are compared in: without their positions (lib/slot-key.mjs::LOOSE) for a setting of an enclosing block.
const pathKey = ( anyIndex ) => ( p ) => ( anyIndex ? LOOSE( p ) : String( p ?? '' ) );

// A discovered property that every recorded value of the setting paints alike (a block's inner wrapper reading min-width 0px
// under flex, stack and grid alike) is a side effect of the setting being on, not something a value chooses: a draft that
// shows it says nothing about which value to write, and writing one anyway lets the sibling tie-break pick it (a split hero
// given `layout: stack`, whose column rule beat its two-column grid). Such a row is left to the other settings and the
// residual Custom CSS writer. Three recorded values is the whole of a layout setting (flex, stack, grid); two identical
// ones (display under flex and stack, with grid recorded apart) still decide.
const BLIND_VALUES = 3;
export function valueBlind( d ) {
	const records = recordsOf( d );
	return records.length >= BLIND_VALUES && records.every( ( r ) => JSON.stringify( r ) === JSON.stringify( records[ 0 ] ) );
}

// Every name the paint of `prop` can be recorded under: itself, its standard and physical names, its shorthands (nearest
// first) and its longhands.
export function spellingsOf( prop ) {
	const canon = canonicalName( prop );
	return [ ...new Set( [ prop, canon, physicalOf( canon ), ...shorthandsOf( canon ), ...longhandsOf( canon ) ] ) ];
}

// The block's calibrated default paint of `prop` on one part at one width, read through the spelling layer: the
// longhand's own reading, else its value inside a recorded shorthand. Returns { value, via }, { value: undefined, raw,
// via } for a shorthand recorded in a form the longhand cannot be read from (the paint is measured but unread), or
// undefined when no spelling of the property was measured.
export function paintAt( calibration, slot, prop, w, anyIndex = false ) {
	const key = pathKey( anyIndex );
	const elements = calibration?.elements || {};
	const at = keyOfSlot( elements, slot, key );
	const styles = undefined === at ? null : elements[ at ]?.[ w ];
	if ( ! styles ) {
		return undefined;
	}
	const canon = physicalOf( canonicalName( prop ) );
	for ( const name of [ ...new Set( [ prop, canon ] ) ] ) {
		if ( undefined !== styles[ name ] ) {
			return { value: styles[ name ], via: name };
		}
	}
	let unread;
	for ( const short of shorthandsOf( canon ) ) {
		if ( undefined !== styles[ short ] ) {
			const value = projectLonghand( short, styles[ short ], canon );
			if ( undefined !== value ) {
				return { value, via: short };
			}
			unread ??= { value: undefined, raw: styles[ short ], via: short };
		}
	}
	return unread;
}

// Whether a stored property list (a calibrated `property`, comma-separated) paints one of the spellings.
const paintsAny = ( stored, names ) => String( stored ?? '' ).split( ',' ).map( ( s ) => s.trim() ).filter( Boolean ).flatMap( ( s ) => [ s, ...expand( s ) ] ).some( ( s ) => names.includes( s ) );

// Every setting whose measured effect reaches `prop` on `slot` in `state`: [ { attr, via: 'property' | 'reaches' |
// 'effect' | 'discovered', name (the spelling it was found under) } ], strongest evidence first.
export function measuredHomes( calibration, { slot, prop, state = null, anyIndex = false } ) {
	const key = pathKey( anyIndex );
	const names = spellingsOf( prop );
	const out = [];
	for ( const [ attr, c ] of Object.entries( calibration?.settings || {} ) ) {
		if ( ( c.state ?? null ) !== ( state || null ) ) {
			continue;
		}
		const own = ( c.slots || [ c.slot ] ).map( key ).includes( key( slot ) );
		const reached = ( c.reaches || [] ).map( key ).includes( key( slot ) );
		const name = names.find( ( n ) => paintsAny( paintedProps( c ).join( ',' ), [ n ] ) );
		if ( name && ( own || reached ) ) {
			out.push( { attr, via: own ? 'property' : 'reaches', name } );
			continue;
		}
		const effect = ( c.effects || [] ).map( ( e ) => [ e.slice( 0, e.lastIndexOf( '|' ) ), e.slice( e.lastIndexOf( '|' ) + 1 ) ] ).find( ( [ p, l ] ) => key( p ) === key( slot ) && names.includes( l ) );
		if ( effect ) {
			out.push( { attr, via: 'effect', name: effect[ 1 ] } );
		}
	}
	for ( const [ attr, props ] of Object.entries( calibration?.discovered || {} ) ) {
		const name = names.find( ( n ) => props[ n ] && ! valueBlind( props[ n ] ) && ( props[ n ].slots || [] ).map( key ).includes( key( slot ) ) && ( props[ n ].state ?? null ) === ( state || null ) );
		name && out.push( { attr, via: 'discovered', name } );
	}
	const rank = { property: 0, discovered: 1, reaches: 2, effect: 3 };
	return out.sort( ( a, b ) => rank[ a.via ] - rank[ b.via ] || a.attr.localeCompare( b.attr ) );
}

// The setting that holds a zero the draft states: a draft length of 0 at every width it states, where exactly one setting's own
// calibrated property reaches the longhand on this element (`homes`, measuredHomes), that setting is one length for every device (a
// plain string, no tiers) and paints nothing beyond the longhand and its shorthands. Whatever that setting emits from a value (a
// gap, a margin, an inset, a custom property read by one rule), 0 emits as 0, so the value needs no measured effect (FR-48-76 only
// withholds values it cannot predict); layer 2 already held a zero the block paints by default. A setting the DB stores as
// another side of the family (`margin-inline-end`) holds nothing for this one, though its calibrated property is the shorthand.
// Returns { attr, value } or null.
export function zeroHome( { calibration, db, homes, prop, perWidth, state = null } ) {
	const widths = WIDTHS.filter( ( w ) => undefined !== perWidth[ w ] );
	const own = homes.filter( ( h ) => 'property' === h.via );
	if ( state || ! widths.length || 1 !== own.length || ! widths.every( ( w ) => sameCanonical( canonicalName( prop ), perWidth[ w ], '0px' ) ) ) {
		return null;
	}
	const [ { attr } ] = own;
	const row = attrRow( db, calibration?.block, attr );
	const painted = paintedProps( calibration?.settings?.[ attr ] || {} );
	const names = spellingsOf( prop );
	const stored = listedProperties( row?.css_property ).flatMap( ( p ) => storedKeys( p ) );
	const family = shorthandsOf( physicalOf( canonicalName( prop ) ) );
	const otherSide = ! stored.some( ( p ) => names.includes( p ) ) && stored.some( ( p ) => shorthandsOf( physicalOf( canonicalName( p ) ) ).some( ( f ) => family.includes( f ) ) );
	return row && ! otherSide && 'string' === row.attr_type && ! row.is_responsive && painted.length && painted.every( ( p ) => names.includes( p ) ) ? { attr, value: '0px' } : null;
}

// A discovered setting value whose paint of `prop` on `slot` equals the draft (layer 2's comparison) at every width the
// draft states, read under each spelling the discovery recorded (a shorthand's values projected onto the longhand).
// Discovery records a width only where the value changed the paint (lib/calibrate.mjs::discoverEffects), so at a draft
// width it did not record the value paints the block's default, which must equal the draft there too (paintAt); a width
// with neither is unproven, and the value is not written. At least one draft width must be a recorded one.
// `owned` ({ attr: value }, lib/fill-prop.mjs::OWNED): a setting a content writer decided offers only its decided value.
// `vetoed` ({ attr: [ value ] }, lib/fill-prop.mjs::VETOED): a value that hides a part the draft draws never answers.
// `siblings` ({ prop: { width: value } }, the element's other draft properties): a value that records a layout mode (display,
// flex-direction, grid tracks) on this element and so lays its children out on another axis than the draft draws, or turns it
// into a box the row's property does not apply to, is not written on the property match alone (lib/discovered-layout.mjs::layoutContradicts,
// the judgement lib/resolve.mjs::resolveDiscovered applies to the same values).
// Returns { attr, value, name } for one match, { ambiguous: [ 'attr=value' ] } for several, or null.
export function discoveredWrite( calibration, { slot, prop, perWidth, state = null, anyIndex = false, owned = null, vetoed = null, siblings = {} } ) {
	const key = pathKey( anyIndex );
	const canon = physicalOf( canonicalName( prop ) );
	const names = [ ...new Set( [ prop, canon, ...shorthandsOf( canon ) ] ) ];
	const hits = [];
	// A sibling property another setting of the block writes at the draft's value on this element, or one a value of `attr` records at
	// another setting's default (shownThrough), is no evidence for or against a value (the judgement lib/resolve.mjs::resolveDiscovered
	// makes through the same two checks).
	const heldBySetting = ( attr, p2, pw ) => {
		const same = ( a, b ) => sameCanonical( p2, a, b );
		const fits = ( values, at ) => Object.keys( at ).length > 0 && Object.keys( at ).every( ( w ) => undefined !== values[ w ] && same( values[ w ], at[ w ] ) );
		return heldElsewhere( { calibration, slot, lp: key, attr, p2, pw, fits } ) || ( Object.keys( pw ).length > 0 && shownThrough( { block: calibration?.block, slot, lp: key, same, calibration }, attr, p2 ) );
	};
	const reshapes = ( attr, props, value, w ) => {
		const recorded = ( p2 ) => ( ! props[ p2 ]?.state && ( props[ p2 ]?.slots || [] ).map( key ).includes( key( slot ) ) ? readAt( props[ p2 ], value, slot, key )?.[ w ] : undefined );
		return LAYOUT_EFFECTS.some( ( p2 ) => undefined !== recorded( p2 ) ) && layoutContradicts( {
			prop: canon,
			own: true,
			draft: ( p2 ) => ( p2 === canon ? perWidth[ w ] : siblings[ p2 ]?.[ w ] ),
			mine: ( p2 ) => {
				const d = p2 === canon ? perWidth[ w ] : siblings[ p2 ]?.[ w ];
				return undefined !== d && null !== d && heldBySetting( attr, p2, { [ w ]: d } ) ? d : recorded( p2 ) ?? paintAt( calibration, slot, p2, w, anyIndex )?.value;
			},
		} );
	};
	// How many of the draft's other properties on this element the value records at the draft's value, and how many it records
	// differently at a width the draft states (a value says nothing about a property it records nothing for; lib/discovered-layout.mjs::outvoted).
	const against = ( attr, props, value, ws ) => {
		let matched = 0;
		let contradicted = 0;
		for ( const [ p2, e ] of Object.entries( props ) ) {
			if ( names.includes( p2 ) || e?.state || ! ( e.slots || [] ).map( key ).includes( key( slot ) ) || ! siblings[ p2 ] || heldBySetting( attr, p2, Object.fromEntries( ws.filter( ( w ) => undefined !== siblings[ p2 ][ w ] ).map( ( w ) => [ w, siblings[ p2 ][ w ] ] ) ) ) ) {
				continue;
			}
			const seen = ws.filter( ( w ) => undefined !== siblings[ p2 ][ w ] ).map( ( w ) => [ siblings[ p2 ][ w ], readAt( e, value, slot, key )?.[ w ] ] ).filter( ( [ , mine ] ) => undefined !== mine );
			if ( seen.length ) {
				seen.every( ( [ draft, mine ] ) => sameCanonical( p2, draft, mine ) ) ? matched++ : contradicted++;
			}
		}
		return outvoted( matched, contradicted );
	};
	for ( const [ attr, props ] of Object.entries( calibration?.discovered || {} ) ) {
		for ( const name of names ) {
			const d = props[ name ];
			if ( ! d || 'tier_object' === d.tier || valueBlind( d ) || ! ( d.slots || [] ).map( key ).includes( key( slot ) ) || ( d.state ?? null ) !== ( state || null ) ) {
				continue;
			}
			for ( const value of valueNames( d ) ) {
				const values = readAt( d, value, slot, key ) || {};
				if ( ( owned && attr in owned && String( owned[ attr ] ) !== value ) || vetoed?.[ attr ]?.includes( value ) || ! mayAnswer( props, value, canon ) ) {
					continue;
				}
				const ws = WIDTHS.filter( ( w ) => undefined !== perWidth[ w ] );
				if ( ws.some( ( w ) => reshapes( attr, props, value, w ) ) || against( attr, props, value, ws ) ) {
					continue;
				}
				const read = ( w ) => ( undefined === values[ w ] ? paintAt( calibration, slot, canon, w, anyIndex )?.value : ( name === prop || name === canon ? values[ w ] : projectLonghand( name, values[ w ], canon ) ) );
				if ( ws.some( ( w ) => undefined !== values[ w ] ) && ws.every( ( w ) => sameCanonical( canon, perWidth[ w ], read( w ) ) ) ) {
					hits.push( { attr, value, name } );
				}
			}
		}
	}
	const distinct = [ ...new Map( hits.map( ( h ) => [ `${ h.attr }=${ h.value }`, h ] ) ).values() ];
	if ( ! distinct.length ) {
		return null;
	}
	return 1 === distinct.length ? distinct[ 0 ] : { ambiguous: distinct.map( ( h ) => `${ h.attr }=${ h.value }` ) };
}

// The timing longhands timingHome answers for.
export const TIMING_LONGHANDS = [ 'transition-duration', 'transition-timing-function', 'transition-delay', 'animation-duration', 'animation-timing-function', 'animation-delay' ];

// Which setting holds a timing longhand on one part of a block (the transitions-per-property lane's question). ctx:
// { calibration, db }. Calibrated evidence first (the setting's own property, a discovered value set, a reach, a side
// effect), then a framework DB row whose css_property names the longhand (`anim:duration` is animation-duration) and that
// calibration has not placed elsewhere. Returns { attr, via, all: [ every setting whose effect reaches it ] } or null
// when no setting holds it.
export function timingHome( { block, slot, longhand, state = null, anyIndex = false }, { calibration, db } ) {
	if ( ! TIMING_LONGHANDS.includes( longhand ) ) {
		throw new Error( `timingHome answers for ${ TIMING_LONGHANDS.join( ', ' ) }, not ${ longhand }` );
	}
	const all = measuredHomes( calibration, { slot, prop: longhand, state, anyIndex } );
	if ( db ) {
		for ( const r of attrsFor( db, block ) ) {
			const placed = calibration?.settings?.[ r.attr_name ];
			if ( ( r.css_state || null ) === ( state || null ) && ! placed && ! all.some( ( h ) => h.attr === r.attr_name ) && listedProperties( r.css_property ).some( ( p ) => spellingsOf( longhand ).includes( p ) ) ) {
				all.push( { attr: r.attr_name, via: 'declared', name: r.css_property } );
			}
		}
	}
	// A side effect or a reach changes the timing without holding its value (another setting's marker re-timed the part),
	// so only a setting that paints the longhand itself, a discovered value set or a declared row holds it.
	const holder = all.find( ( h ) => ! [ 'effect', 'reaches' ].includes( h.via ) );
	return holder ? { attr: holder.attr, via: holder.via, all } : null;
}
