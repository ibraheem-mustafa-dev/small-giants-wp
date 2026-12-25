// The fallback record of a WooCommerce block SGS adds settings to (R251, Spec 48 FR-48-61 "Host blocks"; FR-48-119). A host block
// with a proved setting record (plugins/sgs-blocks/scripts/setting-record/, host_block.py: `woocommerce/cart` is the file
// `wc-cart.json`) is read from that record like an `sgs/*` block, by lib/setting-record.mjs::readRecord. This module answers only
// for a host block the framework DB holds no proved record for (a block the roster names but that has no captured markup yet, or a
// DB seeded before its record was written). The settings SGS adds to such a block are rows of the framework DB's
// `block_attributes` (source `sgs-ext`, from the extension roster) that name the CSS property they paint and, when they paint a
// part of the block, the part's name. A row with a css_property and no part paints the block's own root, the one element every
// Woo block has, so a record of those rows is derived without drawing anything:
//   - settings[ name ]  { slot: '', slots: [ '' ], property, forms, state, derived: true, ... } for each such row; a property with a
//     modifier (`grid-template-columns:count`, a track count, lib/db.mjs::modifierOf) is placed as the property it modifies and its
//     form is the modifier (`count`), as the resolver then writes a number of columns and never a track list;
//   - elements          the root alone, with no default paint: a derived record knows nothing of the block's default look, so a
//     read is judged against nothing (the resolver compares a draft value with a default only where the look holds one);
//   - source, derived   `derived-from-attributes` and the reason, so every reader and report can say the placement is read from the
//     rows, not proved against a render (lib/paint-gate.mjs::derivedLine, lib/fill-report.mjs).
// A row that names a part of its own (a cart's summary bar, a filter's close button) has no element to be placed on and is left out,
// so a block whose rows all name a part has no derived record and stays as it was (null). Never a block or setting name.
import { modifierOf, listedProperties, attrRow, sameState } from './db.mjs';
import { paintedProps } from './css-families.mjs';

export const DERIVED_SOURCE = 'derived-from-attributes';
const HOST_BLOCK = /^woocommerce\//;
const WIDTHS = [ 375, 768, 1440 ];

// Whether a block is one WooCommerce draws, which the derived record covers.
export const isHostBlock = ( block ) => HOST_BLOCK.test( String( block ) );

// The form a host block's setting holds a property in when its stored property names a modifier (`grid-template-columns:count` is a
// track count, `:min` a track minimum), as hostRecord gives a derived setting; [] for any other row and any block no WooCommerce draws.
// A proved record's site look states no forms for these rows, and Fill tells the two apart by them (lib/resolve-track-min.mjs).
export const modifierForms = ( block, stored ) => ( isHostBlock( block )
	? String( stored ?? '' ).split( ',' ).map( ( p ) => p.trim() ).filter( modifierOf ).map( ( p ) => p.split( ':' )[ 1 ] )
	: [] );

// The record of a block's root-placed extension rows, or null when the block is not a host block or has none. `db`: the framework
// DB (read only).
export function hostRecord( db, block, client = null ) {
	if ( ! isHostBlock( block ) ) {
		return null;
	}
	const rows = db.prepare( "SELECT attr_name, css_property, css_state FROM block_attributes WHERE block_slug = ? AND source = 'sgs-ext' AND css_property != '' AND css_property NOT LIKE 'input:%' AND ( css_element IS NULL OR css_element = '' ) ORDER BY attr_name" ).all( block );
	if ( ! rows.length ) {
		return null;
	}
	const settings = {};
	for ( const r of rows ) {
		const listed = String( r.css_property ).split( ',' ).map( ( p ) => p.trim() ).filter( Boolean );
		// `grid-template-columns:count`: the leaf after the colon is the form the property is held in.
		const forms = listed.filter( modifierOf ).map( ( p ) => p.split( ':' )[ 1 ] );
		const props = [ ...new Set( listed.map( ( p ) => modifierOf( p ) || listedProperties( p )[ 0 ] ).filter( Boolean ) ) ];
		settings[ r.attr_name ] = {
			slot: '', slots: [ '' ], reaches: [ '' ],
			property: props[ 0 ],
			...( props.length > 1 ? { properties: props } : {} ),
			state: r.css_state || null,
			forms,
			transform: null,
			reachedAt: [ ...WIDTHS ],
			effects: [],
			tiers: [ [] ],
			derived: true,
		};
	}
	return {
		block,
		client,
		source: DERIVED_SOURCE,
		derived: { why: `${ block } has no proved setting record: its ${ rows.length } extension setting${ 1 === rows.length ? '' : 's' } (${ rows.map( ( r ) => r.attr_name ).join( ', ' ) }) are placed on the block's root from their framework DB rows (a css_property and no part of their own), read and not proved against a render` },
		settings,
		discovered: {},
		elements: { '': Object.fromEntries( WIDTHS.map( ( w ) => [ w, {} ] ) ) },
		dead: [],
		unplaced: {},
		replacesBlock: [],
		untestedStates: [],
		unproved: {},
		noMarker: [],
		oneWidth: [],
		rejected: [],
		recordKey: null,
	};
}

// The extension rows of a host block's record that paint `prop` in `state`, as the resolver's candidate rows (lib/db.mjs::candidates
// shape), for a setting whose stored property is a modifier row (`grid-template-columns:count`, a track count; `:min`, a track
// minimum): candidates() never matches those by the property they modify, and the record states which property each holds. A derived
// record offers every one of its rows; a proved record offers the settings whose stored property names a modifier. A block that is
// no host block gets none.
export function modifierCandidates( db, calibration, block, prop, state = null ) {
	if ( ! isHostBlock( block ) ) {
		return [];
	}
	const derived = DERIVED_SOURCE === calibration?.source;
	return Object.entries( calibration?.settings || {} )
		.filter( ( [ , e ] ) => ( derived ? e.derived : true ) && paintedProps( e ).includes( prop ) && sameState( db, e.state, state ) )
		.map( ( [ name ] ) => attrRow( db, block, name ) )
		.filter( ( row ) => row && ( derived || String( row.css_property || '' ).split( ',' ).some( ( p ) => modifierOf( p.trim() ) ) ) );
}
