// A flex column the draft starts its items in (align-items flex-start) where a child fills the line by its own `width: 100%`
// (lib/fill-cross-start.mjs::crossStretch). The block of that child has no width setting (sgs/container), so in the clone only
// the column's stretch fills the line; a started column would leave the child at its content width. Real case, Indus footer
// opening-hours card (R056, IN-018): the heading row and the hours list are width 100% in a started column, and drew 254px and
// 225px wide against the draft's 358px. The column stretches its items instead when every other child draws the same stretched
// (a text leaf starting at the line's start, painting no box). Pure functions on a Fill state.
// Mutation list: tests/fill-cross-stretch.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crossStretch } from '../lib/fill-cross-start.mjs';

const THREE = [ 375, 768, 1440 ];
const CARD = { display: 'flex', 'flex-direction': 'column', 'align-items': 'flex-start', 'flex-wrap': 'nowrap', width: '400px', 'border-left-width': '2px', 'border-right-width': '2px', 'padding-left': '20px', 'padding-right': '20px' };
const NO_BOX = { 'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'border-top-width': '0px', 'border-right-width': '0px', 'border-bottom-width': '0px', 'border-left-width': '0px', 'box-shadow': 'none', 'outline-style': 'none' };
const FILL = { display: 'flex', width: '356px', 'margin-left': '0px', ...NO_BOX };
const TEXT = { display: 'block', 'text-align': 'start', direction: 'ltr', width: '120px', 'margin-left': '0px', ...NO_BOX };
const LINE = { x: 22, w: 356 };

// A card (node 0, box 400 at x 0, line 356 at x 22) holding a heading row (node 1, fills), a list (node 2, fills) and a note (node 3, 120px text).
function state( { card = {}, head = {}, list = {}, note = {}, declared = '100%', noteRect = { x: 22, w: 120 }, listRect = LINE, writes = [ { node: 'cr-ref-t-0', index: 0, slot: '', prop: 'align-items', attr: 'alignItems', before: null, after: { desktop: 'start' }, widths: [ 1440 ] } ], noteKids = false, listWidthWrite = false } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: 'sgs/container', parent: 0, targets: [ { id: '1:', slot: '' } ] }, { index: 2, name: 'sgs/container', parent: 0, targets: [ { id: '2:', slot: '' } ] }, { index: 3, name: 'sgs/text', parent: 0, targets: [ { id: '3:', slot: '' } ] }, ...( noteKids ? [ { index: 4, name: 'sgs/text', parent: 3, targets: [] } ] : [] ) ];
	const snap = ( styles, box, extra = {} ) => ( { styles, layoutRect: { y: 0, h: 40, ...box }, rect: { y: 0, h: 40, ...box }, inFlow: true, img: null, textFrom: 'own', ...extra } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': snap( { ...CARD, ...card }, { x: 0, w: 400 } ), '1:': snap( { ...FILL, ...head }, LINE, { textFrom: 'none' } ), '2:': snap( { ...FILL, ...list }, listRect, { textFrom: 'none' } ), '3:': snap( { ...TEXT, ...note }, noteRect ) } ] ) );
	const declaredAt = Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': {}, '1:': { width: declared }, '2:': { width: declared }, '3:': {} } ] ) );
	const cal = { block: 'sgs/container', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'flex', 'flex-direction': 'column', 'align-items': 'normal' } ] ) ) }, settings: {} };
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: { className: `cr-ref-t-${ n.index }`, ...( 0 === n.index ? { alignItems: { desktop: 'start' } } : {} ) } } ) );
	const w = writes.map( ( x ) => ( { ...x } ) );
	listWidthWrite && w.push( { node: 'cr-ref-t-2', index: 2, slot: '', prop: 'width', attr: 'width', before: null, after: '100%', widths: [ 1440 ] } );
	return { nodes, flat, reads: { widths, declared: declaredAt }, out: { writes: w, settled: [], notes: [] }, calFor: () => cal };
}
const run = ( opts ) => {
	const st = state( opts );
	return { done: crossStretch( st, new Set( [ 0, 1, 2, 3 ] ) ), card: st.flat[ 0 ].attributes, st };
};

test( 'MUST FAIL: a started column whose children fill the line by their own width and whose note is a text leaf is stretched, the start undone', () => {
	const r = run();
	assert.deepEqual( r.done, [ 'cr-ref-t-0' ] );
	assert.equal( 'alignItems' in r.card, false, 'the column\'s start is gone' );
	assert.equal( r.st.out.writes.some( ( w ) => 'align-items' === w.prop ), false );
	assert.deepEqual( r.st.out.settled.map( ( s ) => [ s.property, s.reason ] ), [ [ 'align-items', 'cross-stretch' ] ] );
	assert.match( r.st.out.settled[ 0 ].detail, /cr-ref-t-1/ );
} );

test( 'negative control: a child the clone fills by its own width setting needs no stretch', () => {
	assert.equal( run( { listWidthWrite: true } ).done.length, 1, 'one child still needs the stretch' );
	const both = state();
	both.out.writes.push( { node: 'cr-ref-t-1', index: 1, slot: '', prop: 'width', attr: 'width', before: null, after: '100%', widths: [ 1440 ] }, { node: 'cr-ref-t-2', index: 2, slot: '', prop: 'width', attr: 'width', before: null, after: '100%', widths: [ 1440 ] } );
	assert.deepEqual( crossStretch( both, new Set( [ 0, 1, 2, 3 ] ) ), [] );
	assert.ok( both.flat[ 0 ].attributes.alignItems );
} );

test( 'negative control: the draft\'s children fill by luck, not by a declared width, so the start stays', () => {
	assert.deepEqual( run( { declared: '' } ).done, [] );
	assert.deepEqual( run( { declared: 'auto' } ).done, [] );
	assert.deepEqual( run( { declared: '356px' } ).done, [] );
} );

test( 'negative control: a sibling that would draw differently stretched keeps the column at the start', () => {
	for ( const note of [ { 'text-align': 'center' }, { 'background-color': 'rgb(255, 0, 0)' }, { display: 'flex' }, { 'align-self': 'center' } ] ) {
		assert.deepEqual( run( { note } ).done, [], JSON.stringify( note ) );
	}
	assert.deepEqual( run( { noteKids: true } ).done, [], 'a note holding blocks of its own' );
	assert.deepEqual( run( { noteRect: { x: 80, w: 120 } } ).done, [], 'a note that does not sit at the start' );
} );

test( 'negative control: a column the draft does not start, or does not stack, is left alone', () => {
	for ( const card of [ { 'align-items': 'normal' }, { 'align-items': 'stretch' }, { 'align-items': 'center' }, { 'flex-direction': 'row' }, { display: 'grid' }, { 'flex-wrap': 'wrap' } ] ) {
		assert.deepEqual( run( { card } ).done, [], JSON.stringify( card ) );
	}
	assert.deepEqual( run( { writes: [] } ).done, [], 'no align-items write to undo' );
} );

test( 'Fill runs the pass after the column\'s start is written (lib/fill-resolve.mjs)', () => {
	assert.match( readFileSync( new URL( '../lib/fill-resolve.mjs', import.meta.url ), 'utf8' ), /\tcrossStart\( st, readable \);[\s\S]*\tcrossStretch\( st, readable \);/ );
} );
