// A root's display row keeps the element's own box level and takes the layout model from the element laying out its children
// (lib/fill-resolve-element.mjs): a full-width block frame round an `inline-flex` lane is `flex`, so it is never sized to its
// content, while a box the draft itself draws inline-level keeps `inline-flex`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const db = openDb();
const WIDTHS = [ 375, 768, 1024, 1440, 1920 ];
const cal = { block: 'sgs/container', elements: { '': Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { display: 'block' } ] ) ) }, settings: {}, discovered: {} };

function values( display, layoutDisplay ) {
	const skeleton = [ { name: 'sgs/container', draftRef: 'g', attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( WIDTHS.map( ( w ) => [ w, { '0:': { styles: { display, 'flex-direction': 'row', 'flex-wrap': 'nowrap' }, pseudo: {}, rect: { x: 0, y: 0, w, h: 40 }, inFlow: true, words: '', href: null, layoutDisplay, layoutChildren: 3, layoutLines: 1 } } ] ) );
	const reads = { widths, declared: Object.fromEntries( WIDTHS.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return [ ...out.unmapped, ...( out.settled ?? [] ), ...out.writes ].filter( ( r ) => 'display' === ( r.property ?? r.prop ) ).map( ( r ) => JSON.stringify( r.value ?? r.after ) ).join( ' ' );
}

test( 'MUST FAIL: a block-level frame round an inline-flex lane reads as flex', () => {
	const got = values( 'block', 'inline-flex' );
	assert.match( got, /flex/ );
	assert.doesNotMatch( got, /inline-flex/ );
} );

test( 'a frame round an inline-grid lane reads as grid', () => {
	const got = values( 'block', 'inline-grid' );
	assert.match( got, /grid/ );
	assert.doesNotMatch( got, /inline-grid/ );
} );

test( 'a box the draft itself draws inline-level keeps inline-flex', () => {
	assert.match( values( 'inline-flex', 'inline-flex' ), /inline-flex/ );
} );
