// The buy box's pickerStyle (the look of every plain picker's options: pills or tiles) paints the pickers' option list: its
// tile value lays the list out as a grid (the setting record's switched-on display, align-items, gap and grid-template-columns on
// `.sgs-option-picker__options`). The block's element manifest names it on the option list's element (block.json
// supports.sgs.elements.pick-tile-columns, css:display), which the framework DB derives its css_element from, so Fill writes it
// only from the draft element paired to the option list (lib/fill-part-pairing.mjs::unpairedPart). Real case: Mama's Build your
// Zookie, whose buy box took pickerStyle `tile` from the builder's own element (`display: block`) and drew the flavour pills as
// tiles. The rows here are derived from block.json exactly as the stage 1 reseed derives them, so the test needs no reseed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const PLUGIN = path.join( HERE, '..', '..', '..', 'plugins', 'sgs-blocks' );
const manifest = JSON.parse( fs.readFileSync( path.join( PLUGIN, 'src', 'blocks', 'buybox', 'block.json' ), 'utf8' ) );
const classifications = JSON.parse( fs.readFileSync( path.join( PLUGIN, 'scripts', 'behavioural-analyser', 'css-property-classifications.json' ), 'utf8' ) );

// The DB rows the element manifest gives the block: one per attrMap entry, its property and its element.
const rows = Object.entries( manifest.supports.sgs.elements ).flatMap( ( [ element, def ] ) => Object.entries( def.attrMap || {} ).map( ( [ key, attr ] ) => ( {
	block_slug: 'sgs/buybox', attr_name: attr, css_property: key.replace( /^css:/, '' ), css_element: element, css_state: null, source: 'sgs',
} ) ) );
const db = { prepare: () => ( { all: () => rows } ) };

const THREE = [ 375, 768, 1440 ];
const OPTIONS = '.sgs-buybox__config-col > .sgs-option-picker > .sgs-option-picker__options';
const COLUMN = '.sgs-buybox__config-col';
const PRICE = '.sgs-buybox__config-col > .buybox__price-row';
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, styles ] ) );
const at = ( slot, property, effects = [] ) => ( { slot, slots: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects, tiers: [ [] ] } );
// The record's calibration as the site look gives it: pickerStyle and pickTileColumns both measured at the first picker's list.
const CAL = {
	block: 'sgs/buybox',
	elements: { '': paint( { display: 'block' } ), [ COLUMN ]: paint( { display: 'block' } ), [ OPTIONS ]: paint( { display: 'flex' } ), [ PRICE ]: paint( { display: 'flex' } ) },
	settings: {
		pickerStyle: at( OPTIONS, 'align-items', [ `${ OPTIONS }|display`, `${ OPTIONS }|gap`, `${ OPTIONS }|grid-template-columns` ] ),
		pickTileColumns: at( OPTIONS, 'grid-template-columns' ),
	},
};
const ask = ( readSlot ) => unpairedPart( { db, block: 'sgs/buybox', cal: CAL, attr: 'pickerStyle', readSlot, prop: 'display', value: 'block' } );

test( 'MUST FAIL: pickerStyle is never taken from a draft element the draft does not pair to the pickers\' option list', () => {
	assert.match( String( ask( COLUMN ) ), /^unpaired-part: pickerStyle paints the pick-tile-columns part/ );
	assert.match( String( ask( '' ) ), /^unpaired-part: pickerStyle/, 'the buy box\'s own element is no option list either' );
} );

test( 'negative control: the draft element paired to the option list decides pickerStyle', () => {
	assert.equal( ask( OPTIONS ), null );
} );

test( 'MUST FAIL: the element manifest and the derived classification layer both place pickerStyle on the option list', () => {
	const row = rows.find( ( r ) => 'pickerStyle' === r.attr_name );
	assert.ok( row, 'block.json maps pickerStyle in an element attrMap' );
	const sibling = rows.find( ( r ) => 'pickTileColumns' === r.attr_name );
	assert.equal( row.css_element, sibling.css_element, 'on the element whose other setting calibrates at the option list' );
	const derived = classifications.entries.find( ( e ) => 'sgs/buybox' === e.slug && 'pickerStyle' === e.attr );
	assert.deepEqual( derived?.fields, { css_property: row.css_property, css_element: row.css_element } );
} );

test( 'negative control: a setting alone on its part with no sibling calibrated keeps today\'s verdict (no home, no refusal)', () => {
	const lone = { ...CAL, settings: { pickerStyle: CAL.settings.pickerStyle } };
	assert.equal( unpairedPart( { db, block: 'sgs/buybox', cal: lone, attr: 'pickerStyle', readSlot: COLUMN, prop: 'display', value: 'block' } ), null );
} );
