// A draft drawer that scrolls its middle between a header and a footer band (lib/apply-drawer-pin.mjs, lib/apply-family-drawer-pin.mjs):
// the nav drawer takes `chromeSticky` and the footer's container takes `pinEdge` 'bottom' where the draft's flex column pins it.
// Planted facts shaped like lib/apply-read.mjs::factsOf's `flow`: the Indus draft's panel (position fixed, flex column, overflow hidden)
// holds two absolutely drawn rings, a header row that does not shrink, the scrolling region (flex 1, overflow-y auto) and the footer.
import assert from 'node:assert/strict';
import test from 'node:test';
import { drawerpin } from '../lib/apply-family-drawer-pin.mjs';
import { FAMILIES } from '../lib/apply-families.mjs';
import { chromeStickyItem, footerPinItem, isFooterBand, scrolls } from '../lib/apply-drawer-pin.mjs';

const ring = { oy: 'visible', g: '0', s: '1', pos: 'absolute', h: 380 };
const header = { oy: 'visible', g: '0', s: '0', pos: 'relative', h: 76 };
const middle = { oy: 'auto', g: '1', s: '1', pos: 'relative', h: 600 };
const footer = { oy: 'visible', g: '0', s: '0', pos: 'relative', h: 85 };
const KIDS = [ ring, ring, header, middle, footer ];
const PANEL = { display: 'flex', fd: 'column', pos: 'fixed', oy: 'hidden' };
const drawn = { w: 375, h: 812 };

// The panel's own read: its children are the column.
const panelAt = ( kids = KIDS ) => ( { box: drawn, flow: { own: { ...PANEL, kids }, parent: { display: 'block', fd: 'row', pos: 'static', oy: 'visible', index: 0, kids: [] } }, styles: {} } );
// The footer's read: its parent is the panel.
const footerAt = ( { kids = KIDS, index = 4, parent = PANEL, box = drawn, pos = 'relative' } = {} ) => ( { box, flow: { own: { display: 'block', fd: 'row', pos, oy: 'visible', kids: [] }, parent: { ...parent, index, kids } }, styles: { position: pos, bottom: 'auto' } } );
const gone = { box: { w: 0, h: 0 }, flow: panelAt().flow, styles: {} };
const stuck = { styles: { position: 'sticky', bottom: '0px' } };
const flowing = { styles: { position: 'relative', bottom: 'auto' } };
const target = { ref: 'cr-ref-x-7', tpl: 'Root/7#0' };
const widthsOf = ( f, hidden = f ) => ( { 1440: hidden, 768: f, 375: f } );

test( 'scrolls: a child that grows and scrolls in flow is the region; a fixed ring, a plain row and a grower that does not scroll are not', () => {
	assert.ok( scrolls( middle ) );
	assert.ok( ! scrolls( ring ) && ! scrolls( header ) && ! scrolls( { ...middle, oy: 'visible' } ) && ! scrolls( { ...middle, g: '0' } ) && ! scrolls( { ...middle, pos: 'fixed' } ) && ! scrolls( null ) );
} );

test( 'MUST FAIL: chromeSticky is written for a panel that scrolls a middle region, at the widths it is drawn', () => {
	const [ item ] = chromeStickyItem( { draft: widthsOf( panelAt(), gone ), saved: {}, block: 'sgs/nav-drawer' } );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes, [ { attr: 'chromeSticky', value: true } ] );
	assert.match( item.why, /375, 768/ );
	// Negative controls: a panel with no scrolling region, a region that does not grow, a row panel, another block, nothing drawn.
	const none = ( kids ) => chromeStickyItem( { draft: widthsOf( panelAt( kids ) ), saved: {}, block: 'sgs/nav-drawer' } );
	assert.deepEqual( none( [ ring, header, footer ] ), [] );
	assert.deepEqual( none( [ header, { ...middle, g: '0' }, footer ] ), [] );
	const row = { ...panelAt(), flow: { own: { ...PANEL, fd: 'row', kids: KIDS }, parent: null } };
	assert.deepEqual( chromeStickyItem( { draft: widthsOf( row ), saved: {}, block: 'sgs/nav-drawer' } ), [] );
	assert.deepEqual( chromeStickyItem( { draft: widthsOf( panelAt() ), saved: {}, block: 'sgs/container' } ), [] );
	assert.deepEqual( chromeStickyItem( { draft: widthsOf( gone ), saved: {}, block: 'sgs/nav-drawer' } ), [] );
} );

test( 'chromeSticky: a panel scrolling at one drawn width only is not written; an already saved setting is equal', () => {
	const flat = panelAt( [ header, footer ] );
	assert.deepEqual( chromeStickyItem( { draft: { 1440: gone, 768: flat, 375: panelAt() }, saved: {}, block: 'sgs/nav-drawer' } ), [] );
	assert.equal( chromeStickyItem( { draft: widthsOf( panelAt() ), saved: { chromeSticky: true }, block: 'sgs/nav-drawer' } )[ 0 ].status, 'equal' );
	assert.equal( chromeStickyItem( { draft: widthsOf( panelAt() ), saved: { chromeSticky: false }, block: 'sgs/nav-drawer' } )[ 0 ].status, 'op' );
} );

test( 'isFooterBand: the child after the scrolling region of a fixed flex column that does not shrink', () => {
	assert.ok( isFooterBand( footerAt() ) );
	// Negative controls: before the region, in a panel that is not fixed, in a row, a shrinking child, a scrolling child, an out of flow child.
	assert.ok( ! isFooterBand( footerAt( { index: 2 } ) ) );
	assert.ok( ! isFooterBand( footerAt( { parent: { ...PANEL, pos: 'absolute' } } ) ) );
	assert.ok( ! isFooterBand( footerAt( { parent: { ...PANEL, fd: 'row' } } ) ) );
	assert.ok( ! isFooterBand( footerAt( { kids: [ ring, ring, header, middle, { ...footer, s: '1' } ] } ) ) );
	assert.ok( ! isFooterBand( footerAt( { kids: [ ring, ring, header, middle, { ...footer, oy: 'auto', g: '1' } ] } ) ) );
	assert.ok( ! isFooterBand( footerAt( { kids: [ ring, ring, header, middle, { ...footer, pos: 'absolute' } ] } ) ) );
	assert.ok( ! isFooterBand( { box: drawn, styles: {} } ) );
} );

test( 'MUST FAIL: the footer container pins to the bottom at each drawn width; the desktop width where the panel is not drawn is left unset', () => {
	const [ item ] = footerPinItem( { target, draft: widthsOf( footerAt(), gone ), live: widthsOf( flowing ), saved: {}, block: 'sgs/container' } );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes, [ { attr: 'pinEdge', value: { tablet: 'bottom', mobile: 'bottom' } } ] );
	assert.deepEqual( item.checks, [ { width: 375, prop: 'position', want: 'sticky' }, { width: 768, prop: 'position', want: 'sticky' } ] );
	// A width where it is drawn and not pinned by the column is set to none.
	const some = footerPinItem( { target, draft: { 1440: footerAt( { index: 2 } ), 768: footerAt(), 375: footerAt() }, live: widthsOf( flowing ), saved: {}, block: 'sgs/container' } )[ 0 ];
	assert.deepEqual( some.writes[ 0 ].value, { desktop: 'none', tablet: 'bottom', mobile: 'bottom' } );
} );

test( 'footer pin: a live block already sticky at the bottom is equal; an element that is not a footer band, or another block, writes nothing', () => {
	assert.equal( footerPinItem( { target, draft: widthsOf( footerAt() ), live: widthsOf( stuck ), saved: {}, block: 'sgs/container' } )[ 0 ].status, 'equal' );
	assert.equal( footerPinItem( { target, draft: widthsOf( footerAt() ), live: widthsOf( { styles: { position: 'sticky', bottom: 'auto' } } ), saved: {}, block: 'sgs/container' } )[ 0 ].status, 'op' );
	assert.deepEqual( footerPinItem( { target, draft: widthsOf( footerAt( { index: 2 } ) ), live: widthsOf( flowing ), saved: {}, block: 'sgs/container' } ), [] );
	assert.deepEqual( footerPinItem( { target, draft: widthsOf( footerAt() ), live: widthsOf( flowing ), saved: {}, block: 'sgs/button' } ), [] );
	assert.deepEqual( footerPinItem( { target, draft: widthsOf( { styles: {} } ), live: widthsOf( flowing ), saved: {}, block: 'sgs/container' } ), [] );
} );

test( 'MUST FAIL: the family is in the applier\'s list and asks for the bottom offset; it reads both items', () => {
	assert.ok( FAMILIES.includes( drawerpin ) );
	assert.ok( drawerpin.props.includes( 'bottom' ) && drawerpin.props.includes( 'position' ) );
	const ctx = { target, draft: widthsOf( footerAt() ), live: widthsOf( flowing ), saved: {}, block: 'sgs/container' };
	assert.equal( drawerpin.decide( ctx )[ 0 ].writes[ 0 ].attr, 'pinEdge' );
	assert.equal( drawerpin.decide( { ...ctx, draft: widthsOf( panelAt() ), block: 'sgs/nav-drawer' } )[ 0 ].writes[ 0 ].attr, 'chromeSticky' );
} );
