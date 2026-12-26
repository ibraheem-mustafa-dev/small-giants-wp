// The shop settings read from what the draft's own controls open (lib/site-build-shop-options.mjs): the drawer's title, a chosen
// filter's place and wording, and the looks of a tickable list's rows.
import assert from 'node:assert/strict';
import test from 'node:test';
import { decideShopOptions, SHOP_OPTIONS } from '../lib/site-build-shop-options.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const on = ( widths ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, widths.includes( w ) ] ) );
const el = ( key, parentKey, tag, { words = '', widths = [ 1440 ], style = '', size = '14px', weight = '400', attrs = {} } = {} ) => ( {
	key, parentKey, tag, words, visible: on( widths ), attrs: { ...attrs, ...( style ? { style } : {} ) },
	resolved: Object.fromEntries( WIDTHS.map( ( w ) => [ w, { 'font-size': size, 'font-weight': weight } ] ) ), box: {},
} );

const OPTIONS = SHOP_OPTIONS.filter( ( o ) => /sgs_shop_(filter_(heading_size|count_size|count_colour|box_size|list_weight)|active_(place|prefix))$/.test( o.option ) );
const catalogue = { facets: [ { terms: [ { name: 'Oval' } ] } ], products: [ { brand: 'Acme' } ] };
const row = ( weight ) => [
	el( 'label', 'rail', 'label', { widths: [ 1440 ] } ),
	el( 'name', 'label', 'span', { words: 'Acme', weight } ),
	el( 'box', 'label', 'input', { style: 'width: 15px; height: 15px', attrs: { type: 'checkbox' } } ),
	el( 'count', 'label', 'span', { words: '7', style: 'font-size: 11px; color: rgb(1, 2, 3);', size: '11px' } ),
];
const decide = ( { railWidths = [ 1440 ], opened = [], picked = [], rows = row( '500' ) } ) => decideShopOptions( {
	catalogue,
	proposal: { filterRail: { key: 'rail' } },
	inventory: {
		elements: [ el( 'page', null, 'div', { widths: WIDTHS } ), el( 'rail', 'page', 'aside', { widths: railWidths } ), ...rows ],
		revealed: [
			...opened.map( ( e ) => ( { ...e, reveal: { keys: { drawer: true } } } ) ),
			...picked.map( ( e ) => ( { ...e, reveal: { keys: { f: { shape: [ 'Oval' ] } } } } ) ),
		],
	},
}, OPTIONS );

const drawer = [
	el( 'rail', 'page', 'aside', { widths: [ 375, 768 ] } ),
	el( 'head', 'rail', 'div', { widths: [ 375, 768 ] } ),
	el( 'title', 'head', 'span', { words: 'Narrow by', widths: [ 375, 768 ], size: '21px' } ),
	el( 'shut', 'head', 'button', { words: 'x', widths: [ 375, 768 ], size: '28px' } ),
];
const chip = ( parent, words ) => el( 'chip', parent, 'button', { words } );

test( 'the opened drawer, a picked filter and the list rows are read', () => {
	const { set } = decide( { opened: drawer, picked: [ el( 'bar', 'page', 'div' ), chip( 'bar', 'Oval' ) ] } );
	assert.equal( set.sgs_shop_filter_heading_size.value, 21 );
	assert.equal( set.sgs_shop_active_place.value, 'bar' );
	assert.equal( set.sgs_shop_active_prefix.value, false );
	assert.equal( set.sgs_shop_filter_list_weight.value, '500' );
	assert.equal( set.sgs_shop_filter_count_size.value, 11 );
	assert.equal( set.sgs_shop_filter_count_colour.value, 'rgb(1, 2, 3)' );
	assert.equal( set.sgs_shop_filter_box_size.value, 15 );
} );

test( 'a chip inside the panel keeps it there, and a group name in its words is kept', () => {
	const { set } = decide( { picked: [ chip( 'rail', 'Shape: Oval' ) ] } );
	assert.equal( set.sgs_shop_active_place.value, 'panel' );
	assert.equal( set.sgs_shop_active_prefix.value, true );
} );

test( 'nothing is written where nothing is opened: a rail the phone page shows has no drawer title, and no pick shows no chip', () => {
	const { set } = decide( { railWidths: WIDTHS, opened: drawer } );
	for ( const id of [ 'sgs_shop_filter_heading_size', 'sgs_shop_active_place', 'sgs_shop_active_prefix' ] ) {
		assert.equal( set[ id ], undefined, id );
	}
} );

test( 'rows drawn at two weights leave the one weight setting unread', () => {
	const two = [ ...row( '500' ), el( 'label2', 'rail', 'label' ), el( 'name2', 'label2', 'span', { words: 'Oval', weight: '400' } ) ];
	const { set, unread } = decide( { rows: two } );
	assert.equal( set.sgs_shop_filter_list_weight, undefined );
	assert.match( unread.find( ( u ) => 'sgs_shop_filter_list_weight' === u.option ).why, /different weights/ );
} );
