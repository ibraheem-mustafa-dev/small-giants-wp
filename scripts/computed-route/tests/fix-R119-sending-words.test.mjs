// R119 (route half): the words a draft's submit button shows while the form is sending are read from the draft's logic
// (lib/fill-form-buttons.mjs::sendingWords) and become the form's `sendingLabel` (R242: lib/fill-form.mjs). The sending test is read by what the
// draft's handlers do with its state key (set true by a handler, set false by a callback nested in it), never by the key's name
// or the words. Two fixtures with different keys and words, a negated test, and negatives for an outcome flag and a plain label.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLogic } from '../lib/intake-ast.mjs';
import { sendingKeys, sendingWords, sendingWordsOf } from '../lib/fill-form-buttons.mjs';

// Fixture A (the Indus enquiry form's shape): a timer callback ends the sending state, `sent` is the outcome.
const A = ( label = "sending ? 'Sending…' : 'Send message'" ) => parseLogic( `class C { submit = (e) => { this.setState({ sending: true }); setTimeout(() => this.setState({ sending: false, sent: true }), 900); }; reset = () => this.setState({ sent: false }); renderVals() { const { sending, sent } = this.state; return { sendLabel: ${ label }, other: sent ? 'Thanks' : 'Send' }; } }` );
// Fixture B: other key, other words, a promise chain, a negated test, a member read.
const B = ( label = "!this.state.busy ? 'Request a quote' : 'One moment please'" ) => parseLogic( `class Q { go() { this.setState({ busy: true }); fetch('/x').then(() => this.setState({ busy: false })); } renderVals() { return { cta: ${ label } }; } }` );

test( 'MUST FAIL: the sending words of a submit button are read from a test on a state key a handler sets while the request runs', () => {
	assert.deepEqual( sendingWords( A(), 'sendLabel' ), { sending: 'Sending…', resting: 'Send message' } );
} );

test( 'MUST FAIL: a second draft with other words, another key, a promise callback and a negated test reads the same way', () => {
	assert.deepEqual( sendingWords( B(), 'cta' ), { sending: 'One moment please', resting: 'Request a quote' } );
	assert.deepEqual( sendingWords( B( "this.state.busy ? 'Working' : 'Go'" ), 'cta' ), { sending: 'Working', resting: 'Go' } );
} );

test( 'NEGATIVE: an outcome flag, an unrelated test and a plain label are not sending words', () => {
	assert.deepEqual( [ ...sendingKeys( A() ) ], [ 'sending' ], 'sent is set true only inside the callback: it is the outcome' );
	assert.equal( sendingWords( A(), 'other' ), null, 'sent ? Thanks : Send is the outcome label' );
	assert.equal( sendingWords( A( "'Send message'" ), 'sendLabel' ), null, 'a plain label has no sending words' );
	assert.equal( sendingWords( A( "sending ? 'Same' : 'Same'" ), 'sendLabel' ), null, 'equal words are no swap' );
	assert.equal( sendingWords( parseLogic( 'class C { renderVals() { const { sending } = this.state; return { l: sending ? "A" : "B" }; } }' ), 'l' ), null, 'a key no handler sets is not a sending state' );
	assert.equal( sendingWords( null, 'l' ), null );
} );

test( 'MUST FAIL: sendingWordsOf reads the one text hole of a button template', () => {
	const t = { holes: [ { where: 'text', path: 'sendLabel' }, { where: 'text', path: 'arrow' } ] };
	assert.deepEqual( sendingWordsOf( t, A() ), { sending: 'Sending…', resting: 'Send message' } );
	assert.equal( sendingWordsOf( { holes: [] }, A() ), null );
	const two = parseLogic( "class C { go() { this.setState({ sending: true }); setTimeout(() => this.setState({ sending: false })); } renderVals() { const { sending } = this.state; return { a: sending ? 'Sending…' : 'Send', b: sending ? 'Wait' : 'Go' }; } }" );
	assert.equal( sendingWordsOf( { holes: [ { where: 'text', path: 'a' }, { where: 'text', path: 'b' } ] }, two ), null, 'two holes that read differently give no words' );
	assert.equal( sendingWordsOf( undefined, A() ), null );
} );

// The words reach the form, not a button block: the skeleton keeps them with the form's submit part and Fill writes sgs/form's `sendingLabel`
// (tests/fix-R242.test.mjs).
