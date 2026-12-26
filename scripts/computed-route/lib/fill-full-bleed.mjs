// A full-bleed child in a block whose content column its stylesheet holds (Spec 48 FR-48-8). Such a block draws no band
// element until its content width is set, so calibration names no slot for that setting (it lists it as unplaced or
// conditional) and lib/fill-band.mjs judges no band; its default look still holds the column that carries the children at a max-width. Where the draft draws a child
// wider than that, the content width is written `full`, which lifts the hold (the block's render). Nothing is capped here.
// Returns { writes, notes }.
import { rectAt } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { blockSchema } from './resolve.mjs';

const AT = 1440;
const TOL = 1;
// The column that carries a block's children: an element of its own, one level under the root, named its content.
const COLUMN = /^\.[\w-]+__content$/;
const lookups = new WeakMap();

// The block's content-width setting: its max-width setting on the DB's `content` slot that calibration knows and placed no slot for.
function unplacedWidth( db, block, cal ) {
	if ( ! lookups.has( db ) ) {
		lookups.set( db, db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_property = 'max-width' AND canonical_slot = 'content' AND css_state IS NULL" ) );
	}
	return lookups.get( db ).all( block ).map( ( r ) => r.attr_name ).find( ( attr ) => ! cal.settings?.[ attr ]?.slot && ( cal.unplaced?.[ attr ] || cal.conditionalSettings?.[ attr ] ) ) ?? null;
}

export function fullBleedWrites( { nodes, flat, refOf, reads, db, calFor } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		const root = ( rec.targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) );
		const cal = root && rec.children?.length ? calFor( rec.name, rec ) : null;
		const attr = cal && unplacedWidth( db, rec.name, cal );
		const node = flat[ rec.index ];
		if ( ! attr || undefined !== node.attributes?.[ attr ] || blockSchema( rec.name )?.[ attr ]?.default?.desktop ) {
			continue;
		}
		const column = Object.entries( cal.elements || {} ).find( ( [ path ] ) => COLUMN.test( path ) );
		const held = /^(\d*\.?\d+)px$/.exec( column?.[ 1 ]?.[ AT ]?.[ 'max-width' ] ?? '' );
		if ( ! held ) {
			continue;
		}
		const cap = Number( held[ 1 ] );
		const widest = Math.max( 0, ...rec.children.map( ( i ) => ( nodes[ i ]?.targets || [] ).find( ( t ) => '' === ( t.slot ?? '' ) ) ).filter( Boolean ).map( ( t ) => rectAt( reads, t, AT )?.w ?? 0 ) );
		if ( widest <= cap + TOL ) {
			continue;
		}
		const ref = refOf( node );
		const { before, after } = setAttr( node, { attr, value: { desktop: 'full' } } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'max-width', attr, before, after, widths: [ AT ], how: 'attribute' } );
		out.notes.push( `${ ref } ${ rec.name } ${ attr } full: the draft draws a child ${ Math.round( widest ) }px wide and the block's default look holds ${ column[ 0 ] } at ${ cap }px (lib/fill-full-bleed.mjs)` );
	}
	return out;
}
