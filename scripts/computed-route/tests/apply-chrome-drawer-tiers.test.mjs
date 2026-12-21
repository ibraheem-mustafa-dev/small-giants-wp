// The blocks inside a mega panel take their tablet and mobile tiers from their counterparts in the draft's drawer copy of that panel
// (lib/apply-chrome-drawer-tiers.mjs): a link row's gap, alignment and padding, a card's border and radius, a title's size, each
// read at 768 and 375 through the shared part reader and written beside the desktop value as a deep merge. Counterparts are paired by
// words (a picture by its count), a box by how far it sits above its matched leaves; a property the panel's own drawer settings paint
// on the same element is left to them, and a box they paint on some sides takes 0px there. Synthetic skeleton and inventories in the
// readers' shapes, real settings from the framework database. Tests marked MUST FAIL fail before the rule; each carries its
// negative control. Mutation list: tests/apply-chrome-drawer-tiers.mutations.json.
// Run: SGS_NO_SITE=1 node --test tests/apply-chrome-drawer-tiers.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { counterpartOf, drawerTiersRule } from '../lib/apply-chrome-drawer-tiers.mjs';
import { drawerLook, ownCopy, panelRows } from '../lib/apply-chrome-drawer-look.mjs';
import { drawerGridRule } from '../lib/apply-chrome-drawer-grid.mjs';
import { flatten } from '../lib/apply-skeleton.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const panel = ( name, kids ) => ( { b: 'sgs/mega-panel', t: '134', a: { source: `sgs_mega_menu: ${ name }` }, c: kids } );
const skeleton = [ { id: 'drawer', nodes: flatten( [ { b: 'sgs/nav-drawer', t: '108', c: [
	panel( 'about', [ { b: 'sgs/mega-aside', t: '139' }, { b: 'sgs/mega-group', t: '149' } ] ),
	panel( 'sectors', [ { b: 'sgs/container', t: '158' } ] ),
] } ] ) } ];

const BASE = { 'font-size': '19px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const el = ( key, parentKey, tag, o = {} ) => ( { key, parentKey, tag, words: o.words ?? '', attrs: { style: o.style ?? '' }, membership: [], display: o.display ?? 'block', resolved: { 375: { ...BASE, ...( o.r ?? {} ) }, 768: { ...BASE, ...( o.r768 ?? o.r ?? {} ) } } } );
const pad = ( t, r, b, l ) => ( { 'padding-top': t, 'padding-right': r, 'padding-bottom': b, 'padding-left': l } );
const box = ( t, r, b, l ) => ( { top: t, right: r, bottom: b, left: l } );
const ZERO = box( '0px', '0px', '0px', '0px' );
const corners = ( v ) => ( { 'border-top-left-radius': v, 'border-top-right-radius': v, 'border-bottom-right-radius': v, 'border-bottom-left-radius': v } );
const SHELL = { 'background-image': 'linear-gradient(135deg, rgb(235, 221, 120) 0%, rgb(216, 202, 80) 100%)', 'border-top-left-radius': '22px', ...pad( '14px', '14px', '14px', '14px' ) };

// The draft's drawer copy of both panels. About: a shell, a link group of two rows (number, label, line; the second row drawn 20px
// apart) and a tagline no panel setting names. Sectors: a grid shell holding cards (a picture frame with a tag laid over it, a body
// holding the card's title).
const row = ( n, gap, num, label, line ) => [
	el( `Root/151#${ n }`, 'Root/149#0', 'a', { display: 'flex', style: `display: flex; align-items: center; gap: ${ gap }; padding: 13px 10px; border-radius: 14px;`, r: { ...pad( '13px', '10px', '13px', '10px' ), height: '72px', 'border-top-left-radius': '14px' } } ),
	el( `Root/152#${ n }`, `Root/151#${ n }`, 'span', { words: num, style: 'flex-shrink: 0; min-width: 24px; font-size: 14px; font-weight: 500;', r: { 'font-size': '14px', 'font-weight': '500', width: '24px' } } ),
	el( `Root/153#${ n }`, `Root/151#${ n }`, 'span' ),
	el( `Root/154#${ n }`, `Root/153#${ n }`, 'span', { words: label, style: 'display: block; font-weight: 700; font-size: 17.5px; line-height: 1.3; text-align: center;', r: { 'font-size': '17.5px', 'font-weight': '700', 'line-height': '22.75px', 'letter-spacing': 'normal' } } ),
	el( `Root/155#${ n }`, `Root/153#${ n }`, 'span', { words: line, style: 'display: block; font-size: 15px; line-height: 1.4;', r: { 'font-size': '15px', 'line-height': '21px' } } ),
];
const card = ( n, title, overlay = true ) => [
	el( `Root/160#${ n }`, 'Root/158#0', 'a', { display: 'flex', style: 'display: flex; flex-direction: column; border-radius: 16px; overflow: hidden;', r: { 'border-top-left-radius': '16px' } } ),
	el( `Root/161#${ n }`, `Root/160#${ n }`, 'div', { style: 'position: relative; height: 134px;' } ),
	el( `Root/162#${ n }`, `Root/161#${ n }`, 'image-slot' ),
	el( `Root/166#${ n }`, `Root/161#${ n }`, 'span', { words: `Tag ${ n }`, style: overlay ? 'position: absolute; left: 12px; top: 12px;' : 'display: block;' } ),
	el( `Root/163#${ n }`, `Root/160#${ n }`, 'div', { display: 'flex', style: 'padding: 12px 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 8px;', r: pad( '12px', '12px', '14px', '12px' ) } ),
	el( `Root/164#${ n }`, `Root/163#${ n }`, 'span', { words: title, style: 'font-size: 16px; line-height: 1.2; font-family: Montserrat, sans-serif;', r: { 'font-size': '16px', 'line-height': '19.2px', 'font-family': 'Montserrat, sans-serif' } } ),
];
const drawer = ( o = {} ) => [
	el( 'Root/108#0', null, 'aside' ),
	el( 'Root/134#0', 'Root/108#0', 'div' ),
	el( 'Root/137#0', 'Root/134#0', 'div', { r: SHELL, style: 'padding: 14px;' } ),
	el( 'Root/139#0', 'Root/137#0', 'a', { r: { 'background-color': 'rgb(44, 62, 80)', ...corners( '16px' ) }, style: 'display: block; overflow: hidden;' } ),
	el( 'Root/140#0', 'Root/139#0', 'div', { r: { height: '150px' }, r768: { height: '170px' }, style: 'position: relative; height: 170px; overflow: hidden;' } ),
	el( 'Root/141#0', 'Root/140#0', 'image-slot' ),
	el( 'Root/142#0', 'Root/140#0', 'span', { words: 'Since 1962', style: 'position: absolute; left: 12px; top: 12px; padding: 6px 12px; background: #E7D768; color: #2C3E50; font-family: Montserrat, sans-serif;', r: { ...pad( '6px', '12px', '6px', '12px' ), 'background-color': 'rgb(231, 215, 104)', color: 'rgb(44, 62, 80)', 'font-family': 'Montserrat, sans-serif' } } ),
	el( 'Root/145#0', 'Root/139#0', 'div', { words: 'Six decades', style: 'font-size: 19px;' } ),
	el( 'Root/149#0', 'Root/137#0', 'div' ),
	...row( 0, '14px', '01', 'Our Story', 'Six decades of heritage' ),
	...row( 1, '20px', '02', 'Certifications', 'BRC and Halal certified' ),
	el( 'Root/180#0', 'Root/149#0', 'div', { words: 'Free delivery', style: 'font-size: 13px; text-align: center;', r: { 'font-size': '13px' } } ),
	el( 'Root/134#1', 'Root/108#0', 'div' ),
	el( 'Root/158#0', 'Root/134#1', 'div', { display: 'grid', style: 'display: grid; gap: 10px; padding: 12px;', r: { ...SHELL, ...pad( '12px', '12px', '12px', '12px' ) } } ),
	...card( 0, 'Food Service', o.overlay ), ...card( 1, 'Manufacturing', o.overlay ),
];
// The floating panels as their own surfaces draw them at desktop.
const aboutRow = ( n, num, label, line ) => [
	el( `Root/70#${ n }`, 'Root/68#0', 'a', { display: 'flex', style: 'display: flex; align-items: baseline; gap: 16px; padding: 16px 6px; border-bottom: 1px solid rgba(30, 42, 60, 0.09);', r: { ...pad( '16px', '6px', '16px', '6px' ), 'border-bottom-width': '1px' } } ),
	el( `Root/71#${ n }`, `Root/70#${ n }`, 'span', { words: num } ),
	el( `Root/72#${ n }`, `Root/70#${ n }`, 'span' ),
	el( `Root/73#${ n }`, `Root/72#${ n }`, 'span', { words: label } ),
	el( `Root/74#${ n }`, `Root/72#${ n }`, 'span', { words: line } ),
];
const about = [
	el( 'Root/65#0', null, 'div' ), el( 'Root/68#0', 'Root/65#0', 'div' ),
	...aboutRow( 0, '01', 'Our Story', 'Six decades of heritage' ), ...aboutRow( 1, '02', 'Certifications', 'BRC and Halal certified' ),
	el( 'Root/79#0', 'Root/68#0', 'div', { words: 'Free delivery' } ), el( 'Root/81#0', 'Root/68#0', 'div' ),
	el( 'Root/76#0', 'Root/65#0', 'div' ), el( 'Root/77#0', 'Root/76#0', 'div' ), el( 'Root/78#0', 'Root/77#0', 'image-slot' ),
	el( 'Root/80#0', 'Root/76#0', 'span', { words: 'Since 1962' } ), el( 'Root/82#0', 'Root/76#0', 'div', { words: 'Six decades' } ),
];
const sectorCard = ( n, title, desc ) => [
	el( `Root/87#${ n }`, 'Root/85#0', 'a', { display: 'flex' } ),
	el( `Root/88#${ n }`, `Root/87#${ n }`, 'div' ), el( `Root/89#${ n }`, `Root/88#${ n }`, 'image-slot' ),
	el( `Root/90#${ n }`, `Root/87#${ n }`, 'div' ),
	el( `Root/91#${ n }`, `Root/90#${ n }`, 'div', { words: title } ), el( `Root/92#${ n }`, `Root/90#${ n }`, 'div', { words: desc } ),
];
const sectors = [ el( 'Root/65#0', null, 'div' ), el( 'Root/85#0', 'Root/65#0', 'div', { display: 'grid' } ), ...sectorCard( 0, 'Food Service', 'Quality ingredients for venues' ), ...sectorCard( 1, 'Manufacturing', 'Healthy, delicious products' ) ];
// The draft's drawer boxes at the two widths, for the grid rule: two cards a row.
const tileBox = ( x, y ) => ( { x, y, w: 150, h: 180 } );
const withBoxes = ( list ) => list.map( ( e ) => ( /^Root\/160#0$/.test( e.key ) ? { ...e, box: { 768: tileBox( 0, 0 ), 375: tileBox( 0, 0 ) } } : /^Root\/160#1$/.test( e.key ) ? { ...e, box: { 768: tileBox( 160, 0 ), 375: tileBox( 160, 0 ) } } : e ) );

const ctx = ( block, name, tpl, saved = {}, o = {} ) => ( {
	block, target: { tpl }, skeleton, surface: { name }, db, snapshot: null, saved, all: { blocks: {} },
	clientData: { inventory: o.inventory ?? drawer(), inventories: { [ name ]: 'mega-about' === name ? about : sectors, ...( o.inventories ?? {} ) } }, ...( o.extra ?? {} ),
} );
const writes = ( c ) => Object.fromEntries( drawerTiersRule( c ).filter( ( i ) => 'op' === i.status ).map( ( i ) => [ i.writes[ 0 ].attr, i.writes[ 0 ].value ] ) );
const both = ( v ) => ( { tablet: v, mobile: v } );

const ROW = { gap: { desktop: '16px' }, alignItems: { desktop: 'baseline' }, padding: { desktop: box( '16px', '6px', '16px', '6px' ) }, borderWidth: { desktop: { top: '0px', right: '0px', bottom: '1px', left: '0px' } }, minHeight: { desktop: '80px' } };

test( 'MUST FAIL: a link row container takes the drawer row\'s gap, alignment and sides, the panel keeping the row\'s top and bottom padding', () => {
	const w = writes( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW ) );
	assert.deepEqual( w.gap, both( '14px' ) );
	assert.deepEqual( w.alignItems, both( 'center' ) );
	assert.deepEqual( w.padding, both( box( '0px', '10px', '0px', '10px' ) ), 'drawerLinkPaddingY paints the top and bottom: 0px there, the copy\'s sides beside' );
	assert.deepEqual( w.borderWidth, both( ZERO ), 'the draft draws no rule under its row' );
	assert.deepEqual( Object.keys( w ).sort(), [ 'alignItems', 'borderWidth', 'gap', 'padding' ], 'the row\'s height and corners are the panel\'s, and no part of the block but its own box is read' );
	assert.ok( drawerTiersRule( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW ) ).every( ( i ) => 'deep' === i.writes[ 0 ].merge ), 'the desktop tier stays' );
} );

test( 'NEGATIVE: a row drawn like the block\'s desktop values writes nothing; a saved tier is equal', () => {
	const same = { gap: { desktop: '14px' }, alignItems: { desktop: 'center' }, padding: { desktop: box( '0px', '10px', '0px', '10px' ) }, borderWidth: { desktop: ZERO } };
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/70#0', same ) ), {} );
	const done = drawerTiersRule( ctx( 'sgs/container', 'mega-about', 'Root/70#0', { ...ROW, ...writes( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW ) ) } ) );
	assert.ok( done.length && done.every( ( i ) => 'equal' === i.status ) );
} );

test( 'MUST FAIL: the n-th row reads the copy that holds its own words', () => {
	assert.equal( writes( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW ) ).gap.tablet, '14px' );
	assert.equal( writes( ctx( 'sgs/container', 'mega-about', 'Root/70#1', ROW ) ).gap.tablet, '20px' );
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/70#1', ROW ) ).padding.tablet, box( '0px', '10px', '0px', '10px' ), 'every repeat of the row is the template the panel paints' );
	const found = ownCopy( ctx( 'sgs/container', 'mega-about', 'Root/70#1' ) );
	assert.equal( counterpartOf( about.find( ( e ) => 'Root/70#1' === e.key ), about, found.tree, found.panelCopy )?.key, 'Root/151#1' );
} );

test( 'NEGATIVE: words the copy does not draw, or draws a different number of times, pair nothing', () => {
	const other = drawer().map( ( e ) => ( 'Root/154#0' === e.key ? { ...e, words: 'Our history' } : e ) );
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW, { inventory: other } ) ), {}, 'the copy\'s row holds words the panel\'s does not' );
	assert.deepEqual( writes( ctx( 'sgs/heading', 'mega-about', 'Root/73#0', { textAlign: { desktop: 'left' } }, { inventory: other } ) ), {}, 'the heading\'s words are not in the copy' );
	const none = drawer().filter( ( e ) => ! /^Root\/15[2-5]#0$/.test( e.key ) );
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW, { inventory: none } ) ), {}, 'no leaf of the row in the copy' );
	const twice = [ ...drawer(), el( 'Root/190#0', 'Root/149#0', 'div', { words: 'Our Story' } ) ];
	assert.deepEqual( writes( ctx( 'sgs/heading', 'mega-about', 'Root/73#0', { textAlign: { desktop: 'left' } }, { inventory: twice } ) ), {}, 'two copies of the words and one in the panel' );
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/81#0', ROW ) ), {}, 'a box with no word or picture inside pairs nothing' );
} );

test( 'MUST FAIL: a text block takes what the copy states and the panel does not paint', () => {
	const tagline = writes( ctx( 'sgs/text', 'mega-about', 'Root/79#0', { fontSize: { desktop: 15 }, textAlign: { desktop: 'left' } } ) );
	assert.deepEqual( tagline.fontSize, both( 13 ) );
	assert.deepEqual( tagline.textAlign, both( 'center' ) );
	const claimed = [];
	const found = ownCopy( ctx( 'sgs/heading', 'mega-about', 'Root/73#0' ) );
	drawerLook( { ...found, snapshot: null, ...panelRows( db ), claimed } );
	assert.ok( [ 'font-size', 'line-height', 'font-weight' ].every( ( p ) => claimed.some( ( c ) => 'Root/154#0' === c.key && p === c.prop ) ), 'the panel paints the label\'s size, line height and weight' );
	const heading = writes( ctx( 'sgs/heading', 'mega-about', 'Root/73#0', { fontSize: { desktop: 17 }, lineHeight: { desktop: 1.55 }, textAlign: { desktop: 'left' } } ) );
	assert.deepEqual( heading, { textAlign: both( 'center' ) }, 'the label\'s size and line height are the panel\'s, its alignment is the block\'s' );
} );

test( 'NEGATIVE: a size in another unit than the block\'s own unit setting holds is not written beside it', () => {
	const tagline = { fontSize: { desktop: 1 }, textAlign: { desktop: 'center' } };
	assert.deepEqual( writes( ctx( 'sgs/text', 'mega-about', 'Root/79#0', { ...tagline, fontSizeUnit: 'em' } ) ), {} );
	assert.deepEqual( writes( ctx( 'sgs/text', 'mega-about', 'Root/79#0', { ...tagline, fontSizeUnit: 'px' } ) ), { fontSize: both( 13 ) } );
} );

test( 'MUST FAIL: the picture frame\'s height is the panel\'s drawerCardMediaHeight, not a tier of the block', () => {
	const frame = { minHeight: { desktop: '130px' }, borderWidth: { desktop: box( '2px', '2px', '2px', '2px' ) } };
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/77#0', frame ) ), { borderWidth: both( ZERO ), boxHeight: { tablet: '170px', mobile: '150px' } }, 'the frame keeps its own height, a width at a time; the minimum is the same size, never written twice' );
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-about', 'Root/77#0', { ...frame, boxHeight: { desktop: '130px', tablet: '170px', mobile: '150px' } } ) ), { borderWidth: both( ZERO ) }, 'a frame already tall as the copy writes no height' );
	const claimed = [];
	drawerLook( { ...ownCopy( ctx( 'sgs/container', 'mega-about', 'Root/77#0' ) ), snapshot: null, ...panelRows( db ), claimed } );
	assert.ok( [ 'height', 'min-height' ].every( ( p ) => claimed.some( ( c ) => 'Root/141#0' === c.key && p === c.prop ) ), 'the panel sizes the photo inside the frame' );
	assert.equal( claimed.some( ( c ) => [ 'Root/139#0', 'Root/140#0' ].includes( c.key ) && 'height' === c.prop ), false, 'neither the card the setting names nor the frame is what it sizes' );
} );

test( 'MUST FAIL: a drawer setting the panel already holds (written by Fill) paints its property as much as one this pass writes', () => {
	const aside = { asideRadius: { desktop: '8px' } };
	const held = { 'cr-ref-panel': { block: 'sgs/mega-panel', attrs: { drawerCardRadius: '16px' } } };
	assert.deepEqual( writes( ctx( 'sgs/mega-aside', 'mega-about', 'Root/76#0', aside ) ).asideRadius, both( '16px' ), 'the copy\'s card draws 16px and the panel holds nothing for it' );
	assert.equal( 'asideRadius' in writes( ctx( 'sgs/mega-aside', 'mega-about', 'Root/76#0', aside, { extra: { all: { blocks: held } } } ) ), false );
} );

test( 'NEGATIVE: a text property the copy does not state is the layout\'s, and a block holding no desktop value gets none for an unstated box', () => {
	const bare = drawer().map( ( e ) => ( 'Root/180#0' === e.key ? { ...e, attrs: { style: '' } } : e ) );
	assert.deepEqual( writes( ctx( 'sgs/text', 'mega-about', 'Root/79#0', { textAlign: { desktop: 'center' } }, { inventory: bare } ) ), {}, 'a block holding no size, the copy stating none' );
	assert.deepEqual( writes( ctx( 'sgs/text', 'mega-about', 'Root/79#0', { fontSize: { desktop: 15 } }, { inventory: bare } ) ), { fontSize: both( 13 ) }, 'a size the block holds, the copy only inherits: the drawer carries the block\'s own over' );
	assert.deepEqual( writes( ctx( 'sgs/text', 'mega-about', 'Root/79#0', {} ) ).padding, undefined, 'no desktop padding, none stated' );
} );

test( 'MUST FAIL: a wrapper takes the box that sits as far above the matched words, and only a box holding nothing else in flow', () => {
	const c = ( tpl, saved ) => writes( ctx( 'sgs/container', 'mega-sectors', tpl, saved ) );
	assert.deepEqual( c( 'Root/90#0', { padding: { desktop: box( '0px', '0px', '0px', '0px' ) }, gap: { desktop: '0px' } } ), { padding: both( box( '12px', '12px', '14px', '12px' ) ), gap: both( '8px' ), justifyContent: both( 'space-between' ), alignItems: both( 'center' ) }, 'the body is the copy\'s body' );
	assert.deepEqual( c( 'Root/87#0', { gap: { desktop: '16px' }, minHeight: { desktop: '270px' }, borderRadius: { desktop: { topLeft: '18px', topRight: '18px', bottomRight: '18px', bottomLeft: '18px' } } } ), { gap: both( '0px' ), minHeight: both( '0px' ), borderRadius: both( { topLeft: '16px', topRight: '16px', bottomRight: '16px', bottomLeft: '16px' } ) }, 'the card is the copy\'s card, two boxes above the title' );
	const found = ownCopy( ctx( 'sgs/container', 'mega-sectors', 'Root/85#0' ) );
	const wrapped = [ ...sectors, el( 'Root/84#0', 'Root/65#0', 'div' ) ].map( ( e ) => ( 'Root/85#0' === e.key ? { ...e, parentKey: 'Root/84#0' } : e ) );
	assert.equal( counterpartOf( wrapped.find( ( e ) => 'Root/84#0' === e.key ), wrapped, found.tree, found.panelCopy ), null, 'one level above the grid is the panel\'s own box: a copy box holding other words is refused' );
} );

test( 'MUST FAIL: a picture frame pairs with the copy\'s frame by its picture, a tag laid over it taking no room', () => {
	const frame = ( inv ) => counterpartOf( inv.own, inv.list, inv.found.tree, inv.found.panelCopy )?.key ?? null;
	const mk = ( overlay ) => {
		const c = ctx( 'sgs/container', 'mega-sectors', 'Root/88#0', {}, { inventory: drawer( { overlay } ) } );
		return { list: sectors, own: sectors.find( ( e ) => 'Root/88#0' === e.key ), found: ownCopy( c ) };
	};
	assert.equal( frame( mk( true ) ), 'Root/161#0' );
	assert.equal( frame( mk( false ) ), null, 'a tag in the frame\'s flow is another box\'s words' );
	assert.deepEqual( writes( ctx( 'sgs/container', 'mega-sectors', 'Root/88#0', { borderWidth: { desktop: box( '2px', '2px', '2px', '2px' ) } } ) ), { borderWidth: both( ZERO ), boxHeight: both( '134px' ) }, 'the frame\'s declared height is its height' );
} );

test( 'NEGATIVE: the grid rule\'s columns and gap and the button are not written here; a stacked container takes its gap', () => {
	const grid = ctx( 'sgs/container', 'mega-sectors', 'Root/85#0', { layout: 'grid', gridTemplateColumns: { desktop: 'repeat(4, 1fr)' }, gap: { desktop: '14px' }, padding: { desktop: box( '28px', '28px', '28px', '28px' ) } }, { inventory: withBoxes( drawer() ) } );
	assert.deepEqual( drawerGridRule( grid ).map( ( i ) => i.prop ).sort(), [ 'gap', 'gridTemplateColumns' ], 'the grid rule writes both' );
	assert.equal( 'gap' in writes( grid ), false );
	const stacked = ctx( 'sgs/container', 'mega-sectors', 'Root/85#0', { gap: { desktop: '14px' } }, { inventory: withBoxes( drawer() ) } );
	assert.deepEqual( writes( stacked ).gap, both( '10px' ) );
	assert.deepEqual( drawerTiersRule( ctx( 'sgs/button', 'mega-sectors', 'Root/91#0', { padding: { desktop: box( '4px', '4px', '4px', '4px' ) } } ) ), [] );
} );

test( 'NEGATIVE: a panel, a slot, a block of another surface, no database and no drawer copy write nothing', () => {
	assert.deepEqual( drawerTiersRule( ctx( 'sgs/mega-panel', 'mega-about', 'Root/65#0', ROW ) ), [] );
	assert.deepEqual( drawerTiersRule( { ...ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW ), target: { tpl: 'Root/70#0', slot: 'item' } } ), [] );
	assert.deepEqual( drawerTiersRule( ctx( 'sgs/container', 'mega-trade', 'Root/70#0', ROW ) ), [] );
	assert.deepEqual( drawerTiersRule( { ...ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW ), db: null } ), [] );
	assert.deepEqual( drawerTiersRule( ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW, { inventory: drawer().filter( ( e ) => 'Root/134#0' !== e.key ) } ) ), [] );
} );

test( 'MUST FAIL: the chrome family runs the rule after the drawer look, so a panel setting this pass writes is not painted twice', () => {
	const run = ( inventory ) => chrome.decide( { ...ctx( 'sgs/container', 'mega-about', 'Root/70#0', ROW, { inventory } ), draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), target: { tpl: 'Root/70#0', key: 'k', ref: 'k', owns: [] } } );
	assert.deepEqual( run( drawer() ).find( ( i ) => 'padding' === i.prop )?.writes[ 0 ].value, both( box( '0px', '10px', '0px', '10px' ) ) );
	assert.equal( run( drawer() ).find( ( i ) => 'gap' === i.prop )?.status, 'op' );
} );

test( 'MUST FAIL: a child the copy gives a stated width is a fixed column that wide, as a pair of settings', () => {
	const num = ( saved, inv ) => writes( ctx( 'sgs/text', 'mega-about', 'Root/71#0', saved, inv ? { inventory: inv } : {} ) );
	assert.deepEqual( num( { sgsChildSizing: { desktop: 'fit' } } ), { sgsChildSizing: both( 'fixed' ), sgsChildWidth: both( '24px' ) } );
	assert.deepEqual( num( { sgsChildSizing: { desktop: 'fixed' }, sgsChildWidth: { desktop: '18px' } } ), { sgsChildWidth: both( '24px' ) }, 'the sizing mode the block holds is kept' );
	assert.deepEqual( num( { sgsChildSizing: { desktop: 'fixed' }, sgsChildWidth: { desktop: '24px' } } ), {}, 'NEGATIVE: the block holds the column already' );
	const bare = drawer().map( ( e ) => ( /^Root\/152#0$/.test( e.key ) ? { ...e, attrs: { style: 'font-size: 14px;' } } : e ) );
	assert.deepEqual( num( { sgsChildSizing: { desktop: 'fit' } }, bare ), {}, 'NEGATIVE: a copy that states no width gives no column' );
	const flex = drawer().map( ( e ) => ( /^Root\/152#0$/.test( e.key ) ? { ...e, attrs: { style: 'min-width: 0px; flex: 1;' } } : e ) );
	assert.deepEqual( num( { sgsChildSizing: { desktop: 'fit' } }, flex ), {}, 'NEGATIVE: a zero minimum is no column' );
} );

test( 'MUST FAIL: a text property the block holds at desktop and the copy computes differently is carried to the drawer\'s widths', () => {
	const label = ( saved ) => ( { letterSpacing: writes( ctx( 'sgs/heading', 'mega-about', 'Root/73#0', saved ) ).letterSpacing } );
	assert.deepEqual( label( { letterSpacing: { desktop: -0.01 } } ), { letterSpacing: both( 0 ) }, 'the copy computes normal where the block spaces its letters' );
	assert.deepEqual( label( { letterSpacing: { desktop: 0 } } ), { letterSpacing: undefined }, 'NEGATIVE: a block spaced like the copy' );
	assert.deepEqual( label( {} ), { letterSpacing: undefined }, 'NEGATIVE: a block holding no spacing carries none over' );
	assert.deepEqual( label( { letterSpacing: { desktop: -0.01, tablet: 0, mobile: 0 } } ), { letterSpacing: undefined }, 'NEGATIVE: the tiers are already saved' );
} );

const scoped = ( c ) => Object.fromEntries( drawerTiersRule( c ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes ).map( ( w ) => [ w.attr, w.value ] ) );
const withRef = ( block, name, tpl, saved ) => ctx( block, name, tpl, saved, { extra: { target: { tpl, ref: 'cr-ref-test-1' } } } );

test( 'MUST FAIL: a setting that holds one value for every width takes the copy\'s as a scoped media rule over the drawer\'s widths', () => {
	const tag = scoped( withRef( 'sgs/label', 'mega-about', 'Root/80#0', { backgroundColour: 'brand-gold', textColour: 'ink', fontFamily: 'body' } ) );
	assert.match( tag.sgsCustomCss, /@media \(max-width: 1023px\) \{ &::after \{ background-color: #E7D768; \} \}/, 'the label paints its ground on its after layer, where the framework database places it' );
	assert.match( tag.sgsCustomCss, /@media \(max-width: 1023px\) \{ & \{ color: #2C3E50; \} \}/ );
	assert.match( tag.sgsCustomCssId, /^c[0-9a-f]{11}$/, 'the scope key is the node\'s own' );
	assert.equal( tag.sgsCustomCssNote, 'Drawer look no tier setting holds' );
	assert.equal( 'sgsCustomCss' in scoped( withRef( 'sgs/label', 'mega-about', 'Root/80#0', { backgroundColour: '#E7D768', textColour: '#2C3E50' } ) ), false, 'NEGATIVE: a block already painting the copy\'s values' );
	assert.doesNotMatch( tag.sgsCustomCss, /font-family/, 'NEGATIVE: the panel\'s tag family (drawerCardTagFontFamily) paints the tag\'s family' );
	const done = drawerTiersRule( withRef( 'sgs/label', 'mega-about', 'Root/80#0', { backgroundColour: 'brand-gold', textColour: 'ink', ...tag } ) );
	assert.ok( done.every( ( i ) => 'op' !== i.status || ! i.writes.some( ( w ) => 'sgsCustomCss' === w.attr ) ), 'NEGATIVE: the rule already in the block\'s Additional CSS is not added again' );
	const title = scoped( withRef( 'sgs/heading', 'mega-sectors', 'Root/91#0', { fontFamily: 'body', fontSize: { desktop: 22 } } ) );
	assert.match( title.sgsCustomCss, /\{ & \{ font-family: var\(--wp--preset--font-family--[\w-]+\); \} \}|\{ & \{ font-family: Montserrat, sans-serif; \} \}/, 'the card title draws in the heading family in the drawer' );
	const plain = drawer().map( ( e ) => ( /^Root\/164#0$/.test( e.key ) ? { ...e, attrs: { style: 'font-size: 16px; line-height: 1.2;' }, resolved: { 375: { ...e.resolved[ 375 ], 'font-family': undefined }, 768: { ...e.resolved[ 768 ], 'font-family': undefined } } } : e ) );
	assert.equal( 'sgsCustomCss' in scoped( ctx( 'sgs/heading', 'mega-sectors', 'Root/91#0', { fontSize: { desktop: 22 } }, { inventory: plain, extra: { target: { tpl: 'Root/91#0', ref: 'cr-ref-test-1' } } } ) ), false, 'NEGATIVE: a copy stating no family and a block holding none leave the family the heading inherits' );
} );
