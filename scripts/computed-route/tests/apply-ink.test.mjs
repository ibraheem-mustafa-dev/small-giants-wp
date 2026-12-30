// An icon is compared by what it draws: Fill sizes a block's glyph by the draft's drawing, so the boxes differ where the icons look alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asDrawn, inkOfMarkup } from '../lib/apply-ink.mjs';
import { lookDiffs } from '../lib/apply-looks.mjs';
import { selectorKit, spaceDiffs, spaceRead } from '../lib/apply-space.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';

const mark = ( from, to, tile = '' ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${ tile }<path fill="#fff" d="M${ from } ${ from }H${ to }V${ to }H${ from }Z"/></svg>`;
const icon = ( x, size, markup, extra = {} ) => ( { kind: 'picture', name: '', tag: 'svg', x, y: 100 - size / 2, w: size, h: size, lh: 0, sel: '.sgs-x__icon', variant: '', state: '', part: 'sgs-x__icon', look: { width: `${ size }px`, height: `${ size }px`, color: 'rgb(255, 255, 255)' }, ...( markup ? { markup } : {} ), ...extra } );
const button = ( padding, x = 0, w = 200 ) => ( { kind: 'box', name: 'Chat', tag: 'a', top: true, x, y: 74, w, h: 52, lh: 0, sel: '&', variant: '', state: '', part: 'root', look: { padding, 'min-height': '52px', 'border-width': '0px', 'border-style': 'none', transform: 'none', 'background-color': 'rgb(0, 128, 0)', 'border-color': 'rgb(0, 0, 0)', 'border-radius': '26px', 'box-shadow': 'none' } } );
const words = ( x ) => ( { kind: 'words', name: 'Chat', tag: 'span', x, y: 92, w: 60, h: 16, lh: 16, sel: '.sgs-x__label', variant: '', state: '', part: 'sgs-x__label', look: { 'font-size': '15px' } } );
const read = ( ...items ) => ( { root: { x: 0, y: 74, w: 200, h: 52 }, items } );
// The draft's mark fills 20 of its 24 units (22px box, 18.33 drawn); the block's own fills its whole box.
const [ part, whole ] = [ mark( 2, 22 ), mark( 0, 24 ) ];
const draft = () => read( button( '0px 18px 0px 14px' ), icon( 14, 22, part ), words( 46 ) );

test( 'an icon drawn as large as the draft draws it is left alone, with the space Fill kept round it', () => {
	const clone = read( button( '0px 18px 0px 15.75px' ), icon( 15.75, 18.5, whole ), words( 46 ) );
	assert.deepEqual( lookDiffs( draft(), clone ).fix.map( ( f ) => f.prop ), [] );
	assert.deepEqual( spaceDiffs( draft(), clone ).fix, [] );
} );

test( 'an icon drawn larger than the draft draws it is closed at the size that draws the same', () => {
	const clone = read( button( '0px 18px 0px 14px' ), icon( 14, 22, whole ), words( 46 ) );
	assert.deepEqual( lookDiffs( draft(), clone ).fix.filter( ( f ) => 'picture' === f.item.kind ).map( ( f ) => [ f.prop, f.value, f.from ] ), [ [ 'width', '18.5px', '22px' ], [ 'height', '18.5px', '22px' ] ] );
	const half = read( button( '0px 18px 0px 14px' ), icon( 14, 18, mark( 6, 18 ) ), words( 46 ) );
	assert.equal( lookDiffs( draft(), half ).fix.find( ( f ) => 'width' === f.prop ).value, '36.5px', 'a drawing that fills half its box is written at twice the size' );
} );

test( 'a side space that is truly wrong is still closed, less what the icon box adds', () => {
	const clone = read( button( '0px 18px 0px 25.75px' ), icon( 25.75, 18.5, whole ), words( 56 ) );
	assert.equal( lookDiffs( draft(), clone ).fix.find( ( f ) => 'padding' === f.prop ).value, '0px 18px 0px 16px' );
	const inset = read( button( '0px 18px 0px 24px' ), icon( 24, 24, mark( 3, 21 ) ), words( 60 ) );
	assert.equal( lookDiffs( draft(), inset ).fix.find( ( f ) => 'padding' === f.prop ).value, '0px 18px 0px 13px', 'the 3px our own icon leaves round its drawing is not written again' );
} );

test( 'the words beside an icon are measured from its drawing, whatever size its box is', () => {
	const clone = read( button( '0px 18px 0px 15.75px' ), icon( 15.75, 18.5, whole ), words( 52 ) );
	assert.deepEqual( spaceDiffs( draft(), clone ).fix.map( ( f ) => [ f.mode, f.axis, Math.round( f.delta ) ] ), [ [ 'gap', 'x', -6 ] ] );
} );

test( 'an icon whose drawing one side cannot give, or that draws its own tile, is compared by its box', () => {
	const box = ( d, c ) => lookDiffs( read( icon( 14, 22, ...d ), icon( 60, 20, whole ) ), read( icon( 14, 18.5, ...c ), icon( 60, 20, whole ) ) ).fix.map( ( f ) => f.value );
	assert.deepEqual( box( [ part ], [ null ] ), [ '22px', '22px' ] );
	assert.deepEqual( box( [ part, { boxed: true } ], [ whole ] ), [ '22px', '22px' ] );
	assert.equal( inkOfMarkup( mark( 6, 18, '<circle cx="12" cy="12" r="12" fill="#070"/>' ) ), null );
	assert.equal( inkOfMarkup( '<svg viewBox="0 0 24 24"><use href="#a"/></svg>' ), null );
} );

test( 'a drawing off the middle of its box is placed where it is drawn', () => {
	const off = '<svg viewBox="0 0 24 24"><path d="M0 6H12V18H0Z"/></svg>';
	const [ d ] = asDrawn( read( icon( 10, 24, off ) ), read( icon( 10, 24, off ) ) );
	assert.deepEqual( [ d.items[ 0 ].x, d.items[ 0 ].w ], [ 10, 12 ] );
} );

// One arrow drawn in a 16 unit grid whose line grows with it, and the same arrow in a 24 unit grid whose line stays 1.24px at any size.
const arrow16 = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polyline points="4,6 8,10 12,6" stroke="rgb(0, 0, 0)" stroke-width="1.8px" fill="none"/></svg>';
const arrow24 = ( effect ) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" vector-effect="none" fill="none"><path d="m6 9 6 6 6-6" fill="none" stroke="rgb(0, 0, 0)" stroke-width="1.24px" vector-effect="${ effect }"/></svg>`;

test( 'MUST FAIL: a line that keeps its width at any size is counted in the units of its drawing', () => {
	const size = { w: 11, h: 11 };
	assert.equal( inkOfMarkup( arrow24( 'non-scaling-stroke' ), size ).share.toFixed( 4 ), '0.6127' );
	const one = ( markup ) => read( button( '0px 18px 0px 14px' ), icon( 14, 11, markup ), words( 46 ) );
	assert.deepEqual( lookDiffs( one( arrow16 ), one( arrow24( 'non-scaling-stroke' ) ) ).fix.map( ( f ) => f.prop ), [] );
} );

test( 'negative control: a line that grows with its drawing is counted as it is written', () => {
	assert.equal( inkOfMarkup( arrow24( 'none' ), { w: 11, h: 11 } ).share.toFixed( 4 ), '0.5517' );
	assert.equal( inkOfMarkup( arrow24( 'none' ) ).share.toFixed( 4 ), '0.5517' );
} );

test( 'MUST FAIL: a page\'s drawing is handed over with the word that its line keeps its width', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 600, height: 400 } } );
		await page.setContent( `<div class="root"><span>Menu</span><svg viewBox="0 0 24 24" width="11" height="11" style="color:#000"><path style="vector-effect:non-scaling-stroke;stroke:#000;stroke-width:1.24px;fill:none" d="m6 9 6 6 6-6"/></svg></div>` );
		const read = await page.evaluate( spaceRead, { roots: [ { key: 'r', finder: '.root' } ], resolveSrc: resolveFinder.toString(), kitSrc: selectorKit.toString() } );
		const drawn = read.r.items.find( ( i ) => 'picture' === i.kind );
		assert.match( drawn.markup, /vector-effect="non-scaling-stroke"/ );
	} finally {
		await browser.close();
	}
} );
