// The rule for a step that runs after Fill and writes over a value already saved: it may add and correct, but it may not take
// something away unread. What a write TAKES is a whole value unset, a key or a list item dropped, or the colour dropped out of a
// longer value (a shadow). A write is kept when
//   - nothing was saved before it, or it takes nothing and the value carries no hold;
//   - its op reads the live page after writing (`checks`), which puts back a write that fails (lib/apply-write.mjs);
//   - what it takes is carried: the same value written by the same op into another setting (a shadow split into shape and colour,
//     a switch renamed), or a tablet or phone override whose base value the new value states;
//   - it removes a state setting whose property the block paints nothing for by itself in that state (the site look's calibration
//     record, or the button preset's declared hover), so there is nothing for the removal to uncover.
// Anything else is refused, with why the value was saved (Fill's own record: `how`, `hold`). A value Fill holds on purpose (a
// `hold`) is also not changed by a write that names no draft record. A ruling (family `ruling`) is Bean's decision, never judged.

import fs from 'node:fs';
import { foldOps } from './apply-ops.mjs';
import { latestReports } from './custom-css-log.mjs';
import { defaultStateLook } from './fill-state.mjs';
import { presetHoverProps } from './fill-hover-cover.mjs';
import { LOOSE } from './resolve.mjs';
import { longhands } from './calibrate-props.mjs';
import { colourOf } from './motion-effect-element.mjs';
import { withInnerRootAliases } from '../solve.mjs';

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
const isObject = ( v ) => null !== v && 'object' === typeof v;
const empty = ( v ) => undefined === v || null === v || '' === v || ( isObject( v ) && ! Object.keys( v ).length );
const COLOUR = /(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8}\b|var\(--wp--preset--color--[\w-]+\)/gi;
const coloursIn = ( v ) => String( v ).match( COLOUR ) ?? [];
// A colour standing inside a longer value (a shadow, a gradient, a border): dropping it drops a part, while one colour replacing
// another, or a lone colour becoming a token, is a change.
const holdsColourPart = ( v ) => 'string' === typeof v && coloursIn( v ).length > 0 && '' !== v.replace( COLOUR, '' ).trim();

// The leaves of a value: [ { path: [ key ], value } ].
function leaves( value, path = [] ) {
	return isObject( value ) ? Object.entries( value ).flatMap( ( [ k, v ] ) => leaves( v, [ ...path, k ] ) ) : [ { path, value } ];
}
const at = ( value, path ) => path.reduce( ( v, k ) => ( isObject( v ) ? v[ k ] : undefined ), value );

// What `after` no longer holds of `before`: [ { path, value, colour? } ].
export function takenFrom( before, after, path = [] ) {
	if ( empty( before ) || same( before, after ) ) {
		return [];
	}
	if ( empty( after ) ) {
		return leaves( before, path ).filter( ( l ) => ! empty( l.value ) );
	}
	if ( isObject( before ) && isObject( after ) ) {
		return Object.keys( before ).flatMap( ( k ) => takenFrom( before[ k ], after[ k ], [ ...path, k ] ) );
	}
	if ( holdsColourPart( before ) && 'string' === typeof after && ! coloursIn( after ).length ) {
		return coloursIn( before ).map( ( value ) => ( { path, value, colour: true } ) );
	}
	return [];
}

// A tablet or phone override whose base value the new value states: `devices.<tier>.<key>` beside `base.values.<key>`, or a
// `tablet`/`mobile` key beside `desktop`.
function baseStates( after, path ) {
	const i = path.indexOf( 'devices' );
	if ( i >= 0 && path.length > i + 2 ) {
		const [ head, rest ] = [ path.slice( 0, i ), path.slice( i + 2 ) ];
		return [ [ 'base', 'values' ], [ 'base' ], [ 'values' ] ].some( ( mid ) => ! empty( at( after, [ ...head, ...mid, ...rest ] ) ) );
	}
	return [ 'tablet', 'mobile' ].includes( path.at( -1 ) ) && ! empty( at( after, [ ...path.slice( 0, -1 ), 'desktop' ] ) );
}

// The same colour however it is spelt (`rgba(7, 60, 80, 0.5)` and `rgba(7,60,80,.5)`).
const sameColour = ( a, b ) => {
	const [ x, y ] = [ colourOf( a ), colourOf( b ) ];
	return x && y ? x.hex === y.hex && x.alpha === y.alpha : a === b;
};

// Whether something taken from one setting is written by the same op elsewhere. others: the after values of its other settings.
function carried( item, after, others ) {
	if ( item.colour ) {
		return others.some( ( v ) => leaves( v ).some( ( l ) => coloursIn( l.value ?? '' ).some( ( c ) => sameColour( c, item.value ) ) ) );
	}
	return baseStates( after, item.path ) || others.some( ( v ) => same( at( v, item.path ), item.value ) );
}

// Whether the block paints `attr`'s property by itself in the setting's state. null for a setting of no state.
export function paintsInState( { db, block, attributes, attr, calFor, rawSnapshot } ) {
	const row = db.prepare( 'SELECT css_property, css_state FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );
	if ( ! row?.css_state || ! row.css_property ) {
		return null;
	}
	const props = [ row.css_property, ...longhands( row.css_property ) ];
	if ( 'hover' === row.css_state && props.some( ( p ) => presetHoverProps( { db, block, attributes, rawSnapshot } ).has( p ) ) ) {
		return true;
	}
	const record = calFor?.( block );
	if ( ! record ) {
		// With no record nothing says the block paints nothing, so the value stays.
		return true;
	}
	const cal = withInnerRootAliases( record, block );
	const look = defaultStateLook( cal, row.css_state, {} );
	// The element the setting sits on: its own slot, not every element it reaches (a part only colour settings reach lists
	// colour as painted whatever the block does there).
	const slot = LOOSE( cal.settings?.[ attr ]?.slot ?? '' );
	return props.some( ( p ) => look[ slot ]?.has( p ) );
}

// Fill's last record of every value it wrote, per surface of a client's build folder: ( surface, ref, attr ) => the write or null.
export function fillRecords( buildDir ) {
	const bySurface = new Map( latestReports( buildDir ).map( ( r ) => [ r.surface, r.file ] ) );
	const read = new Map();
	return ( surface, ref, attr ) => {
		if ( ! read.has( surface ) ) {
			const file = bySurface.get( surface );
			const writes = file ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).writes ?? [] : [];
			read.set( surface, new Map( writes.map( ( w ) => [ `${ w.node }|${ w.attr }`, w ] ) ) );
		}
		return read.get( surface ).get( `${ ref }|${ attr }` ) ?? null;
	};
}

const label = ( items ) => [ ...new Set( items.map( ( i ) => ( i.colour ? `its colour ${ i.value }` : i.path.join( '.' ) || `the value ${ JSON.stringify( i.value ) }` ) ) ) ].join( ', ' );

// The writes of one op judged by the rule. saved: the block's saved settings; record( surface, ref, attr ): fillRecords;
// paints( attr ): paintsInState for this block. Returns { writes (the kept ones), refused: [ { attr, why } ] }.
export function lateWrites( { op, saved = {}, record = () => null, paints = () => null } ) {
	if ( op.insert || 'ruling' === op.family || op.checks?.length || ! op.writes?.length ) {
		return { writes: op.writes, refused: [] };
	}
	const after = foldOps( [ op ], { [ op.postId ]: { blocks: { [ op.ref ]: { attrs: saved } } } } ).get( op.postId ).get( op.ref ).node.attributes;
	const written = [ ...new Set( op.writes.map( ( w ) => w.attr ) ) ];
	const refused = [];
	for ( const attr of written ) {
		const before = saved[ attr ];
		if ( same( before, after[ attr ] ) ) {
			continue;
		}
		// The record speaks for the saved value only while it is the one Fill left there.
		const found = record( op.surface, op.ref, attr );
		const why = found && same( found.after, before ) ? found : null;
		const taken = takenFrom( before, after[ attr ] ).filter( ( i ) => ! carried( i, after[ attr ], written.filter( ( a ) => a !== attr ).map( ( a ) => after[ a ] ) ) );
		const saidBy = why ? `${ why.how }${ why.hold ? `, "${ why.hold }"` : '' }` : 'no Fill record';
		if ( ! taken.length ) {
			const stillThere = ! empty( after[ attr ] );
			stillThere && why?.hold && ! op.record && refused.push( { attr, why: `${ attr } is held on purpose (${ saidBy }) and this write names no draft record` } );
			continue;
		}
		const paintsThere = empty( after[ attr ] ) ? paints( attr ) : null;
		if ( false === paintsThere ) {
			continue;
		}
		refused.push( { attr, why: `${ attr } would lose ${ label( taken ) } (saved by ${ saidBy })${ paintsThere ? ', and the block paints this by itself in that state' : '' }` } );
	}
	const out = new Set( refused.map( ( r ) => r.attr ) );
	return { writes: op.writes.filter( ( w ) => ! out.has( w.attr ) ), refused };
}
