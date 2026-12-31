// The applier's run state: the stamp that expires a remembered no-effect write, and the coverage rows (the shared files: tests/apply-write.test.mjs). Run: node --test tests/apply-run-state.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideSurface, renderStamp } from '../apply.mjs';
import { judgedOn } from '../lib/apply-run-files.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );

test( 'the render stamp changes with the site entrance tokens and not with unrelated settings', () => {
	const base = { settings: { custom: { entrance: { duration: '800ms' }, other: 1 } } };
	const stamp = renderStamp( { repo: REPO, rawSnapshot: base } );
	assert.equal( stamp, renderStamp( { repo: REPO, rawSnapshot: { settings: { custom: { entrance: { duration: '800ms' }, other: 2 } } } } ) );
	assert.notEqual( stamp, renderStamp( { repo: REPO, rawSnapshot: { settings: { custom: { entrance: { duration: '900ms' } } } } } ) );
} );

test( 'coverage: every saved block no pair reaches is an unpaired row carrying the refresh reason', () => {
	const blocks = { 7: { blocks: { 'cr-ref-s-0': { block: 'sgs/form', attrs: {} }, 'cr-ref-s-1': { block: 'sgs/heading', attrs: {} }, 'cr-ref-s-2': { block: 'sgs/text', attrs: {} } } } };
	// The paired form is drawn, so its looks are comparable and it gets no row of its own.
	const side = { 1440: { facts: { 'cr-ref-s-0': { box: { w: 600, h: 300 } } }, headerHeight: 0, animate: [] } };
	const surface = { name: 's', postId: 7, pairs: [ { ref: 'cr-ref-s-0', key: 'cr-ref-s-0', tpl: 'k/root' } ], refused: [ { ref: 'cr-ref-s-1', why: 'shown only in step two' } ] };
	const { rows } = decideSurface( { surface, drafts: side, lives: side, blocks, families: [], ledger: new Map(), skeleton: [] } );
	assert.deepEqual( rows.map( ( r ) => [ r.ref, r.status, r.why ] ), [ [ 'cr-ref-s-1', 'unpaired', 'shown only in step two' ], [ 'cr-ref-s-2', 'unpaired', 'a saved block no pair reaches' ] ] );
	assert.equal( decideSurface( { surface: { ...surface, coverage: false }, drafts: side, lives: side, blocks, families: [], ledger: new Map(), skeleton: [] } ).rows.length, 0 );
} );

test( 'a remembered no-effect write is judged again when its block, a block inside it or the site stylesheet changes', () => {
	const posts = ( attrs ) => ( { 7: { blocks: { a: { block: 'sgs/form', attrs: attrs.a ?? {} }, b: { block: 'sgs/form-field-text', parent: 'a', attrs: attrs.b ?? {} }, c: { block: 'sgs/text', attrs: attrs.c ?? {} } } } } );
	const hash = ( attrs = {}, rawSnapshot = { styles: {} } ) => judgedOn( { repo: REPO, rawSnapshot, posts: posts( attrs ), postId: 7, ref: 'a' } );
	const base = hash();
	assert.equal( hash(), base );
	assert.notEqual( hash( { a: { labelColour: 'x' } } ), base );
	assert.notEqual( hash( { b: { label: 'x' } } ), base );
	assert.notEqual( hash( {}, { styles: { color: { text: 'x' } } } ), base );
	// A block beside it is not what it was judged on.
	assert.equal( hash( { c: { text: 'x' } } ), base );
} );
