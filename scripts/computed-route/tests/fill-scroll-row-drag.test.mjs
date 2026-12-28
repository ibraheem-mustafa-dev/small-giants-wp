// A row the draft's pointer handler drags takes the block's own drag switch (lib/fill-scroll-row.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollRow } from '../lib/fill-scroll-row.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const run = ( block, snap ) => {
	const flat = [ { name: block, attributes: {}, innerBlocks: [] } ];
	const rec = { index: 0, name: block, targets: [ { id: 't', slot: '' } ], children: [] };
	const st = { db, flat, nodes: [ rec ], reads: { widths: { 375: { t: { styles: {}, ...snap } }, 768: { t: { styles: {} } }, 1440: { t: { styles: {} } } } }, out: { writes: [], unmapped: [], settled: [] } };
	return { written: scrollRow( st, rec, 'r', {} ), attrs: flat[ 0 ].attributes };
};

test( 'MUST FAIL: a dragged row turns the block\'s drag switch on, whatever the block calls it', () => {
	assert.deepEqual( run( 'sgs/container', { dragScrolls: true } ).attrs, { scrollDrag: true } );
	assert.deepEqual( run( 'sgs/google-reviews', { dragScrolls: true } ).attrs, { dragToScroll: true } );
} );

test( 'a row nothing drags, and a block with no drag switch, are left as they are', () => {
	assert.deepEqual( run( 'sgs/container', {} ).attrs, {} );
	assert.deepEqual( run( 'sgs/heading', { dragScrolls: true } ).written, [] );
} );
