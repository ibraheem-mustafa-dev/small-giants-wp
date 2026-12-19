// The space a draft puts on the box after a header row the block draws (lib/fill-row-spacing.mjs): a pinned timeline's counter row
// sits 36px above the track, which the draft states on the track's own top margin. The skeleton reads that track as the block's root
// and its list, so the distance was written on the root (above the whole block) and the row's own bottom margin read 0. The pass
// reads the distance as the row's bottom margin, so the block's `panelRowSpacing` holds it. Mutation list: tests/fill-row-spacing.mutations.json.
// Run: node --test tests/fill-row-spacing.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { validate } from '../lib/ledger.mjs';
import { judgeDivergence } from '../../parity/lib/divergences.mjs';
import { foldRowSpacing, rowSpaceAt, straightBefore } from '../lib/fill-row-spacing.mjs';

const ROW = '.sgs-timeline__panel-row';
const db = openDb();
// The calibration of the timeline: the setting that paints the row's bottom margin, at the row's slot.
const cal = { settings: { panelRowSpacing: { slot: ROW } } };

const snap = ( el, y, h, styles = {}, extra = {} ) => ( { el, rect: { x: 0, y, w: 900, h }, layoutRect: { x: 0, y, w: 900, h }, inFlow: true, styles: { 'margin-top': '0px', 'margin-bottom': '0px', ...styles }, ...extra } );
// The stage holds the row (23px tall at y 100) and the track after it; the track's top margin is the space between them where
// the pin runs (1024 and up), and the row is not drawn on the swipe layout.
function setup( { gap = { 1440: 36, 1024: 36, 768: 0, 375: 0 }, rowAt = ( w ) => w >= 1024, trackEl = '0.1', own = '0px', margin = ( g ) => `${ g }px` } = {} ) {
	const flat = [ { name: 'sgs/timeline', attributes: {}, ref: 'cr-ref-x-0' } ];
	const nodes = [ { index: 0, name: 'sgs/timeline', parent: null, targets: [ { id: '0:', slot: '', finder: { tpl: 'T' } }, { id: `0:${ ROW }`, slot: ROW, finder: { tpl: 'R' } }, { id: '0:.sgs-timeline__list', slot: '.sgs-timeline__list', finder: { tpl: 'T' } } ] } ];
	const widths = {};
	const declared = {};
	for ( const w of Object.keys( gap ).map( Number ) ) {
		const drawn = rowAt( w );
		widths[ w ] = {
			'0:': snap( trackEl, 123 + gap[ w ], 400, { 'margin-top': margin( gap[ w ] ) } ),
			[ `0:${ ROW }` ]: drawn ? snap( '0.0', 100, 23, { 'margin-bottom': own } ) : { missing: true, styles: {} },
			'0:.sgs-timeline__list': snap( trackEl, 123 + gap[ w ], 400, { 'margin-top': `${ gap[ w ] }px` } ),
		};
		declared[ w ] = { '0:': { 'margin-top': `${ gap[ w ] }px` }, [ `0:${ ROW }` ]: { 'margin-bottom': own } };
	}
	const sweep = { '0:': { 'margin-top': [ { width: 1440, value: '36px' } ] }, [ `0:${ ROW }` ]: { 'margin-bottom': [ { width: 1440, value: '0px' } ] } };
	return { reads: { widths, declared, sweep }, nodes, flat };
}
const fold = ( s, extra = {} ) => foldRowSpacing( { ...s, refOf: ( n ) => n.ref, db, calFor: () => cal, scope: 'about', entries: [], date: '2026-12-19', ...extra } );

test( 'MUST FAIL: the space between the row and the box after it is the row\'s bottom margin where the row is drawn, and the box\'s top margin is 0', () => {
	const s = setup();
	const out = fold( s );
	assert.deepEqual( [ 1440, 1024 ].map( ( w ) => s.reads.widths[ w ][ `0:${ ROW }` ].styles[ 'margin-bottom' ] ), [ '36px', '36px' ] );
	assert.deepEqual( [ 1440, 1024 ].map( ( w ) => s.reads.widths[ w ][ '0:' ].styles[ 'margin-top' ] ), [ '0px', '0px' ], 'the root no longer carries it' );
	assert.equal( s.reads.widths[ 1440 ][ '0:.sgs-timeline__list' ].styles[ 'margin-top' ], '36px', 'the list part is another slot: its read is left to the shared-read pass' );
	assert.equal( s.reads.declared[ 1440 ][ '0:' ][ 'margin-top' ], '0px' );
	assert.equal( s.reads.declared[ 1440 ][ `0:${ ROW }` ][ 'margin-bottom' ], '36px', 'the code-first read says the same' );
	assert.equal( s.reads.sweep[ '0:' ][ 'margin-top' ], undefined, 'no sweep where the margins were folded' );
	assert.equal( s.reads.sweep[ `0:${ ROW }` ][ 'margin-bottom' ], undefined );
	assert.equal( out.lines.length, 1 );
	assert.match( out.lines[ 0 ], /panel-row.*margin-bottom at 1024: 36px, 1440: 36px/ );
} );

test( 'a width the row is not drawn at, a box with no top margin and a row that already holds the space keep the draft\'s own reads', () => {
	const s = setup();
	fold( s );
	assert.equal( s.reads.widths[ 768 ][ '0:' ].styles[ 'margin-top' ], '0px' );
	assert.equal( s.reads.widths[ 768 ][ `0:${ ROW }` ].missing, true );
	const held = setup( { own: '36px' } );
	assert.deepEqual( fold( held ).lines, [] );
	assert.equal( held.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-top' ], '36px', 'the row\'s own margin gives the space: nothing moves' );
	assert.ok( held.reads.sweep[ '0:' ][ 'margin-top' ], 'nothing folded: the sweep stays' );
	const apart = setup( { trackEl: '0.5' } );
	assert.deepEqual( fold( apart ).lines, [], 'a row that is not the sibling straight before the box is no header row' );
	assert.equal( apart.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-top' ], '36px' );
	const parentGap = setup( { margin: () => '0px' } );
	assert.deepEqual( fold( parentGap ).lines, [], 'a distance a parent\'s gap makes is not the box\'s margin' );
	assert.equal( parentGap.reads.widths[ 1440 ][ `0:${ ROW }` ].styles[ 'margin-bottom' ], '0px' );
	const none = setup( { gap: { 1440: 0, 1024: 0, 768: 0, 375: 0 } } );
	assert.deepEqual( fold( none ).lines, [] );
	assert.equal( straightBefore( '0.0', '0.1' ), true );
	assert.equal( straightBefore( '0.0', '0.2' ), false );
	assert.equal( straightBefore( '0.0', '1.1' ), false );
	assert.equal( straightBefore( undefined, '0.1' ), false );
	assert.equal( rowSpaceAt( snap( '0.0', 100, 23 ), { ...snap( '0.1', 159, 40, { 'margin-top': '36px' } ), inFlow: false } ), null, 'a box out of the flow' );
	assert.equal( rowSpaceAt( { ...snap( '0.0', 100, 23 ), missing: true }, snap( '0.1', 159, 40, { 'margin-top': '36px' } ) ), null, 'a row not read' );
	assert.equal( rowSpaceAt( snap( '0.0', 100, 23 ), snap( '0.1', 159, 40, { 'margin-top': '36px' } ) ), 36 );
} );

test( 'a node with no setting that paints the row\'s bottom margin keeps the box\'s top margin', () => {
	const s = setup();
	const out = fold( s, { calFor: () => ( { settings: {} } ) } );
	assert.deepEqual( out.lines, [] );
	assert.equal( s.reads.widths[ 1440 ][ '0:' ].styles[ 'margin-top' ], '36px' );
	assert.equal( fold( setup(), { calFor: () => { throw new Error( 'no calibration' ); } } ).lines.length, 0 );
} );

test( 'MUST FAIL: the ledger names the row\'s 36px and the root\'s 0, or Solve and the walker set them back to the draft\'s', () => {
	const out = fold( setup() );
	assert.equal( validate( out.ledger ), true );
	assert.deepEqual( out.ledger.map( ( e ) => [ e.path, e.property, e.expected.value, e.widths ] ), [ [ '', 'margin-top', '0px', [ 1024, 1440, 1920 ] ], [ ROW, 'margin-bottom', '36px', [ 1024, 1440, 1920 ] ] ] );
	const judge = ( width, path, key, draft, live ) => judgeDivergence( out.ledger, { state: 'base', width }, { ref: 'cr-ref-x-0', path, key, draft, live }, 1 );
	assert.ok( judge( 1440, '', 'margin-top', '36px', '0px' ), 'the box\'s draft top margin against the live root\'s 0' );
	assert.ok( judge( 1920, ROW, 'margin-bottom', '0px', '36px' ), 'the row\'s draft 0 against the live 36' );
	assert.equal( judge( 1440, '', 'margin-top', '36px', '20px' ), null, 'a different live value is still a fault' );
	assert.equal( judge( 768, ROW, 'margin-bottom', '0px', '36px' ), null, 'a width the row is not drawn at is not named' );
	assert.deepEqual( fold( setup(), { entries: out.ledger } ).ledger, [], 'a second run adds nothing' );
} );

test( 'Fill runs the pass on the draft reads before anything resolves, and adds its entries to the ledger', () => {
	const fill = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( fill, /const rowSpacing = foldRowSpacing\( \{ reads, nodes, flat, refOf, db,/ );
	assert.match( fill, /addEntries\( ledgerFile, rowSpacing\.ledger \)/ );
	assert.ok( fill.indexOf( 'foldRowSpacing( {' ) < fill.indexOf( 'const nodeCal = nodeCalFor(' ), 'before the resolver judges a row' );
} );
