// A width wrapper that holds only some of its block's children (Spec 48 FR-48-8; the finished site sets the width on the
// rows that wrapper holds). The skeleton unwraps a centring width wrapper and makes it the draft element of its host's content
// band (rules.widthWrapper, lib/skeleton-write-slots.mjs::hostSlot), so Fill reads the wrapper's max-width and padding onto
// the host's band setting and the padding setting painted at that band. That is right when the wrapper holds every child.
// When a child stands outside it (a footer's bottom strip drawn edge to edge below the wrapper of its top and columns rows),
// the host's band would cap and inset that child too: its top line would stop at the content width.
// Once Fill has resolved every node, for a host whose band part's draft element is such a wrapper (a draft element other than
// the host's own, holding at least one but not every in-flow child; a child drawn out of the flow, a positioned layer, says
// nothing), per device tier (a side a tier leaves unset is the larger tier's, a desktop side unset is 0):
//   band         the host's band value goes to every held child's band setting, and the host takes its block default;
//   left, right  the host's side padding is added to every held child's own (each child sits inside the wrapper's padding);
//   top          stays on the host when no in-flow child stands before the wrapper, else it is added to the first held child's;
//   bottom       stays on the host when no in-flow child stands after the wrapper, else it is added to the last held child's.
// Each child's padding setting must paint its own band part, as the host's does. Nothing moves, and a note says why, when a
// held child has no such band and padding, holds a band value of its own, the held children are not one run, the host's
// band part also sums a wrapper inside its element (`draftAbsorbed`), or a padding is not in px.
import { setAttr } from './tree.mjs';
import { sideAt, tierObject } from './fill-form-inset.mjs';
import { isFloating } from './skeleton-footer-slots.mjs';
import { LOOSE } from './resolve.mjs';
import { paintedProps } from './css-families.mjs';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const tplOf = ( f ) => ( f && 'object' === typeof f && 'string' === typeof f.tpl ? f.tpl : null );
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// The setting of a calibration that paints padding at `slot`, or null.
export function paddingSetting( cal, slot ) {
	const hit = Object.entries( cal?.settings || {} ).find( ( [ , s ] ) => paintedProps( s ).includes( 'padding' ) && LOOSE( s.slot ) === LOOSE( slot ) );
	return hit ? hit[ 0 ] : null;
}

// The writes and notes of the pass. nodes: Fill's node records; flat: the tree nodes by index; inventory: the skeleton
// inventory (each draft element's parent and position); bandOf( rec ): the node's band setting { attr, slot } or null
// (lib/fill-band.mjs::bandSetting); calOf( rec ): the node's calibration; defaultOf( block, attr ): the attribute's default.
export function heldBandWrites( { nodes, flat, refOf, inventory, bandOf, calOf, defaultOf } ) {
	const out = { writes: [], notes: [] };
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const inside = ( key, anc ) => {
		for ( let k = key; k; k = byKey.get( k )?.parentKey ) {
			if ( k === anc ) {
				return true;
			}
		}
		return false;
	};
	for ( const host of nodes ) {
		const band = bandOf( host );
		const own = tplOf( host.node?.draftRef );
		const slotKey = band && Object.keys( host.node?.draftSlots || {} ).find( ( s ) => LOOSE( s ) === LOOSE( band.slot ) );
		const wrapper = slotKey ? tplOf( host.node.draftSlots[ slotKey ] ) : null;
		if ( ! own || ! wrapper || ! byKey.has( wrapper ) ) {
			continue;
		}
		const kids = nodes.filter( ( r ) => r.parent === host.index && byKey.has( tplOf( r.node?.draftRef ) ) && ! isFloating( byKey.get( tplOf( r.node.draftRef ) ) ) );
		const held = kids.filter( ( r ) => inside( tplOf( r.node.draftRef ), wrapper ) );
		if ( ! held.length || held.length === kids.length ) {
			continue;
		}
		const ref = refOf( flat[ host.index ] );
		const first = kids.indexOf( held[ 0 ] );
		const last = kids.indexOf( held[ held.length - 1 ] );
		const hostPad = paddingSetting( calOf( host ), band.slot );
		const childOf = new Map( held.map( ( r ) => {
			const b = bandOf( r );
			return [ r, b && { band: b, pad: paddingSetting( calOf( r ), b.slot ) } ];
		} ) );
		const why = ( () => {
			if ( ( host.node.draftAbsorbed || [] ).includes( slotKey ) ) {
				return 'its band part also sums a wrapper inside its own element';
			}
			if ( last - first + 1 !== held.length ) {
				return 'the children the wrapper holds are not one run';
			}
			const lacking = held.find( ( r ) => ! childOf.get( r )?.pad );
			if ( lacking ) {
				return `${ refOf( flat[ lacking.index ] ) } ${ lacking.name } has no padding setting painting a band of its own`;
			}
			const banded = held.find( ( r ) => {
				const v = flat[ r.index ].attributes?.[ childOf.get( r ).band.attr ];
				return undefined !== v && ! same( v, defaultOf( r.name, childOf.get( r ).band.attr ) );
			} );
			return banded ? `${ refOf( flat[ banded.index ] ) } ${ banded.name } holds a band value of its own` : null;
		} )();
		if ( why ) {
			out.notes.push( `${ ref } ${ host.name }: its width wrapper holds only some of its children, but its width stays on it: ${ why }` );
			continue;
		}
		const write = ( rec, attr, value ) => {
			const node = flat[ rec.index ];
			if ( same( value, node.attributes?.[ attr ] ) ) {
				return;
			}
			const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
			undefined === value && delete node.attributes[ attr ];
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'padding' === attr ? 'padding' : 'max-width', attr, before, after: undefined === value ? null : after, widths: [], how: 'held-band' } );
		};
		const hostPadding = hostPad ? flat[ host.index ].attributes?.[ hostPad ] || {} : {};
		const pads = new Map( held.map( ( r ) => [ r, flat[ r.index ].attributes?.[ childOf.get( r ).pad ] || {} ] ) );
		const tiers = TIERS.filter( ( t ) => 'desktop' === t || hostPadding[ t ] || [ ...pads.values() ].some( ( p ) => p[ t ] ) );
		const hostSides = {};
		const childSides = new Map( held.map( ( r ) => [ r, {} ] ) );
		let notPx = null;
		for ( const t of tiers ) {
			const w = Object.fromEntries( SIDES.map( ( s ) => [ s, sideAt( hostPadding, t, s ) ] ) );
			const cs = new Map( held.map( ( r ) => [ r, Object.fromEntries( SIDES.map( ( s ) => [ s, sideAt( pads.get( r ), t, s ) ] ) ) ] ) );
			if ( [ w, ...cs.values() ].some( ( o ) => Object.values( o ).includes( null ) ) ) {
				notPx = t;
				break;
			}
			const before = first > 0;
			const after = last < kids.length - 1;
			hostSides[ t ] = { top: before ? 0 : w.top, right: 0, bottom: after ? 0 : w.bottom, left: 0 };
			for ( const r of held ) {
				const c = cs.get( r );
				childSides.get( r )[ t ] = {
					top: c.top + ( before && r === held[ 0 ] ? w.top : 0 ),
					right: c.right + w.right,
					bottom: c.bottom + ( after && r === held[ held.length - 1 ] ? w.bottom : 0 ),
					left: c.left + w.left,
				};
			}
		}
		if ( notPx ) {
			out.notes.push( `${ ref } ${ host.name }: its width wrapper holds only some of its children, but its width stays on it: a padding at ${ notPx } is not in px` );
			continue;
		}
		const bandValue = flat[ host.index ].attributes?.[ band.attr ];
		const hostDefault = defaultOf( host.name, band.attr );
		if ( undefined !== bandValue && ! same( bandValue, hostDefault ) ) {
			held.forEach( ( r ) => write( r, childOf.get( r ).band.attr, structuredClone( bandValue ) ) );
			write( host, band.attr, undefined === hostDefault ? undefined : structuredClone( hostDefault ) );
		}
		if ( hostPad && Object.keys( hostPadding ).length ) {
			write( host, hostPad, tierObject( hostSides ) );
			held.forEach( ( r ) => write( r, childOf.get( r ).pad, tierObject( childSides.get( r ) ) ) );
		}
		out.notes.push( `${ ref } ${ host.name }: its width wrapper holds ${ held.length } of its ${ kids.length } children, so the band and side padding are theirs (lib/fill-held-band.mjs)` );
	}
	return out;
}
