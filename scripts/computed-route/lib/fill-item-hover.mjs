// Each item's own text hover colour (Spec 48 FR-48-82, the item-array part; Spec 02 FR-2-53). A block that draws repeated items
// holds one hover colour for all of them, which Fill reads at the first item (lib/fill-state.mjs), so an item whose draft hover
// shows another colour (or keeps its resting colour where the others change) would take the list's. propose names each item's
// draft element (`draftItemTexts`), read as a target of its own at rest and in its states; this module takes those targets off
// the reads and, once the block's hover colour is settled, writes the item's own hover colour wherever the draft's differs from
// what the clone's item would show without one: the block's hover colour, else the item's resting colour.
// The item key is a block.json array item field of role `colour-text` whose block holds an attribute of the same name in the
// `hover` state (framework DB `array_item_schema` and `block_attributes`), never a name here.
// foldItemTexts mutates `reads` and the records' targets; itemHoverWrites returns { writes, unmapped, notes }.
import { parseColour, snapColour, slugColourOf, toHex, deltaE, COLOUR_DE } from './normalise.mjs';
import { setAttr } from './tree.mjs';
import { stateDrafts } from './fill-state-reach.mjs';
import { ITEM_TEXT_SLOT } from './fill-skeleton.mjs';

// The widths an item's colours are taken at, the pointer's own first: an item's setting is one value for every width.
const AT = [ 1440, 768, 375 ];

// Takes each list's item targets off the reads, keeping what they say: `rec.itemTexts` = { <n>: { rest, hover } | null }
// (null: item n is drawn at no read width). Returns one line per list.
export function foldItemTexts( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const items = rec.targets.filter( ( t ) => String( t.slot ).startsWith( ITEM_TEXT_SLOT ) );
		if ( ! items.length ) {
			continue;
		}
		rec.itemTexts = {};
		for ( const t of items ) {
			const at = AT.find( ( w ) => reads.widths?.[ w ]?.[ t.id ] && ! reads.widths[ w ][ t.id ].missing );
			const rest = at ? reads.widths[ at ][ t.id ].styles?.color : null;
			rec.itemTexts[ String( t.slot ).slice( ITEM_TEXT_SLOT.length ) ] = rest ? { rest, hover: stateDrafts( reads, t.id ).get( 'hover||color' )?.perWidth[ at ] ?? rest } : null;
			for ( const w of Object.keys( reads.widths || {} ) ) {
				delete reads.widths[ w ]?.[ t.id ];
				reads.declared?.[ w ] && delete reads.declared[ w ][ t.id ];
				reads.states?.[ w ]?.looks && delete reads.states[ w ].looks[ t.id ];
			}
			reads.sweep && delete reads.sweep[ t.id ];
		}
		rec.targets = rec.targets.filter( ( t ) => ! String( t.slot ).startsWith( ITEM_TEXT_SLOT ) );
		lines.push( `node ${ rec.index }: ${ items.length } items' text colours read at rest and on hover` );
	}
	return lines;
}

// The item keys of a block that hold a text hover colour: [ { attr, key, gradient } ], `gradient` the block's gradient
// attribute of the same part and state, or null.
export function textHoverKeys( db, block ) {
	return db.prepare( "SELECT s.array_attr, s.field_key, ( SELECT g.attr_name FROM block_attributes g WHERE g.block_slug = b.block_slug AND g.css_element = b.css_element AND g.css_state = 'hover' AND g.css_property = 'color-gradient' LIMIT 1 ) AS gradient FROM array_item_schema s JOIN block_attributes b ON b.block_slug = s.block_slug AND b.attr_name = s.field_key WHERE s.block_slug = ? AND s.role = 'colour-text' AND b.css_state = 'hover'" )
		.all( block ).map( ( r ) => ( { attr: r.array_attr, key: r.field_key, gradient: r.gradient ?? null } ) );
}

const sameColour = ( a, b ) => Math.abs( a.a - b.a ) < 0.02 && deltaE( a, b ) <= COLOUR_DE;

export function itemHoverWrites( { nodes, flat, refOf, db, snapshot = null } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	for ( const rec of nodes ) {
		if ( ! rec.itemTexts ) {
			continue;
		}
		const node = flat[ rec.index ];
		for ( const { attr, key, gradient } of textHoverKeys( db, rec.name ) ) {
			const items = node?.attributes?.[ attr ];
			// A list whose items are no longer the ones propose read (another pass rewrote them) is left as it is.
			if ( ! Array.isArray( items ) || items.length !== Object.keys( rec.itemTexts ).length ) {
				out.notes.push( `${ refOf( node ) } ${ rec.name }: the ${ attr } are not the items propose read, so no item hover colour is written` );
				continue;
			}
			const held = String( node.attributes[ key ] ?? '' ).trim();
			const listColour = '' === held ? null : ( ( snapshot ? slugColourOf( snapshot, held ) : null ) ?? parseColour( held ) );
			const listGradient = gradient && '' !== String( node.attributes[ gradient ] ?? '' ).trim();
			const next = items.map( ( it, i ) => {
				const seen = rec.itemTexts[ i + 1 ];
				if ( ! seen ) {
					return it;
				}
				const hover = parseColour( seen.hover );
				// What the clone's item shows on hover with no colour of its own; null where that is no one colour to compare with (the
				// block's gradient, or a held value no palette or colour reader resolves).
				const shows = listGradient || ( '' !== held && ! listColour ) ? null : ( listColour ?? parseColour( seen.rest ) );
				if ( ! hover || 0 === hover.a ) {
					// A transparent or unreadable colour is a gradient's text or no solid colour: listed only where the block's colour would replace it.
					listColour && out.unmapped.push( { node: refOf( node ), block: rec.name, slot: '', property: 'color', state: 'hover', value: seen.hover, reason: `no-setting: item ${ i + 1 }'s hover text is no solid colour, and ${ attr }[].${ key } holds one` } );
					return it;
				}
				if ( shows && sameColour( hover, shows ) ) {
					return it;
				}
				const value = snapshot?.palette ? snapColour( toHex( hover ), snapshot ).value : toHex( hover );
				return ( ! listGradient && value === held ) || value === it[ key ] ? it : { ...it, [ key ]: value };
			} );
			if ( next.every( ( it, i ) => it === items[ i ] ) ) {
				continue;
			}
			const { before, after } = setAttr( node, { attr, value: next, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: '(content)', state: 'hover', attr, before, after, widths: [], how: 'content' } );
			out.notes.push( `${ refOf( node ) } ${ rec.name }: ${ attr }[].${ key } holds the draft's own hover colour where it differs from the list's` );
		}
	}
	return out;
}
