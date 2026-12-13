// R070: the accordion detector follows a loop inside a loop. Indus draws FAQs as groups (b.groups), each with questions (g.items): the click handler is q.toggle with q
// looping over 'g.items' and g over 'b.groups'. lib/skeleton-widgets.mjs::logicReadings.valueOf looked the loop's list up directly in renderVals ('g.items' is no key), so
// the control read as no handler, no panel was found and the FAQ became plain blocks that never open (IN-174). The logic below is the shape of the real Indus
// faq block (Indus Foods Website v2.dc.html: `v.groups = b.groups.map( ( g, gi ) => ( { ...g, items: g.items.map( ( q, qi ) => ( { ..., toggle } ) ) } ) )`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { N } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets, nodes } from './fix-skeleton-helper.mjs';
import { logicReadings } from '../lib/skeleton-widgets.mjs';

const LOGIC = `class Component {
	state = { faqOpen: {} };
	renderVals() {
		const blocks = [ { type: 'faq', groups: [ { title: 'Delivery', items: [ { q: 'When?', a: 'Soon.' }, { q: 'Where?', a: 'Here.' }, { q: 'How?', a: 'Fast.' } ] } ] } ].map( ( b ) => {
			const v = { ...b, key: 'b0' };
			if ( b.type === 'faq' ) v.groups = b.groups.map( ( g, gi ) => ( { ...g, items: g.items.map( ( q, qi ) => {
				const k = v.key + '-' + gi + '-' + qi, open = !! this.state.faqOpen[ k ];
				return { ...q, open, toggle: () => this.setState( { faqOpen: { ...this.state.faqOpen, [ k ]: ! open } } ) };
			} ) } ) );
			return v;
		} );
		return { blocks };
	}
}`;
const item = N( 'div', { loop: { list: 'g.items', as: 'q', copies: 3 } }, [
	N( 'button', { click: 'q.toggle' }, [ N( 'span', { words: ( c ) => [ 'When?', 'Where?', 'How?' ][ c ], text: 'q.q' } ) ] ),
	N( 'div', { ifOn: '{{ q.open }}', shownIn: [ 0 ], words: ( c ) => [ 'Soon.', 'Here.', 'Fast.' ][ c ], text: 'q.a' } ),
] );
const page = () => N( 'section', {}, [ N( 'div', { loop: { list: 'blocks', as: 'b', copies: 1 } }, [ N( 'div', { loop: { list: 'b.groups', as: 'g', copies: 1 } }, [ N( 'div', {}, [ item ] ) ] ) ] ) ] );

test( 'R070: FAQ questions looped inside groups (a loop inside a loop) are one sgs/accordion', () => {
	const r = runWidgets( page(), LOGIC );
	const acc = nodes( r.skeleton ).filter( ( n ) => 'sgs/accordion' === n.name );
	assert.equal( acc.length, 1, `expected one sgs/accordion for the 3 questions, got ${ acc.length } (blocks: ${ nodes( r.skeleton ).map( ( n ) => n.name ).join( ', ' ) })` );
} );

// Negative controls: the flat shape still reads (one loop over a list renderVals names), and a nested loop whose items hold no click handler anywhere in the logic is not an accordion.
const FLAT_LOGIC = `class Component {
	state = { faqOpen: {} };
	renderVals() {
		const qs = [ { q: 'When?', a: 'Soon.' }, { q: 'Where?', a: 'Here.' }, { q: 'How?', a: 'Fast.' } ].map( ( q, qi ) => {
			const open = !! this.state.faqOpen[ qi ];
			return { ...q, open, toggle: () => this.setState( { faqOpen: { ...this.state.faqOpen, [ qi ]: ! open } } ) };
		} );
		return { qs };
	}
}`;
const flatItem = N( 'div', { loop: { list: 'qs', as: 'q', copies: 3 } }, [
	N( 'button', { click: 'q.toggle' }, [ N( 'span', { words: ( c ) => [ 'When?', 'Where?', 'How?' ][ c ], text: 'q.q' } ) ] ),
	N( 'div', { ifOn: '{{ q.open }}', shownIn: [ 0 ], words: ( c ) => [ 'Soon.', 'Here.', 'Fast.' ][ c ], text: 'q.a' } ),
] );
test( 'R070 control: a flat loop over a renderVals list is still one sgs/accordion', () => {
	const r = runWidgets( N( 'section', {}, [ flatItem ] ), FLAT_LOGIC );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/accordion' === n.name ).length, 1 );
} );
test( 'R070 control: a loop inside a loop whose logic has no handler named toggle is no accordion', () => {
	const noHandler = LOGIC.replace( 'toggle:', 'other:' );
	const r = runWidgets( page(), noHandler );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/accordion' === n.name ).length, 0 );
} );
test( 'R070 control: a loop named after its own list (x in x.items) ends the walk instead of recursing for ever', () => {
	const L = logicReadings( { idx: null, values: new Map() } );
	assert.doesNotThrow( () => L.valueOf( { membership: { scFor: [ { as: 'x', list: '{{ x.items }}' } ] } }, 'x.toggle' ) );
} );
