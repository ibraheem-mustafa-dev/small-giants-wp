// A block whose draft underlines its links and not itself (a breadcrumb trail: underlined Home and Shop, plain separators and
// current page) holds the line in its link underline setting, never in its own textDecoration (lib/fill-read-collect.mjs marks
// the read `linksDecoration`, lib/fill-underline-sweep.mjs::linkLineResult writes `linkUnderline: always`). Real browser over a
// planted draft.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { openDb } from '../lib/db.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { linkLineResult } from '../lib/fill-underline-sweep.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0; font: 16px sans-serif }
nav { display: flex; gap: 8px }
.bare a { text-decoration: none }
.own { text-decoration: underline }
.own > span { text-decoration: none }
.word span { text-decoration: underline }
</style></head><body><div class="sc-host" data-sc-name="Root">
<nav data-dc-tpl="2"><a href="#a">Home</a><span>/</span><a href="#b">Shop</a><span>/</span><span>Cookies</span></nav>
<nav class="bare" data-dc-tpl="3"><a href="#a">Home</a><span>/</span><a href="#b">Shop</a></nav>
<div class="own" data-dc-tpl="4"><a href="#a">Home</a></div>
<div class="word" data-dc-tpl="5"><span>Was nine pounds</span></div>
</div></body></html>`;
const TREE = [ 2, 3, 4, 5 ].map( ( n ) => ( { name: 'sgs/breadcrumbs', draftRef: { tpl: `Root/${ n }#0` }, attributes: {}, innerBlocks: [] } ) );
let served;
let nodes;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'link-line-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	nodes = skeletonNodes( TREE );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false, external: false } );
} );
after( () => served?.close() );
const snap = ( i, w = 1440 ) => read.widths[ w ][ nodes[ i ].targets.find( ( t ) => '' === t.slot ).id ];
const snapsOf = ( i ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, snap( i, w ) ] ) );
const db = openDb();
const cal = { settings: { linkUnderline: { slot: ' .sgs-breadcrumbs__item', property: 'text-decoration-line' } } };

test( 'MUST FAIL WITHOUT THE RULE: a trail of underlined links is written linkUnderline "always"', () => {
	assert.equal( snap( 0 ).linksDecoration, true );
	const r = linkLineResult( { db, cal, block: 'sgs/breadcrumbs', slot: '', snaps: snapsOf( 0 ) } );
	assert.deepEqual( r.writes, [ { attr: 'linkUnderline', value: 'always', merge: 'replace' } ] );
} );

test( 'NEGATIVE CONTROL: links drawn with no line, a block underlined itself and an underlined word that is no link mark nothing', () => {
	for ( const i of [ 1, 2, 3 ] ) {
		assert.equal( snap( i ).linksDecoration, undefined, `node ${ i }` );
		assert.equal( linkLineResult( { db, cal, block: 'sgs/breadcrumbs', slot: '', snaps: snapsOf( i ) } ), null );
	}
	assert.equal( snap( 2 ).styles[ 'text-decoration-line' ], 'underline' );
} );

test( 'a block with no link underline setting keeps the line it read', () => {
	assert.equal( linkLineResult( { db, cal: { settings: {} }, block: 'sgs/container', slot: '', snaps: snapsOf( 0 ) } ), null );
	assert.equal( snap( 0 ).styles[ 'text-decoration-line' ], 'underline' );
} );
