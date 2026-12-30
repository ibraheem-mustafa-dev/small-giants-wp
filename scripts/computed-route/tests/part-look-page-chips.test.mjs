// A page's own rows of filter chips (a gifts page's occasions and budgets): each row's look is read with the shop's chips parts, from
// the row the skeleton names on that chips block, and written on that block (lib/fill-part-look-modes.mjs::withEachNode).
import test from 'node:test';
import assert from 'node:assert/strict';
import { modeWrites, nodePartsOf, partLookModeWrites, partLookSurfacesFor, readLocators, withEachNode } from '../lib/fill-part-look-modes.mjs';

const CHIPS = 'woocommerce/product-filter-chips';
const row = ( index, tpl ) => ( { index, name: CHIPS, node: { name: CHIPS, ...( tpl ? { draftFilter: { 'page-chips-row': { dc: 'Root', tpl } } } : {} ) } } );
const nodes = [ row( 0, '17' ), row( 1, '21' ) ];
const flat = () => nodes.map( () => ( { name: CHIPS, attributes: {} } ) );

test( 'MUST FAIL: each row of chips on a page is read from its own draft row', () => {
	const locators = withEachNode( readLocators(), nodes );
	const wanted = partLookSurfacesFor( { locators, nodes, template: 'page' } );
	assert.deepEqual( wanted.map( ( w ) => [ w.surface, w.node, w.unread ] ), [ [ 'page-chips', 0, undefined ], [ 'page-chips-2', 1, undefined ] ] );
	assert.deepEqual( nodePartsOf( { wanted, locators, nodes } ), { 'page-chips': { 'page-chips-row': [ { dc: 'Root', tpl: '17' } ] }, 'page-chips-2': { 'page-chips-row': [ { dc: 'Root', tpl: '21' } ] } } );
} );

test( 'negative control: a chips block that names no draft row, as the shop\'s own, takes nothing from this reader', () => {
	const plain = [ row( 0, null ) ];
	assert.deepEqual( partLookSurfacesFor( { locators: withEachNode( readLocators(), plain ), nodes: plain, template: 'archive-product' } ).map( ( w ) => w.surface ), [ 'shop-chips' ] );
} );

test( 'MUST FAIL: the parts are the shop chips parts, read inside the named row', () => {
	const { groups } = readLocators();
	assert.deepEqual( Object.keys( groups.pagechips.parts ), Object.keys( groups.shopchips.parts ) );
	assert.deepEqual( groups.pagechips.anchors.chipRow, { from: 'page', match: { shopPart: 'page-chips-row' } } );
	assert.equal( groups.pagechips.anchors.chipAll.from, 'chipRow' );
	assert.equal( groups.pagechips.probe, 'press' );
} );

test( 'MUST FAIL: the reader is handed every row, and each look goes to its own block', async () => {
	const list = flat();
	let asked = null;
	const look = ( size ) => ( { block: CHIPS, build: { writes: [ { attr: 'sgsChipFontSize', value: size, part: 'chip', property: 'font-size', draft: { 1440: size } } ], gaps: [] } } );
	const run = async ( o ) => {
		asked = o;
		return { report: { surfaces: { 'page-chips': look( '15px' ), 'page-chips-2': look( '13px' ) }, unread: [] } };
	};
	const got = await partLookModeWrites( { client: 'x', repo: '.', entry: { target: { template: 'page' } }, nodes, flat: list, refOf: ( n ) => `n${ list.indexOf( n ) }`, attrExists: () => true, attrType: () => 'string', attrShape: () => null, instanceOf: () => null, pairedByFill: () => false, run } );
	assert.deepEqual( asked.surfaces, [ 'page-chips', 'page-chips-2' ] );
	assert.ok( asked.locators.surfaces[ 'page-chips-2' ], 'the reader knows the second row' );
	assert.deepEqual( list.map( ( n ) => n.attributes.sgsChipFontSize ), [ '15px', '13px' ] );
	assert.deepEqual( got.lost, [] );
	assert.equal( modeWrites( { results: {}, wanted: [], nodes, flat: list, refOf: () => '' } ).writes.length, 0 );
} );
