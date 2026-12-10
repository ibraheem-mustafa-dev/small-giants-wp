// Spec 48 FR-48-25 / FR-48-34 (EC-013): three ways a draft's code hands a state key to an sc-if that conditionKeys read as no key
// at all, so a drawer's mounted content was never a state of its surface: a `const S = this.state` alias read as `S.key`, a
// render function that returns `Object.assign( base, { key: value } )`, and a toggle written as `! s.key` (a boolean by
// construction). On hand-built sources (no browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionKeys } from '../lib/intake-defects-keys.mjs';

const source = ( body, state = 'menuOpen: false, tab: 0' ) => ( { component: 'App', file: 'App.dc.html', logic: `class Component extends DCComponent {
state = { ${ state } };
${ body }
}`, logicLine: 1, logicColumn: 0 } );
const keys = ( src, value = '{{ menuOpen }}' ) => conditionKeys( src, value );
const TOGGLE = `toggle() { this.setState( s => ( { menuOpen: ! s.menuOpen } ) ); }`;

test( 'MUST FAIL: a key read through a `const S = this.state` alias is a state key, forced true', () => {
	const k = keys( source( `${ TOGGLE }\nrenderVals() { const S = this.state; return { menuOpen: S.menuOpen }; }` ) );
	assert.deepEqual( [ ...k.keys ], [ [ 'menuOpen', [ true ] ] ] );
	assert.deepEqual( k.props, [] );
} );

test( 'MUST FAIL: a render function that returns Object.assign( base, { ... } ) holds the keys of the literal', () => {
	const k = keys( source( `${ TOGGLE }\nrenderVals() { const base = {}; return Object.assign( base, { menuOpen: this.state.menuOpen } ); }` ) );
	assert.deepEqual( [ ...k.keys ], [ [ 'menuOpen', [ true ] ] ] );
	assert.deepEqual( k.props, [], 'the key is no prop' );
} );

test( 'MUST FAIL: a toggle written as ! s.key is a boolean, so the key is forced true and false', () => {
	const k = keys( source( `${ TOGGLE }\nrenderVals() { return { menuOpen: this.state.menuOpen }; }` ) );
	assert.deepEqual( k.gaps, [] );
	assert.deepEqual( [ ...k.keys ], [ [ 'menuOpen', [ true ] ] ] );
	const off = keys( source( `${ TOGGLE }\nrenderVals() { return { menuOpen: this.state.menuOpen }; }` ), '{{ !menuOpen }}' );
	assert.deepEqual( [ ...off.keys ], [ [ 'menuOpen', [ false ] ] ] );
} );

test( 'negative controls: a counter written from itself still has no type-safe value, an alias of props is no state key, an Object.assign with no literal holds nothing', () => {
	const counter = keys( source( `bump() { this.setState( s => ( { tab: s.tab + 1 } ) ); }\nrenderVals() { return { tab: this.state.tab }; }` ), '{{ tab }}' );
	assert.equal( counter.keys.size, 0 );
	assert.equal( counter.gaps.length, 1, 'a non-literal, non-negation write leaves the key unforceable' );
	const minus = keys( source( `flip() { this.setState( s => ( { menuOpen: -s.menuOpen } ) ); }\nrenderVals() { return { menuOpen: this.state.menuOpen }; }` ) );
	assert.equal( minus.keys.size, 0 );
	assert.equal( minus.gaps.length, 1, 'a unary minus is no boolean write: only ! is' );
	const alias = keys( source( `renderVals() { const P = this.props; return { menuOpen: P.menuOpen }; }` ) );
	assert.equal( alias.keys.size, 0 );
	assert.equal( alias.gaps.length, 1, 'a read through the props alias is no state key' );
	const none = keys( source( `renderVals() { return Object.assign( {}, this.props ); }` ) );
	assert.equal( none.keys.size, 0 );
	assert.deepEqual( none.props, [ 'menuOpen' ] );
	const direct = keys( source( `show() { this.setState( { menuOpen: true } ); }\nrenderVals() { return { menuOpen: this.state.menuOpen }; }` ) );
	assert.deepEqual( [ ...direct.keys ], [ [ 'menuOpen', [ true ] ] ], 'a plain returned literal is unchanged' );
} );
