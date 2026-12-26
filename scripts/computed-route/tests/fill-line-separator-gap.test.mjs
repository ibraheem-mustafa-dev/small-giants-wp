// A line the draft writes as one, its parts divided by a drawn separator (`<b>name</b> · date`): the block holds each part as its own
// item spaced by a column gap, so the read gives the space drawn before the separator as the element's gap.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

test( 'MUST FAIL: the draft read gives the space before a drawn separator as the line\'s column gap, and leaves every other line alone', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-separator-' ) );
	const lines = {
		dot: '<b>Sam</b> · June 2026',
		bar: '<strong>Sam</strong> | <span>June 2026</span>',
		prose: '<b>Sam</b> wrote this in June',
		tight: '<b>Sam</b>· June 2026',
		row: '<b>Sam</b><span>June 2026</span>',
	};
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><meta charset="utf-8"><main style="font:14px monospace">${ Object.entries( lines ).map( ( [ name, inner ] ) => `<div class="${ name }"${ 'row' === name ? ' style="display:flex;column-gap:10px"' : '' }>${ inner }</div>` ).join( '' ) }</main>` );
	const served = await serveDraft( dir );
	try {
		const nodes = skeletonNodes( [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: Object.keys( lines ).map( ( name ) => ( { name: 'sgs/testimonial', draftRef: `.${ name }`, attributes: {} } ) ) } ] );
		const read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
		const gap = Object.fromEntries( nodes.slice( 1 ).map( ( n ) => [ n.node.draftRef.slice( 1 ), parseFloat( read.widths[ 1440 ][ `${ n.index }:` ].styles[ 'column-gap' ] ) || 0 ] ) );
		const space = 14 * 0.55;
		assert.ok( Math.abs( gap.dot - space ) < 1.2, `dot ${ gap.dot }` );
		assert.ok( Math.abs( gap.bar - space ) < 1.2, `bar ${ gap.bar }` );
		assert.deepEqual( [ gap.prose, gap.tight, gap.row ], [ 0, 0, 10 ] );
	} finally {
		await served.close();
	}
} );
