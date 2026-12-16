// A block whose setting record is derived from its extension rows (lib/setting-record-host.mjs) is not a paint gap, and every run that
// reads one says so: assertPaints prints a line per derived block, and the Fill report lists it under "Derived setting records".
import test from 'node:test';
import assert from 'node:assert/strict';
import { assertPaints, derivedBlocks, derivedLine } from '../lib/paint-gate.mjs';
import { fillReport } from '../lib/fill-report.mjs';

const WHY = 'woocommerce/product-template has no setting record: its settings are placed on the root from their rows';
const calFor = ( block ) => ( 'woocommerce/product-template' === block ? { derived: { why: WHY }, settings: {} } : { settings: {} } );

test( 'MUST FAIL: a derived record does not stop the run and is named in the run\'s output', () => {
	const lines = [];
	const gaps = assertPaints( { blocks: [ 'sgs/text', 'woocommerce/product-template' ], calFor, client: 'acme', what: 'fill shop', log: ( l ) => lines.push( l ) } );
	assert.deepEqual( gaps, [] );
	assert.deepEqual( lines, [ derivedLine( { block: 'woocommerce/product-template', why: WHY, what: 'fill shop' } ) ] );
	assert.match( lines[ 0 ], /derived setting record, not a proved one/ );
} );

test( 'the derived blocks are the ones whose record says so, each once', () => {
	assert.deepEqual( derivedBlocks( [ 'woocommerce/product-template', 'woocommerce/product-template', 'sgs/text' ], calFor ), [ { block: 'woocommerce/product-template', why: WHY } ] );
	assert.deepEqual( derivedBlocks( [ 'sgs/text' ], calFor ), [] );
} );

test( 'MUST FAIL: the Fill report lists the derived records in its data and its text', () => {
	const base = { client: 'acme', surface: 'shop', draft: 'd', nodes: 1, targets: 1, writes: [], unmapped: [], handover: [], notes: [], fluid: [], steps: [], held: [], settled: [], entrances: [], spacing: [], confirm: [], snaps: [], tokenRefs: [], unread: [], snapshotPatch: { file: 'x', entries: [] } };
	const withDerived = fillReport( { ...base, derivedRecords: derivedBlocks( [ 'woocommerce/product-template' ], calFor ) } );
	assert.deepEqual( withDerived.json.derivedRecords, [ { block: 'woocommerce/product-template', why: WHY } ] );
	assert.match( withDerived.markdown, /## Derived setting records[\s\S]*woocommerce\/product-template/ );
	const none = fillReport( base );
	assert.deepEqual( none.json.derivedRecords, [] );
	assert.doesNotMatch( none.markdown, /Derived setting records/ );
} );
