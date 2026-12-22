// A clone draws what the draft draws where the block's own defaults or a font preset would not: a typed symbol the web font lacks
// keeps the draft's fallback (lib/fill-read-collect.mjs, lib/normalise.mjs::snapFontFamily), and a panel holding an aside asks the
// panel for no pointer glow (lib/skeleton-panel-rules.mjs::decideHostSettings). Served local draft, no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { snapFontFamily } from '../lib/normalise.mjs';
import { decideHostSettings } from '../lib/skeleton-panel-rules.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><main>
<span class="arrow" style="font-family:NoSuchFace">&#x2192;</span>
<span class="covered" style="font-family:Arial">+</span>
<span class="words" style="font-family:NoSuchFace">Shop &#x2192;</span>
<span class="stated" style="font-family:NoSuchFace, sans-serif">&#x2192;</span>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [ '.arrow', '.covered', '.words', '.stated' ].map( ( draftRef ) => ( { name: 'sgs/text', draftRef, attributes: {} } ) ) } ];

let served;
let read;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'symbol-font-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes: skeletonNodes( TREE ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const family = ( id ) => read.widths[ 1440 ][ id ].styles[ 'font-family' ];

test( 'MUST FAIL: a symbol the first family lacks is read with the serif fallback that draws it', () => {
	assert.equal( family( '1:' ), 'NoSuchFace, serif' );
} );

test( 'negative control: a covered symbol, words and a stack naming its own generic are read as declared', () => {
	assert.equal( family( '2:' ), 'Arial' );
	assert.equal( family( '3:' ), 'NoSuchFace' );
	assert.equal( family( '4:' ), 'NoSuchFace, sans-serif' );
} );

const SNAP = { fontFamilies: [ { slug: 'body', family: 'karla', generic: 'sans-serif' }, { slug: 'head', family: 'young serif', generic: 'serif' } ] };

test( 'MUST FAIL: a serif stack is not a preset with sans fallbacks', () => {
	assert.equal( snapFontFamily( 'Karla, serif', SNAP ), null );
} );

test( 'negative control: a stack with no generic, or the preset\'s own, is the preset', () => {
	assert.equal( snapFontFamily( 'Karla', SNAP ), 'body' );
	assert.equal( snapFontFamily( 'Karla, sans-serif', SNAP ), 'body' );
	assert.equal( snapFontFamily( '"Young Serif", serif', SNAP ), 'head' );
} );

const RULES = JSON.parse( fs.readFileSync( path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) ).rules;
const has = ( block, setting ) => 'sgs/mega-panel' === block && 'accentBackgroundImageGradient' === setting;
const tree = ( kids, extra = {} ) => ( { name: 'sgs/mega-panel', attributes: {}, ...extra, innerBlocks: kids } );

test( 'MUST FAIL: a panel holding an aside, however deep, asks for no pointer glow', () => {
	const out = decideHostSettings( tree( [ { name: 'sgs/container', innerBlocks: [ { name: 'sgs/mega-aside' } ] } ] ), RULES, has );
	assert.equal( out.decided.accentBackgroundImageGradient, 'linear-gradient(transparent, transparent)' );
	assert.equal( out.innerBlocks[ 0 ].decided, undefined );
} );

test( 'negative control: a panel with no aside, or one that states the setting, is left', () => {
	assert.equal( decideHostSettings( tree( [ { name: 'sgs/mega-group' } ] ), RULES, has ).decided, undefined );
	const own = 'linear-gradient(red, blue)';
	const out = decideHostSettings( tree( [ { name: 'sgs/mega-aside' } ], { attributes: { accentBackgroundImageGradient: own } } ), RULES, has );
	assert.equal( out.decided, undefined );
} );
