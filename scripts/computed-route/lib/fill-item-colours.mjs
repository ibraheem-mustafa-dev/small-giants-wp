// An item's own text colour the skeleton wrote as the draft's colour (Spec 48 FR-48-82, the item-array part; Spec 02 FR-2-53):
// propose gives a link of a list the colour it declares when it differs from the first link's (lib/skeleton-write-units.mjs::buildList),
// written as the draft spells it (`rgb(27, 127, 67)`, `#1B7F43`). This pass writes it the way every colour of the site is written
// (Spec 32 FR-32-29): the palette token the site's snapshot carries for it, else the hex. The item key is the block's array item
// field of role `colour-text` (framework DB `array_item_schema`, never a name here); a value that is no solid colour is left as it
// stands and listed.
// Returns { writes: [ the write rows ], unmapped: [], notes }.
import { parseColour, snapColour, toHex } from './normalise.mjs';
import { setAttr } from './tree.mjs';

const TEXT_COLOUR_ROLE = 'colour-text';

// The item arrays of a block holding a text colour key: [ { attr, key } ].
export function textColourKeys( db, block ) {
	return db.prepare( 'SELECT array_attr, field_key FROM array_item_schema WHERE block_slug = ? AND role = ?' ).all( block, TEXT_COLOUR_ROLE ).map( ( r ) => ( { attr: r.array_attr, key: r.field_key } ) );
}

export function itemTextColourWrites( { nodes, flat, refOf, db, snapshot = null } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		for ( const { attr, key } of textColourKeys( db, rec.name ) ) {
			const items = node?.attributes?.[ attr ];
			if ( ! Array.isArray( items ) || ! items.some( ( it ) => '' !== String( it?.[ key ] ?? '' ).trim() ) ) {
				continue;
			}
			const next = items.map( ( it, i ) => {
				const v = String( it?.[ key ] ?? '' ).trim();
				if ( '' === v ) {
					return it;
				}
				if ( snapshot?.palette?.some( ( t ) => t.slug === v ) ) {
					return it;
				}
				const c = parseColour( v );
				if ( ! c || 0 === c.a ) {
					out.unmapped.push( { property: 'color', value: v, slot: '', node: refOf( node ), block: rec.name, reason: `no-setting: item ${ i + 1 }'s ${ key } "${ v }" is no solid colour, and ${ attr }[].${ key } holds one` } );
					return it;
				}
				const hit = snapshot?.palette ? snapColour( toHex( c ), snapshot ) : null;
				return { ...it, [ key ]: hit ? hit.value : toHex( c ) };
			} );
			if ( JSON.stringify( next ) === JSON.stringify( items ) ) {
				continue;
			}
			const { before, after } = setAttr( node, { attr, value: next, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: '(content)', attr, before, after, widths: [], how: 'content' } );
			out.notes.push( `${ refOf( node ) } ${ rec.name }: ${ attr }[].${ key } written as the site's palette token or hex (the draft's own colour for that item)` );
		}
	}
	return out;
}
