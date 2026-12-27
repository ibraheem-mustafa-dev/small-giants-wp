// What a choice flow's options cost, do and change, read from the draft's code (lib/choice-flow-items.mjs, lib/choice-flow-options.mjs;
// Spec 48 FR-48-6, Spec 43 FR-43-17 to FR-43-20): a hamper chooser with two options at one price, an option that adds the product at
// once, a badge on one option, an answer chosen from the start, a step that moves on when an option is picked and a summary
// naming each answer. Tests marked MUST FAIL fail on a reader of the recorded values alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { E, R0, R01, loadDecisions, run } from './fixtures/choice-flow-fixture.mjs';
import { amountOf, filterKey, stageEffects } from '../lib/choice-flow-options.mjs';

const R = loadDecisions().rules.choiceFlow;
const ALL = [ 0, 1, 2 ];
const LOGIC = `class Component extends DCLogic {
	state = { pick: { step: 0, box: null, wrap: null, send: 'post', open: false } };
	addToBasket( p, extra ) { this.setState( s => ( { bag: [ ...s.bag, { p, extra } ] } ) ); }
	renderVals() {
		const P = this.state.pick;
		const set = patch => this.setState( s => ( { pick: { ...s.pick, ...patch } } ) );
		const stepNames = [ 'The box', 'The wrap', 'Delivery' ];
		const boxes = [
			{ k: 'oak', title: 'Oak box', cost: 'from ' + '£10', look: 'sepia(1)' },
			{ k: 'tin', title: 'Tin', cost: 'from £10' },
			{ k: 'bare', title: 'No box', cost: '£0' },
		].map( o => Object.assign( o, { pick: () => { if ( o.k === 'bare' ) { this.addToBasket( cur, null ); set( { open: false } ); } else set( { step: 1, box: o.k } ); } } ) );
		const wraps = [
			{ k: 'plain', title: 'Plain', cost: 'included', look: 'brightness(1.12) saturate(.95)' },
			{ k: 'gold', title: 'Gold', cost: '+£4.50', look: 'saturate(.8) brightness(.82)' },
			{ k: 'kraft', title: 'Kraft', cost: 'included' },
		].map( o => Object.assign( o, { top: o.k === 'gold', pick: () => set( { step: 2, wrap: o.k } ) } ) );
		const sends = [ { k: 'post', title: 'By post', note: 'Two days' }, { k: 'shop', title: 'Collect', note: 'Two days' } ].map( o => Object.assign( o, { pick: () => set( { send: o.k } ) } ) );
		const boxName = { oak: 'Oak', tin: 'Tin' }[ P.box ];
		const sendName = { post: 'Posting it', shop: 'Collecting it' }[ P.send ];
		const rows = [ { a: 'Hamper', b: '£40' } ];
		if ( boxName ) rows.push( { a: boxName + ' gift box', b: '£10' } );
		rows.push( { a: 'Delivery', b: sendName } );
		const worn = wraps.find( o => o.k === P.wrap );
		return { boxes, wraps, sends, rows, title: cur.name + ' - ' + stepNames[ P.step ], s0: P.step === 0, s1: P.step === 1, s2: P.step === 2, shade: worn ? worn.look : 'none', add: () => this.addToBasket( cur, P ), next: () => set( { step: P.step + 1 } ) };
	}
}`;
// The surface: a header, a summary aside (a picture, the lines), three questions in a scrolling box, Continue and Add to basket.
const LIST = [
	E( 1, 'div', null, { attrs: { role: 'dialog' }, rendered: R0 } ),
	E( 2, 'div', 1, { rendered: R0 } ),
	E( 3, 'span', 2, { text: [ 'Hamper - The box' ], path: 'title', rendered: R0 } ),
	E( 4, 'button', 2, { words: 'Close', click: 'closeIt', rendered: R0 } ),
	E( 5, 'div', 1, { style: [ [ 'overflow-y', 'auto' ] ], rendered: R0 } ),
	E( 6, 'aside', 5, { rendered: R0 } ),
	E( 7, 'div', 6, { filter: 'shade', rendered: R0 } ),
	E( 8, 'sc-for', 6, { items: 2, as: 'r', binds: 'rows' } ),
	E( 9, 'span', 8, { text: [ 'Hamper', 'Delivery' ], path: 'r.a', rendered: R01 } ),
	E( 10, 'span', 8, { text: [ '£40', 'Posting it' ], path: 'r.b', rendered: R01 } ),
	E( 11, 'sc-if', 5, { attrs: { value: '{{ s0 }}' } } ),
	E( 12, 'div', 11, { rendered: R0 } ),
	E( 13, 'h2', 12, { words: 'Which box would you like?', rendered: R0 } ),
	E( 14, 'sc-for', 12, { items: 3, as: 'o', binds: 'boxes' } ),
	E( 15, 'button', 14, { click: 'o.pick', rendered: ALL } ),
	E( 16, 'span', 15, { text: [ 'Oak box', 'Tin', 'No box' ], path: 'o.title', rendered: ALL } ),
	E( 17, 'span', 15, { text: [ 'from £10', '£0' ], path: 'o.cost', rendered: ALL } ),
	E( 20, 'sc-if', 5, { attrs: { value: '{{ s1 }}' } } ),
	E( 21, 'div', 20 ),
	E( 22, 'h2', 21, { words: 'How shall we wrap it?' } ),
	E( 23, 'sc-for', 21, { items: 3, as: 'o', binds: 'wraps' } ),
	E( 24, 'button', 23, { click: 'o.pick' } ),
	E( 25, 'span', 24, { text: [ 'Plain', 'Gold', 'Kraft' ], path: 'o.title' } ),
	E( 26, 'span', 24, { text: [ 'included', '+£4.50' ], path: 'o.cost' } ),
	E( 27, 'sc-if', 24, { attrs: { value: '{{ o.top }}' } } ),
	E( 28, 'span', 27, { words: 'Favourite' } ),
	E( 30, 'sc-if', 5, { attrs: { value: '{{ s2 }}' } } ),
	E( 31, 'div', 30 ),
	E( 32, 'h2', 31, { words: 'How should it travel?' } ),
	E( 33, 'sc-for', 31, { items: 2, as: 'o', binds: 'sends' } ),
	E( 34, 'button', 33, { click: 'o.pick' } ),
	E( 35, 'span', 34, { text: [ 'By post', 'Collect' ], path: 'o.title' } ),
	E( 36, 'span', 34, { text: [ 'Two days' ], path: 'o.note' } ),
	E( 40, 'div', 1, { rendered: R0 } ),
	E( 41, 'button', 40, { words: 'Continue', click: 'next', rendered: R0 } ),
	E( 42, 'button', 40, { words: 'Add to basket', click: 'add', rendered: R0 } ),
];
const flowOf = ( { logic = LOGIC, list = LIST, ...o } = {} ) => {
	const { skeleton, proposal } = run( list, { logic, ...o } );
	const steps = skeleton[ 0 ].innerBlocks;
	return { flow: skeleton[ 0 ], proposal, steps, questions: steps.flatMap( ( s ) => s.innerBlocks ).filter( ( n ) => 'sgs/choice-flow-question' === n.name ).map( ( n ) => n.attributes ) };
};
const pluck = ( q, key ) => q.options.map( ( o ) => o[ key ] ?? null );
const without = ( n ) => LIST.filter( ( x ) => ! n.includes( x.n ) );
const changed = ( n, o ) => LIST.map( ( x ) => ( x.n === n ? { ...x, ...o } : x ) );

test( 'MUST FAIL: a priced question names its group of the price list and the proposal carries the group, two options at one price included', () => {
	const { questions, proposal, flow } = flowOf();
	assert.deepEqual( questions.map( ( q ) => q.priceGroup ?? null ), [ 'choice-flow-pick-1', 'choice-flow-pick-2', null ] );
	assert.deepEqual( questions.map( ( q ) => q.pricePrefix ?? null ), [ 'from', null, null ] );
	assert.deepEqual( proposal.choiceFlow.prices, [
		{ key: 'choice-flow-pick-1', label: 'The box', options: [ { key: 'oak', label: 'Oak box', price: '10' }, { key: 'tin', label: 'Tin', price: '10' } ] },
		{ key: 'choice-flow-pick-2', label: 'The wrap', options: [ { key: 'plain', label: 'Plain', price: '0' }, { key: 'gold', label: 'Gold', price: '4.50' }, { key: 'kraft', label: 'Kraft', price: '0' } ] },
	] );
	assert.ok( ! JSON.stringify( flow.innerBlocks ).includes( '4.50' ), 'no price is typed into the block' );
	assert.ok( ! ( flow.handover || [] ).some( ( h ) => 'product-data' === h.owner ) );
} );

test( 'NEGATIVE: a price that is no one amount, or a flow with no code to pair shared prices with, stays a hand-over; a flow that sells its own product prices no extras', () => {
	const odd = flowOf( { logic: LOGIC.replace( "cost: '+£4.50'", "cost: '2 for £9'" ) } );
	assert.deepEqual( odd.questions.map( ( q ) => q.priceGroup ?? null ), [ 'choice-flow-pick-1', null, null ] );
	assert.ok( odd.flow.handover.some( ( h ) => 'product-data' === h.owner && h.detail.includes( 'question 2' ) ) );
	const bare = flowOf( { logic: null } );
	assert.deepEqual( bare.questions.map( ( q ) => q.priceGroup ?? null ), [ null, null, null ] );
	assert.deepEqual( bare.proposal.choiceFlow.prices, [] );
	const sold = flowOf( { saleOf: () => ( { product: { name: 'Hamper' }, steps: [], unasked: [] } ) } );
	assert.deepEqual( sold.questions.map( ( q ) => q.priceGroup ?? null ), [ null, null, null ] );
} );

test( 'MUST FAIL: the option whose click adds the product is the flow\'s early exit, at a step of its own after every other', () => {
	const { questions, steps } = flowOf();
	assert.deepEqual( pluck( questions[ 0 ], 'addToBagNow' ), [ null, null, true ] );
	const at = Number( questions[ 0 ].options[ 2 ].nextStepId );
	assert.equal( at, steps.length - 1 );
	assert.deepEqual( steps[ at ].innerBlocks.map( ( n ) => [ n.name, n.attributes.action, n.attributes.heading ] ), [ [ 'sgs/choice-flow-result', 'add-to-bag', '' ] ] );
	// Every option adding to the bag is no early exit.
	const each = flowOf( { logic: LOGIC.replace( "if ( o.k === 'bare' ) { this.addToBasket( cur, null ); set( { open: false } ); } else set( { step: 1, box: o.k } );", 'this.addToBasket( cur, o );' ) } );
	assert.deepEqual( pluck( each.questions[ 0 ], 'addToBagNow' ), [ null, null, null ] );
	assert.equal( each.steps.length, steps.length - 1 );
} );

test( 'MUST FAIL: the badge goes on the options that show it, the answer the flow starts with is preselected and a description two options share is on both', () => {
	const { questions, flow } = flowOf();
	assert.deepEqual( pluck( questions[ 1 ], 'badge' ), [ null, 'Favourite', null ] );
	assert.ok( ! ( flow.handover || [] ).some( ( h ) => /badge/.test( h.detail ) ) );
	assert.deepEqual( questions.map( ( q ) => pluck( q, 'isDefault' ) ), [ [ null, null, null ], [ null, null, null ], [ true, null ] ] );
	assert.deepEqual( pluck( questions[ 2 ], 'description' ), [ 'Two days', 'Two days' ] );
	// A badge that follows live data is on no option for good.
	const live = flowOf( { logic: LOGIC.replace( "top: o.k === 'gold'", 'top: o.k === cur.best' ) } );
	assert.deepEqual( pluck( live.questions[ 1 ], 'badge' ), [ null, null, null ] );
	assert.ok( live.flow.handover.some( ( h ) => /badge "Favourite"/.test( h.detail ) ) );
	// With no code the badge's options are unknown.
	assert.ok( flowOf( { logic: null } ).flow.handover.some( ( h ) => /badge "Favourite"/.test( h.detail ) ) );
} );

test( 'MUST FAIL: a pick that moves the flow on sets the advance mode; the header names each step by the draft\'s own step names', () => {
	const { flow, steps } = flowOf();
	assert.equal( flow.attributes.advanceMode, 'pick', 'a Continue button stays for a shopper who came back' );
	assert.deepEqual( steps.map( ( s ) => s.attributes.label ).slice( 0, 3 ), [ 'The box', 'The wrap', 'Delivery' ] );
	assert.equal( flowOf( { list: without( [ 41 ] ) } ).flow.attributes.advanceMode, 'tap', 'no Continue button' );
	const waits = flowOf( { logic: LOGIC.replace( 'step: 2, wrap: o.k', 'wrap: o.k' ) } );
	assert.equal( waits.flow.attributes.advanceMode, undefined, 'one question waits for Continue' );
	const plain = flowOf( { logic: LOGIC.replace( 'stepNames[ P.step ]', "'Choose'" ) } );
	assert.equal( plain.steps[ 1 ].attributes.label, 'How shall we wrap it?', 'a header line that names no step' );
} );

test( 'MUST FAIL: the summary names each answer in the draft\'s words, and a pick\'s picture effect is the block\'s effect with the same filter', () => {
	const { questions, proposal } = flowOf();
	assert.deepEqual( pluck( questions[ 0 ], 'summaryText' ), [ 'Oak gift box', 'Tin gift box', null ] );
	assert.equal( questions[ 0 ].summaryLabel, undefined );
	assert.deepEqual( [ questions[ 2 ].summaryLabel, ...pluck( questions[ 2 ], 'summaryText' ) ], [ 'Delivery', 'Posting it', 'Collecting it' ] );
	assert.deepEqual( questions.map( ( q ) => pluck( q, 'stageEffect' ) ), [ [ null, null, null ], [ 'brighten', 'dim', null ], [ null, null ] ] );
	assert.ok( ! proposal.rows.some( ( r ) => /picture effects/.test( r.missingFeature ?? '' ) ) );
	const odd = flowOf( { logic: LOGIC.replace( 'saturate(.8) brightness(.82)', 'sepia(1)' ) } );
	assert.deepEqual( pluck( odd.questions[ 1 ], 'stageEffect' ), [ 'brighten', null, null ] );
	assert.ok( odd.proposal.rows.some( ( r ) => /sepia\(1\)/.test( r.missingFeature ?? '' ) ), 'a filter the block has no effect for is a missing feature' );
} );

test( 'MUST FAIL: a summary with no title, a flow that scrolls and a flow with no Buy now button say so; one with them keeps them', () => {
	const { flow, steps } = flowOf();
	assert.equal( flow.attributes.pricePanelTitle, '' );
	assert.equal( flow.attributes.fitToScreen, undefined, 'a flow that scrolls keeps the block\'s own fit to screen' );
	assert.equal( steps.at( -1 ).innerBlocks[ 0 ].attributes.showBuyNow, false );
	const titled = flowOf( { list: changed( 7, { words: 'Your hamper' } ) } );
	assert.equal( titled.flow.attributes.pricePanelTitle, 'Your hamper' );
	assert.equal( flow.attributes.stickyFooter, true, 'the footer sits outside the box that scrolls' );
	const still = flowOf( { list: changed( 5, { style: [ [ 'overflow-y', 'hidden' ] ] } ) } ).flow.attributes;
	assert.deepEqual( [ still.fitToScreen, still.stickyFooter ], [ undefined, undefined ] );
	assert.equal( flowOf( { list: [ ...LIST.filter( ( x ) => 40 !== x.n ), E( 40, 'div', 5, { rendered: R0 } ) ] } ).flow.attributes.stickyFooter, undefined, 'a footer that scrolls with the step' );
	const buy = flowOf( { list: [ ...LIST, E( 43, 'button', 40, { words: 'Buy it now', click: 'fast', rendered: R0 } ) ] } ).steps.at( -1 ).innerBlocks[ 0 ].attributes;
	assert.deepEqual( [ buy.showBuyNow, buy.buyNowLabel ], [ undefined, 'Buy it now' ] );
} );

test( 'amounts and filters: what one printed price names; the same filter written two ways', () => {
	assert.deepEqual( [ '+£30', 'from £1,059.50', 'Included', '£0', '1.234,50 €', '12,5 €', '£5.' ].map( ( w ) => amountOf( R, w ) ), [ '30', '1059.50', '0', '0', '1234.50', '12.5', '5' ] );
	assert.deepEqual( [ '2 for £5', 'ask us', '' ].map( ( w ) => amountOf( R, w ) ), [ null, null, null ] );
	assert.equal( filterKey( 'saturate(.80)  brightness(82%)' ), filterKey( 'saturate(0.8) brightness(0.82)' ) );
	assert.deepEqual( [ ...stageEffects( '.a.is-effect-glow .b { transition: none; filter: sepia(.5); } .c { filter: blur(1px); }' ) ], [ [ 'sepia(0.5)', 'glow' ] ] );
} );
