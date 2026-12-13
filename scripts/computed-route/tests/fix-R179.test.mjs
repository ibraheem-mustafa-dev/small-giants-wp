// R179: a drawer's open state spelled through local aliases (`const p = this._prev || {}, s = this.state; if (s.nav && !p.nav) this.navIn()`,
// Mama's SiteHeader.dc.html componentDidUpdate) gives the record the state key nav and the rising-edge detail "nav false → true".
import test from 'node:test';
import assert from 'node:assert/strict';
import { codeModel, triggerOf } from '../lib/intake-inventory-code.mjs';
import { isOpenRecord } from '../lib/apply-drawer-core.mjs';

const model = ( logic ) => codeModel( { sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic, logicLine: 1, logicColumn: 0, scripts: [], stamped: { elements: [] } } ], rows: [] } );
const LOGIC = `class Component extends DCComponent {
  componentDidUpdate() {
    const p = this._prev || {}, s = this.state;
    if (p.nav !== s.nav || p.basket !== s.basket) document.body.style.overflow = (s.nav || s.basket) ? 'hidden' : '';
    if (s.nav && !p.nav) this.navIn();
    this._prev = { nav: s.nav, basket: s.basket };
  }
  navIn() {
    const n = this.navRef.current; if (!n) return;
    n.querySelectorAll('[data-dstagger]').forEach((x, index) => x.animate([{ opacity: 0, translate: '-18px 0' }, { opacity: 1, translate: '0 0' }], { duration: 420, delay: 80 + Math.min(index, 10) * 35, fill: 'backwards' }));
  }
}`;

test( 'the alias spelling s.nav && !p.nav gives the state key nav and a rising-edge detail', () => {
	const m = model( LOGIC );
	const call = m.progs.get( 'App' ).nodes.find( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
	const t = triggerOf( m, 'App', call );
	assert.deepEqual( t.state_keys, [ 'nav' ], `state_keys ${ JSON.stringify( t.state_keys ) }, detail "${ t.detail }"` );
	assert.match( t.detail, /nav false → true/, t.detail );
} );

test( 'the record the intake writes for the navIn entrance is an open record', () => {
	const m = model( LOGIC );
	const call = m.progs.get( 'App' ).nodes.find( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
	const t = triggerOf( m, 'App', call );
	const rec = { status: 'active', mechanism: 'waapi', iterations: 1, trigger: t };
	assert.equal( isOpenRecord( rec, new Set() ), true, `not an open record: ${ JSON.stringify( t ) }` );
} );

const first = ( logic ) => {
	const m = model( logic );
	const call = m.progs.get( 'App' ).nodes.find( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
	return triggerOf( m, 'App', call );
};
const wrap = ( cond ) => `class Component extends DCComponent {
  componentDidUpdate( prevState ) {
    const p = this._prev || {}, s = this.state, q = this.props;
    if ( ${ cond } ) this.go();
  }
  go() { this.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); }
}`;

test( 'negative control: the key spelled straight through this.state and prevState still resolves, and is a rising edge', () => {
	const t = first( wrap( 'this.state.nav && !prevState.nav' ) );
	assert.deepEqual( t.state_keys, [ 'nav' ] );
	assert.match( t.detail, /nav false → true/ );
} );

test( 'negative control: a plain test on an alias names the key but is no rising edge', () => {
	const t = first( wrap( 's.nav || s.basket' ) );
	assert.deepEqual( t.state_keys.sort(), [ 'basket', 'nav' ] );
	assert.doesNotMatch( t.detail, /false → true/ );
	assert.match( t.detail, /nav, basket changes|basket, nav changes/ );
} );

test( 'negative control: the falling edge and a read of the props alias are not an opening', () => {
	const fall = first( wrap( '!s.nav && p.nav' ) );
	assert.doesNotMatch( fall.detail, /false → true/ );
	const props = first( wrap( 'q.nav && !q.old' ) );
	assert.deepEqual( props.state_keys, [] );
	assert.doesNotMatch( props.detail, /false → true/ );
} );

test( 'a rising edge on one key does not name the keys the same method tests elsewhere', () => {
	const t = first( wrap( 's.nav && !p.nav && s.basket' ) );
	assert.match( t.detail, /nav false → true/ );
	assert.doesNotMatch( t.detail, /basket false → true/ );
} );

test( 'negative control: a test that reads only the previous state still names its key', () => {
	assert.deepEqual( first( wrap( 'prevState.nav' ) ).state_keys, [ 'nav' ] );
	assert.deepEqual( first( wrap( 'p.basket' ) ).state_keys, [ 'basket' ] );
} );
