// R119 (route half): the words a draft's submit button shows while the form is sending become the own-submit sgs/button's
// `sendingLabel` (lib/fill-form-buttons.mjs::sendingWords, written by lib/fill-form.mjs). The sending test is read by what the
// draft's handlers do with its state key (set true by a handler, set false by a callback nested in it), never by the key's name
// or the words. Two fixtures with different keys and words, a negated test, and negatives for an outcome flag and a plain label.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLogic } from '../lib/intake-ast.mjs';
import { sendingKeys, sendingWords, sendingWordsOf } from '../lib/fill-form-buttons.mjs';
import { formWrites } from '../lib/fill-form.mjs';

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

// Fill: the own-submit sgs/button gets `sendingLabel`.
const db = ( held ) => ( { prepare: () => ( { get: ( block, attr ) => ( 'sgs/button' === block && held.includes( attr ) ? { default_value: null } : undefined ) } ) } );
const TPL = 'Enquiry/60#0';
const FACTS = { elements: { [ TPL ]: { template: { key: TPL, tag: 'button', realTag: 'button', attrs: { type: 'submit' }, words: '{{ sendLabel }}', holes: [ { id: 't#0', where: 'text', path: 'sendLabel', expr: 'sendLabel' } ] }, logic: { holes: {} } } } };
const fill = ( held, logic = A() ) => {
	const node = { name: 'sgs/button', attributes: { label: 'Send message' }, innerBlocks: [] };
	const reads = { widths: { 1440: { 'e#1': { form: { tag: 'button', type: 'submit' } } } } };
	const out = formWrites( { nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 'e#1', slot: '', finder: { tpl: TPL } } ] } ], flat: [ node ], refOf: () => 'btn', reads, facts: FACTS, db: db( held ), component: 'Enquiry', idxFor: ( c ) => ( 'Enquiry' === c ? logic : null ) } );
	return { node, out };
};

test( 'MUST FAIL: Fill writes sendingLabel on the own-submit button from the draft', () => {
	const { node, out } = fill( [ 'isSubmit', 'sendingLabel' ] );
	assert.equal( node.attributes.sendingLabel, 'Sending…' );
	assert.equal( node.attributes.isSubmit, true );
	assert.deepEqual( out.writes.map( ( w ) => w.attr ).sort(), [ 'isSubmit', 'sendingLabel' ] );
} );

test( 'NEGATIVE: a draft without a sending label, or a block without the setting, writes no sendingLabel', () => {
	assert.equal( fill( [ 'isSubmit', 'sendingLabel' ], A( "'Send message'" ) ).node.attributes.sendingLabel, undefined );
	assert.equal( fill( [ 'isSubmit' ] ).node.attributes.sendingLabel, undefined );
} );
