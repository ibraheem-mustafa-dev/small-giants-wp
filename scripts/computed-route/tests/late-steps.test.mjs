// A step that runs after Fill reads what is already there before it writes (lib/apply-late-write.mjs and the steps it covers):
// a late removal keeps what the block would otherwise paint (stray hover holds), a shadow saved whole is left alone
// (lib/shadow-setting.mjs), a value a block setting already took is not stated again (lib/part-look-item-spacing.mjs), a colour
// that follows the text colour is never a rule (lib/fill-colour-echo.mjs), what the draft's own flow needed is undone when the
// flow changes (lib/apply-drawer-pin.mjs), and part-look reads declared values as Fill does (lib/part-look-declared.mjs).
// Contacts no site. Mutation list: tests/late-steps.mutations.json. Run: node --test tests/late-steps.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { lateWrites, paintsInState, takenFrom } from '../lib/apply-late-write.mjs';
import { strayHovers } from '../lib/apply-stray.mjs';
import { itemCardHover } from '../lib/apply-chrome-cards.mjs';
import { hoverRule } from '../lib/apply-chrome-hover.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { hoverShadowWrites, isWholeShadow } from '../lib/shadow-setting.mjs';
import { itemSpacing, unusedLooks } from '../lib/part-look-item-spacing.mjs';
import { partCssWrites } from '../lib/fill-part-css.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { drawerpin } from '../lib/apply-family-drawer-pin.mjs';
import { applyDeclared, declaredFromCascade } from '../lib/part-look-declared.mjs';
import { loadChromium } from '../lib/fill-read.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );

// ---- The shared rule: what a late write takes away.

const op = ( writes, over = {} ) => ( { surface: 'home', postId: 7, ref: 'r', block: 'sgs/x', family: 'state', prop: 'p', writes, checks: [], ...over } );
const unset = ( ...attrs ) => attrs.map( ( attr ) => ( { attr, unset: true } ) );

// A calibration record whose hover settings show the block painting `painted` by itself: every hover setting on the root also
// moves it.
const record = ( settings ) => ( { elements: { '': {} }, settings: Object.fromEntries( Object.entries( settings ).map( ( [ attr, [ property, effects ] ] ) => [ attr, { slot: '', property, state: 'hover', effects: effects.map( ( e ) => `|${ e }` ) } ] ) ) } );
const paintsFor = ( block, cal, { attributes = {}, rawSnapshot = null } = {} ) => ( attr ) => paintsInState( { db, block, attributes, attr, calFor: () => cal, rawSnapshot } );

const stray = ( { block, saved, colour, cal, rawSnapshot } ) => {
	const live = { 1440: { styles: { color: colour } } };
	const [ item ] = strayHovers( { target: { ref: 'r', tpl: 'Root/1#0' }, block, saved, surface: { pairs: [] }, recordsIndex: recordIndex( [], 'D' ), db, draft: live, live, snapshot: null } );
	return lateWrites( { op: { ...item, surface: 'home', postId: 7, ref: 'r', block, family: 'state' }, saved, paints: paintsFor( block, cal, { attributes: saved, rawSnapshot } ) } );
};

test( 'MUST FAIL: a hover hold on a button whose preset paints a hover text colour is kept', () => {
	const rawSnapshot = { settings: { custom: { buttonPresets: { primary: { 'hover-text': '#D8CA50' } } } } };
	const r = stray( { block: 'sgs/button', saved: { colourTextHover: '#2C3E50', inheritStyle: 'primary' }, colour: 'rgb(44, 62, 80)', cal: record( { colourBackgroundHover: [ 'background-color', [ 'background-color' ] ] } ), rawSnapshot } );
	assert.deepEqual( r.writes, [] );
	assert.match( r.refused[ 0 ].why, /colourTextHover would lose .* paints this by itself/ );
} );

test( 'MUST FAIL: a menu colour held on a block whose own stylesheet changes it on hover is kept', () => {
	const cal = record( { navColourHover: [ 'color', [ 'color' ] ], navBgHover: [ 'background-color', [ 'background-color', 'color' ] ] } );
	const r = stray( { block: 'sgs/nav-bar-menu', saved: { navColourHover: '#111111' }, colour: 'rgb(17, 17, 17)', cal } );
	assert.equal( r.writes.length, 0 );
} );

test( 'the legitimate opposite: a copied-in hover on a block that paints nothing on hover is still removed', () => {
	const cal = record( { textColourHover: [ 'color', [ 'color' ] ], backgroundColourHover: [ 'background-color', [ 'background-color' ] ] } );
	const r = stray( { block: 'sgs/text', saved: { textColourHover: '#111111' }, colour: 'rgb(17, 17, 17)', cal } );
	assert.deepEqual( r.writes, [ { attr: 'textColourHover', unset: true } ] );
	assert.equal( r.refused.length, 0 );
} );

test( 'the rule over a case of its own: a split or carried value passes, a dropped one is refused', () => {
	const shadow = 'rgba(231, 215, 104, 0.22) 0px 0px 0px 0px';
	const split = lateWrites( { op: op( [ { attr: 'glow', value: '0 0 0 6px' }, { attr: 'glowColour', value: 'rgba(231,215,104,.22)' } ] ), saved: { glow: shadow } } );
	assert.equal( split.refused.length, 0, 'the colour is carried into the colour setting, spelt another way' );
	const dropped = lateWrites( { op: op( [ { attr: 'glow', value: '0 0 0 6px' }, { attr: 'other', value: true } ] ), saved: { glow: shadow }, paints: () => false } );
	assert.deepEqual( dropped.writes, [ { attr: 'other', value: true } ], 'only the write that takes something goes; a painted-nothing state does not excuse a part dropped from a value still written' );
	const renamed = lateWrites( { op: op( [ ...unset( 'hideOn' ), { attr: 'awayOn', value: { desktop: 'on' } } ] ), saved: { hideOn: { desktop: 'on' } } } );
	assert.equal( renamed.refused.length, 0 );
	const tiered = { base: { values: { delay: 120 } }, devices: { mobile: { delay: 120 } } };
	assert.equal( lateWrites( { op: op( [ { attr: 'motion', value: { base: { values: { delay: 120 } } } } ] ), saved: { motion: tiered } } ).refused.length, 0, 'a tier the base states' );
	assert.equal( lateWrites( { op: op( [ { attr: 'motion', value: { v: 1 } } ] ), saved: { motion: { v: 1, hover: { translateY: -4 } } } } ).refused.length, 1, 'a dropped key' );
	assert.equal( lateWrites( { op: op( unset( 'motion' ), { checks: [ { width: 1440 } ] } ), saved: { motion: { v: 1 } } } ).refused.length, 0, 'a write the page is read after' );
	assert.equal( lateWrites( { op: op( unset( 'motion' ), { family: 'ruling' } ), saved: { motion: { v: 1 } } } ).refused.length, 0 );
} );

test( 'a value Fill holds on purpose is changed only by a write naming a draft record', () => {
	const held = () => ( { after: 'ink', how: 'fill-state-hold', hold: 'held at the resting value' } );
	const change = [ { attr: 'textColourHover', value: 'primary' } ];
	const refused = lateWrites( { op: op( change ), saved: { textColourHover: 'ink' }, record: held } );
	assert.match( refused.refused[ 0 ].why, /held on purpose \(fill-state-hold/ );
	assert.equal( lateWrites( { op: op( change, { record: 'TR-1' } ), saved: { textColourHover: 'ink' }, record: held } ).refused.length, 0 );
	assert.equal( lateWrites( { op: op( change ), saved: { textColourHover: 'paper' }, record: held } ).refused.length, 0, 'the saved value is no longer the one Fill left: its record says nothing' );
	assert.deepEqual( takenFrom( 'rgb(0, 0, 0)', 'paper' ), [], 'a lone colour becoming a token is a change' );
} );

// ---- A shadow saved whole.

const rec = ( id, tpl, props ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description: 'a' }, trigger: { type: 'hover', detail: ':hover rule' }, duration_ms: 350, easing: 'ease', properties: props } );
const rawSnapshot = { settings: { custom: { easing: {}, duration: { fast: '250ms' } } } };
const cardCtx = ( block, saved, glow = '0 12px 24px -12px rgba(0,0,0,.3)' ) => ( { db, rawSnapshot, block, saved, target: { ref: 'g', tpl: 'Root/98#0' }, surface: { pairs: [ { ref: 'g', tpl: 'Root/98#0' } ] }, all: { blocks: { g: {} } }, recordsIndex: recordIndex( [ rec( 'TR-019', 99, [ { property: 'transform', from: null, to: 'translateY(-6px)' }, { property: 'box-shadow', from: null, to: glow } ] ) ], 'D' ) } );
const written = ( items ) => Object.fromEntries( items.flatMap( ( i ) => i.writes ?? [] ).map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: the gallery\'s shadow saved whole is left alone', () => {
	const w = written( itemCardHover( cardCtx( 'sgs/gallery', { shadowHover: 'rgba(0, 0, 0, 0.3) 0px 12px 24px -12px' } ) ) );
	assert.ok( ! ( 'shadowHover' in w ) && ! ( 'shadowHoverColour' in w ) );
	assert.ok( 'sgsMotion' in w, 'the movement is still written' );
} );

test( 'MUST FAIL: with nothing saved the colour goes to the colour setting the block really has', () => {
	const w = written( itemCardHover( cardCtx( 'sgs/gallery', {} ) ) );
	assert.equal( w.shadowHover, '0 12px 24px -12px' );
	assert.equal( w.shadowHoverColour, 'rgba(0,0,0,.3)' );
} );

test( 'the drawer\'s brand gallery rule leaves a whole saved shadow too', () => {
	const tile = rec( 'TR-019', 99, [ { property: 'transform', from: null, to: 'scale(1.05)' }, { property: 'box-shadow', from: null, to: '0 12px 24px -12px rgba(0,0,0,.3)' }, { property: 'border-color', from: null, to: '#000' } ] );
	const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '90', c: [ { b: 'sgs/mega-panel', t: '98', c: [ { b: 'sgs/gallery', t: '99' } ] } ] } ] ) } ];
	const run = ( saved ) => written( hoverRule( { db, block: 'sgs/gallery', saved, target: { ref: 'g', tpl: 'Root/98#0' }, surface: { name: 'mega-brands' }, skeleton, recordsIndex: recordIndex( [ tile ], 'D' ) } ) );
	const free = run( {} );
	assert.equal( free.scaleHover, '1.05' );
	assert.equal( free.shadowHoverColour, 'rgba(0,0,0,.3)' );
	assert.ok( ! ( 'shadowHover' in run( { shadowHover: 'rgba(0, 0, 0, 0.3) 0px 12px 24px -12px' } ) ) );
} );

test( 'a hover shadow over cases of its own: a zero hold is written over, a block with no colour setting writes nothing', () => {
	const names = new Set( [ 'cardShadowHover', 'cardShadowColourHover', 'lone' ] );
	const value = '0 4px 8px rgba(1,2,3,.4)';
	assert.equal( hoverShadowWrites( { saved: { cardShadowHover: 'rgba(0, 0, 0, 0.2) 0px 0px 0px 0px' }, attr: 'cardShadowHover', names, value } ).writes.length, 2 );
	assert.deepEqual( hoverShadowWrites( { saved: {}, attr: 'lone', names, value } ).writes, [] );
	assert.match( hoverShadowWrites( { saved: {}, attr: 'lone', names, value } ).noColour, /no colour setting/ );
	assert.equal( isWholeShadow( '0 4px 8px' ), false, 'a shape alone is half a shadow' );
} );

// ---- A value a block setting already took.

const row = ( top, bottom, line = '1px' ) => ( { styles: { 'padding-top': top, 'padding-bottom': bottom, 'border-bottom-width': line, 'border-bottom-style': '0px' === line ? 'none' : 'solid', 'border-bottom-color': 'rgb(1, 2, 3)' } } );
const SPEC = { item: 'item', list: 'panelBody', gap: 'panelBodyGap', padding: 'panelBodyPadding', lines: 'separators' };
const spacingReads = ( r ) => ( { item: perW( [ r, r ] ), panelBody: perW( [ { styles: { display: 'block', 'padding-top': '0px' } } ] ) } );
const box = ( top, right, bottom, left ) => perW( { top, right, bottom, left } );
const cartLooks = ( padding, more = [] ) => [ { surface: 'bag', block: 'sgs/cart', part: 'item', selector: '.sgs-cart__item', property: 'padding', draft: padding, state: 'rest' }, ...more ];
const cartCss = ( looks ) => {
	const flat = [ { name: 'sgs/cart', attributes: {} } ];
	partCssWrites( { looks, nodes: [ { index: 0, name: 'sgs/cart', parent: null, targets: [ { id: '0:', slot: '' } ] } ], flat, refOf: () => 'n', reads: { widths: perW( { '0:': { styles: { 'font-size': '16px' } } } ) }, db, unmapped: [], sheet: () => [] } );
	return flat[ 0 ].attributes.sgsCustomCss ?? '';
};
const spaced = ( r ) => itemSpacing( { block: 'sgs/cart', spec: SPEC, reads: spacingReads( r ), db } );

test( 'MUST FAIL: the row padding the list gap holds is not written on the rows again', () => {
	const used = spaced( row( '16px', '16px' ) ).used;
	assert.equal( cartCss( unusedLooks( cartLooks( box( 16, 0, 16, 0 ) ), used ) ), '' );
	assert.match( cartCss( unusedLooks( cartLooks( box( 16, 8, 16, 8 ) ), used ) ), /padding: 0 8px 0 8px/, 'a side no setting took stays' );
} );

test( 'the line the Separators setting draws is not drawn again, and rows the setting does not space keep their padding', () => {
	const lines = [ 'border-width', 'border-style', 'border-color' ].map( ( property ) => ( { surface: 'bag', block: 'sgs/cart', part: 'item', selector: '.sgs-cart__item', property, draft: 'border-width' === property ? box( 0, 0, 1, 0 ) : perW( 'border-style' === property ? 'solid' : '#010203' ), state: 'rest' } ) );
	const out = unusedLooks( lines, spaced( row( '16px', '16px' ) ).used );
	assert.deepEqual( out.map( ( l ) => !! ( l.used || l.usedAll ) ), [ true, true, true ] );
	assert.doesNotMatch( cartCss( out ), /border/ );
	const unpadded = spaced( row( '0px', '0px' ) );
	assert.equal( unpadded.used, null );
	assert.match( cartCss( unusedLooks( cartLooks( box( 4, 0, 4, 0 ) ), unpadded.used ) ), /padding: 4px 0 4px 0/ );
} );

// ---- A colour that follows the text colour.

const BURGER = '.sgs-nav-bar-menu__burger';
const BAR = `${ BURGER } > .sgs-nav-bar-menu__burger-bar`;
const ext = [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: 'sgs/nav-bar-menu', attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const burgerDb = openDb( fixtureDb( { blocks: [ { slug: 'sgs/nav-bar-menu', title: 'Menu', category: 'sgs', type: 'dynamic' } ], block_attributes: ext } ) );
const burger = ( { bar = 'rgb(10, 126, 168)', attributes = { burgerColour: 'brand-blue' } } = {} ) => {
	const flat = [ { name: 'sgs/nav-bar-menu', attributes: { ...attributes }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/nav-bar-menu', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ BURGER }`, index: 0, slot: BURGER, finder: 'b' }, { id: `0:${ BAR }`, index: 0, slot: BAR, finder: 'c' } ] } ];
	const at = ( styles ) => ( { rect: { x: 0, y: 0, w: 20, h: 2 }, styles: { display: 'block', ...styles }, layoutDisplay: 'block' } );
	const reads = { widths: perW( { '0:': at( {} ), [ `0:${ BURGER }` ]: at( { color: 'rgb(10, 126, 168)' } ), [ `0:${ BAR }` ]: at( { 'background-color': bar } ) } ), sweep: {} };
	const cal = { settings: { burgerColour: { slot: BURGER, property: 'color', reaches: [ BURGER, BAR ] } }, elements: { '': perW( {} ), [ BURGER ]: perW( {} ), [ BAR ]: perW( {} ) } };
	const unmapped = [ { node: 'n0', block: 'sgs/nav-bar-menu', slot: BAR, state: null, property: 'background-color', value: bar, reason: 'no-setting: none; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: none | 5 judges: nothing written' } ];
	const r = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, db: burgerDb, unmapped, calFor: () => cal, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'header', date: '2026-12-23' } );
	return { css: flat[ 0 ].attributes.sgsCustomCss ?? '', r };
};

test( 'MUST FAIL: the burger lines that follow the button\'s text colour get no rule', () => {
	const { css, r } = burger();
	assert.equal( css, '' );
	assert.match( r.answered[ 0 ].settledDetail, /follows the text colour .* burgerColour/ );
} );

test( 'lines of another colour, and lines with no saved text colour to follow, keep their rule', () => {
	assert.match( burger( { bar: 'rgb(200, 0, 0)' } ).css, /background-color/ );
	assert.match( burger( { attributes: {} } ).css, /background-color/ );
} );

// ---- What the draft's own flow needed.

const kids = [ { oy: 'visible', g: '0', s: '0', pos: 'relative' }, { oy: 'auto', g: '1', s: '1', pos: 'relative' }, { oy: 'visible', g: '0', s: '0', pos: 'relative' } ];
const PANEL = 'linear-gradient(165deg, rgb(14, 139, 184) 0%, rgb(10, 126, 168) 45%, rgb(7, 94, 128) 100%)';
const inPanel = ( index, fill = 'rgba(0, 0, 0, 0)', image = PANEL, pos = 'fixed' ) => ( { box: { x: 328, y: 1 === index ? 76 : 815, w: 440, h: 1 === index ? 739 : 85 }, styles: { 'background-color': fill }, flow: { own: { display: 'block', kids: [] }, parent: { display: 'flex', fd: 'column', pos, index, kids, ground: { colour: 'rgba(0, 0, 0, 0)', image, x: 328, y: 0, w: 440, h: 900 } } } } );
const pin = ( facts, saved, block = 'sgs/container' ) => drawerpin.decide( { db, block, saved, target: { tpl: 'Root/196#0' }, draft: { 768: facts }, live: {} } ).filter( ( i ) => 'op' === i.status && 'position' !== i.prop );

test( 'MUST FAIL: the old scroller loses its zero min-height when the drawer body scrolls instead', () => {
	const [ item ] = pin( inPanel( 1 ), { minHeight: { tablet: '0px' } } );
	assert.deepEqual( item.writes, [ { attr: 'minHeight', unset: true } ] );
	assert.deepEqual( item.checks, [ { width: 768, prop: 'min-height', want: 'auto' } ] );
	assert.equal( lateWrites( { op: { ...item, postId: 7, ref: 'r', family: 'drawerpin' }, saved: { minHeight: { tablet: '0px' } } } ).refused.length, 0 );
} );

test( 'MUST FAIL: the pinned see-through band takes the solid colour the draft shows, resting and hover', () => {
	const [ item ] = pin( inPanel( 2, 'rgba(5, 60, 84, 0.5)' ), { backgroundColour: '#053C5480', backgroundColourHover: '#053C5480' } );
	assert.deepEqual( item.writes, [ { attr: 'backgroundColour', value: '#06506E' }, { attr: 'backgroundColourHover', value: '#06506E' } ] );
	assert.deepEqual( item.checks, [ { width: 768, prop: 'background-color', want: 'rgb(6, 80, 110)' } ] );
} );

test( 'a min-height the draft chose, a scroller outside a fixed panel and a solid band are left; an unreadable ground is reported', () => {
	assert.deepEqual( pin( inPanel( 1 ), { minHeight: { tablet: '200px' } } ), [] );
	assert.deepEqual( pin( inPanel( 1, undefined, PANEL, 'static' ), { minHeight: { tablet: '0px' } } ), [] );
	assert.deepEqual( pin( inPanel( 2, 'rgb(5, 60, 84)' ), { backgroundColour: '#053C54' } ), [] );
	const [ said ] = drawerpin.decide( { db, block: 'sgs/container', saved: { backgroundColour: '#053C5480' }, target: { tpl: 'Root/196#0' }, draft: { 768: inPanel( 2, 'rgba(5, 60, 84, 0.5)', 'radial-gradient(red, blue)' ) }, live: {} } ).filter( ( i ) => 'no-setting' === i.status );
	assert.match( said.why, /see-through band/ );
} );

// ---- Part-look reads declared values as Fill does.

test( 'MUST FAIL: a border the browser rounds keeps its declared width, and the cascade\'s winner is read, not the first rule', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		await page.setContent( '<style>:root{--ink:#123456}.a{width:300px}.card .a{width:200px;border:1.5px solid var(--ink)}</style><div class="card"><div class="a">x</div><img width="800" src="data:,"></div>' );
		const read = ( tag, key ) => page.$eval( `.card > ${ tag }`, ( el, k ) => ( { key: k, tag: el.tagName.toLowerCase(), styles: { 'border-top-width': getComputedStyle( el ).borderTopWidth, 'border-top-color': getComputedStyle( el ).borderTopColor, width: getComputedStyle( el ).width, 'decl:width': 'img' === el.tagName.toLowerCase() ? '' : '300px' } } ), key );
		const found = { card: [ await read( 'div', 'div:0>div:0' ) ], shot: [ await read( 'img', 'div:0>img:1' ) ] };
		assert.equal( found.card[ 0 ].styles[ 'border-top-width' ], '1px' );
		await declaredFromCascade( { page, found, spec: { parts: {} } } );
		const s = found.card[ 0 ].styles;
		assert.equal( s[ 'border-top-width' ], '1.5px' );
		assert.equal( s[ 'decl:width' ], '200px' );
		assert.equal( s[ 'border-top-color' ], 'rgb(18, 52, 86)', 'a colour stays computed' );
		assert.equal( found.shot[ 0 ].styles[ 'decl:width' ], '', 'an image\'s file size is no stated width' );
	} finally {
		await browser.close();
	}
} );

test( 'declared values over cases of their own: a line pitch stays, a length further than rounding stays computed', () => {
	const item = applyDeclared( { tag: 'p', styles: { 'line-height': '22px', 'decl:line-height': '', 'margin-top': '10px' } }, { 'line-height': '21.5px', 'margin-top': '30px' }, { linePitch: true } );
	assert.deepEqual( item.styles, { 'line-height': '22px', 'decl:line-height': '', 'margin-top': '10px' } );
	// A line width is taken from its declared value only where the computed one is that value snapped to whole pixels.
	const lined = applyDeclared( { tag: 'p', styles: { 'border-top-width': '1px' } }, { 'border-top-width': '4.5px' } );
	assert.deepEqual( lined.styles, { 'border-top-width': '1px' } );
} );
