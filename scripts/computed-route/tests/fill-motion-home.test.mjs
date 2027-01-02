// lib/fill-motion-home.mjs::homeTargets: the one target that holds a draft element several of a node's targets resolve to.
// Run: node tools/run-tests.mjs tests/fill-motion-home.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { homeTargets, splitRowMove } from '../lib/fill-motion-home.mjs';

const keyOf = ( t ) => t.finder?.tpl ?? null;
const t = ( id, slot, tpl ) => ( { id, slot, finder: { tpl } } );

test( 'a root and a part on one draft element: the root owns it', () => {
	const owners = homeTargets( [ t( 'a', '', 'X#0' ), t( 'b', '.sgs-nav-drawer__body', 'X#0' ) ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'a' );
} );

test( 'a root and nested repeated copies on one element: the innermost copy owns it', () => {
	const row = '.l > .l__item:nth-of-type(1)';
	const owners = homeTargets( [ t( 'r', '', 'X#0' ), t( 'i', row, 'X#0' ), t( 'k', `${ row } > .l__link`, 'X#0' ) ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'k' );
} );

test( 'a copy with a one-step slot loses to a deeper one whichever order they come in', () => {
	const row = '.l > .l__item:nth-of-type(2)';
	const owners = homeTargets( [ t( 'k', `${ row } > .l__link:nth-of-type(1)`, 'X#0' ), t( 'i', row, 'X#0' ) ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'k' );
} );

test( 'targets on different elements, and one target alone on its element, have no owner entry', () => {
	assert.equal( homeTargets( [ t( 'a', '', 'X#0' ), t( 'b', '.p', 'Y#0' ) ], keyOf ).size, 0 );
} );

test( 'two parts on one element and no root, none a repeated copy: no owner is named', () => {
	assert.equal( homeTargets( [ t( 'a', '.p', 'X#0' ), t( 'b', '.q', 'X#0' ) ], keyOf ).size, 0 );
} );

test( 'MUST FAIL before shared holders: a part read at another part\'s element for its layout alone leaves the motion to that part', () => {
	const owners = homeTargets( [ t( 'b', '.n__burger', 'X#0' ), { ...t( 'i', '.n__burger > .n__icon', 'X#0' ), sharedWith: '.n__burger' } ], keyOf );
	assert.equal( owners.get( 'X#0' ), 'b' );
	assert.equal( homeTargets( [ t( 'i', '.n__burger > .n__icon', 'X#0' ), { ...t( 'b', '.n__burger', 'X#0' ) }, { ...t( 'j', '.n__burger > .n__other', 'X#0' ), sharedWith: '.n__burger' } ], keyOf ).get( 'X#0' ), 'b', 'whichever order they come in' );
} );

test( 'motionWrites: a part that shares the root\'s element takes no layer of its own', () => {
	const db = openDb();
	const finder = { tpl: 'Root/108#0' };
	const BODY = '.sgs-nav-drawer__body';
	const node = { index: 0, name: 'sgs/nav-drawer', targets: [ { id: '0:', slot: '', finder }, { id: `0:${ BODY }`, slot: BODY, finder } ] };
	const slide = { id: 'A-36', mechanism: 'waapi', status: 'active', element: { dc: 'Root', template_tpl_id: '108' }, trigger: { type: 'state', detail: 'open false → true' }, iterations: 1, direction: 'normal', duration_ms: 560, delay_ms: 0, easing: 'ease', fill: 'both',
		properties: [ { property: 'transform', from: 'translateX(100%)', to: 'none' } ] };
	const flat = [ { name: 'sgs/nav-drawer', attributes: {}, ref: 'r0' } ];
	const out = motionWrites( { nodes: [ node ], flat, refOf: ( x ) => x.ref, records: [ slide ], sampled: {}, loops: {}, mdb: motionDb( db ), schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, db } );
	assert.deepEqual( Object.keys( flat[ 0 ].attributes.sgsMotion?.elements ?? {} ), [ 'root' ] );
	assert.ok( ! out.unmapped.some( ( u ) => 'A-36' === u.value && /body/.test( u.slot ) ), 'the body target raises no row for the record the root holds' );
} );

// A footer link list as the proposer and the reader wrote it: a row per link, the row and its link reading one draft <a>.
const LINK = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__text > .sgs-icon-list__item-link';
const ROW = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1)';
const A_TAG = { tpl: 'Root>SiteFooter@250#0/30#0' };
const PRESS_RIGHT = { id: 'TR-051', name: 'Transition on <a> SiteFooter:30', mechanism: 'css-transition', status: 'active', element: { dc: 'SiteFooter', template_tpl_id: '30' }, trigger: { type: 'hover', detail: 'style-hover rule on the same element (!important)' },
	properties: [ { property: 'transform', from: null, to: 'translateX(4px)' } ], duration_ms: 200, delay_ms: 0, easing: 'ease', iterations: 1, direction: null, fill: null };
const linkList = ( { items = [ { text: 'All Zookies', url: '/shop/' }, { text: 'Gifts', url: '/gifts/' } ], row = A_TAG, record = PRESS_RIGHT } = {} ) => {
	const targets = [ [ '', { tpl: 'Root>SiteFooter@250#0/29#0' } ], [ LINK, A_TAG ], [ ROW, row ] ].map( ( [ slot, finder ] ) => ( { id: `0:${ slot }`, slot, finder } ) );
	const flat = [ { name: 'sgs/icon-list', attributes: { items }, ref: 'r0' } ];
	const db = openDb();
	motionWrites( { nodes: [ { index: 0, name: 'sgs/icon-list', targets } ], flat, refOf: ( x ) => x.ref, records: [ record ], mdb: motionDb( db ), schema: loadMotionSchema(), rawSnapshot: { settings: { custom: {} } }, db } );
	return flat[ 0 ].attributes.sgsMotion?.elements ?? {};
};

test( 'a hover move of a link that is the whole row is saved on the row', () => {
	const elements = linkList();
	assert.deepEqual( Object.keys( elements ), [ 'item' ] );
	assert.equal( elements.item.hover.state.values.translateX, 4 );
	assert.ok( elements.item.hover.state.values.duration, 'the move keeps its timing' );
} );

test( 'a link that does not fill its row, and a list with an unlinked row, keep the move on the link', () => {
	assert.deepEqual( Object.keys( linkList( { row: { tpl: 'Root>SiteFooter@250#0/29#0/0#0' } } ) ), [ 'item-link' ] );
	assert.deepEqual( Object.keys( linkList( { items: [ { text: 'All Zookies', url: '/shop/' }, { text: 'Since 2019', url: '' } ] } ) ), [ 'item-link' ] );
} );

test( 'a link list nobody built: an upward move in one tier goes to the row, what the hover paints stays on the link', () => {
	const [ row, link ] = splitRowMove( { state: { values: { translateY: -2, duration: 'token:duration.fast', paintDuration: 300 }, devices: { tablet: { translateY: -1 } } } } );
	assert.deepEqual( row, { state: { values: { translateY: -2, duration: 'token:duration.fast' }, devices: { tablet: { translateY: -1 } } } } );
	assert.deepEqual( link, { state: { values: { paintDuration: 300 } } } );
} );

test( 'a hover that only repaints the link is left where it is', () => {
	const hover = { state: { values: { paintDuration: 300 } } };
	assert.deepEqual( splitRowMove( hover ), [ null, hover ] );
} );
