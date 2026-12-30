// Fix card R130 (Indus Apply Continue button, IN-166): a multi-step form's Next button is also its Submit on the last step, and the form
// block prints one button icon (`navIcon`) on both. The draft's Next button holds the arrow, so the skeleton records the Next button's
// slot (`draftChrome.nextSlot`, lib/skeleton-form-steps.mjs) and Fill reads the icon there when the draft has no separate Submit button
// (lib/fill-form.mjs::formWrites). A separate Submit's own icon still wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formWrites } from '../lib/fill-form.mjs';
import { formStepNodes } from '../lib/skeleton-form-steps.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { openDb } from '../lib/db.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const FACTS = loadFacts( { db, client: 'fixture-client', repo: REPO } );
const has = ( b, a ) => !! FACTS.attr( b, a );
const RULES = FACTS.decisions.rules;
const DEFS = { submitLabel: 'Submit', navIcon: '', navIconSvg: '', navIconSize: 18, navIconGap: '10px', navIconStrokeWidth: '', actionsNote: '' };
const fakeDb = { prepare: () => ( { get: ( block, attr ) => ( 'sgs/form' === block && attr in DEFS ? { default_value: JSON.stringify( DEFS[ attr ] ) } : undefined ) } ) };
const LUCIDE = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="m12 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ARROW = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const snap = ( svg ) => ( { svg: { markup: svg }, stroke: { width: 2, viewBox: [ 24, 24 ], size: [ 18, 18 ], nonScaling: false }, styles: { 'column-gap': '10px' } } );

const run = ( chrome, reads ) => {
	const form = { name: 'sgs/form', attributes: {}, innerBlocks: [], draftChrome: chrome };
	const targets = Object.entries( chrome ).filter( ( [ k ] ) => /Slot$/.test( k ) ).map( ( [ k, slot ] ) => ( { id: `${ k }#1`, slot, finder: { tpl: 'E/1#0' } } ) );
	formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: 'sgs/form', targets } ], flat: [ form ], refOf: () => 'n', reads: { widths: { 1440: reads } }, facts: {}, db: fakeDb, component: null } );
	return form.attributes;
};

test( 'MUST FAIL: a multi-step form with no separate Submit takes the button icon from the draft\'s Next button', () => {
	assert.equal( run( { next: 'Continue', nextSlot: 'next-button' }, { 'nextSlot#1': snap( LUCIDE ) } ).navIcon, 'arrow-right' );
} );

test( 'a separate Submit button\'s icon wins over the Next button\'s', () => {
	const a = run( { next: 'Continue', nextSlot: 'next-button', submit: 'Send', submitSlot: 'submit-button' }, { 'nextSlot#1': snap( LUCIDE ), 'submitSlot#1': snap( ARROW ) } );
	assert.equal( a.navIcon, undefined, 'the Next button\'s Lucide arrow is not read' );
	assert.ok( a.navIconSvg, 'the Submit button\'s own drawing is' );
} );

test( 'negative control: no Next slot and no Submit slot writes no icon', () => {
	assert.equal( run( { next: 'Continue' }, {} ).navIcon, undefined );
} );

const nd = ( name, attributes = {}, innerBlocks = [], d = null, ref = null ) => ( { name, attributes, innerBlocks, ...( ref ? { draftRef: { tpl: ref } } : {} ), ...( d ? { d } : {} ) } );
const SCHEMA = [ { key: 'a', label: 'Your business', title: 'About you', fields: [ { name: 'tradingName', label: 'Trading name', req: true } ] }, { key: 'review', label: 'Review', title: 'Check it', fields: [] } ];
const RECORD = { logic: { statics: { Apply: { entries: [ { name: 'schema', source: 'getter', kind: 'array', length: SCHEMA.length, value: SCHEMA } ] } } } };

test( 'MUST FAIL: the skeleton records the Next button\'s slot beside its words', () => {
	const t = [ nd( 'sgs/form', {}, [ nd( 'sgs/container', {}, [
		nd( 'sgs/form-field-text', { label: 'Trading name' }, [], null, 'Q/39#0' ),
		nd( 'sgs/container', {}, [ nd( 'sgs/button', { label: 'Continue' }, [], { handlers: [ 'forward' ] }, 'Q/13#0' ) ] ),
	] ) ] ) ];
	const form = formStepNodes( t, { factRecord: RECORD, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: () => {}, note: () => {} } )[ 0 ];
	assert.equal( form.draftChrome?.next, 'Continue' );
	assert.equal( form.draftChrome?.nextSlot, 'next-button' );
} );

// A file field's draft root is the wrapper round its label and input: the control is read at the input's own part (IN-158, the careers CV).
const FILE_DEFS = { zoneStyle: 'dashed', optionalTag: false };
const fileDb = { prepare: () => ( { get: ( block, attr ) => ( 'sgs/form-field-file' === block && attr in FILE_DEFS ? { default_value: JSON.stringify( FILE_DEFS[ attr ] ) } : undefined ) } ) };
const fileRun = ( reads ) => {
	const node = { name: 'sgs/form-field-file', attributes: {}, innerBlocks: [] };
	const targets = [ { id: '0:', slot: '' }, { id: '0:input', slot: '.sgs-form-field__file-zone > input:nth-of-type(2)' } ];
	formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: node.name, targets, parent: null } ], flat: [ node ], refOf: () => 'n', reads: { widths: { 1440: reads } }, facts: {}, db: fileDb, component: null } );
	return node.attributes;
};

test( 'MUST FAIL: a file field whose root is the wrapper takes zoneStyle native from the input read at its own part', () => {
	assert.equal( fileRun( { '0:': { styles: {} }, '0:input': { form: { tag: 'input', type: 'file', nativeFile: true } } } ).zoneStyle, 'native' );
} );

test( 'negative control: a wrapper read with no control inside, or a part that is no control, writes nothing', () => {
	assert.equal( fileRun( { '0:': { styles: {} }, '0:input': { form: { tag: 'button', type: 'file', nativeFile: true } } } ).zoneStyle, undefined );
	assert.equal( fileRun( { '0:': { styles: {} } } ).zoneStyle, undefined );
	assert.equal( fileRun( { '0:': { styles: {} }, '0:input': { form: { tag: 'input', type: 'file', nativeFile: false } } } ).zoneStyle, undefined );
} );

// A radio or checkbox group's root is a wrapper too, but one of its several inputs is not the group: nothing is read as its control.
const GROUP_DEFS = { defaultChecked: false, defaultValue: '' };
const groupDb = { prepare: () => ( { get: ( block, attr ) => ( 'sgs/form-field-radio' === block && attr in GROUP_DEFS ? { default_value: JSON.stringify( GROUP_DEFS[ attr ] ) } : undefined ) } ) };
const groupRun = ( inputs ) => {
	const node = { name: 'sgs/form-field-radio', attributes: {}, innerBlocks: [] };
	const targets = [ { id: '0:', slot: '' }, ...inputs.map( ( _, i ) => ( { id: `0:${ i }`, slot: `.sgs-form-field__group > label:nth-of-type(${ i + 1 }) > input` } ) ) ];
	const widths = { '0:': { styles: {} }, ...Object.fromEntries( inputs.map( ( form, i ) => [ `0:${ i }`, { form } ] ) ) };
	formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: node.name, targets, parent: null } ], flat: [ node ], refOf: () => 'n', reads: { widths: { 1440: widths } }, facts: {}, db: groupDb, component: null } );
	return node.attributes;
};

test( 'MUST FAIL: a radio group read at its wrapper takes neither defaultChecked nor defaultValue from its first input', () => {
	const attrs = groupRun( [ { tag: 'input', type: 'radio', checked: true, value: 'email' }, { tag: 'input', type: 'radio', checked: false, value: 'phone' } ] );
	assert.equal( attrs.defaultChecked, undefined );
	assert.equal( attrs.defaultValue, undefined );
	assert.equal( groupRun( [ { tag: 'input', type: 'radio', checked: true, value: 'email' } ] ).defaultChecked, undefined, 'one option alone is not the group either' );
} );

test( 'negative control: a file field with one file input still takes it as its control, a checkbox read as a file part does not', () => {
	assert.equal( fileRun( { '0:': { styles: {} }, '0:input': { form: { tag: 'input', type: 'file', nativeFile: true } } } ).zoneStyle, 'native' );
	assert.equal( fileRun( { '0:': { styles: {} }, '0:input': { form: { tag: 'input', type: 'checkbox', nativeFile: true } } } ).zoneStyle, undefined );
} );
