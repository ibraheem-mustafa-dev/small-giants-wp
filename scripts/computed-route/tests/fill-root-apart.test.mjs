// A block that reads one draft element as its root and, through a part slot, again as a part of its own (the opening-hours
// block reads the usual row as the root and as its row part) keeps the properties its skeleton node names (`draftRootApart`)
// on the part only: lib/fill-child-held.mjs::rootApartWrites undoes the root's write of a property family the part's setting wrote
// from the same element. Real case, Indus footer opening hours (R056, IN-017): the root took the row's 7px padding and the row part
// took it again (hoursRowPadding), so every row sat 14px lower and the card was 14px taller than the draft's.
// Run: node tools/run-tests.mjs tests/fill-root-apart.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rootApartWrites } from '../lib/fill-child-held.mjs';

const ref = 'cr-ref-ra-0';
const ROW = '.row:nth-of-type(1)';
function state( { apart = [ 'padding' ], partWrites = true, partOther = false, rootExtra = [], finder = 'T#1' } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/business-info', parent: null, children: [], node: apart ? { draftRootApart: apart } : {}, targets: [ { id: '0:', slot: '', finder: 'T#1' }, { id: `0:${ ROW }`, slot: ROW, finder } ] } ];
	const flat = [ { attributes: { className: ref, padding: { desktop: { top: '7px', bottom: '7px' } }, borderWidth: { bottom: '1px' } } } ];
	const w = ( o ) => ( { node: ref, index: 0, block: 'sgs/business-info', widths: [ 1440 ], ...o } );
	const writes = [
		w( { slot: '', prop: 'padding-top', attr: 'padding', before: null, after: { desktop: { top: '7px' } } } ),
		w( { slot: '', prop: 'padding-bottom', attr: 'padding', before: { desktop: { top: '7px' } }, after: { desktop: { top: '7px', bottom: '7px' } } } ),
		w( { slot: '', prop: 'border-bottom-width', attr: 'borderWidth', before: null, after: { bottom: '1px' } } ),
		...rootExtra,
	];
	partOther && writes.push( w( { slot: ROW, prop: 'color', attr: 'hoursRowColour', before: null, after: '#fff' } ) );
	partWrites && writes.push( w( { slot: ROW, prop: 'padding-top', attr: 'hoursRowPadding', before: null, after: { desktop: { top: '7px' } } } ), w( { slot: ROW, prop: 'padding-bottom', attr: 'hoursRowPadding', before: { desktop: { top: '7px' } }, after: { desktop: { top: '7px', bottom: '7px' } } } ) );
	return { nodes, flat, out: { writes, unmapped: [], settled: [] } };
}
test( 'MUST FAIL: the root\'s padding, written from the element the row part also reads, is undone and settled part-held', () => {
	const s = state();
	assert.equal( rootApartWrites( s ), 1 );
	assert.equal( 'padding' in s.flat[ 0 ].attributes, false, 'the root keeps no padding' );
	assert.equal( s.out.writes.some( ( w ) => 'padding' === w.attr ), false );
	assert.ok( s.out.writes.some( ( w ) => 'hoursRowPadding' === w.attr && ROW === w.slot ), 'the part\'s write stays' );
	assert.ok( s.out.writes.some( ( w ) => 'borderWidth' === w.attr ), 'the root keeps its closing border, which no part holds' );
	assert.deepEqual( s.out.settled.map( ( r ) => [ r.property, r.reason ] ), [ [ 'padding-top', 'part-held' ], [ 'padding-bottom', 'part-held' ] ] );
	assert.match( s.out.settled[ 0 ].detail, /hoursRowPadding/ );
} );

test( 'MUST FAIL: a longhand the part\'s setting already holds counts as the part\'s write of it', () => {
	const s = state();
	s.out.writes = s.out.writes.filter( ( w ) => ! ( ROW === w.slot && 'padding-bottom' === w.prop ) );
	s.out.settled.push( { node: ref, slot: ROW, property: 'padding-bottom', reason: 'already-set', attr: 'hoursRowPadding' } );
	assert.equal( rootApartWrites( s ), 1 );
	assert.equal( 'padding' in s.flat[ 0 ].attributes, false );
} );

test( 'negative control: a node whose skeleton names no family keeps the root\'s padding', () => {
	const s = state( { apart: null } );
	assert.equal( rootApartWrites( s ), 0 );
	assert.ok( s.flat[ 0 ].attributes.padding );
} );

test( 'negative control: the part wrote no padding, so the root keeps it', () => {
	const s = state( { partWrites: false } );
	assert.equal( rootApartWrites( s ), 0 );
	assert.ok( s.flat[ 0 ].attributes.padding );
} );

test( 'negative control: the part wrote another property of the element, not padding, so the root keeps its padding', () => {
	const s = state( { partWrites: false, partOther: true } );
	assert.equal( rootApartWrites( s ), 0 );
	assert.ok( s.flat[ 0 ].attributes.padding );
} );

test( 'negative control: a part read from another element is no proof the part holds the root\'s padding', () => {
	const s = state( { finder: 'T#2' } );
	assert.equal( rootApartWrites( s ), 0 );
	assert.ok( s.flat[ 0 ].attributes.padding );
} );

test( 'negative control: a family the node does not name stays on the root', () => {
	const s = state( { apart: [ 'margin' ] } );
	assert.equal( rootApartWrites( s ), 0 );
	assert.ok( s.flat[ 0 ].attributes.padding );
} );

test( 'negative control: a root padding write in another state is not the resting padding the part holds', () => {
	const s = state( { rootExtra: [ { node: ref, index: 0, block: 'sgs/business-info', slot: '', prop: 'padding-top', state: 'hover', attr: 'paddingHover', before: null, after: '9px', widths: [ 1440 ] } ] } );
	s.flat[ 0 ].attributes.paddingHover = '9px';
	rootApartWrites( s );
	assert.equal( s.flat[ 0 ].attributes.paddingHover, '9px' );
} );

test( 'Fill runs the pass after every node\'s writes (lib/fill-resolve.mjs)', () => {
	assert.match( readFileSync( new URL( '../lib/fill-resolve.mjs', import.meta.url ), 'utf8' ), /\tcrossStart\( st, readable \);[\s\S]*\trootApartWrites\( st \);/ );
} );
