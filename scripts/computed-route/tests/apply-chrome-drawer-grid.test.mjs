// The drawer copy of a mega panel's repeated grid and aside link button (lib/apply-chrome-drawer-grid.mjs) and the card link's colours and
// picture frame the panel's drawer settings carry (lib/apply-chrome-drawer-look.mjs). The draft's drawer lists the first nine of the
// brand panel's ten tiles three across with an 8px gap, draws the sector cards two across, and draws the "View All Brands" link as a
// gold pill where the panel draws an underlined link. Synthetic skeleton and inventory in the readers' shapes, boxes as the drawer
// inventory records them at 768 and 375. Tests marked MUST FAIL fail before the rules; each carries its negative control.
// Mutation list: tests/apply-chrome-drawer-grid.mutations.json. Run: SGS_NO_SITE=1 node --test tests/apply-chrome-drawer-grid.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { drawerGridRule, drawerButtonRule } from '../lib/apply-chrome-drawer-grid.mjs';
import { drawerLookRule } from '../lib/apply-chrome-drawer-look.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [
	panel( 'about', [ { b: 'sgs/mega-aside', t: '139' } ] ),
	panel( 'sectors', [ { b: 'sgs/container', t: '158' } ] ),
	panel( 'brands', [ { b: 'sgs/gallery', t: '169', c: [ { t: '171' } ] }, { b: 'sgs/mega-aside', t: '173' } ] ),
] } ] ) } ];
const RESOLVED = { 'font-size': '15.5px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const el = ( key, parentKey, tag, o = {} ) => ( { key, parentKey, tag, words: o.words ?? '', attrs: { style: o.style ?? '' }, membership: [], resolved: { 375: { ...RESOLVED, ...( o.r ?? {} ) }, 768: { ...RESOLVED, ...( o.r ?? {} ) } }, ...( o.box ? { box: o.box } : {} ) } );
const box = ( x, y, w, h ) => ( { x, y, w, h } );
// n tiles of `w` x `h`, `per` to a row, `gap` apart, at the drawer's two widths.
const tiles = ( tpl, parent, tag, n, per, gap, w, h, r = {} ) => Array.from( { length: n }, ( _, i ) => {
	const at = { x: 34 + ( i % per ) * ( w + gap ), y: 400 + Math.floor( i / per ) * ( h + gap ) };
	return el( `Root/${ tpl }#${ i }`, parent, tag, { r, box: { 375: box( at.x, at.y, w, h ), 768: box( at.x, at.y, w, h ) } } );
} );
const GOLD = { 'background-color': 'rgb(231, 215, 104)', 'padding-top': '11px', 'padding-right': '18px', 'padding-bottom': '11px', 'padding-left': '18px', 'border-top-left-radius': '999px', 'border-top-right-radius': '999px', 'border-bottom-right-radius': '999px', 'border-bottom-left-radius': '999px' };
const inventory = [
	el( 'Root/108#0', null, 'aside' ),
	el( 'Root/134#0', 'Root/108#0', 'div' ),
	el( 'Root/139#0', 'Root/134#0', 'a', { r: { 'background-color': 'rgb(44, 62, 80)' } } ),
	el( 'Root/140#0', 'Root/139#0', 'div', { style: 'position: relative; height: 170px;', box: { 375: box( 0, 0, 307, 170 ), 768: box( 0, 0, 330, 170 ) } } ),
	el( 'Root/141#0', 'Root/140#0', 'image-slot' ),
	el( 'Root/134#2', 'Root/108#0', 'div' ),
	el( 'Root/167#0', 'Root/134#2', 'div', { r: { 'background-color': 'rgb(216, 202, 80)' } } ),
	el( 'Root/169#0', 'Root/167#0', 'div' ),
	...tiles( 171, 'Root/169#0', 'a', 9, 3, 8, 97, 64, { 'background-color': 'rgb(255, 255, 255)' } ),
	el( 'Root/173#0', 'Root/167#0', 'div', { r: { 'background-color': 'rgb(10, 126, 168)' }, style: 'color: rgb(255, 255, 255);' } ),
	el( 'Root/177#0', 'Root/173#0', 'a', { words: 'View All Brands', style: 'display: inline-flex; gap: 10px; color: rgb(44, 62, 80);', r: GOLD } ),
	el( 'Root/134#1', 'Root/108#0', 'div' ),
	el( 'Root/158#0', 'Root/134#1', 'div', { r: { 'background-color': 'rgb(216, 202, 80)' } } ),
	...tiles( 160, 'Root/158#0', 'a', 4, 2, 10, 146.5, 178 ),
	// The floating panel's own link button: the words the drawer's link carries.
	el( 'Root/85#7', 'Root/85#0', 'a', { words: 'View All Brands' } ),
];
const ctx = ( block, name, o = {} ) => ( { block, target: { tpl: o.tpl ?? 'Root/85#0' }, skeleton: o.skeleton ?? skeleton, surface: { name: `mega-${ name }` }, clientData: { inventory: o.inventory ?? inventory }, saved: o.saved ?? {}, snapshot: null, ...( o.records ? { recordsIndex: recordIndex( o.records, 'D' ) } : {} ) } );
const BAR = { columns: { desktop: 4 }, gap: { desktop: '10px' }, mediaItems: Array.from( { length: 10 }, () => ( {} ) ) };
const writes = ( rule, c ) => Object.fromEntries( rule( c ).filter( ( i ) => 'op' === i.status ).map( ( i ) => [ i.writes[ 0 ].attr, i.writes[ 0 ].value ] ) );

test( 'MUST FAIL: a brand gallery takes the drawer copy\'s three columns, 8px gap and nine visible tiles in the tablet and mobile tiers', () => {
	const r = rule => writes( rule, ctx( 'sgs/gallery', 'brands', { saved: BAR } ) );
	assert.deepEqual( r( drawerGridRule ), { columns: { tablet: 3, mobile: 3 }, gap: { tablet: '8px', mobile: '8px' }, visibleItems: { tablet: 9, mobile: 9 } } );
	assert.ok( drawerGridRule( ctx( 'sgs/gallery', 'brands', { saved: BAR } ) ).every( ( i ) => 'deep' === i.writes[ 0 ].merge ), 'the desktop tier stays' );
} );

test( 'negative controls: a gallery holding as many tiles as the drawer draws shows all; a missing box, another surface, a slot and a block other than the grid write nothing', () => {
	const all = writes( drawerGridRule, ctx( 'sgs/gallery', 'brands', { saved: { ...BAR, mediaItems: Array.from( { length: 9 }, () => ( {} ) ) } } ) );
	assert.equal( all.visibleItems, undefined );
	assert.deepEqual( all.columns, { tablet: 3, mobile: 3 } );
	const noBox = inventory.map( ( e ) => ( e.key === 'Root/171#4' ? { ...e, box: { 375: box( 0, 0, 97, 64 ) } } : e ) );
	assert.deepEqual( drawerGridRule( ctx( 'sgs/gallery', 'brands', { saved: BAR, inventory: noBox } ) ), [] );
	assert.deepEqual( drawerGridRule( ctx( 'sgs/gallery', 'header', { saved: BAR } ) ), [] );
	assert.deepEqual( drawerGridRule( { ...ctx( 'sgs/gallery', 'brands', { saved: BAR } ), target: { tpl: 'x', slot: '.a' } } ), [] );
	assert.deepEqual( drawerGridRule( ctx( 'sgs/text', 'brands', { saved: BAR } ) ), [] );
} );

test( 'MUST FAIL: the sectors grid container takes the drawer copy\'s two columns and 10px gap, and only a container laid out as a grid', () => {
	const grid = ctx( 'sgs/container', 'sectors', { saved: { layout: 'grid', gridTemplateColumns: { desktop: 'repeat(4, 1fr)' }, gap: { desktop: '14px' } } } );
	assert.deepEqual( writes( drawerGridRule, grid ), { gridTemplateColumns: { tablet: 'repeat(2, minmax(0, 1fr))', mobile: 'repeat(2, minmax(0, 1fr))' }, gap: { tablet: '10px', mobile: '10px' } } );
	assert.deepEqual( drawerGridRule( ctx( 'sgs/container', 'sectors', { saved: { layout: 'stack' } } ) ), [] );
} );

const BUTTON = { padding: { desktop: { top: '0px', right: '0px', bottom: '3px', left: '0px' } }, borderRadius: { desktop: { topLeft: '0px', topRight: '0px', bottomRight: '0px', bottomLeft: '0px' } }, borderWidth: { top: '0px', right: '0px', bottom: '2px', left: '0px' }, fontSize: { desktop: 16 }, iconGap: { desktop: '7px' } };

test( 'MUST FAIL: the aside link button takes the drawer link\'s pill shape in the tablet and mobile tiers, beside the underlined desktop look', () => {
	const w = writes( drawerButtonRule, ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: BUTTON } ) );
	const pad = { top: '11px', right: '18px', bottom: '11px', left: '18px' };
	const pill = { topLeft: '999px', topRight: '999px', bottomRight: '999px', bottomLeft: '999px' };
	const none = { top: '0px', right: '0px', bottom: '0px', left: '0px' };
	assert.deepEqual( w.padding, { tablet: pad, mobile: pad } );
	assert.deepEqual( w.borderRadius, { tablet: pill, mobile: pill } );
	assert.deepEqual( w.borderWidth, { desktop: BUTTON.borderWidth, tablet: none, mobile: none }, 'a flat width is the desktop tier, so it moves under desktop' );
	assert.deepEqual( w.fontSize, { tablet: 15.5, mobile: 15.5 } );
	assert.deepEqual( w.iconGap, { tablet: '10px', mobile: '10px' } );
	const tiered = writes( drawerButtonRule, ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: { ...BUTTON, borderWidth: { desktop: BUTTON.borderWidth } } } ) );
	assert.deepEqual( tiered.borderWidth, { tablet: none, mobile: none }, 'a tiered width gains only the drawer tiers' );
	const item = drawerButtonRule( ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: { ...BUTTON, borderWidth: { desktop: BUTTON.borderWidth } } } ) ).find( ( i ) => 'borderWidth' === i.writes?.[ 0 ].attr );
	assert.equal( item.writes[ 0 ].merge, 'deep', 'merged into the tiers the setting holds' );
	assert.equal( drawerButtonRule( ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: BUTTON } ) ).find( ( i ) => 'borderWidth' === i.writes?.[ 0 ].attr ).writes[ 0 ].merge, undefined, 'a flat width is replaced as one value' );
} );

test( 'negative controls: a button the drawer draws like the desktop one, with no matching link, or off a panel surface writes nothing', () => {
	const alike = { padding: { desktop: { top: '11px', right: '18px', bottom: '11px', left: '18px' } }, borderRadius: { desktop: { topLeft: '999px', topRight: '999px', bottomRight: '999px', bottomLeft: '999px' } }, borderWidth: { top: '0px', right: '0px', bottom: '0px', left: '0px' }, fontSize: { desktop: 15.5 }, iconGap: { desktop: '10px' } };
	assert.deepEqual( drawerButtonRule( ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: alike } ) ), [] );
	const other = inventory.map( ( e ) => ( 'Root/85#7' === e.key ? { ...e, words: 'Contact us' } : e ) );
	assert.deepEqual( drawerButtonRule( ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: BUTTON, inventory: other } ) ), [] );
	assert.deepEqual( drawerButtonRule( ctx( 'sgs/button', 'header', { tpl: 'Root/85#7', saved: BUTTON } ) ), [] );
	assert.deepEqual( drawerButtonRule( ctx( 'sgs/mega-panel', 'brands', { tpl: 'Root/85#7', saved: BUTTON } ) ), [] );
} );

test( 'MUST FAIL: the panel carries the drawer link\'s ground and words as the card link colours, and a fixed picture frame as the card\'s media height', () => {
	const brands = writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands' ) );
	assert.equal( brands.drawerCardLinkBg, '#E7D768' );
	assert.equal( brands.drawerCardLinkColour, '#2C3E50' );
	const about = writes( drawerLookRule, ctx( 'sgs/mega-panel', 'about' ) );
	assert.deepEqual( about.drawerCardMediaHeight, { tablet: '170px', mobile: '170px' } );
	assert.equal( about.drawerCardLinkBg, undefined, 'a card that is itself the link has no link of its own inside' );
	assert.equal( brands.drawerCardMediaHeight, undefined, 'a card with no fixed-height picture frame writes none' );
	const bare = inventory.map( ( e ) => ( 'Root/177#0' === e.key ? { ...e, resolved: { 375: RESOLVED, 768: RESOLVED } } : e ) );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { inventory: bare } ) ).drawerCardLinkBg, undefined, 'a link drawn with no ground of its own is no filled button' );
	const lost = inventory.map( ( e ) => ( 'Root/140#0' === e.key ? { ...e, box: { 375: box( 0, 0, 307, 170 ) } } : e ) );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'about', { inventory: lost } ) ).drawerCardMediaHeight, undefined, 'a frame with no height at a drawer width writes none' );
} );

test( 'MUST FAIL: the chrome family decides the grid and button rules with the drawer look', () => {
	const decide = ( c ) => chrome.decide( { ...c, draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), target: { ...c.target, key: 'k', ref: 'k', owns: [] }, all: { blocks: {} } } ).filter( ( i ) => 'op' === i.status ).map( ( i ) => i.writes[ 0 ].attr );
	assert.ok( decide( ctx( 'sgs/gallery', 'brands', { saved: BAR } ) ).includes( 'visibleItems' ) );
	assert.ok( decide( ctx( 'sgs/button', 'brands', { tpl: 'Root/85#7', saved: BUTTON } ) ).includes( 'iconGap' ) );
} );

// The drawer link's hover record as the handoff writes it: the ground moves to white, the words' colour sits in the `style-hover` text.
const hoverOf = ( to, text ) => ( { id: 'TR-038', mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: '177', description: 'a {{ item.ownCta }}' }, source: { code: `transition:background .25s | style-hover="transform:translateY(-2px);background:${ to };color:${ text }"` }, trigger: { type: 'hover', detail: ':hover rule (style-hover)' }, properties: [ { property: 'transform', from: null, to: 'translateY(-2px)' }, { property: 'background', from: '#E7D768', to: to } ] } );

test( 'MUST FAIL: the panel carries the drawer link\'s hover ground and, where it differs, hover words, as the card link hover colours', () => {
	const both = writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { records: [ hoverOf( '#FFFFFF', '#075E80' ) ] } ) );
	assert.equal( both.drawerCardLinkBgHover, '#FFFFFF' );
	assert.equal( both.drawerCardLinkColourHover, '#075E80' );
	const same = writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { records: [ hoverOf( '#FFFFFF', '#2C3E50' ) ] } ) );
	assert.equal( same.drawerCardLinkBgHover, '#FFFFFF' );
	assert.equal( same.drawerCardLinkColourHover, undefined, 'words that keep their resting colour on hover write none' );
	const none = writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands' ) );
	assert.equal( none.drawerCardLinkBgHover, undefined, 'no hover record, no hover colour' );
	const flat = writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { records: [ hoverOf( '#E7D768', '#2C3E50' ) ] } ) );
	assert.equal( flat.drawerCardLinkBgHover, undefined, 'a hover ground equal to the resting one writes none' );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'about', { records: [ hoverOf( '#FFFFFF', '#075E80' ) ] } ) ).drawerCardLinkBgHover, undefined, 'a card that is itself the link has no link inside' );
} );

test( 'MUST FAIL: the panel carries the ground of the drawer copy\'s repeated tile as drawerTileBg, a card grid\'s item as well as a gallery\'s', () => {
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands' ) ).drawerTileBg, '#FFFFFF' );
	const cards = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ panel( 'about', [] ), panel( 'sectors', [] ), panel( 'brands', [ { b: 'sgs/card-grid', t: '169', c: [ { t: '171' } ] }, { b: 'sgs/mega-aside', t: '173' } ] ) ] } ] ) } ];
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { skeleton: cards } ) ).drawerTileBg, '#FFFFFF', 'the item of a card grid' );
	const bordered = inventory.map( ( e ) => ( /^Root\/171#/.test( e.key ) ? { ...e, attrs: { style: 'display: block; border: 1px solid rgb(1, 2, 3);' } } : e ) );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { inventory: bordered } ) ).drawerTileBorderColour, '#010203', 'a gallery\'s tile border' );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { inventory: bordered, skeleton: cards } ) ).drawerTileBorderColour, undefined, 'the border setting paints a gallery\'s tiles only' );
	const bare = inventory.map( ( e ) => ( /^Root\/171#/.test( e.key ) ? { ...e, resolved: { 375: RESOLVED, 768: RESOLVED } } : e ) );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { inventory: bare } ) ).drawerTileBg, undefined, 'a tile with no ground of its own writes none' );
	const styled = inventory.map( ( e ) => ( /^Root\/171#/.test( e.key ) ? { ...e, resolved: { 375: RESOLVED, 768: RESOLVED }, attrs: { style: 'display: block; background: rgb(250, 250, 248);' } } : e ) );
	assert.equal( writes( drawerLookRule, ctx( 'sgs/mega-panel', 'brands', { inventory: styled } ) ).drawerTileBg, '#FAFAF8', 'a ground the draft declares in the style attribute' );
} );

test( 'MUST FAIL: a grid container pairs with the drawer copy that repeats its cards whatever block the drawer names it; two such copies name none', () => {
	const asCards = ( kids ) => [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ panel( 'about', [ { b: 'sgs/mega-aside', t: '139' } ] ), panel( 'sectors', kids ), panel( 'brands', [] ) ] } ] ) } ];
	const saved = { layout: 'grid', gridTemplateColumns: { desktop: 'repeat(4, 1fr)' }, gap: { desktop: '14px' } };
	const grid = ( kids ) => writes( drawerGridRule, ctx( 'sgs/container', 'sectors', { saved, skeleton: asCards( kids ) } ) );
	assert.deepEqual( grid( [ { b: 'sgs/card-grid', t: '158' } ] ).gridTemplateColumns, { tablet: 'repeat(2, minmax(0, 1fr))', mobile: 'repeat(2, minmax(0, 1fr))' }, 'the drawer names the copy a card grid' );
	const twoGrids = [ ...inventory, el( 'Root/150#0', 'Root/134#1', 'div' ), ...tiles( 151, 'Root/150#0', 'a', 3, 3, 8, 90, 60 ) ];
	const both = [ { b: 'sgs/card-grid', t: '150' }, { b: 'sgs/card-grid', t: '158' } ];
	assert.deepEqual( drawerGridRule( ctx( 'sgs/container', 'sectors', { saved, skeleton: asCards( both ), inventory: twoGrids } ) ), [], 'NEGATIVE: two repeating copies, none of this block: none is named' );
	const oneNamed = [ { b: 'sgs/card-grid', t: '150' }, { b: 'sgs/container', t: '158' } ];
	assert.deepEqual( writes( drawerGridRule, ctx( 'sgs/container', 'sectors', { saved, skeleton: asCards( oneNamed ), inventory: twoGrids } ) ).gridTemplateColumns, { tablet: 'repeat(2, minmax(0, 1fr))', mobile: 'repeat(2, minmax(0, 1fr))' }, 'the copy of this block is preferred' );
} );
