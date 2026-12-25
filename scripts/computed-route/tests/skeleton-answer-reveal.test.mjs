// A closed panel's answer is linked to the element the draft printed when it was opened (the inventory's `revealed`), so Fill
// reads its look there: with no unit open at load no rendered panel names a draft element. Pure functions only.
// Mutation list: tests/skeleton-answer-reveal.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, build, run, find } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = `class Component {
	state = { faq: 0 };
	renderVals() {
		const S = this.state;
		return { faqs: [ [ 'When will it arrive?', 'In three days.' ], [ 'What is in them?', 'Oats and milk.' ] ].map( ( [ qq, a ], i ) => { const open = S.faq === i; return { q: qq, a, open, toggle: () => this.setState( { faq: open ? -1 : i } ) }; } ) };
	}
}`;
const page = ( shownIn ) => N( 'section', {}, [ N( 'div', { loop: { list: 'faqs', as: 'f', copies: 2 } }, [
	N( 'button', { click: 'f.toggle' }, [ N( 'span', { style: 'font-size:19px', words: ( c ) => [ 'When will it arrive?', 'What is in them?' ][ c ], text: 'f.q' } ) ] ),
	N( 'p', { ifOn: '{{ f.open }}', shownIn, words: ( c ) => [ 'In three days.', 'Oats and milk.' ][ c ], text: 'f.a' } ),
] ) ] );
const reveal = { component: 'Root', keys: { faq: { 0: true, 1: true } } };
const answers = ( r ) => find( r.skeleton, ( x ) => 'sgs/accordion-item' === x.name ).map( ( item ) => item.innerBlocks[ 0 ] );
const revealedOf = () => build( page( [ 0, 1 ] ) ).inventory.elements.filter( ( e ) => 'p' === e.tag ).map( ( e ) => ( { ...e, reveal } ) );

test( 'MUST FAIL: with no unit open at load each answer is read at its own revealed element, in the state that shows it', () => {
	const revealed = revealedOf();
	assert.equal( revealed.length, 2, 'the fixture prints both panels' );
	const inner = answers( run( page( [] ), LOGIC, { revealed } ) );
	assert.deepEqual( inner.map( ( x ) => x.draftRef?.tpl ), revealed.map( ( e ) => e.key ) );
	assert.deepEqual( inner[ 0 ].draftReveal, { ...reveal, panel: true } );
} );

test( 'NEGATIVE: a panel shown at load names its element and needs no state', () => {
	const inner = answers( run( page( [ 0 ] ), LOGIC, { revealed: revealedOf() } ) );
	assert.ok( inner.length === 2 && inner.every( ( x ) => x.draftRef && ! x.draftReveal ) );
} );

test( 'NEGATIVE: an answer no read opened names no element', () => {
	const inner = answers( run( page( [] ), LOGIC, { revealed: [] } ) );
	assert.ok( inner.every( ( x ) => ! x.draftRef && ! x.draftReveal ) );
} );
