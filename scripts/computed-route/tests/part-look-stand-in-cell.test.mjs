// The basket's cell part stands in on the row where the draft draws no table cell (data/part-locators.json `line-item-cell`).
// The row part then holds that element's padding, so the cell's own is written as 0 and the row is padded once
// (lib/fill-part-look.mjs::drawnByHolder through the locator's `insideOf`).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const locators = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups.wc.parts;
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const pad = ( t, r, b, l ) => ( { 'padding-top': t, 'padding-right': r, 'padding-bottom': b, 'padding-left': l } );
const reads = ( key, styles ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key, tag: 'div', text: 'x', styles: { ...BASE, ...styles } } ] ] ) );
const row = ( attr, part ) => ( { attr_name: attr, attr_type: 'object', css_property: 'padding', css_element: part, css_state: null, css_tier: null, is_responsive: 1, tier_shape: 'tier_object', enum_values: null, default_value: null } );
const run = ( itemReads, cellReads ) => buildLook( {
	block: 'woocommerce/cart',
	rows: [ row( 'aItemPadding', 'line-item' ), row( 'aCellPadding', 'line-item-cell' ) ],
	names: [ 'aItemPadding', 'aCellPadding' ],
	locators: { anchors: {}, parts: { 'line-item': locators[ 'line-item' ], 'line-item-cell': locators[ 'line-item-cell' ] } },
	reads: { 'line-item': itemReads, 'line-item-cell': cellReads },
} ).writes;
const valueOf = ( writes, attr ) => writes.find( ( w ) => w.attr === attr )?.value;
const sides = ( v ) => ( { desktop: v } );

test( 'MUST FAIL: the cell standing in on the row takes 0, so the draft\'s row padding is written once', () => {
	const drawn = reads( 'body>row', pad( '14px', '14px', '14px', '14px' ) );
	const writes = run( drawn, drawn );
	assert.deepEqual( valueOf( writes, 'aItemPadding' ), sides( { top: '14px', right: '14px', bottom: '14px', left: '14px' } ) );
	assert.deepEqual( valueOf( writes, 'aCellPadding' ), sides( { top: '0px', right: '0px', bottom: '0px', left: '0px' } ) );
} );

test( 'a row padded on two sides only still leaves the stand-in cell at 0 on all four', () => {
	const drawn = reads( 'body>row', pad( '0px', '20px', '0px', '20px' ) );
	assert.deepEqual( valueOf( run( drawn, drawn ), 'aCellPadding' ), sides( { top: '0px', right: '0px', bottom: '0px', left: '0px' } ) );
} );

test( 'negative control: a cell the draft draws as its own element keeps its own padding', () => {
	const writes = run( reads( 'body>row', pad( '14px', '14px', '14px', '14px' ) ), reads( 'body>row>cell', pad( '8px', '8px', '8px', '8px' ) ) );
	assert.deepEqual( valueOf( writes, 'aCellPadding' ), sides( { top: '8px', right: '8px', bottom: '8px', left: '8px' } ) );
} );
