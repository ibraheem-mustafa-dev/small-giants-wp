// A drawn state look the element's own settings cannot hold, held by the setting that can (Spec 48 FR-48-81). Two places hold it:
//   - an enclosing block paints the element as one of its parts (`sgs/mega-panel`'s `groupBgHover` paints every `sgs/mega-group`
//     inside it): the framework DB places the setting on a part whose calibrated home ends in the child block's root class. One
//     value paints every instance, so it is written only where every instance of that block under the host asks the same value;
//   - a part inside the element draws its colour by inheritance (an icon link's glyph in `currentColor`): the look declares
//     nothing on that part, so the colour is written through the part's own state setting.
// Both rules read the framework DB and the calibration; neither names a block, part or setting.
import { attrsFor } from './db.mjs';
import { longhands } from './calibrate-props.mjs';
import { partHome } from './fill-part-pairing.mjs';
import { LOOSE } from './resolve.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { setAttr, refOf } from './tree.mjs';
import { READ_WIDTHS } from './fill-read.mjs';

// The refusals that say no setting of the element itself holds the look (the row the state writer raised).
const NO_HOME = /^(?:no-state-setting|no-setting):/;
const lastStep = ( path ) => LOOSE( String( path ) ).split( /\s*>\s*/ ).pop();
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// The targets below `target` that declare no colour and whose resting colour is the target's own at every width both are
// read at: they draw it by inheritance, so the target's state colour is theirs. None where a part states its own colour for the state (drafts).
export function inheritingSlots( { rec, target, reads, stated } ) {
	const colourAt = ( id, w ) => reads.widths?.[ w ]?.[ id ]?.styles?.color;
	return ( rec.targets || [] ).filter( ( t ) => {
		if ( t === target || ! ( '' === target.slot ? '' !== t.slot : String( t.slot ).startsWith( `${ target.slot } > ` ) ) || stated( t ) || READ_WIDTHS.some( ( w ) => reads.declared?.[ w ]?.[ t.id ]?.color ) ) {
			return false;
		}
		const widths = READ_WIDTHS.filter( ( w ) => colourAt( target.id, w ) && colourAt( t.id, w ) );
		return widths.length > 0 && widths.every( ( w ) => colourAt( target.id, w ) === colourAt( t.id, w ) );
	} ).map( ( t ) => t.slot );
}

// Writes the state looks of `unmapped` rows that an enclosing block's part setting holds, into the host node. Returns
// { writes, unmapped } (the rows left). nodes: the skeleton nodes; flat: the tree nodes by index; calFor, db, snapshot; states:
// the interaction states; holdsState( block ): the setting states the block holds; restOf( rec, row ): the element's resting
// value of the row's property per width.
export function hostStateLooks( { unmapped, nodes, flat, calFor, db, snapshot, states, holdsState, restOf } ) {
	const out = { writes: [], unmapped };
	const byIndex = new Map( nodes.map( ( n ) => [ n.index, n ] ) );
	const byRef = new Map( nodes.map( ( n ) => [ refOf( flat[ n.index ] ), n ] ) );
	const inside = ( rec, host ) => {
		for ( let p = byIndex.get( rec.parent ); p; p = byIndex.get( p.parent ) ) {
			if ( p === host ) {
				return true;
			}
		}
		return false;
	};
	const asks = new Map();
	for ( const row of unmapped ) {
		const rec = byRef.get( row.node );
		if ( ! rec || '' !== row.slot || ! states.has( row.state ) || ! NO_HOME.test( String( row.reason ) ) ) {
			continue;
		}
		const root = `.sgs-${ rec.name.replace( /^sgs\//, '' ) }`;
		for ( let host = byIndex.get( rec.parent ); host; host = byIndex.get( host.parent ) ) {
			const cal = calFor( host.name );
			const found = cal && holdsState( host.name ).has( row.state ) ? attrsFor( db, host.name ).filter( ( r ) => {
				const home = r.css_state === row.state && r.css_element && longhands( r.css_property || '' ).includes( row.property ) ? partHome( db, host.name, cal, r.css_element ) : null;
				return home && lastStep( home ) === root;
			} ) : [];
			if ( ! found.length ) {
				continue;
			}
			const home = partHome( db, host.name, cal, found[ 0 ].css_element );
			const res = resolveProperty( { node: flat[ host.index ], block: host.name, prop: row.property, draft: JSON.parse( row.value ), baseline: () => undefined, slots: [ home ], calibration: cal, db, snapshot, log: [], state: row.state, rest: restOf( rec, row ) } );
			for ( const w of 'written' === res.status ? res.writes : [] ) {
				const key = `${ host.index }|${ w.attr }`;
				const ask = asks.get( key ) || asks.set( key, { host, home, root: rec.name, write: w, rows: [], state: row.state, prop: row.property, clash: false } ).get( key );
				ask.clash ||= ! same( ask.write.value, w.value );
				ask.rows.push( row );
			}
			break;
		}
	}
	const done = new Set();
	for ( const ask of asks.values() ) {
		const node = flat[ ask.host.index ];
		const instances = nodes.filter( ( n ) => n.name === ask.root && inside( n, ask.host ) );
		if ( ask.clash || ! instances.every( ( n ) => ask.rows.some( ( r ) => r.node === refOf( flat[ n.index ] ) ) ) || ! [ undefined, null, '' ].includes( node.attributes?.[ ask.write.attr ] ) ) {
			continue;
		}
		const { before, after } = setAttr( node, ask.write );
		out.writes.push( { node: refOf( node ), index: ask.host.index, block: ask.host.name, slot: ask.home, prop: ask.prop, state: ask.state, attr: ask.write.attr, before, after, widths: READ_WIDTHS, how: 'fill-state', via: `${ ask.host.name } paints the ${ ask.state } look of every ${ ask.root } inside it, which holds no setting for it` } );
		ask.rows.forEach( ( r ) => done.add( r ) );
	}
	out.unmapped = unmapped.filter( ( r ) => ! done.has( r ) );
	return out;
}
