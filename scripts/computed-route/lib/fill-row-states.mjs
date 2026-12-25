// What a part does at some widths only, written to the settings that hold it per device (Spec 48 FR-48-50, FR-48-57), after
// every other pass of Fill:
// - a part the draft's own condition hides at a width (an sc-if on `isM`, on `w >= 768`, read by lib/fill-width-gate.mjs::shownAt)
//   is hidden by the block's per-device hide setting for that part (a `display` setting named `…Hidden`, framework DB), where
//   the block draws it at every width and nothing else has set the setting;
// - a row the block can pin to the screen's edge (`rules.rowStates.sticky` in the skeleton decisions): the devices the draft
//   draws it `position: sticky` on are written to the block's switch, and the row's own settings for its pinned look are
//   written from those devices only. A device that is not pinned takes the row's ordinary space above it, and a row pinned on no
//   device takes no pinned setting at all (the block prints none of them there).
import fs from 'fs';
import { setAttr } from './tree.mjs';
import { shownAt, hiddenRanges, tiersOf, tplKey } from './fill-width-gate.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const WIDTH_OF = { desktop: 1440, tablet: 768, mobile: 375 };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];

export const rowStateRules = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.rowStates ?? {};

// The settings of `block` that hide one of its parts per device.
export const hideSettings = ( db, block ) => db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_property = 'display' AND attr_type = 'object' AND attr_name LIKE '%Hidden' ORDER BY attr_name" ).all( block ).map( ( r ) => r.attr_name );

// A per-device object with a device written only where its value differs from the device above it (`first` is what an empty
// setting means at desktop).
export function byDevice( values, first ) {
	const out = {};
	let above = first;
	for ( const t of TIERS ) {
		if ( undefined === values[ t ] ) {
			continue;
		}
		if ( JSON.stringify( values[ t ] ) !== JSON.stringify( above ) ) {
			out[ t ] = values[ t ];
		}
		above = values[ t ];
	}
	return out;
}

// nodes: Fill's node records; flat: the tree nodes by index; reads: the draft's reads by width; facts: the fact record;
// slotOf( block, attr ): the calibrated element the setting paints; writes and unmapped: what the run holds so far, both
// edited in place (a pinned-row setting written from an unpinned device is taken back). Returns { writes, notes }.
export function rowStateWrites( { nodes, flat, refOf, reads, facts, db, slotOf, rootComponent = null, writes, unmapped, rules = rowStateRules() } ) {
	const out = { writes: [], notes: [] };
	const styleOf = ( rec, slot, tier ) => {
		const s = reads?.widths?.[ WIDTH_OF[ tier ] ]?.[ `${ rec.index }:${ slot }` ];
		return s && ! s.missing ? s.styles : null;
	};
	const put = ( rec, attr, value, prop, slot, how ) => {
		const node = flat[ rec.index ];
		const { before, after } = setAttr( node, { attr, value } );
		out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot, prop, attr, before, after, widths: [], how } );
	};
	// What this run itself wrote to a setting of a node is taken back: the setting goes to what the skeleton held.
	const takeBack = ( rec, attr ) => {
		const mine = writes.filter( ( w ) => w.index === rec.index && w.attr === attr );
		if ( ! mine.length ) {
			return false;
		}
		const node = flat[ rec.index ];
		if ( null === mine[ 0 ].before || undefined === mine[ 0 ].before ) {
			delete node.attributes[ attr ];
		} else {
			node.attributes[ attr ] = mine[ 0 ].before;
		}
		mine.forEach( ( w ) => writes.splice( writes.indexOf( w ), 1 ) );
		return true;
	};
	const hides = new Map();
	for ( const rec of nodes ) {
		hides.has( rec.name ) || hides.set( rec.name, hideSettings( db, rec.name ) );
		for ( const attr of hides.get( rec.name ) ) {
			const slot = slotOf( rec.name, attr );
			const target = slot ? rec.targets.find( ( t ) => t.slot === slot && ! t.state ) : null;
			if ( ! target || undefined !== flat[ rec.index ].attributes?.[ attr ] ) {
				continue;
			}
			const gated = shownAt( facts, tplKey( target.finder, rootComponent ) );
			const tiers = gated ? tiersOf( hiddenRanges( gated.shown ).hidden ) : null;
			// Hidden on every device is a part the draft never draws, which is a content question, not a width one.
			if ( ! tiers?.length || tiers.length === TIERS.length ) {
				continue;
			}
			put( rec, attr, byDevice( Object.fromEntries( TIERS.map( ( t ) => [ t, tiers.includes( t ) ] ) ), false ), 'display', slot, `width-state: the draft draws it only where ${ gated.via.join( ' and ' ) }` );
		}
		for ( const rule of ( rules.sticky || [] ).filter( ( r ) => r.block === rec.name ) ) {
			stickyRow( rec, rule );
		}
	}
	return out;

	function stickyRow( rec, rule ) {
		const slot = slotOf( rec.name, rule.anchor );
		if ( ! slot || ! styleOf( rec, slot, 'desktop' ) ) {
			return;
		}
		const styles = Object.fromEntries( TIERS.map( ( t ) => [ t, styleOf( rec, slot, t ) ] ).filter( ( [ , s ] ) => s ) );
		const pinned = TIERS.filter( ( t ) => 'sticky' === styles[ t ]?.position );
		const free = TIERS.filter( ( t ) => styles[ t ] && ! pinned.includes( t ) );
		const box = ( s ) => Object.fromEntries( SIDES.map( ( k ) => [ k, s[ `padding-${ k }` ] ?? '0px' ] ) );
		const had = takeBack( rec, rule.padding );
		for ( const attr of rule.only ) {
			// A pinned-row setting on a row pinned nowhere paints nothing.
			! pinned.length && takeBack( rec, attr );
		}
		// The ordinary space above the row, from the devices that do not pin it. A run that read no space for the row writes none.
		const restTop = had ? Object.fromEntries( free.map( ( t ) => [ t, styles[ t ][ 'padding-top' ] ?? '0px' ] ) ) : {};
		if ( Object.keys( restTop ).length && undefined === flat[ rec.index ].attributes?.[ rule.restTop ] ) {
			put( rec, rule.restTop, byDevice( restTop, null ), 'padding-top', slot, 'row-state: the space above the row where it is not pinned' );
		}
		const extra = free.filter( ( t ) => [ 'right', 'bottom', 'left' ].some( ( k ) => 0 !== parseFloat( styles[ t ][ `padding-${ k }` ] || '0' ) ) );
		had && extra.length && out.notes.push( `${ refOf( flat[ rec.index ] ) }: the row is padded on its sides or beneath at ${ extra.join( ', ' ) }, where it is not pinned; ${ rec.name } holds only the space above it there` );
		if ( ! pinned.length ) {
			return;
		}
		put( rec, rule.switch, byDevice( Object.fromEntries( TIERS.filter( ( t ) => styles[ t ] ).map( ( t ) => [ t, pinned.includes( t ) ] ) ), false ), 'position', slot, 'row-state: the devices the draft pins the row on' );
		put( rec, rule.padding, byDevice( Object.fromEntries( pinned.map( ( t ) => [ t, box( styles[ t ] ) ] ) ), null ), 'padding', slot, 'row-state: the pinned row\'s own space' );
		// One value for every device: the narrowest pinned device's.
		const s = styles[ pinned.at( -1 ) ];
		const bleed = -parseFloat( s[ 'margin-left' ] || '0' );
		bleed > 0 && undefined === flat[ rec.index ].attributes?.[ rule.bleed ] && put( rec, rule.bleed, `${ bleed }px`, 'margin-left', slot, 'row-state: the pinned row reaches past its card by this much' );
		s[ 'box-shadow' ] && 'none' !== s[ 'box-shadow' ] && undefined === flat[ rec.index ].attributes?.[ rule.shadow ] && put( rec, rule.shadow, s[ 'box-shadow' ], 'box-shadow', slot, 'row-state: the pinned row\'s shadow' );
		const pinnedProps = [ 'position', 'bottom', 'z-index' ];
		for ( let i = unmapped.length - 1; i >= 0; i-- ) {
			const u = unmapped[ i ];
			u.node === refOf( flat[ rec.index ] ) && u.slot === slot && pinnedProps.includes( u.property ) && unmapped.splice( i, 1 );
		}
	}
}
