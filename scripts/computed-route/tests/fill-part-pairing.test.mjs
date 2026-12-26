// A setting the DB places on a part of a block (css_element other than wrapper) is written only from the draft element
// paired to that part (lib/fill-part-pairing.mjs). Real case: sgs/nav-bar-menu.burgerSize (css_element burger,
// calibrated at the nav root) was written "100%" from the nav root's own height.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { attrsFor } from '../lib/db.mjs';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', ...styles } ] ) );
const at = ( slot, property ) => ( { slot, slots: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	block: 'sgs/nav-bar-menu',
	elements: { '': paint( { height: '0px', width: '0px' } ), [ BURGER ]: paint( { height: '40px', width: '40px', 'border-top-left-radius': '0px', 'border-top-right-radius': '0px', 'border-bottom-right-radius': '0px', 'border-bottom-left-radius': '0px' } ) },
	settings: {
		burgerSize: at( '', 'height' ),
		burgerWidth: at( '', 'width' ),
		burgerBg: at( BURGER, 'background-color' ),
		burgerBorderRadius: at( BURGER, 'border-radius' ),
		burgerColour: at( BURGER, 'color' ),
	},
	discovered: {},
};
const snap = ( styles, rect ) => ( { styles: { display: 'block', ...styles }, pseudo: {}, rect: rect || { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null } );

function run( { root, burger } ) {
	const skeleton = [ { name: 'sgs/nav-bar-menu', draftRef: 'nav', ...( burger ? { draftSlots: { [ BURGER ]: 'button' } } : {} ), attributes: {} } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'hd' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( root ), ...( burger ? { [ `0:${ BURGER }` ]: snap( burger ) } : {} ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, { '0:': { height: root.height, width: root.width } } ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out };
}

test( 'MUST FAIL: a burger setting calibrated at the nav root is not written from the nav root\'s own height or width', () => {
	const { tree, out } = run( { root: { height: '100%', width: '100%' } } );
	assert.equal( tree[ 0 ].attributes.burgerSize, undefined );
	assert.equal( tree[ 0 ].attributes.burgerWidth, undefined );
	const rows = out.unmapped.filter( ( u ) => /^unpaired-part/.test( u.reason ) );
	assert.ok( rows.some( ( u ) => 'height' === u.property ), 'the refusal is a named UNMAPPED row' );
} );

test( 'MUST FAIL: a decoy pixel value on the root is refused the same way as a percentage', () => {
	const { tree } = run( { root: { height: '64px', width: '1200px' } } );
	assert.equal( tree[ 0 ].attributes.burgerSize, undefined );
	assert.equal( tree[ 0 ].attributes.burgerWidth, undefined );
} );

test( 'MUST FAIL: every non-wrapper part setting of the nav that calibration put at the root is refused, whichever it is', () => {
	const rootAttrs = attrsFor( db, 'sgs/nav-bar-menu' ).filter( ( r ) => r.css_element && 'wrapper' !== r.css_element && '' === CAL.settings[ r.attr_name ]?.slot );
	assert.ok( rootAttrs.length >= 2 );
	const { tree } = run( { root: { height: '64px', width: '1200px' } } );
	for ( const r of rootAttrs ) {
		assert.equal( tree[ 0 ].attributes[ r.attr_name ], undefined, r.attr_name );
	}
} );

test( 'MUST FAIL: the burger\'s own element writes its colour through the existing burger settings', () => {
	const { tree } = run( { root: { height: '64px', width: '1200px' }, burger: { 'background-color': 'rgba(0, 0, 0, 0)', 'border-top-left-radius': '50%', 'border-top-right-radius': '50%', 'border-bottom-right-radius': '50%', 'border-bottom-left-radius': '50%', color: 'rgb(255, 0, 0)' } } );
	assert.ok( undefined !== tree[ 0 ].attributes.burgerColour, 'colour lands on burgerColour' );
	assert.equal( tree[ 0 ].attributes.burgerSize, undefined, 'the root still gives no size' );
} );

test( 'a part calibration measured as the same box as the read element is paired', () => {
	const same = { ...CAL, elements: { ...CAL.elements, '': paint( { height: '40px', width: '40px' } ) } };
	const skeleton = [ { name: 'sgs/nav-bar-menu', draftRef: 'nav', attributes: {} } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'hd' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( { height: '52px' } ) } ] ) );
	fillTree( { tree, nodes, reads: { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, { '0:': { height: '52px' } } ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => same, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	assert.ok( undefined !== tree[ 0 ].attributes.burgerSize );
} );

test( 'MUST FAIL: a wrapper setting is never held to part pairing, whichever slot it is calibrated at', () => {
	const cal = { ...CAL, settings: { ...CAL.settings, navBg: at( BURGER, 'background-color' ), navColour: at( '.sgs-nav-bar-menu__bar', 'color' ), padding: at( '.sgs-nav-bar-menu__bar', 'padding' ) } };
	assert.equal( unpairedPart( { db, block: 'sgs/nav-bar-menu', cal, attr: 'navBg', readSlot: '', prop: 'background-color', value: 'red' } ), null );
	assert.match( unpairedPart( { db, block: 'sgs/nav-bar-menu', cal, attr: 'burgerSize', readSlot: '', prop: 'height', value: '100%' } ), /^unpaired-part/ );
} );

// lib/fill-part-pairing.mjs::unpairedPart and ::rendered on their own: the burger part is homed at BURGER (burgerBg,
// burgerBorderRadius and burgerColour calibrated there); the read element is the nav root or a child of the burger.
import { rendered } from '../lib/fill-part-pairing.mjs';
const KID = `${ BURGER } > .sgs-nav-bar-menu__burger-icon`;
const calWith = ( { root = paint( {} ), burger = paint( {} ), kid = paint( {} ), reaches = [] } = {} ) => ( {
	...CAL,
	elements: { '': root, [ BURGER ]: burger, [ KID ]: kid },
	settings: { ...CAL.settings, burgerColour: { ...at( BURGER, 'color' ), reaches: [ BURGER, ...reaches ] }, burgerSize: { ...at( BURGER, 'height' ), reaches: [ BURGER, ...reaches ] } },
} );
const ask = ( cal, attr, readSlot, prop ) => unpairedPart( { db, block: 'sgs/nav-bar-menu', cal, attr, readSlot, prop, value: 'x' } );

test( 'MUST FAIL: an inherited setting value that calibration saw reach the read element is paired; a non-inherited one is not', () => {
	const cal = calWith( { burger: paint( { color: 'rgb(0, 0, 0)', height: '40px' } ), kid: paint( { color: 'rgb(9, 9, 9)', height: '18px' } ), reaches: [ KID ] } );
	assert.equal( ask( cal, 'burgerColour', KID, 'color' ), null, 'the colour reached the icon' );
	assert.match( ask( cal, 'burgerSize', KID, 'height' ), /^unpaired-part/, 'a height never reaches by inheritance' );
	// Negative control: an inherited value calibration did not see reach the element is unpaired.
	assert.match( ask( calWith( { burger: paint( { color: 'rgb(0, 0, 0)' } ), kid: paint( { color: 'rgb(9, 9, 9)' } ) } ), 'burgerColour', KID, 'color' ), /^unpaired-part/ );
} );

test( 'MUST FAIL: a width where the read element is hidden is not compared, and no shown width pairs nothing', () => {
	const burger = paint( { height: '40px' } );
	const kid = { ...paint( { height: '40px' } ), 375: { display: 'none', height: '100%' } };
	assert.equal( ask( calWith( { burger, kid } ), 'burgerSize', KID, 'height' ), null, 'equal where both render' );
	const hidden = Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'none', height: '40px' } ] ) );
	assert.match( ask( calWith( { burger, kid: hidden } ), 'burgerSize', KID, 'height' ), /^unpaired-part/, 'never shown: nothing measured, so not the same box' );
	// Negative control: a shown width that differs is still unpaired.
	assert.match( ask( calWith( { burger, kid: paint( { height: '18px' } ) } ), 'burgerSize', KID, 'height' ), /^unpaired-part/ );
} );

test( 'MUST FAIL: an element under a hidden ancestor of the block does not render; the element itself and the root count', () => {
	const cal = calWith( { burger: { ...paint( {} ), 768: { display: 'none' } } } );
	assert.equal( rendered( cal, KID, 768 ), false, 'the burger above it is display:none at 768' );
	assert.equal( rendered( cal, KID, 1440 ), true );
	assert.equal( rendered( calWith( { kid: { ...paint( {} ), 375: { display: 'none' } } } ), KID, 375 ), false );
	assert.equal( rendered( calWith( { root: { ...paint( {} ), 375: { display: 'none' } } } ), KID, 375 ), false, 'the block root hidden' );
	assert.equal( rendered( { elements: {} }, KID, 375 ), true, 'an unread display counts as rendered' );
} );

// A drawer row's spread (sgs/nav-drawer-menu justifyContent, part `link`) read from the expander circle inside an
// accordion row: the circle centres its glyph (justify-content: center), and the record shows both the link and the
// circle unstyled at `normal`. Two unstyled boxes are not one box, so the circle's centring never spreads every row
// (Indus drawer: every accordion row's label was centred).
const LINK = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const CARET = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(3) > .sgs-nav-drawer-menu__accordion-row > .sgs-nav-drawer-menu__accordion > .sgs-nav-drawer-menu__accordion-summary > .sgs-nav-drawer-menu__caret';
const rowCal = ( link, caret ) => ( {
	block: 'sgs/nav-drawer-menu',
	elements: { '': paint( {} ), [ LINK ]: link, [ CARET ]: caret },
	settings: { justifyContent: at( LINK, 'justify-content' ), itemLetterSpacing: at( LINK, 'letter-spacing' ) },
	discovered: {},
} );
const spread = ( cal ) => unpairedPart( { db, block: 'sgs/nav-drawer-menu', cal, attr: 'justifyContent', readSlot: CARET, prop: 'justify-content', value: 'center' } );

test( 'MUST FAIL: two elements both at the property\'s unstyled initial value are not one box, so a part setting is not written from the other', () => {
	const normal = paint( { 'justify-content': 'normal' } );
	assert.match( spread( rowCal( normal, normal ) ), /^unpaired-part: justifyContent/ );
} );

test( 'negative controls: an equal value other than the initial one, or one the block\'s stylesheet sets, is still the same box', () => {
	const start = paint( { 'justify-content': 'flex-start' } );
	assert.equal( spread( rowCal( start, start ) ), null, 'a set value both show is the same box' );
	const own = Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'justify-content': 'normal', _parentDisplay: 'block', '_own:justify-content': true } ] ) );
	assert.equal( spread( rowCal( own, paint( { 'justify-content': 'normal' } ) ) ), null, 'the stylesheet sets normal on the link' );
	assert.match( spread( rowCal( paint( { 'justify-content': 'normal' } ), paint( { 'justify-content': 'center' } ) ) ), /^unpaired-part/, 'different values stay unpaired' );
	const mixed = { ...paint( { 'justify-content': 'normal' } ), 1440: { display: 'block', 'justify-content': 'flex-start' } };
	assert.equal( spread( rowCal( mixed, mixed ) ), null, 'a width where both show a set value pairs them' );
	assert.equal( unpairedPart( { db, block: 'sgs/nav-drawer-menu', cal: rowCal( paint( {} ), paint( {} ) ), attr: 'justifyContent', readSlot: LINK, prop: 'justify-content', value: 'center' } ), null, 'the link\'s own element is paired' );
} );

test( 'MUST FAIL: one draft element named at the block\'s root and at the setting\'s part pairs the two', () => {
	const cal = calWith( { burger: paint( { height: '40px' } ), kid: paint( { height: '18px' } ) } );
	const to = ( targets ) => unpairedPart( { db, block: 'sgs/nav-bar-menu', cal, attr: 'burgerSize', readSlot: KID, prop: 'height', value: 'x', targets } );
	const one = { tpl: 'Root/9' };
	assert.equal( to( [ { slot: KID, finder: one }, { slot: BURGER, finder: { tpl: 'Root/9' } } ] ), null );
	assert.match( to( [ { slot: KID, finder: one }, { slot: BURGER, finder: { tpl: 'Root/8' } } ] ), /^unpaired-part/, 'two elements' );
	assert.match( to( [ { slot: KID }, { slot: BURGER } ] ), /^unpaired-part/, 'no element named for either' );
	assert.match( to( [ { slot: KID, finder: one }, { slot: '.sgs-nav-bar-menu__label', finder: one } ] ), /^unpaired-part/, 'the element is another part of the block' );
} );

// Real case: a buy box's in-stock colour, the only setting of its part, took the page's black from the block's root.
test( 'MUST FAIL: a setting alone on its part is checked against its own slot, so the root\'s text colour never lands on it', () => {
	const STOCK = '.sgs-buybox__config-col > p';
	const rows = [ { block_slug: 'sgs/buybox', attr_name: 'stockInStockColour', css_property: 'color', css_element: 'stock-in-stock', css_state: null, source: 'sgs' } ];
	const lone = { prepare: () => ( { all: () => rows } ) };
	const cal = { block: 'sgs/buybox', elements: { '': paint( { color: 'rgb(0, 0, 0)' } ), [ STOCK ]: paint( { color: 'rgb(0, 128, 0)' } ) }, settings: { stockInStockColour: at( STOCK, 'color' ) } };
	const both = [ { slot: '' }, { slot: STOCK } ];
	const ask = ( readSlot, prop = 'color', c = cal, targets = both ) => unpairedPart( { db: lone, block: 'sgs/buybox', cal: c, attr: 'stockInStockColour', readSlot, prop, value: 'x', targets } );
	assert.match( ask( '' ), /^unpaired-part: stockInStockColour paints the stock-in-stock part/ );
	assert.equal( ask( STOCK ), null, 'negative control: the part\'s own element' );
	assert.equal( ask( '', 'display' ), null, 'negative control: a property the root\'s value is not inherited for' );
	assert.equal( ask( '', 'color', { ...cal, settings: {} } ), null, 'negative control: a setting calibration never placed' );
	assert.equal( ask( '', 'color', cal, [ { slot: '' } ] ), null, 'negative control: the draft\'s one element is the root and the part at once' );
} );
