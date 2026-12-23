// tools/sweep-matrix.mjs end to end over a records folder and ledgers written by hand (--no-run, so no site is read): the exit code is 1 under --check
// when any cell is missing, 0 when every cell is read or not applicable with a reason, 2 on a surface it cannot find.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const TOOL = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'tools', 'sweep-matrix.mjs' );
const pw = () => ( { targets: 2, draftShown: 2, liveShown: 2, hover: { items: 0 }, focus: { items: 0 }, active: { items: 0 }, missed: [], expander: null, signature: { draft: [], live: [] } } );

function fixture( { runLedger = true, flipsRead = true, compared = true, census = [], records: surfaceRecords = [], facts = null, acts = { complete: true, rows: [], unread: [] } } = {} ) {
	const dir = fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'sweep-tool-' ) );
	const records = path.join( dir, 'build' );
	const w = ( rel, data ) => {
		fs.mkdirSync( path.dirname( path.join( dir, rel ) ), { recursive: true } );
		fs.writeFileSync( path.join( dir, rel ), JSON.stringify( data ) );
	};
	w( 'build/surfaces.json', { 'site-header': { tree: 'trees/sgs_header/site-header', draftIndex: 'Home.dc.html', states: {} }, 'cart': { tree: 'trees/page/cart.json', draftIndex: 'Home.dc.html', states: {} }, 'page-body': { tree: 'trees/page/x', states: {} } } );
	w( 'build/skeleton/site-header.inventory.json', { elements: [ { key: 'Home@1#0/4#0' } ] } );
	w( 'build/skeleton/page-body.inventory.json', { elements: [] } );
	w( 'build/intake/intake.json', { breakpoints: [ { draft: 'Home.dc.html', thresholds: [ { value: 768, operator: '<', variable: 'w', location: 'Home.dc.html:3' } ] } ], inventory: { surfaces: { records: surfaceRecords }, animations: { records: [] } }, census } );
	facts && w( 'build/intake/facts.json', { elements: facts } );
	const widths = [ 375, 768, 1024, 1440, 1920 ];
	const perWidth = Object.fromEntries( widths.concat( [ 767 ] ).map( ( x ) => [ x, pw() ] ) );
	// What a visitor sees of each read state (lib/sweep-visible.mjs).
	const visible = { rest: Object.fromEntries( widths.map( ( x ) => [ x, { rows: [], things: { draft: 2, live: 2 }, loose: { draft: 0, live: 0 }, compared: 2 } ] ) ) };
	const ledger = { ...( compared ? { visible } : {} ), reads: [ { state: 'rest', widths: widths.concat( flipsRead ? [ 767 ] : [] ), closed: [], perWidth } ], rows: [], options: { hover: true, focusActive: true }, paired: [], unpaired: [], motion: {}, propsList: [ 'color' ], propsRead: 1, ...( runLedger ? { run: { coverage: { byProperty: {}, covered: 0, pairs: 0, elements: 0 } } } : {} ) };
	w( 'out/ledger/site-header/ledger.json', ledger );
	// What a press, a scroll, paint and lines showed (tools/act-check.mjs), which the header group reads.
	acts && w( 'out/act/act.json', acts );
	return { dir, records, out: path.join( dir, 'out' ) };
}
const run = ( f, ...more ) => spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', f.records, '--out', f.out, '--no-run', ...more ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );

test( 'a surface the records do not hold, and a group that is not defined, are usage errors (exit 2)', () => {
	const f = fixture();
	assert.equal( run( f, '--surfaces', 'nope' ).status, 2 );
	assert.equal( run( f, '--surfaces', 'site-header,nope' ).status, 2, 'one unknown surface among known ones is refused, not read around' );
	assert.equal( run( f, '--group', 'footer' ).status, 2 );
	assert.equal( spawnSync( process.execPath, [ TOOL ], { encoding: 'utf8' } ).status, 2 );
} );

test( 'MUST FAIL: --check exits 1 and names the missing cell when the run ledger or a flip width is absent; without --check it still writes the matrix and exits 0', () => {
	const f = fixture( { runLedger: false } );
	const r = run( f, '--surfaces', 'site-header', '--check' );
	assert.equal( r.status, 1 );
	assert.match( fs.readFileSync( path.join( f.out, 'MATRIX.md' ), 'utf8' ), /site-header \/ property \/ run ledger/ );
	assert.equal( run( f, '--surfaces', 'site-header' ).status, 0 );
	const g = fixture( { flipsRead: false } );
	assert.equal( run( g, '--surfaces', 'site-header', '--check' ).status, 1 );
	assert.match( fs.readFileSync( path.join( g.out, 'MATRIX.md' ), 'utf8' ), /site-header \/ breakpoint \/ 768px: the surface was not read at 767 and 768px/ );
} );

test( 'negative control: a surface read at every width with a run ledger and nothing else to read leaves no missing cell (exit 0 under --check); --group header picks the header trees only', () => {
	const f = fixture();
	const r = run( f, '--group', 'header', '--check' );
	assert.equal( r.status, 0, r.stdout + r.stderr );
	const m = JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) );
	assert.deepEqual( m.surfaces, [ 'site-header' ] );
	assert.equal( m.cells.filter( ( c ) => 'missing' === c.status ).length, 0 );
	assert.ok( m.cells.some( ( c ) => 'breakpoint' === c.axis && '768px' === c.key && 'read' === c.status ) );
	assert.ok( m.widths.includes( 767 ) && m.widths.includes( 768 ), 'the sweep widths hold one pixel either side of the draft\'s flip' );
} );

test( 'the state map\'s gaps are the surface\'s own: a draft condition on an element the surface draws, or round one, is a missing cell; another element\'s is not', () => {
	const facts = { 'Home/4': { template: { parent: 'Home/5' } }, 'Home/5': { template: { parent: null } }, 'Home/9': { template: { parent: null } } };
	const f = fixture( { facts, census: [ { kind: 'sc-if', draftId: 'Home:5', component: 'Home' }, { kind: 'sc-if', draftId: 'Home:9', component: 'Home' } ] } );
	assert.equal( run( f, '--surfaces', 'site-header', '--check' ).status, 1 );
	const md = fs.readFileSync( path.join( f.out, 'MATRIX.md' ), 'utf8' );
	assert.match( md, /site-header \/ state-map \/ Home:5/, 'round the drawn Home/4' );
	assert.doesNotMatch( md, /Home:9/ );
	const g = fixture( { census: [ { kind: 'sc-if', draftId: 'Home:5', component: 'Home' }, { kind: 'sc-if', draftId: 'Checkout:9', component: 'Checkout' } ] } );
	run( g, '--surfaces', 'site-header' );
	const gm = fs.readFileSync( path.join( g.out, 'MATRIX.md' ), 'utf8' );
	assert.match( gm, /state-map \/ Home:5/, 'with no facts, the components the surface draws' );
	assert.doesNotMatch( gm, /Checkout:9/ );
} );

test( 'a draft surface the header\'s controls open is the group\'s when the surface draws an element inside it (the sc-if round a drawer\'s panel); one no surface draws is a missing cell', () => {
	const record = { id: 'S-9', kind: 'drawer', name: 'mobileOpen', dc: 'Home', template_tpl_id: [ '3' ], parent: 'S-01', opened_by: 'onClick on Home:4 (toggle)' };
	const f = fixture( { records: [ record ], facts: { 'Home/3': { template: { parent: null } }, 'Home/4': { template: { parent: 'Home/3' } } } } );
	assert.equal( run( f, '--surfaces', 'site-header', '--check' ).status, 0, 'drawn: the surface draws Home/4, inside Home/3' );
	const g = fixture( { records: [ record ], facts: { 'Home/3': { template: { parent: null } }, 'Home/4': { template: { parent: null } } } } );
	assert.equal( run( g, '--surfaces', 'site-header', '--check' ).status, 1 );
	assert.match( fs.readFileSync( path.join( g.out, 'MATRIX.md' ), 'utf8' ), /S-9 \/ surface \/ mobileOpen \(drawer\): a draft surface the group's controls open, drawn by no surface/ );
} );

test( 'a mega panel\'s copy inside the group\'s drawer: read when a drawer level is named like it, not applicable when the drawer is flat, or the draft\'s drawer holds no level named like it (the draft has no copy to open)', () => {
	const setup = ( names, liveNames = names ) => {
		const f = fixture();
		const w = ( rel, data ) => {
			fs.mkdirSync( path.dirname( path.join( f.dir, rel ) ), { recursive: true } );
			fs.writeFileSync( path.join( f.dir, rel ), JSON.stringify( data ) );
		};
		const man = JSON.parse( fs.readFileSync( path.join( f.records, 'surfaces.json' ), 'utf8' ) );
		man[ 'mega-about' ] = { tree: 'trees/sgs_mega_menu/about', draftIndex: 'Home.dc.html', states: {} };
		man[ 'nav-drawer' ] = { tree: 'trees/sgs_drawer/nav', draftIndex: 'Home.dc.html', states: {} };
		w( 'build/surfaces.json', man );
		for ( const s of [ 'mega-about', 'nav-drawer' ] ) {
			w( `build/skeleton/${ s }.inventory.json`, { elements: [ { key: 'Home@1#0/4#0' } ] } );
			const l = JSON.parse( fs.readFileSync( path.join( f.out, 'ledger', 'site-header', 'ledger.json' ), 'utf8' ) );
			s === 'nav-drawer' && ( l.expanders = { names: { 375: { draft: names, live: liveNames } } } );
			w( `out/ledger/${ s }/ledger.json`, l );
		}
		return f;
	};
	const cellOf = ( f ) => JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.find( ( c ) => 'copy in the drawer' === c.key );
	const read = setup( [ 'About us', 'Shop' ] );
	run( read, '--surfaces', 'mega-about,nav-drawer' );
	assert.equal( cellOf( read ).status, 'read' );
	const flat = setup( [] );
	run( flat, '--surfaces', 'mega-about,nav-drawer' );
	assert.equal( cellOf( flat ).status, 'not-applicable' );
	assert.match( cellOf( flat ).reason, /links are flat/ );
	const other = setup( [ 'Shop', 'Size guide' ], [ 'Shop' ] );
	run( other, '--surfaces', 'mega-about,nav-drawer', '--check' );
	assert.equal( cellOf( other ).status, 'not-applicable', 'a draft drawer with other controls and no level named like the panel holds no copy to open' );
	assert.match( cellOf( other ).reason, /holds no level named like "about" \(its expanders: Shop, Size guide\)/ );
	const cloneOnly = setup( [ 'Shop' ], [ 'Shop', 'About us' ] );
	run( cloneOnly, '--surfaces', 'mega-about,nav-drawer' );
	assert.match( cellOf( cloneOnly ).reason, /the clone draws one, reported with the clone-only expanders/ );
	const drawn = setup( [ 'About us' ], [ 'Shop' ] );
	run( drawn, '--surfaces', 'mega-about,nav-drawer' );
	assert.equal( cellOf( drawn ).status, 'read', 'negative control: the draft\'s drawer has the level' );
} );

test( 'MUST FAIL: a surface the route has not built (no skeleton inventory) is one missing cell naming it, the rest are read, and with none built it is a usage error (negative control: built, no such cell)', () => {
	const f = fixture();
	const r = run( f, '--surfaces', 'site-header,cart', '--check' );
	assert.equal( r.status, 1, r.stdout + r.stderr );
	const m = JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) );
	assert.deepEqual( m.notBuilt, [ 'cart' ] );
	assert.deepEqual( m.surfaces, [ 'site-header' ] );
	const miss = m.cells.filter( ( c ) => 'missing' === c.status );
	assert.deepEqual( miss.map( ( c ) => `${ c.surface }/${ c.key }` ), [ 'cart/built' ] );
	assert.match( miss[ 0 ].reason, /not built it/ );
	assert.equal( run( f, '--surfaces', 'cart', '--check' ).status, 2 );
	assert.equal( run( f, '--surfaces', 'site-header', '--check' ).status, 0 );
} );

test( 'MUST FAIL: a surface whose run left no ledger is a missing cell that says why, from the last line of its log (the module warnings left out); a surface with a ledger has none', () => {
	const f = fixture();
	fs.writeFileSync( path.join( f.out, 'ledger', 'page-body.log' ), '(node:1) [MODULE_TYPELESS_PACKAGE_JSON] Warning: x\nthe order confirmation shows only at a real order\'s address: pass --order-site <scratch copy name>\n(Use `node --trace-warnings ...` to show where the warning was created)\n' );
	const r = spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', f.records, '--out', f.out, '--reuse', '--surfaces', 'site-header,page-body', '--check' ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	assert.equal( r.status, 1, r.stdout + r.stderr );
	const m = JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) );
	const miss = m.cells.filter( ( c ) => 'missing' === c.status && 'page-body' === c.surface && 'ledger' === c.key );
	assert.equal( miss.length, 1 );
	assert.match( miss[ 0 ].reason, /order confirmation shows only at a real order/ );
	assert.doesNotMatch( miss[ 0 ].reason, /trace-warnings|MODULE_TYPELESS/ );
	assert.equal( m.cells.filter( ( c ) => 'missing' === c.status && 'site-header' === c.surface && 'ledger' === c.key ).length, 0 );
	fs.unlinkSync( path.join( f.out, 'ledger', 'page-body.log' ) );
	spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', f.records, '--out', f.out, '--reuse', '--surfaces', 'site-header,page-body' ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	const none = JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.find( ( c ) => 'page-body' === c.surface && 'ledger' === c.key );
	assert.match( none.reason, /no qa\/fill folder/, 'no log and no Fill run: the surface is not built on this copy' );
	fs.mkdirSync( path.join( f.records, 'qa', 'fill', 'page-body' ), { recursive: true } );
	spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', f.records, '--out', f.out, '--reuse', '--surfaces', 'site-header,page-body' ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	assert.doesNotMatch( JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.find( ( c ) => 'page-body' === c.surface && 'ledger' === c.key ).reason, /no qa\/fill folder/, 'negative control: a Fill run exists' );
} );

test( 'MUST FAIL: a ledger file a run left empty is read as no ledger (a missing cell, not a crash); negative control: a whole ledger is read', () => {
	const f = fixture();
	fs.mkdirSync( path.join( f.out, 'ledger', 'page-body' ), { recursive: true } );
	fs.writeFileSync( path.join( f.out, 'ledger', 'page-body', 'ledger.json' ), '' );
	const go = () => spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', f.records, '--out', f.out, '--reuse', '--surfaces', 'site-header,page-body', '--check' ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	const r = go();
	assert.equal( r.status, 1, r.stdout + r.stderr );
	assert.ok( JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.some( ( c ) => 'page-body' === c.surface && 'ledger' === c.key && 'missing' === c.status ) );
	fs.writeFileSync( path.join( f.out, 'ledger', 'page-body', 'ledger.json' ), fs.readFileSync( path.join( f.out, 'ledger', 'site-header', 'ledger.json' ) ) );
	go();
	assert.ok( ! JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.some( ( c ) => 'page-body' === c.surface && 'ledger' === c.key && 'missing' === c.status ), 'a whole ledger is read' );
} );

test( 'MUST FAIL: --check fails on a surface filled before the building code\'s latest commit and names it; --allow-stale reads it and says so; a fresh Fill passes', () => {
	const f = fixture();
	const fillDir = path.join( f.records, 'qa', 'fill', 'site-header', '2026-01-01T00-00-00' );
	fs.mkdirSync( fillDir, { recursive: true } );
	const report = path.join( fillDir, 'fill-report.json' );
	fs.writeFileSync( report, '{"writes":[]}' );
	const old = new Date( '2020-01-01T00:00:00Z' );
	fs.utimesSync( report, old, old );
	const go = ( ...more ) => spawnSync( process.execPath, [ TOOL, 'acme', '--site', 'http://127.0.0.1:1', '--records', f.records, '--out', f.out, '--no-run', '--surfaces', 'site-header', '--check', ...more ], { encoding: 'utf8', env: { ...process.env, SGS_NO_SITE: '1' } } );
	const r = go();
	assert.equal( r.status, 1, r.stdout + r.stderr );
	assert.match( r.stderr, /STALE site-header: built before the current code/ );
	assert.ok( JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.some( ( c ) => 'built after the current code' === c.key && 'missing' === c.status ) );
	const allowed = go( '--allow-stale' );
	assert.equal( allowed.status, 0, allowed.stdout + allowed.stderr );
	assert.match( allowed.stderr, /STALE site-header/, 'still printed' );
	assert.ok( JSON.parse( fs.readFileSync( path.join( f.out, 'matrix.json' ), 'utf8' ) ).cells.some( ( c ) => 'built after the current code' === c.key && 'not-applicable' === c.status && /--allow-stale/.test( c.reason ) ) );
	const now = new Date();
	fs.utimesSync( report, now, now );
	const fresh = go();
	assert.equal( fresh.status, 0, fresh.stdout + fresh.stderr );
	assert.doesNotMatch( fresh.stderr, /STALE/ );
} );

test( 'MUST FAIL: a state read whose shown elements were not compared fails --check with the count, however clean its property rows are', () => {
	const f = fixture( { compared: false } );
	const r = run( f, '--surfaces', 'site-header', '--check' );
	assert.equal( r.status, 1 );
	const md = fs.readFileSync( path.join( f.out, 'MATRIX.md' ), 'utf8' );
	assert.match( md, /site-header \/ visible \/ rest @ 375: .*not compared.*2 paired targets/ );
	assert.match( md, /## What a visitor would notice/ );
} );
