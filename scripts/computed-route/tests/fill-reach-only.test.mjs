// An inherited value read on one of a block's parts is never written on a setting that only reaches that part
// (lib/fill-resolve-element.mjs::fillElement, the reach-only guard). Real case: Mama's Contact FAQ, where the accordion reads
// a closed row's header (a <button>, 13.333px by the browser's own style) at its calibrated header path, and `fontSize`, the
// accordion's root typography calibrated on its root and only reaching the header, took 13.333px for every question and answer.
// Run against the real framework DB and the real resolver, with a synthetic calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const HEADER = '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header';
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', ...styles } ] ) );
const at = ( slots, property, reaches, forms = [] ) => ( { slot: slots[ 0 ], slots, ...( reaches ? { reaches } : {} ), property, state: null, forms, transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	block: 'sgs/accordion',
	elements: { '': paint( { 'font-size': '16px', 'column-gap': 'normal' } ), [ HEADER ]: paint( { 'font-size': '16px', 'column-gap': '12px', color: 'rgb(0, 0, 0)' } ) },
	settings: { fontSize: at( [ '' ], 'font-size', [ '', HEADER ] ), headerGap: at( [ HEADER ], 'gap' ), headerColour: at( [ HEADER ], 'color', null, [ 'hex', 'slug' ] ) },
	discovered: {},
};
const snap = ( styles ) => ( { styles: { display: 'flex', ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null, layoutChildren: 2 } );

function run( { rootFont = '16px', slotted = true } = {} ) {
	const skeleton = [ { name: 'sgs/accordion', draftRef: 'acc', ...( slotted ? { draftSlots: { [ HEADER ]: 'head' } } : {} ), attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ro' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, {
		'0:': snap( { 'font-size': rootFont } ),
		...( slotted ? { [ `0:${ HEADER }` ]: snap( { 'font-size': '13.333px', 'column-gap': '16px', 'row-gap': '16px', color: 'rgb(58, 42, 34)' } ) } : {} ),
	} ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out };
}

test( 'MUST FAIL WITHOUT THE GUARD: a part\'s font size is not written on the root typography setting that only reaches it, and the row names the setting', () => {
	const { tree, out } = run();
	assert.equal( tree[ 0 ].attributes.fontSize, undefined, 'the header\'s 13.333px never becomes the accordion\'s font size' );
	const row = out.unmapped.find( ( u ) => HEADER === u.slot && 'font-size' === u.property );
	assert.match( row?.reason ?? '', /^reach-only: fontSize is calibrated on another element of sgs\/accordion/ );
} );

test( 'negative control: the part\'s own setting is written from it, and the root\'s own font size is still written from the root', () => {
	const { tree } = run( { rootFont: '18px' } );
	assert.ok( tree[ 0 ].attributes.headerGap, 'headerGap sits on the header itself' );
	assert.ok( tree[ 0 ].attributes.headerColour, 'an inherited value whose setting is calibrated on the part itself is written' );
	assert.ok( tree[ 0 ].attributes.fontSize, 'fontSize read on the root, its own slot' );
} );

// The exception (lib/fill-text-home.mjs::wordsReach): a menu row's link holds no words of its own, only its number (which has
// a size setting of its own) and its label; the draft reads the link at its first words, the number's 14px, and the label at
// 24px. The label's size is the link's setting's: the link shows its own value nowhere. Real case: the Indus drawer rows.
const LINK = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const NUM = `${ LINK } > .sgs-nav-drawer-menu__ornament`;
const LABEL = `${ LINK } > .sgs-nav-drawer-menu__link-text`;
const MENU = {
	block: 'sgs/nav-drawer-menu',
	elements: { '': paint( { 'font-size': '16px' } ), [ LINK ]: paint( { 'font-size': '16px' } ), [ NUM ]: paint( { 'font-size': '16px' } ), [ LABEL ]: paint( { 'font-size': '16px' } ) },
	settings: { itemFontSize: at( [ LINK ], 'font-size', [ LINK, NUM, LABEL ] ), itemOrnamentSize: at( [ NUM ], 'font-size' ) },
	discovered: {},
};
const worded = ( styles, words ) => ( { ...snap( styles ), words, textLines: 1 } );

function runMenu( { label = worded( { 'font-size': '24px' }, 'Home' ), cal = MENU, link = {} } = {} ) {
	const skeleton = [ { name: 'sgs/nav-drawer-menu', draftRef: 'menu', draftSlots: { [ LINK ]: 'link', [ NUM ]: 'num', [ LABEL ]: 'label' }, attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ro' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, {
		'0:': snap( { 'font-size': '16px' } ),
		[ `0:${ LINK }` ]: snap( { 'font-size': '14px', ...link } ),
		[ `0:${ NUM }` ]: worded( { 'font-size': '14px' }, '01' ),
		[ `0:${ LABEL }` ]: label,
	} ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out };
}
const px = ( v ) => JSON.stringify( v ?? null ).match( /\d+(?:\.\d+)?/g )?.map( Number ) ?? [];

test( 'MUST FAIL: the label holding a link\'s words sets the link\'s text size, over the link\'s read of its first words', () => {
	const { tree, out } = runMenu();
	assert.ok( px( tree[ 0 ].attributes.itemFontSize ).length && px( tree[ 0 ].attributes.itemFontSize ).every( ( n ) => 24 === n ), `itemFontSize ${ JSON.stringify( tree[ 0 ].attributes.itemFontSize ) }` );
	assert.ok( px( tree[ 0 ].attributes.itemOrnamentSize ).every( ( n ) => 14 === n ), 'the number keeps its own size' );
	assert.equal( out.unmapped.some( ( u ) => /^reach-only/.test( u.reason ) ), false );
	assert.match( out.unmapped.find( ( u ) => /^conflict: itemFontSize/.test( u.reason ) )?.reason ?? '', /keeps the value of the words it shows/ );
} );

test( 'negative controls: a label with no words of its own, another unowned text styled otherwise, or a root setting stays reach-only', () => {
	const bare = runMenu( { label: snap( { 'font-size': '24px' } ) } );
	assert.ok( px( bare.tree[ 0 ].attributes.itemFontSize ).every( ( n ) => 14 === n ), 'no words in the label: the link keeps its read' );
	assert.match( bare.out.unmapped.find( ( u ) => LABEL === u.slot && 'font-size' === u.property )?.reason ?? '', /^reach-only: itemFontSize/ );
	const unowned = { ...MENU, settings: { itemFontSize: MENU.settings.itemFontSize } };
	assert.match( runMenu( { cal: unowned } ).out.unmapped.find( ( u ) => LABEL === u.slot && 'font-size' === u.property )?.reason ?? '', /^reach-only/, 'the number at 14px has no setting of its own: the 24px would reach it' );
	const rooted = { ...MENU, settings: { ...MENU.settings, itemFontSize: at( [ '' ], 'font-size', [ '', LINK, NUM, LABEL ] ) } };
	assert.match( runMenu( { cal: rooted } ).out.unmapped.find( ( u ) => LABEL === u.slot && 'font-size' === u.property )?.reason ?? '', /^reach-only/, 'a root setting reaches the text of the blocks inside it' );
} );

// A spacing set in em on the pill is the same pixels in the smaller count badge inside it, and another number of em there. Real case: Eye Care's
// basket pill, 0.08em of 12.5px, read again as 0.091em of its badge's 11px (2026-12-20).
test( 'MUST FAIL: a part inheriting the value of the element the setting sits on writes nothing, whatever its own font size', () => {
	const spaced = { ...MENU, settings: { ...MENU.settings, itemLetterSpacing: at( [ LINK ], 'letter-spacing', [ LINK, NUM, LABEL ], [ 'em' ] ) } };
	const { tree, out } = runMenu( { cal: spaced, link: { 'font-size': '12.5px', 'letter-spacing': '1px' }, label: worded( { 'font-size': '11px', 'letter-spacing': '1px' }, '3' ) } );
	assert.ok( px( tree[ 0 ].attributes.itemLetterSpacing ).length && px( tree[ 0 ].attributes.itemLetterSpacing ).every( ( n ) => 0.08 === n ), `itemLetterSpacing ${ JSON.stringify( tree[ 0 ].attributes.itemLetterSpacing ) }` );
	assert.equal( out.unmapped.some( ( u ) => LABEL === u.slot && 'letter-spacing' === u.property ), false );
} );

test( 'negative control: the header holding its words is still refused on the accordion\'s root typography', () => {
	const skeleton = [ { name: 'sgs/accordion', draftRef: 'acc', draftSlots: { [ HEADER ]: 'head' }, attributes: {}, innerBlocks: [ { name: 'sgs/accordion-item', draftRef: 'item', attributes: {}, innerBlocks: [] } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ro' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( { 'font-size': '16px' } ), [ `0:${ HEADER }` ]: { ...snap( { 'font-size': '13.333px' } ), words: 'Do you deliver?', textLines: 1 } } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	assert.equal( tree[ 0 ].attributes.fontSize, undefined );
} );
