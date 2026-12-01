// An image the draft draws below the first screen at every read width loads later (lib/media/load-later.mjs, called from
// lib/fill-resolve.mjs). On a page with no measured fold (a template: the Shop) the framework counts the first two sections
// as the first screen (includes/motion/class-sgs-motion-fold.php::FOLD_SECTIONS), so Mama's Shop gift promo, in the
// section that also holds the product grid, loaded eagerly though the draft draws it 2,000 px and more down. The image's
// own Load priority ("later") says otherwise, for that image only, without changing the shared rule (Bean, 2026-12-01).
// Run: node tools/run-tests.mjs tests/media-load-later.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLaterWrites, FIRST_SCREEN } from '../lib/media/load-later.mjs';
import { blockMediaSlots } from '../lib/media/slots.mjs';
import { pictureRects } from '../lib/fill-media.mjs';

const SLOTS = [ { prefix: '', context: 'content', loading: 'loading' } ];
const at = ( y375, y768, y1440 ) => ( { 375: { y: y375, h: 200 }, 768: { y: y768, h: 200 }, 1440: { y: y1440, h: 200 } } );

test( 'MUST FAIL: the Shop gift promo, drawn 2,000 px and more down at every width, loads later', () => {
	const r = loadLaterWrites( { slots: SLOTS, attributes: {}, rects: at( 2480, 2210, 2050 ) } );
	assert.deepEqual( r.writes, [ { attr: 'loading', value: 'later', merge: 'replace' } ] );
	assert.match( r.notes.join( ' ' ), /below the first screen at 375, 768, 1440/ );
} );

test( 'negative control: an image on the first screen at any width, or with no position read, keeps the automatic rule', () => {
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: at( 700, 2210, 2050 ) } ).writes, [], 'on the phone\'s first screen (812 px)' );
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: at( 2480, 2210, 880 ) } ).writes, [], 'its top inside the desktop\'s first 900 px' );
	// A taller window than the draft read's, or a live header shorter than the draft's, shows a picture just below the read's
	// screen at once: only a picture two screens down or more is surely off it.
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: at( 1300, 1300, 920 ) } ).writes, [], 'just below the first screen at 1440 (920 px)' );
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: at( 1500, 1900, 1900 ) } ).writes, [], 'under two phone screens down (1,624 px) at 375' );
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: at( 1700, 1850, 1850 ) } ).writes, [ { attr: 'loading', value: 'later', merge: 'replace' } ], 'two screens down at every width' );
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: {} } ).writes, [], 'no position read' );
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: {}, rects: { 1440: { y: 2050, h: 200 } } } ).writes, [ { attr: 'loading', value: 'later', merge: 'replace' } ], 'a width the image is not drawn at says nothing' );
	assert.equal( FIRST_SCREEN( 375 ), 812 );
	assert.equal( FIRST_SCREEN( 1440 ), 900 );
} );

test( 'negative control: a Load priority the block already holds is kept, and a block with no such setting or two images is left alone', () => {
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: { loading: 'first' }, rects: at( 2480, 2210, 2050 ) } ).writes, [], 'first, chosen by hand' );
	assert.deepEqual( loadLaterWrites( { slots: SLOTS, attributes: { loading: 'later' }, rects: at( 2480, 2210, 2050 ) } ).writes, [], 'already later' );
	assert.deepEqual( loadLaterWrites( { slots: [ { prefix: '', context: 'content', loading: null } ], attributes: {}, rects: at( 2480, 2210, 2050 ) } ).writes, [] );
	const two = [ { prefix: 'a', context: 'content', loading: 'aLoading' }, { prefix: 'b', context: 'content', loading: 'bLoading' } ];
	assert.deepEqual( loadLaterWrites( { slots: two, attributes: {}, rects: at( 2480, 2210, 2050 ) } ).writes, [], 'which image the position belongs to is not known' );
	assert.deepEqual( loadLaterWrites( { slots: [ { prefix: 'bg', context: 'background', loading: 'bgLoading' } ], attributes: {}, rects: at( 2480, 2210, 2050 ) } ).writes, [], 'a background slot is not the picture the position belongs to' );
} );

test( 'the real sgs/media block offers its Load priority to the rule', () => {
	assert.ok( blockMediaSlots( 'sgs/media' ).some( ( s ) => 'content' === s.context && 'loading' === s.loading ), JSON.stringify( blockMediaSlots( 'sgs/media' ) ) );
} );

test( 'pictureRects reads the one picture of a node where the draft draws it, and nothing for a node with no single picture', () => {
	const targets = [ { slot: '', id: 'r' }, { slot: '.img', id: 'i' } ];
	const reads = { 1440: { r: { rect: { y: 1900, h: 400 } }, i: { img: true, rect: { y: 2050, h: 200 } } }, 768: { i: { img: true, rect: { y: 2210, h: 200 } } }, 375: { i: { missing: true, rect: { y: 0, h: 0 } } } };
	const readAt = ( t, w ) => reads[ w ]?.[ t.id ];
	assert.deepEqual( pictureRects( { targets, readAt, widths: [ 375, 768, 1440 ], at: 1440 } ), { 768: { y: 2210, h: 200 }, 1440: { y: 2050, h: 200 } } );
	const none = { 1440: { r: { rect: { y: 0, h: 10 } } } };
	assert.deepEqual( pictureRects( { targets, readAt: ( t, w ) => none[ w ]?.[ t.id ], widths: [ 1440 ], at: 1440 } ), {} );
} );

test( 'MUST FAIL: a picture the draft paints as the own background of its box (the Shop gift banner) has its position read', () => {
	const targets = [ { slot: '', id: 'r' } ];
	const bg = { rect: { y: 2050, h: 200 }, media: [ { tag: 'img', element: { ownBackground: true } } ] };
	assert.deepEqual( pictureRects( { targets, readAt: () => bg, widths: [ 1440 ], at: 1440 } ), { 1440: { y: 2050, h: 200 } } );
	const plain = { rect: { y: 2050, h: 200 }, media: [ { tag: 'img', element: {} } ] };
	assert.deepEqual( pictureRects( { targets, readAt: () => plain, widths: [ 1440 ], at: 1440 } ), {}, 'negative control: a picture inside the box is not the own background of the box' );
	const two = [ { slot: '.a', id: 'a' }, { slot: '.b', id: 'b' } ];
	const imgs = { a: { img: true, rect: { y: 2050, h: 200 } }, b: { img: true, rect: { y: 2300, h: 200 } } };
	assert.deepEqual( pictureRects( { targets: two, readAt: ( t ) => imgs[ t.id ], widths: [ 1440 ], at: 1440 } ), {}, 'negative control: two real images stay undecided' );
	const mixed = { a: { img: true, rect: { y: 2050, h: 200 } }, b: { img: true, rect: { y: 2300, h: 200 } }, c: bg };
	assert.deepEqual( pictureRects( { targets: [ ...two, { slot: '.c', id: 'c' } ], readAt: ( t ) => mixed[ t.id ], widths: [ 1440 ], at: 1440 } ), {}, 'negative control: a background beside two images decides nothing' );
} );

test( 'MUST FAIL: the banner listed as the block and as its picture part, one box read twice, is still one picture', () => {
	const targets = [ { slot: '', id: 'r' }, { slot: '.sgs-media-el', id: 'i' } ];
	const bg = { rect: { y: 2192, h: 200 }, media: [ { tag: 'img', element: { ownBackground: true } } ] };
	assert.deepEqual( pictureRects( { targets, readAt: () => bg, widths: [ 1440 ], at: 1440 } ), { 1440: { y: 2192, h: 200 } } );
} );
