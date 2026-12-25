// lib/fill-part-pairing.mjs::rootIsPart with lib/fill-read-collect.mjs `mixedText`: a value read at a block's root is one part's,
// never every word's, where the words drawn in the root differ on it (a fieldset whose 22px legend comes first over a bold label).
// A block whose draft element draws one look still writes its root value to its words. Mutation list:
// tests/fill-root-mixed-text.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { openDb } from '../lib/db.mjs';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><main>
<fieldset class="note" style="font-size:14px"><legend style="font-size:22px;font-weight:400">A note</legend><label style="font-weight:700">Your words<textarea></textarea></label><span style="position:absolute;width:1px;height:1px;overflow:hidden;font-size:9px">for screen readers</span><span style="display:none;letter-spacing:3px">hidden</span></fieldset>
<button class="pay" style="font-weight:700"><span>Pay</span> <span>now</span></button>
</main></body></html>`;
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	{ name: 'sgs/container', draftRef: '.note', attributes: {} },
	{ name: 'sgs/button', draftRef: '.pay', attributes: {} },
] } ];

let served;
let read;
let ids;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-root-mixed-text-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	const nodes = skeletonNodes( TREE );
	ids = Object.fromEntries( nodes.map( ( n ) => [ n.node.draftRef, `${ n.index }:` ] ) );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
} );
after( () => served?.close() );
const mixed = ( sel ) => read.widths[ 1440 ][ ids[ sel ] ].mixedText || [];

test( 'MUST FAIL: the read names the text properties the words drawn in an element differ on', () => {
	assert.ok( [ 'font-size', 'font-weight' ].every( ( p ) => mixed( '.note' ).includes( p ) ), `differs: ${ mixed( '.note' ) }` );
	assert.ok( ! mixed( '.note' ).includes( 'letter-spacing' ), 'hidden words are not drawn' );
	assert.ok( ! mixed( '.note' ).includes( 'color' ), 'one colour for every word' );
} );

test( 'negative control: a box whose words share one look states none', () => {
	assert.deepEqual( mixed( '.pay' ), [] );
} );

const CAL = JSON.parse( fs.readFileSync( new URL( './fixtures/fill-part-pairing-root/calibration.json', import.meta.url ), 'utf8' ) );
const ask = ( extra ) => unpairedPart( { db: openDb(), block: 'sgs/icon', cal: CAL[ 'sgs/icon' ], attr: 'iconColour', readSlot: '', prop: 'color', value: 'rgb(255, 255, 255)', targets: [ { id: '0:', slot: '' }, { id: '0:svg', slot: '.sgs-icon__shape > .sgs-icon__glyph > svg' } ], ...extra } );

test( 'MUST FAIL: an inherited value read at a root whose words differ on it is written to no other part', () => {
	assert.equal( ask( {} ), null, 'one look: the root value is the part\'s' );
	assert.match( String( ask( { mixed: true } ) ), /^unpaired-part/ );
} );
