// The nav drawer's close icon is sized by the ink of the draft's text cross (MM-014, EC-231). Both Mama's and Eye Care draw the cross as a
// 28px "×" in a button; the block's own close glyph is the Lucide x, whose ink is 14 of its 24 units (0.5833 of its size), so the size
// that draws the draft's ink (11px at 28px) is 11 / 0.5833, about 18.9px, never the block default 28px. Real inputs: Eye Care's mobile-menu
// inventory and Mama's nav-drawer-left inventory (trimmed to the drawer); Indus draws bars (control, unchanged).
// No ink is assumed where a read measured none: the ink of a character depends on the draft's font.
// Run: node tools/run-tests.mjs tests/apply-chrome-closeicon-text-cross.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { closeGlyph, closeIconSize, crossFit, draftBarHeight, draftTextCross, inkShare, lucideSvg } from '../lib/apply-chrome-closeicon.mjs';
import { recordIndex } from '../lib/apply-records.mjs';

const load = ( f ) => JSON.parse( fs.readFileSync( new URL( `./fixtures/apply-chrome-text-cross/${ f }`, import.meta.url ), 'utf8' ) );
const EYE = { inventory: load( 'eye-care-mobile-menu-close.json' ), target: { tpl: 'Eye Care Birmingham/1162#0', key: 'k' } };
const MAMA = { inventory: load( 'mamas-nav-drawer-close.json' ), target: { tpl: 'Home>SiteHeader@7#0/56#0', key: 'k' } };
const READ = ( key, ink ) => ( { [ key ]: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { ink } ] ) ) } );
const ctx = ( world, extra = {} ) => ( { saved: { closeIconSize: { desktop: '28px' } }, block: 'sgs/nav-drawer', target: world.target, clientData: { inventory: world.inventory }, draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), ...extra } );
const sizeOf = ( items ) => items.find( ( i ) => 'closeIconSize' === i.prop );

test( 'the block default close glyph is the Lucide x, whose ink is 0.5833 of its size', () => {
	assert.ok( Math.abs( inkShare( lucideSvg( 'x' ) ) - 14 / 24 ) < 1e-9 );
	assert.equal( lucideSvg( 'not-an-icon' ), null );
} );

test( 'MUST FAIL: Eye Care text cross, measured ink 11px wide: closeIconSize is 11 / 0.5833 = 19px, not the default 28px', () => {
	const key = closeGlyph( { target: EYE.target, clientData: { inventory: EYE.inventory } } )[ 0 ].key;
	const item = sizeOf( chrome.decide( ctx( EYE, { aux: READ( 'Eye Care Birmingham/1165#0', { w: 11, h: 10 } ) } ) ) );
	assert.ok( key, 'the close button is read as an aux element' );
	assert.equal( item?.status, 'op', item?.why );
	assert.deepEqual( item.writes[ 0 ].value, { desktop: '19px' } );
} );

test( 'Mama\'s nav drawer: the same rule sizes its text cross (measured ink 10.9px)', () => {
	const item = sizeOf( chrome.decide( ctx( MAMA, { aux: READ( 'Home>SiteHeader@7#0/59#0', { w: 10.9, h: 10 } ) } ) ) );
	assert.deepEqual( item.writes[ 0 ].value, { desktop: '18.5px' } );
} );

test( 'no measured ink in the read: a no-setting row keeps the gap visible, no size is assumed from the font size', () => {
	const item = sizeOf( chrome.decide( ctx( EYE ) ) );
	assert.equal( item.status, 'no-setting', item.why );
	assert.equal( item.writes, undefined );
	assert.match( item.why, /no measured ink/ );
} );

test( 'the draft ink differing by tier writes the tier that differs and keeps the others on desktop', () => {
	const read = { 'Eye Care Birmingham/1165#0': { 1440: { ink: { w: 11 } }, 768: { ink: { w: 11 } }, 375: { ink: { w: 8.4 } } } };
	const item = sizeOf( chrome.decide( ctx( EYE, { aux: read } ) ) );
	assert.deepEqual( item.writes[ 0 ].value, { desktop: '19px', mobile: '14.5px' } );
} );

test( 'a size already saved is equal, not rewritten', () => {
	const item = sizeOf( chrome.decide( ctx( EYE, { saved: { closeIconSize: { desktop: '19px' } }, aux: READ( 'Eye Care Birmingham/1165#0', { w: 11, h: 10 } ) } ) ) );
	assert.equal( item.status, 'equal' );
} );

test( 'a saved custom closeIcon is sized by its own ink share', () => {
	const svg = '<svg viewBox="0 0 30 30" stroke-width="3" stroke-linecap="round"><path d="M6 6L24 24M24 6L6 24"/></svg>';
	const item = sizeOf( chrome.decide( ctx( EYE, { saved: { closeIcon: { source: 'custom', svg }, closeIconSize: { desktop: '28px' } }, aux: READ( 'Eye Care Birmingham/1165#0', { w: 12.6 } ) } ) ) );
	assert.deepEqual( item.writes[ 0 ].value, { desktop: '18px' }, '12.6 / ((18 + 3) / 30) = 18' );
} );

test( 'control: a saved glyph whose ink share cannot be read is a no-setting row, not a guess', () => {
	const item = sizeOf( chrome.decide( ctx( EYE, { saved: { closeIcon: { source: 'custom', svg: '<svg viewBox="0 0 24 24"><g transform="rotate(10)"><circle cx="12" cy="12" r="5"/></g></svg>' } } } ) ) );
	assert.equal( item.status, 'no-setting' );
} );

test( 'control: a drawer with no text cross or bars gets no close size decision', () => {
	const none = { inventory: EYE.inventory.filter( ( e ) => 'button' !== e.tag ), target: EYE.target };
	assert.equal( sizeOf( chrome.decide( ctx( none ) ) ), undefined );
	assert.deepEqual( closeGlyph( { target: none.target, clientData: { inventory: none.inventory } } ), [] );
} );

test( 'control: a short-text button outside the drawer (the size guide button, another surface) is not the close cross', () => {
	assert.equal( draftTextCross( EYE.inventory, { tpl: 'Eye Care Birmingham/1166#0' } ), null, 'the nav list holds no short-text button' );
	assert.equal( draftTextCross( EYE.inventory, EYE.target ).key, 'Eye Care Birmingham/1165#0' );
} );

test( 'control: a drawer with a "+" expander button and an svg close gets no decision, and no aux element is read', () => {
	const drawn = [
		{ key: 'D/1#0', tag: 'div', attrs: {}, words: '' },
		{ key: 'D/2#0', parentKey: 'D/1#0', tag: 'button', attrs: { 'aria-label': 'Menu' }, words: '' },
		{ key: 'D/3#0', parentKey: 'D/2#0', tag: 'svg', attrs: {}, words: '' },
		{ key: 'D/4#0', parentKey: 'D/1#0', tag: 'button', attrs: {}, words: '+' },
	];
	const world = { inventory: drawn, target: { tpl: 'D/1#0', key: 'k' } };
	assert.equal( sizeOf( chrome.decide( ctx( world, { aux: READ( 'D/4#0', { w: 7 } ) } ) ) ), undefined );
	assert.deepEqual( closeGlyph( { target: world.target, clientData: { inventory: drawn } } ), [] );
} );

test( 'a button is the close by its cross character or by its accessible name or class, not by being short', () => {
	const mk = ( words, attrs ) => [ { key: 'D/1#0', tag: 'div', attrs: {}, words: '' }, { key: 'D/2#0', parentKey: 'D/1#0', tag: 'button', attrs, words } ];
	const found = ( inv ) => draftTextCross( inv, { tpl: 'D/1#0' } )?.key ?? null;
	for ( const ch of [ '\u00d7', 'x', 'X', '\u2715', '\u2716', '\u2573' ] ) {
		assert.equal( found( mk( ch, {} ) ), 'D/2#0', `cross character ${ ch }` );
	}
	assert.equal( found( mk( 'ab', { 'aria-label': 'Close' } ) ), 'D/2#0', 'aria-label says close' );
	assert.equal( found( mk( 'ab', { class: 'drawer__close' } ) ), 'D/2#0', 'class says close' );
	assert.equal( found( mk( '+', {} ) ), null );
	assert.equal( found( mk( '\u2192', { 'aria-label': 'Next' } ) ), null );
} );

test( 'control: a cross drawn as an svg inside its button is not a text cross', () => {
	const drawn = [ ...EYE.inventory, { key: 'Eye Care Birmingham/9999#0', parentKey: 'Eye Care Birmingham/1165#0', tag: 'svg', attrs: {}, words: '' } ];
	assert.equal( draftTextCross( drawn, EYE.target ), null );
} );

test( 'control (Indus): a cross drawn as two rotated bars keeps the bar rule and reads no aux element', () => {
	const bar = ( key, sign ) => ( { key, parentKey: 'Root/118#0', tag: 'span', attrs: { style: `position: absolute; width: 18px; height: 2.5px; transform: rotate(${ sign }45deg);` } } );
	const inventory = [ { key: 'Root/108#0', tag: 'div', attrs: {} }, { key: 'Root/118#0', parentKey: 'Root/108#0', tag: 'button', words: '', attrs: {} }, bar( 'Root/119#0', '' ), bar( 'Root/120#0', '-' ) ];
	const svg = '<svg viewBox="0 0 30 30" stroke-width="2.5" stroke-linecap="round"><path d="M8.64 8.64L21.36 21.36M21.36 8.64L8.64 21.36"/></svg>';
	const c = { saved: { closeIcon: { source: 'custom', svg }, closeIconSize: { desktop: '30px' } }, target: { tpl: 'Root/108#0' }, clientData: { inventory } };
	assert.deepEqual( closeGlyph( c ), [] );
	assert.deepEqual( closeIconSize( c )[ 0 ].writes[ 0 ].value, { desktop: '26px' } );
	assert.deepEqual( strokeOf( closeIconSize( c ) ).writes, [ { attr: 'closeIconStrokeWidth', value: '2.88px' } ] );
} );

const strokeOf = ( items ) => items.find( ( i ) => 'closeIconStrokeWidth' === i.prop );

test( 'MUST FAIL before the fix: a text cross whose lines measured 1.4px writes the size and the thickness that draw the same cross', () => {
	const items = chrome.decide( ctx( EYE, { aux: READ( 'Eye Care Birmingham/1165#0', { w: 11, h: 11, line: 1.4 } ) } ) );
	// The Lucide x spans 12 of 24 units: (11 - 1.4) / 12 * 24 = 19px, and 1.4px at 19px is 1.77 units.
	assert.deepEqual( sizeOf( items ).writes[ 0 ].value, { desktop: '19px' } );
	assert.deepEqual( strokeOf( items ).writes, [ { attr: 'closeIconStrokeWidth', value: '1.77px' } ] );
	const drawn = ( 12 / 24 ) * 19 + ( 1.77 / 24 ) * 19;
	assert.ok( Math.abs( drawn - 11 ) < 0.3, `the clone's cross is ${ drawn }px wide` );
} );

test( 'negative controls: no measured line, a line equal to the glyph\'s own, or an unreadable glyph writes no thickness', () => {
	assert.equal( strokeOf( chrome.decide( ctx( EYE, { aux: READ( 'Eye Care Birmingham/1165#0', { w: 11, h: 10 } ) } ) ) ), undefined );
	assert.equal( strokeOf( chrome.decide( ctx( EYE, { aux: READ( 'Eye Care Birmingham/1165#0', { w: 14, h: 14, line: 2 } ) } ) ) ), undefined, '2 units at 24px is the Lucide default' );
	assert.equal( crossFit( { svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/></svg>', ink: 11, line: 2 } ), null );
	assert.equal( crossFit( { svg: lucideSvg( 'x' ), ink: 2, line: 2 } ), null, 'a line as wide as the ink is no cross' );
	const bars = ( h ) => [ { key: 'D/1#0', tag: 'div', attrs: {} }, ...h.map( ( x, i ) => ( { key: `D/${ i + 2 }#0`, parentKey: 'D/1#0', tag: 'span', attrs: { style: `width: 18px; height: ${ x }px; transform: rotate(${ i ? '-' : '' }45deg)` } } ) ) ];
	assert.equal( draftBarHeight( bars( [ 2, 2 ] ), { tpl: 'D/1#0' } ), 2 );
	assert.equal( draftBarHeight( bars( [ 2, 3 ] ), { tpl: 'D/1#0' } ), null, 'bars of two heights give no thickness' );
} );
