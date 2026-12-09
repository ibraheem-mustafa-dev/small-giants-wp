// The drawer copy of a mega panel takes the draft drawer panel's look through the panel's drawer-only settings
// (lib/apply-chrome-drawer-look.mjs): the shell's ground, corners, padding and shadow; a link row's number, label and line colours
// and sizes; the feature card's ground and description colour; a logo tile's border colour. The n-th mega-panel node of the
// drawer skeleton is the n-th copy of its draft element. Synthetic skeleton and inventory in the readers' shapes. Tests marked
// MUST FAIL fail before the rule; each carries its negative control. Mutation list: tests/apply-chrome-drawer-look.mutations.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { drawerLookRule } from '../lib/apply-chrome-drawer-look.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [
	panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ),
	panel( 'sectors', [ { b: 'sgs/card-grid', t: '158' } ] ),
	panel( 'brands', [ { b: 'sgs/gallery', t: '169', c: [ { t: '171' } ] }, { b: 'sgs/mega-aside', t: '173' } ] ),
] } ] ) } ];
const SHELL = { 'background-image': 'linear-gradient(135deg, rgb(235, 221, 120) 0%, rgb(216, 202, 80) 100%)', 'border-top-left-radius': '22px', 'padding-top': '14px', 'padding-right': '14px', 'padding-bottom': '14px', 'padding-left': '14px', 'box-shadow': 'rgba(0, 0, 0, 0.6) 0px 24px 40px -28px', 'font-size': '19px' };
const el = ( key, parentKey, tag, o = {} ) => ( { key, parentKey, tag, words: o.words ?? '', attrs: { style: o.style ?? '' }, resolved: { 375: { 'font-size': o.size ?? '19px', ...( o.r ?? {} ) } } } );
const inventory = [
	el( 'Root/108#0', null, 'aside' ),
	el( 'Root/134#0', 'Root/108#0', 'div' ),
	el( 'Root/137#0', 'Root/134#0', 'div', { r: SHELL, style: 'color: rgb(44, 62, 80);' } ),
	el( 'Root/139#0', 'Root/137#0', 'a', { r: { 'background-color': 'rgb(44, 62, 80)' }, style: 'color: rgb(255, 255, 255);' } ),
	el( 'Root/142#0', 'Root/139#0', 'span', { words: 'Since 1962', style: 'color: rgb(44, 62, 80);' } ),
	el( 'Root/145#0', 'Root/139#0', 'div', { words: 'Six decades' } ),
	el( 'Root/146#0', 'Root/139#0', 'div', { words: 'From a small shop', style: 'color: rgb(220, 228, 234);' } ),
	el( 'Root/149#0', 'Root/137#0', 'div' ),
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
		drawerLinkNumColour: '#075E80', drawerLinkNumSize: '14px', drawerLinkLabelColour: '#2C3E50', drawerLinkLabelSize: '17.5px', drawerLinkDescColour: '#3A4553', drawerLinkDescSize: '15px',
		drawerCardBg: '#2C3E50', drawerCardDescColour: '#DCE4EA',
	} );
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
