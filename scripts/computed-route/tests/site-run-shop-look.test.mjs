// The shop-look stage of a site run (lib/site-run-shop-look.mjs, Spec 48 FR-48-87): which part-look surfaces a run takes, when the
// stage is not applicable, and how a refusal, a REFUSED surface, a failed verify and a missing seed are recorded. Made-up surfaces
// and rows only; nothing runs a site. The wiring (the stage's place among the run's stages) is read from site-run.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOP_LOOK, hasShop, shopLookArgs, shopLookMayMark, shopLookOutcome, shopLookPlan, shopSeedOf } from '../lib/site-run-shop-look.mjs';
import { contentMarked, contentMarkedPhp } from '../lib/site-build-apply.mjs';
import { failureClass } from '../lib/failure-class.mjs';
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

test( 'MUST FAIL WITHOUT THE RULE: a part-look surface whose owner has no draft page is not applicable with the reason the manifest gives, and its neighbours still run', () => {
	const why = "no draft page: WooCommerce's own cart page keeps its block";
	const p = plan( { surfaces: { ...SURFACES, alpha: { noDraft: why } } } );
	assert.deepEqual( names( p ), [ 'alpha:skip', 'beta:skip', 'gamma:run', 'delta:run' ], 'beta reads the page of alpha, so it has none either' );
	for ( const i of p.items.slice( 0, 2 ) ) {
		assert.equal( i.na, true );
		assert.equal( i.verify, false );
		assert.equal( i.reason, why );
	}
	const refused = plan( { surfaces: { ...SURFACES, alpha: { noDraft: why } }, refusal: 'not a scratch copy' } );
	assert.deepEqual( refused.items.map( ( i ) => i.na ), [ true, true, false, false ], 'a refused site does not turn it into a gap' );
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
	assert.deepEqual( alpha, [ 'scripts/computed-route/part-look.mjs', '--client', 'acme', '--surface', 'alpha', '--site', 'local-mediatest-acme', '--write', '--derive', '--verify', '--seed', 'seed-out.json', '--out', 'o/alpha' ] );
	const beta = shopLookArgs( { ...run, item: { surface: 'beta', verify: true, signedIn: true } } );
	assert.deepEqual( beta.slice( 9, 14 ), [ '--verify', '--seed', 'seed-out.json', '--login', 'u:p' ] );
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
	assert.equal( r.written, 12 );
} );

test( 'MUST FAIL WITHOUT THE RULE: a verify that is not a full match fails the stage, and the detail keeps the write count and the verdict', () => {
	const log = `${ TOTALS }alpha: verify not a full match: 2 of 7 parts with settings not verified, 1 pairs still differ (4 of 5 compared pairs match)\n`;
	const partial = shopLookOutcome( { code: 0, log, item: item() } );
	assert.equal( partial.ok, false, 'a pass that hides a mismatch is not done, even though part-look itself exits 0 without --strict' );
	assert.match( partial.detail, /^12 values written; verify not a full match: 2 of 7 parts with settings not verified, 1 pairs still differ/ );
	assert.equal( partial.written, 12, 'the write finished, so the stage knows what it wrote' );
	assert.equal( failureClass( partial.detail ), 'shop-look-mismatch', 'the failure has its own class, not `other`' );
	const unknown = shopLookOutcome( { code: 0, log: `${ TOTALS }alpha: verify something part-look has never printed\n`, item: item() } );
	assert.equal( unknown.ok, false, 'only the all-match verdict passes' );
} );

test( 'a run with no verify asked is written, not verified, and a failure with no finished write carries no write count', () => {
	assert.equal( shopLookOutcome( { code: 0, log: TOTALS, item: item( { verify: false, why: 'x' } ) } ).written, 12 );
	assert.equal( 'written' in shopLookOutcome( { code: 1, log: `${ TOTALS }REFUSED checkout: x\n`, item: item() } ), false );
	assert.equal( 'written' in shopLookOutcome( { code: 2, log: 'boom\n', item: item() } ), false );
	assert.equal( 'written' in shopLookOutcome( { code: 0, log: 'no totals here\n', item: item() } ), false );
} );

test( 'MUST FAIL WITHOUT THE RULE: the content marker is stored only when the post matched its marker before and part-look wrote values', () => {
	const pass = { ok: true, detail: '12 values written; verify all match', written: 12 };
	assert.equal( shopLookMayMark( { outcome: pass, markedBefore: true, kept: false } ), true );
	assert.equal( shopLookMayMark( { outcome: pass, markedBefore: false, kept: false } ), false, 'a hand-edited post, or one the clone never built, is not marked as the clone\'s own' );
	assert.equal( shopLookMayMark( { outcome: pass, markedBefore: true, kept: true } ), false, 'a post WooCommerce keeps holds no marker' );
	assert.equal( shopLookMayMark( { outcome: { ok: true, detail: '0 values written', written: 0 }, markedBefore: true, kept: false } ), false, 'nothing was written, so the marker still matches and is left alone' );
	assert.equal( shopLookMayMark( { outcome: { ok: false, detail: 'REFUSED x' }, markedBefore: true, kept: false } ), false, 'a failed write is not marked' );
	assert.equal( shopLookMayMark( { outcome: { ok: false, detail: '12 values written; verify not a full match', written: 12 }, markedBefore: true, kept: false } ), true, 'the write itself was the clone\'s own, so a mismatch does not leave it looking like a person\'s edit' );
	assert.equal( shopLookMayMark( { outcome: pass, markedBefore: undefined, kept: false } ), false, 'an unread marker is not a matching one' );
} );

test( 'the marker is read through the site: marked only when the site\'s last line says so, never thrown, and a surface with no post id reads nothing', () => {
	const notes = [];
	const reads = [];
	const runner = ( reply ) => ( php ) => {
		reads.push( php );
		return reply;
	};
	assert.equal( contentMarked( { postId: 12, runPhp: runner( 'marked\n' ), note: ( m ) => notes.push( m ) } ), true );
	assert.equal( contentMarked( { postId: 12, runPhp: runner( 'PHP Notice: x\nmarked' ) } ), true, 'warnings before the answer do not hide it' );
	assert.equal( contentMarked( { postId: 12, runPhp: runner( 'unmarked' ) } ), false, '`unmarked` is not `marked`' );
	assert.equal( contentMarked( { postId: 12, runPhp: runner( '' ) } ), false );
	assert.equal( contentMarked( { postId: undefined, runPhp: runner( 'marked' ) } ), false );
	assert.equal( reads.length, 4, 'no post id, no read' );
	assert.match( reads[ 0 ], /get_post_meta\( 12, '_sgs_site_build_content', true \)/ );
	assert.match( reads[ 0 ], /hash_equals\( \$m, hash\( 'sha256', get_post_field\( 'post_content', 12, 'raw' \) \) \)/, 'the same hash contentMarkPhp stores' );
	assert.match( reads[ 0 ], /'' !== \$m && hash_equals/, 'a post with no marker is never marked' );
	assert.throws( () => contentMarkedPhp( 0 ), /not a post id/ );
	assert.equal( contentMarked( { postId: 12, runPhp: () => { throw new Error( 'ssh dropped' ); }, note: ( m ) => notes.push( m ) } ), false );
	assert.match( notes.at( -1 ), /post 12 could not be read \(ssh dropped\)/ );
	assert.doesNotThrow( () => contentMarked( { postId: 12, runPhp: () => { throw new Error( 'x' ); } } ), 'a failed read without a note does not throw either' );
} );

test( 'MUST FAIL WITHOUT THE RULE: a relative --shop-seed is resolved once against the folder the run started from', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'shop-seed-' ) );
	try {
		fs.writeFileSync( path.join( dir, 'seed-out.json' ), '{}' );
		const found = shopSeedOf( { given: 'seed-out.json', cwd: dir } );
		assert.equal( found.file, path.join( dir, 'seed-out.json' ), 'part-look is spawned from the repository root, so the path it gets is absolute' );
		assert.equal( path.isAbsolute( found.file ), true );
		assert.equal( found.why, null );
		const missing = shopSeedOf( { given: 'gone.json', cwd: dir } );
		assert.equal( missing.file, null );
		assert.equal( missing.why, `the --shop-seed file ${ path.join( dir, 'gone.json' ) } does not exist` );
		assert.equal( shopSeedOf( { given: path.join( dir, 'seed-out.json' ), cwd: 'elsewhere' } ).file, path.join( dir, 'seed-out.json' ), 'an absolute path stays as given' );
		assert.deepEqual( shopSeedOf( { given: null } ), { file: null, why: 'no --shop-seed was given' } );
		const start = process.cwd();
		process.chdir( dir );
		try {
			assert.equal( fs.realpathSync( shopSeedOf( { given: 'seed-out.json' } ).file ), fs.realpathSync( path.join( dir, 'seed-out.json' ) ), 'the default folder is the run\'s own working folder' );
		} finally {
			process.chdir( start );
		}
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

test( 'the login password reaches no file the run writes: it is a child argument only, and part-look prints and stores the user alone', () => {
	const route = fileURLToPath( new URL( '..', import.meta.url ) );
	const read = ( f ) => fs.readFileSync( path.join( route, f ), 'utf8' );
	const args = shopLookArgs( { client: 'acme', item: { surface: 'beta', verify: true, signedIn: true }, site: 's', out: 'o', seed: 'x.json', login: 'u:SECRETPASS' } );
	const outcome = shopLookOutcome( { code: 0, log: 'cart: 12 values to write\nbeta: verify compared every part with settings: all match (1 of 1 compared pairs match)\n', item: item() } );
	assert.equal( JSON.stringify( outcome ).includes( 'SECRETPASS' ), false, 'a record is built from part-look\'s log, which never carries the login' );
	assert.equal( args.includes( 'u:SECRETPASS' ), true, 'the login is passed to part-look as an argument, which the run never writes to a file' );
	// site-run's own files: the status records, the logs of the children and the ledger hold no argv.
	const siteRun = read( 'site-run.mjs' );
	assert.doesNotMatch( siteRun, /writeFileSync\([^)]*(argv|shopLogin)/, 'site-run writes no argv or login to a file' );
	assert.doesNotMatch( siteRun, /console\.log\([^)]*shopLogin/, 'site-run prints no login' );
	// part-look: the only text it prints about the login names the user (signInLive's error), never the password; its report holds no options.
	const signedIn = read( 'lib/part-look-signed-in.mjs' );
	assert.match( signedIn, /did not sign \$\{ user \} in/ );
	assert.doesNotMatch( signedIn, /\$\{ pass \}/, 'the password is typed into the form and never interpolated into text' );
	assert.match( read( 'part-look.mjs' ), /const report = \{ client, site, compare, generated: [^}]*\}/ );
	assert.doesNotMatch( read( 'part-look.mjs' ).match( /const report = \{[^}]*\}/ )[ 0 ], /login|argv/, 'the report.json part-look writes names no login' );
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
	assert.deepEqual( all, [ 'inventory', 'propose', 'fill', 'build', 'toast', 'solve', 'apply', SHOP_LOOK, 'walk' ] );
	assert.deepEqual( unknownStages( [ 'shop-look', 'walk' ] ), [] );
	assert.deepEqual( unknownStages( [ 'shop-lok' ] ), [ 'shop-lok' ] );
	assert.match( source, /await runPasses\( \{[\s\S]*?shopLook: \(\) => shopLookStage\(\)[^\n]*\n\t+walk: walkStage,\n/, 'the passes take the shop look and the walks; their order is proved in site-run-solve.test.mjs' );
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
	assert.match( source, /const markedBefore = ! kept && contentMarked\( \{ postId: owner\.target\?\.postId/, 'the marker is read before part-look writes, and not for a post WooCommerce keeps' );
	assert.ok( source.indexOf( 'const markedBefore = ! kept && contentMarked(' ) < source.indexOf( 'shopLookArgs( { client, item, site' ), 'the marker is read before part-look runs' );
	assert.match( source, /shopLookMayMark\( \{ outcome, markedBefore, kept \} \) && markPost\( \{ postId: owner\.target\?\.postId/, 'the post part-look patched is marked again only where it matched its marker before and part-look wrote' );
	assert.match( source, /const shopSeed = shopSeedOf\( \{ given: flag\( '--shop-seed' \) \} \)/, 'the seed path is resolved once, and the check and the argument both use that path' );
	assert.doesNotMatch( source, /fs\.existsSync\( seedFile \)/ );
	assert.match( source, /shopLookStage\(\)\.catch\( \( e \) => note\( 'run', SHOP_LOOK, false/, 'a failure of the stage is a failed record, and the walks still run' );
	assert.match( source, /return ctx;\n\t\}/, 'a surface that passed its build and apply goes on to the walk' );
} );
