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

// A list's own colour setting read off two items that differ (lib/fill-resolve-element.mjs keeps the first and reports the other
// as a conflict): where the item holds a colour field of the same name (framework DB `array_item_schema`, role `color`), the
// later item takes its own and the conflict is answered. Only a conflict at every width: an item's colour is one value for all.
const ITEM_SLOT = /__item:nth-of-type\((\d+)\)(?=[\s>])/;
const CLASH = /^conflict: (\w+) \(one setting, two elements\): .* at every tier;/;

// Returns { writes, notes, answered: [ the unmapped rows these writes answer ] }.
export function itemOwnColourWrites( { nodes, flat, refOf, db, unmapped = [] } ) {
	const out = { writes: [], notes: [], answered: [] };
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const keys = db.prepare( 'SELECT array_attr, field_key FROM array_item_schema WHERE block_slug = ? AND role = ?' ).all( rec.name, 'color' );
		const next = {};
		for ( const row of unmapped ) {
			const [ , attr ] = CLASH.exec( row.reason || '' ) || [];
			const at = ITEM_SLOT.exec( row.slot || '' );
			const key = attr && keys.find( ( k ) => k.field_key === attr );
			if ( ! key || ! at || row.block !== rec.name || row.node !== refOf( node ) || ( row.state && 'default' !== row.state ) ) {
				continue;
			}
			const items = next[ key.array_attr ] ?? node.attributes?.[ key.array_attr ];
			const i = Number( at[ 1 ] ) - 1;
			let value = null;
			try {
				value = JSON.parse( row.value );
			} catch {
				value = null;
			}
			if ( ! Array.isArray( items ) || ! items[ i ] || 'string' !== typeof value || '' !== String( items[ i ][ attr ] ?? '' ) ) {
				continue;
			}
			next[ key.array_attr ] = items.map( ( it, n ) => ( n === i ? { ...it, [ attr ]: value } : it ) );
			out.answered.push( row );
		}
		for ( const [ attr, value ] of Object.entries( next ) ) {
			const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: '(content)', attr, before, after, widths: [], how: 'content' } );
			out.notes.push( `${ refOf( node ) } ${ rec.name }: ${ attr } hold their own colour where the draft's item differs from the first` );
		}
	}
	return out;
}

// An item's own ground, saved in the item (a reviewer's initials on their own colour: a field of role `colour-background`), is no colour of
// the setting that paints every item: where the items' grounds differ and the block's setting was written from one item with that item's own
// value, the write is taken back, so the next item added starts from the block's own colour. One ground every item shares is the block's.
// Returns { dropped: [ the write rows taken back ], notes }.
const NTH = /:nth-of-type\((\d+)\)/g;

export function sharedItemGrounds( { nodes, flat, refOf, db, writes = [] } ) {
	const out = { dropped: [], notes: [] };
	const same = ( a, b ) => {
		const [ x, y ] = [ parseColour( String( a ) ), parseColour( String( b ) ) ];
		return x && y ? toHex( x ).toLowerCase() === toHex( y ).toLowerCase() : String( a ) === String( b );
	};
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		for ( const { array_attr: attr, field_key: key } of db.prepare( 'SELECT array_attr, field_key FROM array_item_schema WHERE block_slug = ? AND role = ?' ).all( rec.name, 'colour-background' ) ) {
			const items = node?.attributes?.[ attr ];
			const own = ( Array.isArray( items ) ? items : [] ).map( ( it ) => String( it?.[ key ] ?? '' ).trim() );
			if ( new Set( own.filter( Boolean ) ).size < 2 ) {
				continue;
			}
			for ( const w of writes ) {
				const at = [ ...String( w.slot ?? '' ).matchAll( NTH ) ].map( ( m ) => own[ Number( m[ 1 ] ) - 1 ] );
				if ( w.node !== refOf( node ) || 'background-color' !== w.prop || w.state || 'string' !== typeof w.after || ! at.some( ( v ) => v && same( v, w.after ) ) ) {
					continue;
				}
				w.before ? setAttr( node, { attr: w.attr, value: w.before, merge: 'replace' } ) : delete node.attributes[ w.attr ];
				out.dropped.push( w );
				out.notes.push( `${ refOf( node ) } ${ rec.name }: ${ w.attr } left unset, ${ JSON.stringify( w.after ) } is one item's own ground (${ attr }[].${ key })` );
			}
		}
	}
	return out;
}
