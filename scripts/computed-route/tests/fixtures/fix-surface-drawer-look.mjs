// Fixture shared by the helper-surface drawer-look fix tests: skeleton, inventory and ctx copied from tests/apply-chrome-drawer-look.test.mjs.
import { drawerLookRule } from '../../lib/apply-chrome-drawer-look.mjs';
import { flatten } from '../../lib/apply-skeleton.mjs';
import { recordIndex } from '../../lib/apply-records.mjs';

const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
export const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [
	panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ),
	panel( 'sectors', [ { b: 'sgs/card-grid', t: '158' } ] ),
	panel( 'brands', [ { b: 'sgs/gallery', t: '169', c: [ { t: '171' } ] }, { b: 'sgs/mega-aside', t: '173' } ] ),
] } ] ) } ];
export const SHELL = { 'background-image': 'linear-gradient(135deg, rgb(235, 221, 120) 0%, rgb(216, 202, 80) 100%)', 'border-top-left-radius': '22px', 'padding-top': '14px', 'padding-right': '14px', 'padding-bottom': '14px', 'padding-left': '14px', 'box-shadow': 'rgba(0, 0, 0, 0.6) 0px 24px 40px -28px', 'font-size': '19px' };
export const el = ( key, parentKey, tag, o = {} ) => ( { key, parentKey, tag, words: o.words ?? '', attrs: { style: o.style ?? '' }, membership: o.m ?? [], resolved: { 375: { 'font-size': o.size ?? '19px', ...( o.r ?? {} ) } } } );
export const ZERO = { top: '0px', right: '0px', bottom: '0px', left: '0px' };
export const LOOP = [ { kind: 'sc-if', value: '{{ open }}', tpl: '107' }, { kind: 'sc-for', list: '{{ items }}', as: 'item', tpl: '123' } ];
export const IN_PANEL = [ ...LOOP, { kind: 'sc-if', value: '{{ item.hasPanel }}', tpl: '132' } ];
export const inventory = [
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
export const ctx = ( name, o = {} ) => ( { block: 'sgs/mega-panel', target: { tpl: 'Root/85#0' }, skeleton, surface: { name: `mega-${ name }` }, clientData: { inventory: o.inventory ?? inventory }, saved: o.saved ?? {}, snapshot: null } );
export const writes = ( name, o ) => Object.fromEntries( drawerLookRule( ctx( name, o ) ).filter( ( i ) => 'op' === i.status ).map( ( i ) => [ i.writes[ 0 ].attr, i.writes[ 0 ].value ] ) );
// The fixture inventory with some elements' resolved values at 375 replaced.
export const withResolved = ( patches ) => inventory.map( ( e ) => ( patches[ e.key ] ? { ...e, resolved: { 375: { ...e.resolved[ 375 ], ...patches[ e.key ] } } } : e ) );
