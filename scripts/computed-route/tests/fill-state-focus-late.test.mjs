// A hover look a pass after the state pass writes (the width ladder) keeps the resting look on keyboard focus where the draft does
// (lib/fill-state-focus.mjs::lateFocusRests, Spec 48 FR-48-81). Real framework DB: sgs/icon carries the sgsFocusRests switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { commit } from '../lib/fill-regap.mjs';
import { lateFocusRests } from '../lib/fill-state-focus.mjs';

const db = openDb();
const WIDTHS = [ 375, 768, 1440 ];
const perWidth = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
const REF = 'cr-ref-header-8';
const rec = ( name = 'sgs/icon' ) => ( { index: 0, name, targets: [ { id: 't', slot: '' } ] } );
const hoverLook = { states: [ 'hover' ], declared: { 'background-color': 'rgb(249, 213, 211)' }, rendered: { 'background-color': 'rgb(249, 213, 211)' } };
const focusLook = { states: [ 'focus' ], declared: { 'background-color': 'rgb(249, 213, 211)' }, rendered: { 'background-color': 'rgb(249, 213, 211)' } };
const readsOf = ( looks, snap = { tag: 'a', href: '/sign-in/', styles: {} } ) => ( { states: perWidth( { looks: { t: looks } } ), widths: perWidth( { t: snap } ) } );

// What the width ladder does with a hover row the state pass left open: commit() writes the setting.
const ladderWrite = ( state, name = 'sgs/icon' ) => {
	const node = { name, attributes: { className: REF } };
	const out = { writes: [] };
	commit( out, { rec: rec( name ), node, row: { node: REF, slot: '', state }, prop: 'background-color', res: { writes: [ { attr: 'backgroundColourHover', value: 'mm-pink-soft' } ], included: { 1440: 'x' } }, how: 'width-ladder' } );
	return { node, writes: out.writes };
};
const late = ( { writes, node, name = 'sgs/icon', looks = [ hoverLook ], snap, settled = [], painted = new Map() } ) => lateFocusRests( { calFor: null, writes, nodes: [ rec( name ) ], flat: [ node ], refOf: ( n ) => n.attributes.className, reads: readsOf( looks, snap ), snapOf: () => snap ?? { tag: 'a', href: '/sign-in/' }, settled, painted, db } );

test( 'MUST FAIL: the width ladder records the row\'s state on the write it makes, and none on a resting row', () => {
	assert.equal( ladderWrite( 'hover' ).writes[ 0 ].state, 'hover' );
	assert.equal( 'state' in ladderWrite( null ).writes[ 0 ], false );
} );

test( 'MUST FAIL: a hover background the width ladder wrote on a link keeps the resting look on keyboard focus (sgsFocusRests true)', () => {
	const { node, writes } = ladderWrite( 'hover' );
	const r = late( { writes, node } );
	assert.deepEqual( r.writes.map( ( w ) => [ w.node, w.attr, w.after, w.state, w.how ] ), [ [ REF, 'sgsFocusRests', true, 'focus', 'fill-state-focus-rests' ] ] );
	assert.equal( node.attributes.sgsFocusRests, true );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'negative controls: no write where the draft has its own focus look, the node is settled, the write is not a hover setting or the element never takes focus', () => {
	const a = ladderWrite( 'hover' );
	assert.deepEqual( late( { ...a, looks: [ hoverLook, focusLook ] } ).writes, [], 'a draft focus look of the property' );
	const b = ladderWrite( 'hover' );
	assert.deepEqual( late( { ...b, settled: [ REF ] } ).writes, [], 'the state pass settled this node' );
	const c = ladderWrite( null );
	assert.deepEqual( late( c ).writes, [], 'a resting write' );
	const d = ladderWrite( 'hover' );
	d.writes[ 0 ].how = 'width-gate';
	assert.deepEqual( late( d ).writes, [], 'a scoped @media rule paints :hover only' );
	const e = ladderWrite( 'hover' );
	assert.deepEqual( late( { ...e, snap: { tag: 'div', styles: {} } } ).writes, [], 'an element that takes no ring' );
} );

test( 'a node whose focus look the default hover-on-focus paints is raised, not switched off; a block with no switch is raised', () => {
	const a = ladderWrite( 'hover' );
	const painted = late( { ...a, painted: new Map( [ [ REF, [ 'color' ] ] ] ) } );
	assert.deepEqual( painted.writes, [] );
	assert.match( painted.unmapped[ 0 ].reason, /would also cancel the draft's focus look/ );
	const b = ladderWrite( 'hover', 'sgs/no-such-block' );
	const none = late( { ...b, name: 'sgs/no-such-block' } );
	assert.deepEqual( none.writes, [] );
	assert.match( none.unmapped[ 0 ].reason, /has no sgsFocusRests setting/ );
} );

test( 'fill.mjs runs the late pass after the width ladder, the dimension pass and the part margin pass', () => {
	const src = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	const at = ( s ) => src.indexOf( s );
	assert.ok( at( 'lateFocusRests( {' ) > at( 'widthLadderWrites( {' ) && at( 'lateFocusRests( {' ) > at( 'partMarginWrites( {' ) );
	assert.match( src, /lateFocusRests\( \{ writes: \[ \.\.\.holds\.writes, \.\.\.ladder\.writes, \.\.\.dims\.writes, \.\.\.partMargins\.writes \]/ );
	assert.match( src, /settled: states\.focusSettled, painted: states\.focusPainted/, 'the nodes and focus looks the state pass settled reach the late pass' );
} );
