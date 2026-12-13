// R082 follow-up (IN-141): the draft's map pin (a 20 by 20 box, a path of smooth curves and a circle) is the Lucide map-pin drawn from other
// commands, so lib/fill-icon.mjs::lucideNearest names it by outline (the `outline` limit, in units of the 24 unit Lucide frame) when no
// icon matches command for command. A limit of 0 keeps the old exact match; two equally near icons, or none inside the limit, name none.
// Run: node tools/run-tests.mjs tests/fix-R082-outline.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { lucideNearest, pathPoints } from '../lib/fill-icon.mjs';

const PIN = '<svg width="14" height="14" viewBox="0 0 20 20"><path d="M10 18s6-5.2 6-10a6 6 0 0 0-12 0c0 4.8 6 10 6 10z" stroke="currentColor" stroke-width="1.7" fill="none"></path><circle cx="10" cy="8" r="2.2" stroke="currentColor" fill="none"></circle></svg>';
const OUTLINE = 1.5;

test( 'the draft\'s pin is the Lucide map-pin by outline, and only when an outline limit is given', () => {
	assert.equal( lucideNearest( PIN, 1, undefined, OUTLINE ), 'map-pin' );
	assert.equal( lucideNearest( PIN, 1 ), null, 'the command-for-command match still names none' );
	assert.equal( lucideNearest( PIN, 1, undefined, 0 ), null );
	assert.equal( lucideNearest( PIN, 1, undefined, 0.5 ), null, 'a limit tighter than the drawing\'s gap names none' );
} );

test( 'negative controls: a pin whose dot sits elsewhere, a square with a dot and a mark with no drawing name no map-pin', () => {
	const movedDot = PIN.replace( 'cx="10" cy="8"', 'cx="14" cy="14"' );
	assert.equal( lucideNearest( movedDot, 1, undefined, OUTLINE ), null );
	assert.equal( lucideNearest( '<svg viewBox="0 0 20 20"><path d="M2 2h16v16H2z"/><circle cx="10" cy="10" r="1"/></svg>', 1, undefined, OUTLINE ), null );
	assert.equal( lucideNearest( '<svg viewBox="0 0 20 20"></svg>', 1, undefined, OUTLINE ), null );
	assert.equal( lucideNearest( 'not svg', 1, undefined, OUTLINE ), null );
	const half = PIN.replace( 'd="M10 18s6-5.2 6-10a6 6 0 0 0-12 0c0 4.8 6 10 6 10z"', 'd="M10 18s6-5.2 6-10"' );
	assert.equal( lucideNearest( half, 1, undefined, OUTLINE ), null, 'half the pin\'s outline is not the pin: the gap is read both ways' );
	assert.equal( lucideNearest( PIN.replace( 'viewBox="0 0 20 20"', 'viewBox="0 0 20 10"' ), 1, undefined, OUTLINE ), null, 'a mark with no square viewBox is taken as drawn in the Lucide frame' );
} );

test( 'a drawing that already matches command for command keeps its name, and a magnifier drawn with a line in a 20 box is the search icon', () => {
	assert.equal( lucideNearest( '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>', 1, undefined, OUTLINE ), 'search' );
	assert.equal( lucideNearest( '<svg viewBox="0 0 20 20"><circle cx="9" cy="9" r="6"/><line x1="18" y1="18" x2="13.5" y2="13.5"/></svg>', 1, undefined, OUTLINE ), 'search' );
} );

test( 'pathPoints follows lines, relative moves, curves, shorthands and arcs to their end points', () => {
	const end = ( d ) => pathPoints( d ).at( -1 ).map( ( v ) => Math.round( v * 100 ) / 100 + 0 );
	assert.deepEqual( end( 'M0 0 L10 5' ), [ 10, 5 ] );
	assert.deepEqual( end( 'M1 1 l3 4 h2 v-1' ), [ 6, 4 ] );
	assert.deepEqual( end( 'M0 0 C0 10 10 10 10 0' ), [ 10, 0 ] );
	assert.deepEqual( end( 'M0 0 C0 10 10 10 10 0 S20 -10 20 0' ), [ 20, 0 ] );
	assert.deepEqual( end( 'M0 0 Q5 10 10 0 T20 0' ), [ 20, 0 ] );
	assert.deepEqual( end( 'M0 0 a5 5 0 0 1 10 0' ), [ 10, 0 ] );
	assert.deepEqual( end( 'M4 4 L8 4 L8 8 Z' ), [ 4, 4 ] );
	const arc = pathPoints( 'M0 0 a5 5 0 0 1 10 0' );
	assert.ok( arc.some( ( [ , y ] ) => y < -4.5 ), 'the sweep flag turns the arc upwards (towards negative y)' );
	const flipped = pathPoints( 'M0 0 a5 5 0 0 0 10 0' );
	assert.ok( flipped.some( ( [ , y ] ) => y > 4.5 ), 'the other sweep turns it downwards' );
} );
