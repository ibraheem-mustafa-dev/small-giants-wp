// R105: the draft's mobile-drawer feature card shadow goes to the mega panel's drawer-only card shadow settings, not to the shared
// aside (which paints the desktop panel too). Run: node --test tests/fix-R105.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { asideCard } from '../lib/apply-chrome-aside.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const rec = ( id, tpl, descr, props ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description: descr }, trigger: { type: 'hover', detail: ':hover rule (style-hover)' }, properties: props } );
const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
const nodes = flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ panel( 'trade', [ { b: 'sgs/mega-aside', t: '139' } ] ) ] } ] );
const card = ( style ) => ( { key: 'Root/139#0', tag: 'a', attrs: { href: 'https://example.org/apply/', style } } );
const glow = rec( 'TR-030', 139, 'a {{ item.mobileFeature.tag }}', [ { property: 'box-shadow', from: null, to: '0 18px 30px -18px rgba(0,0,0,.6)' } ] );
const stub = { goRoutes: new Map(), routes: [], pages: [], site: 'x' };
const ctx = ( over = {} ) => ( {
	surface: { name: 'mega-trade' }, target: { tpl: 'Root/67#0' }, saved: {}, recordsIndex: recordIndex( [ glow ], 'D' ), links: stub,
	clientData: { inventory: [ card( 'display: block; box-shadow: rgba(0, 0, 0, 0.3) 0px 4px 10px 0px;' ) ] },
	all: { blocks: { 'cr-a': { block: 'sgs/mega-aside', attrs: {} } }, lives: { 1440: { facts: { 'cr-a': { box: { x: 0, y: 0, w: 300, h: 400 } } } } } },
	...over,
} );
const shadowRow = ( over ) => asideCard( ctx( over ), nodes ).find( ( r ) => 'aside card shadow' === r.prop );

test( 'the drawer card shadow, resting and hover, is written to the panel drawer settings and never to the shared aside', () => {
	const op = shadowRow();
	assert.equal( op.status, 'op' );
	assert.deepEqual( op.writes, [
		{ attr: 'drawerCardShadow', value: '0px 4px 10px 0px' },
		{ attr: 'drawerCardShadowColour', value: 'rgba(0, 0, 0, 0.3)' },
		{ attr: 'drawerCardShadowHover', value: '0 18px 30px -18px' },
		{ attr: 'drawerCardShadowColourHover', value: 'rgba(0,0,0,.6)' },
	] );
	assert.ok( ! op.writes.some( ( w ) => /^aside/.test( w.attr ) ), 'no asideShadow write' );
	assert.equal( op.ref, undefined, 'the item has no aside ref, so it lands on the panel' );
} );

test( 'saved panel values equal the draft: the row is equal; an aside that holds its own desktop shadow is left alone', () => {
	const saved = { drawerCardShadow: '0px 4px 10px 0px', drawerCardShadowColour: 'rgba(0, 0, 0, 0.3)', drawerCardShadowHover: '0 18px 30px -18px', drawerCardShadowColourHover: 'rgba(0,0,0,.6)' };
	assert.equal( shadowRow( { saved } ).status, 'equal' );
	const own = ctx().all;
	own.blocks[ 'cr-a' ].attrs = { asideShadow: '0 2px 6px 0', asideShadowColour: '#000' };
	assert.ok( ! shadowRow( { all: own } ).writes.some( ( w ) => /^aside/.test( w.attr ) ) );
} );

test( 'negative controls: a card with no resting shadow writes only its hover pair; a shadow list writes nothing', () => {
	const bare = shadowRow( { clientData: { inventory: [ card( 'display: block;' ) ] } } );
	assert.deepEqual( bare.writes.map( ( w ) => w.attr ), [ 'drawerCardShadowHover', 'drawerCardShadowColourHover' ] );
	const list = rec( 'TR-030', 139, 'a {{ item.mobileFeature.tag }}', [ { property: 'box-shadow', from: null, to: '0 2px 4px rgba(0,0,0,.2), 0 8px 16px rgba(0,0,0,.2)' } ] );
	assert.equal( shadowRow( { recordsIndex: recordIndex( [ list ], 'D' ) } ).status, 'no-setting' );
} );
