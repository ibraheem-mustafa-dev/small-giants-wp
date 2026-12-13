// The nav drawer's top row sits inside the padding the draft's drawer root carries (EC-231). Eye Care's mobile menu is a fixed
// panel padded 20px 24px whose first child is the row holding the wordmark and the close button, so the wordmark starts at x24 y28
// and the close button at x(width - 24 - 44) y20. The block's chrome row is a sibling above the body, so the root's top and side
// padding that Fill wrote to the body (drawerPadding) leaves the row at the screen corner. The row takes the root's top and side
// padding added to its own (chromeRowPadding) and the body gives back the top it handed over, so the menu below stays where it was.
// Real inputs: Eye Care's mobile-menu inventory (tests/fixtures/apply-chrome-text-cross), reads of the root and the row as the applier
// takes them at 768 and 375 (the draft's drawer is not drawn at 1440).
// Run: node tools/run-tests.mjs tests/apply-chrome-drawer-row.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { drawerRowAux } from '../lib/apply-chrome-drawer-row.mjs';

const inventory = JSON.parse( fs.readFileSync( new URL( './fixtures/apply-chrome-text-cross/eye-care-mobile-menu-close.json', import.meta.url ), 'utf8' ) );
const ROOT = 'Eye Care Birmingham/1162#0';
const ROW = 'Eye Care Birmingham/1163#0';
const target = { tpl: ROOT, key: 'k' };
const box = ( top, right, bottom, left ) => ( { styles: { 'padding-top': top, 'padding-right': right, 'padding-bottom': bottom, 'padding-left': left } } );
const MISSING = { missing: true };
const SIDES = { 1440: MISSING, 768: box( '20px', '24px', '20px', '24px' ), 375: box( '20px', '24px', '20px', '24px' ) };
const ROW_READ = { 1440: MISSING, 768: box( '0px', '0px', '0px', '0px' ), 375: box( '0px', '0px', '0px', '0px' ) };
const SAVED = { drawerPadding: { desktop: { top: '20px', right: '24px', bottom: '20px', left: '24px' } }, chromeRowPadding: { desktop: { right: '0px', left: '0px' } } };
const ctx = ( extra = {} ) => ( { saved: SAVED, block: 'sgs/nav-drawer', target, clientData: { inventory }, draft: SIDES, live: {}, aux: { [ ROW ]: ROW_READ }, recordsIndex: null, ...extra } );
const rowItem = ( items ) => items.find( ( i ) => 'drawerRowInset' === i.prop );
const written = ( item, attr ) => item.writes.find( ( w ) => w.attr === attr )?.value;

test( 'the row is read beside the drawer: the parent of the close button, when it is the root\'s own child', () => {
	assert.deepEqual( drawerRowAux( { target, clientData: { inventory } } ).map( ( a ) => a.tpl ), [ ROW ] );
} );

test( 'MUST FAIL: Eye Care row takes the root\'s top and side padding, the body gives back the top', () => {
	const item = rowItem( chrome.decide( ctx() ) );
	assert.equal( item?.status, 'op', item?.why );
	assert.deepEqual( written( item, 'chromeRowPadding' ), { tablet: { top: '20px', right: '24px', bottom: '0px', left: '24px' } } );
	assert.deepEqual( written( item, 'drawerPadding' ), { tablet: { top: '0px' } } );
	assert.ok( item.writes.every( ( w ) => 'deep' === w.merge ) );
} );

test( 'the row\'s own padding adds to the root\'s', () => {
	const row = { 1440: MISSING, 768: box( '4px', '6px', '8px', '6px' ), 375: box( '4px', '6px', '8px', '6px' ) };
	const item = rowItem( chrome.decide( ctx( { aux: { [ ROW ]: row } } ) ) );
	assert.deepEqual( written( item, 'chromeRowPadding' ), { tablet: { top: '24px', right: '30px', bottom: '8px', left: '30px' } } );
} );

test( 'a width where the root pads differently is its own tier', () => {
	const draft = { ...SIDES, 375: box( '16px', '20px', '16px', '20px' ) };
	const item = rowItem( chrome.decide( ctx( { draft } ) ) );
	assert.deepEqual( written( item, 'chromeRowPadding' ).mobile, { top: '16px', right: '20px', bottom: '0px', left: '20px' } );
	assert.deepEqual( written( item, 'drawerPadding' ).mobile, { top: '0px' } );
} );

test( 'a run on a clone that already holds the row\'s padding is equal, not written again', () => {
	const saved = {
		drawerPadding: { desktop: { top: '20px', right: '24px', bottom: '20px', left: '24px' }, tablet: { top: '0px' } },
		chromeRowPadding: { desktop: { right: '0px', left: '0px' }, tablet: { top: '20px', right: '24px', bottom: '0px', left: '24px' } },
	};
	assert.equal( rowItem( chrome.decide( ctx( { saved } ) ) ).status, 'equal' );
} );

test( 'control: a root that carries no padding gives the row nothing', () => {
	const none = { 1440: MISSING, 768: box( '0px', '0px', '0px', '0px' ), 375: box( '0px', '0px', '0px', '0px' ) };
	assert.equal( rowItem( chrome.decide( ctx( { draft: none } ) ) ), undefined );
} );

test( 'control: a close button that is not inside a row of the root (the root\'s own child) is left to the existing settings', () => {
	const flat = inventory.map( ( e ) => ( ROW === e.key ? e : 'Eye Care Birmingham/1165#0' === e.key ? { ...e, parentKey: ROOT } : e ) );
	assert.deepEqual( drawerRowAux( { target, clientData: { inventory: flat } } ), [] );
	assert.equal( rowItem( chrome.decide( ctx( { clientData: { inventory: flat }, aux: {} } ) ) ), undefined );
} );

test( 'control: a block that is not the nav drawer is left alone', () => {
	assert.equal( rowItem( chrome.decide( ctx( { block: 'sgs/container' } ) ) ), undefined );
} );

test( 'control: Mama\'s drawer (a root with no padding, a row that pads itself) gets no row inset', () => {
	const mama = JSON.parse( fs.readFileSync( new URL( './fixtures/apply-chrome-text-cross/mamas-nav-drawer-close.json', import.meta.url ), 'utf8' ) );
	const root = { tpl: 'Home>SiteHeader@7#0/56#0', key: 'k' };
	const row = 'Home>SiteHeader@7#0/57#0';
	const none = { 1440: box( '0px', '0px', '0px', '0px' ), 768: box( '0px', '0px', '0px', '0px' ), 375: box( '0px', '0px', '0px', '0px' ) };
	assert.equal( drawerRowAux( { target: root, clientData: { inventory: mama } } )[ 0 ].tpl, row );
	assert.equal( rowItem( chrome.decide( ctx( { target: root, clientData: { inventory: mama }, draft: none, aux: { [ row ]: box( '10px', '12px', '10px', '20px' ) && { 1440: box( '10px', '12px', '10px', '20px' ) } } } ) ) ), undefined );
} );
