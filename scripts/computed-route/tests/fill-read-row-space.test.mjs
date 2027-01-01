// The space round a row whose cells are parts of different blocks is each cell's own (lib/fill-read-collect.mjs::rowSpace): the column
// headings over a prescription table stand in one row in the draft, 8px above the boxes, and each box's block prints its own heading.
// Read alone a heading has no margin, and Fill closed the gap. Negative controls: a cell that is a block's root, a row one block reads,
// a row that is another block's root, and a column. Served local draft, no site. Mutation list: tests/fill-read-row-space.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const table = ( name, row = 'display:grid;grid-template-columns:1fr 1fr;margin-bottom:8px' ) => `<div class="${ name }">
<div class="heads" style="${ row }"><span class="h1">SPH</span><span class="h2" style="margin-bottom:3px">CYL</span></div>
<div class="boxes" style="${ row }"><input class="b1"><input class="b2"></div></div>`;
const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><main>${ table( 'two' ) }${ table( 'one' ) }${ table( 'held' ) }${ table( 'stack', 'display:flex;flex-direction:column;margin-bottom:8px' ) }</main></body></html>`;
const HEAD = '.sgs-form-field__column-heading';
const BOX = '.sgs-form-field__input';
const field = ( name, n ) => ( { name: 'sgs/form-field-number', draftRef: `.${ name } .b${ n }`, draftSlots: { [ HEAD ]: `.${ name } .h${ n }`, [ BOX ]: `.${ name } .b${ n }` }, attributes: {} } );
const TREE = [ { name: 'sgs/container', draftRef: 'main', attributes: {}, innerBlocks: [
	field( 'two', 1 ), field( 'two', 2 ),
	{ name: 'sgs/form-field-number', draftRef: '.one .b1', draftSlots: { [ HEAD ]: '.one .h1', '.sgs-form-field__row-heading': '.one .h2' }, attributes: {} },
	{ name: 'sgs/container', draftRef: '.held .heads', attributes: {}, innerBlocks: [ field( 'held', 1 ), field( 'held', 2 ) ] },
	field( 'stack', 1 ), field( 'stack', 2 ),
] } ];

let served;
let read;
const nodes = skeletonNodes( TREE );
// A heading stands beside its box, not inside it, as a template address finds it.
nodes.forEach( ( n ) => n.targets.forEach( ( x ) => ( x.scoped = false ) ) );
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'fill-read-row-space-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
} );
after( () => served?.close() );
// The bottom margin of each field's heading, then of each field's own root.
const fields = nodes.filter( ( n ) => 'sgs/form-field-number' === n.name );
const bottom = ( n, slot ) => read.widths[ 1440 ][ n.targets.find( ( t ) => t.slot === slot ).id ].styles[ 'margin-bottom' ];

test( 'MUST FAIL: a heading takes the space under the row it shares with another block\'s heading, added to its own', () => {
	assert.deepEqual( fields.slice( 0, 2 ).map( ( n ) => bottom( n, HEAD ) ), [ '8px', '11px' ] );
} );

test( 'MUST FAIL: a cell that is a block\'s root keeps its own margin', () => {
	assert.deepEqual( fields.slice( 0, 2 ).flatMap( ( n ) => [ bottom( n, '' ), bottom( n, BOX ) ] ), [ '0px', '0px', '0px', '0px' ] );
} );

test( 'negative control: a row one block alone reads, a row that is a block\'s root and a column add nothing', () => {
	assert.deepEqual( fields.slice( 2 ).map( ( n ) => bottom( n, HEAD ) ), [ '0px', '0px', '3px', '0px', '3px' ] );
} );
