// A choice setting is judged on the whole look it paints: a value that draws a border or ground the draft's element does not draw
// is no answer to one keyword it shares with the draft (lib/resolve.mjs::resolveDiscovered, ::paintsAnotherLook).
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDiscovered, paintsAnotherLook } from '../lib/resolve.mjs';
import { reresolve } from '../lib/fill-regap.mjs';

const TAB = '.row > .tab';
const all = ( v ) => ( { 375: v, 768: v, 1440: v } );
const record = ( values ) => ( { slots: [ TAB ], values: Object.fromEntries( Object.entries( values ).map( ( [ k, v ] ) => [ k, { [ TAB ]: all( v ) } ] ) ) } );
const calibration = { discovered: { look: {
	'border-bottom-style': record( { boxed: 'solid' } ),
	'border-top-width': record( { boxed: '1px' } ),
	'border-left-width': record( { boxed: '1px' } ),
	'border-right-width': record( { boxed: '1px' } ),
	'background-color': record( { boxed: 'rgb(255, 255, 255)' } ),
} } };
const underlined = { 'border-top-width': all( '0px' ), 'border-left-width': all( '0px' ), 'border-right-width': all( '0px' ), 'background-color': all( 'rgba(0, 0, 0, 0)' ) };
const boxed = { 'border-top-width': all( '1px' ), 'border-left-width': all( '1px' ), 'border-right-width': all( '1px' ), 'background-color': all( 'rgb(255, 255, 255)' ) };
const ask = ( look ) => resolveDiscovered( { slot: TAB, prop: 'border-bottom-style', perWidth: all( 'solid' ), look }, calibration );

test( 'MUST FAIL ON OLD: a box is not chosen for an underlined tab', () => {
	assert.equal( ask( underlined ), null );
	assert.equal( paintsAnotherLook( { calibration, attr: 'look', value: 'boxed', slot: TAB, look: underlined } ), true );
} );

test( 'a tab the draft does box takes the boxed value', () => {
	assert.deepEqual( ask( boxed ).writes, [ { attr: 'look', value: 'boxed', merge: 'replace' } ] );
	assert.equal( paintsAnotherLook( { calibration, attr: 'look', value: 'boxed', slot: TAB, look: boxed } ), false );
} );

test( 'MUST FAIL ON OLD: a pass asking about one property hands the resolver the element\'s whole read, at rest only', () => {
	const styles = { 'border-top-width': '0px', 'font-size': '12px' };
	const reads = { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { el: { styles } } ] ) ) };
	const seen = [];
	const args = { rec: { name: 'sgs/x' }, node: {}, target: { id: 'el' }, slot: TAB, prop: 'border-bottom-style', draft: all( 'solid' ), ctx: { reads }, resolver: ( i ) => seen.push( i ) };
	reresolve( args );
	reresolve( { ...args, state: 'hover' } );
	assert.deepEqual( seen[ 0 ].look[ 'border-top-width' ], all( '0px' ) );
	assert.equal( seen[ 1 ].look, undefined );
} );
