// A statement the draft makes for one device only (a fixed size on phones, a share of the screen from the desktop tier up).
import test from 'node:test';
import assert from 'node:assert/strict';
import { declaredFluidTiers } from '../lib/fill-resolve-element.mjs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { openDb } from '../lib/db.mjs';
import { stepRungWrites } from '../lib/fill-step-rungs.mjs';
import { SWEEP_WIDTHS } from '../lib/fill-values.mjs';

const DB = openDb();

const YEAR = 'clamp(96px,10vw,160px)';
const year = ( w ) => ( w < 1024 ? 88 : Math.min( 160, Math.max( 96, w / 10 ) ) );
const draft = ( px ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, `${ px( w ) }px` ] ) );
function reads( { size = year, statement = ( w ) => ( w < 1024 ? '88px' : YEAR ), width = null } = {} ) {
	const styles = ( w ) => ( { 'font-size': `${ size( w ) }px`, ...( width ? { 'max-width': `${ 15 * size( w ) * 0.6 }px` } : {} ) } );
	const at = ( make ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t: make( w ) } ] ) );
	return {
		widths: at( ( w ) => ( { styles: styles( w ) } ) ),
		declared: at( ( w ) => ( { 'font-size': statement( w ), ...( width ? { 'max-width': width } : {} ) } ) ),
		sweep: { t: { 'font-size': SWEEP_WIDTHS.map( ( w ) => ( { width: w, value: styles( w )[ 'font-size' ] } ) ) } },
	};
}
const ask = ( r, prop = 'font-size', px = year ) => declaredFluidTiers( { reads: r }, { id: 't' }, prop, draft( px ) );

test( 'the desktop statement is kept where it draws the rendered size across the tier, and the fixed devices keep px', () => {
	assert.deepEqual( ask( reads() ), { desktop: YEAR } );
} );

test( 'a statement that does not draw the rendered size at a tier width is not kept', () => {
	// The draft switches at 1200, so 1024 shows the phone size while 1440 states the clamp.
	const size = ( w ) => ( w < 1200 ? 88 : w / 10 );
	assert.equal( ask( reads( { size, statement: ( w ) => ( w < 1200 ? '88px' : YEAR ) } ), 'font-size', size ), null );
} );

test( 'one statement at every width is left to the whole-value path', () => {
	const size = ( w ) => Math.min( 160, Math.max( 96, w / 10 ) );
	assert.equal( ask( reads( { size, statement: () => YEAR } ), 'font-size', size ), null );
} );

test( 'a width in the text\'s own units is kept on the devices whose size is kept fluid', () => {
	assert.deepEqual( ask( reads( { width: '15ch' } ), 'max-width', ( w ) => 9 * year( w ) ), { desktop: '15ch' } );
	// Every size fixed: the width stays in px.
	const fixed = () => 40;
	assert.equal( ask( reads( { size: fixed, statement: () => '40px', width: '15ch' } ), 'max-width', fixed ), null );
} );

const ladder = ( after, r = reads() ) => {
	const flat = [ { name: 'sgs/heading', ref: 'n0', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/heading', children: [], targets: [ { id: 't', slot: '' } ] } ];
	r.sweep = { t: r.sweep.t };
	for ( const w of [ 375, 768, 1440 ] ) {
		r.widths[ w ].t.rect = { w: 1, h: 1 };
	}
	const writes = [ { node: 'n0', slot: '', prop: 'font-size', how: 'declared-device', attr: 'fontSize', after } ];
	return stepRungWrites( { db: DB, nodes, flat, refOf: ( n ) => n.ref, reads: r, writes, scope: 'x', entries: [], date: '2026-12-28' } ).writes.map( ( w ) => JSON.stringify( w.after ) ).join( ' ' );
};

// A title whose share of the screen sits on its floor up to 1100px: a flat stretch the ladder would otherwise hold in px.
const TITLE = 'clamp(22px,2vw,28px)';
const title = ( w ) => ( w < 1024 ? 21 : Math.min( 28, Math.max( 22, w / 50 ) ) );
const titled = () => reads( { size: title, statement: ( w ) => ( w < 1024 ? '21px' : TITLE ) } );

test( 'the step ladder writes no px over a device held as its own statement', () => {
	assert.equal( ladder( { mobile: 21, tablet: 21, desktop: TITLE }, titled() ), '' );
} );

test( 'the step ladder still covers the same sweep where the desktop holds px', () => {
	assert.match( ladder( { mobile: 21, tablet: 21, desktop: 28 }, titled() ), /font-size: 22px/ );
} );

const db = openDb();
const sizes = ( w ) => `${ year( w ) }px`;
const fill = ( declaredTiers ) => resolveProperty( {
	node: { name: 'sgs/heading', attributes: {} }, block: 'sgs/heading', prop: 'font-size', draft: { 375: sizes( 375 ), 768: sizes( 768 ), 1440: sizes( 1440 ) },
	baseline: () => undefined, slots: [ '' ], calibration: { settings: { fontSize: { slot: '', forms: [ 'clamp' ] } } }, db, snapshot: {}, log: [], declaredTiers,
} );

test( 'the setting holds the statement on its device and px on the others', () => {
	const r = fill( { desktop: YEAR } );
	assert.equal( r.how, 'declared-device' );
	assert.deepEqual( r.writes.find( ( w ) => 'fontSize' === w.attr ).value, { desktop: YEAR, tablet: 88, mobile: 88 } );
	assert.equal( fill( null ).how, 'tiers' );
} );
