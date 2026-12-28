// A page's own filtered product list (lib/skeleton-filter-rail.mjs::listPass): the filters and the list they narrow go inside one
// filterable product collection, the list being its product template and the draft's "nothing matches" words its no-results block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { listPass } from '../lib/skeleton-filter-rail.mjs';

const rule = { block: 'woocommerce/product-collection', attributes: { query: { perPage: 24, inherit: true }, displayLayout: { type: 'flex', columns: 3 } } };
const card = ( id ) => ( { name: 'sgs/product-card', attributes: { sourceMode: 'wc-product', productId: id }, draftRef: { tpl: `Card#${ id }` }, innerBlocks: [] } );
const box = ( name, tpl, innerBlocks = [], extra = {} ) => ( { name, attributes: {}, ...( tpl ? { draftRef: { tpl } } : {} ), innerBlocks, ...extra } );
const filters = () => box( 'sgs/container', 'Root/3#0', [ box( 'woocommerce/product-filters', null ) ], { narrowsListing: 'Root/5#0' } );
// Two cards on the first row, the third below.
const inventory = { elements: [ 0, 1, 2 ].map( ( i ) => ( { key: `Card#${ i }`, parentKey: 'Root/5#0', box: { 1440: { y: i < 2 ? 100 : 400 } }, membership: [ { kind: 'sc-for', list: '{{ results }}' } ] } ) ) };
const source = '<x-dc><div><sc-for list="{{ results }}" as="p"><a></a></sc-for></div></x-dc>';
const page = () => [ box( 'sgs/container', 'Root/1#0', [
	box( 'sgs/heading', 'Root/2#0' ),
	filters(),
	box( 'sgs/container', 'Root/4#0', [ box( 'sgs/heading', 'Root/6#0' ), box( 'sgs/container', 'Root/5#0', [ card( 0 ), card( 1 ), card( 2 ) ] ) ] ),
	box( 'sgs/text', 'Root/7#0' ),
] ) ];
const find = ( list, name ) => ( list || [] ).flatMap( ( n ) => [ ...( n.name === name ? [ n ] : [] ), ...find( n.innerBlocks, name ) ] );

test( 'MUST FAIL: the run from the first filter to the list is one filterable collection; the list is one template card and a no-results block', () => {
	const out = listPass( { skeleton: page(), inventory, source, rule } );
	assert.deepEqual( out.problems, [] );
	const main = out.skeleton[ 0 ];
	assert.deepEqual( main.innerBlocks.map( ( n ) => n.name ), [ 'sgs/heading', 'woocommerce/product-collection', 'sgs/text' ], 'what comes before the first filter and after the list stays outside' );
	const collection = main.innerBlocks[ 1 ];
	assert.deepEqual( [ collection.attributes.query.inherit, collection.attributes.query.filterable, collection.attributes.query.perPage, collection.attributes.displayLayout.columns ], [ false, true, 24, 2 ] );
	const [ template ] = find( collection.innerBlocks, 'woocommerce/product-template' );
	assert.deepEqual( template.draftRef, { tpl: 'Root/5#0' } );
	assert.equal( template.innerBlocks.length, 1 );
	assert.deepEqual( [ template.innerBlocks[ 0 ].attributes, template.innerBlocks[ 0 ].eachRecord ], [ { sourceMode: 'wc-product' }, true ], 'the one card names no product' );
	assert.equal( find( collection.innerBlocks, 'woocommerce/product-collection-no-results' ).length, 1 );
	assert.equal( JSON.stringify( out.skeleton ).includes( 'narrowsListing' ), false );
	assert.equal( out.run.at, 'Root/5#0' );
} );

test( 'a page with no filter over a list is left exactly as it was', () => {
	const tree = [ box( 'sgs/container', 'Root/5#0', [ card( 0 ), card( 1 ) ] ), box( 'sgs/option-picker', 'Root/3#0' ) ];
	const out = listPass( { skeleton: tree, inventory, source, rule } );
	assert.equal( out.skeleton, tree );
	assert.equal( out.run, null );
} );

test( 'filters that narrow something other than product cards are a problem, and no collection is made', () => {
	const tree = [ filters(), box( 'sgs/container', 'Root/5#0', [ box( 'sgs/post-grid', null ) ] ) ];
	const out = listPass( { skeleton: tree, inventory, source, rule } );
	assert.equal( out.problems.length, 1 );
	assert.equal( find( out.skeleton, 'woocommerce/product-collection' ).length, 0 );
	assert.equal( JSON.stringify( out.skeleton ).includes( 'narrowsListing' ), false );
} );
