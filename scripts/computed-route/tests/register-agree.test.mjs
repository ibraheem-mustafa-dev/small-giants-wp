// Whether the register map's rows are the faults the recheck measured (lib/register-agree.mjs).
// MUST FAIL: an item whose row holds the recheck's draft and clone values agrees; a row with one side's value is one-side; a row with
// neither is a disagreement; a row not in the run is row-gone; a surface or width the run lacks is unreadable; a recheck-fixed item a row
// still holds both old values of is reported, and one whose row differs is not.
// Negative controls: an item the recheck called fixed is never checked for agreement; a map row with no recheck entry is skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agreeOf, fixedLeftRows, agreeMarkdown } from '../lib/register-agree.mjs';
import { valueNamed } from '../lib/register-candidates.mjs';

const row = ( over = {} ) => ( { ref: 'cr-ref-s-1', draftKey: 'Root/1#0', part: '', property: 'font-size', state: 'rest', stage: 'block-render', draft: '14px', live: { value: '9.5px' }, widths: [ 1440 ], ...over } );
const ledger = ( rows, widths = [ 375, 768, 1440 ] ) => ( { surface: 's', widths, rows } );
const mr = ( over = {} ) => ( { surface: 's', draftKey: 'Root/1#0', property: 'font-size', widths: [ 1440 ], ...over } );
const rc = ( over = {} ) => ( { verdict: 'still', draft: 'font 14px', clone: 'font 9.5px', ...over } );

test( 'valueNamed: a length within the tolerance, or words, in the measured text', () => {
	assert.equal( valueNamed( '14px', 'size 14px' ), true );
	assert.equal( valueNamed( '14px', 'size 20px' ), false );
	assert.equal( valueNamed( 'rgb(250, 248, 245)', 'label rgb(250,248,245)' ), true );
	assert.equal( valueNamed( 'ab', 'ab' ), false );
	assert.equal( valueNamed( 'Outfit, system-ui, sans-serif', 'ALL 40 BRANDS in Outfit 11.5px' ), true, 'a font stack is named by its first family' );
	assert.equal( valueNamed( '"Playfair Display", serif', 'Outfit 11px' ), false, 'MUST FAIL: another family is not named' );
	assert.equal( valueNamed( 'sans-serif, Outfit', 'Outfit 11px' ), false, 'only the first family names a stack' );
	assert.equal( valueNamed( undefined, 'x' ), false );
} );

test( 'MUST FAIL: agree needs both sides; one side is one-side; neither is disagree', () => {
	const m = { items: { A: { rows: [ mr() ] }, B: { rows: [ mr() ] }, C: { rows: [ mr() ] } } };
	const r = agreeOf( m, { s: ledger( [ row() ] ) }, { A: rc(), B: rc( { clone: 'font 20px' } ), C: rc( { draft: 'font 30px', clone: 'font 20px' } ) } );
	assert.deepEqual( [ r.items.A.status, r.items.B.status, r.items.C.status ], [ 'agree', 'one-side', 'disagree' ] );
	assert.equal( r.items.C.rows[ 0 ].draft, '14px' );
	assert.equal( r.counts.agree, 1 );
} );

test( 'MUST FAIL: a row not in the run is row-gone, a surface or width the run lacks is unreadable', () => {
	const m = { items: { A: { rows: [ mr( { property: 'color' } ) ] }, B: { rows: [ mr( { surface: 'other' } ) ] }, C: { rows: [ mr( { widths: [ 1024 ] } ) ] } } };
	const r = agreeOf( m, { s: ledger( [ row() ] ) }, { A: rc(), B: rc(), C: rc() } );
	assert.deepEqual( [ r.items.A.status, r.items.B.status, r.items.C.status ], [ 'row-gone', 'unreadable', 'unreadable' ] );
} );

test( 'a row judged equal is still read, so a disagreement with the recheck shows; a second row of one identity is the first\'s fault read again', () => {
	const m = { items: { A: { rows: [ mr() ] } } };
	assert.equal( agreeOf( m, { s: ledger( [ row( { stage: 'judged-equal' } ) ] ) }, { A: rc() } ).items.A.status, 'agree' );
	const two = agreeOf( m, { s: ledger( [ row( { draft: '99px' } ), row( { ref: 'cr-ref-s-2' } ) ] ) }, { A: rc() } );
	assert.equal( two.items.A.rows.length, 1 );
	assert.equal( two.items.A.rows[ 0 ].draft, '99px' );
} );

test( 'negative control: a recheck-fixed item and an item with no recheck entry are not checked', () => {
	const m = { items: { A: { rows: [ mr() ] }, B: { rows: [ mr() ] }, C: { notInLedger: 'x' } } };
	const r = agreeOf( m, { s: ledger( [ row() ] ) }, { A: rc( { verdict: 'fixed' } ), C: rc() } );
	assert.deepEqual( Object.keys( r.items ), [] );
} );

test( 'MUST FAIL: a recheck-fixed item with a row that still holds both old values is reported; a row with another value is not', () => {
	const fixed = { F1: { verdict: 'fixed', draft: 'font 14px', clone: 'font 9.5px', widths: [ 1440 ] }, F2: { verdict: 'fixed', draft: 'font 14px', clone: 'font 9.5px', widths: [ 1440 ] }, O: rc() };
	const left = fixedLeftRows( { s: ledger( [ row() ] ) }, fixed );
	assert.deepEqual( left.map( ( x ) => x.id ), [ 'F1', 'F2' ] );
	assert.equal( left[ 0 ].rows[ 0 ].property, 'font-size' );
	assert.deepEqual( fixedLeftRows( { s: ledger( [ row( { live: { value: '14px' } } ) ] ) }, fixed ), [] );
	assert.deepEqual( fixedLeftRows( { s: ledger( [] ) }, fixed ), [] );
} );

test( 'the report lists each item not in full agreement with the two values read', () => {
	const m = { items: { A: { rows: [ mr() ] } } };
	const md = agreeMarkdown( agreeOf( m, { s: ledger( [ row() ] ) }, { A: rc( { draft: 'font 30px', clone: 'font 20px' } ) } ), [ { id: 'F', rows: [ { surface: 's', property: 'color', widths: [ 1440 ], draft: 'a', live: 'b' } ] } ] );
	assert.match( md, /\| A \| disagree \| s font-size@1440 \| 14px \| 9\.5px \| font 30px \| font 20px \|/ );
	assert.match( md, /Items the recheck called fixed that a row still holds: 1/ );
} );

test( 'MUST FAIL: an item whose rows are all on a rebuilt surface is not-possible; one with a row on another surface is still read', () => {
	const m = { items: { A: { rows: [ mr() ] }, B: { rows: [ mr(), mr( { surface: 'other' } ) ] } } };
	const r = agreeOf( m, { s: ledger( [ row() ] ), other: { surface: 'other', widths: [ 1440 ], rows: [] } }, { A: rc(), B: rc() }, { notPossible: [ 's' ] } );
	assert.equal( r.items.A.status, 'not-possible' );
	assert.equal( r.items.A.rows.length, 0 );
	assert.equal( r.items.B.status, 'agree', 'B has a row on a surface that was not rebuilt, so its rows are read' );
} );

test( 'negative control: with no rebuilt surface named the same item is read as before', () => {
	const m = { items: { A: { rows: [ mr() ] } } };
	assert.equal( agreeOf( m, { s: ledger( [ row() ] ) }, { A: rc() } ).items.A.status, 'agree' );
	assert.equal( agreeOf( m, { s: ledger( [ row() ] ) }, { A: rc() }, { notPossible: [ 'other' ] } ).items.A.status, 'agree' );
} );

test( 'MUST FAIL: a rebuilt surface\'s rows are left out of the fixed-item check; the same rows on another surface are reported', () => {
	const fx = { F: { verdict: 'fixed', draft: 'font 14px', clone: 'font 9.5px', widths: [ 1440 ] } };
	assert.equal( fixedLeftRows( { s: ledger( [ row() ] ) }, fx, { notPossible: [ 's' ] } ).length, 0 );
	assert.equal( fixedLeftRows( { s: ledger( [ row() ] ) }, fx, { notPossible: [ 'other' ] } ).length, 1 );
} );
