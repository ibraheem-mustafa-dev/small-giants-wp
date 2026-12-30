// The list of controls a finished clone draws under 44px (Spec 48 FR-48-136, lib/small-targets.mjs), read in a real browser from planted
// pages. The list changes nothing on a page. Mutation list: tests/small-targets.mutations.json.
// Run: node --test tests/small-targets.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { TARGETS_FILE, groupTargets, listSmallTargets, targetsLine } from '../lib/small-targets.mjs';

const PAGE = `<!doctype html><style>*{margin:0;padding:0;border:0} div{margin:60px} button,a.b{display:block;background:#ddd}
.small{width:40px;height:40px} .big{width:44px;height:44px} .grown{width:20px;height:20px;position:relative} .grown::after{content:"";position:absolute;inset:-12px}
.hidden{display:none} .clear{opacity:0} .phone{display:none} @media (max-width:600px){.phone{display:block;width:30px;height:60px}} .cover{position:relative} .cover b{position:absolute;inset:0;background:#fff}</style>
<div><button class="sgs-demo__minus small" aria-label="Less">-</button></div>
<div><button class="sgs-demo__ok big">OK</button></div>
<div><button class="sgs-demo__dot grown" aria-label="Dot">.</button></div>
<div><button class="sgs-demo__shut small hidden">Shut</button></div>
<div><button class="sgs-demo__ghost small clear">Ghost</button></div>
<div><button class="sgs-demo__menu phone">M</button></div>
<div class="cover"><button class="small">Under</button><b></b></div>
<div><p>Read <a href="#x">our terms</a> first.</p></div>
<div><label style="display:block;width:200px;height:50px"><input type="checkbox" style="width:20px;height:20px;margin:15px"> Gift</label></div>
<div><a class="b small sgs-c-abc123" href="#y">Go</a></div>`;

test( 'MUST FAIL: each control whose tap area is under 44px is listed once with its size, its widths and its pages; nothing else is', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'small-targets-' ) );
	const url = ( name ) => `data:text/html,${ encodeURIComponent( PAGE.replace( '<!doctype html>', `<!doctype html><title>${ name }</title>` ) ) }`;
	try {
		const got = await listSmallTargets( { pages: [ { key: 'home', url: url( 'home' ) }, { key: 'shop', url: url( 'shop' ) }, { key: 'home again', url: url( 'home' ) }, { key: 'bad', url: 'http://127.0.0.1:9/' } ], dir } );
		assert.deepEqual( got.rows.map( ( r ) => [ r.part, r.name, r.tapW, r.tapH, [ ...r.widths ].sort(), [ ...r.pages ].sort() ] ), [
			[ 'sgs-demo__menu', 'M', 30, 60, [ 375 ], [ 'home', 'shop' ] ],
			[ 'a', 'Go', 40, 40, [ 1440, 375 ], [ 'home', 'shop' ] ],
			[ 'sgs-demo__minus', 'Less', 40, 40, [ 1440, 375 ], [ 'home', 'shop' ] ],
		] );
		assert.deepEqual( got.unread, [ 'bad' ] );
		assert.deepEqual( JSON.parse( fs.readFileSync( path.join( dir, TARGETS_FILE ), 'utf8' ) ).rows, got.rows );
		assert.match( targetsLine( got.rows, got.unread, got.file ), /^controls under 44px: 3 \(smallest "M" 30x60, .*nothing was changed; 1 pages not read\./ );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

test( 'the same control at two sizes is two rows, smallest first', () => {
	const row = ( tapW ) => ( { part: 'p', name: 'n', w: tapW, h: 40, tapW, tapH: 40 } );
	assert.deepEqual( groupTargets( [ { page: 'a', width: 1440, rows: [ row( 38 ) ] }, { page: 'a', width: 375, rows: [ row( 30 ), row( 38 ) ] } ] ).map( ( r ) => [ r.tapW, r.widths ] ), [ [ 30, [ 375 ] ], [ 38, [ 1440, 375 ] ] ] );
} );

// A size with a constant under it (`Math.max( 24, drawn )`, `Math.max( drawn, MIN )`) written in px: the route raising a control. 0 is no minimum size.
const RAISED = /Math\.max\(\s*(?:(?:[1-9]\d*|[A-Z][A-Z\d_]+)\s*,[^\n]*|[^\n]*,\s*(?:[1-9]\d*|[A-Z][A-Z\d_]+)\s*)\)\s*\}px/;
const raisedIn = ( src ) => src.split( '\n' ).filter( ( l ) => ! /^\s*(?:\/\/|\*)/.test( l ) && RAISED.test( l ) );

test( 'MUST FAIL: no Fill module writes a size raised to a constant minimum', () => {
	const planted = [ 'x( `${ Math.max( MIN_TARGET, drawn ) }px` );', 'y( `${ Math.max( Math.round( h ), 24 ) }px` );', 'z( `${ Math.max( 0, gap ) }px` );', 'q( `${ Math.max( a, b ) }px` );' ];
	assert.deepEqual( raisedIn( planted.join( '\n' ) ), planted.slice( 0, 2 ), 'control: the scan sees a minimum, and not a gap held at 0' );
	const lib = new URL( '../lib/', import.meta.url );
	const found = fs.readdirSync( lib ).filter( ( f ) => /^fill-.*\.mjs$/.test( f ) ).flatMap( ( f ) => raisedIn( fs.readFileSync( new URL( f, lib ), 'utf8' ) ).map( ( l ) => `${ f }: ${ l.trim() }` ) );
	assert.deepEqual( found, [] );
} );
