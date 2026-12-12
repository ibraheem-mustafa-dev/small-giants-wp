// Fix R012: a hover write guarded by a part check that read nothing is not kept (apply.mjs::judge). The cart's pill hover colour is
// spread to every part of the block whose setting paints it (lib/apply-state-parts.mjs::stateItemOrParts): the pill's icon and label,
// but also the drawer panel and its Checkout button, which sit in a <dialog> that is not open. The panel check re-read nothing and
// the write stayed, so the drawer's text turned the hover colour (Eye Care EC-023, EC-028). Now the unread part's write goes back and
// the parts the page showed keep theirs. Real inputs: Eye Care's and Mama's header ops and Mama's footer op
// (tests/fixtures/apply-part-ops.json, copied from the clones' build/qa/apply plans).
// Run: node tools/run-tests.mjs tests/apply-judge-unread-part-write.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { judge } from '../apply.mjs';
import { state } from '../lib/apply-family-state.mjs';
import { writeAndCheck } from '../lib/apply-write.mjs';
import { partReads } from '../lib/apply-part-hover.mjs';
import { settled } from '../lib/apply-hover.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { hostedFacts } from '../lib/apply-group-read.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { openDb } from '../lib/db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REAL = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures/apply-part-ops.json' ), 'utf8' ) );
const PAPER = 'rgb(250, 248, 245)';
const PANEL = '.sgs-cart__panel';
const slotOf = ( op, attr ) => op.checks[ op.writes.findIndex( ( w ) => attr === w.attr ) ].part;
// The real op the way stateItemOrParts now records it: each check names the settings of its own part.
const withAttrs = ( op ) => ( { ...op, surface: 's', postId: 7, checks: op.checks.map( ( c, i ) => ( { ...c, attrs: [ op.writes[ i ].attr ] } ) ) } );
const reads = ( ref, facts ) => ( { s: { 1440: { facts: { [ ref ]: facts } } } } );
const shown = ( want ) => ( { rest: { color: 'rgb(0, 0, 0)' }, hover: { color: want, 'background-color': want }, inside: true } );

const EC = withAttrs( REAL[ 'eyecare-header' ][ 0 ] );

test( 'MUST FAIL: the drawer parts of Eye Care\'s pill hover are not kept when the page shows none of them; the pill\'s own parts are', () => {
	const facts = { parts: { [ slotOf( EC, 'iconColourHover' ) ]: shown( PAPER ), [ slotOf( EC, 'pillTextColourHover' ) ]: shown( PAPER ) } };
	const j = judge( [ EC ], reads( EC.ref, facts ) )[ 0 ];
	assert.equal( j.ok, true, 'the op stays: the pill\'s icon and label read the draft\'s value' );
	assert.deepEqual( [ ...j.drop ].sort(), [ 'checkoutColourHover', 'panelTextColourHover' ], 'only the drawer parts\' writes go back' );
	assert.deepEqual( j.results.filter( ( r ) => r.unread ).map( ( r ) => r.part ).sort(), [ slotOf( EC, 'checkoutColourHover' ), PANEL ].sort() );
} );

test( 'MUST FAIL: an op whose every part is unread is not kept at all', () => {
	const j = judge( [ EC ], reads( EC.ref, { parts: {} } ) )[ 0 ];
	assert.equal( j.ok, false );
	assert.equal( j.unchecked, false );
} );

test( 'the recorded op, whose checks name no settings, goes back whole when a part reads nothing', () => {
	const bare = { ...REAL[ 'eyecare-header' ][ 0 ], surface: 's', postId: 7 };
	const facts = { parts: { [ slotOf( bare, 'iconColourHover' ) ]: shown( PAPER ) } };
	assert.equal( judge( [ bare ], reads( bare.ref, facts ) )[ 0 ].ok, false );
} );

test( 'a part that reads but shows another value still fails (the check is not weakened)', () => {
	const facts = { parts: { [ slotOf( EC, 'iconColourHover' ) ]: shown( 'rgb(1, 1, 1)' ), [ slotOf( EC, 'pillTextColourHover' ) ]: shown( PAPER ) } };
	assert.equal( judge( [ EC ], reads( EC.ref, facts ) )[ 0 ].ok, false );
} );

test( 'exemption: a part with a box inside the block\'s element that the pointer never reached keeps its write, unchecked', () => {
	const slot = slotOf( EC, 'iconColourHover' );
	const op = { ...EC, writes: [ EC.writes[ 0 ] ], checks: [ EC.checks[ 0 ] ] };
	const j = judge( [ op ], reads( op.ref, { parts: { [ slot ]: { unreached: true, inside: true } } } ) )[ 0 ];
	assert.deepEqual( [ j.ok, j.unchecked ], [ true, true ] );
	const out = judge( [ op ], reads( op.ref, { parts: { [ slot ]: { unreached: true, inside: false } } } ) )[ 0 ];
	assert.deepEqual( [ out.ok, out.unchecked ], [ false, false ], 'control: the same part with no box inside the element is refused' );
} );

test( 'other client (Mama\'s header): the pill background hover and the drawer Checkout it is spread to are judged part by part', () => {
	const op = withAttrs( REAL[ 'mamas-header' ][ 0 ] );
	const pill = op.checks[ 0 ];
	const j = judge( [ op ], reads( op.ref, { parts: { [ pill.part ]: shown( pill.want ) } } ) )[ 0 ];
	assert.equal( j.ok, true );
	assert.deepEqual( j.drop, [ 'checkoutBgHover' ] );
} );

test( 'other client (Mama\'s footer): a part the page shows is judged on its value, as before', () => {
	const op = withAttrs( REAL[ 'mamas-footer' ][ 0 ] );
	const check = op.checks[ 0 ];
	const good = judge( [ op ], reads( op.ref, { parts: { [ check.part ]: { rest: {}, hover: { [ check.prop ]: check.want }, inside: true } } } ) )[ 0 ];
	assert.deepEqual( [ good.ok, good.unchecked, good.drop ], [ true, false, undefined ] );
	const bad = judge( [ op ], reads( op.ref, { parts: { [ check.part ]: { rest: {}, hover: { [ check.prop ]: 'rgb(9, 9, 9)' }, inside: true } } } ) )[ 0 ];
	assert.equal( bad.ok, false );
} );

test( 'control: a part read under a card\'s hover (hoverHost) is read by the card, not refused here', () => {
	const op = { surface: 's', ref: 'child', checks: [ { width: 1440, prop: 'color', want: PAPER, state: 'hover', part: PANEL, hoverHost: 'card' } ] };
	const rs = { s: { 1440: { facts: { card: { group: { children: [ { key: 'child', rest: {}, hover: {} } ] } }, child: {} } } } };
	assert.ok( hostedFacts( rs.s[ 1440 ].facts.card, 'child' ) );
	assert.equal( judge( [ op ], rs )[ 0 ].ok, true );
} );

test( 'control: ops with no part check judge as before (Indus has none in its plans)', () => {
	const op = { surface: 's', ref: 'r', checks: [ { width: 1440, prop: 'color', want: PAPER, state: 'hover' } ] };
	assert.equal( judge( [ op ], reads( 'r', { hover: { color: PAPER } } ) )[ 0 ].ok, true );
	assert.equal( judge( [ op ], reads( 'r', { hover: { color: 'rgb(1, 1, 1)' } } ) )[ 0 ].ok, false );
	assert.deepEqual( judge( [ { surface: 's', ref: 'r', checks: [] } ], reads( 'r', {} ) ).map( ( j ) => [ j.ok, j.unchecked ] ), [ [ true, true ] ] );
} );

// What stateItemOrParts records: the checks name their own part's settings.
const db = openDb();
const snapshot = loadSnapshot( path.join( HERE, '..', '..', '..', 'sites', 'indus-foods', 'theme-snapshot.json' ) );
const cartSlot = ( attr ) => slotOf( REAL[ 'eyecare-header' ][ 0 ], attr );
const setting = ( slot ) => ( { slot, slots: [ slot ], property: 'color', state: 'hover', forms: [ 'hex', 'slug' ], reachedAt: [ 375, 768, 1440 ] } );
test( 'the state family records, on each part\'s check, the settings that part\'s write holds', () => {
	const attrs = [ 'iconColourHover', 'panelTextColourHover', 'pillTextColourHover', 'checkoutColourHover' ];
	const calibration = { elements: { '': {}, ...Object.fromEntries( attrs.map( ( a ) => [ cartSlot( a ), {} ] ) ) }, settings: Object.fromEntries( attrs.map( ( a ) => [ a, setting( cartSlot( a ) ) ] ) ) };
	const read = ( color ) => ( { 1440: { styles: {}, hover: { color } } } );
	const ctx = { target: { ref: 'cr-ref-x-1', tpl: 'Root/9#0' }, block: 'sgs/cart', saved: {}, recordsIndex: new Map(), db, rawSnapshot: null, snapshot, calFor: () => calibration, draft: read( PAPER ), live: read( 'rgb(1, 1, 1)' ) };
	const item = state.decide( ctx ).find( ( i ) => 'color' === i.prop && 'hover' === i.state );
	assert.equal( item.status, 'op' );
	assert.ok( item.checks.length >= 2 );
	for ( const c of item.checks ) {
		const owner = item.writes.filter( ( w ) => calibration.settings[ w.attr ].slot === c.part ).map( ( w ) => w.attr );
		assert.deepEqual( c.attrs, owner, `${ c.part } names its own settings` );
	}
} );

test( 'the writing half takes back the unread parts\' settings and nothing else of a kept op', async () => {
	const dir = fs.mkdtempSync( path.join( process.env.TEMP ?? os.tmpdir(), 'r012-' ) );
	const patches = [];
	const blocks = { 7: { blocks: { [ EC.ref ]: { block: 'sgs/cart', attrs: { iconColourHover: 'ink' } } } } };
	const facts = { parts: { [ slotOf( EC, 'iconColourHover' ) ]: shown( PAPER ), [ slotOf( EC, 'pillTextColourHover' ) ]: shown( PAPER ) } };
	try {
		const out = await writeAndCheck( {
			site: 'site', label: 'test', outDir: dir, stamp: 'now', ops: [ EC ], patches: [ [ 7, [ { match: EC.ref, set: { iconColourHover: 'paper' } } ] ] ], blocks,
			patch: ( post, list, dry ) => patches.push( { dry, list } ), reread: async () => reads( EC.ref, facts ), judge, keyOf: ( op ) => op.ref,
			hold: async () => {}, turn: { dir: path.join( dir, 'turn' ), pollMs: 5 },
		} );
		assert.equal( out[ 0 ].ok, true );
		const restores = patches.filter( ( p ) => ! p.dry ).slice( 1 );
		assert.equal( restores.length, 1, 'one restore, for the dropped settings' );
		const [ restore ] = restores[ 0 ].list;
		assert.deepEqual( [ ...( restore.unset ?? [] ) ].sort(), [ 'checkoutColourHover', 'panelTextColourHover' ] );
		assert.equal( restore.set?.iconColourHover, undefined, 'the icon colour the page showed is not restored' );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

const PAGE = `<style>.trig{display:block;padding:10px}.panel{display:none}</style>
<div class="cr-ref-t-1"><div class="trig"><span class="label">Bag</span></div><dialog class="panel"><div class="item"><span class="name">Cap</span></div></dialog></div>`;
test( 'a real page: a part of a drawer that is not open has no box inside the element; the pill\'s label does', { timeout: 60000 }, async () => {
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.setContent( PAGE );
		const LABEL = '.trig > .label';
		const NAME = '.panel > .item > .name';
		const done = await partReads( page, { parts: { 'cr-ref-t-1': { [ LABEL ]: [ 'color' ], [ NAME ]: [ 'color' ] } }, finderOf: () => '.cr-ref-t-1', resolveSrc: resolveFinder.toString(), settled, wait: 50 } );
		const parts = done[ 'cr-ref-t-1' ];
		assert.equal( parts[ LABEL ].inside, true );
		assert.equal( parts[ NAME ].inside, false );
		const check = ( part ) => ( { width: 1440, prop: 'color', want: 'rgb(0, 0, 0)', state: 'hover', part } );
		const verdict = ( part ) => judge( [ { surface: 's', ref: 'cr-ref-t-1', checks: [ check( part ) ] } ], reads( 'cr-ref-t-1', { parts } ) )[ 0 ];
		assert.equal( verdict( NAME ).ok, false, 'the closed drawer\'s write goes back' );
		assert.equal( verdict( LABEL ).ok, true, 'the pill\'s label read the value' );
	} finally {
		await browser.close();
	}
} );

// Mama's header pill: the pill's hover fill is the trigger's ::after layer (the recorded check's part is `.sgs-cart__trigger::after`), which
// no selector finds. It is read through its host, the trigger, whose pseudo style is the layer's, so the write is kept (R012).
const PILL = `<style>.sgs-cart__trigger{position:relative;display:block;padding:10px;color:#222}.sgs-cart__trigger::after{content:"";position:absolute;inset:0;z-index:-1;background:rgb(255,255,255)}.sgs-cart__trigger:hover::after{background:rgb(249,207,110)}.sgs-cart__panel{display:none}</style>
<div class="cr-ref-t-1"><button class="sgs-cart__trigger">Bag</button><dialog class="sgs-cart__panel"><div class="sgs-cart__panel-inner"><button class="sgs-cart__panel-checkout">Checkout</button></div></dialog></div>`;
test( 'MUST FAIL: a real page: the pill\'s ::after layer is read through its trigger, so Mama\'s header hover fill is kept and the closed drawer\'s Checkout still goes back', { timeout: 60000 }, async () => {
	const mamas = withAttrs( REAL[ 'mamas-header' ][ 0 ] );
	const [ pill, checkout ] = mamas.checks.map( ( c ) => c.part );
	assert.equal( pill, '.sgs-cart__trigger::after' );
	const browser = await ( await loadChromium() ).chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await page.setContent( PILL );
		const done = await partReads( page, { parts: { 'cr-ref-t-1': { [ pill ]: [ 'background-color' ], [ checkout ]: [ 'background-color' ] } }, finderOf: () => '.cr-ref-t-1', resolveSrc: resolveFinder.toString(), settled, wait: 50 } );
		const parts = done[ 'cr-ref-t-1' ];
		assert.equal( parts[ pill ].inside, true, 'the layer\'s host is inside the block' );
		assert.equal( parts[ pill ].rest[ 'background-color' ], 'rgb(255, 255, 255)' );
		assert.equal( parts[ pill ].hover[ 'background-color' ], 'rgb(249, 207, 110)' );
		assert.equal( parts[ checkout ].inside, false, 'the closed drawer has no box inside the block' );
		const j = judge( [ mamas ], reads( mamas.ref, { parts } ) )[ 0 ];
		assert.equal( j.ok, true, 'the op stays' );
		assert.deepEqual( [ ...j.drop ], [ 'checkoutBgHover' ], 'only the closed drawer\'s write goes back; the pill\'s fill is kept' );
	} finally {
		await browser.close();
	}
} );
