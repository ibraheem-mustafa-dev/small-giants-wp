// An inherited text property written as a Custom CSS rule on a part passes to the words of every part inside it. Fill judged those
// parts before the rule existed: a description whose font the draft sets to Source Sans 3 at 400 was settled "equal" to its own
// calibrated paint (nothing written), then the residual pass wrote Montserrat 700 on the tile around it, and the clone's description
// took the tile's font (an enquiry form, IN-120 and IN-147). The rule is the ancestor write that changes what the part inherits,
// so the part's draft value is judged again here, after it: each text part inside the rule's part that the draft draws with another
// value, and that no setting set on this node holds, gets a rule of its own beside the parent's, with the draft's value.
//
// inheritPins( { rec, node, reads, target, cal, prop, widths, values, row, written } )   the rows to add: [ { row, target, pin: true } ], one per
//   such part. `values` is the rule's value at each width in `widths`. A part sitting inside another pinned or held part inherits that
//   part's draft value, not the rule's, so it is judged against it (a span in a pinned description). Never for a state, a property
//   that does not inherit, a pseudo-element or a special slot, a part with no words or one the draft does not read at a width.
//   `written` (a Set of setting names) holds the settings pinThroughSetting wrote earlier in the pass: a setting shared by the copies of a
//   part was written for one copy, so it does not count as holding the look of the others.
//
// pinThroughSetting( { pin, rec, node, cal, prop, ctx, out } )   where the block has a setting that paints `prop` on the pinned part
//   (calibration: `tileDescriptionFontWeight`, unset on the node), the pin is that setting, written through the main resolver
//   (lib/fill-regap.mjs::reresolve, lib/fill-prop.mjs::resolveProperty) with the draft's value at each width and committed as a
//   write (`how: 'inherit-pin'`): true when it wrote. A pin the resolver does not write (no setting for the part and property, a
//   value no measured value of the setting equals, a gap) stays the Custom CSS rule inheritPins returned, so Custom CSS holds only
//   what no setting can.
//
// nests( outer, inner )   whether part `inner` sits inside part `outer` in the block's markup (every part sits inside the root): its
//   path continues the outer one's. Two paths to one element under different wrappers (an icon's glyph with and without its link)
//   are alternatives, not one inside the other.
import { isInherited, paintedProps, canonicalName } from './css-families.mjs';
import { LOOSE } from './resolve.mjs';
import { reresolve, commit } from './fill-regap.mjs';

export const nests = ( outer, inner ) => {
	const [ o, i ] = [ String( outer ?? '' ).trim(), String( inner ?? '' ).trim() ];
	return '' !== i && ( '' === o || ( i.length > o.length && i.startsWith( o ) && /^\s*>?\s/.test( i.slice( o.length ) ) ) );
};

const isSet = ( v ) => undefined !== v && null !== v && '' !== v && ! ( 'object' === typeof v && ! Object.keys( v ).length );

// Whether a setting this node holds a value for paints `prop` at rest on `slot` (the part keeps its own look whatever the parts above it inherit).
// A setting calibrated on one copy of a repeated part holds the others. Where the part's exact path has a setting of its own (sibling
// buttons), a setting calibrated on another position does not hold it.
function heldAt( { cal, node, prop, slot, written } ) {
	const painting = Object.entries( cal?.settings ?? {} ).filter( ( [ , o ] ) => ! o.state && paintedProps( o ).includes( prop ) ).map( ( [ attr, o ] ) => [ attr, ( o.slots || [ o.slot ] ).filter( ( p ) => p ) ] );
	const own = painting.some( ( [ , paths ] ) => paths.includes( slot ) );
	const holds = ( p ) => LOOSE( p ) === LOOSE( slot ) && ( ! own || p === slot || p === LOOSE( p ) );
	return painting.some( ( [ attr, paths ] ) => ! written?.has( attr ) && isSet( node?.attributes?.[ attr ] ) && paths.some( holds ) );
}

export function inheritPins( { rec, node, reads, target, cal, prop, widths, values, row, written = null } ) {
	if ( ! isInherited( prop ) ) {
		return [];
	}
	const at = ( t, w ) => {
		const r = reads.widths?.[ w ]?.[ t.id ];
		return r && ! r.missing && r.words && undefined !== r.styles?.[ prop ] && '' !== r.styles[ prop ] ? String( r.styles[ prop ] ).trim() : undefined;
	};
	const parts = rec.targets.filter( ( t ) => t.id !== target.id && t.slot && ! String( t.slot ).startsWith( '>' ) && ! /::/.test( t.slot ) && nests( target.slot, t.slot ) )
		.sort( ( a, b ) => a.slot.length - b.slot.length );
	const settled = [];
	const pins = [];
	for ( const t of parts ) {
		const own = widths.filter( ( w ) => undefined !== at( t, w ) );
		if ( ! own.length ) {
			continue;
		}
		// What the part inherits: the nearest part above it that keeps its own draft value, else the rule's.
		const above = settled.filter( ( s ) => nests( s.slot, t.slot ) ).sort( ( a, b ) => b.slot.length - a.slot.length )[ 0 ];
		const inherited = ( w ) => ( above ? at( above, w ) : undefined ) ?? String( values[ w ] ).trim();
		if ( heldAt( { cal, node, prop, slot: t.slot, written } ) ) {
			settled.push( t );
			continue;
		}
		const differs = own.filter( ( w ) => at( t, w ) !== inherited( w ) );
		if ( ! differs.length ) {
			continue;
		}
		settled.push( t );
		const map = Object.fromEntries( own.map( ( w ) => [ w, at( t, w ) ] ) );
		pins.push( { target: t, pin: true, row: { node: row.node, block: row.block, slot: t.slot, state: null, property: canonicalName( prop ), value: JSON.stringify( map ), reason: `inherit-pin: ${ target.slot || 'the root' } is written with ${ prop } ${ values[ differs[ 0 ] ] }, and the draft draws the words in ${ t.slot } with ${ at( t, differs[ 0 ] ) }, which they would inherit` } } );
	}
	return pins;
}

// settingPins( { writes, nodes, flat, reads, calFor, written } )   the rows a SETTING write on a part passes on to the parts inside it. A setting
//   of a part (a menu row's font family, `itemFontFamily` on the link) is the ancestor write that changes what its text parts inherit, as a
//   Custom CSS rule on the part is, yet Fill judged a badge inside the link "equal" to the value the block's root shows before the setting
//   was written, so the badge took the link's font. A write a later one replaced (`supersededBy`, or a later write of the same setting for the same width: the value of the words inside the link took its place) passes nothing on. Every write of an inherited property on a part (one that is not the root) is read
//   again for each copy of that part (a setting holds every row of a list) and its parts go through inheritPins with the value the draft
//   shows on the written part. A part that holds symbols only (an arrow typed in a circle) is no pin. Returns [ { rec, pins } ] grouped by node,
//   each pin the shape inheritPins returns, one per part copy and property.
export function settingPins( { writes, nodes, flat, reads, calFor, written = null } ) {
	const found = new Map();
	const widths = Object.keys( reads.widths || {} ).map( Number );
	const words = ( t, x ) => String( reads.widths?.[ x ]?.[ t.id ]?.words ?? '' );
	// A setting holds one value per width: a later write of the same setting on the same block for a width this one covers replaces it.
	const replaced = ( w, i ) => writes.some( ( v, j ) => j > i && v.index === w.index && v.attr === w.attr && ( v.widths || [] ).some( ( x ) => ( w.widths || [] ).includes( x ) ) && JSON.stringify( v.after ) !== JSON.stringify( w.after ) );
	for ( const [ i, w ] of writes.entries() ) {
		const rec = nodes.find( ( n ) => n.index === w.index );
		const node = flat[ w.index ];
		if ( ! rec || ! node || ! w.slot || w.state || ! w.prop || ! isInherited( w.prop ) || ! [ 'single', 'tiers' ].includes( w.how ) || undefined !== w.supersededBy || replaced( w, i ) ) {
			continue;
		}
		const cal = calFor( rec.name, rec );
		const c = cal?.settings?.[ w.attr ];
		const home = new Set( ( c?.slots || [ c?.slot ] ).filter( ( p ) => p ).map( LOOSE ) );
		const from = rec.targets.find( ( t ) => t.slot === w.slot );
		// The write was read on the part it paints, or on a part inside it (a link's font read on its words): either way the painted part
		// passes the value to everything inside it.
		const read = LOOSE( w.slot );
		if ( ! c || c.state || ! from || ! [ ...home ].some( ( h ) => h === read || read.startsWith( `${ h } > ` ) ) ) {
			continue;
		}
		const prop = canonicalName( w.prop );
		const shows = ( t, x ) => {
			const r = reads.widths?.[ x ]?.[ t.id ];
			return r && ! r.missing && r.styles?.[ prop ] ? String( r.styles[ prop ] ).trim() : undefined;
		};
		const values = Object.fromEntries( widths.filter( ( x ) => undefined !== shows( from, x ) ).map( ( x ) => [ x, shows( from, x ) ] ) );
		const at = Object.keys( values ).map( Number );
		// Every copy of the written part: the setting's value reaches the parts inside each.
		for ( const copy of rec.targets.filter( ( t ) => t.slot && home.has( LOOSE( t.slot ) ) ) ) {
			for ( const pin of inheritPins( { rec, node, reads, target: copy, cal, prop, widths: at, values, row: { node: w.node, block: rec.name }, written } ) ) {
				// A part holding symbols only (an arrow typed in a circle) has no letters for a font or case to show on.
				if ( ! widths.some( ( x ) => /[\p{L}\p{N}]/u.test( words( pin.target, x ) ) ) ) {
					continue;
				}
				const key = JSON.stringify( [ rec.index, pin.target.id, prop ] );
				found.has( key ) || found.set( key, { rec, pin } );
			}
		}
	}
	// One pin per part copy and property; the residual pass writes a rule on each copy of a fixed set of parts, and on every copy of a loop's body once.
	const out = new Map();
	for ( const { rec, pin } of found.values() ) {
		out.has( rec.index ) || out.set( rec.index, { rec, pins: [] } );
		out.get( rec.index ).pins.push( pin );
	}
	return [ ...out.values() ];
}

// Whether a setting of the block paints `prop` at rest on `slot`, set or not (calibration's own record of it).
const hasSetting = ( cal, prop, slot ) => Object.values( cal?.settings ?? {} ).some( ( o ) => ! o.state && paintedProps( o ).includes( prop ) && ( o.slots || [ o.slot ] ).some( ( p ) => p && LOOSE( p ) === LOOSE( slot ) ) );

export function pinThroughSetting( { pin, rec, node, cal, prop, ctx, out } ) {
	out.pinned ||= new Set();
	if ( ! hasSetting( cal, prop, pin.target.slot ) ) {
		return false;
	}
	const draft = JSON.parse( pin.row.value );
	const res = reresolve( { rec, node, target: pin.target, slot: pin.target.slot, prop, draft, ctx } );
	if ( ! res.writes?.length ) {
		return false;
	}
	// A setting this node already holds with another value (an earlier copy's pin: the copies of a part share one setting) is never overwritten.
	if ( res.writes.some( ( w ) => isSet( node.attributes?.[ w.attr ] ) && JSON.stringify( node.attributes[ w.attr ] ) !== JSON.stringify( w.value ) ) ) {
		return false;
	}
	commit( out, { rec, node, row: pin.row, prop, res: { ...res, included: res.included ?? draft }, how: 'inherit-pin', note: `${ pin.target.slot } is inside a part written with ${ prop } as a rule; its setting holds the draft's value so it does not inherit the rule's` } );
	res.writes.forEach( ( w ) => out.pinned.add( w.attr ) );
	return true;
}
