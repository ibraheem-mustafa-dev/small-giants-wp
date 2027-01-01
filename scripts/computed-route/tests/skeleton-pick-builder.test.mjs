// rules.pickBuilder: a part of a page that is not a WooCommerce page whose loops show every choice of one catalogue product
// with a pick group, beside the control that adds to the basket, is that product's sgs/buybox in Pick a set mode, bound to
// the product the site build made for it (a carried id), its pieces absorbed and the builder's own heading kept as blocks.
// Synthetic inventories in the reader's shape (lib/skeleton-inventory.mjs). Tests marked MUST FAIL fail on the skeleton
// writer before the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { builderProducts } from '../lib/skeleton-pick-builder.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const facts = () => loadFacts( { db, client: 'mamas-munches-redesign', repo: REPO, siteName: 'Acme' } );

const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w = 300, h = 60 ) => {
	const b = { x, y, w, h };
	return { 375: b, 768: b, 1440: b };
};
// `x.loop` the loop's tpl, `x.click` the element's own click handler, `x.bound` words the logic prints.
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: {}, words, allText: words, membership: x.loop ? [ { kind: 'sc-for', list: '{{ list }}', as: 'o', tpl: String( x.loop ) } ] : [], srcTag: tag, srcOwnText: x.bound ? '{{ o.text }}' : words, snippet: `<${ tag }${ x.click ? ` sc-camel-on-click="{{ ${ x.click } }}"` : '' } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100 ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} } );
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'section', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );

const CATALOGUE = { products: [
	{ draftId: 'box', name: 'Cookie box', attributes: [ { key: 'size', slug: 'pack-size', label: 'Pack size', packSize: true, options: [ { value: 6, term: '6' }, { value: 12, term: '12' } ] }, { key: 'base', slug: 'base', label: 'Base', options: [ { value: 'oat', term: 'Oat' }, { value: 'spelt', term: 'Spelt' } ] } ], picks: [ { key: 'flav', slug: 'flavour', label: 'Flavours', options: [ { value: 'lemon', term: 'Lemon' }, { value: 'plum', term: 'Plum' }, { value: 'fig', term: 'Fig' } ], least: 1, most: 2, overflow: 'replace', startWith: 'Lemon', share: 'equal' } ] },
	{ draftId: 'mug', name: 'Mug', attributes: [], picks: [] },
], dropped: [] };
const PRODUCTS = builderProducts( { catalogue: CATALOGUE, template: 'front-page' } );
const CARRIED = { logo: () => null, menu: () => null, items: () => ( {} ), attribute: () => null, product: ( id ) => ( 'box' === id ? { id: 357 } : null ) };

// A builder: the heading, a base row, a flavour row with its hint, and a side column holding the pack tiles and the add
// control. `x.drop` leaves out the flavour named, `x.flavours` replaces the flavour loop's words, `x.cut` cuts the add control's
// snippet short inside its tag (as the reader caps a long one); `x.add` the add control's handler (null: none); `x.head` false leaves out
// the heading; `x.picture` puts a photo in the base row.
const builder = ( x = {} ) => {
	const flavours = x.flavours ?? [ 'Lemon', 'Plum', 'Fig' ].filter( ( f ) => f !== x.drop );
	return [
		el( 'Root/1#0', null, 'section', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'div', '', { depth: 1 } ),
		...( false === x.head ? [] : [ el( 'Root/3#0', 'Root/2#0', 'div', '', { depth: 2 } ), el( 'Root/4#0', 'Root/3#0', 'h2', 'Build a box', { depth: 3 } ), el( 'Root/5#0', 'Root/3#0', 'p', 'Bake it your way.', { depth: 3 } ) ] ),
		el( 'Root/6#0', 'Root/2#0', 'div', '', { depth: 2 } ),
		el( 'Root/7#0', 'Root/6#0', 'div', '1 · Base', { depth: 3 } ),
		el( 'Root/8#0', 'Root/6#0', 'div', '', { depth: 3 } ),
		...( x.picture ? [ el( 'Root/25#0', 'Root/6#0', 'img', '', { depth: 3 } ) ] : [] ),
		...[ 'Oat', 'Spelt' ].map( ( w, i ) => el( `Root/10#${ i }`, 'Root/8#0', 'button', w, { depth: 4, loop: 9, click: 'o.pick', box: place( i * 120, 200, 110, 48 ) } ) ),
		// A colour dot with nothing in it beside each base.
		...( x.baseDots ? [ 0, 1 ].map( ( i ) => el( `Root/27#${ i }`, `Root/10#${ i }`, 'span', '', { depth: 5, loop: 9 } ) ) : [] ),
		el( 'Root/11#0', 'Root/2#0', 'div', '', { depth: 2 } ),
		el( 'Root/12#0', 'Root/11#0', 'span', '2 · Flavours', { depth: 3 } ),
		el( 'Root/13#0', 'Root/11#0', 'span', 'Pick up to 2', { depth: 3 } ),
		el( 'Root/14#0', 'Root/11#0', 'div', '', { depth: 3 } ),
		...flavours.map( ( w, i ) => el( `Root/16#${ i }`, 'Root/14#0', 'button', w, { depth: 4, loop: 15, click: 'o.pick', bound: true, box: place( i * 120, 300, 110, 48 ) } ) ),
		...( x.dots ? flavours.map( ( w, i ) => el( `Root/26#${ i }`, `Root/16#${ i }`, 'span', '✓', { depth: 5, loop: 15 } ) ) : [] ),
		el( 'Root/17#0', 'Root/2#0', 'div', '', { depth: 2 } ),
		el( 'Root/18#0', 'Root/17#0', 'div', '', { depth: 3 } ),
		...[ [ '6', '£5.00' ], [ '12', '£9.00' ] ].flatMap( ( [ n, price ], i ) => [
			el( `Root/20#${ i }`, 'Root/18#0', 'button', '', { depth: 4, loop: 19, click: 'o.pick', box: place( i * 120, 400, 110, 90 ) } ),
			el( `Root/21#${ i }`, `Root/20#${ i }`, 'span', n, { depth: 5, loop: 19, bound: true } ),
			el( `Root/22#${ i }`, `Root/20#${ i }`, 'span', price, { depth: 5, loop: 19, bound: true } ),
		] ),
		...( null === x.add ? [] : [ el( 'Root/23#0', 'Root/17#0', 'button', x.addWords ?? 'Add to basket', { depth: 3, click: x.add ?? 'add', box: place( 0, 520, 300, 64 ) } ) ] ).map( ( e ) => ( x.cut ? { ...e, snippet: e.snippet.slice( 0, e.snippet.indexOf( '>' ) ) } : e ) ),
	];
};
const run = ( elements, { builders = PRODUCTS, source = null } = {} ) => proposeSkeleton( { inventory: inv( elements ), facts: facts(), surface: 'test', builders, carried: CARRIED, db, draftSource: source } );
const all = ( tree, name, out = [] ) => {
	for ( const n of tree ) {
		n.name === name && out.push( n );
		all( n.innerBlocks || [], name, out );
	}
	return out;
};
const rowOf = ( r, key ) => r.proposal.rows.find( ( x ) => x.key === key );

test( 'MUST FAIL: a builder whose loops show every choice of a product with a pick group is its buy box in Pick a set mode, bound to the product', () => {
	const r = run( builder() );
	const boxes = all( r.skeleton, 'sgs/buybox' );
	assert.equal( boxes.length, 1 );
	const a = boxes[ 0 ].attributes;
	assert.equal( a.buyboxLayout, 'configurator' );
	assert.equal( boxes[ 0 ].loopItem, undefined, 'a buy box is no product tile of a loop' );
	assert.equal( a.buyboxProductId, 357, 'the buy box shows the product the site build made' );
	assert.equal( a.pickHideGallery, true, 'a builder with no picture hides the gallery' );
	assert.equal( a.addToCartLabel, 'Add to basket' );
	assert.deepEqual( a.pickGroupHeadings, { pa_base: { text: '1 · Base', hint: '' }, 'pa_flavour': { text: '2 · Flavours', hint: 'Pick up to 2' } } );
	// The buy box stands at the first piece; the other pieces are absorbed into it; the heading keeps its blocks.
	assert.equal( rowOf( r, 'Root/6#0' ).rule, 'pickBuilder' );
	[ 'Root/11#0', 'Root/17#0' ].forEach( ( k ) => assert.equal( rowOf( r, k ).action, 'absorbed', k ) );
	assert.equal( all( r.skeleton, 'sgs/button' ).length, 0, 'no loop is drawn as buttons' );
	assert.ok( JSON.stringify( r.skeleton ).includes( 'Build a box' ), 'the heading stays' );
	assert.deepEqual( r.proposal.pickBuilders.anchors, { 'Root/6#0': 'box' } );
} );

test( 'a builder holding only its pieces is one buy box at the region; a picture keeps the gallery', () => {
	const r = run( builder( { head: false } ) );
	assert.equal( rowOf( r, 'Root/2#0' ).rule, 'pickBuilder' );
	assert.equal( all( r.skeleton, 'sgs/buybox' ).length, 1 );
	assert.equal( all( run( builder( { picture: true } ) ).skeleton, 'sgs/buybox' )[ 0 ].attributes.pickHideGallery, undefined );
} );

test( 'an add control whose snippet the reader cut short inside its tag is still found by its handler', () => {
	assert.equal( all( run( builder( { cut: true, addWords: 'Buy' } ) ).skeleton, 'sgs/buybox' ).length, 1 );
} );

test( 'words the logic prints on the add control are no label', () => {
	const els = builder().map( ( e ) => ( 'Root/23#0' === e.key ? { ...e, srcOwnText: '{{ addText }}' } : e ) );
	assert.equal( all( run( els ).skeleton, 'sgs/buybox' )[ 0 ].attributes.addToCartLabel, undefined );
} );

test( 'an add control whose shown words carry the total shows the price on the buy box\'s button; one with no amount does not', () => {
	const els = builder().map( ( e ) => ( 'Root/23#0' === e.key ? { ...e, words: 'Subscribe · £19.35', srcOwnText: '{{ addLabel }}' } : e ) );
	const a = all( run( els ).skeleton, 'sgs/buybox' )[ 0 ].attributes;
	assert.deepEqual( [ a.addToCartShowPrice, a.addToCartLabel ], [ true, undefined ], 'printed words show the amount and are no label' );
	assert.equal( all( run( builder() ).skeleton, 'sgs/buybox' )[ 0 ].attributes.addToCartShowPrice, undefined, 'the pack tiles\' prices are not the button\'s' );
} );

test( 'negative: a loop that leaves out a term, or no add control, keeps the draft\'s blocks and says why', () => {
	const short = run( builder( { drop: 'Fig' } ) );
	assert.equal( all( short.skeleton, 'sgs/buybox' ).length, 0 );
	assert.match( short.proposal.pickBuilders.notes[ 0 ], /no single loop shows its Flavours/ );
	const none = run( builder( { add: null } ) );
	assert.equal( all( none.skeleton, 'sgs/buybox' ).length, 0 );
	assert.match( none.proposal.pickBuilders.notes[ 0 ], /no control beside them adds to the basket/ );
	assert.equal( all( run( builder( { add: 'openMenu', addWords: 'Menu' } ) ).skeleton, 'sgs/buybox' ).length, 0, 'a control that does not add is no add control' );
	assert.equal( all( run( builder( { flavours: [ 'Lemon', 'Plum', 'Pear' ] } ) ).skeleton, 'sgs/buybox' ).length, 0, 'an item showing no term shows no group' );
	assert.equal( all( run( builder( { flavours: [ 'Lemon', 'Plum', 'Fig', 'Lemon' ] } ) ).skeleton, 'sgs/buybox' ).length, 0, 'a term shown twice is no group' );
} );

test( 'negative: a WooCommerce page, a shop template and a product with no pick group have no builder', () => {
	assert.equal( builderProducts( { catalogue: CATALOGUE, commerce: { role: 'cart' } } ), null );
	assert.equal( builderProducts( { catalogue: CATALOGUE, template: 'single-product' } ), null );
	assert.deepEqual( PRODUCTS.map( ( p ) => p.draftId ), [ 'box' ] );
	assert.deepEqual( PRODUCTS[ 0 ].groups.map( ( g ) => g.slug ), [ 'pack-size', 'base', 'flavour' ] );
	assert.equal( builderProducts( { catalogue: { ...CATALOGUE, dropped: [ 'box' ] } } ).length, 0, 'a dropped product is never made' );
	assert.equal( all( run( builder(), { builders: null } ).skeleton, 'sgs/buybox' ).length, 0 );
} );

// The builder with the pack tiles moved to the front (the box's own order: the product's attributes, then its pick groups).
const packFirst = () => {
	const els = builder();
	const pack = els.filter( ( e ) => /^Root\/(17|18|20|21|22|23)#/.test( e.key ) );
	return [ ...els.filter( ( e ) => /^Root\/[1-5]#/.test( e.key ) ), ...pack, ...els.filter( ( e ) => ! pack.includes( e ) && ! /^Root\/[1-5]#/.test( e.key ) ) ];
};
const boxOf = ( elements ) => all( run( elements ).skeleton, 'sgs/buybox' )[ 0 ].attributes;

test( 'MUST FAIL: a builder drawing its groups in another order than the box\'s own writes the draft\'s order', () => {
	assert.deepEqual( boxOf( builder() ).pickGroupOrder, [ 'pa_base', 'pa_flavour', 'pa_pack-size' ] );
} );

test( 'negative: a builder in the box\'s own order writes no group order', () => {
	assert.equal( boxOf( packFirst() ).pickGroupOrder, undefined );
} );

// The builder with a heading on its pack group too, so every group's heading carries a number (`words` are the three headings).
const headed = ( words ) => {
	const named = { 'Root/7#0': words[ 0 ], 'Root/12#0': words[ 1 ] };
	const els = builder().map( ( e ) => ( named[ e.key ] ? el( e.key, e.parentKey, e.tag, named[ e.key ], { depth: e.depth } ) : e ) );
	const at = els.findIndex( ( e ) => 'Root/20#0' === e.key );
	els.splice( at, 0, el( 'Root/30#0', 'Root/18#0', 'div', words[ 2 ], { depth: 4 } ) );
	return els;
};

test( 'MUST FAIL: headings numbered in the drawn order are the box\'s own numbering, and are saved without their numbers', () => {
	const a = boxOf( headed( [ '1 · Base', '2 · Flavours', '3 · How many' ] ) );
	assert.equal( a.pickGroupNumbers, true );
	assert.deepEqual( Object.values( a.pickGroupHeadings ).map( ( h ) => h.text ).sort(), [ 'Base', 'Flavours', 'How many' ] );
} );

test( 'negative: headings numbered out of order, partly numbered or not numbered stay as typed', () => {
	for ( const words of [ [ '2 · Base', '1 · Flavours', '3 · How many' ], [ '1 · Base', '2 · Flavours', 'How many' ], [ 'Base', 'Flavours', 'How many' ], [ '1. Base', '2. Flavours', '3. How many' ] ] ) {
		const a = boxOf( headed( words ) );
		assert.equal( a.pickGroupNumbers, undefined, words.join( ' | ' ) );
		assert.deepEqual( Object.values( a.pickGroupHeadings ).map( ( h ) => h.text ).sort(), [ ...words ].sort() );
	}
} );

test( 'MUST FAIL: a builder whose only amounts are inside its controls hides the box\'s price row and ladder', () => {
	const a = boxOf( builder() );
	assert.equal( a.showPriceRow, false );
	assert.equal( a.showLadder, false );
	// A purchase option whose button prints its own amount (a one-off box at £9.00) is a control, not a price row.
	const option = [ ...builder(), el( 'Root/30#0', 'Root/17#0', 'button', '', { depth: 3, click: 'pickOnce' } ), el( 'Root/31#0', 'Root/30#0', 'span', '£9.00', { depth: 4, bound: true } ) ];
	assert.equal( boxOf( option ).showPriceRow, false );
} );

test( 'negative: an amount alone outside every control is a price row the box keeps; a loop of such amounts is a ladder', () => {
	const row = [ ...builder(), el( 'Root/26#0', 'Root/17#0', 'p', '£9.00', { depth: 3, bound: true } ) ];
	const a = boxOf( row );
	assert.equal( a.showPriceRow, undefined, 'the draft draws a price row' );
	assert.equal( a.showLadder, false, 'a lone amount is no ladder' );
	const ladder = [ ...builder(), el( 'Root/27#0', 'Root/17#0', 'div', '', { depth: 3 } ), ...[ '£5.00', '£9.00' ].map( ( w, i ) => el( `Root/29#${ i }`, 'Root/27#0', 'span', w, { depth: 4, loop: 28, bound: true } ) ) ];
	const b = boxOf( ladder );
	assert.equal( b.showLadder, undefined, 'the draft draws a price ladder' );
	assert.equal( b.showPriceRow, false, 'amounts in a loop are no price row' );
	const worded = [ ...builder(), el( 'Root/26#0', 'Root/17#0', 'p', 'Free delivery over £35', { depth: 3 } ) ];
	assert.equal( boxOf( worded ).showPriceRow, false, 'an amount inside a sentence is no price' );
	const tile = builder().map( ( e ) => ( 'Root/20#0' === e.key || 'Root/20#1' === e.key ? { ...e, tag: 'div', snippet: `<div data-dc-tpl="20">` } : e ) );
	assert.equal( boxOf( tile ).showLadder, false, 'a group\'s loop showing amounts is its tiles, no ladder' );
} );

test( 'a group whose every option shows an amount beneath its own name is drawn as tiles; one with the amount beside it is not', () => {
	const stacked = ( beneath ) => builder().map( ( e ) => ( /Root\/2[12]#/.test( e.key ) ? { ...e, box: place( beneath ? 0 : ( /\/22#/.test( e.key ) ? 60 : 0 ), /\/22#/.test( e.key ) && beneath ? 430 : 400, 50, 26 ) } : e ) );
	assert.deepEqual( boxOf( stacked( true ) ).groupStyles, { 'pa_pack-size': 'tile' } );
	assert.equal( boxOf( stacked( false ) ).groupStyles, undefined );
} );

test( 'MUST FAIL: a group drawn as words only draws no colour dot; one whose options hold a dot keeps it', () => {
	const off = ( els ) => all( run( els ).skeleton, 'sgs/buybox' )[ 0 ].attributes.pickNoSwatchGroups;
	assert.deepEqual( off( builder( { dots: true } ) ), [ 'pa_pack-size', 'pa_base' ] );
	assert.deepEqual( off( builder() ), [ 'pa_pack-size', 'pa_base', 'pa_flavour' ] );
} );

test( 'MUST FAIL: where one group ticks its dots, a group of dots with no tick is listed as drawing none', () => {
	assert.deepEqual( boxOf( builder( { dots: true, baseDots: true } ) ).pickNoTickGroups, [ 'pa_base' ] );
	assert.equal( boxOf( builder( { dots: true } ) ).pickNoTickGroups, undefined, 'a group of words draws no dot to tick' );
	assert.equal( boxOf( builder( { baseDots: true } ) ).pickNoTickGroups, undefined, 'no group draws a tick, so the box\'s own tick setting stands' );
} );

// The builder's own template, its elements stamped as the fixture's keys are (the k-th start tag is element k): `within` stands
// inside the builder, `after` outside it.
const draft = ( { within = '', after = '' } = {} ) => `<div><section><div><button onClick="{{ add }}">Add to basket</button>${ within }</div></section>${ after }</div>`;
test( 'MUST FAIL: a page\'s builder has the Undo row hidden when its part of the draft says no undo, and keeps it when one state draws one', () => {
	const css = ( source ) => all( run( builder(), { source } ).skeleton, 'sgs/buybox' )[ 0 ].attributes.sgsCustomCss;
	assert.match( css( draft() ), /undo-row\{display:none\}/ );
	assert.equal( css( draft( { within: '<sc-if value="{{ replaced }}"><button>Undo</button></sc-if>' } ) ), undefined );
	// The word elsewhere in the file (another screen, a comment, the script) is not the builder's.
	assert.match( css( draft( { after: '<p>Removed. <button>Undo</button></p><script>// undo the last filter</script>' } ) ), /undo-row\{display:none\}/ );
	assert.match( css( draft( { within: '<!-- undo -->' } ) ), /undo-row\{display:none\}/ );
	assert.equal( css( null ), undefined );
	assert.equal( css( '<p>Another draft</p>' ), undefined, 'the builder\'s element is not in this file: the block keeps its default' );
} );
