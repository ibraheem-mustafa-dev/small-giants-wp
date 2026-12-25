// A post grid's chip order. Run: node --test tests/apply-chrome-chips.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { chipOrderRule, loadChipRows, readChipTerms } from '../lib/apply-chrome-chips.mjs';

const TERMS = [ { term_id: 4, name: 'Company news' }, { term_id: 9, name: 'Industry' }, { term_id: 6, name: 'Products' }, { term_id: 7, name: 'Seasonal &amp; gifts' } ];
const ctx = ( labels, saved = {} ) => ( {
	target: { ref: 'g', tpl: 'Root/9#0' },
	surface: { name: 'news' },
	block: 'sgs/post-grid',
	saved: { showFilters: true, ...saved },
	draft: {},
	live: {},
	aux: {},
	records: [],
	clientData: { chipRows: { news: [ { tpl: 'Root/9#0', labels } ] }, terms: { category: TERMS } },
} );
const DRAFT = [ 'All', 'Company news', 'Products', 'Seasonal & gifts', 'Industry' ];

test( 'chips out of name order are written as the site term ids in draft order', () => {
	const items = chrome.decide( ctx( DRAFT ) ).filter( ( i ) => 'filterTermIds' === i.prop );
	assert.equal( items.length, 1 );
	assert.equal( items[ 0 ].status, 'op' );
	assert.deepEqual( items[ 0 ].writes, [ { attr: 'filterOrder', value: 'term_order' }, { attr: 'filterTermIds', value: [ 4, 6, 7, 9 ] } ] );
} );

test( 'chips in name order, or already in the draft order, write nothing', () => {
	assert.equal( chipOrderRule( ctx( [ 'All', 'Company news', 'Industry', 'Products' ] ) )[ 0 ].status, 'equal' );
	assert.equal( chipOrderRule( ctx( DRAFT, { filterOrder: 'term_order', filterTermIds: [ 4, 6, 7, 9 ] } ) )[ 0 ].status, 'equal' );
	// A draft with no "All" chip keeps its first label.
	assert.deepEqual( chipOrderRule( ctx( [ 'Products', 'Company news' ] ) )[ 0 ].writes[ 1 ].value, [ 6, 4 ] );
} );

test( 'a chip naming no term is reported and nothing is written; a grid with no filter bar is left alone', () => {
	const [ item ] = chipOrderRule( ctx( [ 'All', 'Products', 'Recipes' ] ) );
	assert.equal( item.status, 'differs' );
	assert.match( item.why, /Recipes/ );
	assert.deepEqual( chipOrderRule( ctx( DRAFT, { showFilters: false } ) ), [] );
	assert.deepEqual( chipOrderRule( { ...ctx( DRAFT ), target: { ref: 'g', tpl: 'Root/1#0' } } ), [] );
} );

test( 'the chip words come from the buttons the skeleton absorbed, and terms are read only for surfaces that state chips', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'chips-' ) );
	const dir = path.join( repo, 'sites', 'c', 'build', 'skeleton' );
	fs.mkdirSync( dir, { recursive: true } );
	const button = ( words ) => ( { tag: 'button', action: 'absorbed', into: 'Root/9#0', words } );
	fs.writeFileSync( path.join( dir, 'news.proposal.json' ), JSON.stringify( { rows: [ { key: 'Root/9#0' }, ...DRAFT.map( button ), { tag: 'button', action: 'absorbed', into: 'Root/2#0', words: '' } ] } ) );
	const chipRows = loadChipRows( repo, 'c' );
	fs.rmSync( repo, { recursive: true, force: true } );
	assert.deepEqual( chipRows, { news: [ { tpl: 'Root/9#0', labels: DRAFT } ] } );
	const asked = [];
	const run = ( site, args ) => ( asked.push( args ), { status: 0, stdout: JSON.stringify( TERMS ) } );
	const blocks = { 1: { blocks: { g: { block: 'sgs/post-grid', attrs: { showFilters: true } } } } };
	assert.deepEqual( readChipTerms( { site: 'local-x', surfaces: [ { name: 'news', postId: 1 } ], blocks, chipRows, run } ), { category: TERMS } );
	assert.deepEqual( readChipTerms( { site: 'local-x', surfaces: [ { name: 'other', postId: 1 } ], blocks, chipRows, run } ), {} );
	assert.deepEqual( asked, [ 'term list category --format=json --fields=term_id,name' ] );
} );
