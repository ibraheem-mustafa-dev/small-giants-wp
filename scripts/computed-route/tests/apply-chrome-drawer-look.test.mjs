// The drawer copy of a mega panel takes the draft drawer panel's look through the panel's drawer-only settings
// (lib/apply-chrome-drawer-look.mjs): the shell's ground, corners, padding and shadow; a link row's number, label and line colours
// and sizes; the feature card's ground, description colour and place; a logo tile's border colour; and the drawer menu's
// sub-list ground and mega body padding from the boxes between the row and the shell; and every other drawer setting the framework
// database places on a located part (a card's tag and title type, corners, gap; the row's arrow), where the copy states it. The n-th mega-panel node of the
// drawer skeleton is the n-th copy of its draft element. Synthetic skeleton and inventory in the readers' shapes. Tests marked
// MUST FAIL fail before the rule; each carries its negative control. Mutation list: tests/apply-chrome-drawer-look.mutations.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { drawerLookRule } from '../lib/apply-chrome-drawer-look.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [
	panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ),
	panel( 'sectors', [ { b: 'sgs/card-grid', t: '158' } ] ),
	panel( 'brands', [ { b: 'sgs/gallery', t: '169', c: [ { t: '171' } ] }, { b: 'sgs/mega-aside', t: '173' } ] ),
] } ] ) } ];
const SHELL = { 'background-image': 'linear-gradient(135deg, rgb(235, 221, 120) 0%, rgb(216, 202, 80) 100%)', 'border-top-left-radius': '22px', 'padding-top': '14px', 'padding-right': '14px', 'padding-bottom': '14px', 'padding-left': '14px', 'box-shadow': 'rgba(0, 0, 0, 0.6) 0px 24px 40px -28px', 'font-size': '19px' };
const el = ( key, parentKey, tag, o = {} ) => ( { key, parentKey, tag, words: o.words ?? '', attrs: { style: o.style ?? '' }, membership: o.m ?? [], resolved: { 375: { 'font-size': o.size ?? '19px', ...( o.r ?? {} ) } } } );
const ZERO = { top: '0px', right: '0px', bottom: '0px', left: '0px' };
const LOOP = [ { kind: 'sc-if', value: '{{ open }}', tpl: '107' }, { kind: 'sc-for', list: '{{ items }}', as: 'item', tpl: '123' } ];
const IN_PANEL = [ ...LOOP, { kind: 'sc-if', value: '{{ item.hasPanel }}', tpl: '132' } ];
const inventory = [
	el( 'Root/108#0', null, 'aside' ),
	el( 'Root/124#1', 'Root/108#0', 'div', { m: LOOP } ),
	el( 'Root/133#0', 'Root/124#1', 'div', { m: IN_PANEL, r: { 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' } } ),
	el( 'Root/134#0', 'Root/133#0', 'div', { m: IN_PANEL, r: { 'background-color': 'rgba(0, 0, 0, 0)' } } ),
	el( 'Root/135#0', 'Root/134#0', 'div', { m: IN_PANEL, r: { 'padding-top': '2px', 'padding-right': '0px', 'padding-bottom': '20px', 'padding-left': '0px' } } ),
	el( 'Root/137#0', 'Root/135#0', 'div', { m: IN_PANEL, r: SHELL, style: 'color: rgb(44, 62, 80);' } ),
	el( 'Root/139#0', 'Root/137#0', 'a', { r: { 'background-color': 'rgb(44, 62, 80)', width: '307px' }, style: 'color: rgb(255, 255, 255);' } ),
	el( 'Root/140#0', 'Root/139#0', 'div', { r: { width: '307px' }, style: 'position: relative; height: 170px;' } ),
	el( 'Root/141#0', 'Root/140#0', 'image-slot', { r: { width: '307px' } } ),
	el( 'Root/142#0', 'Root/140#0', 'span', { words: 'Since 1962', style: 'position: absolute; left: 12px; top: 12px; color: rgb(44, 62, 80);' } ),
	el( 'Root/145#0', 'Root/139#0', 'div', { words: 'Six decades' } ),
	el( 'Root/146#0', 'Root/139#0', 'div', { words: 'From a small shop', style: 'color: rgb(220, 228, 234);' } ),
	el( 'Root/147#0', 'Root/139#0', 'span', { r: { width: '40px', height: '40px', 'border-top-left-radius': '50%' } } ),
	el( 'Root/148#0', 'Root/147#0', 'span', { r: { width: '15px', height: '15px' } } ),
	el( 'Root/149#0', 'Root/137#0', 'div', { r: { 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' } } ),
	el( 'Root/151#0', 'Root/149#0', 'a' ),
	el( 'Root/152#0', 'Root/151#0', 'span', { words: '01', size: '14px', style: 'color: rgb(7, 94, 128);' } ),
	el( 'Root/153#0', 'Root/151#0', 'span' ),
	el( 'Root/154#0', 'Root/153#0', 'span', { words: 'Our Story', size: '17.5px' } ),
	el( 'Root/155#0', 'Root/153#0', 'span', { words: 'Six decades of family', size: '15px', style: 'color: rgb(58, 69, 83);' } ),
	el( 'Root/134#1', 'Root/108#0', 'div' ),
	el( 'Root/158#0', 'Root/134#1', 'div', { r: { ...SHELL, 'padding-top': '12px', 'padding-right': '12px', 'padding-bottom': '12px', 'padding-left': '12px' } } ),
	el( 'Root/134#2', 'Root/108#0', 'div' ),
	el( 'Root/167#0', 'Root/134#2', 'div', { r: { 'background-color': 'rgb(216, 202, 80)', 'border-top-left-radius': '22px' } } ),
	el( 'Root/169#0', 'Root/167#0', 'div' ),
	el( 'Root/171#0', 'Root/169#0', 'a', { style: 'display: block; border: 1.5px solid rgba(255, 255, 255, 0.75);' } ),
	el( 'Root/173#0', 'Root/167#0', 'div', { r: { 'background-color': 'rgb(10, 126, 168)' }, style: 'color: rgb(255, 255, 255);' } ),
	el( 'Root/175#0', 'Root/173#0', 'span', { words: 'Own Brands' } ),
	el( 'Root/176#0', 'Root/173#0', 'div', { words: 'Our own labels', style: 'color: rgb(227, 239, 244);' } ),
	el( 'Root/177#0', 'Root/173#0', 'a', { words: 'See all brands', style: 'color: rgb(44, 62, 80);' } ),
];
const ctx = ( name, o = {} ) => ( { block: 'sgs/mega-panel', target: { tpl: 'Root/85#0' }, skeleton, surface: { name: `mega-${ name }` }, clientData: { inventory: o.inventory ?? inventory }, saved: o.saved ?? {}, snapshot: null } );
const writes = ( name, o ) => Object.fromEntries( drawerLookRule( ctx( name, o ) ).filter( ( i ) => 'op' === i.status ).map( ( i ) => [ i.writes[ 0 ].attr, i.writes[ 0 ].value ] ) );

test( 'MUST FAIL: a links panel takes the draft drawer shell, link rows and feature card as its drawer settings', () => {
	assert.deepEqual( writes( 'about' ), {
		drawerBgGradient: SHELL[ 'background-image' ], drawerShellRadius: '22px', drawerShellPadding: { top: '14px', right: '14px', bottom: '14px', left: '14px' }, drawerShellShadow: '0px 24px 40px -28px', drawerShellShadowColour: 'rgba(0, 0, 0, 0.6)',
		drawerLinkNumColour: '#075E80', drawerLinkNumFontSize: 14, drawerLinkNumFontSizeUnit: 'px', drawerLinkLabelColour: '#2C3E50', drawerLinkLabelFontSize: 17.5, drawerLinkLabelFontSizeUnit: 'px', drawerLinkDescColour: '#3A4553', drawerLinkDescFontSize: 15, drawerLinkDescFontSizeUnit: 'px',
		drawerCardBg: '#2C3E50', drawerCardDescColour: '#DCE4EA', drawerAsideOrder: 'first', drawerCardLayout: 'stacked-overlay',
		groupPadding: { tablet: ZERO, mobile: ZERO },
	} );
	const pad = drawerLookRule( ctx( 'about' ) ).find( ( i ) => 'groupPadding' === i.prop );
	assert.equal( pad.writes[ 0 ].merge, 'deep', 'the floating panel\'s desktop tier is kept' );
} );

test( 'MUST FAIL: the n-th panel reads the n-th copy: a cards panel its own shell only, a brands panel a plain ground, its tile border and its card text outside the link', () => {
	assert.deepEqual( writes( 'sectors' ).drawerShellPadding, { top: '12px', right: '12px', bottom: '12px', left: '12px' } );
	assert.equal( Object.keys( writes( 'sectors' ) ).some( ( k ) => /^drawer(Link|Card|Tile)/.test( k ) ), false, 'no rows, card or tiles drawn' );
	const b = writes( 'brands' );
	assert.equal( b.drawerBg, '#D8CA50' );
	assert.equal( 'drawerBgGradient' in b, false );
	assert.equal( b.drawerTileBorderColour, '#FFFFFFBF' );
	assert.equal( b.drawerCardBg, '#0A7EA8' );
	assert.equal( b.drawerCardDescColour, '#E3EFF4', 'the call to action\'s words are not the description' );
	assert.equal( 'drawerAsideOrder' in b, false, 'a card after the gallery and no link group keeps its place' );
	assert.equal( 'drawerCardLayout' in b, false, 'a card with no picture keeps its layout' );
	assert.equal( 'groupPadding' in b, false, 'no link group' );
} );

test( 'NEGATIVE: saved values are equal, another block, a slot, an unknown panel or no draft copy write nothing', () => {
	const done = drawerLookRule( ctx( 'about', { saved: writes( 'about' ) } ) );
	assert.ok( done.length && done.every( ( i ) => 'equal' === i.status ) );
	assert.deepEqual( drawerLookRule( { ...ctx( 'about' ), block: 'sgs/gallery' } ), [] );
	assert.deepEqual( drawerLookRule( { ...ctx( 'about' ), target: { tpl: 'x', slot: 'item' } } ), [] );
	assert.deepEqual( drawerLookRule( ctx( 'trade' ) ), [] );
	assert.equal( drawerLookRule( ctx( 'about', { inventory: inventory.filter( ( e ) => ! e.key.startsWith( 'Root/134#0' ) ) } ) )[ 0 ].status, 'no-setting' );
} );

test( 'the chrome family runs the rule for a mega panel', () => {
	const items = chrome.decide( { ...ctx( 'about' ), draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), target: { tpl: 'Root/85#0', key: 'k', ref: 'k', owns: [] }, all: { blocks: {} } } );
	assert.equal( items.find( ( i ) => 'drawerShellRadius' === i.prop )?.status, 'op' );
} );

// The row arrow's hover colour keeps the row's label colour: in the same chrome pass the hover rule reads the label colour the
// drawer-look rule is writing, not only the value saved before the pass.
const hoverRec = ( id, tpl, descr, props ) => ( { id, mechanism: 'css-transition', status: 'active', element: { dc: 'D', template_tpl_id: String( tpl ), description: descr }, trigger: { type: 'hover', detail: ':hover rule (style-hover)' }, properties: props } );
const ROW_HOVERS = [ hoverRec( 'TR-033', 149, 'span {{ link.label }}', [ { property: 'transform', from: null, to: 'translateX(4px)' } ] ), hoverRec( 'TR-034', 156, 'span {{ arrowIcon }}', [ { property: 'opacity', from: 'var(--la,.4)', to: '1' } ] ) ];

test( 'MUST FAIL: in one chrome pass the row arrow hover keeps the label colour the drawer-look rule writes', () => {
	const run = ( saved ) => chrome.decide( { ...ctx( 'about', { saved } ), draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( ROW_HOVERS, 'D' ), target: { tpl: 'Root/85#0', key: 'k', ref: 'k', owns: [] }, all: { blocks: {} } } );
	const arrow = run( {} ).find( ( i ) => 'drawerLinkTrailingColourHover' === i.prop );
	assert.equal( arrow?.status, 'op' );
	assert.deepEqual( arrow.writes.find( ( w ) => 'drawerLinkTrailingColourHover' === w.attr )?.value, '#2C3E50' );
	assert.equal( run( { drawerLinkLabelColour: '#111111' } ).find( ( i ) => 'drawerLinkLabelColour' === i.prop )?.writes[ 0 ].value, '#2C3E50', 'the draft label colour replaces a different saved one' );
	assert.equal( run( { drawerLinkLabelColour: '#111111' } ).find( ( i ) => 'drawerLinkTrailingColourHover' === i.prop ).writes.find( ( w ) => 'drawerLinkTrailingColourHover' === w.attr ).value, '#2C3E50', 'and the arrow keeps the colour being written, not the stale one' );
} );

test( 'NEGATIVE: a feature card drawn after the link group keeps the post\'s order', () => {
	const card = ( e ) => /^Root\/(?:139|142|145|146)#0$/.test( e.key );
	const rest = inventory.filter( ( e ) => ! card( e ) );
	const cut = rest.findIndex( ( e ) => 'Root/155#0' === e.key ) + 1;
	const groupFirst = [ ...rest.slice( 0, cut ), ...inventory.filter( card ), ...rest.slice( cut ) ];
	assert.ok( groupFirst.findIndex( ( e ) => 'Root/149#0' === e.key ) < groupFirst.findIndex( ( e ) => 'Root/139#0' === e.key ) );
	assert.equal( 'drawerAsideOrder' in writes( 'about', { inventory: groupFirst } ), false );
	assert.equal( writes( 'about', { inventory: groupFirst } ).drawerCardBg, '#2C3E50', 'the card is still read' );
} );

// The drawer menu's sub-list and mega body: the boxes between the draft's looped row and the panel shell.
const menu = ( o = {} ) => ( { ...ctx( 'about', o ), block: 'sgs/nav-drawer-menu', target: { tpl: 'Root/122#0' }, surface: { name: 'drawer-site-menu' } } );
const menuWrites = ( o ) => Object.fromEntries( drawerLookRule( menu( o ) ).filter( ( i ) => 'op' === i.status ).map( ( i ) => [ i.writes[ 0 ].attr, i.writes[ 0 ].value ] ) );
const swap = ( key, r ) => inventory.map( ( e ) => ( key === e.key ? { ...e, resolved: { 375: { ...e.resolved[ 375 ], ...r } } } : e ) );

test( 'MUST FAIL: the drawer menu\'s sub-list takes the row-to-shell boxes\' ground and the mega body their padding summed', () => {
	assert.deepEqual( menuWrites(), { submenuBg: 'transparent', submenuPadding: { desktop: ZERO }, megaBodyPadding: { desktop: { top: '2px', right: '0px', bottom: '20px', left: '0px' } } } );
	const w = menuWrites( { inventory: swap( 'Root/133#0', { 'padding-top': '4px', 'padding-left': '6px' } ) } );
	assert.deepEqual( w.megaBodyPadding, { desktop: { top: '6px', right: '0px', bottom: '20px', left: '6px' } }, 'every box between row and shell adds its padding' );
} );

test( 'NEGATIVE: a painted box gives its colour, a gradient or a non-px side writes nothing for it, no looped row or shell writes nothing', () => {
	assert.equal( menuWrites( { inventory: swap( 'Root/133#0', { 'background-color': 'rgb(10, 126, 168)' } ) } ).submenuBg, '#0A7EA8', 'a box above the panel copy paints the sub-list' );
	const grad = menuWrites( { inventory: swap( 'Root/134#0', { 'background-image': 'linear-gradient(red, blue)' } ) } );
	assert.equal( 'submenuBg' in grad, false );
	assert.deepEqual( grad.submenuPadding, { desktop: ZERO } );
	const em = menuWrites( { inventory: swap( 'Root/135#0', { 'padding-top': '1em' } ) } );
	assert.equal( 'megaBodyPadding' in em || 'submenuPadding' in em, false );
	assert.equal( em.submenuBg, 'transparent' );
	assert.deepEqual( menuWrites( { inventory: inventory.map( ( e ) => ( { ...e, membership: [] } ) ) } ), {}, 'no row repeated by a loop' );
	assert.deepEqual( menuWrites( { inventory: inventory.filter( ( e ) => ! /^Root\/(?:137|158|167)#0$/.test( e.key ) ) } ), {}, 'no shell' );
	assert.deepEqual( drawerLookRule( { ...menu(), target: { tpl: 'x', slot: 'item' } } ), [] );
	assert.deepEqual( drawerLookRule( menu( { inventory: inventory.filter( ( e ) => ! e.key.startsWith( 'Root/134#0' ) ) } ) ), [] );
	const done = drawerLookRule( menu( { saved: menuWrites() } ) );
	assert.ok( done.length && done.every( ( i ) => 'equal' === i.status ) );
	assert.equal( drawerLookRule( menu() ).some( ( i ) => /^drawer/.test( i.prop ) ), false, 'the menu takes no panel look' );
} );

test( 'the chrome family runs the body rule for the drawer menu', () => {
	const items = chrome.decide( { ...menu(), draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), target: { tpl: 'Root/122#0', key: 'k', ref: 'k', owns: [] }, all: { blocks: {} } } );
	assert.equal( items.find( ( i ) => 'megaBodyPadding' === i.prop )?.status, 'op' );
} );

const swapEl = ( key, o ) => inventory.map( ( e ) => ( key === e.key ? { ...e, ...o( e ) } : e ) );
const r375 = ( e, r ) => ( { resolved: { ...e.resolved, 375: { ...e.resolved[ 375 ], ...r } } } );

test( 'MUST FAIL: the link group\'s drawer padding is its tablet and mobile tiers, each read at its own width', () => {
	const tiers = writes( 'about', { inventory: swapEl( 'Root/149#0', ( e ) => ( { resolved: { ...e.resolved, 768: { 'padding-top': '4px', 'padding-right': '0px', 'padding-bottom': '4px', 'padding-left': '0px' } } } ) ) } ).groupPadding;
	assert.deepEqual( tiers, { tablet: { top: '4px', right: '0px', bottom: '4px', left: '0px' }, mobile: ZERO } );
	assert.equal( 'groupPadding' in writes( 'about', { inventory: swapEl( 'Root/149#0', ( e ) => r375( e, { 'padding-top': '1em' } ) ) } ), false, 'a side in another unit writes nothing' );
} );

test( 'NEGATIVE: a stacked card needs a picture as wide as the card, a worded tag laid over it and a round wordless link', () => {
	const layout = ( inv ) => writes( 'about', { inventory: inv } ).drawerCardLayout;
	assert.equal( layout( swapEl( 'Root/140#0', ( e ) => r375( e, { width: '200px' } ) ) ), undefined, 'a picture narrower than the card' );
	assert.equal( layout( swapEl( 'Root/141#0', () => ( { tag: 'div' } ) ) ), undefined, 'no picture' );
	assert.equal( layout( swapEl( 'Root/142#0', () => ( { attrs: { style: 'color: rgb(44, 62, 80);' } } ) ) ), undefined, 'a tag in the flow, not over the picture' );
	assert.equal( layout( swapEl( 'Root/142#0', () => ( { words: '' } ) ) ), undefined, 'nothing worded over the picture' );
	assert.equal( layout( swapEl( 'Root/147#0', ( e ) => r375( e, { height: '30px' } ) ) ), undefined, 'an oval link' );
	assert.equal( layout( swapEl( 'Root/147#0', ( e ) => r375( e, { 'border-top-left-radius': '8px' } ) ) ), undefined, 'a square link' );
	assert.equal( layout( swapEl( 'Root/148#0', () => ( { words: 'Read' } ) ) ), undefined, 'a link with words' );
	assert.equal( layout( swapEl( 'Root/147#0', ( e ) => r375( e, { 'border-top-left-radius': '20px' } ) ) ), 'stacked-overlay', 'a 20px corner on a 40px box is round' );
	assert.equal( layout( swapEl( 'Root/147#0', ( e ) => r375( e, { 'border-top-left-radius': '' } ) ) ), undefined, 'no corner read' );
} );

// Every other drawer setting the framework database places on a located part: a card whose pieces the skeleton names by slot (its
// picture and tag, its words), a link row ending in a faded arrow, with the type, corners, padding and gap the copy writes inline.
const db = openDb();
const named = ( aside ) => [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [ panel( 'about', [ { b: 'sgs/mega-aside', t: '139', c: aside }, { b: 'sgs/mega-group', t: '149' } ] ), panel( 'sectors', [ { b: 'sgs/card-grid', t: '158' } ] ) ] } ] ) } ];
const SLOTS = [ { t: '140', slot: 'media + tag' }, { t: '144', slot: 'title, desc, arrow' } ];
const TAG = 'position: absolute; font-family: var(--heading); font-size: 12px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; padding: 6px 12px;';
const placedInv = [
	...inventory.filter( ( e ) => /^Root\/(?:108|124|133|134|135|137)#0$|^Root\/124#1$/.test( e.key ) ),
	el( 'Root/139#0', 'Root/137#0', 'a', { r: { 'background-color': 'rgb(44, 62, 80)' }, style: 'border-radius: 16px; color: rgb(255, 255, 255);' } ),
	el( 'Root/140#0', 'Root/139#0', 'div', { style: 'position: relative; height: 170px;' } ),
	el( 'Root/141#0', 'Root/140#0', 'image-slot' ),
	el( 'Root/142#0', 'Root/140#0', 'span', { words: 'Since 1962', size: '12px', style: TAG } ),
	el( 'Root/144#0', 'Root/139#0', 'div', { r: { display: 'flex', 'flex-direction': 'column' }, style: 'padding: 18px; gap: 12px;' } ),
	el( 'Root/145#0', 'Root/144#0', 'div', { words: 'Six decades', style: 'font-family: var(--heading); font-size: 19px; font-weight: 700; line-height: 1.25;' } ),
	el( 'Root/146#0', 'Root/144#0', 'div', { words: 'From a small shop' } ),
	el( 'Root/147#0', 'Root/144#0', 'span', { r: { 'background-color': 'rgb(242, 228, 140)', width: '40px', height: '40px', 'border-top-left-radius': '50%' }, style: 'color: rgb(44, 62, 80);' } ),
	el( 'Root/148#0', 'Root/147#0', 'svg' ),
	el( 'Root/149#0', 'Root/137#0', 'div' ),
	el( 'Root/151#0', 'Root/149#0', 'a', { style: 'border-radius: 14px; padding: 13px 10px;' } ),
	el( 'Root/152#0', 'Root/151#0', 'span', { words: '01', size: '14px', style: 'font-family: var(--mono);' } ),
	el( 'Root/153#0', 'Root/151#0', 'span' ),
	el( 'Root/154#0', 'Root/153#0', 'span', { words: 'Our Story', size: '17.5px', style: 'font-weight: 700;' } ),
	el( 'Root/155#0', 'Root/153#0', 'span', { words: 'Six decades of family', size: '15px' } ),
	el( 'Root/156#0', 'Root/151#0', 'span', { style: 'opacity: var(--la,.4);' } ),
	el( 'Root/157#0', 'Root/156#0', 'svg' ),
];
const placedCtx = ( o = {} ) => ( { ...ctx( 'about', { inventory: o.inventory ?? placedInv } ), skeleton: named( o.aside ?? SLOTS ), db: 'db' in o ? o.db : db } );
const placed = ( o ) => Object.fromEntries( drawerLookRule( placedCtx( o ) ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes.map( ( w ) => [ w.attr, w.value ] ) ) );
const edit = ( key, o ) => placedInv.map( ( e ) => ( key === e.key ? { ...e, ...o( e ) } : e ) );

test( 'MUST FAIL: every drawer setting the database places on a located part is read where the copy states it', () => {
	const w = placed();
	assert.deepEqual( [ w.drawerCardTagFontFamily, w.drawerCardTagFontSize, w.drawerCardTagFontWeight, w.drawerCardTagTextTransform, w.drawerCardTagLetterSpacing, w.drawerCardTagLetterSpacingUnit ], [ 'var(--heading)', 12, '700', 'uppercase', 0.72, 'px' ], 'the tag\'s type; its em spacing in px at its own size' );
	assert.deepEqual( w.drawerCardTagPadding, { top: '6px', right: '12px', bottom: '6px', left: '12px' } );
	assert.deepEqual( [ w.drawerCardTitleFontFamily, w.drawerCardTitleFontSize, w.drawerCardTitleFontWeight, w.drawerCardTitleLineHeight ], [ 'var(--heading)', 19, '700', 1.25 ], 'the piece the skeleton names the title' );
	assert.deepEqual( [ w.drawerCardRadius, w.drawerCardPadding, w.drawerCardGap ], [ '16px', '18px', '12px' ], 'the card\'s corners, then the box holding its words for its padding and gap' );
	assert.deepEqual( [ w.drawerLinkRadius, w.drawerLinkPaddingY, w.drawerLinkNumFontFamily, w.drawerLinkLabelFontWeight ], [ '14px', '13px', 'var(--mono)', '700' ] );
	assert.deepEqual( [ w.drawerLinkTrailingIcon, w.drawerLinkTrailingColour ], [ 'arrow', '#2C3E5066' ], 'the row\'s end drawing, its ink at the declared 0.4' );
	assert.deepEqual( [ w.drawerCardLinkBg, w.drawerCardLinkColour ], [ '#F2E48C', '#2C3E50' ], 'a card that is one link: its filled wordless box outside the picture' );
} );

test( 'MUST FAIL: a tag the copy paints (ground and ink) is the card tag\'s ground and colour settings, a tag with no ground writes none', () => {
	const painted = placed( { inventory: edit( 'Root/142#0', () => ( { attrs: { style: `${ TAG } background-color: #E7D768; color: rgb(44, 62, 80);` } } ) ) } );
	assert.deepEqual( [ painted.drawerCardTagBg, painted.drawerCardTagColour ], [ '#E7D768', '#2C3E50' ], 'the tag\'s own ground and ink, read from the copy' );
	assert.equal( 'drawerCardTagBgGradient' in painted, false, 'a flat ground writes no gradient' );
	const plain = placed();
	assert.equal( 'drawerCardTagBg' in plain, false, 'a tag with no ground of its own writes no ground' );
} );

test( 'NEGATIVE: no database, a property the copy does not state, or sides one setting cannot hold write nothing', () => {
	const bare = placed( { db: null } );
	assert.equal( Object.keys( bare ).some( ( k ) => /^drawerCard(Tag|Title)|^drawerCard(Radius|Gap|Padding)$|NumFontFamily/.test( k ) ), false, 'only the named reads run' );
	assert.equal( bare.drawerLinkTrailingIcon, 'arrow', 'the named reads still run' );
	const plain = placed( { inventory: edit( 'Root/145#0', () => ( { attrs: { style: '' } } ) ) } );
	assert.equal( Object.keys( plain ).some( ( k ) => k.startsWith( 'drawerCardTitle' ) ), false, 'a title stating nothing: its size is the layout\'s, not the copy\'s' );
	const rule = drawerLookRule( placedCtx( { inventory: edit( 'Root/144#0', ( e ) => ( { attrs: { style: 'padding: 14px 14px 16px 16px; gap: 12px;' } } ) ) } ) );
	assert.equal( rule.some( ( i ) => 'op' === i.status && 'drawerCardPadding' === i.prop ), false );
	assert.match( rule.find( ( i ) => 'drawerCardPadding' === i.prop ).why, /sides differ \(14px 14px 16px 16px\)/, 'refused with the reason' );
	assert.equal( 'drawerLinkTrailingIcon' in placed( { inventory: edit( 'Root/156#0', () => ( { words: 'Go' } ) ) } ), false, 'a worded end is no arrow' );
	assert.equal( 'drawerLinkTrailingIcon' in placed( { inventory: placedInv.filter( ( e ) => 'Root/157#0' !== e.key ) } ), false, 'an end with no drawing' );
	assert.equal( placed( { inventory: edit( 'Root/156#0', () => ( { attrs: { style: '' } } ) ) } ).drawerLinkTrailingColour, '#2C3E50', 'no fade stated: the ink as it is' );
	assert.equal( 'drawerCardLinkBg' in placed( { inventory: edit( 'Root/147#0', ( e ) => ( { parentKey: 'Root/140#0' } ) ) } ), false, 'a box inside the picture is not the link' );
} );

test( 'NEGATIVE: the tag is the worded piece over the picture, else the one the skeleton names tag, never the title', () => {
	const flowTag = edit( 'Root/142#0', () => ( { parentKey: 'Root/144#0', attrs: { style: TAG.replace( 'position: absolute; ', '' ) } } ) );
	assert.equal( 'drawerCardTagFontSize' in placed( { inventory: flowTag } ), false, 'a tag in the flow with no slot named tag is not read' );
	const w = placed( { inventory: flowTag, aside: [ { t: '140', slot: 'media' }, { t: '142', slot: 'tag' }, { t: '144', slot: 'title, desc, arrow' } ] } );
	assert.equal( w.drawerCardTagFontSize, 12, 'the node the skeleton names tag' );
	assert.equal( w.drawerCardTitleFontSize, 19, 'and the title is still the title' );
	const titledTag = placed( { inventory: flowTag, aside: [ { t: '144', slot: 'title, desc, tag' } ] } );
	assert.equal( titledTag.drawerCardTagFontSize, 12, 'the first named tag words' );
	assert.equal( titledTag.drawerCardTitleFontSize, 19, 'the title is the first title words that are not the tag' );
} );

test( 'NEGATIVE: a part reads the side its layout runs on, the text style a box above it states, and no state\'s setting from its rest', () => {
	assert.equal( placed( { inventory: edit( 'Root/144#0', ( e ) => ( { resolved: { 375: { display: 'flex', 'flex-direction': 'row' } }, attrs: { style: 'padding: 18px; gap: 12px 8px;' } } ) ) } ).drawerCardGap, '8px', 'a row of words is spaced by its column gap' );
	const held = placed( { inventory: edit( 'Root/145#0', () => ( { attrs: { style: '' } } ) ).map( ( e ) => ( 'Root/144#0' === e.key ? { ...e, attrs: { style: 'padding: 18px; gap: 12px; font-family: var(--heading);' } } : e ) ) } );
	assert.equal( held.drawerCardTitleFontFamily, 'var(--heading)', 'the family the box holding the title states' );
	assert.equal( 'drawerLinkPaddingY' in placed( { inventory: edit( 'Root/151#0', () => ( { attrs: { style: 'border-radius: 14px; padding: 13px 10px 9px;' } } ) ) } ), false, 'one vertical padding cannot hold a different top and bottom' );
	assert.equal( Object.keys( placed() ).some( ( k ) => /Hover$/.test( k ) ), false, 'a hover setting is read only from its hover record' );
} );

test( 'MUST FAIL: the row arrow\'s hover colour is its resting colour without the resting fade (the hover brings it to full opacity)', () => {
	const run = ( inv ) => chrome.decide( { ...placedCtx( { inventory: inv } ), draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( ROW_HOVERS, 'D' ), target: { tpl: 'Root/85#0', key: 'k', ref: 'k', owns: [] }, all: { blocks: {} } } );
	const hover = ( inv ) => run( inv ).find( ( i ) => 'drawerLinkTrailingColourHover' === i.prop )?.writes.find( ( w ) => 'drawerLinkTrailingColourHover' === w.attr )?.value;
	assert.equal( run( placedInv ).find( ( i ) => 'drawerLinkTrailingColour' === i.prop )?.writes[ 0 ].value, '#2C3E5066', 'at rest the arrow is faded' );
	assert.equal( hover( placedInv ), '#2C3E50', 'on hover it is not' );
	assert.equal( hover( edit( 'Root/156#0', () => ( { attrs: { style: '' } } ) ) ), '#2C3E50', 'NEGATIVE: an unfaded arrow keeps its colour' );
} );
