// Where each shop option lands (Spec 48 FR-48-61, shop plan Task 4): on the attribute of the block in the shop template that draws
// it, not in a theme mod. The one table that says which block and attribute a Customizer id became is the plugin's
// includes/woocommerce/shop-settings/settings.json (`settings` rows: `attr`, `blocks`, `ids`, `match`, `invert`); this module reads it
// (FP-1, never a copy of it) and writes the inverse of includes/woocommerce/shop-settings/read.php: the same shapes the front end
// reads back (a tier object of numbers or lengths, a gap as "row column", the sort menu as rows of value and label, a boolean
// with `invert` turned round, a select by its option values).
//   - placeShopSettings( tree, set ) puts the decided options on the first block of the owner type in a template tree (a class
//     token of `match` when the row names one), the way read.php finds it. The tree is the template the site build builds with
//     scripts/wp-build-page.js --template (lib/site-build-plan.mjs applies this to the archive-product tree before it hashes it).
//   - A value the block already holds is never overwritten: a blank one is set, a matching one kept, a differing one noted. A value
//     that is the block's default (a select's blank option, an `invert` boolean turned on) writes nothing.
//   - An option with no owner row (a smaller choice the theme keeps as a theme mod) is not placed here: `slotOf` says null.
// Pure: no file is written and the input tree is not changed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walk } from './tree.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const SHOP_SETTINGS = JSON.parse( fs.readFileSync( path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks', 'includes', 'woocommerce', 'shop-settings', 'settings.json' ), 'utf8' ) ).settings;
const TIERS = [ 'desktop', 'tablet', 'mobile' ];
// The drawer breakpoint is one of two tiers (the attribute's select options), so a drawn width snaps to the nearer: the midpoint of
// the default 768 and the 1024 tier.
const TIER_SPLIT = 896;
const blank = ( v ) => null == v || '' === v;
const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );

// The row and the part of it a Customizer id became: { row, part } (part 'desktop', 'tablet', 'mobile', 'desktop:column' or 'value'), or null.
export function slotOf( option, table = SHOP_SETTINGS ) {
	const row = table.find( ( r ) => Object.hasOwn( r.ids || {}, option ) );
	return row ? { row, part: row.ids[ option ] } : null;
}

// The attribute's value for a Customizer value, the inverse of read.php: { value }, { unset: true } (the block's default, nothing to
// write) or { why }. `snapped` carries the words when the value moved to the nearest choice.
function convert( row, part, value ) {
	if ( 'boolean' === row.type ) {
		const on = ! [ false, 0, '0', 'false', '' ].includes( value );
		return row.invert ? ( on ? { unset: true } : { value: true } ) : { value: on };
	}
	if ( 'array' === row.type ) {
		const rows = String( value ).split( '\n' ).map( ( line ) => {
			const at = line.indexOf( '|' );
			return at > 0 ? { value: line.slice( 0, at ).trim(), label: line.slice( at + 1 ).trim() } : null;
		} );
		return rows.length && rows.every( Boolean ) && rows.every( ( r ) => r.value && r.label ) ? { value: rows } : { why: `the sort menu "${ value }" is not lines of an order and its words` };
	}
	if ( 'number' === row.type ) {
		return Number.isFinite( Number( value ) ) ? { value: Number( value ) } : { why: `"${ value }" is not a number` };
	}
	if ( 'object' === row.type ) {
		const n = Number( value );
		if ( 'count-tier' === row.control ) {
			const count = Math.round( n );
			return count >= row.min && count <= row.max ? { value: count } : { why: `${ value } columns are outside the block's ${ row.min } to ${ row.max }` };
		}
		return Number.isFinite( n ) && n >= 0 ? { value: `${ Math.round( n * 100 ) / 100 }px` } : { why: `"${ value }" is not a length in pixels` };
	}
	if ( 'sgsShopDrawerBreakpoint' === row.attr ) {
		const px = Number( value );
		if ( ! Number.isFinite( px ) || px <= 0 ) {
			return { why: `"${ value }" is not a width` };
		}
		const tier = px >= TIER_SPLIT ? '1024' : '';
		return { ...( tier ? { value: tier } : { unset: true } ), snapped: `${ px }px is snapped to the ${ tier ? 'tablet and mobile (under 1024px)' : 'mobile only (under 768px)' } tier` };
	}
	if ( row.options ) {
		const allowed = row.options.map( ( o ) => o.value );
		if ( allowed.includes( String( value ) ) ) {
			return '' === String( value ) ? { unset: true } : { value: String( value ) };
		}
		// A value no option carries (the theme mod's own word for the default, as 'row' or 'panel') is the blank option.
		return allowed.includes( '' ) ? { unset: true } : { why: `"${ value }" is none of the choices (${ allowed.join( ', ' ) })` };
	}
	return { value: String( value ) };
}

const tokens = ( node ) => String( node.attributes?.className || '' ).split( /\s+/ ).filter( Boolean );

// The first block of a type in a template tree (carrying the class token `match` when one is named), as read.php finds it.
export function findBlock( tree, name, match = '' ) {
	let hit = null;
	walk( tree, ( n ) => {
		if ( ! hit && name === n.name && ( ! match || tokens( n ).includes( match ) ) ) {
			hit = n;
		}
	} );
	return hit;
}

const lengthOf = ( v ) => ( /^\d+(?:\.\d+)?$/.test( String( v ).trim() ) ? `${ String( v ).trim() }px` : String( v ).trim() );
const sameValue = ( a, b ) => ( isObj( a ) || Array.isArray( a ) || isObj( b ) || Array.isArray( b ) ? JSON.stringify( a ) === JSON.stringify( b ) : String( a ) === String( b ) );

// The decided options placed on a copy of the tree: { tree, written, exists, left, unplaced }.
//   written: [ { option, block, attr, part, value, snapped? } ]  exists: [ option ]  left: [ say ]  unplaced: [ { option, why } ]
// `set`: { option: { value, evidence } } (decideShopOptions' `set`); only options a settings.json row owns are placed, the rest are returned in `other`.
export function placeShopSettings( tree, set, table = SHOP_SETTINGS ) {
	const out = { tree: structuredClone( tree || [] ), written: [], exists: [], left: [], unplaced: [], other: [] };
	const groups = new Map();
	for ( const [ option, d ] of Object.entries( set ) ) {
		const slot = slotOf( option, table );
		if ( ! slot ) {
			out.other.push( option );
			continue;
		}
		const key = `${ slot.row.attr }|${ slot.row.match || '' }`;
		groups.set( key, groups.get( key ) || { row: slot.row, entries: [] } );
		groups.get( key ).entries.push( { option, part: slot.part, d } );
	}
	for ( const { row, entries } of groups.values() ) {
		const block = row.blocks[ 0 ];
		const node = findBlock( out.tree, block, row.match );
		const where = `${ block }${ row.match ? ` carrying the class ${ row.match }` : '' }`;
		if ( ! node ) {
			entries.forEach( ( e ) => out.unplaced.push( { option: e.option, why: `the shop template tree has no ${ where }, so ${ row.attr } has nowhere to land` } ) );
			continue;
		}
		'object' === row.type ? placeObject( out, node, row, entries, block ) : placeScalar( out, node, row, entries[ 0 ], block );
	}
	return out;
}

function record( out, row, block, e, part, value, snapped ) {
	out.written.push( { option: e.option, block, attr: row.attr, part, value, ...( snapped ? { snapped } : {} ) } );
}

function placeScalar( out, node, row, e, block ) {
	const c = convert( row, e.part, e.d.value );
	if ( c.why ) {
		out.unplaced.push( { option: e.option, why: c.why } );
		return;
	}
	const held = node.attributes?.[ row.attr ];
	const incoming = c.unset ? undefined : c.value;
	if ( Array.isArray( held ) ? ! held.length : blank( held ) ) {
		if ( c.unset ) {
			out.exists.push( e.option );
			return;
		}
		node.attributes = { ...( node.attributes || {} ), [ row.attr ]: incoming };
		record( out, row, block, e, 'value', incoming, c.snapped );
	} else if ( ! c.unset && sameValue( held, incoming ) ) {
		out.exists.push( e.option );
	} else {
		out.left.push( `${ e.option }: ${ block } holds ${ row.attr } ${ JSON.stringify( held ) } in the template, the draft's ${ c.unset ? 'default' : JSON.stringify( incoming ) } (${ e.d.evidence }); it is left` );
	}
}

// A tier object (columns, minimum card width, sort size) or a gap object (a "row column" string per tier, both sides needed).
function placeObject( out, node, row, entries, block ) {
	const incoming = {};
	const by = Object.fromEntries( entries.map( ( e ) => [ e.part, e ] ) );
	const cause = {};
	if ( 'gap-tier' === row.control ) {
		for ( const tier of TIERS ) {
			const col = by[ `${ tier }:column` ];
			const rw = by[ `${ tier }:row` ];
			if ( ! col || ! rw ) {
				[ col, rw ].filter( Boolean ).forEach( ( e ) => out.unplaced.push( { option: e.option, why: `the ${ tier } gap needs both its column and row gap, and the draft decided only one (${ col ? 'the row gap' : 'the column gap' } is not read), so no gap is written for ${ tier }` } ) );
				continue;
			}
			const c = convert( { ...row, control: 'length-tier' }, tier, col.d.value );
			const r = convert( { ...row, control: 'length-tier' }, tier, rw.d.value );
			if ( c.why || r.why ) {
				[ [ col, c ], [ rw, r ] ].forEach( ( [ e, x ] ) => out.unplaced.push( { option: e.option, why: x.why || `the ${ tier } gap needs both its column and row gap, and the other one could not be written` } ) );
				continue;
			}
			incoming[ tier ] = c.value === r.value ? c.value : `${ r.value } ${ c.value }`;
			cause[ tier ] = [ col, rw ];
		}
	} else {
		for ( const e of entries ) {
			const c = convert( row, e.part, e.d.value );
			if ( c.why ) {
				out.unplaced.push( { option: e.option, why: c.why } );
			} else if ( c.unset ) {
				out.exists.push( e.option );
			} else {
				incoming[ e.part ] = c.value;
				cause[ e.part ] = [ e ];
			}
		}
	}
	const held = node.attributes?.[ row.attr ];
	const own = isObj( held ) ? held : ( blank( held ) ? {} : { desktop: held } );
	const next = { ...own };
	for ( const [ tier, value ] of Object.entries( incoming ) ) {
		const had = own[ tier ];
		const norm = ( v ) => ( 'count-tier' === row.control ? String( v ) : String( v ).split( /\s+/ ).map( lengthOf ).join( ' ' ) );
		if ( blank( had ) ) {
			next[ tier ] = value;
			cause[ tier ].forEach( ( e ) => record( out, row, block, e, tier, value ) );
		} else if ( norm( had ) === norm( value ) ) {
			cause[ tier ].forEach( ( e ) => out.exists.push( e.option ) );
		} else {
			cause[ tier ].forEach( ( e ) => out.left.push( `${ e.option }: ${ block } holds ${ row.attr }.${ tier } ${ JSON.stringify( had ) } in the template, the draft's ${ JSON.stringify( value ) } (${ e.d.evidence }); it is left` ) );
		}
	}
	if ( Object.keys( next ).length !== Object.keys( own ).length || Object.keys( next ).some( ( k ) => next[ k ] !== own[ k ] ) ) {
		node.attributes = { ...( node.attributes || {} ), [ row.attr ]: next };
	}
}
