// The space between the feature card and the link group in a mega panel's drawer copy (lib/apply-chrome-drawer-look.mjs::cardSpacing,
// ::spaceBetween): the draft drawer's link list sits 8px under the card through its own `margin-top: 8px` (the inventory's resolved
// styles hold no margin), the mega group has no margin setting, so the panel's `drawerCardSpacing` holds the space, read from the two
// boxes at the drawer widths. Synthetic skeleton and inventory in the readers' shapes (the boxes are the Indus draft's at 375).
// Run: node --test tests/apply-chrome-drawer-spacing.test.mjs. Mutation list: tests/apply-chrome-drawer-spacing.mutations.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cardSpacing, drawerLookRule, spaceBetween } from '../lib/apply-chrome-drawer-look.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';

const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [
	{ b: 'sgs/mega-panel', t: '134', a: { source: 'sgs_mega_menu: about' }, c: [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] },
] } ] ) } ];
const LOOP = [ { kind: 'sc-if', value: '{{ open }}', tpl: '107' }, { kind: 'sc-for', list: '{{ items }}', as: 'item', tpl: '123' } ];
const el = ( key, parentKey, tag, box = {}, style = '' ) => ( { key, parentKey, tag, words: '', attrs: { style }, membership: LOOP, resolved: { 375: { 'font-size': '19px' } }, box } );
const at = ( x, y, w, h ) => ( { x, y, w, h } );
// The card is 296.8px high; the group starts `gap` px under it at both drawer widths.
const card = ( gap = 8 ) => el( 'Root/139#0', 'Root/134#0', 'a', { 375: at( 34, 241, 307, 296.8 ), 768: at( 362, 215.5, 372, 296.8 ) } );
const group = ( gap = 8, gap768 = gap ) => el( 'Root/149#0', 'Root/134#0', 'div', { 375: at( 34, 241 + 296.8 + gap, 307, 430.5 ), 768: at( 362, 215.5 + 296.8 + gap768, 372, 430.5 ) }, 'display: flex; flex-direction: column; margin-top: 8px;' );
const inventory = ( ...kids ) => [ el( 'Root/108#0', null, 'aside' ), el( 'Root/124#1', 'Root/108#0', 'div' ), el( 'Root/134#0', 'Root/124#1', 'div' ), ...kids ];
const ctx = ( inv, saved = {} ) => ( { block: 'sgs/mega-panel', target: { tpl: 'Root/85#0' }, skeleton, surface: { name: 'mega-about' }, clientData: { inventory: inv }, saved, snapshot: null } );
const items = ( inv, saved ) => drawerLookRule( ctx( inv, saved ) );
const spacing = ( inv, saved ) => items( inv, saved ).find( ( i ) => 'drawerCardSpacing' === i.prop );

test( 'spaceBetween: the lower box\'s top less the upper box\'s bottom; null where a box is unread, side by side or overlapping', () => {
	assert.equal( spaceBetween( card(), group(), '375' ), 8 );
	assert.equal( spaceBetween( card(), group(), '768' ), 8 );
	// Negative controls.
	assert.equal( spaceBetween( card(), group(), '1440' ), null, 'a width the inventory did not read' );
	assert.equal( spaceBetween( card(), el( 'x', 'p', 'div', { 375: at( 400, 600, 100, 100 ) } ), '375' ), null, 'side by side, lower than the card\'s bottom' );
	assert.equal( spaceBetween( card(), el( 'x', 'p', 'div', { 375: at( 34, 300, 100, 100 ) } ), '375' ), null, 'overlapping' );
	assert.equal( spaceBetween( null, group(), '375' ), null );
} );

test( 'MUST FAIL: the 8px the draft puts between the card and the link list is the panel\'s drawerCardSpacing', () => {
	const item = spacing( inventory( card(), group() ) );
	assert.equal( item.status, 'op' );
	assert.equal( item.writes[ 0 ].value, '8px' );
	// Negative controls: no space, and a draft with the group touching the card, write nothing.
	assert.equal( spacing( inventory( card(), group( 0 ) ) ), undefined );
	assert.equal( spacing( inventory( card(), group( 0.3 ) ) ), undefined, 'a hairline of rounding is no space' );
} );

test( 'MUST FAIL: a card drawn after the link group takes the space above it', () => {
	const lower = el( 'Root/139#0', 'Root/134#0', 'a', { 375: at( 34, 700, 307, 100 ), 768: at( 362, 700, 372, 100 ) } );
	const upper = el( 'Root/149#0', 'Root/134#0', 'div', { 375: at( 34, 241, 307, 451 ), 768: at( 362, 241, 372, 451 ) } );
	assert.equal( spacing( inventory( upper, lower ) ).writes[ 0 ].value, '8px' );
	assert.equal( cardSpacing( { card: lower, group: upper, cardFirst: false } ).value, '8px' );
	assert.deepEqual( cardSpacing( { card: lower, group: upper, cardFirst: true } ), {}, 'read the wrong way round the boxes are not stacked' );
} );

test( 'MUST FAIL: a space that differs between the two drawer widths is refused, the setting holding one value', () => {
	const item = spacing( inventory( card(), group( 8, 20 ) ) );
	assert.equal( item.status, 'no-setting' );
	assert.match( item.why, /8px at 768|20px at 768/ );
	assert.match( item.why, /one value/ );
	// Negative control: a difference under half a pixel is one value.
	assert.equal( spacing( inventory( card(), group( 8, 8.4 ) ) ).status, 'op' );
} );

test( 'a card and group side by side, an unread box, an already saved space and another panel write nothing or equal', () => {
	const beside = el( 'Root/149#0', 'Root/134#0', 'div', { 375: at( 400, 600, 100, 100 ), 768: at( 800, 600, 100, 100 ) } );
	assert.equal( spacing( inventory( card(), beside ) ), undefined );
	assert.equal( spacing( inventory( card(), el( 'Root/149#0', 'Root/134#0', 'div', {} ) ) ), undefined );
	assert.equal( spacing( inventory( card(), group() ), { drawerCardSpacing: '8px' } ).status, 'equal' );
	assert.equal( spacing( inventory( card(), group() ), { drawerCardSpacing: '3px' } ).status, 'op' );
} );
