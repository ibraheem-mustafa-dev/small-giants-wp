// A property an endless animation moves on a draft element is read at one frame of the loop. Fill records which properties those are
// (lib/fill-read-collect.mjs::collectMany `moving`), and the residual Custom CSS pass (lib/fill-residual-css.mjs) writes no rule from such
// a value: the motion pass holds the loop. Real case: the pulsing dot of Indus's "Open now" pill, whose half-grown ring was written as a
// box-shadow of its own at each width. Served local draft, no site. Mutation list: tests/fill-read-loops.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { world, row, runResidual, css } from './fixtures/fix-pipeline-world.mjs';

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>@keyframes ring{from{box-shadow:0 0 0 0 red}to{box-shadow:0 0 0 8px transparent}}
.css{animation:ring 1.6s linear infinite}.once{animation:ring 1.6s linear 1 both}</style></head><body><main>
<p class="css">A</p><p class="js">B</p><p class="once">C</p><p class="still" style="box-shadow:0 2px 4px red">D</p></main>
<script>document.querySelector('.js').animate([{boxShadow:'0 0 0 0 red'},{boxShadow:'0 0 0 8px transparent'}],{duration:1600,iterations:Infinity});</script></body></html>`;
const SELS = [ '.css', '.js', '.once', '.still' ];
let served;
let loops;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-loops-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	const nodes = skeletonNodes( [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: SELS.map( ( s ) => ( { name: 'sgs/text', draftRef: s, attributes: {} } ) ) } ] );
	const read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
	loops = Object.fromEntries( nodes.filter( ( n ) => SELS.includes( n.node.draftRef ) ).map( ( n ) => [ n.node.draftRef, read.widths[ 1440 ][ `${ n.index }:` ].moving ] ) );
} );
after( () => served?.close() );

test( 'MUST FAIL: the read names the properties an endless CSS or script animation moves on the element, and none of one that ends', () => {
	assert.deepEqual( loops, { '.css': [ 'box-shadow' ], '.js': [ 'box-shadow' ], '.once': undefined, '.still': undefined } );
} );

// Any part and property the residual pass writes will do: the close button of Indus's nav drawer, whose fixture record is checked in.
const SLOT = '.sgs-nav-drawer__chrome > .sgs-nav-drawer__close';
const run = ( { state = null, moving = [] } = {} ) => {
	const w = world( { block: 'sgs/nav-drawer', slots: [ SLOT ] } );
	for ( const at of Object.values( w.reads.widths ) ) {
		at[ `0:${ SLOT }` ] = { ...at[ `0:${ SLOT }` ], ...( moving.length ? { moving } : {} ) };
	}
	const out = runResidual( w, [ row( w, SLOT, 'letter-spacing', '3px', state ) ], { client: 'indus-foods' } );
	return { css: css( w ) ?? '', out };
};

test( 'MUST FAIL: a frame of the loop is never written as Custom CSS, and its row is settled with the reason', () => {
	const { css: text, out } = run( { moving: [ 'letter-spacing' ] } );
	assert.doesNotMatch( text, /letter-spacing/ );
	assert.ok( out.answered.some( ( r ) => /endless animation/.test( r.settledDetail ) ) );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'controls: the same value on an element no loop moves, or whose loop moves another property, is written', () => {
	assert.match( run().css, /letter-spacing/ );
	assert.match( run( { moving: [ 'transform' ] } ).css, /letter-spacing/ );
} );
