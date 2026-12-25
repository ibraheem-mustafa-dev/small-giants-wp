// The resting hold (lib/fill-state.mjs::holdDefaults) where the block's own look changes a shorthand the draft is read in by its sides: a
// border colour is read side by side, so the value held is the one the painted sides share.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates, wholeOf } from '../lib/fill-state.mjs';

const db = openDb();
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
const sides = ( top, right, bottom, left ) => Object.fromEntries( Object.entries( { top, right, bottom, left } ).filter( ( [ , v ] ) => v ).map( ( [ s, v ] ) => [ `border-${ s }-color`, at( v ) ] ) );

test( 'MUST FAIL: a border colour read by its sides is one resting value where the painted sides agree', () => {
	assert.deepEqual( wholeOf( sides( 'red', 'red', 'red', 'red' ), 'border-color' ), at( 'red' ) );
	assert.deepEqual( wholeOf( sides( null, null, 'red' ), 'border-color' ), at( 'red' ), 'an underline is its one painted side' );
} );

test( 'sides that differ, or none painted, give no one value; a property read whole is left as read', () => {
	assert.equal( wholeOf( sides( 'red', 'blue', 'red', 'red' ), 'border-color' ), undefined );
	assert.equal( wholeOf( {}, 'border-color' ), undefined );
	assert.deepEqual( wholeOf( { color: at( 'red' ) }, 'color' ), at( 'red' ) );
	assert.equal( wholeOf( {}, 'color' ), undefined );
} );

const setting = ( state ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property: 'border-color', state, forms: [ 'hex', 'slug' ], transform: null, reachedAt: [ 375, 768, 1440 ], effects: state ? [ '|border-color' ] : [], variants: [ 0 ] } );
const cal = { elements: { '': {} }, settings: { borderColourHover: setting( 'hover' ), borderColour: setting( null ) } };
const run = ( looks = [] ) => {
	const styles = Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `border-${ s }-width`, '2px' ], [ `border-${ s }-style`, 'solid' ], [ `border-${ s }-color`, 'rgb(1, 2, 3)' ] ] ) );
	const tree = [ { name: 'sgs/button', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const reads = { states: at( { looks: { t: looks } } ), widths: at( { t: { tag: 'a', href: '/x', styles } } ) };
	return fillStates( { tree, nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 't', slot: '' } ] } ], reads, calFor: () => cal, db, snapshot: { palette: [], spacing: [], fontSizes: [] } } ).writes.filter( ( w ) => 'borderColourHover' === w.attr );
};

test( 'MUST FAIL: a border the block recolours on hover and the draft does not is held at the colour its sides rest at', () => {
	assert.deepEqual( run().map( ( w ) => [ w.how, w.prop, JSON.stringify( w.after ).toLowerCase().includes( '#010203' ) ] ), [ [ 'fill-state-hold', 'border-color', true ] ] );
} );

test( 'a hover the draft states on one side is the draft\'s to write, never held at rest', () => {
	assert.deepEqual( run( [ { states: [ 'hover' ], declared: { 'border-bottom-color': 'rgb(9, 9, 9)' }, rendered: { 'border-bottom-color': 'rgb(9, 9, 9)' } } ] ).filter( ( w ) => 'fill-state-hold' === w.how ), [] );
} );
