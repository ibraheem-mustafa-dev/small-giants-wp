// parity/lib/text-colour-ruling.mjs: a site's register may say a draft text colour is not copied and which colour is written instead
// (Spec 48 FR-48-137). It rules the colour of words alone, and it applies at one point: the draft's own text as it is read, served to a
// browser (lib/draft.mjs::serveDraft) or read off disk (readDraftText).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { validate } from '../lib/ledger.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { hashTree } from '../../parity/lib/draft-cache.mjs';
import { loadClientData } from '../lib/apply-chrome-data.mjs';
import { draftRuling, readDraftText, ruleDraftText, splitRuled } from '../../parity/lib/text-colour-ruling.mjs';

const SCRIPTS = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );
const ENTRY = {
	id: 'B-1', scope: 'Every surface', node: '*', state: '*', property: 'text-colour', expected: { rule: 'bean-choice' },
	textColour: { notCopied: [ '#6B655E', '#77716A' ], written: '#141414' }, reason: 'hard to read', decided: '2026-12-30 ruling',
};
const TOKENS = ':root{--ink:#141414;--pale:#6B655E;--paler:var(--pale);--faint:#A39C90}';

// A site folder holding a draft of one page, with or without the ruling.
function site( entries, files = {} ) {
	const root = fs.mkdtempSync( path.join( os.tmpdir(), 'ruled-' ) );
	const folder = path.join( root, 'handoff' );
	fs.mkdirSync( path.join( folder, 'tokens' ), { recursive: true } );
	fs.mkdirSync( path.join( root, 'build', 'qa' ), { recursive: true } );
	entries && fs.writeFileSync( path.join( root, 'build', 'qa', 'divergences.json' ), JSON.stringify( entries ) );
	for ( const [ name, text ] of Object.entries( { 'tokens/colors.css': TOKENS, ...files } ) ) {
		fs.writeFileSync( path.join( folder, name ), text );
	}
	return { root, folder, done: () => fs.rmSync( root, { recursive: true, force: true } ) };
}

const RULED = [
	[ 'color:var(--pale);border:1px solid var(--pale)', 'color:#141414;border:1px solid var(--pale)' ],
	[ 'style="color: #6B655E" data-tone="#6B655E"', 'style="color: #141414" data-tone="#6B655E"' ],
	[ 'style-hover="color:var(--paler)"', 'style-hover="color:#141414"' ],
	[ "{ color: on ? '#141414' : '#77716A', bg: '#77716A' }", "{ color: on ? '#141414' : '#141414', bg: '#77716A' }" ],
	[ "colour: i <= step ? '#141414' : '#77716A'", "colour: i <= step ? '#141414' : '#141414'" ],
	[ 'color: rgb(107, 101, 94) !important;', 'color: #141414 !important;' ],
];
const KEPT = [
	'background-color:#6B655E', 'border-top-color:var(--pale)', "borderColor: '#6B655E'", 'fill="#77716A" stroke="var(--pale)"',
	'--text-muted:#6B655E', 'box-shadow:0 0 2px #6B655E', 'color:var(--faint)', 'color:{{ tone }}', 'color:rgba(107,101,94,0.5)',
];

test( 'the entry is valid, and only under its own property and node "*"', () => {
	assert.equal( validate( [ ENTRY ] ), true );
	assert.throws( () => validate( [ { ...ENTRY, property: 'color' } ] ), /text-colour/ );
	assert.throws( () => validate( [ { ...ENTRY, node: 'sgs/text' } ] ), /text-colour/ );
	assert.throws( () => validate( [ { ...ENTRY, textColour: { notCopied: [], written: '#141414' } } ] ), /notCopied/ );
} );

test( 'MUST FAIL without the ruling: the colour of words is rewritten, and every other paint in the same colour is kept', () => {
	const { folder, done } = site( [ ENTRY ] );
	const rule = draftRuling( folder );
	for ( const [ from, to ] of RULED ) {
		assert.equal( ruleDraftText( from, 'a.html', rule ), to );
	}
	for ( const text of KEPT ) {
		assert.equal( ruleDraftText( text, 'a.html', rule ), text );
	}
	const records = { records: [ { properties: [ { property: 'color', from: '#6B655E', to: '#141414' }, { property: 'background-color', from: '#6B655E' } ] } ] };
	const out = JSON.parse( ruleDraftText( JSON.stringify( records ), 'animations.json', rule ) );
	assert.deepEqual( out.records[ 0 ].properties.map( ( p ) => p.from ), [ '#141414', '#6B655E' ] );
	done();
} );

test( 'MUST FAIL without the ruling: a served draft and a draft read off disk both give the written colour; a site with no ruling gives the draft', async () => {
	const page = '<p style="color:var(--pale)">é words</p><i style="background:var(--pale)"></i>';
	const want = '<p style="color:#141414">é words</p><i style="background:var(--pale)"></i>';
	for ( const [ entries, expected ] of [ [ [ ENTRY ], want ], [ [], page ], [ null, page ] ] ) {
		const { folder, done } = site( entries, { 'index.html': page } );
		const served = await serveDraft( folder );
		assert.equal( await ( await fetch( served.url ) ).text(), expected );
		const part = await fetch( served.url, { headers: { Range: 'bytes=0-4' } } );
		assert.equal( await part.text(), expected.slice( 0, 5 ) );
		await served.close();
		assert.equal( readDraftText( path.join( folder, 'index.html' ) ), expected );
		assert.equal( readDraftText( path.join( folder, 'tokens', 'colors.css' ) ), TOKENS );
		done();
	}
} );

test( 'MUST FAIL without the ruling: a read saved for a draft is not reused once the ruling over it changes', () => {
	const { root, folder, done } = site( null, { 'index.html': '<p></p>' } );
	const before = hashTree( folder );
	fs.writeFileSync( path.join( root, 'build', 'qa', 'divergences.json' ), JSON.stringify( [ ENTRY ] ) );
	assert.notEqual( hashTree( folder ), before );
	done();
} );

// A module that names a draft's .dc.html takes draft source through readDraftText(). The raw text reads that stay in such a module, with
// how many and what each reads: none is a draft's text colour. A new one fails here.
const RAW_READS = {
	'computed-route/handoff-check.mjs': [ 1, 'the draft runtime script, matched against the known runtimes' ],
	'computed-route/lib/handoff.mjs': [ 1, 'asset references of a draft file' ],
	'computed-route/lib/read-assets.mjs': [ 1, 'asset paths held by a project script' ],
	'computed-route/lib/runtime-probe.mjs': [ 1, 'the runtime module source, for a diff' ],
	'computed-route/lib/skeleton-sign-in.mjs': [ 1, 'the block supports file' ],
	'computed-route/part-look.mjs': [ 6, 'the site seed file and a plugin PHP list' ],
	'computed-route/shop-parts.mjs': [ 1, 'repository source files' ],
	'computed-route/tools/sweep-matrix.mjs': [ 2, 'a run list, and draft text searched for state names' ],
	'computed-route/tools/vision-capture.mjs': [ 2, 'the site login file' ],
};
const DRAFT = /\.dc\.html|dc\\+\.html/;
// A raw text read that is not parsed straight as JSON.
const RAW = /(?<!JSON\.parse\( (?:fs\.)?)\breadFileSync\([^\n;]*?'utf-?8'/g;
const modules = ( dir ) => fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( e ) => {
	const at = path.join( dir, e.name );
	if ( e.isDirectory() ) {
		return [ 'tests', 'node_modules', 'fixtures' ].includes( e.name ) ? [] : modules( at );
	}
	return /\.mjs$/.test( e.name ) && ! /\.test\.mjs$/.test( e.name ) ? [ at ] : [];
} );
const sources = () => [ 'computed-route', 'parity' ].flatMap( ( d ) => modules( path.join( SCRIPTS, d ) ) )
	.map( ( f ) => [ path.relative( SCRIPTS, f ).split( path.sep ).join( '/' ), fs.readFileSync( f, 'utf8' ) ] );

test( 'no reader takes a draft past the ruling: a module that names a draft file reads it through readDraftText', () => {
	const found = Object.fromEntries( sources().filter( ( [ , text ] ) => DRAFT.test( text ) )
		.map( ( [ name, text ] ) => [ name, ( text.match( RAW ) ?? [] ).length ] ).filter( ( [ , n ] ) => n ) );
	assert.deepEqual( found, Object.fromEntries( Object.entries( RAW_READS ).map( ( [ name, [ n ] ] ) => [ name, n ] ) ) );
} );

test( 'no reader takes a draft past the ruling: only lib/draft.mjs serves files to a browser', () => {
	const serving = sources().filter( ( [ , text ] ) => /\bhttps?\.createServer\(/.test( text ) ).map( ( [ name ] ) => name );
	assert.deepEqual( serving, [ 'computed-route/lib/draft.mjs' ] );
} );

test( 'a compared row of words is agreed only where the page shows the colour the entry writes; a border row stays a difference', () => {
	const entries = [ { id: 'B-1', textColour: { notCopied: [ '#6B655E' ], written: '#141414' } } ];
	const row = ( kind, what, clone ) => ( { kind, what, draft: 'rgb(107, 101, 94)', clone } );
	const rows = [ row( 'words', 'colour', 'rgb(20, 20, 20)' ), row( 'words', 'colour', 'rgb(0, 0, 0)' ), row( 'box', 'border', 'rgb(20, 20, 20)' ) ];
	assert.deepStrictEqual( splitRuled( rows, entries ).agreed, [ rows[ 0 ] ] );
} );

test( 'a record saved under build/ before the ruling is ruled as it is read, token names included', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'ruled-record-' ) );
	const site = path.join( repo, 'sites', 'a-client' );
	for ( const dir of [ 'handoff/tokens', 'build/qa', 'build/skeleton' ] ) {
		fs.mkdirSync( path.join( site, dir ), { recursive: true } );
	}
	fs.writeFileSync( path.join( site, 'handoff', 'tokens', 'colours.css' ), ':root{--text-3:#77716A}' );
	fs.writeFileSync( path.join( site, 'build', 'qa', 'divergences.json' ), JSON.stringify( [ { id: 'B-1', property: 'text-colour', node: '*', textColour: { notCopied: [ '#77716A' ], written: '#141414' } } ] ) );
	fs.writeFileSync( path.join( site, 'build', 'skeleton', 'home.inventory.json' ), JSON.stringify( { elements: [ { attrs: { style: 'color:var(--text-3);border-color:var(--text-3)' }, resolved: { 1440: { color: 'rgb(119, 113, 106)' } } } ] } ) );
	const [ element ] = loadClientData( repo, 'a-client' ).inventory;
	assert.equal( element.attrs.style, 'color:#141414;border-color:var(--text-3)' );
	assert.equal( element.resolved[ 1440 ].color, '#141414' );
} );
