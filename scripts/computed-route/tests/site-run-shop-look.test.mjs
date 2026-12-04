// The shop-look stage of a site run (lib/site-run-shop-look.mjs, Spec 48 FR-48-87): which part-look surfaces a run takes, when the
// stage is not applicable, and how a refusal, a REFUSED surface, a failed verify and a missing seed are recorded. Made-up surfaces
// and rows only; nothing runs a site. The wiring (the stage's place among the run's stages) is read from site-run.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHOP_LOOK, hasShop, shopLookArgs, shopLookOutcome, shopLookPlan } from '../lib/site-run-shop-look.mjs';
import { unknownStages } from '../site-run.mjs';

// Four part-look surfaces on three owners: `beta` reads alpha's post and is signed in, `gamma` is never verified, `delta` is its own.
const LOCATORS = { surfaces: { alpha: {}, beta: { entryOf: 'alpha', signedIn: true }, gamma: { verify: false }, delta: {} } };
const SHOP_ROWS = [ { postType: 'page', template: 'cart' }, { postType: 'page', template: 'page' } ];
const SURFACES = { alpha: {}, gamma: {}, delta: {}, home: {} };
const SEED = { file: 'seed-out.json', why: null };
const NO_SEED = { file: null, why: 'no --shop-seed was given' };
const plan = ( o = {} ) => shopLookPlan( { locators: LOCATORS, surfaces: SURFACES, rows: SHOP_ROWS, keys: Object.keys( SURFACES ), asked: true, seed: SEED, login: 'u:p', ...o } );
const names = ( p ) => p.items.map( ( i ) => `${ i.surface }:${ i.action }` );

test( 'MUST FAIL WITHOUT THE RULE: a shop client takes every part-look surface whose owner surface the run covers, in the locators\' order', () => {
	const p = plan();
	assert.equal( p.none, null );
	assert.deepEqual( names( p ), [ 'alpha:run', 'beta:run', 'gamma:run', 'delta:run' ] );
	assert.deepEqual( p.items.map( ( i ) => i.owner ), [ 'alpha', 'alpha', 'gamma', 'delta' ], 'beta belongs to the surface it reads (entryOf), not to a surface of its own name' );
} );

test( 'a client with no commerce row in its page map has no shop look: the stage is recorded not applicable, with the reason', () => {
	const p = plan( { rows: [ { postType: 'page', template: 'page' }, { postType: 'sgs_header' } ] } );
	assert.deepEqual( p.items, [] );
	assert.equal( p.none.na, true );
	assert.match( p.none.reason, /no basket, checkout, account, shop or product surface/ );
	assert.equal( hasShop( [ { postType: 'product', template: 'single-product' } ] ), true );
	assert.equal( hasShop( [ { postType: 'page', template: 'my-account', slug: 'my-account' } ] ), true, 'the account page counts' );
	assert.equal( hasShop( [] ), false );
} );

test( 'a stage --stages leaves out is recorded as not run (not not-applicable), so --strict counts it', () => {
	const p = plan( { asked: false } );
	assert.deepEqual( p.none, { reason: 'not in --stages', na: false } );
} );

test( 'a client whose surfaces.json holds none of the owner surfaces is not applicable, and names them', () => {
	const p = plan( { surfaces: { home: {} }, keys: [ 'home' ] } );
	assert.equal( p.none.na, true );
	assert.match( p.none.reason, /surfaces\.json holds none of the surfaces the shop look belongs to \(alpha, gamma, delta\)/ );
} );

test( '--only takes just the part-look surfaces that belong to the surfaces in the run', () => {
	const p = plan( { keys: [ 'alpha', 'home' ], only: [ 'alpha', 'home' ] } );
	assert.deepEqual( names( p ), [ 'alpha:run', 'beta:run' ], 'gamma and delta belong to surfaces the run leaves out, and nothing is recorded for them' );
	const none = plan( { keys: [ 'home' ], only: [ 'home' ] } );
	assert.equal( none.none.na, true );
	assert.match( none.none.reason, /--only leaves out every surface the shop look belongs to \(alpha, gamma, delta\)/ );
} );

test( 'a part-look surface whose owner surfaces.json lacks is named not applicable, and only on a run with no --only', () => {
	const lacking = { alpha: {}, home: {} };
	const whole = plan( { surfaces: lacking, keys: [ 'alpha', 'home' ] } );
	assert.deepEqual( names( whole ), [ 'gamma:skip', 'delta:skip', 'alpha:run', 'beta:run' ] );
	assert.equal( whole.items[ 0 ].na, true );
	assert.match( whole.items[ 0 ].reason, /surfaces\.json has no gamma surface/ );
	const some = plan( { surfaces: lacking, keys: [ 'alpha', 'home' ], only: [ 'alpha' ] } );
	assert.deepEqual( names( some ), [ 'alpha:run', 'beta:run' ] );
} );

test( 'a site part-look --write refuses is recorded as the reason, on every surface, never as passed and never as not applicable', () => {
	const p = plan( { refusal: '--write is refused: local-mamas is not a scratch copy (local-mediatest-<name>)' } );
	assert.deepEqual( names( p ), [ 'alpha:skip', 'beta:skip', 'gamma:skip', 'delta:skip' ] );
	for ( const i of p.items ) {
		assert.equal( i.na, false, 'a refusal is a gap --strict counts' );
		assert.match( i.reason, /--write is refused: local-mamas is not a scratch copy/ );
	}
} );

test( 'a surface whose owner failed a stage this run is not written into', () => {
	const p = plan( { blocked: ( owner ) => ( 'gamma' === owner ? 'build: exit 1' : null ) } );
	assert.deepEqual( names( p ), [ 'alpha:run', 'beta:run', 'gamma:skip', 'delta:run' ] );
	const g = p.items.find( ( i ) => 'gamma' === i.surface );
	assert.equal( g.na, false );
	assert.match( g.reason, /its gamma surface failed this run \(build: exit 1\)/ );
} );

test( 'verify goes with the write only where its inputs are present, and the reason it does not is kept', () => {
	const by = ( p ) => Object.fromEntries( p.items.map( ( i ) => [ i.surface, i ] ) );
	const full = by( plan() );
	assert.equal( full.alpha.verify, true );
	assert.equal( full.beta.verify, true, 'the signed-in view verifies with a login' );
	assert.equal( full.gamma.verify, false, 'a surface whose locator says verify: false is never verified' );
	assert.match( full.gamma.why, /real order's address/ );
	const noSeed = by( plan( { seed: NO_SEED } ) );
	assert.equal( noSeed.alpha.verify, false );
	assert.equal( noSeed.alpha.why, 'no --shop-seed was given' );
	const noLogin = by( plan( { login: null } ) );
	assert.equal( noLogin.alpha.verify, true, 'only the signed-in view needs the login' );
	assert.equal( noLogin.beta.verify, false );
	assert.match( noLogin.beta.why, /--shop-login/ );
} );

test( 'the command line writes, verifies only when planned, and passes the login to a signed-in surface alone', () => {
	const run = { client: 'acme', site: 'local-mediatest-acme', out: 'o/alpha', seed: 'seed-out.json', login: 'u:p' };
	const alpha = shopLookArgs( { ...run, item: { surface: 'alpha', verify: true, signedIn: false } } );
	assert.deepEqual( alpha, [ 'scripts/computed-route/part-look.mjs', '--client', 'acme', '--surface', 'alpha', '--site', 'local-mediatest-acme', '--write', '--verify', '--seed', 'seed-out.json', '--out', 'o/alpha' ] );
	const beta = shopLookArgs( { ...run, item: { surface: 'beta', verify: true, signedIn: true } } );
	assert.deepEqual( beta.slice( 8, 13 ), [ '--verify', '--seed', 'seed-out.json', '--login', 'u:p' ] );
	const bare = shopLookArgs( { ...run, item: { surface: 'gamma', verify: false, signedIn: false } } );
	assert.equal( bare.includes( '--verify' ), false );
	assert.equal( bare.includes( '--seed' ), false );
	assert.equal( bare.includes( '--write' ), true );
} );

const TOTALS = 'woocommerce/cart: 12 values to write (1 known not to paint), table rows paired 3/3, parts paired 4/5, 1 unpaired, 0 no locator, 2 no setting\nReport: /x/report.md\n';
const item = ( o = {} ) => ( { surface: 'alpha', verify: true, why: null, ...o } );

test( 'a pass names the values written and the verdict of the verify pass', () => {
	const r = shopLookOutcome( { code: 0, log: `${ TOTALS }alpha: verify compared every part with settings: all match (9 of 9 compared pairs match)\n`, item: item() } );
	assert.equal( r.ok, true );
	assert.match( r.detail, /^12 values written; verify compared every part with settings: all match/ );
	const partial = shopLookOutcome( { code: 0, log: `${ TOTALS }alpha: verify not a full match: 2 of 7 parts with settings not verified, 1 pairs still differ (4 of 5 compared pairs match)\n`, item: item() } );
	assert.equal( partial.ok, true, 'a verdict that is not a full match is reported, and without --strict the run passes' );
	assert.match( partial.detail, /verify not a full match: 2 of 7 parts/ );
} );

test( 'a write with no seed is recorded written, not verified, with the reason: never a verify that did not run', () => {
	const r = shopLookOutcome( { code: 0, log: TOTALS, item: item( { verify: false, why: 'no --shop-seed was given' } ) } );
	assert.equal( r.ok, true );
	assert.equal( r.detail, '12 values written, not verified (no --shop-seed was given)' );
	assert.doesNotMatch( r.detail, /verify (compared|not a full match)/ );
} );

test( 'a verify that was planned and printed no verdict fails', () => {
	const r = shopLookOutcome( { code: 0, log: TOTALS, item: item() } );
	assert.equal( r.ok, false );
	assert.match( r.detail, /the verify pass printed no verdict/ );
} );

test( 'a REFUSED surface fails with part-look\'s own message, though the process only exits 1', () => {
	const log = 'cart: reading Cart.dc.html\nREFUSED checkout: the draft is one file whose pages are its logic\'s own state and part-look.json names no route for this surface\n';
	const r = shopLookOutcome( { code: 1, log, item: item() } );
	assert.equal( r.ok, false );
	assert.match( r.detail, /^REFUSED checkout: the draft is one file/ );
	const sameWithTotals = shopLookOutcome( { code: 0, log: `${ TOTALS }${ log }`, item: item() } );
	assert.equal( sameWithTotals.ok, false, 'a REFUSED line fails whatever else was printed' );
} );

test( 'a failed verify fails with the VERIFY FAILED lines; a thrown error fails with its last line', () => {
	const v = shopLookOutcome( { code: 1, log: `${ TOTALS }VERIFY FAILED alpha: the live read compared none of the located parts\n`, item: item() } );
	assert.equal( v.ok, false );
	assert.match( v.detail, /^VERIFY FAILED alpha: the live read compared none/ );
	assert.equal( shopLookOutcome( { code: 0, log: `${ TOTALS }VERIFY FAILED alpha: x\n`, item: item() } ).ok, false, 'the line fails the stage whatever the exit code' );
	const thrown = shopLookOutcome( { code: 2, log: 'a line\n--write is refused: x is not a scratch copy\n', item: item() } );
	assert.equal( thrown.ok, false );
	assert.equal( thrown.detail, 'exit 2: --write is refused: x is not a scratch copy' );
} );

test( 'a run that printed no totals read no block and passes nothing', () => {
	const r = shopLookOutcome( { code: 0, log: 'alpha: reading Cart.dc.html\nReport: /x/report.md\n', item: item( { verify: false, why: 'x' } ) } );
	assert.equal( r.ok, false );
	assert.match( r.detail, /printed no totals/ );
} );

test( 'the stage is one of the run\'s stages, between apply and the walk, and the run takes it before any walk', () => {
	const source = fs.readFileSync( fileURLToPath( new URL( '../site-run.mjs', import.meta.url ) ), 'utf8' );
	const all = /const ALL_STAGES = \[([^\]]*)\]/.exec( source )[ 1 ].split( ',' ).map( ( s ) => s.trim().replace( /'/g, '' ) );
	assert.deepEqual( all, [ 'inventory', 'propose', 'fill', 'build', 'apply', SHOP_LOOK, 'walk' ] );
	assert.deepEqual( unknownStages( [ 'shop-look', 'walk' ] ), [] );
	assert.deepEqual( unknownStages( [ 'shop-lok' ] ), [ 'shop-lok' ] );
	const finish = source.indexOf( 'await pool( ready.sort(' );
	const look = source.indexOf( 'await shopLookStage(' );
	const walks = source.indexOf( 'await pool( walkable' );
	assert.ok( finish > 0 && look > finish && walks > look, 'builds and applies, then the shop look, then the walks (the walk measures the finished look)' );
	assert.match( source, /usage: site-run\.mjs[^\n]*shop-look/ );
} );

test( 'the stage is wired to the run\'s own facts: --stages, part-look\'s write guard, the failed stages, the seed, the content marker and a failure of its own', () => {
	const source = fs.readFileSync( fileURLToPath( new URL( '../site-run.mjs', import.meta.url ) ), 'utf8' );
	assert.match( source, /asked: stages\.includes\( SHOP_LOOK \)/ );
	assert.match( source, /refusal: await shopLookRefusal\(\)/ );
	assert.match( source, /\.assertMayWrite\( site, readTargets\(\) \)/, 'part-look\'s own guard decides, and the stage adds no second one' );
	assert.match( source, /blocked: failedStageOf/ );
	assert.match( source, /seed: shopSeed, login: shopLogin/ );
	assert.match( source, /seed: shopSeed\.file, login: shopLogin/ );
	assert.match( source, /! kept && markPost\( \{ postId: owner\.target\?\.postId/, 'the post part-look patched is marked again, unless WooCommerce keeps its content' );
	assert.match( source, /await shopLookStage\(\)\.catch\( \( e \) => note\( 'run', SHOP_LOOK, false/, 'a failure of the stage is a failed record, and the walks still run' );
	assert.match( source, /return ctx;\n\t\}/, 'a surface that passed its build and apply goes on to the walk' );
} );
