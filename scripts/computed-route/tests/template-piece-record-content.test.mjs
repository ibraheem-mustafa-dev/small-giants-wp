// Spec 48 FR-48-116, what only some records' pages draw inside the buy box (a box listing what is in the parcel): it stays where the
// draft draws it, among the buy box's inner blocks, the gift choice keeps its own place after it, and its measurements (taken on
// another record's page) never decide how its siblings sit. The page is made up. Tests marked MUST FAIL fail without the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { place as placeBuyBox } from '../lib/template-piece-buybox.mjs';
import { place as placeGift } from '../lib/template-piece-gift.mjs';
import { classifyTexts } from '../lib/catalogue-texts.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';

const BOX_PIECE = { id: 'buy-box', block: 'sgs/buybox', required: true, kind: 'buybox', find: { surface: 'buybox' } };
const el = ( tpl, parent, tag, own = '', extra = {} ) => ( { key: `Root/${ tpl }#0`, parentKey: parent ? `Root/${ parent }#0` : 'Root/0#0', tag, template: 'Root', tpl, srcOwnText: own, words: own, snippet: `<${ tag }>`, visible: { 1440: true }, membership: [], position: { 1440: 'static' }, ...extra } );
const n = ( name, tpl, attributes = {}, innerBlocks = [] ) => ( { name, attributes, innerBlocks, ...( tpl ? { draftRef: { tpl: `Root/${ tpl }#0` } } : {} ) } );
const part = ( id, home, locators, sample ) => ( { id, label: id, home, write: null, locators, sample } );
const RECORD = { surfaces: [ { kind: 'buybox', file: 'Product.dc.html', parts: [
	part( 'buybox-option-picker', { type: 'setting', block: 'sgs/buybox', settings: [ 'pickerStyle' ] }, [ 'Product/11' ], [ 'Small' ] ),
	part( 'buybox-add-to-basket', { type: 'setting', block: 'sgs/buybox', settings: [ 'addToCartLabel' ] }, [ 'Product/13' ], [ 'Add to basket' ] ),
	part( 'buybox-inside-tick', { type: 'missing', reason: 'words only' }, [ 'Product/19' ], [ 'Inside' ] ),
	part( 'buybox-stock', { type: 'setting', block: 'sgs/buybox', settings: [ 'showStockStatus' ] }, [ 'Product/21' ], [ 'Free delivery' ] ),
] } ] };
const OWN = { branch: { record: 'Root/18' } };
const HEAD = [ el( 1, null, 'main' ), el( 2, 1, 'div' ), el( 5, 2, 'div' ), el( 6, 5, 'h1', 'Zookies' ), el( 8, 5, 'div' ), el( 10, 8, 'div' ), el( 11, 10, 'button', 'Small' ) ];
const LIST = [ el( 18, 5, 'div', '', OWN ), el( 19, 18, 'span', 'Inside', OWN ) ];
const ADD = [ el( 12, 5, 'div' ), el( 13, 12, 'button', 'Add to basket' ) ];
const ASSURE = [ el( 20, 5, 'div' ), el( 21, 20, 'p', 'Free delivery' ) ];
const picker = () => n( 'sgs/option-picker', 10, {}, [ n( 'sgs/button', 11, { label: 'Small' } ) ] );
const list = () => n( 'sgs/container', 18, {}, [ n( 'sgs/label', 19, { text: 'Inside' } ) ] );
const add = () => n( 'sgs/button', 13, { label: 'Add to basket' } );

const build = ( elements, inner ) => placeBuyBox( { key: 'single-product', tree: [ n( 'sgs/container', 1, {}, [ n( 'sgs/container', 2, {}, [ n( 'sgs/heading', 6, { content: 'Zookies' } ), ...inner ] ) ] ) ], inventory: { elements }, shopParts: RECORD, draftFile: 'Product.dc.html' }, BOX_PIECE );
const boxOf = ( got ) => got.tree[ 0 ].innerBlocks[ 0 ].innerBlocks.find( ( x ) => 'sgs/buybox' === x.name );

test( 'MUST FAIL: a part only some records draw, between the choices and the button, stays in the buy box before its add-to-cart form', () => {
	const got = build( [ ...HEAD, ...LIST, ...ADD ], [ picker(), list(), add() ] );
	const box = boxOf( got );
	assert.deepEqual( box.innerBlocks.map( ( x ) => x.draftRef.tpl ), [ 'Root/18#0' ] );
	assert.equal( box.attributes.extrasBeforeCartCount, 1 );
	// What sits inside that part is kept with it, so it is no missing control.
	assert.deepEqual( got.placed[ 0 ].missingParts ?? {}, {} );
} );

test( 'MUST FAIL: drawn below the button, it is kept after the controls; the same block with no record stays one of the run', () => {
	const below = boxOf( build( [ ...HEAD, ...ADD, ...LIST, ...ASSURE ], [ picker(), add(), list(), n( 'sgs/text', 21, { text: 'Free delivery' } ) ] ) );
	assert.deepEqual( [ below.innerBlocks.map( ( x ) => x.draftRef.tpl ), below.attributes.extrasBeforeCartCount ], [ [ 'Root/18#0' ], undefined ] );
	const shared = boxOf( build( [ ...HEAD, ...LIST.map( ( e ) => ( { ...e, branch: undefined } ) ), ...ADD ], [ picker(), list(), add() ] ) );
	assert.deepEqual( [ shared.innerBlocks, shared.attributes.extrasBeforeCartCount ], [ [], undefined ], 'negative control: a part every record draws is not kept by this rule' );
} );

const TEMPLATE = `<x-dc>
<div>
  <div><button onClick="{{ pickSize }}">S</button></div>
  <div>
    <label><input type="checkbox" checked="{{ giftOn }}" onChange="{{ toggleGift }}"><span><span>Send as a gift</span><span>Add a note.</span></span></label>
    <sc-if value="{{ giftOn }}"><textarea value="{{ msg }}" onChange="{{ onMsg }}" placeholder="Congrats!"></textarea></sc-if>
  </div>
  <div><label><input type="checkbox" checked="{{ news }}" onChange="{{ toggleNews }}"><span>Email me news</span></label></div>
  <div><button onClick="{{ add }}">Add</button></div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script>
class P {
  renderVals() {
    const S = this.state;
    return {
      toggleGift: e => this.setState({ giftOn: e.target.checked }),
      toggleNews: e => this.setState({ news: e.target.checked }),
      onMsg: e => this.setState({ msg: e.target.value.slice(0, 120) }),
      pickSize: () => this.setState({ size: 1 }),
      add: () => { window.MM.cart.add({ id: 'a', qty: 1 }); if (S.giftOn) window.MM.cart.setGift({ on: true, message: S.msg }); },
    };
  }
}
</script>`;
const GIFT_PIECE = { id: 'gift', block: 'sgs/gift-order', required: false, kind: 'gift', find: { surface: 'buybox', after: 'sgs/buybox', settings: { label: 'basketLabel', help: 'basketHelp', placeholder: 'messagePlaceholder', limit: 'messageLimit' } } };
const gel = ( tpl, parent, tag, own = '' ) => el( tpl, null, tag, own, { parentKey: null === parent ? 'Root/-1#0' : `Root/${ parent }#0` } );
const GIFT_ELEMENTS = [ gel( 0, null, 'div' ), gel( 1, 0, 'div' ), gel( 2, 1, 'button', 'S' ), gel( 3, 0, 'div' ), gel( 4, 3, 'label' ), gel( 5, 4, 'input' ), gel( 6, 4, 'span' ), gel( 7, 6, 'span', 'Send as a gift' ), gel( 8, 6, 'span', 'Add a note.' ), gel( 11, 0, 'div' ), gel( 12, 11, 'label' ), gel( 13, 12, 'input' ), gel( 14, 12, 'span', 'Email me news' ), gel( 15, 0, 'div' ), gel( 16, 15, 'button', 'Add' ) ];
const GIFT_PARTS = { surfaces: [ { kind: 'buybox', file: 'P.dc.html', parts: [ part( 'buybox-option-picker', { type: 'setting', block: 'sgs/buybox', settings: [ 'pickerStyle' ] }, [ 'P/2' ], [ 'S' ] ), part( 'buybox-add-to-basket', { type: 'setting', block: 'sgs/buybox', settings: [ 'addToCartLabel' ] }, [ 'P/16' ], [ 'Add' ] ) ] } ] };
const gift = ( tpl ) => placeGift( { key: 'single-product', tree: [ { ...n( 'sgs/buybox', null, { extrasBeforeCartCount: 1 }, [ n( 'sgs/container', tpl ) ] ), draftRef: { tpl: 'Root/0#0' } } ], inventory: { elements: GIFT_ELEMENTS }, shopParts: GIFT_PARTS, draftFile: 'P.dc.html', draftSource: TEMPLATE }, GIFT_PIECE ).tree[ 0 ];

test( 'MUST FAIL: the gift choice goes after a block the draft draws above it, and both stay before the add-to-cart form', () => {
	const after = gift( 1 );
	assert.deepEqual( [ after.innerBlocks.map( ( x ) => x.name ), after.attributes.extrasBeforeCartCount ], [ [ 'sgs/container', 'sgs/gift-order' ], 2 ] );
	const before = gift( 15 );
	assert.deepEqual( before.innerBlocks.map( ( x ) => x.name ), [ 'sgs/gift-order', 'sgs/container' ], 'a block drawn below the tick stays below it' );
} );

test( 'MUST FAIL: a part measured on another record\'s page does not say its siblings sit side by side', () => {
	const at = ( y, h ) => ( { box: { 1440: { x: 0, y, w: 100, h } } } );
	const elements = [ gel( 1, null, 'div' ), { ...gel( 2, 1, 'p' ), ...at( 0, 100 ) }, { ...gel( 3, 1, 'p' ), ...at( 100, 100 ) }, { ...gel( 4, 1, 'div' ), ...at( 150, 100 ), ...OWN }, { ...gel( 5, 4, 'p' ), ...at( 150, 50 ), ...OWN }, { ...gel( 6, 4, 'p' ), ...at( 160, 50 ), ...OWN } ];
	const m = inventoryModel( { elements } );
	const under = ( key ) => elements.filter( ( e ) => e.parentKey === key );
	assert.equal( m.stacked( under( 'Root/1#0' ) ), true );
	assert.equal( m.stacked( under( 'Root/4#0' ) ), false, 'the parts read together are still compared with each other' );
	const one = elements.map( ( e ) => ( { ...e, branch: undefined } ) );
	assert.equal( inventoryModel( { elements: one } ).stacked( one.filter( ( e ) => 'Root/1#0' === e.parentKey ) ), false, 'negative control: the same boxes on one page do overlap' );
} );

test( 'MUST FAIL: a part\'s words are known by the component\'s file or by the page served as the draft\'s index', () => {
	const rows = classifyTexts( { ids: [ 'a', 'b', 'c' ], reads: { 'Root/11#0': [ null, 'one', 'two' ] }, products: [ {}, {}, {} ], branches: [ { component: 'Cart', el: 'Cart/10', tpls: [ 'Cart/11' ], draws: [ 'b', 'c' ] } ] } );
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.kind, r.values ] ), [ [ 'Root/11#0', 'meta', { b: 'one', c: 'two' } ] ] );
} );
