// rules.filterRail (Spec 48 FR-48-61): on the shop template's surface the draft's filter rail is the framework's working
// filter, WooCommerce's product filters inside the theme's #sgs-shop-filters aside, one heading and filter per group in
// the draft's order, found by structure from the draft catalogue's facets; a facet's filter names the site's attribute id,
// carried from catalogue.json. Synthetic inventories in the reader's shape (lib/skeleton-inventory.mjs) and the committed
// Eye Care shop inventory. Tests marked MUST FAIL fail on the skeleton writer before the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts, decisionsProblems } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { commerceOf } from '../lib/skeleton-commerce-region.mjs';
import { carriedIds } from '../lib/skeleton-carried.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { cleanTree } from '../lib/fill-skeleton.mjs';
import { N, build, draftRepo, facts as fixtureFacts } from './fixtures/skeleton-widgets/build.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: REPO, siteName: 'Acme' } );

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w = 300, h = 100 ) => { const b = { x, y, w, h }; return { 375: b, 768: b, 1440: b }; };
const el = ( key, parentKey, tag, words = '', x = {} ) => {
	const attrs = x.attrs || {};
	const own = Object.entries( attrs ).map( ( [ k, v ] ) => ` ${ k }="${ v }"` ).join( '' );
	return { key, parentKey, depth: x.depth ?? 1, tag, template: x.template || 'Root', tpl: num( key ), attrs: x.keep ? attrs : {}, words, allText: x.all ?? words, membership: [ ...( x.loop ? [ { kind: 'sc-for', list: '{{ items }}', as: 'it', tpl: String( x.loop ) } ] : [] ), ...( x.imported ? [ { kind: 'inside-import', template: x.template } ] : [] ) ], srcTag: tag, srcOwnText: words, snippet: `<${ tag }${ own } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100 ), visible: x.visible || { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} };
};
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const find = ( tree, test ) => {
	for ( const n of tree ) {
		if ( test( n ) ) {
			return n;
		}
		const inner = find( n.innerBlocks || [], test );
		if ( inner ) {
			return inner;
		}
	}
	return null;
};
const named = ( name ) => ( n ) => n.name === name;

// A group of the rail: the header button holding its label, then (when open) a body.
const group = ( i, label, body = [] ) => [
	el( `Root/6#${ i }`, 'Root/5#0', 'div', '', { depth: 4, loop: 6, all: [ label, ...body.map( ( b ) => b.words || b.all ) ].join( ' ' ) } ),
	el( `Root/7#${ i }`, `Root/6#${ i }`, 'button', '', { depth: 5, loop: 6, all: label } ),
	el( `Root/8#${ i }`, `Root/7#${ i }`, 'span', label, { depth: 6, loop: 6 } ),
	...( body.length ? [ el( `Root/10#${ i }`, `Root/6#${ i }`, 'div', '', { depth: 5, loop: 6, all: body.map( ( b ) => b.words || b.all ).join( ' ' ) } ) ] : [] ),
	...body.map( ( b, k ) => el( `Root/${ 11 + k }#${ i }`, `Root/10#${ i }`, b.tag, b.words || '', { depth: 6, loop: 6, attrs: b.attrs, keep: !! b.attrs } ) ),
];
const card = ( i, y ) => [
	el( `Root/31#${ i }`, 'Root/30#0', 'div', '', { depth: 3, loop: 31, all: `Cap ${ i } £12.00`, box: place( i % 3 * 300, y ) } ),
	el( `Root>Card@31#${ i }/2#0`, `Root/31#${ i }`, 'div', '£12.00', { depth: 4, template: 'Card', imported: true } ),
	// The first card names a filter label in its own text: the listing's words are never a filter label.
	...( i ? [] : [ el( `Root>Card@31#${ i }/3#0`, `Root/31#${ i }`, 'span', 'Shade', { depth: 4, template: 'Card', imported: true } ) ] ),
];
const RAIL = [
	el( 'Root/4#0', 'Root/3#0', 'aside', '', { depth: 2 } ),
	el( 'Root/5#0', 'Root/4#0', 'div', '', { depth: 3 } ),
	...group( 0, 'Shade', [ { tag: 'input', attrs: { type: 'search' } }, { tag: 'button', words: 'Ink' }, { tag: 'button', words: 'Sand' } ] ),
	...group( 1, 'Kind' ),
	...group( 2, 'Price', [ { tag: 'span', words: 'up to £40' } ] ),
	...group( 3, 'Brand', [ { tag: 'span', words: 'Acme 4' }, { tag: 'span', words: 'Bolt 2' } ] ),
	...group( 4, 'Fit', [ { tag: 'input', attrs: { type: 'checkbox' } }, { tag: 'span', words: 'Adults' } ] ),
	// A group labelled with a variation axis's label: the axis is a global attribute too, so the shop filters by it.
	...group( 5, 'Size' ),
	// The on-off row, labelled with the boolean facet's own label: the theme's toggle draws it.
	el( 'Root/20#0', 'Root/5#0', 'label', '', { depth: 4, all: 'Lined' } ),
	el( 'Root/21#0', 'Root/20#0', 'span', 'Lined', { depth: 5 } ),
	// A copy of a label never shown (a closed phone drawer's) is no label.
	el( 'Root/22#0', 'Root/4#0', 'span', 'Kind', { depth: 3, visible: { 375: false, 768: false, 1440: false } } ),
];
const SHOP = [
	el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
	el( 'Root/2#0', 'Root/1#0', 'h1', 'Shop' ),
	el( 'Root/3#0', 'Root/1#0', 'div', '', { depth: 1 } ),
	...RAIL,
	el( 'Root/29#0', 'Root/3#0', 'div', '', { depth: 2 } ),
	el( 'Root/30#0', 'Root/29#0', 'div', '', { depth: 2 } ),
	...card( 0, 200 ), ...card( 1, 200 ), ...card( 2, 200 ), ...card( 3, 400 ),
];
const facet = ( slug, label, kind = 'value', extra = {} ) => ( { field: slug, key: slug, label, slug, kind, terms: [ { name: label, swatch: null } ], wildcard: null, toggleLabel: null, axis: false, files: [ 'Store.dc.html' ], ...extra } );
const FACETS = [
	facet( 'shade', 'Shade', 'multi', { terms: [ { name: 'Ink', swatch: '#101820' }, { name: 'Sand', swatch: '#d8c3a5' } ] } ),
	facet( 'kind', 'Kind' ),
	facet( 'fit', 'Fit' ),
	facet( 'lined', 'Lined', 'boolean', { toggleLabel: 'Lined only' } ),
	facet( 'size', 'Size', 'value', { axis: true } ),
	facet( 'theme', 'Theme' ),
];
const SHOP_ROLE = ( facets = FACETS ) => ( { role: 'shop', checkout: null, filters: { facets, brands: [ 'Acme', 'Bolt' ], categories: [] } } );
const IDS = { shade: 21, kind: 22, fit: 23, size: 24 };
const CARRIED = ( ids = IDS ) => ( { logo: () => null, menu: () => null, attribute: ( slug ) => ( ids[ slug ] ? { id: ids[ slug ] } : { reason: `no attribute for ${ slug }` } ) } );
const run = ( elements, commerce, carried = CARRIED() ) => proposeSkeleton( { inventory: inv( elements ), facts: facts(), surface: 'test', commerce, carried, db } );
const groupsOf = ( pf ) => pf.innerBlocks.slice( 1 ).map( ( n ) => ( 'sgs/heading' === n.name ? `h:${ n.attributes.content }` : n.name.replace( 'woocommerce/product-filter-', '' ) + ( n.attributes.attributeId ? `#${ n.attributes.attributeId }` : '' ) ) );

test( 'MUST FAIL: the shop\'s filter rail is WooCommerce\'s product filters inside the theme\'s aside, one heading and filter per group in the draft\'s order', () => {
	const { skeleton, proposal, problems } = run( SHOP, SHOP_ROLE() );
	assert.deepEqual( problems, [] );
	const aside = find( skeleton, ( n ) => 'sgs-shop-filters' === n.attributes?.anchor );
	assert.ok( aside, 'the rail is the #sgs-shop-filters aside' );
	assert.deepEqual( { name: aside.name, tagName: aside.attributes.tagName, className: aside.attributes.className }, { name: 'sgs/container', tagName: 'aside', className: 'sgs-shop-filters' } );
	assert.equal( aside.draftRef.tpl, 'Root/4#0', 'the aside is the draft\'s rail element, read by Fill' );
	const pf = aside.innerBlocks[ 0 ];
	assert.equal( pf.name, 'woocommerce/product-filters' );
	assert.equal( pf.innerBlocks[ 0 ].name, 'woocommerce/product-filter-active', 'the chosen filters and their clear button lead' );
	assert.ok( find( [ pf.innerBlocks[ 0 ] ], ( n ) => 'sgs/button' === n.name && /wp-block-button__link/.test( n.attributes.className ) ), 'the clear button is an sgs/button WooCommerce binds' );
	assert.deepEqual( groupsOf( pf ), [ 'h:Shade', 'attribute#21', 'h:Kind', 'attribute#22', 'h:Price', 'price', 'h:Brand', 'taxonomy', 'h:Fit', 'attribute#23', 'h:Size', 'attribute#24' ] );
	assert.ok( find( skeleton, named( 'woocommerce/product-collection' ) ), 'the listing is still the product collection' );
	assert.equal( aside.innerBlocks.length, 1, 'nothing of the draft\'s rail is built beside the filters' );
	assert.deepEqual( proposal.filterRail.groups.map( ( g ) => [ g.kind, g.facet ?? null ] ), [ [ 'facet', 'shade' ], [ 'facet', 'kind' ], [ 'price', null ], [ 'brand', null ], [ 'facet', 'fit' ], [ 'facet', 'size' ] ] );
	assert.deepEqual( proposal.filterRail.attributeIds, IDS, 'the variation axis filter carries the recorded attribute id' );
	assert.ok( proposal.filterRail.notes.some( ( n ) => /Root\/20#0 "Lined" filters nothing/.test( n ) ), 'the on-off row is the theme\'s toggle, listed, never a block' );
	assert.ok( ! proposal.filterRail.notes.some( ( n ) => /"Size"/.test( n ) ), 'a variation axis is a filter, not a note' );
	assert.ok( proposal.rows.some( ( r ) => 'Root/8#0' === r.key && 'absorbed' === r.action ), 'the draft\'s group labels are absorbed into the rail' );
} );

test( 'MUST FAIL: each group heading carries the theme\'s heading class and the draft\'s look; open, swatch and checkbox groups say so', () => {
	const { skeleton } = run( SHOP, SHOP_ROLE() );
	const pf = find( skeleton, named( 'woocommerce/product-filters' ) );
	const heading = ( label ) => pf.innerBlocks.find( ( n ) => 'sgs/heading' === n.name && label === n.attributes.content );
	const after = ( label ) => pf.innerBlocks[ pf.innerBlocks.indexOf( heading( label ) ) + 1 ];
	assert.equal( heading( 'Shade' ).attributes.className, 'sgs-shop-filters__group-heading sgs-filter-open sgs-filter-swatches' );
	assert.equal( heading( 'Kind' ).attributes.className, 'sgs-shop-filters__group-heading', 'a group the draft shows closed starts closed' );
	assert.equal( heading( 'Fit' ).attributes.className, 'sgs-shop-filters__group-heading sgs-filter-open', 'no swatches, no swatch look' );
	assert.equal( heading( 'Shade' ).attributes.level, 'h3' );
	assert.equal( heading( 'Shade' ).draftRef.tpl, 'Root/8#0', 'the heading reads the draft\'s group label' );
	assert.ok( heading( 'Shade' ).draftFingerprint );
	assert.deepEqual( [ after( 'Shade' ).attributes.displayStyle, after( 'Shade' ).innerBlocks.at( -1 ).name ], [ 'woocommerce/product-filter-chips', 'woocommerce/product-filter-chips' ] );
	assert.deepEqual( [ after( 'Fit' ).attributes.displayStyle, after( 'Fit' ).innerBlocks[ 0 ].name ], [ 'woocommerce/product-filter-checkbox-list', 'woocommerce/product-filter-checkbox-list' ], 'a group showing checkboxes is a checkbox list' );
	assert.deepEqual( { queryType: after( 'Kind' ).attributes.queryType, sortOrder: after( 'Kind' ).attributes.sortOrder }, { queryType: 'or', sortOrder: 'menu_order-asc' } );
	assert.equal( after( 'Brand' ).attributes.taxonomy, 'product_brand' );
	assert.equal( after( 'Price' ).innerBlocks[ 0 ].name, 'woocommerce/product-filter-price-slider' );
	assert.equal( JSON.stringify( pf ).includes( '"facet"' ), false, 'the facet marker never reaches the tree' );
	assert.equal( JSON.stringify( pf ).includes( 'draftKey' ), false, 'the label marker never reaches the tree' );
} );

// F-32: each group is drawn the way the draft draws it: the heading's count, option counts only where options show numbers,
// the draft's search box inside the filter it narrows, and a one-choice row with an "all" first as the segmented look.
test( 'MUST FAIL: each group is built the way the draft draws it: heading count, option counts, search box, segmented row', () => {
	const rail = RAIL.filter( ( e ) => ! /#[03]$/.test( e.key ) || ! /^Root\/(6|7|8|10|11|12|13)#/.test( e.key ) );
	const drawn = [
		...group( 0, 'Shade', [ { tag: 'input', attrs: { type: 'search', placeholder: 'Search shades' } }, { tag: 'button', words: 'All' }, { tag: 'button', words: 'Ink' }, { tag: 'button', words: 'Sand' } ] ),
		...group( 3, 'Brand', [ { tag: 'span', words: 'Acme' }, { tag: 'span', words: '4' }, { tag: 'span', words: 'Bolt' }, { tag: 'span', words: '2' } ] ),
		el( 'Root/9#3', 'Root/7#3', 'span', '40', { depth: 6, loop: 6 } ),
	];
	const at = rail.findIndex( ( e ) => 'Root/6#1' === e.key );
	const elements = SHOP.filter( ( e ) => ! RAIL.includes( e ) );
	elements.splice( 3, 0, ...rail.slice( 0, at ), ...drawn.slice( 0, drawn.findIndex( ( e ) => 'Root/6#3' === e.key ) ), ...rail.slice( at ), ...drawn.slice( drawn.findIndex( ( e ) => 'Root/6#3' === e.key ) ) );
	const { skeleton, problems } = run( elements, SHOP_ROLE() );
	assert.deepEqual( problems, [] );
	const pf = find( skeleton, named( 'woocommerce/product-filters' ) );
	const heading = ( label ) => pf.innerBlocks.find( ( n ) => 'sgs/heading' === n.name && label === n.attributes.content );
	const after = ( label ) => pf.innerBlocks[ pf.innerBlocks.indexOf( heading( label ) ) + 1 ];
	assert.match( heading( 'Shade' ).attributes.className, / sgs-filter-segmented$/ );
	assert.match( heading( 'Brand' ).attributes.className, /\bsgs-filter-count\b/ );
	const search = after( 'Shade' ).innerBlocks[ 0 ];
	assert.deepEqual( { name: search.name, attributes: search.attributes, ref: search.draftRef.tpl }, { name: 'sgs/filter-search', attributes: { searchMode: 'attribute-chips', threshold: 2, placeholder: 'Search shades', attributeId: 21 }, ref: 'Root/11#0' } );
	assert.equal( after( 'Brand' ).attributes.showCounts, true, 'options showing numbers show counts' );
	// Negative controls: a group with no numbers shows none, no box means no search, terms with no "all" first are no segmented row.
	assert.equal( after( 'Shade' ).attributes.showCounts, false );
	assert.equal( after( 'Kind' ).attributes.showCounts, true, 'a group the draft shows closed shows no options at rest, so it keeps the rule\'s own counts' );
	assert.ok( ! after( 'Kind' ).innerBlocks.some( ( n ) => 'sgs/filter-search' === n.name ) );
	assert.doesNotMatch( heading( 'Kind' ).attributes.className, /segmented|count/ );
	const plain = run( SHOP, SHOP_ROLE() );
	const pf2 = find( plain.skeleton, named( 'woocommerce/product-filters' ) );
	const h2 = pf2.innerBlocks.find( ( n ) => 'Shade' === n.attributes.content );
	assert.doesNotMatch( h2.attributes.className, /segmented/, 'Ink and Sand with no "all" first are chips' );
	assert.equal( pf2.innerBlocks[ pf2.innerBlocks.indexOf( pf2.innerBlocks.find( ( n ) => 'Brand' === n.attributes.content ) ) + 1 ].attributes.showCounts, false, '"Acme 4" in one word run is no count' );
} );

// The rail with the Kind group (closed at rest, terms Felt and Straw) opened by a state: `list` is the element the state's options
// hang from, `options` its records.
const OPENED = { component: 'Root', keys: { open: { kind: true } } };
const opened = ( list, options, extra = [], elements = SHOP ) => {
	const facets = FACETS.map( ( f ) => ( 'kind' === f.slug ? { ...f, terms: [ { name: 'Felt', swatch: null }, { name: 'Straw', swatch: null } ] } : f ) );
	const revealed = [ ...options.map( ( [ tag, words, x ], i ) => el( `Root/11#${ 20 + i }`, x?.parent ?? list, tag, words, { depth: 6, ...x } ) ), ...extra ].map( ( e ) => ( { ...e, reveal: e.other ?? OPENED } ) );
	const { skeleton } = proposeSkeleton( { inventory: { ...inv( elements ), revealed }, facts: facts(), surface: 'test', commerce: SHOP_ROLE( facets ), carried: CARRIED(), db } );
	const rail = find( skeleton, named( 'woocommerce/product-filters' ) ).innerBlocks;
	return ( label ) => rail[ rail.findIndex( ( n ) => label === n.attributes.content ) + 1 ];
};

test( 'MUST FAIL: a group closed at rest is read in the draft\'s opened view: no number beside its choices, no counts; numbers, counts', () => {
	const body = el( 'Root/10#9', 'Root/6#1', 'div', '', { depth: 5 } );
	assert.equal( opened( 'Root/10#9', [ [ 'button', 'Felt' ], [ 'button', 'Straw' ] ], [ body ] )( 'Kind' ).attributes.showCounts, false );
	const four = [ [ 'button', 'Felt' ], [ 'span', '12', { parent: 'Root/11#20' } ], [ 'button', 'Straw' ], [ 'span', '3', { parent: 'Root/11#22' } ] ];
	assert.equal( opened( 'Root/10#9', four, [ body ] )( 'Kind' ).attributes.showCounts, true );
	// Only the opened group's own numbers count: another group's in the same view are its own.
	const other = [ el( 'Root/40#0', 'Root/6#4', 'span', '7', { depth: 5 } ), el( 'Root/40#1', 'Root/6#4', 'span', '9', { depth: 5 } ) ];
	assert.equal( opened( 'Root/10#9', [ [ 'button', 'Felt' ], [ 'button', 'Straw' ] ], [ body, ...other ] )( 'Kind' ).attributes.showCounts, false );
} );

test( 'MUST FAIL: the opened group is known by its own choices where a state numbers its list as another group\'s at rest', () => {
	const at = opened( 'Root/10#3', [ [ 'button', 'Felt' ], [ 'button', 'Straw' ] ] );
	assert.equal( at( 'Kind' ).attributes.showCounts, false );
	assert.equal( at( 'Size' ).attributes.showCounts, true, 'the group nothing opened keeps the rule\'s own' );
} );

test( 'NEGATIVE: one matching word, or choices outside the rail, open no group', () => {
	assert.equal( opened( 'Root/10#3', [ [ 'button', 'Felt' ], [ 'button', 'Paper' ] ] )( 'Kind' ).attributes.showCounts, true );
	assert.equal( opened( 'Root/29#0', [ [ 'button', 'Felt' ], [ 'button', 'Straw' ] ] )( 'Kind' ).attributes.showCounts, true );
} );

test( 'MUST FAIL: an opened group\'s search box is built and read in the state that shows it', () => {
	const box = opened( 'Root/10#9', [ [ 'input', '', { attrs: { type: 'search' }, keep: true } ], [ 'button', 'Felt' ], [ 'button', 'Straw' ] ], [ el( 'Root/10#9', 'Root/6#1', 'div', '', { depth: 5 } ) ] )( 'Kind' ).innerBlocks[ 0 ];
	assert.equal( box.name, 'sgs/filter-search' );
	assert.equal( box.draftRef.tpl, 'Root/11#20' );
	assert.deepEqual( box.draftReveal, OPENED );
} );

const LINE = 'Measured across the brim';
const texts = ( filter ) => filter.innerBlocks.filter( ( n ) => 'sgs/text' === n.name );

test( 'MUST FAIL: words an opened group shows beside its choices are a text block after them, read in the state that shows them', () => {
	const body = el( 'Root/10#9', 'Root/6#1', 'div', '', { depth: 5 } );
	const kind = opened( 'Root/10#9', [ [ 'button', 'Felt' ], [ 'span', '12', { parent: 'Root/11#20' } ], [ 'button', 'Straw' ], [ 'span', '3', { parent: 'Root/11#22' } ], [ 'p', LINE ] ], [ body ] )( 'Kind' );
	assert.deepEqual( kind.innerBlocks.map( ( n ) => n.name ), [ 'woocommerce/product-filter-chips', 'sgs/text' ], 'the choices and their counts are the filter\'s own' );
	const [ line ] = texts( kind );
	assert.deepEqual( line.attributes, { text: LINE } );
	assert.equal( line.draftRef.tpl, 'Root/11#24' );
	assert.deepEqual( line.draftReveal, OPENED );
	assert.deepEqual( texts( opened( 'Root/10#9', [ [ 'button', 'Felt' ], [ 'button', 'Straw' ] ], [ body ] )( 'Kind' ) ), [], 'a group with no such words gains nothing' );
} );

test( 'MUST FAIL: words two agreeing states show are read with both on; the state they disagree in is left out', () => {
	const read = ( other ) => {
		const again = [ [ 'Root/11#20', 'button', 'Felt' ], [ 'Root/11#21', 'button', 'Straw' ], [ 'Root/11#22', 'p', LINE ] ].map( ( [ key, tag, words ] ) => ( { ...el( key, 'Root/10#3', tag, words, { depth: 6 } ), other } ) );
		return texts( opened( 'Root/10#3', [ [ 'button', 'Felt' ], [ 'button', 'Straw' ], [ 'p', LINE ] ], again )( 'Kind' ) );
	};
	const drawer = { component: 'Root', keys: { drawer: true, open: { kind: true } } };
	assert.deepEqual( read( drawer ).map( ( n ) => n.draftReveal ), [ drawer ] );
	assert.deepEqual( read( { component: 'Root', keys: { drawer: true, open: { kind: 2 } } } ).map( ( n ) => n.draftReveal ), [ OPENED ] );
} );

test( 'MUST FAIL: the same words in a group open at rest are placed; amounts, tick box words and choices are not, and a control naming no choice is said', () => {
	const body = [ { tag: 'input', attrs: { type: 'search' } }, { tag: 'button', words: 'Ink' }, { tag: 'button', words: 'Mint' }, { tag: 'p', words: 'Dyes & inks <fade>' } ];
	const { skeleton, proposal } = run( SHOP.filter( ( e ) => ! /^Root\/(6|7|8|10|11|12|13)#0$/.test( e.key ) ).toSpliced( SHOP.findIndex( ( e ) => 'Root/6#0' === e.key ), 0, ...group( 0, 'Shade', body ) ), SHOP_ROLE() );
	const pf = find( skeleton, named( 'woocommerce/product-filters' ) );
	const found = pf.innerBlocks.flatMap( ( n ) => ( n.innerBlocks || [] ).filter( ( b ) => 'sgs/text' === b.name ).map( ( b ) => [ n.name, b.attributes.text, b.draftRef.tpl ] ) );
	assert.deepEqual( found, [ [ 'woocommerce/product-filter-attribute', 'Dyes & inks &lt;fade&gt;', 'Root/14#0' ] ], 'never the price\'s "up to £40", "Acme 4" or the words of a tick box' );
	assert.match( proposal.filterRail.notes.join( '\n' ), /group Root\/6#0 "Shade" shows "Mint", no choice the catalogue holds, so not placed/ );
} );

// The same rail with every group of `closed` ([ number, label ]) shut at rest and no choices of its own; `revealed` are the records
// a state adds. Returns the filter under a label, and the step's notes.
const allClosed = ( revealed, closed = [ [ 2, 'Price' ], [ 3, 'Brand' ] ], filters = {} ) => {
	const shut = closed.map( ( [ i ] ) => i );
	const els = SHOP.filter( ( e ) => ! shut.some( ( i ) => new RegExp( `^Root/(6|7|8|10|1[1-3])#${ i }$` ).test( e.key ) ) );
	els.splice( els.findIndex( ( e ) => 'Root/20#0' === e.key ), 0, ...closed.flatMap( ( [ i, label ] ) => group( i, label ) ) );
	const role = SHOP_ROLE();
	const { skeleton, proposal } = proposeSkeleton( { inventory: { ...inv( els ), revealed: revealed.map( ( e ) => ( { reveal: OPENED, ...e } ) ) }, facts: facts(), surface: 'test', commerce: { ...role, filters: { ...role.filters, ...filters } }, carried: CARRIED(), db } );
	const rail = find( skeleton, named( 'woocommerce/product-filters' ) ).innerBlocks;
	return { at: ( label ) => { const i = rail.findIndex( ( n ) => label === n.attributes.content ); return i < 0 ? null : rail[ i + 1 ]; }, notes: proposal.filterRail.notes.join( '\n' ) };
};
const BOX = { attrs: { type: 'search', placeholder: 'Find one' }, keep: true };

test( 'MUST FAIL: a brand, a category and a price group closed at rest are read opened as a facet is: what they filter, counts, search box and words', () => {
	const inBrand = [ el( 'Root/10#9', 'Root/6#3', 'div', '', { depth: 5, all: 'Acme Bolt' } ), el( 'Root/11#30', 'Root/10#9', 'input', '', BOX ), el( 'Root/12#30', 'Root/10#9', 'button', 'Acme' ), el( 'Root/12#31', 'Root/10#9', 'button', 'Bolt' ), el( 'Root/13#30', 'Root/10#9', 'p', LINE ), { ...el( 'Root/9#30', 'Root/7#3', 'span', 'Hide for now, please' ), within: [ 'Root/7#3', 'Root/6#3', 'Root/5#0', 'Root/4#0' ] } ];
	const brand = allClosed( inBrand ).at( 'Brand' );
	assert.equal( brand?.attributes.taxonomy, 'product_brand', 'MUST FAIL: a closed brand group says what it filters once opened' );
	assert.equal( brand.attributes.showCounts, false );
	assert.equal( brand.innerBlocks[ 0 ].name, 'sgs/filter-search' );
	assert.deepEqual( texts( brand ).map( ( n ) => [ n.attributes.text, n.draftRef.tpl, n.draftReveal ] ), [ [ LINE, 'Root/13#30', OPENED ] ] );
	const category = allClosed( inBrand, undefined, { brands: [], categories: [ 'Acme', 'Bolt' ] } ).at( 'Brand' );
	assert.deepEqual( [ category.attributes.taxonomy, category.attributes.showCounts, texts( category ).length ], [ 'product_cat', false, 1 ] );
	const price = allClosed( [ el( 'Root/10#9', 'Root/6#2', 'div', '', { depth: 5, all: `up to £40 ${ LINE }` } ), el( 'Root/11#30', 'Root/10#9', 'input', '', { attrs: { type: 'range' }, keep: true } ), el( 'Root/12#30', 'Root/10#9', 'span', 'up to £40' ), el( 'Root/14#30', 'Root/6#2', 'p', LINE ) ] ).at( 'Price' );
	assert.equal( price?.name, 'woocommerce/product-filter-price' );
	assert.deepEqual( texts( price ).map( ( n ) => n.attributes.text ), [ LINE ], 'the amount is the slider\'s own' );
} );

test( 'MUST FAIL: a later group whose wrapper was taken for another\'s is known by the elements it sat in; without them its words are said, never placed in the wrong group', () => {
	const drawn = ( x ) => [ el( 'Root/11#30', 'Root/10#0', 'input', '', BOX ), el( 'Root/12#30', 'Root/10#0', 'button', 'Paper' ), el( 'Root/13#30', 'Root/10#0', 'p', LINE ) ].map( ( e ) => ( { ...e, ...x } ) );
	const known = allClosed( drawn( { within: [ 'Root/10#0', 'Root/6#5', 'Root/5#0', 'Root/4#0' ] } ) );
	assert.equal( known.at( 'Size' ).innerBlocks[ 0 ].name, 'sgs/filter-search' );
	assert.equal( known.at( 'Size' ).attributes.showCounts, false );
	assert.deepEqual( texts( known.at( 'Size' ) ).map( ( n ) => n.attributes.text ), [ LINE ] );
	assert.deepEqual( texts( known.at( 'Shade' ) ), [], 'the group that has the number at rest gains nothing' );
	assert.match( known.notes, /Root\/6#5 "Size" shows "Paper", no choice the catalogue holds/ );
	const unknown = allClosed( drawn( {} ) );
	assert.equal( unknown.at( 'Size' ).attributes.showCounts, true );
	assert.deepEqual( [ 'Size', 'Shade' ].flatMap( ( l ) => texts( unknown.at( l ) ) ), [] );
	assert.match( unknown.notes, new RegExp( `the rail shows "Paper", "${ LINE }" once opened, in a group this inventory does not name` ) );
} );

test( 'MUST FAIL: an element a second state numbers differently is the same element, placed once', () => {
	const body = ( n, reveal ) => [ el( `Root/12#${ n }`, 'Root/6#3', 'button', 'Acme' ), el( `Root/12#${ n + 1 }`, 'Root/6#3', 'button', 'Bolt' ), el( `Root/13#${ n }`, 'Root/6#3', 'p', LINE ) ].map( ( e ) => ( { ...e, reveal } ) );
	assert.equal( texts( allClosed( [ ...body( 30, OPENED ), ...body( 50, { component: 'Root', keys: { all: true } } ) ] ).at( 'Brand' ) ).length, 1 );
} );

test( 'MUST FAIL: the children of an element only a state shows are that state\'s, never those of the element with its number at rest', () => {
	const other = { component: 'Root', keys: { open: { fit: true } } };
	const revealed = [ el( 'Root/14#0', 'Root/10#3', 'p', 'Ask' ), { ...el( 'Root/15#9', 'Root/14#0', 'b', 'us' ) }, { ...el( 'Root/15#8', 'Root/14#0', 'b', 'them' ), reveal: other } ].map( ( e ) => ( { reveal: OPENED, ...e } ) );
	const m = inventoryModel( { ...inv( [ ...SHOP, el( 'Root/14#0', 'Root/10#0', 'p', 'Dyes' ), el( 'Root/15#0', 'Root/14#0', 'b', 'fade' ) ] ), revealed } );
	assert.deepEqual( m.kids( m.revealed[ 0 ] ).map( ( e ) => e.words ), [ 'us' ] );
	assert.deepEqual( m.kids( m.byKey[ 'Root/14#0' ] ).map( ( e ) => e.words ), [ 'fade' ] );
} );

test( 'MUST FAIL: a line keeps its link and its bold words, as every text of the page does, and the link is no control the notes list', () => {
	const words = ( t ) => N( 'span', { words: t } );
	const shade = N( 'div', {}, [
		N( 'button', {}, [ words( 'Shade' ) ] ),
		N( 'div', {}, [ N( 'button', { words: 'Ink' } ), N( 'button', { words: 'Sand' } ), N( 'p', { words: 'See the for shades.', parts: [ 'See the ', 0, ' for ', 1, ' shades.' ] }, [ N( 'a', { words: 'shade card', attrs: { href: 'https://example.com/card' } } ), N( 'b', { words: 'true' } ) ] ) ] ),
	] );
	const b = build( N( 'section', {}, [ N( 'aside', {}, [ N( 'div', {}, [ shade, N( 'div', {}, [ N( 'button', {}, [ words( 'Fit' ) ] ) ] ) ] ) ] ), N( 'div' ) ] ) );
	const grid = b.inventory.elements.at( -1 ).key;
	b.inventory.elements.push( ...[ 0, 1, 2 ].flatMap( ( i ) => card( i, 200 ) ).map( ( e ) => ( 'Root/30#0' === e.parentKey ? { ...e, parentKey: grid } : e ) ) );
	const draft = draftRepo( b.html, 'class Component { renderVals() { return {}; } }' );
	const factRecord = { schema: '1', client: 'fixture-client', elements: b.recs, surfaces: {}, sources: { files: { 'Root.dc.html': draft.hash } } };
	const { skeleton, proposal } = proposeSkeleton( { inventory: b.inventory, facts: fixtureFacts( draft.repo ), surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', db, factRecord, openers: {}, carried: CARRIED(), commerce: SHOP_ROLE() } );
	const [ line ] = texts( find( skeleton, named( 'woocommerce/product-filter-attribute' ) ) );
	assert.match( line.attributes.text, /^See the <a href="https:\/\/example\.com\/card"[^>]*>shade card<\/a> for <strong>true<\/strong> shades\.$/ );
	assert.equal( JSON.stringify( skeleton ).includes( '"says"' ), false, 'the marker never reaches the tree' );
	assert.doesNotMatch( proposal.filterRail.notes.join( '\n' ), /shade card/ );
} );

test( 'MUST FAIL: a facet\'s attribute id comes from the site\'s record; a site without one is a problem, no site writes none', () => {
	const missing = run( SHOP, SHOP_ROLE(), CARRIED( { shade: 21 } ) );
	assert.deepEqual( missing.problems, [ 'Root/4#0: the filter for facet kind carries no attributeId: no attribute for kind', 'Root/4#0: the filter for facet fit carries no attributeId: no attribute for fit', 'Root/4#0: the filter for facet size carries no attributeId: no attribute for size' ] );
	const none = run( SHOP, SHOP_ROLE(), { logo: () => null, menu: () => null, attribute: () => null } );
	assert.deepEqual( none.problems, [] );
	assert.equal( JSON.stringify( none.skeleton ).includes( 'attributeId' ), false );
	assert.deepEqual( none.proposal.filterRail.attributeIds, {} );
} );

// The marker the width gate (lib/fill-width-gate.mjs) keys on and the site build writes to the theme: the rail's own drawer
// takes over below the theme's breakpoint option, so no hide flag is written on it (F-29).
const MARKER = { setting: 'sgs_shop_filter_drawer_breakpoint', scope: 'theme-mod' };
const marked = ( tree ) => {
	const out = [];
	const walk = ( list ) => ( list || [] ).forEach( ( n ) => ( undefined !== n.ownAlternativeBelow && out.push( n ), walk( n.innerBlocks ) ) );
	walk( tree );
	return out;
};
const attrHas = ( tree ) => JSON.stringify( tree ).match( /"attributes":\{[^}]*ownAlternativeBelow/ );

test( 'MUST FAIL: the placed rail node carries ownAlternativeBelow (the theme drawer breakpoint option), kept in the saved tree, never as a block attribute; no other node and no rail-less surface carries it', () => {
	const { skeleton } = run( SHOP, SHOP_ROLE() );
	const aside = find( skeleton, ( n ) => 'sgs-shop-filters' === n.attributes?.anchor );
	assert.deepEqual( aside.ownAlternativeBelow, MARKER, 'the rail node carries the marker' );
	assert.deepEqual( marked( skeleton ), [ aside ], 'no other node carries it' );
	assert.equal( aside.attributes.ownAlternativeBelow, undefined, 'the marker is no block attribute' );
	assert.equal( attrHas( skeleton ), null, 'no block attribute anywhere holds it' );
	const saved = JSON.parse( JSON.stringify( skeleton ) );
	assert.deepEqual( find( saved, ( n ) => 'sgs-shop-filters' === n.attributes?.anchor ).ownAlternativeBelow, MARKER, 'the saved skeleton keeps it' );
	assert.deepEqual( marked( cleanTree( saved ) ).map( ( n ) => n.ownAlternativeBelow ), [ MARKER ], 'the tree Fill writes keeps it' );
	// A shop with no rail, and another page role, carry none.
	assert.deepEqual( marked( run( SHOP, { role: 'shop', checkout: null } ).skeleton ), [] );
	assert.deepEqual( marked( run( SHOP, { ...SHOP_ROLE(), role: 'cart', checkout: 'Checkout.dc.html' } ).skeleton ), [] );
} );

test( 'categories the catalogue holds are a category filter; a group the catalogue holds nothing for is listed, not placed', () => {
	const els = SHOP.map( ( e ) => ( 'Root/6#3' === e.key ? { ...e, allText: 'Brand Gifts 4 Bundles 2' } : e ) );
	const cat = run( els, { ...SHOP_ROLE(), filters: { facets: FACETS, brands: [], categories: [ 'Gifts', 'Bundles' ] } } );
	assert.ok( find( cat.skeleton, ( n ) => 'product_cat' === n.attributes?.taxonomy ) );
	const none = run( els, { ...SHOP_ROLE(), filters: { facets: FACETS, brands: [], categories: [] } } );
	assert.ok( none.proposal.filterRail.notes.some( ( n ) => /Root\/6#3 "Brand" filters nothing the catalogue holds/.test( n ) ) );
	assert.equal( find( none.skeleton, named( 'woocommerce/product-filter-taxonomy' ) ), null );
	// One name the catalogue holds is a coincidence, not a list of them.
	const one = run( SHOP.map( ( e ) => ( 'Root/6#3' === e.key ? { ...e, allText: 'Brand Acme 4' } : e ) ), SHOP_ROLE() );
	assert.equal( find( one.skeleton, named( 'woocommerce/product-filter-taxonomy' ) ), null );
} );

test( 'no rail without the structure: no catalogue, no placeable facet, another page role, labels only in the listing, or labels in two branches', () => {
	const absent = ( r ) => assert.equal( find( r.skeleton, named( 'woocommerce/product-filters' ) ), null );
	const plain = run( SHOP, { role: 'shop', checkout: null } );
	absent( plain );
	assert.equal( plain.proposal.filterRail, undefined );
	absent( run( SHOP, SHOP_ROLE( FACETS.filter( ( f ) => 'boolean' === f.kind || 'theme' === f.slug ) ) ) );
	absent( run( SHOP, { ...SHOP_ROLE(), role: 'cart', checkout: 'Checkout.dc.html' } ) );
	absent( run( SHOP, null ) );
	// Only the cards carry the word: the listing's own text is never a filter label.
	absent( run( SHOP.filter( ( e ) => ! e.key.startsWith( 'Root/' ) || ! /^Root\/(4|5|6|7|8|10|11|12|13|20|21)#/.test( e.key ) ), SHOP_ROLE() ) );
	// The Kind label moved out of the rail, beside the heading: the labels sit in two branches.
	const split = SHOP.map( ( e ) => ( 'Root/8#1' === e.key ? { ...e, parentKey: 'Root/1#0', depth: 1 } : e ) );
	const r = run( split, SHOP_ROLE() );
	absent( r );
	assert.match( r.proposal.filterRail.note, /sit in 2 branches beside the product listing/ );
} );

test( 'facet groups under different parents place the facet groups alone, in the draft\'s order', () => {
	// The Kind and Fit groups sit in a wrapper of their own: the rail has no one list of groups to read the others from.
	const nested = [ ...SHOP.map( ( e ) => ( [ 'Root/6#1', 'Root/6#4' ].includes( e.key ) ? { ...e, parentKey: 'Root/24#0' } : e ) ), el( 'Root/24#0', 'Root/5#0', 'div', '', { depth: 4 } ) ];
	// The catalogue lists the facets in another order than the draft shows them.
	const { skeleton } = run( nested, SHOP_ROLE( [ ...FACETS ].reverse() ) );
	assert.deepEqual( groupsOf( find( skeleton, named( 'woocommerce/product-filters' ) ) ), [ 'h:Shade', 'attribute#21', 'h:Kind', 'attribute#22', 'h:Fit', 'attribute#23', 'h:Size', 'attribute#24' ] );
} );

test( 'a facet label shown twice places no group for it and says so; the rest of the rail stands', () => {
	const twice = [ ...SHOP, el( 'Root/25#0', 'Root/5#0', 'span', 'Kind', { depth: 4 } ) ];
	const { skeleton, proposal } = run( twice, SHOP_ROLE() );
	assert.ok( proposal.filterRail.notes.some( ( n ) => /"Kind" is labelled 2 times/.test( n ) ) );
	const pf = find( skeleton, named( 'woocommerce/product-filters' ) );
	assert.ok( ! groupsOf( pf ).includes( 'h:Kind' ) );
	assert.ok( groupsOf( pf ).includes( 'h:Shade' ) );
} );

test( 'MUST FAIL: commerceOf gives the shop the catalogue\'s facets, brands and categories (dropped products left out); other roles none', () => {
	const catalogue = { facets: FACETS, dropped: [ 'b' ], products: [ { draftId: 'a', brand: 'Acme', categories: [ 'Gifts' ] }, { draftId: 'b', brand: 'Gone', categories: [ 'Old' ] }, { draftId: 'c', brand: 'Acme', categories: [] } ] };
	assert.deepEqual( commerceOf( { target: { template: 'archive-product' } }, [], catalogue ).filters, { facets: FACETS, brands: [ 'Acme' ], categories: [ 'Gifts' ] } );
	assert.equal( commerceOf( { target: { template: 'cart' } }, [], catalogue ).filters, undefined );
	assert.equal( commerceOf( { target: { template: 'archive-product' } }, [] ).filters, undefined );
} );

test( 'MUST FAIL: the carried attribute id is the site\'s catalogue.json record, else the record of the site a mirror copies', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-rail-' ) );
	const build = path.join( repo, 'sites', 'demo', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	fs.writeFileSync( path.join( build, 'catalogue.json' ), JSON.stringify( { sites: { 'site-a': { attributes: { shade: 21, bad: -3 } }, 'eye-care-clone-test': { attributes: { shade: 31 } }, 'local-eye-care': { attributes: {} } } } ) );
	const c = carriedIds( { repo, client: 'demo', site: 'site-a' } );
	assert.deepEqual( c.attribute( 'shade' ), { id: 21 } );
	assert.match( c.attribute( 'kind' ).reason, /records no attribute for kind on site-a/ );
	assert.match( c.attribute( 'bad' ).reason, /records no attribute for bad/ );
	assert.match( carriedIds( { repo, client: 'demo', site: 'site-b' } ).attribute( 'shade' ).reason, /records no attributes for site-b/ );
	assert.equal( carriedIds( { repo, client: 'demo', site: null } ).attribute( 'shade' ), null );
	// A mirror (calibration-targets.json mirrorOf) whose own record lacks the facet reads the test site it copies.
	assert.match( carriedIds( { repo, client: 'demo', site: 'local-mamas' } ).attribute( 'shade' ).reason, /records no attributes for local-mamas or mamas-test/ );
	assert.deepEqual( carriedIds( { repo, client: 'demo', site: 'local-eye-care' } ).attribute( 'shade' ), { id: 31 } );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'MUST FAIL: an axis facet filter carries the attribute id the catalogue step recorded for the axis; a boolean facet is still no filter', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-rail-axis-' ) );
	const build = path.join( repo, 'sites', 'demo', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	// The catalogue step records an id for each written facet and for each variation axis a facet names (here size, the axis).
	fs.writeFileSync( path.join( build, 'catalogue.json' ), JSON.stringify( { sites: { 'site-a': { attributes: { shade: 21, kind: 22, fit: 23, size: 77 } } } } ) );
	const carried = { ...CARRIED(), ...carriedIds( { repo, client: 'demo', site: 'site-a' } ) };
	const { skeleton, proposal, problems } = run( SHOP, SHOP_ROLE(), carried );
	assert.deepEqual( problems, [] );
	const pf = find( skeleton, named( 'woocommerce/product-filters' ) );
	assert.deepEqual( groupsOf( pf ).slice( -2 ), [ 'h:Size', 'attribute#77' ], 'the axis group is a filter carrying the recorded id' );
	assert.equal( proposal.filterRail.attributeIds.size, 77 );
	// The on-off facet is the theme's toggle: no heading, no filter and no id for it.
	assert.ok( ! groupsOf( pf ).includes( 'h:Lined' ) );
	assert.equal( 'lined' in proposal.filterRail.attributeIds, false );
	// An axis the catalogue step has recorded no id for is a problem like any facet's, never a filter without an id.
	const lacking = run( SHOP, SHOP_ROLE(), CARRIED( { shade: 21, kind: 22, fit: 23 } ) );
	assert.deepEqual( lacking.problems, [ 'Root/4#0: the filter for facet size carries no attributeId: no attribute for size' ] );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'the rule data is checked: a filter rail block or setting the framework lacks is refused', () => {
	assert.deepEqual( decisionsProblems( facts() ), [] );
	const f = facts();
	const bad = { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, filterRail: { ...f.decisions.rules.filterRail, heading: { ...f.decisions.rules.filterRail.heading, attributes: { level: 'h3', nope: 1 } }, groups: { ...f.decisions.rules.filterRail.groups, price: {} } } } } };
	const problems = decisionsProblems( bad );
	assert.ok( problems.includes( 'rules.filterRail writes nope on sgs/heading, a setting it does not have' ) );
	assert.ok( problems.includes( 'rules.filterRail.groups.price must name its block' ) );
	const MSG = 'rules.filterRail.ownAlternativeBelow must name an sgs_ theme option (setting) with scope theme-mod';
	const withMarker = ( mark ) => decisionsProblems( { ...f, decisions: { ...f.decisions, rules: { ...f.decisions.rules, filterRail: { ...f.decisions.rules.filterRail, ownAlternativeBelow: mark } } } } );
	assert.ok( withMarker( { setting: 'drawer_breakpoint', scope: 'theme-mod' } ).includes( MSG ), 'a setting that is no sgs_ option is refused' );
	assert.ok( withMarker( { setting: 'sgs_shop_filter_drawer_breakpoint', scope: 'attribute' } ).includes( MSG ), 'a scope other than theme-mod is refused' );
	assert.ok( ! problems.includes( MSG ), 'the shipped marker is sound' );
} );

test( 'MUST FAIL: the committed Eye Care shop inventory places its rail: eight facet groups and the price and brand groups, in the draft\'s order', () => {
	const build = path.join( REPO, 'sites', 'eye-care-ward-end', 'build' );
	const inventory = JSON.parse( fs.readFileSync( path.join( build, 'skeleton', 'shop.inventory.json' ), 'utf8' ) );
	const catalogue = JSON.parse( fs.readFileSync( path.join( build, 'catalogue.json' ), 'utf8' ) );
	const ids = Object.fromEntries( catalogue.facets.map( ( f, i ) => [ f.slug, 100 + i ] ) );
	const commerce = commerceOf( { target: { template: 'archive-product' } }, [], catalogue );
	const { skeleton, problems } = proposeSkeleton( { inventory, facts: facts(), surface: 'page-shop', commerce, carried: CARRIED( ids ), db } );
	assert.deepEqual( problems, [] );
	const pf = find( skeleton, named( 'woocommerce/product-filters' ) );
	const heads = pf.innerBlocks.filter( ( n ) => 'sgs/heading' === n.name ).map( ( n ) => n.attributes.content );
	assert.deepEqual( heads, [ 'Gender', 'Size', 'Colour', 'Price', 'Brand', 'Style', 'Material', 'Frame type', 'Hinge', 'Nose pads' ] );
	const attrs = pf.innerBlocks.filter( named( 'woocommerce/product-filter-attribute' ) ).map( ( n ) => n.attributes.attributeId );
	assert.deepEqual( attrs, [ 'gender', 'size-filter', 'colour', 'style', 'material', 'frame-type', 'hinge', 'nose-pads' ].map( ( s ) => ids[ s ] ) );
	assert.equal( find( skeleton, ( n ) => 'sgs-shop-filters' === n.attributes?.anchor ).name, 'sgs/container' );
	assert.deepEqual( marked( skeleton ), [ find( skeleton, ( n ) => 'sgs-shop-filters' === n.attributes?.anchor ) ], 'the rail alone carries the drawer breakpoint marker' );
	assert.deepEqual( marked( skeleton )[ 0 ].ownAlternativeBelow, MARKER );
} );
