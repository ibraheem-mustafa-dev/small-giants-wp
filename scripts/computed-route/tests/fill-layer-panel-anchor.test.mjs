// A decorative layer the draft draws directly in a drawer's panel is anchored to that panel (lib/layer-box.mjs::anchorFor,
// ::drawnInElement; lib/fill-layer-box.mjs): the nav drawer lifts a section-anchored layer out of its body into the dialog
// (src/blocks/nav-drawer/render.php, includes/section-anchored-layers.php), so the layer's edges are measured from the whole panel
// as they are in the draft. A layer drawn inside the drawer's content keeps the content as its frame.
// Tests marked MUST FAIL fail without the code they name. Planted nodes and inventory; the framework DB is the committed one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fillLayerBox } from '../lib/fill-layer-box.mjs';
import { anchorFor, drawnInElement } from '../lib/layer-box.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const ELEMENTS = [ { key: 'Root/1#0', parentKey: null }, { key: 'Root/2#0', parentKey: 'Root/1#0' }, { key: 'Root/3#0', parentKey: 'Root/2#0' }, { key: 'Root/4#0', parentKey: 'Root/3#0' } ];
const glow = { 'z-index': 'auto', top: '0px', right: '0px', bottom: '0px', left: '0px', width: '375px', height: '900px' };
const run = ( { parent = 'sgs/nav-drawer', layer = 'Root/2#0', own = 'Root/1#0', inventory = { elements: ELEMENTS } } ) => {
	const writes = [];
	const declared = { inset: '0' };
	const st = { db, inventory, nodes: [ { name: parent, targets: [ { slot: '', finder: { tpl: own } } ] }, { name: 'sgs/decorative-image' } ], reads: { declared: { 1440: { t: declared }, 768: { t: declared }, 375: { t: declared } } } };
	const apply = ( s, rec, ref, target, prop, res ) => writes.push( ...res.writes.map( ( w ) => ( { prop, ...w } ) ) );
	const snaps = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { styles: glow } ] ) );
	fillLayerBox( { st, rec: { name: 'sgs/decorative-image', parent: 0, index: 1 }, ref: 'r', target: { id: 't', slot: '', finder: { tpl: layer } }, snaps, apply } );
	return writes.find( ( w ) => 'anchorTo' === w.attr )?.value ?? null;
};

test( 'drawnInElement: a layer is drawn in an element when its parent is that element', () => {
	assert.ok( drawnInElement( ELEMENTS, 'Root/2#0', 'Root/1#0' ) );
	assert.ok( ! drawnInElement( ELEMENTS, 'Root/4#0', 'Root/1#0' ), 'a grandchild' );
	assert.ok( ! drawnInElement( ELEMENTS, 'Root/9#0', 'Root/1#0' ), 'an element not in the inventory' );
	assert.ok( ! drawnInElement( ELEMENTS, 'Root/2#0', undefined ), 'no element of its own' );
	assert.ok( ! drawnInElement( [ { key: 'Root/2#0' } ], 'Root/2#0', undefined ), 'a layer with no recorded parent is not drawn in nothing' );
	assert.ok( ! drawnInElement( undefined, 'Root/2#0', 'Root/1#0' ), 'no inventory' );
} );

test( 'MUST FAIL: a layer drawn directly in the drawer panel takes anchorTo section; one drawn inside its content, or in another block, does not', () => {
	assert.equal( run( {} ), 'section' );
	assert.equal( run( { layer: 'Root/4#0' } ), null, 'drawn inside the content' );
	assert.equal( run( { parent: 'sgs/container' } ), null, 'another block is not lifted' );
	assert.equal( run( { inventory: {} } ), null, 'no inventory to prove it from' );
} );

test( 'anchorFor: hero and footer anchor any layer; the drawer only a layer drawn in its own element', () => {
	assert.equal( anchorFor( 'sgs/hero' ), 'section' );
	assert.equal( anchorFor( 'sgs/site-footer' ), 'section' );
	assert.equal( anchorFor( 'sgs/nav-drawer' ), null );
	assert.equal( anchorFor( 'sgs/nav-drawer', true ), 'section' );
	assert.equal( anchorFor( 'sgs/container', true ), null );
} );
