// The shop layout container of a cloned shop template (Spec 48 FR-48-61, lib/site-build-shop-layout.mjs): the filter column and the product
// list sit in a container of their own carrying the plugin's layout class, inside the draft's wrapper, so the theme's two columns, the
// column's width and gap and the Filter button all have their place; each card holds its ground and corners as its own settings. Tests marked MUST FAIL fail without the code they name. Synthetic trees and a synthetic draft; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { railPass } from '../lib/skeleton-filter-rail.mjs';
import { findBlock, findBlocks, holdsShopPanel, placeFilterToggle, SHOP_COPY } from '../lib/site-build-shop-blocks.mjs';
import { cardDefaults, placeShopLayout } from '../lib/site-build-shop-layout.mjs';
import { planShopBlocks } from '../lib/site-build-shop-options.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const LAYOUT = SHOP_COPY.layout_class;
const node = ( name, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks } );
const box = ( className, attributes, innerBlocks ) => node( 'sgs/container', { className, ...attributes }, innerBlocks );
const rail = () => box( 'sgs-shop-filters ref-rail', {}, [ node( 'woocommerce/product-filters' ) ] );
const listing = ( card = {} ) => node( 'woocommerce/product-collection', {}, [ node( 'woocommerce/product-template', {}, [ node( 'sgs/product-card', { className: 'cr-ref-x-9', ...card } ) ] ) ] );
const column = ( card ) => box( 'ref-column', {}, [ listing( card ), node( 'sgs/text' ) ] );
const GRID = { layout: 'grid', gridTemplateColumns: { tablet: '1fr', desktop: '250px minmax(0px, 1fr)' }, gap: { desktop: '32px' }, alignItems: { desktop: 'start' } };
const names = ( list ) => list.map( ( n ) => n.attributes.className || n.name );

test( 'MUST FAIL: the column and the list go in a container of their own with the layout class and no band; the draft\'s wrapper keeps its box and hands over what lays children out', () => {
	const tree = [ box( 'main', {}, [ node( 'sgs/heading' ), box( 'ref-wrap', { ...GRID, padding: { desktop: { top: '28px' } }, maxWidth: { desktop: '1200px' } }, [ rail(), column() ] ) ] ) ];
	assert.deepEqual( placeShopLayout( tree ), { placed: true, notes: [] } );
	const wrap = tree[ 0 ].innerBlocks[ 1 ];
	assert.deepEqual( wrap.attributes, { className: 'ref-wrap', padding: { desktop: { top: '0px' } }, maxWidth: { desktop: '1200px' } }, 'a wrapper with a width prints a content band, so it never carries the class; its emptied top space stays an explicit zero, or the site\'s section padding would fill it' );
	assert.equal( wrap.innerBlocks.length, 1 );
	assert.deepEqual( wrap.innerBlocks[ 0 ].attributes, { tagName: 'div', className: LAYOUT, contentWidth: { desktop: 'full' }, ...GRID, margin: { desktop: { top: '28px' } } }, 'the wrapper\'s top space is the layout\'s margin, so a chips row put ahead of the layout sits above it' );
	assert.deepEqual( names( wrap.innerBlocks[ 0 ].innerBlocks ), [ 'sgs-shop-filters ref-rail', 'ref-column' ], 'the list stays in its column' );
	// Placed once: a tree that holds the layout is left as it is.
	const before = structuredClone( tree );
	assert.deepEqual( placeShopLayout( tree ), { placed: false, notes: [] } );
	assert.deepEqual( tree, before );
	// The theme's own template has the same shape: the layout, with no band, holds the column and the list.
	const theme = fs.readFileSync( path.join( REPO, 'theme', 'sgs-theme', 'templates', 'archive-product.html' ), 'utf8' );
	const open = JSON.parse( new RegExp( `<!-- wp:sgs/container (\\{[^\\n]*"${ LAYOUT }"[^\\n]*\\}) -->` ).exec( theme )[ 1 ] );
	assert.deepEqual( open.contentWidth, { desktop: 'full' } );
	assert.equal( open.padding, undefined );
} );

test( 'the top space moves only from a plain wrapper of the two alone, one device at a time, and leaves the other sides', () => {
	const padding = { desktop: { top: '28px', left: '20px' }, mobile: { top: '18px' } };
	const moved = [ box( 'ref-wrap', { padding: structuredClone( padding ) }, [ rail(), listing() ] ) ];
	placeShopLayout( moved );
	assert.deepEqual( moved[ 0 ].attributes.padding, { desktop: { top: '0px', left: '20px' }, mobile: { top: '0px' } } );
	assert.deepEqual( moved[ 0 ].innerBlocks[ 0 ].attributes.margin, { desktop: { top: '28px' }, mobile: { top: '18px' } } );
	for ( const [ extra, more ] of [ [ { backgroundColour: 'surface' }, [] ], [ {}, [ node( 'sgs/heading' ) ] ] ] ) {
		const kept = [ box( 'ref-wrap', { padding: structuredClone( padding ), ...extra }, [ ...more, rail(), listing() ] ) ];
		placeShopLayout( kept );
		assert.deepEqual( kept[ 0 ].attributes.padding, padding );
		assert.equal( kept[ 0 ].innerBlocks.at( -1 ).attributes.margin, undefined );
	}
} );

test( 'MUST FAIL: a wrapper holding more than the two stacks the rest above the layout; a column and a list at the top of the tree are wrapped there', () => {
	const tree = [ box( 'ref-wrap', { ...GRID }, [ node( 'sgs/heading' ), rail(), listing(), node( 'sgs/text' ) ] ) ];
	assert.equal( placeShopLayout( tree ).placed, true );
	assert.deepEqual( names( tree[ 0 ].innerBlocks ), [ 'sgs/heading', LAYOUT, 'sgs/text' ] );
	assert.deepEqual( tree[ 0 ].attributes, { className: 'ref-wrap', gap: { desktop: '32px' }, layout: 'stack' } );
	assert.deepEqual( tree[ 0 ].innerBlocks[ 1 ].attributes.gap, { desktop: '32px' } );
	const top = [ node( 'core/template-part' ), rail(), listing() ];
	assert.equal( placeShopLayout( top ).placed, true );
	assert.deepEqual( names( top ), [ 'core/template-part', LAYOUT ] );
} );

test( 'MUST FAIL: a column width that is no single length is not handed over: the layout keeps the theme\'s own width and says so', () => {
	for ( const [ template, kept ] of [ [ '1fr 3fr', false ], [ 'minmax(220px, 280px) 1fr', false ], [ '22.5% 1fr', true ], [ '16rem 1fr', true ] ] ) {
		const tree = [ box( 'ref-wrap', { layout: 'grid', gridTemplateColumns: { desktop: template } }, [ rail(), listing() ] ) ];
		const got = placeShopLayout( tree );
		assert.equal( Boolean( tree[ 0 ].innerBlocks[ 0 ].attributes.gridTemplateColumns ), kept, template );
		assert.equal( tree[ 0 ].attributes.gridTemplateColumns, undefined );
		assert.equal( got.notes.length, kept ? 0 : 1 );
		kept || assert.match( got.notes[ 0 ], /keeps the theme's own column width/ );
	}
} );

test( 'MUST FAIL: a tree with no filter column is unchanged and says nothing; a shape the theme\'s two columns would not draw is unchanged and says why', () => {
	const same = ( tree, why ) => {
		const before = structuredClone( tree );
		const got = placeShopLayout( tree );
		assert.equal( got.placed, false );
		assert.deepEqual( tree, before );
		why ? assert.match( got.notes[ 0 ], why ) : assert.deepEqual( got.notes, [] );
	};
	same( [ box( 'ref-wrap', { ...GRID }, [ box( 'other', {}, [] ), listing() ] ) ] );
	same( [ box( 'ref-wrap', { ...GRID }, [ listing(), rail() ] ) ], /does not come straight after the filter column/ );
	same( [ box( 'ref-wrap', { ...GRID }, [ rail(), node( 'sgs/text' ), listing() ] ) ], /does not come straight after the filter column/ );
	same( [ node( 'sgs/hero', {}, [ rail(), listing() ] ) ], /is sgs\/hero, not sgs\/container/ );
	same( [ rail() ], /no woocommerce\/product-collection/ );
	same( [ box( 'sgs-shop-filters', {}, [ listing() ] ) ], /one inside the other/ );
} );

test( 'MUST FAIL: each card in a placed layout holds its ground and corners as its own settings: what it has stays, a blank one is the block\'s default, and no Custom CSS is written', () => {
	const own = cardDefaults();
	const all = ( v ) => ( { topLeft: v, topRight: v, bottomRight: v, bottomLeft: v } );
	const cardOf = ( card ) => {
		const tree = [ box( 'ref-wrap', {}, [ rail(), listing( card ) ] ) ];
		placeShopLayout( tree );
		const { className, ...attributes } = findBlock( tree, 'sgs/product-card' ).attributes;
		return attributes;
	};
	assert.deepEqual( cardOf( {} ), { backgroundColour: own.ground, borderRadius: { desktop: all( own.corners ) } } );
	const held = { backgroundColour: 'surface', borderRadius: { desktop: all( '0px' ), mobile: { topLeft: '4px' } }, sgsCustomCss: '& { color: red; }' };
	assert.deepEqual( cardOf( structuredClone( held ) ), held );
	assert.deepEqual( cardOf( { borderRadius: { desktop: { topLeft: '2px', topRight: '' } } } ).borderRadius.desktop, { ...all( own.corners ), topLeft: '2px' } );
	assert.equal( cardOf( { backgroundColourGradient: 'linear-gradient(red, blue)' } ).backgroundColour, undefined );
	const types = JSON.parse( fs.readFileSync( path.join( REPO, 'plugins', 'sgs-blocks', 'src', 'blocks', 'product-card', 'block.json' ), 'utf8' ) ).attributes;
	assert.deepEqual( [ types.backgroundColour.type, types.borderRadius.type ], [ 'string', 'object' ] );
	assert.doesNotMatch( own.ground, /var\(/, 'a colour the Background control shows' );
	assert.deepEqual( cardDefaults( '.x { border-radius: 1px; }\n.product-card {\n\t/* border-radius: 9px; */\n\tbackground-color: var(--a, pink);\n\tborder-radius: 3px;\n}\n' ), { ground: 'pink', corners: '3px' } );
	assert.throws( () => cardDefaults( '.product-card {\n\tcolor: red;\n}' ), /states no background-color/ );
} );

test( 'MUST FAIL: a Filter button of the toolbar sits just ahead of the sort menu, where the theme would otherwise print a second one; with no sort menu it keeps its row', () => {
	const sort = node( 'woocommerce/catalog-sorting' );
	const tree = () => [ box( 'bar', {}, [ node( 'woocommerce/product-results-count' ), structuredClone( sort ) ] ), box( 'ref-wrap', {}, [ rail(), listing() ] ) ];
	const toolbar = tree();
	placeShopLayout( toolbar );
	assert.equal( placeFilterToggle( toolbar, 'Refine', 'toolbar' ).placed, true );
	assert.deepEqual( names( toolbar[ 0 ].innerBlocks ), [ 'woocommerce/product-results-count', 'sgs-shop-filters__toggle sgs-shop-filters__toggle--toolbar', 'woocommerce/catalog-sorting' ] );
	assert.equal( findBlocks( toolbar, 'sgs/button' ).length, 1 );
	const row = tree();
	placeShopLayout( row );
	placeFilterToggle( row, 'Refine', 'row' );
	assert.deepEqual( names( row[ 1 ].innerBlocks ), [ 'sgs-shop-filters__toggle', LAYOUT ] );
	const none = tree().slice( 1 );
	placeShopLayout( none );
	placeFilterToggle( none, 'Refine', 'toolbar' );
	assert.deepEqual( names( none[ 0 ].innerBlocks ), [ 'sgs-shop-filters__toggle', LAYOUT ] );
	// The theme's side of it: a sort menu rendered before any Filter button prints one, and an sgs/button carrying the class counts as printed.
	const php = fs.readFileSync( path.join( REPO, 'theme', 'sgs-theme', 'inc', 'shop-filters-first-paint.php' ), 'utf8' );
	assert.match( php, /function place_shop_filters_toggle_in_toolbar[\s\S]*?shop_filters_toggle_printed\(\)[\s\S]*?return shop_filters_toggle_markup\( true \)/ );
	assert.match( php, /function adopt_shop_filters_toggle_block[\s\S]*?shop_filters_toggle_printed\( true \)/ );
} );

test( 'MUST FAIL: a shop template holding the filter column takes the shop blocks, whichever of the shop\'s templates it is; one without it does not', () => {
	const tree = [ box( 'ref-wrap', {}, [ rail(), listing() ] ) ];
	assert.deepEqual( [ 'archive-product', 'product-search-results', 'taxonomy-product_cat', 'page', 'product-search-results-x' ].map( ( s ) => holdsShopPanel( s, tree ) ), [ true, true, true, false, false ] );
	assert.equal( holdsShopPanel( 'product-search-results', [ listing() ] ), false );
} );

// ── From the draft to the template: a made-up shop, proposed, its filter rail placed, then the site build's shop step. ──
const WIDTHS = [ 375, 768, 1440 ];
const at = ( wide, narrow = wide ) => ( { 375: narrow, 768: narrow, 1440: wide } );
const b = ( x, y, w, h ) => ( { x, y, w, h } );
const el = ( key, parentKey, tag, words, boxes, x = {} ) => {
	const tpl = Number( /\/(\d+)#/.exec( key )[ 1 ] );
	const own = x.click ? ` sc-camel-on-click="{{ ${ x.click } }}"` : '';
	return { key, parentKey, depth: x.depth ?? 1, tag, template: x.template || 'Root', tpl, attrs: {}, words, allText: x.all ?? words, membership: [ ...( x.loop ? [ { kind: 'sc-for', list: '{{ items }}', as: 'it', tpl: String( x.loop ) } ] : [] ), ...( x.template ? [ { kind: 'inside-import', template: x.template } ] : [] ) ], srcTag: tag, srcOwnText: words, snippet: `<${ tag }${ own } data-dc-tpl="${ tpl }">${ words }</${ tag }>`, box: boxes, visible: Object.fromEntries( WIDTHS.map( ( w ) => [ w, Boolean( boxes[ w ] ) ] ) ), display: x.display || 'block', flexDirection: 'row', screenshots: {} };
};
const FACET = ( slug, label ) => ( { field: slug, key: slug, label, slug, kind: 'value', terms: [ { name: label, swatch: null } ], wildcard: null, toggleLabel: null, axis: false, files: [ 'Store.dc.html' ] } );
const DRAFT = ( { railBox = b( 0, 200, 250, 600 ), listBox = b( 282, 200, 900, 800 ) } = {} ) => {
	const group = ( i, label ) => [
		el( `Root/6#${ i }`, 'Root/4#0', 'div', '', at( railBox, null ), { depth: 3, loop: 6, all: label } ),
		el( `Root/7#${ i }`, `Root/6#${ i }`, 'span', label, at( railBox, null ), { depth: 4, loop: 6 } ),
	];
	const card = ( i ) => [
		el( `Root/31#${ i }`, 'Root/30#0', 'div', '', at( b( listBox.x + ( i % 3 ) * 300, 200 + 400 * Math.floor( i / 3 ), 280, 380 ), b( ( i % 2 ) * 170, 300 + 300 * Math.floor( i / 2 ), 160, 280 ) ), { depth: 4, loop: 31, all: `Cap ${ i } £12.00` } ),
		el( `Root>Card@31#${ i }/2#0`, `Root/31#${ i }`, 'div', '£12.00', at( b( 0, 0, 100, 20 ) ), { depth: 5, template: 'Card' } ),
	];
	return [
		el( 'Root/1#0', null, 'div', '', at( b( 0, 0, 1182, 1000 ) ), { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'h1', 'Shop', at( b( 0, 0, 1182, 60 ) ) ),
		el( 'Root/9#0', 'Root/1#0', 'button', 'Refine', at( null, b( 0, 100, 90, 44 ) ), { click: 'flipRail' } ),
		el( 'Root/3#0', 'Root/1#0', 'div', '', at( b( 0, 200, 1182, 800 ) ), { display: 'grid' } ),
		el( 'Root/4#0', 'Root/3#0', 'aside', '', at( railBox, null ), { depth: 2 } ),
		...group( 0, 'Shade' ), ...group( 1, 'Kind' ),
		el( 'Root/29#0', 'Root/3#0', 'div', '', at( listBox, b( 0, 300, 335, 900 ) ), { depth: 2 } ),
		el( 'Root/30#0', 'Root/29#0', 'div', '', at( listBox, b( 0, 300, 335, 900 ) ), { depth: 3, display: 'grid' } ),
		...[ 0, 1, 2, 3 ].flatMap( card ),
		el( 'Root/40#0', 'Root/29#0', 'p', 'Every cap is made to order.', at( b( listBox.x, 1000, 900, 20 ), b( 0, 1200, 335, 20 ) ), { depth: 3 } ),
	];
};
// `filled`: the settings Fill writes on the draft's wrapper (its tracks and gap), which the layout container takes over.
const build = ( over = {}, facets = [ FACET( 'shade', 'Shade' ), FACET( 'kind', 'Kind' ) ], filled = {} ) => {
	const db = openDb();
	const inventory = { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements: DRAFT( over ), revealed: [ el( 'Root/50#0', 'Root/4#0', 'button', 'Close', at( null, b( 0, 0, 44, 44 ) ), { depth: 3, click: 'flipRail' } ) ] };
	const made = proposeSkeleton( { inventory, facts: loadFacts( { db, client: 'acme', repo: REPO, siteName: 'Acme' } ), surface: 'test', commerce: { role: 'shop', checkout: null, filters: { facets, brands: [], categories: [] } }, carried: { logo: () => null, menu: () => null, attribute: () => null }, db } );
	const railed = railPass( { inventory, proposal: made.proposal, skeleton: made.skeleton } );
	findBlocks( railed.skeleton, 'sgs/container' ).filter( ( n ) => 'Root/3#0' === n.draftRef?.tpl ).forEach( ( n ) => Object.assign( n.attributes, filled ) );
	const proposal = { ...made.proposal, ...railed.proposal };
	return { skeleton: railed.skeleton, proposal, plan: planShopBlocks( { inventory, proposal, tree: railed.skeleton, source: null, catalogue: null, productFields: null }, railed.skeleton ) };
};

test( 'MUST FAIL: end to end, a proposed shop with a filter rail gets the layout around the rail and the list, the one Filter button ahead of it, and the column\'s width and gap on it', () => {
	const { skeleton, proposal, plan } = build( {}, undefined, { gridTemplateColumns: { desktop: '250px 1fr' }, gap: { desktop: '32px' } } );
	assert.equal( proposal.filterRail.toggle, 'Root/9#0', 'the draft\'s own button left the skeleton' );
	assert.equal( findBlocks( skeleton, 'sgs/button' ).some( ( n ) => 'Root/9#0' === n.draftRef?.tpl ), false );
	const layout = findBlock( plan.tree, 'sgs/container', LAYOUT );
	assert.ok( layout, plan.notes.join( '\n' ) );
	assert.deepEqual( layout.innerBlocks.map( ( n ) => n.draftRef.tpl ), [ 'Root/4#0', 'Root/29#0' ] );
	assert.ok( findBlock( [ layout.innerBlocks[ 1 ] ], 'woocommerce/product-collection' ) );
	assert.deepEqual( [ layout.attributes.gridTemplateColumns, layout.attributes.gap ], [ { desktop: '250px 1fr' }, { desktop: '32px' } ] );
	const wrapper = findBlocks( plan.tree, 'sgs/container' ).find( ( n ) => ( n.innerBlocks || [] ).includes( layout ) );
	assert.deepEqual( wrapper.innerBlocks.map( ( n ) => n.attributes.className ), [ SHOP_COPY.button.class, LAYOUT ] );
	assert.equal( wrapper.innerBlocks[ 0 ].attributes.label, 'Refine' );
	assert.equal( findBlocks( plan.tree, 'sgs/button', SHOP_COPY.button.class ).length, 1 );
	assert.equal( findBlocks( skeleton, 'sgs/container', LAYOUT ).length, 0, 'the proposed tree is not changed' );
	// The column's width and gap are the wrapper's own settings, written by Fill: where Fill wrote none, the layout takes none (no measured value is invented, R251).
	const bare = build().plan;
	const bareLayout = findBlock( bare.tree, 'sgs/container', LAYOUT );
	assert.ok( bareLayout );
	assert.deepEqual( [ bareLayout.attributes.gridTemplateColumns, bareLayout.attributes.gap ], [ undefined, undefined ] );
} );

test( 'MUST FAIL: end to end, a shop with no placed rail, a rail drawn above the list and a rail drawn to its right get no layout', () => {
	const none = build( {}, [] );
	assert.equal( none.proposal.filterRail, undefined );
	const above = build( { railBox: b( 0, 100, 1182, 80 ), listBox: b( 0, 200, 1182, 800 ) } );
	const right = build( { railBox: b( 932, 200, 250, 600 ), listBox: b( 0, 200, 900, 800 ) } );
	assert.deepEqual( [ above, right ].map( ( r ) => r.proposal.filterRail.key ), [ 'Root/4#0', 'Root/4#0' ] );
	for ( const r of [ none, above, right ] ) {
		assert.equal( findBlock( r.plan.tree, 'sgs/container', LAYOUT ), null );
		assert.equal( findBlock( r.plan.tree, 'sgs/button', SHOP_COPY.button.class ), null );
		assert.equal( findBlocks( r.plan.tree, 'sgs/product-card' ).some( ( c ) => c.attributes.backgroundColour || c.attributes.borderRadius ), false );
	}
} );
