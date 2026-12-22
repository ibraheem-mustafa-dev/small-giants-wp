// A typed symbol the font stack lacks is drawn by the browser's serif, and Fill has to write that stack: the declared stack
// (`font-family: <face>`) agrees with the read on its first family only, and written through the preset it names, whose
// fallbacks are sans-serif, it draws another shape (lib/fill-resolve-element.mjs::agreedDeclared). A full Fill of a served
// local draft, the stage that lost the value the read stated.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fillSurface } from '../fill.mjs';
import { writeRecordFixture } from '../lib/setting-record.mjs';

const DRAFT = `<!doctype html><html><head><meta charset="utf-8"><style>
body { margin: 0 }
p { margin: 0; font-family: NoSuchFace }
</style></head><body><main><p class="arrow">&#x2192;</p><p class="word">Shop</p></main></body></html>`;
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-family': 'sans-serif', 'font-size': '16px', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px' };
const tiers = ( paint ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property, forms = [] ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms, transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } );
const CAL = {
	text: { block: 'sgs/text', elements: { '': tiers( DEFAULT ) }, settings: { fontFamily: setting( 'font-family' ), margin: setting( 'margin' ) }, discovered: {}, text: { text: { path: '', reachedAt: [ 375, 768, 1440 ] } } },
	container: { block: 'sgs/container', elements: { '': tiers( DEFAULT ) }, settings: { margin: setting( 'margin' ) }, discovered: {} },
};
const p = ( cls ) => ( { name: 'sgs/text', draftRef: `p.${ cls }`, attributes: {} } );
const SKELETON = [ { name: 'sgs/container', draftRef: 'main', attributes: { tagName: 'main' }, innerBlocks: [ p( 'arrow' ), p( 'word' ) ] } ];

let result;
before( async () => {
	const work = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-symbol-font-' ) );
	const repo = path.join( work, 'repo' );
	const build = path.join( repo, 'sites', 'acme', 'build' );
	fs.mkdirSync( path.join( build, 'qa' ), { recursive: true } );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( { home: { site: 'acme-test', tree: 'home.tree.json', states: { opening: null } } } ) );
	fs.writeFileSync( path.join( build, 'home.tree.json' ), '[]\n' );
	fs.writeFileSync( path.join( build, 'qa', 'divergences.json' ), '[]\n' );
	fs.writeFileSync( path.join( repo, 'sites', 'acme', 'theme-snapshot.json' ), JSON.stringify( { settings: { typography: { fontFamilies: [ { slug: 'body', fontFamily: 'NoSuchFace, system-ui, sans-serif' } ] } } } ) );
	const cache = path.join( work, 'cache' );
	fs.mkdirSync( cache );
	for ( const cal of Object.values( CAL ) ) {
		writeRecordFixture( cache, cal.block, cal );
	}
	const draft = path.join( work, 'draft' );
	fs.mkdirSync( draft );
	fs.writeFileSync( path.join( draft, 'Home.dc.html' ), DRAFT );
	fs.writeFileSync( path.join( work, 'skeleton.json' ), JSON.stringify( SKELETON ) );
	result = await fillSurface( { repo, client: 'acme', surface: 'home', skeleton: path.join( work, 'skeleton.json' ), draftDir: draft, draftIndex: 'Home.dc.html', liveUrl: 'http://127.0.0.1:9/home/', out: path.join( work, 'out' ), cache, sweep: false } );
} );

const family = ( index ) => result.writes.find( ( w ) => 'fontFamily' === w.attr && w.index === index )?.after;

test( 'MUST FAIL: a symbol the declared face lacks is written as the stack that draws it, not the preset', () => {
	assert.equal( family( 1 ), 'NoSuchFace, serif', JSON.stringify( result.writes ) );
} );

test( 'negative control: words in the same declared face are written as the preset', () => {
	assert.equal( family( 2 ), 'body', JSON.stringify( result.writes ) );
} );
