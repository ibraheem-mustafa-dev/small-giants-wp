// A draft element that holds two of a block's parts draws their line, not the one part it is paired to (a card's "name · date"
// row: the element is the date's finder and the name sits inside it, while the block prints the two side by side in one line
// element). Its box belongs to the block part that is that line (`supports.sgs.elements.<part>` whose class is the parts' common
// step, or a modifier of it): a border goes to the setting the part maps it to, the other box rows are read at the part's own
// selector, and a separator the paired part's words lead with is the line's, not the words'.
import { parseColour, snapColour, toHex } from './normalise.mjs';
import { rowWidthValues } from './fill-row-widths.mjs';
import { variantSpec } from './fill-item-variant.mjs';
import { setAttr } from './tree.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const BOX = /^(border|padding|margin|background|box-shadow|box-sizing)/;
const SEPARATOR = /^\s*[·•|–—-]\s+/;
const classOf = ( step ) => /\.([A-Za-z0-9_-]+?)(?::[^.]*)?$/.exec( step )?.[ 1 ] ?? null;

function blockElements( db, block ) {
	try {
		return JSON.parse( db.prepare( 'SELECT support_value FROM block_supports WHERE block_slug = ? AND support_name = ?' ).get( block, 'sgs' )?.support_value ?? '{}' ).elements ?? {};
	} catch ( e ) {
		if ( /no such table/.test( e.message ) ) {
			return {};
		}
		throw e;
	}
}

// The variant the node prints in: its own, its parent's (a slider hands it down), else the block's first listed.
function variantOf( db, rec, flat, nodes ) {
	const spec = variantSpec( db, rec.name );
	if ( ! spec ) {
		return null;
	}
	const above = nodes[ rec.parent ];
	return flat[ rec.index ].attributes?.[ spec.attr ] || ( above && flat[ above.index ].attributes?.[ spec.attr ] ) || Object.keys( spec.variants )[ 0 ];
}

// The row's per-width values as a tiered object's members: desktop, and each narrower tier only where it differs.
const tiers = ( values, member, put ) => {
	const d = values[ 1440 ];
	const t = values[ 768 ] ?? d;
	const m = values[ 375 ] ?? t;
	undefined !== d && put( 'desktop', member, d );
	undefined !== t && t !== d && put( 'tablet', member, t );
	undefined !== m && m !== t && put( 'mobile', member, m );
};

// The pairs of a node's part finders where one draft element holds the other and the block's two parts sit side by side:
// [ { outer, inner, common: [ step ] } ].
function linePairs( rec, parents ) {
	const holds = ( a, b ) => {
		for ( let k = parents.get( b ); k; k = parents.get( k ) ) {
			if ( k === a ) {
				return true;
			}
		}
		return false;
	};
	const parts = rec.targets.filter( ( t ) => String( t.slot ?? '' ).includes( ' > ' ) && t.finder?.tpl );
	const out = [];
	for ( const outer of parts ) {
		for ( const inner of parts ) {
			if ( outer === inner || ! holds( outer.finder.tpl, inner.finder.tpl ) ) {
				continue;
			}
			const a = outer.slot.split( ' > ' );
			const b = inner.slot.split( ' > ' );
			let n = 0;
			while ( n < a.length - 1 && n < b.length - 1 && a[ n ] === b[ n ] ) {
				n++;
			}
			n && out.push( { outer, inner, common: a.slice( 0, n ) } );
		}
	}
	return out;
}

// A colour as its palette token where the palette has one, so a literal and its token compare equal; any other value as it is.
const snapped = ( v, snapshot ) => ( snapshot?.palette && parseColour( v ) ? snapColour( toHex( parseColour( v ) ), snapshot ).value : v );

// { writes, unmapped, notes }: unmapped replaces the caller's list (moved rows name the line's selector, rows a setting took are gone).
export function linePartWrites( { db, nodes, flat, refOf, inventory, unmapped, snapshot = null } ) {
	const out = { writes: [], unmapped, notes: [] };
	const parents = new Map( Object.values( inventory?.elements ?? {} ).map( ( e ) => [ e.key, e.parentKey ] ) );
	if ( ! parents.size ) {
		return out;
	}
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		const pairs = linePairs( rec, parents );
		if ( ! pairs.length ) {
			continue;
		}
		const ref = refOf( node );
		const elements = blockElements( db, rec.name );
		const variant = variantOf( db, rec, flat, nodes );
		for ( const { outer, common } of pairs ) {
			const cls = classOf( common[ common.length - 1 ] );
			const line = Object.values( elements ).find( ( e ) => {
				const c = classOf( String( e.selector ?? '' ).split( ' ' ).pop() );
				return c && ( c === cls || c.startsWith( `${ cls }--` ) ) && ! e.absentIn?.includes( variant );
			} );
			if ( ! line ) {
				continue;
			}
			const rows = out.unmapped.filter( ( r ) => r.node === ref && ( r.slot ?? '' ) === outer.slot && ! r.state && BOX.test( r.property ) );
			const taken = {};
			const moved = [];
			for ( const row of rows ) {
				const attr = line.attrMap?.[ `css:${ row.property }` ];
				const member = /^border(?:-(?:top|right|bottom|left))?-(width|style|color)$/.exec( row.property )?.[ 1 ];
				if ( ! attr || ! member ) {
					moved.push( row );
					continue;
				}
				const values = rowWidthValues( row, WIDTHS );
				if ( 'color' === member && snapshot?.palette ) {
					Object.entries( values ).forEach( ( [ w, v ] ) => parseColour( v ) && ( values[ w ] = snapColour( toHex( parseColour( v ) ), snapshot ).value ) );
				}
				taken[ attr ] ??= {};
				tiers( values, 'color' === member ? 'colour' : member, ( tier, key, value ) => ( ( taken[ attr ][ tier ] ??= {} )[ key ] = value ) );
			}
			const gone = new Set();
			for ( const [ attr, value ] of Object.entries( taken ) ) {
				const mine = rows.filter( ( r ) => line.attrMap?.[ `css:${ r.property }` ] === attr );
				const held = node.attributes?.[ attr ];
				// A setting already written holds the rows that say what it says (one draft element read under two slots).
				if ( undefined !== held && Object.keys( held ).length ) {
					const same = Object.entries( value ).every( ( [ tier, members ] ) => Object.entries( members ).every( ( [ key, v ] ) => snapped( held[ tier ]?.[ key ], snapshot ) === snapped( v, snapshot ) ) );
					same && mine.forEach( ( r ) => gone.add( r ) );
					continue;
				}
				const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: line.selector, prop: '(the line that holds two parts)', attr, before, after, widths: WIDTHS, how: 'line-part' } );
				mine.forEach( ( r ) => gone.add( r ) );
			}
			if ( moved.length && ! rec.targets.some( ( t ) => t.slot === line.selector ) ) {
				rec.targets.push( { ...outer, id: outer.id, slot: line.selector } );
			}
			out.unmapped = out.unmapped.filter( ( r ) => ! gone.has( r ) ).map( ( r ) => ( moved.includes( r ) ? { ...r, slot: line.selector } : r ) );
			const text = Object.values( elements ).find( ( e ) => e.prefix && classOf( String( e.selector ?? '' ) ) === classOf( outer.slot.split( ' > ' ).pop() ) )?.prefix;
			const words = text ? node.attributes?.[ text ] : null;
			if ( 'string' === typeof words && SEPARATOR.test( words ) ) {
				const { before, after } = setAttr( node, { attr: text, value: words.replace( SEPARATOR, '' ), merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: outer.slot, prop: '(content)', attr: text, before, after, widths: [], how: 'content' } );
			}
			( gone.size || moved.length ) && out.notes.push( `${ ref } ${ rec.name }: the draft element of ${ outer.slot } holds its neighbour part, so its box is the line's (${ line.selector })` );
		}
	}
	return out;
}
