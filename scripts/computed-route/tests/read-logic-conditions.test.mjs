// Spec 48 FR-48-7, lib/read-logic-conditions.mjs: the meaning of a negated condition, the gaps the width reader reports, and
// the state keys the logic derives from the width. Each MUST FAIL test names the code whose removal turns it red
// (tests/fixtures/read-logic-conditions/mutations.json holds the mutations, tools/mutate.mjs runs them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { negate, widthConditions } from '../lib/read-logic-conditions.mjs';

const source = ( logic ) => ( { logic, logicLine: 1, component: 'Page', file: 'Page.dc.html', stamped: { elements: [] } } );

test( 'MUST FAIL (negate): a breakpoint token flips `is` and keeps the width condition that gives it', () => {
	const bp = { bp: 'm', is: true, when: { w: '<', n: 768 } };
	assert.deepEqual( negate( bp ), { bp: 'm', is: false, when: { w: '<', n: 768 } } );
	assert.deepEqual( negate( negate( bp ) ), bp, 'two negations give the token back' );
	assert.deepEqual( negate( { w: '>=', n: 1260 } ), { w: '<', n: 1260 } );
} );

test( 'MUST FAIL (negate): a complete all/any takes De Morgan, a partial one is not inverted', () => {
	const a = { w: '<', n: 768 };
	const b = { w: '>=', n: 320 };
	assert.deepEqual( negate( { all: [ a, b ] } ), { any: [ { w: '>=', n: 768 }, { w: '<', n: 320 } ] } );
	assert.deepEqual( negate( { any: [ a, b ] } ), { all: [ { w: '>=', n: 768 }, { w: '<', n: 320 } ] } );
	const partial = { all: [ a ], partial: true };
	assert.deepEqual( negate( partial ), { not: partial, partial: true }, 'the unread term has no inverse, so the result is partial and not De Morgan' );
} );

test( 'MUST FAIL (gaps): a width the reader cannot follow comes back as a gap row', () => {
	const got = widthConditions( { source: source( 'class A { state = { x: window.foo.bar.innerWidth > 3 ? 1 : 2 }; }' ), scIfs: [] } );
	assert.ok( got.gaps.some( ( g ) => 'breakpoint' === g.construct && /state\.x is written from a width read/.test( g.error ) ), JSON.stringify( got.gaps ) );
} );

test( 'MUST FAIL (state keys): the logic\'s state keys come back, and those derived from the width, whatever they are called', () => {
	const logic = `class A {
		state = { vp: this.band(), open: false, raw: window.innerWidth };
		band() { return window.innerWidth < 900 ? 'narrow' : 'wide'; }
	}`;
	const got = widthConditions( { source: source( logic ), scIfs: [] } );
	assert.deepEqual( [ ...got.state.keys ].sort(), [ 'open', 'raw', 'vp' ] );
	assert.deepEqual( [ ...got.state.widthKeys ].sort(), [ 'raw', 'vp' ] );
} );

// One draft logic whose layout answers stand together in one object, and the sc-ifs that read it.
const LAYOUT = `class A {
	state = { w: window.innerWidth, open: false };
	layout() { const m = this.state.w < 768; return { pin: ! m, ...( { spread: m } ) }; }
	get lookup() { const key = this.pick(); return { [ key ]: true }; }
	renderVals() {
		const m = this.state.w < 768, box = { wide: ! m };
		return {
			plain: ! m,
			inside: box.wide && this.state.w < 1024,
			L: { labels: ! m, noLabels: m, both: ! m && this.state.w < 1024, open: this.state.open, word: 'x' },
			R: this.layout(),
			K: this.lookup,
			items: [ { on: true } ],
		};
	}
}`;
const read = ( ...names ) => {
	const got = widthConditions( { source: source( LAYOUT ), scIfs: names.map( ( n, i ) => ( { key: `Page/${ i }`, n: i, value: `{{ ${ n } }}` } ) ) } );
	return { widths: names.map( ( n, i ) => got.conditions[ `Page/${ i }` ].width ), gaps: got.gaps.map( ( g ) => g.draftId ) };
};

test( 'MUST FAIL (members): a condition written as a member of an object the draft computes reads as the same condition under a plain name', () => {
	const at = { w: '>=', n: 768 };
	const got = read( 'plain', 'L.labels', 'L.noLabels', '!L.noLabels', 'L.both', 'R.pin', 'R.spread', 'inside' );
	assert.deepEqual( got.widths, [ at, at, { w: '<', n: 768 }, at, { all: [ at, { w: '<', n: 1024 } ] }, at, { w: '<', n: 768 }, { all: [ at, { w: '<', n: 1024 } ] } ] );
	assert.deepEqual( got.gaps, [] );
} );

test( 'MUST FAIL (members): a member that cannot be found is a gap; one that reads no width, or belongs to an sc-for item, is none', () => {
	const got = read( 'L.gone', 'K.big', 'L.open', 'L.word', 'item.on', 'L.labels.deeper' );
	assert.deepEqual( got.widths, [ null, null, null, null, null, null ] );
	assert.deepEqual( got.gaps, [ 'Page/0', 'Page/1', 'Page/5' ] );
} );
