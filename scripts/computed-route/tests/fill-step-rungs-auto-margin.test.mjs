// EC-248 (register G9): a margin the draft leaves `auto` (the phone card pinned to the foot of the nav drawer) is written `auto` and the
// browser resolves it at every width as the draft's own rule does, so the px the draft's sweep reads between the tier widths (118px at 351px,
// 169px at 767px) are that rule's result. A step-ladder rung for them (lib/fill-step-rungs.mjs) wrote `margin-top: 118px` media rules that
// overrode the `auto` below 768px. A margin held at an fixed px keeps its rung. Same fixture as tests/fill-step-rungs-fluid-values.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepRungWrites, holdsAuto } from '../lib/fill-step-rungs.mjs';
import { openDb } from '../lib/db.mjs';

const DB = openDb();

const SLOT = '';
const widthsOf = Array.from( { length: 101 }, ( _, i ) => 320 + i * 16 );
// The draft's margin-top: 118px up to 351px, 169px to 767px, 169px above (the tier reads 81, 169, 169).
const sweep = widthsOf.map( ( width ) => ( { width, value: width < 352 ? '118px' : width < 768 ? '169px' : '240px' } ) );
const tiers = { 375: '169px', 768: '240px', 1440: '240px' };

const run = ( { after } ) => {
	const flat = [ { name: 'sgs/container', ref: 'n0', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/container', children: [], targets: [ { id: '0:', slot: SLOT } ] } ];
	const at = ( v ) => ( { '0:': { styles: { 'margin-top': v }, rect: { w: 1, h: 1 } } } );
	const reads = { sweep: { '0:': { 'margin-top': sweep } }, widths: Object.fromEntries( Object.entries( tiers ).map( ( [ w, v ] ) => [ w, at( v ) ] ) ) };
	return { flat, ...stepRungWrites( { db: DB, nodes, flat, refOf: ( n ) => n.ref, reads, writes: [ { node: 'n0', slot: SLOT, prop: 'margin-top', attr: 'margin', how: 'tiers', after } ], scope: 'drawer', entries: [], date: '2026-12-18' } ) };
};
const rung = ( r ) => r.flat[ 0 ].attributes.sgsCustomCss;

test( 'MUST FAIL before the fix: a margin-top written auto gets no step-ladder rung', () => {
	const r = run( { after: { desktop: { top: 'auto' } } } );
	assert.equal( rung( r ), undefined, `a rung was written: ${ rung( r ) }` );
	assert.equal( r.writes.length, 0 );
} );

test( 'MUST FAIL before the fix: the margin-top write is judged by its own side when other sides were written beside it', () => {
	const r = run( { after: { desktop: { top: 'auto', bottom: '12px' } } } );
	assert.equal( rung( r ), undefined, `a rung was written: ${ rung( r ) }` );
} );

test( 'control: a margin-top held at a fixed length keeps its rung', () => {
	const r = run( { after: { desktop: { top: '240px' }, mobile: { top: '169px' } } } );
	assert.ok( rung( r ), 'a rung is written' );
} );

test( 'holdsAuto: only a value that is auto at every device and side counts', () => {
	assert.equal( holdsAuto( { desktop: { top: 'auto' } }, 'margin-top' ), true );
	assert.equal( holdsAuto( { desktop: { top: 'auto' }, mobile: { top: '10px' } }, 'margin-top' ), false );
	assert.equal( holdsAuto( { desktop: { left: 'auto', right: 'auto' } }, '' ), true );
	assert.equal( holdsAuto( { desktop: { left: 'auto', right: '4px' } }, '' ), false );
	assert.equal( holdsAuto( undefined, 'margin-top' ), false );
} );
