// The buy box's Pick a set mode on the product template (lib/template-piece-buybox-picks.mjs::pickModeAttrs, called by
// lib/template-piece-buybox.mjs::place): where the draft's product page draws a loop for every group of a catalogue product
// with a pick group beside the add-to-basket control, the placed sgs/buybox is set to `buyboxLayout` `configurator` with the
// draft's group headings, order and group looks, and nothing a loose builder also decides (hidden gallery, price row, ladder, label).
// Synthetic inventories in the reader's shape (lib/skeleton-inventory.mjs). Tests marked MUST FAIL fail without the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickModeAttrs } from '../lib/template-piece-buybox-picks.mjs';
import { inventoryIndex } from '../lib/template-piece-draft.mjs';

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
		// `x.dots`: every base and flavour option draws a dot; the flavours' dots hold a tick.
		...( x.dots ? [ 'Oat', 'Spelt' ].map( ( w, i ) => el( `Root/26#${ i }`, `Root/10#${ i }`, 'span', '', { depth: 5, loop: 9 } ) ) : [] ),
		el( 'Root/11#0', 'Root/2#0', 'div', '', { depth: 2 } ),
		el( 'Root/12#0', 'Root/11#0', 'span', '2 · Flavours', { depth: 3 } ),
		el( 'Root/13#0', 'Root/11#0', 'span', 'Pick up to 2', { depth: 3 } ),
		el( 'Root/14#0', 'Root/11#0', 'div', '', { depth: 3 } ),
		...flavours.map( ( w, i ) => el( `Root/16#${ i }`, 'Root/14#0', 'button', w, { depth: 4, loop: 15, click: 'o.pick', bound: true, box: place( i * 120, 300, 110, 48 ) } ) ),
		...( x.dots ? flavours.map( ( w, i ) => el( `Root/27#${ i }`, `Root/16#${ i }`, 'span', '\u2713', { depth: 5, loop: 15 } ) ) : [] ),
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

const RULES = { pickBuilder: { block: 'sgs/buybox', attributes: { buyboxLayout: 'configurator' }, noPicture: { pickHideGallery: true }, label: 'addToCartLabel', showPrice: 'addToCartShowPrice', headings: 'pickGroupHeadings', order: 'pickGroupOrder', taxonomyPrefix: 'pa_', noPriceRow: { showPriceRow: false }, noLadder: { showLadder: false }, noSwatch: 'pickNoSwatchGroups' }, choiceFlow: { addToBag: { handlers: { patterns: [ '^add$' ] }, words: { patterns: [ '^add to basket$' ] } } } };
const CATALOGUE_T = { ...CATALOGUE };
const ctxOf = ( elements, catalogue = CATALOGUE_T ) => ( { key: 'single-product', inventory: inv( elements ), catalogue } );
// The buy box's run: the draft's information column holding the builder, as locateRun finds it.
const foundOf = ( elements, run = [ 'Root/2#0' ] ) => {
	const index = inventoryIndex( { elements } );
	return { index, run, inRun: ( k ) => run.some( ( r ) => index.within( k, r ) ) };
};
const pick = ( elements, over = {} ) => pickModeAttrs( { ctx: { ...ctxOf( elements, over.catalogue ), draftSource: over.source }, found: foundOf( elements, over.run ), attrExists: over.attrExists || ( () => true ), declares: over.declares, rules: over.rules || RULES } );

test( 'MUST FAIL: a product page drawing every group of a product with a pick group beside the add control sets Pick a set mode with the draft\'s headings', () => {
	const got = pick( builder() );
	assert.equal( got.attrs.buyboxLayout, 'configurator' );
	assert.deepEqual( got.attrs.pickGroupHeadings, { pa_base: { text: '1 · Base', hint: '' }, pa_flavour: { text: '2 · Flavours', hint: 'Pick up to 2' } } );
	assert.match( got.notes[ 0 ], /every choice of the catalogue product box "Cookie box"/ );
} );

// The rule's own Undo values, beside the fixture's rules.
const UNDO = { words: '\\bundo\\b', css: '& .sgs-buybox-pick__undo-row{display:none}', note: 'no undo' };
const withUndo = { ...RULES, pickBuilder: { ...RULES.pickBuilder, undo: UNDO } };

// The builder's own template, its elements stamped as the fixture's keys are (the k-th start tag is element k): `within` stands
// inside the builder, `after` outside it.
const draft = ( { within = '', after = '' } = {} ) => `<div><section><div><button onClick="{{ add }}">Add to basket</button>${ within }</div></section>${ after }</div>`;
test( 'MUST FAIL: a draft whose builder says no undo has the picker\'s Undo row hidden; one that draws it in a state the page does not open in keeps it', () => {
	const source = draft();
	const got = pick( builder(), { rules: withUndo, source } );
	assert.equal( got.attrs.sgsCustomCss, UNDO.css );
	assert.equal( got.attrs.sgsCustomCssNote, UNDO.note );
	// The draft offers Undo only once a pick is replaced: no element of the page at rest holds the word.
	const later = draft( { within: '<sc-if value="{{ replaced }}"><button onClick="{{ back }}">Undo</button></sc-if>' } );
	assert.equal( pick( builder(), { rules: withUndo, source: later } ).attrs.sgsCustomCss, undefined );
	assert.equal( pick( builder(), { rules: withUndo, source: draft( { after: '<button>Undo</button>' } ) } ).attrs.sgsCustomCss, UNDO.css, 'an undo outside the builder is not its own' );
	// No file read: the block keeps its default.
	assert.equal( pick( builder(), { rules: withUndo } ).attrs.sgsCustomCss, undefined );
	// Custom CSS is in no block.json, so the caller's own attribute test refuses it: the database is what holds it.
	const asked = { rules: withUndo, source, attrExists: ( a ) => 'sgsCustomCss' !== a };
	assert.equal( pick( builder(), { ...asked, declares: () => true } ).attrs.sgsCustomCss, UNDO.css );
	assert.equal( pick( builder(), { ...asked, declares: () => false } ).attrs.sgsCustomCss, undefined );
} );

// The builder with the pack tiles moved to the front (the box's own order: the product's attributes, then its pick groups).
const packFirst = () => {
	const els = builder();
	const pack = els.filter( ( e ) => /^Root\/(17|18|20|21|22|23)#/.test( e.key ) );
	return [ ...els.filter( ( e ) => /^Root\/[1-5]#/.test( e.key ) ), ...pack, ...els.filter( ( e ) => ! pack.includes( e ) && ! /^Root\/[1-5]#/.test( e.key ) ) ];
};

test( 'MUST FAIL: every value of the verdict is taken but the template\'s own parts: no hidden gallery, label, price row or ladder', () => {
	assert.deepEqual( Object.keys( pick( builder() ).attrs ).sort(), [ 'buyboxLayout', 'pickGroupHeadings', 'pickGroupOrder', 'pickNoSwatchGroups' ] );
	assert.deepEqual( pick( builder() ).attrs.pickGroupOrder, [ 'pa_base', 'pa_flavour', 'pa_pack-size' ] );
} );

test( 'MUST FAIL: the groups drawn as words only are taken, so the template\'s buy box draws no colour dot on them', () => {
	assert.ok( pick( builder() ).attrs.pickNoSwatchGroups.includes( 'pa_flavour' ) );
} );

test( 'MUST FAIL: a group whose dots hold no tick, where another group\'s dots hold one, is taken, so the template\'s buy box draws no tick on it', () => {
	const rules = { ...RULES, pickBuilder: { ...RULES.pickBuilder, noTick: 'pickNoTickGroups' } };
	assert.deepEqual( pick( builder( { dots: true } ), { rules } ).attrs.pickNoTickGroups, [ 'pa_base' ] );
	// The button's label, the hidden price row and ladder and the hidden gallery stay the template buy box's own parts.
	assert.deepEqual( Object.keys( pick( builder( { dots: true } ), { rules } ).attrs ).filter( ( a ) => /gallery|addToCart|showPriceRow|showLadder/i.test( a ) ), [] );
} );

test( 'negative: groups drawn in the product\'s own order write no group order', () => {
	assert.equal( pick( packFirst() ).attrs.pickGroupOrder, undefined );
	assert.equal( pick( packFirst() ).attrs.buyboxLayout, 'configurator' );
} );

test( 'MUST FAIL: negative controls: a loop leaving out a term, no add control, a product with no pick group, no catalogue and a block without the settings write nothing', () => {
	assert.deepEqual( pick( builder( { drop: 'Fig' } ) ).attrs, {} );
	assert.match( pick( builder( { drop: 'Fig' } ) ).notes[ 0 ] ?? '', /^single-product: the loops show part of "Cookie box"/ );
	assert.match( pick( builder( { add: null } ) ).notes[ 0 ] ?? '', /no control beside them adds to the basket/ );
	assert.deepEqual( pick( builder(), { catalogue: { products: [ { draftId: 'mug', name: 'Mug', attributes: [], picks: [] } ], dropped: [] } } ), { attrs: {}, notes: [] } );
	assert.deepEqual( pick( builder(), { catalogue: null } ), { attrs: {}, notes: [] } );
	assert.deepEqual( pick( builder(), { rules: {} } ), { attrs: {}, notes: [] } );
	assert.deepEqual( Object.keys( pick( builder(), { attrExists: ( a ) => 'pickGroupHeadings' === a } ).attrs ), [ 'pickGroupHeadings' ] );
} );

test( 'MUST FAIL: a builder outside the buy box\'s run and not holding it sets no mode', () => {
	const els = builder();
	assert.deepEqual( pick( els, { run: [ 'Root/4#0' ] } ).attrs, {} );
	// A run that sits inside the builder's region still counts: the region holds it.
	assert.equal( pick( els, { run: [ 'Root/7#0' ] } ).attrs.buyboxLayout, 'configurator' );
} );

test( 'MUST FAIL: the placed buy box carries Pick a set mode where the block holds the settings', async () => {
	const { place } = await import( '../lib/template-piece-buybox.mjs' );
	const part = ( id, settings, tpl, sample ) => ( { id, label: id, home: { type: 'setting', block: 'sgs/buybox', settings }, write: null, locators: [ `Product/${ tpl }` ], sample: [ sample ] } );
	const elements = builder();
	const shopParts = { surfaces: [ { kind: 'buybox', file: 'Product.dc.html', parts: [ part( 'buybox-option-picker', [ 'pickerStyle' ], 10, 'Oat' ), part( 'buybox-add-to-basket', [ 'addToCartLabel' ], 23, 'Add to basket' ) ] } ] };
	const n = ( name, tpl ) => ( { name, attributes: {}, innerBlocks: [], draftRef: { tpl: `Root/${ tpl }#0` } } );
	const tree = () => [ { name: 'sgs/container', attributes: {}, innerBlocks: [ n( 'sgs/button', 10 ), n( 'sgs/button', 23 ) ], draftRef: { tpl: 'Root/2#0' } } ];
	const ctx = { key: 'single-product', inventory: inv( elements ), shopParts, draftFile: 'Product.dc.html', draftSource: null, productFields: {}, catalogue: CATALOGUE_T };
	const piece = { id: 'buy-box', block: 'sgs/buybox', find: { surface: 'buybox' } };
	const attrsOf = ( got ) => JSON.stringify( got.tree ).match( /"name":"sgs\/buybox","attributes":(\{[^}]*(?:\{[^}]*\}[^}]*)*\})/ )?.[ 1 ] ?? JSON.stringify( got );
	assert.match( attrsOf( place( { ...ctx, tree: tree(), attrExists: () => true }, piece ) ), /"buyboxLayout":"configurator"/ );
	// The buy box is placed in each case (it has attributes of its own); only the mode is left out.
	for ( const over of [ { attrExists: () => false }, { catalogue: null, attrExists: () => true } ] ) {
		const got = place( { ...ctx, tree: tree(), ...over }, piece );
		assert.match( JSON.stringify( got.tree ), /"name":"sgs\/buybox"/ );
		assert.doesNotMatch( attrsOf( got ), /buyboxLayout/ );
	}
} );
