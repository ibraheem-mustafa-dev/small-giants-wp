// A draft form's show/hide logic as the built form holds it (Spec 48 FR-48-57; Spec 04's conditional fields): every condition
// the draft's script states becomes a condition on the block it governs, naming the field it waits on as the built form names
// that field (lib/fill-form.mjs::formWrites, namedCondition; lib/fill-form-schema.mjs::conditionsFromSource, separatingPart).
// The settings are checked against the framework DB's real blocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { formWrites, submissionName } from '../lib/fill-form.mjs';
import { conditionsFromSource, separatingPart } from '../lib/fill-form-schema.mjs';

const db = openDb();
const STRUCTURES = [ 'Sole trader', 'Partnership', 'Limited company', 'LLP', 'Charity or other' ];
const SCHEMA = [
	{ key: 'business', label: 'Business', fields: [
		{ name: 'structure', label: 'Business structure', type: 'select', options: STRUCTURES },
		{ name: 'companyNo', label: 'Companies House number' },
	] },
	{ key: 'premises', label: 'Premises', fields: [
		{ name: 'sameDelivery', type: 'check', text: 'Deliver to this address', dflt: true },
		{ name: 'delHead', label: 'Delivery address', type: 'heading' },
		{ name: 'delAddr', label: 'Delivery address' },
		{ name: 'access', label: 'Access notes' },
	] },
	{ key: 'review', label: 'Review', fields: [] },
];
const FACTS = { logic: { statics: { Apply: { entries: [ { name: 'schema', source: 'getter', kind: 'array', length: 3, value: SCHEMA } ] } } }, elements: {} };
const SOURCE = `class C { get schema() {
	const v = this.state.v;
	const ltd = ['Limited company', 'LLP'].includes(v.structure);
	const diffDel = v.sameDelivery === false;
	const ghost = v.nowhere === 'x';
	return [
		{ name: 'companyNo', label: 'Companies House number', show: ltd },
		{ name: 'delHead', label: 'Delivery address', type: 'heading', show: diffDel },
		{ name: 'delAddr', label: 'Delivery address', show: diffDel },
		{ name: 'access', label: 'Access notes', show: ghost },
	];
} }`;

// The form: a rendered select (the page's first step, read from the draft, no fieldName), a later step's fields and heading
// built from the schema, and a heading outside the form with the same words.
const node = ( name, attributes, ref ) => ( { name, attributes, innerBlocks: [], ref } );
const build = ( structureName ) => {
	const flat = [
		node( 'sgs/form', {}, 'form' ),
		node( 'sgs/form-step', {}, 'one' ),
		{ ...node( 'sgs/form-field-select', { label: 'Business structure', ...( structureName ? { fieldName: structureName } : {} ) }, 'structure' ), target: '3:' },
		node( 'sgs/form-field-text', { label: 'Companies House number', fieldName: 'companyNo' }, 'co' ),
		node( 'sgs/form-step', {}, 'two' ),
		node( 'sgs/form-field-checkbox', { fieldName: 'sameDelivery', options: [ { value: 'Deliver to this address', label: 'Deliver to this address' } ] }, 'same' ),
		node( 'sgs/heading', { content: 'Delivery address' }, 'head' ),
		node( 'sgs/form-field-text', { label: 'Delivery address', fieldName: 'delAddr' }, 'del' ),
		node( 'sgs/form-field-text', { label: 'Access notes', fieldName: 'access' }, 'access' ),
		node( 'sgs/heading', { content: 'Companies House number' }, 'outside' ),
	];
	const parents = [ null, 0, 1, 1, 0, 4, 4, 4, 4, null ];
	return { flat, nodes: flat.map( ( n, i ) => ( { index: i, name: n.name, parent: parents[ i ], targets: n.target ? [ { id: n.target, slot: '' } ] : [] } ) ) };
};
const READS = { widths: { 1440: { '3:': { form: { tag: 'select', id: 'ta-structure', options: STRUCTURES.map( ( o ) => ( { value: o, label: o } ) ) } } } } };
const run = ( source = SOURCE, structureName ) => {
	const { flat, nodes } = build( structureName );
	const out = formWrites( { rawSnapshot: null, nodes, flat, refOf: ( n ) => n.ref, reads: READS, facts: FACTS, db, sources: { Apply: source }, component: 'Apply' } );
	return { out, flat, at: ( ref ) => flat.find( ( n ) => n.ref === ref ).attributes };
};

test( 'separatingPart: the longest words every shown option holds and no other option holds, or null', () => {
	assert.equal( separatingPart( [ 'Limited company', 'LLP' ], [ 'Sole trader', 'Partnership', 'Charity or other' ] ), 'L' );
	assert.equal( separatingPart( [ 'Credit card', 'Debit card' ], [ 'Cash', 'Cheque' ] ), 'it card' );
	assert.equal( separatingPart( [ 'xab', 'yab' ], [ 'ab' ] ), null, 'NEGATIVE: words the other option also holds tell nothing apart' );
	assert.equal( separatingPart( [ 'Credit card', 'Debit card' ], [ 'Bit card' ] ), 'e', 'the longest shared run another option holds is passed over for one it does not' );
	assert.equal( separatingPart( [ 'a b', 'c b' ], [ 'x' ] ), ' b', 'a run may hold a space, never be only one' );
	assert.equal( separatingPart( [ 'a b', 'c d' ], [ 'ab' ] ), null, 'NEGATIVE: a lone space the shown options share is no words' );
} );

test( 'MUST FAIL: an either-or list on a field with options is the contains test on the words only the listed options hold', () => {
	const c = conditionsFromSource( SOURCE, { steps: SCHEMA } );
	assert.deepEqual( c.companyNo, { field: 'structure', op: 'contains', value: 'L' } );
	assert.deepEqual( c.delAddr, { field: 'sameDelivery', op: 'is_empty', value: '' } );
	assert.match( conditionsFromSource( SOURCE ).companyNo.reason, /any of Limited company, LLP/, 'NEGATIVE: with no schema the list stays a reason' );
	const odd = SOURCE.replace( "['Limited company', 'LLP']", "['LLP', 'LLC']" );
	assert.ok( conditionsFromSource( odd, { steps: SCHEMA } ).companyNo.reason, 'NEGATIVE: a listed value that is not one of the options is a reason, though LL would tell them apart' );
	const all = SOURCE.replace( "['Limited company', 'LLP']", JSON.stringify( STRUCTURES ).replace( /"/g, "'" ) );
	assert.ok( conditionsFromSource( all, { steps: SCHEMA } ).companyNo.reason, 'NEGATIVE: five options sharing no words are no contains test' );
} );

test( 'MUST FAIL: each condition names the field it waits on as the built form names it, and the watched field takes the draft\'s name', () => {
	const { at, out } = run();
	assert.equal( at( 'structure' ).fieldName, 'structure', 'the rendered select another field waits on submits under the draft\'s name' );
	assert.deepEqual( [ at( 'co' ).conditionalField, at( 'co' ).conditionalOperator, at( 'co' ).conditionalValue ], [ 'structure', 'contains', 'L' ] );
	assert.deepEqual( [ at( 'del' ).conditionalField, at( 'del' ).conditionalOperator ], [ 'samedelivery', 'is_empty' ], 'the condition names the field as it submits (sanitize_key), not the draft\'s camel case' );
	assert.equal( at( 'same' ).fieldName, 'sameDelivery', 'a fieldName the node holds stays' );
	assert.ok( ! out.writes.some( ( w ) => 'fieldName' === w.attr && 'same' === w.node ) );
	const named = run( SOURCE, 'bizType' );
	assert.equal( named.at( 'structure' ).fieldName, 'bizType', 'a watched field keeps the fieldName it holds' );
	assert.equal( named.at( 'co' ).conditionalField, 'biztype', 'and the condition names that fieldName as it submits' );
	const unwatched = run( SOURCE.replace( 'includes(v.structure)', 'includes(v.nowhere)' ) );
	assert.equal( unwatched.at( 'structure' ).fieldName, undefined, 'NEGATIVE: a rendered field no condition waits on keeps the name the plugin gives it' );
	assert.equal( submissionName( 'sameDelivery' ), 'samedelivery' );
	assert.equal( submissionName( 'Ta-Field_2!' ), 'ta-field_2' );
} );

test( 'MUST FAIL: a field required whenever it is shown is written required, with the draft\'s words; any other is not', () => {
	const source = SOURCE.replace( 'show: ltd }', 'req: ltd, show: ltd }' ).replace( 'show: ghost }', 'req: ghost, show: ghost }' )
		+ "\nif (f.req && empty) errs[f.name] = 'This field is required';";
	const { at } = run( source );
	assert.deepEqual( [ at( 'co' ).required, at( 'co' ).msgRequired ], [ true, 'This field is required' ] );
	assert.equal( at( 'del' ).required, undefined, 'NEGATIVE: shown on a condition and never required by the draft' );
	assert.equal( at( 'access' ).required, undefined, 'NEGATIVE: a field whose condition the form cannot hold is always shown, so it is not required' );
} );

test( 'MUST FAIL: a ticked start of a one-option tick is that option checked', () => {
	assert.deepEqual( run().at( 'same' ).options, [ { value: 'Deliver to this address', label: 'Deliver to this address', checked: true } ] );
} );

test( 'MUST FAIL: a heading between the fields the draft shows on a condition waits on it through the form answer rule', () => {
	const { at } = run();
	assert.deepEqual( [ at( 'head' ).sgsConditionFormField, at( 'head' ).sgsConditionFormOperator, at( 'head' ).sgsConditionFormValue ], [ 'samedelivery', 'is_empty', undefined ], 'the value is the rule\'s default, so it is not written' );
	const { out } = run();
	assert.equal( at( 'outside' ).sgsConditionFormField, undefined, 'NEGATIVE: a block with the same words outside the form waits on nothing' );
	assert.ok( ! out.unmapped.some( ( u ) => 'outside' === u.node ), 'NEGATIVE: nor is it reported as a condition the form could not hold' );
	assert.equal( at( 'del' ).sgsConditionFormField, undefined, 'NEGATIVE: a field takes its own condition settings, not the rule' );
	const plain = run( SOURCE.replace( /^.*name: 'delHead'.*$/m, '' ) );
	assert.equal( plain.at( 'head' ).sgsConditionFormField, undefined, 'NEGATIVE: a heading whose schema entry waits on nothing waits on nothing' );
} );

test( 'NEGATIVE: a condition on a field no node of the form is becomes a reason, never a condition that hides its field for good', () => {
	const { at, out } = run();
	assert.equal( at( 'access' ).conditionalField, undefined );
	assert.ok( out.unmapped.some( ( u ) => 'access' === u.node && /nowhere, which no field of this form is/.test( u.reason ) ), JSON.stringify( out.unmapped ) );
	assert.equal( at( 'del' ).fieldName, 'delAddr', 'a field no condition waits on keeps the name it has' );
	assert.ok( ! out.writes.some( ( w ) => 'fieldName' === w.attr && 'del' === w.node ) );
} );
