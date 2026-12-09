// A one-item flex row the block draws as a column (lib/fill-sole-axis.mjs): sgs/mega-aside's stylesheet lays its root out as a
// column and its one alignment setting is asideJustify, so a draft aside that is a row with its text at the foot
// (align-items: flex-end) is written as justify-content flex-end, through Fill with the real framework database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const ASIDE = { display: 'flex', 'flex-direction': 'column', 'align-items': 'normal', 'justify-content': 'normal', color: 'rgb(20, 20, 20)' };
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ] } );

function run( { draft = {}, kids = 1, look = {}, measured = [] } = {} ) {
	const skel = [ { name: 'sgs/mega-aside', draftRef: '.a', attributes: {}, innerBlocks: Array.from( { length: kids }, ( _, i ) => ( { name: 'sgs/text', draftRef: `.t${ i }`, attributes: {} } ) ) } ];
	const styles = { ...ASIDE, 'flex-direction': 'row', 'align-items': 'flex-end', ...draft };
	const snap = ( s, rect ) => ( { rect, styles: s, layoutDisplay: s.display, layoutChildren: kids, inFlow: true } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, Object.fromEntries( [ [ '0:', snap( styles, { x: 0, y: 0, w: 300, h: 200 } ) ], ...Array.from( { length: kids }, ( _, i ) => [ `${ i + 1 }:`, snap( { display: 'block', color: 'rgb(20, 20, 20)' }, { x: 0, y: 150 - i * 20, w: 200, h: 20 } ) ] ) ] ) ] ) );
	// A width the state measured boxes at but read no styles at (an open state's 1024 and 1920).
	for ( const w of measured ) {
		widths[ w ] = Object.fromEntries( Object.entries( widths[ 1440 ] ).map( ( [ id, r ] ) => [ id, { ...r, styles: {} } ] ) );
	}
	const cal = { 'sgs/mega-aside': { block: 'sgs/mega-aside', elements: { '': tiers( { ...ASIDE, ...look } ) }, settings: { asideJustify: setting( 'justify-content' ) } }, 'sgs/text': { block: 'sgs/text', elements: { '': tiers( { display: 'block', color: 'rgb(20, 20, 20)' } ) }, settings: {} } };
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => cal[ b ] ?? null, ledger: [], ledgerStates: [], rawSnapshot: null } );
	const rows = ( p ) => out.unmapped.filter( ( u ) => /-0$/.test( u.node ) && p === u.property );
	return { aside: tree[ 0 ].attributes, rows, out };
}

test( 'MUST FAIL: a one-item row with its item at the cross end is the column with its item at the main end', () => {
	const r = run();
	assert.deepEqual( Object.values( r.aside.asideJustify || {} ), [ 'flex-end' ] );
	assert.equal( r.rows( 'align-items' ).length, 0 );
	assert.equal( r.rows( 'flex-direction' ).length, 0, 'the direction is no Custom CSS row any more' );
} );

test( 'MUST FAIL: a width the state measured but read no styles at does not stop the pass', () => {
	const r = run( { measured: [ 1024, 1920 ] } );
	assert.deepEqual( Object.values( r.aside.asideJustify || {} ), [ 'flex-end' ] );
	assert.equal( r.rows( 'align-items' ).length, 0 );
} );

test( 'negative controls: two items in flow, a row already spread along its main axis, and a block that is no column stay raised', () => {
	for ( const [ i, r ] of [ run( { kids: 2 } ), run( { draft: { "justify-content": "space-between" } } ), run( { look: { "flex-direction": "row" } } ), run( { look: { "align-items": "center" } } ) ].entries() ) {
		assert.notEqual( r.aside.asideJustify?.desktop, 'flex-end', `case ${ i }` );
		assert.equal( r.rows( 'align-items' ).length, 1 );
	}
} );
