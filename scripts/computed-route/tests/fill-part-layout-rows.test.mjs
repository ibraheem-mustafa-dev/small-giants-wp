// Equal boxes in rows (lib/fill-part-layout.mjs): where every copy stands side by side the row is not given a number of columns, so it divides itself
// among however many copies a page holds. The readings are the part reader's, of an opened order's steps on two accounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { partLayouts } from '../lib/fill-part-layout.mjs';
import { layoutProps } from '../lib/fill-part-css.mjs';

const read = ( file ) => JSON.parse( fs.readFileSync( new URL( file, import.meta.url ), 'utf8' ) );
const LAYOUT = read( '../data/part-layouts.json' ).blocks['sgs/account'].find( ( l ) => 'order-steps' === l.id );
const READ = read( './fixtures/account-rows-read.json' );
const ruleOf = ( steps ) => partLayouts( { layouts: [ LAYOUT ], reads: { orderStep: steps } } ).rules[ 0 ]?.css;
const columns = ( css ) => Object.fromEntries( Object.entries( css ).map( ( [ w, d ] ) => [ w, [ d[ 'grid-auto-flow' ], d[ 'grid-template-columns' ], d[ 'grid-auto-columns' ] ] ] ) );
const SHARED = [ 'column', undefined, 'minmax(0, 1fr)' ];
const counted = ( n ) => [ 'row', `repeat(${ n }, minmax(0, 1fr))`, undefined ];
const every = ( css ) => Object.values( css ).forEach( ( d ) => assert.equal( layoutProps( { sel: LAYOUT.root, css: { 1440: d } } ).length, Object.keys( d ).length, JSON.stringify( d ) ) );
// `n` copies, `across` to a line, each 100 wide with `gap` between them.
const lines = ( n, across, gap ) => Array.from( { length: n }, ( _, i ) => ( { key: `s${ i }`, box: { x: ( i % across ) * ( 100 + gap ), y: Math.floor( i / across ) * ( 20 + gap ), w: 100, h: 20 } } ) );

test( 'MUST FAIL: five steps drawn in one line state no number of columns, so a page with three fills its row', () => {
	assert.deepEqual( columns( ruleOf( READ.fiveSteps.orderStep ) ), { 1440: SHARED, 768: SHARED, 375: counted( 1 ) } );
} );

test( 'MUST FAIL: four steps that wrap two to a line on a phone keep the two there and state no number where they stand in one line', () => {
	assert.deepEqual( columns( ruleOf( READ.fourSteps.orderStep ) ), { 1440: SHARED, 768: SHARED, 375: counted( 2 ) } );
} );

test( 'steps the draft draws as the block stands them are left alone', () => {
	assert.equal( ruleOf( { 1440: lines( 5, 5, 12 ), 768: lines( 5, 1, 6 ), 375: lines( 5, 1, 6 ) } ), undefined );
} );

test( 'MUST FAIL: a number of columns a wider screen states is taken back where a narrower one runs the copies in one line', () => {
	const css = ruleOf( { 1440: lines( 7, 3, 20 ), 768: lines( 7, 7, 8 ), 375: lines( 7, 2, 8 ) } );
	assert.deepEqual( columns( css ), { 1440: counted( 3 ), 768: [ 'column', 'none', 'minmax(0, 1fr)' ], 375: counted( 2 ) } );
} );

test( 'every declaration the row takes is one the style writer keeps', () => {
	[ READ.fiveSteps.orderStep, READ.fourSteps.orderStep, { 1440: lines( 7, 3, 20 ), 768: lines( 7, 7, 8 ), 375: lines( 7, 2, 8 ) } ].forEach( ( steps ) => every( ruleOf( steps ) ) );
} );
