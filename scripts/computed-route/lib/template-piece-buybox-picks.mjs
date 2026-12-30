// The buy box's Pick a set mode on the product template (Spec 27 FR-27-PS1, Spec 48 FR-48-92): where the draft's product page
// draws a loop of choices for every group of a catalogue product that has a pick group (the pack size, the base, the chips and
// the flavours of one product, asked in steps beside the add-to-basket control), the placed `sgs/buybox` prints those groups
// itself, so the node is set to `buyboxLayout` `configurator` and carries the draft's group headings and group order.
//
// The finder is the one the inline pick builder of a page that is not a WooCommerce page uses (lib/skeleton-pick-builder.mjs::
// pickBuilders, rules.pickBuilder of data/skeleton-decisions.json): the loops are found by structure and by the catalogue's
// terms, never by a draft's words. Every value of its verdict is written (the layout, the group headings and draft order, the
// groups drawn as tiles, the groups that draw no colour dot or no tick), except what a builder placed loose on a page also
// decides and the template buy box's own parts hold: a hidden gallery (`rule.noPicture`), the button's label and price
// (`rule.label`, `rule.showPrice`) and a hidden price row or ladder (`rule.noPriceRow`, `rule.noLadder`). Those are read from
// the shop parts record by Fill.
//
// The one value the verdict does not hold: a draft with no undo of its own has the picker's Undo row hidden (`rule.undo`).
//
// A product template serves every product, so the mode is written only where the verdict's region lies in the buy box's own
// run (or holds it) and only when the block holds the setting (`attrExists`). A verdict whose notes say a builder shows part of
// a product is reported, writing nothing.
import fs from 'node:fs';
import { openDb } from './db.mjs';
import { settingDeclared } from './fill-part-look-modes.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';
import { inventoryModel } from './skeleton-model.mjs';
import { builderProducts, pickBuilders } from './skeleton-pick-builder.mjs';

const rulesOf = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules || {};

// { attrs, notes } for the buy box a template piece placed. `ctx`: the piece context (ctx.inventory, ctx.catalogue); `found`:
// lib/template-piece-buybox.mjs::locateRun's answer (its `index`, `run` and `inRun`); `attrExists( attr )` whether the block
// holds a setting; `rules` the standing rules (read from the decisions file when absent). `declares( block, attr )` whether the
// framework database holds the setting: Custom CSS is an extension setting that no block.json lists, so it is asked there.
export function pickModeAttrs( { ctx, found, attrExists, rules = rulesOf(), declares = ( block, attr ) => settingDeclared( openDb() )( block, attr ) } ) {
	const rule = rules.pickBuilder;
	const none = { attrs: {}, notes: [] };
	const products = rule && ctx.catalogue ? builderProducts( { catalogue: ctx.catalogue } ) : null;
	if ( ! products?.length ) {
		return none;
	}
	const { anchors, notes } = pickBuilders( { m: inventoryModel( ctx.inventory ), products, rule, add: rules.choiceFlow?.addToBag } );
	const { index, run, inRun } = found;
	const here = [ ...anchors ].filter( ( [ key ] ) => inRun( key ) || run.some( ( r ) => index.within( r, key ) ) );
	if ( ! here.length ) {
		return { attrs: {}, notes: notes.map( ( n ) => `${ ctx.key }: ${ n }` ) };
	}
	const [ key, verdict ] = here[ 0 ];
	// The verdict's values that are the template buy box's own parts, read by Fill.
	const parts = [ ...Object.keys( rule.noPicture || {} ), rule.label, rule.showPrice, ...Object.keys( rule.noPriceRow || {} ), ...Object.keys( rule.noLadder || {} ) ];
	const attrs = Object.fromEntries( Object.entries( verdict.attributes ).filter( ( [ a ] ) => ! parts.includes( a ) && attrExists( a ) ) );
	// The picker offers Undo once a new pick replaces an older one. A draft that shows no way to undo one (no element of the buy box's
	// run or the builder's region says so) shows none, so the block's Custom CSS hides the whole row (rule.undo).
	const undo = rule.undo;
	const offered = undo && ctx.inventory.elements.some( ( e ) => ( inRun( e.key ) || index.within( e.key, key ) ) && new RegExp( undo.words, 'i' ).test( String( e.words ?? '' ) ) );
	const hidden = undo && ! offered && declares( rule.block, 'sgsCustomCss' );
	hidden && Object.assign( attrs, { sgsCustomCss: undo.css, sgsCustomCssNote: undo.note } );
	return {
		attrs,
		notes: [
			`${ ctx.key }: the draft's buy box shows every choice of the catalogue product ${ verdict.draftId } "${ verdict.name }" in loops beside the control that adds to the basket (${ key }), so sgs/buybox is set to ${ Object.entries( attrs ).filter( ( [ a ] ) => ! /^sgsCustomCss/.test( a ) ).map( ( [ a, v ] ) => ( 'object' === typeof v ? a : `${ a }=${ v }` ) ).join( ', ' ) }`,
			...( hidden ? [ `${ ctx.key }: ${ undo.note }` ] : [] ),
			...( here.length > 1 ? [ `${ ctx.key }: the buy box's run holds ${ here.length } pick builders (${ here.map( ( [ k ] ) => k ).join( ', ' ) }); the first sets the template's mode` ] : [] ),
		],
	};
}
