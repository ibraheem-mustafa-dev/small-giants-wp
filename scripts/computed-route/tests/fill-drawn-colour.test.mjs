// The colour of an element that shows no words but a drawing (lib/fill-read-collect.mjs::collectMany): the drawing's one colour is the
// colour read, since the element's own text colour paints nothing (a heart stroked `#141414` in a button left at the browser's black).
// Starts a browser. Run: node tools/run-tests.mjs tests/fill-drawn-colour.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';

const svg = ( inner, attrs = '' ) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" ${ attrs }>${ inner }</svg>`;
const LINE = '<path d="M2 12h20"/>';
const CASES = {
	stroked: svg( LINE, 'stroke="#141414" stroke-width="2"' ),
	current: svg( LINE, 'stroke="currentColor" stroke-width="2"' ),
	two: svg( '<path d="M2 2h20v20z" fill="#ff0000"/><path d="M2 12h20" stroke="#00ff00"/>' ),
	unseen: svg( `<defs><path d="M2 2h4" stroke="#ff0000"/></defs><clipPath id="c"><path d="M2 2h9v9z" fill="#ff0000"/></clipPath><mask id="m"><path d="M2 2h9v9z" fill="#ffffff"/></mask><path d="M2 2h4" stroke="#ff0000" style="visibility:hidden"/><path d="M2 4h4" stroke="#ff0000" stroke-width="0"/><path d="M2 12h20" stroke="#141414"/>` ),
	gradient: svg( '<defs><linearGradient id="g"><stop stop-color="red"/></linearGradient></defs><path d="M2 2h20v20z" fill="url(#g)"/>' ),
	none: '',
	words: `Save ${ svg( LINE, 'stroke="#141414" stroke-width="2"' ) }`,
};

test( 'MUST FAIL: a wordless element with a drawing in one colour is read in that colour; every other element keeps its own', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-drawn-colour-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), `<!doctype html><html><head><meta charset="utf-8"><style>button{width:80px;height:40px;border:0;color:rgb(1, 2, 3)}</style></head><body>${ Object.entries( CASES ).map( ( [ k, inner ] ) => `<button class="${ k }">${ inner }</button>` ).join( '\n' ) }</body></html>` );
	const served = await serveDraft( dir );
	try {
		const keys = Object.keys( CASES );
		const tree = keys.map( ( k ) => ( { name: 'sgs/icon', draftRef: `.${ k }`, attributes: {} } ) );
		const read = await readDraft( { url: served.url, nodes: skeletonNodes( tree ), headless: true, sweep: false } );
		const colour = Object.fromEntries( keys.map( ( k, i ) => [ k, read.widths[ 1440 ][ `${ i }:` ].styles.color || read.widths[ 1440 ][ `${ i }:` ].ownColour ] ) );
		const OWN = 'rgb(1, 2, 3)';
		assert.deepEqual( colour, { stroked: 'rgb(20, 20, 20)', current: OWN, two: OWN, unseen: 'rgb(20, 20, 20)', gradient: OWN, none: OWN, words: OWN } );
	} finally {
		await served.close();
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );
