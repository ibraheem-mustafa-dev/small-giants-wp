// R105: the draft's mobile-drawer feature card shadow goes to the mega panel's drawer-only card shadow settings, not to the shared
// aside (which paints the desktop panel too); the card is one link: the card's button carries the address as a normal link and the
// panel's drawer-only switch drawerCardWholeLink stretches it over the card (no sgsBlockLink on the shared aside, no visualOnly). Run: node --test tests/fix-R105.test.mjs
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
	all: { blocks: { 'cr-a': { block: 'sgs/mega-aside', attrs: {} }, 'cr-b': { block: 'sgs/button', attrs: {} }, 'cr-far': { block: 'sgs/button', attrs: {} } }, lives: { 1440: { facts: { 'cr-a': { box: { x: 0, y: 0, w: 300, h: 400 } }, 'cr-b': { box: { x: 20, y: 300, w: 100, h: 40 } }, 'cr-far': { box: { x: 900, y: 0, w: 100, h: 40 } } } } } },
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

const rowOf = ( prop, over ) => asideCard( ctx( { links: { ...stub, site: 'x' }, ...over } ), nodes ).find( ( r ) => prop === r.prop );
const withBlocks = ( cb ) => { const a = ctx().all; cb( a.blocks ); return a; };

test( 'the card is one link: its button takes the address, the panel takes the whole-card switch, and the shared aside and visualOnly are never written', () => {
	const rows = asideCard( ctx(), nodes );
	const btn = rows.find( ( r ) => 'card button link' === r.prop );
	assert.equal( btn.status, 'op' );
	assert.equal( btn.ref, 'cr-b', 'the button inside the aside box, never the one outside it' );
	assert.deepEqual( btn.writes, [ { attr: 'url', value: 'https://example.org/apply/' } ] );
	assert.deepEqual( rowOf( 'drawer card whole link' ).writes, [ { attr: 'drawerCardWholeLink', value: true } ] );
	assert.equal( rowOf( 'drawer card whole link' ).ref, undefined, 'the switch lands on the panel' );
	assert.ok( ! rows.some( ( r ) => ( r.writes ?? [] ).some( ( w ) => [ 'sgsBlockLink', 'sgsBlockLinkLabel', 'asideShadowHover' ].includes( w.attr ) || 'visualOnly' === w.attr && ! w.unset ) ), 'nothing the old way' );
} );

test( 'a button that is already the link, with the switch saved, is equal; a visualOnly button is turned back into a link', () => {
	const done = withBlocks( ( b ) => { b[ 'cr-b' ].attrs = { url: 'https://example.org/apply/' }; } );
	assert.equal( rowOf( 'card button link', { all: done } ).status, 'equal' );
	assert.equal( rowOf( 'drawer card whole link', { all: done, saved: { drawerCardWholeLink: true } } ).status, 'equal' );
	const cue = withBlocks( ( b ) => { b[ 'cr-b' ].attrs = { url: 'https://example.org/apply/', visualOnly: true }; } );
	assert.deepEqual( rowOf( 'card button link', { all: cue } ).writes, [ { attr: 'visualOnly', unset: true } ] );
} );

test( 'negative controls: with several buttons only the lowest one in the card carries the link; no button inside the card, no link address, no card write nothing', () => {
	const two = withBlocks( ( b ) => { b[ 'cr-top' ] = { block: 'sgs/button', attrs: {} }; } );
	two.lives[ 1440 ].facts[ 'cr-top' ] = { box: { x: 20, y: 100, w: 100, h: 40 } };
	assert.equal( rowOf( 'card button link', { all: two } ).ref, 'cr-b' );
	const none = withBlocks( ( b ) => { delete b[ 'cr-b' ]; } );
	assert.equal( rowOf( 'drawer card whole link', { all: none } ).status, 'no-setting' );
	assert.equal( rowOf( 'card button link', { all: none } ), undefined );
	const dead = rowOf( 'aside card link', { clientData: { inventory: [ { key: 'Root/139#0', tag: 'a', attrs: { href: '#' } } ] } } );
	assert.equal( dead.status, 'no-setting' );
	assert.equal( rowOf( 'drawer card whole link', { clientData: { inventory: [ { key: 'Root/139#0', tag: 'a', attrs: { href: '#' } } ] } } ), undefined );
	assert.deepEqual( asideCard( ctx( { clientData: { inventory: [] } } ), nodes ), [] );
} );
