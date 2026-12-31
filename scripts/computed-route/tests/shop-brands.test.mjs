// A shop draft's brands are WooCommerce brands with pages of their own (Spec 48 FR-48-92, FR-48-6 "Links"):
//   - the catalogue lists every brand of the draft's own brand list, with or without a product (lib/catalogue-brands.mjs);
//   - a link that filters by one brand and nothing else is that brand's page (lib/draft-link.mjs), WordPress's recorded link;
//   - the shop template says the draft's words where its list is empty, a brand's page included (lib/draft-shop-empty.mjs).
// The catalogue step's own write of the terms: tests/site-build-catalogue-brands-php.test.mjs.
// Real inputs: the tracked Eye Care and Mama's handoffs; an invented draft of another shape beside them.
// Run: SGS_NO_SITE=1 node --test tests/shop-brands.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readCatalogue } from '../lib/catalogue-read.mjs';
import { brandPage, draftLinksFor, resolveDraftLink } from '../lib/draft-link.mjs';
import { shopQuery } from '../lib/draft-shop-query.mjs';
import { emptyStateOf, fillShopEmpty, emptyLookLeft } from '../lib/draft-shop-empty.mjs';
import { planShopBlocks, readShopArtefacts } from '../lib/site-build-shop-options.mjs';
import { findBlocks } from '../lib/site-build-shop-blocks.mjs';
import { REPO } from './fixtures/skeleton-widgets/build.mjs';

const folderOf = ( client ) => path.join( REPO, 'sites', client, 'handoff' );
const rowsOf = ( client ) => {
	const map = JSON.parse( fs.readFileSync( path.join( REPO, 'sites', client, 'build', 'page-map.json' ), 'utf8' ) );
	return map.rows || map;
};

// An invented shop of another shape: one maker chosen at a time, the makers a list of objects with their words and logo.
const invented = () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'shop-brands-' ) );
	const dir = path.join( repo, 'sites', 'demo', 'handoff' );
	fs.mkdirSync( path.join( dir, 'art' ), { recursive: true } );
	for ( const f of [ 'oak.svg', 'quiet.svg', 'mug.svg' ] ) {
		fs.writeFileSync( path.join( dir, 'art', f ), '<svg xmlns="http://www.w3.org/2000/svg"/>' );
	}
	fs.writeFileSync( path.join( dir, 'Store.dc.html' ), `<!doctype html><html><body><x-dc>
<sc-if value="{{ isShop }}"><main><h1>{{ title }}</h1>
  <sc-for list="{{ makers }}" as="m"><button onClick="{{ m.pick }}"><img src="{{ m.logo }}">{{ m.name }}<span>{{ m.story }}</span></button></sc-for>
  <sc-if value="{{ nothing }}"><div><h3>Bare shelves.</h3><p>Nothing from this maker yet.</p><a href="#" onClick="{{ reset }}">See everything</a></div></sc-if>
  <sc-for list="{{ shown }}" as="p"><a href="#" onClick="{{ p.open }}">{{ p.name }} {{ p.priceLabel }}</a></sc-for>
</main></sc-if>
<sc-if value="{{ isProduct }}"><main><h1>{{ cur.name }}</h1><p>{{ cur.brand }}</p><button onClick="{{ add }}">Add</button></main></sc-if>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
  static MAKERS = [
    { name: 'Tin & Oak', story: 'Turned and finished by hand in a two-room workshop.', logo: 'art/oak.svg' },
    { name: 'Quiet Co', story: 'Stoneware fired slowly, a few dozen pieces at a time.', logo: 'art/quiet.svg' },
    { name: 'Northfold', story: 'Wool goods from a mill that has run for ninety years.', logo: 'art/quiet.svg' }
  ];
  static GOODS = [
    { id: 1, name: 'Ash Bowl', brand: 'Tin & Oak', price: 30, art: 'art/mug.svg' },
    { id: 2, name: 'Fog Mug', brand: 'Quiet Co', price: 18, art: 'art/mug.svg' }
  ];
  state = { page: 'shop', curId: 1, maker: 'All', bag: [] };
  gbp(n) { return '£' + n.toFixed(2); }
  go(page, extra) { this.setState(Object.assign({ page }, extra || {})); }
  renderVals() {
    const S = this.state, C = Component;
    const goods = C.GOODS.map(p => Object.assign({}, p, { priceLabel: this.gbp(p.price), open: () => this.go('product', { curId: p.id }) }));
    const shown = goods.filter(p => (S.maker === 'All' || p.brand === S.maker));
    const cur = goods.find(p => p.id === S.curId) || goods[0];
    return {
      isShop: S.page === 'shop', isProduct: S.page === 'product', shown, cur,
      title: S.maker === 'All' ? 'Everything' : S.maker,
      nothing: !shown.length, reset: () => this.setState({ maker: 'All' }),
      makers: C.MAKERS.map(m => ({ name: m.name, logo: m.logo, story: m.story, pick: () => this.go('shop', { maker: m.name }) })),
      add: () => this.setState({ bag: S.bag.concat(cur.id) })
    };
  }
}
</script></body></html>` );
	return { repo, dir };
};
const ROWS = [ { route: 'Store.dc.html', slug: 'shop', postType: 'shop', collection: 'live' }, { route: 'Item.dc.html', slug: 'product', postType: 'product', collection: 'live', template: 'single-product' } ];

test( 'MUST FAIL: the Eye Care catalogue lists all 40 brands of the draft, those with no product included, and no count, logo or words', () => {
	const { catalogue } = readCatalogue( { repo: REPO, client: 'eye-care-ward-end', rows: rowsOf( 'eye-care-ward-end' ) } );
	assert.equal( catalogue.brands?.length, 40 );
	assert.ok( catalogue.brands.some( ( b ) => 'Barbour' === b.name ) );
	assert.ok( ! catalogue.products.some( ( p ) => 'Barbour' === p.brand ) );
	assert.deepEqual( [ ...new Set( catalogue.brands.flatMap( Object.keys ) ) ], [ 'name' ] );
	assert.ok( catalogue.products.every( ( p ) => ! p.brand || catalogue.brands.some( ( b ) => b.name === p.brand ) ) );
} );

test( 'MUST FAIL: an invented draft of another shape: a list of objects gives its names, logos and words', () => {
	const { repo } = invented();
	const { catalogue } = readCatalogue( { repo, client: 'demo', rows: ROWS } );
	assert.deepEqual( catalogue.brands?.map( ( b ) => b.name ), [ 'Tin & Oak', 'Quiet Co', 'Northfold' ] );
	assert.equal( catalogue.brands[ 0 ].logo.asset, 'sites/demo/handoff/art/oak.svg' );
	assert.equal( catalogue.brands[ 0 ].words, 'Turned and finished by hand in a two-room workshop.' );
} );

test( 'the opposite case: a catalogue with no brand field has no brands (Mama\'s), so its shop gains no empty state', () => {
	const { catalogue } = readCatalogue( { repo: REPO, client: 'mamas-munches-redesign', rows: rowsOf( 'mamas-munches-redesign' ) } );
	assert.equal( catalogue.brands, undefined );
	assert.equal( readShopArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } )?.empty ?? null, null );
} );

test( 'MUST FAIL: only a filter of one brand and nothing else names the brand', () => {
	const q = ( ...set ) => shopQuery( set, null ).brand ?? null;
	const brand = ( value ) => ( { key: 'brands', value } );
	assert.equal( q( brand( 'Gucci' ) ), 'Gucci' );
	assert.equal( q( brand( 'Gucci' ), brand( 'Prada' ) ), null );
	assert.equal( q( brand( 'Gucci' ), { key: 'categories', value: 'Frames' } ), null );
	assert.equal( q( { key: 'categories', value: 'Frames' } ), null );
} );

const menuLink = ( catalogue ) => resolveDraftLink( '#', { ...draftLinksFor( { repo: REPO, client: 'eye-care-ward-end' } ), catalogue },
	{ file: 'Eye Care Birmingham.dc.html', handler: '{{ b.go }}', loop: '{{ megaAllBrands }}', item: { name: 'Barbour' } } );
const recorded = ( ...links ) => ( { sites: Object.fromEntries( links.map( ( link, i ) => [ `local-${ i }`, { brands: link ? { Barbour: { id: 5, link } } : {} } ] ) ) } );

test( 'MUST FAIL: the draft\'s one-brand menu link is the brand\'s recorded page, WordPress\'s own link', () => {
	const hit = menuLink( recorded( '/brand/barbour/' ) );
	assert.equal( hit.value, '/brand/barbour/' );
	assert.equal( hit.brand, 'Barbour' );
	assert.equal( menuLink( recorded( '/marques/barbour/', '/marques/barbour/' ) ).value, '/marques/barbour/' );
} );

test( 'an unrecorded brand, or two sites that disagree, stay the shop\'s filter address', () => {
	assert.equal( menuLink( recorded() ).value, '/shop/?brands=barbour' );
	assert.equal( menuLink( recorded( null ) ).value, '/shop/?brands=barbour' );
	assert.equal( menuLink( recorded( '/brand/barbour/', '/marques/barbour/' ) ).value, '/shop/?brands=barbour' );
	assert.equal( brandPage( null, 'Barbour' ), null );
} );

// The shop draft's source and the list its listing loops over.
const storeSource = () => ( { source: fs.readFileSync( path.join( invented().dir, 'Store.dc.html' ), 'utf8' ), list: '{{ shown }}' } );
const shopDraft = ( client ) => {
	const build = path.join( REPO, 'sites', client, 'build' );
	const entry = JSON.parse( fs.readFileSync( path.join( build, 'surfaces.json' ), 'utf8' ) ).shop;
	return fs.readFileSync( path.join( entry.draftDir ? path.resolve( REPO, entry.draftDir ) : folderOf( client ), entry.draftIndex ), 'utf8' );
};
const EYE_CARE = () => ( { source: shopDraft( 'eye-care-ward-end' ), list: '{{ results }}' } );

test( 'MUST FAIL: the draft\'s empty shop words are read by structure from its listing\'s own list; a draft with none gives nothing', () => {
	const words = ( args ) => {
		const { look, inline, clears, ...rest } = emptyStateOf( args ) || {};
		return look ? rest : null;
	};
	assert.deepEqual( words( EYE_CARE() ), { title: 'Nothing matches all of that.', text: 'Loosen a filter, or message me and I\'ll see what I can find.', action: 'Clear filters' } );
	assert.deepEqual( words( storeSource() ), { title: 'Bare shelves.', text: 'Nothing from this maker yet.', action: 'See everything' } );
	assert.equal( words( { ...storeSource(), list: '{{ makers }}' } ), null, 'another list\'s emptiness is not the shop\'s' );
	assert.equal( words( { source: shopDraft( 'mamas-munches-redesign' ), list: '{{ results }}' } ), null );
	// A list made from the listing's own, tested in a condition.
	const gated = `<x-dc><sc-if value="{{ none }}"><div><p>Nothing in that range.</p><button>Show all</button></div></sc-if><sc-for list="{{ page }}" as="p">{{ p.name }}</sc-for></x-dc>
<script type="text/x-dc" data-dc-script>class Component extends DCLogic { renderVals() { const all = M.products.filter( ( p ) => p.price < 9 ); const page = all.slice( 0, 8 ); return { page, none: M ? all.length === 0 : false }; } }</script>`;
	assert.deepEqual( words( { source: gated, list: '{{ page }}' } ), { title: null, text: 'Nothing in that range.', action: 'Show all' } );
} );

test( 'MUST FAIL: the empty shop takes the look the draft states inline, and none it does not state', () => {
	const { look } = emptyStateOf( EYE_CARE() );
	assert.deepEqual( look.box, { padding: { desktop: { top: '60px', right: '20px', bottom: '60px', left: '20px' } } } );
	assert.deepEqual( look.title, { fontSize: { desktop: 28 }, fontWeight: '500', textColour: '#141414', margin: { desktop: { bottom: '8px' } } } );
	assert.deepEqual( look.text, { textColour: '#6B655E', margin: { desktop: { top: '0px', right: '0px', bottom: '20px', left: '0px' } } } );
	assert.deepEqual( emptyStateOf( storeSource() ).look, { box: {}, title: {}, text: {} } );
} );

test( 'MUST FAIL: the empty list\'s button takes the draft\'s written look on its own element, on both composers\' state', () => {
	const tree = listing();
	const state = emptyStateOf( EYE_CARE() );
	fillShopEmpty( tree, state, '/shop/' );
	const [ button ] = findBlocks( tree, 'sgs/button' );
	assert.equal( button.attributes.sgsCustomCss, '&{background:#141414;color:#FAF8F5;border:0;min-height:44px;padding:0 20px;font-size:12.5px;letter-spacing:.1em;text-transform:uppercase}' );
	assert.match( button.attributes.sgsCustomCssId, /^[a-z0-9]{4,16}$/ );
	const [ title ] = findBlocks( tree, 'sgs/heading' );
	assert.equal( title.attributes.sgsCustomCss, '&{font-family:\'Playfair Display\',serif}', 'what a setting holds is not written a second time' );
	// With no look context the run says the look is Custom CSS and not settings, and names nothing left out.
	assert.match( emptyLookLeft( state ).join(), /^the empty list's look: no theme snapshot could be read[^,]*, so every written look is Custom CSS and none is a block setting$/ );
} );

test( 'negative control: an empty list whose draft states no look gets no Custom CSS', () => {
	const tree = listing();
	fillShopEmpty( tree, emptyStateOf( storeSource() ), '/shop/' );
	assert.equal( JSON.stringify( tree ).includes( 'sgsCustomCss' ), false );
	fillShopEmpty( tree, null, '/shop/' );
	assert.equal( JSON.stringify( tree ).includes( 'sgsCustomCss' ), false );
} );

test( 'MUST FAIL: a look the logic fills, a draft variable and movement are named, and a hover is written', () => {
	const source = `<x-dc><sc-if value="{{ none }}"><div style="gap:{{ g }}"><p>Nothing here.</p><button style="height:{{ h }};color:var(--ink);letter-spacing:1px;transition:color .2s" style-hover="color:#000" style-focus="outline:0">Again</button></div></sc-if><sc-for list="{{ shown }}" as="p">{{ p.name }}</sc-for></x-dc>
<script type="text/x-dc" data-dc-script>class Component extends DCLogic { renderVals() { const shown = M.products.filter( ( p ) => p.price < 9 ); return { shown, none: shown.length === 0 }; } }</script>`;
	const state = emptyStateOf( { source, list: '{{ shown }}' } );
	const tree = listing();
	fillShopEmpty( tree, state, '/shop/' );
	assert.equal( findBlocks( tree, 'sgs/button' )[ 0 ].attributes.sgsCustomCss, '&{letter-spacing:1px} &:hover{color:#000}' );
	assert.deepEqual( emptyLookLeft( state ).slice( 1 ), [
		'the empty list\'s box is not given gap (filled by the draft\'s logic)',
		'the empty list\'s button is not given height (filled by the draft\'s logic), color (a variable of the draft\'s own), transition (movement), style-focus (a state that is not written)',
	] );
} );

test( 'negative control: a sentence written straight into a framed box states its frame once, on the box', () => {
	const source = `<x-dc><sc-if value="{{ none }}"><div style="border:2px dashed #333;padding:28px">Nothing here. <button style="border:0;background:none">Again</button></div></sc-if><sc-for list="{{ shown }}" as="p">{{ p.name }}</sc-for></x-dc>
<script type="text/x-dc" data-dc-script>class Component extends DCLogic { renderVals() { const shown = M.products.filter( ( p ) => p.price < 9 ); return { shown, none: shown.length === 0 }; } }</script>`;
	const tree = listing();
	fillShopEmpty( tree, emptyStateOf( { source, list: '{{ shown }}' } ), '/shop/' );
	const [ sentence ] = findBlocks( tree, 'sgs/text' );
	assert.equal( sentence.attributes.sgsCustomCss, undefined );
	assert.equal( findBlocks( tree, 'sgs/container' )[ 0 ].attributes.borderStyle, 'dashed' );
} );

const listing = ( inherit = true, inner = [ { name: 'woocommerce/product-template' }, { name: 'woocommerce/product-collection-no-results', innerBlocks: [ { name: 'sgs/text', attributes: { text: 'theme' } } ] } ] ) => [ { name: 'woocommerce/product-collection', attributes: { query: { inherit } }, innerBlocks: inner } ];

test( 'MUST FAIL: the built shop template says the draft\'s words where its list is empty, with a button to the shop, brands or none', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	for ( const brands of [ [ { name: 'Barbour' } ], undefined ] ) {
		const work = structuredClone( artefacts.tree );
		for ( const c of findBlocks( work, 'woocommerce/product-collection' ) ) {
			c.innerBlocks = [ ...c.innerBlocks.filter( ( n ) => 'woocommerce/product-collection-no-results' !== n.name ), ...listing()[ 0 ].innerBlocks.slice( 1 ) ];
		}
		const { tree } = planShopBlocks( { ...artefacts, catalogue: { ...artefacts.catalogue, brands } }, structuredClone( work ) );
		const none = findBlocks( tree, 'woocommerce/product-collection-no-results' );
		assert.equal( none.length, 1 );
		const [ button ] = findBlocks( none, 'sgs/button' );
		assert.deepEqual( [ button.attributes.label, button.attributes.url ], [ 'Clear filters', '/shop/' ] );
		assert.equal( findBlocks( none, 'sgs/heading' )[ 0 ].attributes.content, 'Nothing matches all of that.' );
		assert.deepEqual( findBlocks( none, 'sgs/heading' )[ 0 ].attributes.fontSize, { desktop: 28 } );
	}
} );

test( 'MUST FAIL: a draft with no words gets the theme\'s sentence and a way back; a list of its own query is left alone', () => {
	const tree = listing();
	assert.equal( fillShopEmpty( tree, null, '/shop/' ), 1 );
	assert.equal( fillShopEmpty( tree, null, '/shop/' ), 0, 'writing it again changes nothing' );
	assert.equal( findBlocks( tree, 'sgs/text' )[ 0 ].attributes.text, 'No products match your filters. Try adjusting or clearing them.' );
	assert.equal( findBlocks( tree, 'sgs/button' )[ 0 ].attributes.url, '/shop/' );
	assert.equal( findBlocks( tree, 'sgs/heading' ).length, 0 );
	assert.equal( fillShopEmpty( listing( false ), null, '/shop/' ), 0, 'a list of its own query (related products) keeps its own' );
} );
