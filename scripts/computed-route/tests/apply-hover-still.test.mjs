// A draft element that does not move on hover over a block whose style lifts it. Run: node --test tests/apply-hover-still.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { hoverMotion, stillHover } from '../lib/apply-family-statemotion.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const target = { ref: 'cr-ref-x-1', tpl: 'Root/9#0' };
const hov = ( transform ) => ( { 1440: { styles: {}, hover: { transform, translate: 'none', scale: 'none', rotate: 'none' } } } );
const ctx = ( o ) => ( { target, block: 'sgs/button', saved: {}, recordsIndex: new Map(), db, rawSnapshot: null, ...o } );
const lifted = 'matrix(1.05, 0, 0, 1.05, 0, -2.1)';

test( 'a still draft over a lifting button switches the built-in lift off', () => {
	const [ item ] = hoverMotion( ctx( { draft: hov( 'none' ), live: hov( lifted ) } ) );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes, [ { attr: 'builtInHoverLift', value: false } ] );
	assert.deepEqual( item.checks[ 0 ].want, { scale: 1, x: 0, y: 0, rotate: 0 } );
} );

test( 'already off is equal', () => {
	const [ item ] = stillHover( ctx( { saved: { builtInHoverLift: false }, draft: hov( 'none' ), live: hov( lifted ) } ) );
	assert.equal( item.status, 'equal' );
} );

test( 'negative controls: a draft that moves, a live that is still and a block with no lift write nothing', () => {
	assert.deepEqual( stillHover( ctx( { draft: hov( lifted ), live: hov( lifted ) } ) ), [] );
	assert.deepEqual( stillHover( ctx( { draft: hov( lifted ), live: hov( 'none' ) } ) ), [] );
	assert.deepEqual( stillHover( ctx( { draft: hov( 'none' ), live: hov( 'none' ) } ) ), [] );
	assert.deepEqual( stillHover( ctx( { block: 'sgs/heading', draft: hov( 'none' ), live: hov( lifted ) } ) ), [] );
	assert.deepEqual( stillHover( ctx( { draft: { 1440: { styles: {} } }, live: hov( lifted ) } ) ), [] );
} );

const press = { id: 'TR-1', status: 'active', mechanism: 'css-transition', trigger: { type: 'hover' }, element: { dc: 'Root', template_tpl_id: '9' }, properties: [ { property: 'transform', from: null, to: 'translate(-3px,-3px)', duration_ms: 200, delay_ms: 0, easing: 'cubic-bezier(.3,1.6,.5,1)' } ] };
const moved = { recordsIndex: new Map( [ [ 'Root/9', [ press ] ] ] ), draft: hov( 'matrix(1, 0, 0, 1, -3, -3)' ), live: hov( 'none' ) };

test( 'MUST FAIL: the hover of a part never moves the block that holds it, and the same hover on the block itself does', () => {
	const [ part, ...rest ] = hoverMotion( ctx( { ...moved, block: 'sgs/account', target: { ...target, shared: true } } ) );
	assert.equal( part.status, 'no-setting' );
	assert.equal( part.writes, undefined );
	assert.match( part.why, /a part of sgs\/account/ );
	assert.equal( rest.length, 0 );
	assert.equal( hoverMotion( ctx( { ...moved, block: 'sgs/container' } ) )[ 0 ].status, 'op' );
} );

test( 'a still part of a lifting block switches nothing off', () => {
	assert.deepEqual( hoverMotion( ctx( { target: { ...target, shared: true }, draft: hov( 'none' ), live: hov( lifted ) } ) ), [] );
} );

const slid = { id: 'TR-2', status: 'active', mechanism: 'css-transition', trigger: { type: 'hover' }, element: { dc: 'Root', template_tpl_id: '9' }, properties: [ { property: 'transform', from: null, to: 'translateX(4px)', duration_ms: 200, delay_ms: 0, easing: 'ease' } ] };
const slide = { recordsIndex: new Map( [ [ 'Root/9', [ slid ] ] ] ), draft: hov( 'matrix(1, 0, 0, 1, 4, 0)' ), live: hov( 'none' ) };
const holding = ( name, values ) => ( { sgsMotion: { v: 1, elements: { [ name ]: { hover: { state: { values } } } } } } );

test( 'MUST FAIL: a movement the list\'s own link already makes is not written again on the list', () => {
	const [ item ] = hoverMotion( ctx( { ...slide, block: 'sgs/icon-list', saved: holding( 'item-link', { translateX: 4, duration: 150 } ) } ) );
	assert.equal( item.status, 'equal', JSON.stringify( item ) );
	assert.equal( item.writes, undefined );
} );

test( 'a part that moves another way, and a part with timing alone, leave the block\'s own hover to be written', () => {
	for ( const values of [ { translateX: 8 }, { scale: 1.05 }, { duration: 150 } ] ) {
		const [ item ] = hoverMotion( ctx( { ...slide, block: 'sgs/icon-list', saved: holding( 'item-link', values ) } ) );
		assert.equal( item.status, 'op', JSON.stringify( [ values, item ] ) );
	}
} );
