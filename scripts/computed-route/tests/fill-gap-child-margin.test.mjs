// Fix card R031: a child's own margin is taken off the rendered gap before Fill decides who owns the gap. A row that declares `gap: 12px`
// whose first child 'Reply by' has margin-right 4px renders gaps 16, 12, 12; lib/fill-spacing.mjs::spacingOwnership compared them with the
// declared 12 without taking the child's margin off, found them unequal, gave the gap to the children, wrote 0px on the container and none of the
// children's margins (IN-150: the two 12px gaps were lost). With each child's own margin taken off, the parent owns the declared gap and the
// children keep their margins. Asserted on the ownership decision Fill logs (`out.spacing`) and on what is written (the container's gap and the
// children's margins), through fillTree with the real framework database and a synthetic calibration. The geometries marked "real" are the
// rendered gaps and declared gaps in the three clones' Fill reports (Indus form-enquiry and article-meta rows, Mama's footer row, Eye Care's footer rows).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { spacingOwnership } from '../lib/fill-spacing.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const calFor = ( b ) => ( 'sgs/container' === b
	? { block: b, elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'flex', 'flex-direction': 'row', 'row-gap': 'normal', 'column-gap': '0px' } ] ) ) }, settings: { gap: setting( 'gap' ) }, discovered: {} }
	: { block: b, elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'margin-right': '0px', 'margin-left': '0px', 'margin-top': '0px', 'margin-bottom': '0px' } ] ) ) }, settings: { margin: setting( 'margin' ) }, discovered: {} } );

// A flex parent declaring `declaredGap` px on its axis ('row' lays children left to right, 'column' top to bottom) whose children are 100px (row) or
// 30px (column) long along the axis and render `gaps[i]` px after child i; `margins[i]` is child i's own { left, right, top, bottom } in px.
function run( { axis = 'row', declaredGap = 12, gaps, margins = [], undeclared = false } ) {
	const n = gaps.length + 1;
	const size = 'row' === axis ? 100 : 30;
	const at = [ 0 ];
	for ( let i = 1; i < n; i++ ) {
		at.push( at[ i - 1 ] + size + gaps[ i - 1 ] );
	}
	const prop = 'row' === axis ? 'column-gap' : 'row-gap';
	const root = { styles: { display: 'flex', 'flex-direction': axis, 'row-gap': undeclared ? 'normal' : `${ declaredGap }px`, 'column-gap': undeclared ? 'normal' : `${ declaredGap }px` }, pseudo: {}, rect: { x: 0, y: 0, w: 400, h: 400 }, inFlow: true, words: '', href: null, layoutDisplay: 'flex', layoutChildren: n };
	const kid = ( i ) => {
		const m = margins[ i ] ?? {};
		return { styles: { display: 'block', 'margin-right': `${ m.right ?? 0 }px`, 'margin-left': `${ m.left ?? 0 }px`, 'margin-top': `${ m.top ?? 0 }px`, 'margin-bottom': `${ m.bottom ?? 0 }px` }, pseudo: {}, rect: 'row' === axis ? { x: at[ i ], y: 0, w: 100, h: 30 } : { x: 0, y: at[ i ], w: 100, h: 30 }, inFlow: true, words: 'x', href: null };
	};
	const skeleton = [ { name: 'sgs/container', draftRef: 'root', attributes: {}, innerBlocks: Array.from( { length: n }, ( _, i ) => ( { name: 'sgs/text', draftRef: `k${ i }`, attributes: {}, innerBlocks: [] } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'sp' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': root, ...Object.fromEntries( Array.from( { length: n }, ( _, i ) => [ `${ i + 1 }:`, kid( i ) ] ) ) } ] ) );
	const declared = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': undeclared ? { display: 'flex' } : { display: 'flex', 'flex-direction': axis, 'column-gap': `${ declaredGap }px`, 'row-gap': `${ declaredGap }px` } } ] ) );
	const out = fillTree( { tree, nodes, reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const decisions = out.spacing.map( ( x ) => x.decisions.find( ( d ) => prop === d.prop ) );
	return { decisions, root: tree[ 0 ].attributes, kids: tree[ 0 ].innerBlocks.map( ( k ) => k.attributes ), shown: JSON.stringify( out.spacing.map( ( x ) => x.decisions.map( ( d ) => ( { prop: d.prop, owner: d.owner, value: d.value, gaps: d.gaps, disagree: d.disagree } ) ) ) ) };
}
const parentAt = ( r, px ) => r.decisions.length > 0 && r.decisions.every( ( d ) => 'parent' === d?.owner && `${ px }px` === d.value );
const gapPx = ( root ) => Object.values( root.gap ?? {} ).map( ( v ) => parseFloat( v ) );

// ---- the rule ------------------------------------------------------------------------------------------------------------------------
test( 'a declared gap of 12px with the first child\'s own 4px margin-right is owned by the parent (12px) at every width, and that child keeps its 4px', () => {
	const r = run( { gaps: [ 16, 12, 12 ], margins: [ { right: 4 } ] } );
	assert.ok( parentAt( r, 12 ), `the spacing decision at each width: ${ r.shown }` );
	assert.deepEqual( gapPx( r.root ).filter( ( v ) => 12 !== v ), [], `the container's gap: ${ JSON.stringify( r.root.gap ) }` );
	assert.ok( gapPx( r.root ).length > 0 );
	assert.equal( r.kids[ 0 ].margin?.desktop?.right, '4px', `the first child's margin: ${ JSON.stringify( r.kids[ 0 ].margin ) }` );
	assert.equal( r.kids[ 1 ].margin, undefined );
	assert.equal( r.kids[ 2 ].margin, undefined );
} );

test( 'the same on a column: a declared 10px gap with the first child\'s own 6px margin-bottom is owned by the parent (10px)', () => {
	const r = run( { axis: 'column', declaredGap: 10, gaps: [ 16, 10, 10 ], margins: [ { bottom: 6 } ] } );
	assert.ok( parentAt( r, 10 ), `the spacing decision at each width: ${ r.shown }` );
	assert.equal( r.kids[ 0 ].margin?.desktop?.bottom, '6px', `the first child's margin: ${ JSON.stringify( r.kids[ 0 ].margin ) }` );
	assert.equal( r.kids[ 1 ].margin, undefined );
} );

test( 'a middle child\'s margins on both sides (3px left, 5px right) are each taken off the gap beside them', () => {
	const r = run( { gaps: [ 15, 17, 12 ], margins: [ {}, { left: 3, right: 5 } ] } );
	assert.ok( parentAt( r, 12 ), `the spacing decision at each width: ${ r.shown }` );
	assert.deepEqual( r.kids[ 1 ].margin?.desktop, { left: '3px', right: '5px' }, `the middle child's margin: ${ JSON.stringify( r.kids[ 1 ].margin ) }` );
} );

// ---- controls: what the margin does not explain, and what is already decided, stays as it was -----------------------------------------
test( 'control: margins on every child that make the rendered gaps equal (16, 16 against a declared 12) are the parent\'s 16px as before, the margins moving into it', () => {
	const r = run( { gaps: [ 16, 16 ], margins: [ { right: 4 }, { right: 4 }, { right: 4 } ] } );
	assert.ok( parentAt( r, 16 ), `the spacing decision at each width: ${ r.shown }` );
	assert.equal( r.kids[ 0 ].margin, undefined, `margins move into the parent's gap: ${ JSON.stringify( r.kids[ 0 ].margin ) }` );
} );

test( 'control: a gap the margin does not explain (16, 12, 20 with only a 4px margin) stays the children\'s, the declared gap reported as disagreeing', () => {
	const r = run( { gaps: [ 16, 12, 20 ], margins: [ { right: 4 } ] } );
	assert.ok( r.decisions.every( ( d ) => 'children' === d?.owner && '0px' === d.value && '12px' === d.disagree?.declared ), `the spacing decision at each width: ${ r.shown }` );
} );

test( 'control: unequal gaps with no declared gap stay the children\'s even where a child has a margin', () => {
	const r = run( { gaps: [ 16, 12, 12 ], margins: [ { right: 4 } ], undeclared: true } );
	assert.ok( r.decisions.every( ( d ) => 'children' === d?.owner ), `the spacing decision at each width: ${ r.shown }` );
} );

test( 'control: a declared distributed axis (space-between) is judged as before, not by the child margin', () => {
	const r = spacingOwnership( [ { x: 0, y: 0, w: 100, h: 30, margin: { right: 4 } }, { x: 116, y: 0, w: 100, h: 30, margin: {} }, { x: 228, y: 0, w: 100, h: 30, margin: {} } ], { declared: { display: 'flex', 'column-gap': '12px', 'justify-content': 'space-between' } } );
	assert.equal( r.decisions[ 0 ].owner, 'parent' );
	assert.equal( r.decisions[ 0 ].distributed, 'space-between' );
} );

test( 'control: with no child margin, equal rendered gaps on a declared gap stay the parent\'s', () => {
	const rect = ( x ) => ( { x, y: 0, w: 100, h: 30, inFlow: true } );
	const r = spacingOwnership( [ rect( 0 ), rect( 112 ), rect( 224 ) ], { declared: { display: 'flex', 'column-gap': '12px' } } );
	assert.equal( r.owner, 'parent' );
} );

// ---- the three clients' real geometries ---------------------------------------------------------------------------------------------
test( 'real (Indus form-enquiry row, declared 12px, rendered 16, 12, 12): with the 4px margin-right of its first child the parent owns the 12px', () => {
	const r = run( { gaps: [ 16, 12, 12 ], margins: [ { right: 4 } ] } );
	assert.ok( parentAt( r, 12 ), `the spacing decision at each width: ${ r.shown }` );
} );

test( 'real control (Indus article meta row, declared 18px, rendered 18, 40, 40, no child margin): the children keep owning it', () => {
	const r = run( { declaredGap: 18, gaps: [ 18, 40, 40 ] } );
	assert.ok( r.decisions.every( ( d ) => 'children' === d?.owner && '18px' === d.disagree?.declared ), `the spacing decision at each width: ${ r.shown }` );
} );

test( 'real control (Mama\'s footer row, declared 24px, rendered 236, 358.33, no child margin): the children keep owning it', () => {
	const r = run( { declaredGap: 24, gaps: [ 236, 358.33 ] } );
	assert.ok( r.decisions.every( ( d ) => 'children' === d?.owner && '24px' === d.disagree?.declared ), `the spacing decision at each width: ${ r.shown }` );
} );

test( 'real control (Eye Care footer column, declared 10px, rendered 14, 93, no child margin): the children keep owning it; a single 14px gap stays the parent\'s 14px', () => {
	const two = run( { axis: 'column', declaredGap: 10, gaps: [ 14, 93 ] } );
	assert.ok( two.decisions.every( ( d ) => 'children' === d?.owner && '10px' === d.disagree?.declared ), `the spacing decision at each width: ${ two.shown }` );
	const one = run( { axis: 'column', declaredGap: 10, gaps: [ 14 ] } );
	assert.ok( parentAt( one, 14 ), `the spacing decision at each width: ${ one.shown }` );
} );
