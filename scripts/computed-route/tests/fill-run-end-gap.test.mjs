// A block drawn from a run of sibling elements with no wrapper (a list made of three links) reaches from its first element to its
// last, so the space to the block after it is judged to the last one (the draft column's own 10px gap), never from the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const paint = ( display ) => ( { elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display, 'row-gap': 'normal', 'column-gap': 'normal', 'margin-top': '0px', 'margin-bottom': '0px' } ] ) ) } } );
const parentCal = { block: 'sgs/container', ...paint( 'flex' ), settings: { gap: setting( 'gap' ) }, discovered: {} };
const childCal = ( b ) => ( { block: b, ...paint( 'block' ), settings: { margin: setting( 'margin' ) }, discovered: {} } );

const read = ( y, h, styles = {} ) => ( { styles: { display: 'block', 'margin-top': '0px', 'margin-bottom': '0px', ...styles }, pseudo: {}, rect: { x: 0, y, w: 300, h }, inFlow: true, words: 'x', href: null } );
// A column with a 10px gap: a 20px heading, three 30px links 10px apart, a 20px line.
function run( runEnd ) {
	const root = { ...read( 0, 180, { display: 'flex', 'flex-direction': 'column', 'row-gap': '10px', 'column-gap': '10px' } ), layoutDisplay: 'flex' };
	const list = { name: 'sgs/icon-list', draftRef: 'a', attributes: {}, innerBlocks: [], ...( runEnd ? { draftRunEnd: 'z' } : {} ) };
	const skeleton = [ { name: 'sgs/container', draftRef: 'root', attributes: {}, innerBlocks: [ { name: 'sgs/heading', draftRef: 'h', attributes: {}, innerBlocks: [] }, list, { name: 'sgs/text', draftRef: 'p', attributes: {}, innerBlocks: [] } ] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'cg' );
	const at = { '0:': root, '1:': read( 0, 20 ), '2:': read( 30, 30 ), '3:': read( 150, 20 ), ...( runEnd ? { '2:>run-end': read( 110, 30 ) } : {} ) };
	const reads = { widths: Object.fromEntries( ALL.map( ( w ) => [ w, at ] ) ), declared: Object.fromEntries( ALL.map( ( w ) => [ w, { 0: { display: 'flex', 'flex-direction': 'column', 'row-gap': '10px' } } ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/container' === b ? parentCal : childCal( b ) ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ];
}

test( 'the column keeps its 10px gap and the list carries no margin for its other links', () => {
	const column = run( true );
	assert.match( JSON.stringify( column.attributes.gap ?? null ), /10px/ );
	assert.equal( JSON.stringify( column.innerBlocks[ 1 ].attributes.margin ?? null ), 'null' );
} );

test( 'a block with one element of its own is judged by that element, its extra space carried as its margin', () => {
	const column = run( false );
	assert.match( JSON.stringify( column.innerBlocks[ 1 ].attributes.margin ?? null ), /90px/ );
} );
