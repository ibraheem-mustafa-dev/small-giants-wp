// R189 (IN-043, D8-a): the Indus button arrow rests at `transform: var(--tt, rotate(-90deg))`, a custom property the button's hover sets.
// restRotateWrites hands the row to the hover-variable read (rest-turn-hover-driven) and writes no restRotate, and the hover-variable
// read writes only the hover pose, so nothing claims the resting turn and the arrow points right, not up. The variable's fallback is the
// target's rest turn: restRotate -90 on the icon part, and the transform row settled.
// (The older MUST FAIL case in fill-rest-rotate-static.test.mjs that asserts `doc === undefined` documents today's behaviour and is
// replaced by this when the fix is built.) Run: node tools/run-tests.mjs tests/fix-R189.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { templateRecords, inlineValue } from '../lib/intake-inventory-tpl.mjs';
import { restRotateWrites, fallbackTurn } from '../lib/fill-rest-rotate.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb() );
const W3 = ( v ) => ( { 375: v, 768: v, 1440: v } );
const ICON = '.sgs-button__icon';
const targets = [ { id: 't', slot: '', finder: { tpl: 'Root/40#0' } }, { id: 't2', slot: ICON, finder: { tpl: 'Root/44#0' } } ];
const reads = { widths: {}, declaredWritten: W3( { t2: { transform: 'var(--tt,rotate(-90deg))' } } ), declared: W3( { t2: { transform: 'rotate(-90deg)' } } ) };
const row = { property: 'transform', value: 'matrix(0, -1, 1, 0, 0, 0)', node: 'n1', block: 'sgs/button', slot: ICON, state: null, reason: 'no-setting: sgs/button has no setting for transform' };

test( 'R189: a rest turn written as a custom property\'s fallback becomes the icon part\'s restRotate', () => {
	const node = { name: 'sgs/button', attributes: {} };
	const nodes = [ { index: 0, name: 'sgs/button', node: { draftRef: targets[ 0 ].finder }, targets } ];
	const out = restRotateWrites( { unmapped: [ row ], nodes, flat: [ node ], refOf: () => 'n1', mdb, reads, schema, inventory: null } );
	const values = node.attributes.sgsMotion?.elements?.icon?.hover?.state?.values;
	assert.equal( values?.restRotate, -90, `expected icon restRotate -90 from the variable's fallback, got ${ JSON.stringify( node.attributes.sgsMotion ) } (writes ${ out.writes.length }, notes: ${ out.notes.join( ' ' ).slice( 0, 160 ) })` );
} );

// The tint half: the ring's colour sits in the border shorthand (`border:1.5px solid var(--tb,...)`), the ground in `background:var(--tbg,...)`;
// the parent's style-hover sets both variables. Both must reach the record as hover values of border-color and background.
test( 'R189: a var() inside the border shorthand is read as the border-colour longhand, like the background\'s', () => {
	const census = {
		sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic: '', stamped: { elements: [
			{ n: '1', parent: null, tag: 'a', attrs: [ [ 'style', 'color:red' ], [ 'style-hover', '--tb:#D8CA50;--tbg:rgba(216,202,80,.12)' ] ], texts: [] },
			{ n: '2', parent: '1', tag: 'span', attrs: [ [ 'style', 'border:1.5px solid var(--tb,rgba(255,255,255,.3));background:var(--tbg,transparent);transition:border-color .3s ease, background .3s ease;' ] ], texts: [] },
		] } } ],
		rows: [ { id: 't@App:2', kind: 'transition', component: 'App', draftId: 'App:2', detail: { via: 'style', property: 'transition', value: 'border-color .3s ease, background .3s ease' } } ],
	};
	const records = [];
	const add = ( prefix, record ) => {
		records.push( { prefix, ...record } );
		return records[ records.length - 1 ];
	};
	add.map = () => {};
	templateRecords( census, add );
	const props = Object.fromEntries( records.filter( ( r ) => 'TR' === r.prefix ).flatMap( ( r ) => r.properties ).map( ( p ) => [ p.property, p ] ) );
	assert.equal( props.background?.to, 'rgba(216,202,80,.12)', 'control: the ground\'s variable is read today' );
	assert.equal( props[ 'border-color' ]?.to, '#D8CA50', `expected the ring's hover colour #D8CA50, got ${ JSON.stringify( props[ 'border-color' ] ) }` );
} );

const wrote = ( written ) => {
	const node = { name: 'sgs/button', attributes: {} };
	const nodes = [ { index: 0, name: 'sgs/button', node: { draftRef: targets[ 0 ].finder }, targets } ];
	restRotateWrites( { unmapped: [ row ], nodes, flat: [ node ], refOf: () => 'n1', mdb, reads: { widths: {}, declaredWritten: W3( { t2: { transform: written } } ), declared: W3( { t2: { transform: 'rotate(-90deg)' } } ) }, schema, inventory: null } );
	return node.attributes.sgsMotion?.elements?.icon?.hover?.state?.values?.restRotate;
};

test( 'negative control: a variable whose fallback is another turn, or has none, writes no rest turn', () => {
	assert.equal( wrote( 'var(--tt,rotate(-90deg))' ), -90 );
	assert.equal( wrote( 'var(--tt,rotate(-45deg))' ), undefined );
	assert.equal( wrote( 'var(--tt)' ), undefined );
	assert.equal( wrote( 'var(--tt,translateX(4px))' ), undefined );
	assert.equal( wrote( 'rotate(-90deg)' ), -90, 'a plain turn is written as before' );
} );

test( 'the fallback is read in turn, radian and degree units', () => {
	assert.equal( fallbackTurn( 'var(--a, rotate(0.25turn))' ), 90 );
	assert.equal( fallbackTurn( 'var(--a, rotate(-1.5708rad))' ), -90 );
	assert.equal( fallbackTurn( 'var(--a,rotate(180deg))' ), 180 );
	assert.equal( fallbackTurn( 'rotate(90deg)' ), null );
} );

test( 'inlineValue: a colour longhand the draft writes inside its shorthand is the shorthand\'s colour term; a longhand of its own wins; no colour term is none', () => {
	const m = ( o ) => new Map( Object.entries( o ) );
	assert.equal( inlineValue( m( { border: '1.5px solid var(--tb,rgba(255,255,255,.3))' } ), 'border-color' ), 'var(--tb,rgba(255,255,255,.3))' );
	assert.equal( inlineValue( m( { border: '2px solid #fff' } ), 'border-color' ), '#fff' );
	assert.equal( inlineValue( m( { border: '2px solid #fff', 'border-color': 'red' } ), 'border-color' ), 'red' );
	assert.equal( inlineValue( m( { outline: '2px solid var(--o,#000)' } ), 'outline-color' ), 'var(--o,#000)' );
	assert.equal( inlineValue( m( { border: '2px solid' } ), 'border-color' ), null );
	assert.equal( inlineValue( m( {} ), 'border-color' ), null );
	assert.equal( inlineValue( m( { border: '1px solid red' } ), 'color' ), null, 'a property with no shorthand mapping reads only its own value' );
} );
