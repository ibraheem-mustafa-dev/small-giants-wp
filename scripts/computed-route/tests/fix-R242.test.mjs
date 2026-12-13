// R242: a cloned form's submit button is the form's own Submit button (Spec 48 FR-48-57, Spec 04 "Submit button and layout"). The
// skeleton absorbs the draft's submit button, the note beside it and the row that held only those, in a single-step form as in a
// multi-step one, and records them as the form's parts (submit-button, actions-note, submit-actions); Fill writes the form's
// `submitLabel`, `sendingLabel` and button icon from them, and its look reaches the form's submit settings through the part pairing.
// No `sgs/button` with `isSubmit` is proposed or written for a form's submit; a submit button outside any form stays a button.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { formStepNodes, formStepContext } from '../lib/skeleton-form-steps.mjs';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { chromeWrites, submitIconWrites } from '../lib/fill-form-buttons.mjs';
import { navIconOf } from '../lib/fill-icon.mjs';
import { parseLogic } from '../lib/intake-ast.mjs';
import { formWrites, FORM_BLOCK_SETTINGS } from '../lib/fill-form.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const FACTS = loadFacts( { db, client: 'fixture-client', repo: REPO } );
const RULES = FACTS.decisions.rules;
const has = ( b, a ) => !! FACTS.attr( b, a );

// Nodes carry `d` (what draftOf answers for them) and a draftRef.
const nd = ( name, attributes = {}, innerBlocks = [], d = null, ref = null ) => ( { name, attributes, innerBlocks, ...( ref ? { draftRef: { tpl: ref } } : {} ), ...( d ? { d } : {} ) } );
const flat = ( list, out = [] ) => {
	list.forEach( ( n ) => {
		out.push( n );
		flat( n.innerBlocks || [], out );
	} );
	return out;
};
const SUBMIT = { submit: true };
// The single-step form of the Indus enquiry: fields, then a row holding the note and the submit button.
const enquiry = ( { button = nd( 'sgs/button', { label: 'Send message' }, [], { ...SUBMIT, sending: { sending: 'Sending…', resting: 'Send message' } }, 'Enq/42#0' ), rowExtra = [], rowRef = 'Enq/40#0', slotOf = ( p ) => p } = {} ) => {
	const t = [ nd( 'sgs/container', {}, [ nd( 'sgs/form', {}, [
		nd( 'sgs/form-field-text', { label: 'Your name' }, [], null, 'Enq/26#0' ),
		nd( 'sgs/form-field-email', { label: 'Email' }, [], null, 'Enq/26#1' ),
		nd( 'sgs/container', {}, [ nd( 'sgs/text', { text: 'We reply within one working day.' }, [], null, 'Enq/41#0' ), button, ...rowExtra ], null, rowRef ),
	] ) ] ) ];
	const absorbed = [];
	const notes = [];
	const out = formStepNodes( t, { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: ( n, reason, role ) => absorbed.push( { n, reason, role } ), note: ( x ) => notes.push( x ), slotOf } );
	return { out, form: flat( out ).find( ( n ) => 'sgs/form' === n.name ), absorbed, notes };
};

test( 'MUST FAIL: a single-step form\'s submit button is absorbed as the form\'s own Submit, with its note and row, and no sgs/button is proposed', () => {
	const { form, absorbed } = enquiry();
	assert.deepEqual( flat( form.innerBlocks ).filter( ( n ) => 'sgs/button' === n.name ), [], 'no button block stands for the form\'s submit' );
	assert.deepEqual( flat( form.innerBlocks ).filter( ( n ) => 'sgs/text' === n.name ), [], 'the note beside it is the form\'s note' );
	assert.deepEqual( form.draftSlots, { 'submit-button': { tpl: 'Enq/42#0' }, 'actions-note': { tpl: 'Enq/41#0' }, 'submit-actions': { tpl: 'Enq/40#0' } } );
	assert.deepEqual( form.draftChrome, { submit: 'Send message', submitSlot: 'submit-button', sending: 'Sending…', note: 'We reply within one working day.', actions: '' } );
	assert.deepEqual( absorbed.map( ( a ) => a.role ).sort(), [ 'actions', 'note', 'submit' ] );
	assert.ok( absorbed.every( ( a ) => a.reason ), 'each absorbed row is settled with a reason' );
} );

test( 'NEGATIVE: a submit button outside any form stays a button block, and a button that does not submit stays in the form', () => {
	const t = [ nd( 'sgs/container', {}, [ nd( 'sgs/button', { label: 'Subscribe' }, [], SUBMIT, 'X/1#0' ) ] ) ];
	const out = formStepNodes( t, { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null } );
	assert.equal( flat( out ).filter( ( n ) => 'sgs/button' === n.name ).length, 1, 'no form above it: nothing absorbs it' );
	const chip = nd( 'sgs/button', { label: 'Weekly' }, [], { handlers: [ 'pick' ] }, 'Enq/50#0' );
	const { form } = enquiry( { rowExtra: [ chip ] } );
	assert.deepEqual( flat( form.innerBlocks ).filter( ( n ) => 'sgs/button' === n.name ).map( ( n ) => n.attributes.label ), [ 'Weekly' ], 'a button that does not submit is not the Submit' );
	assert.deepEqual( form.draftSlots, { 'submit-button': { tpl: 'Enq/42#0' }, 'actions-note': { tpl: 'Enq/41#0' } }, 'the row still holds the chip, so it is not the form\'s actions row' );
} );

test( 'NEGATIVE: a second submit button of one form stays; a form with no submit button and a linked form change nothing', () => {
	const second = nd( 'sgs/button', { label: 'Save draft' }, [], SUBMIT, 'Enq/43#0' );
	const { form } = enquiry( { rowExtra: [ second ] } );
	assert.equal( form.draftChrome.submit, 'Send message', 'the first submit button is the form\'s' );
	assert.ok( flat( form.innerBlocks ).some( ( n ) => 'Save draft' === n.attributes?.label ), 'the second stays as a button block' );
	const none = [ nd( 'sgs/form', {}, [ nd( 'sgs/form-field-text', { label: 'Name' }, [], null, 'Q/1#0' ), nd( 'sgs/text', { text: 'Hello' }, [], null, 'Q/2#0' ) ] ) ];
	const out = formStepNodes( none, { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null } );
	assert.equal( out[ 0 ].draftSlots, undefined );
	assert.equal( flat( out ).filter( ( n ) => 'sgs/text' === n.name ).length, 1, 'a text in no button row is no note' );
	const linked = [ nd( 'sgs/form', { formIsLinked: 'x' }, [ nd( 'sgs/button', { label: 'Go' }, [], SUBMIT, 'L/1#0' ) ] ) ];
	assert.equal( flat( formStepNodes( linked, { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null } ) ).filter( ( n ) => 'sgs/button' === n.name ).length, 1, 'a linked form holds nothing of its own' );
} );

test( 'MUST FAIL: a submit button in the loop the form itself is drawn in is the form\'s Submit; one in another loop is a copy and stays', () => {
	const make = ( formLoops, buttonLoops ) => {
		const button = nd( 'sgs/button', { label: 'Send application' }, [], { ...SUBMIT, loops: buttonLoops }, 'Car/71#0' );
		const form = nd( 'sgs/form', {}, [ nd( 'sgs/form-field-text', { label: 'Name' }, [], null, 'Car/60#0' ), button ], { loops: formLoops }, 'Car/50#0' );
		const out = formStepNodes( [ form ], { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: () => {}, note: () => {}, slotOf: ( p ) => p } );
		return out[ 0 ];
	};
	const same = make( [ 'L343' ], [ 'L343' ] );
	assert.equal( same.draftChrome.submit, 'Send application', 'the form is drawn once per list item, so is its button: the same loop' );
	assert.deepEqual( flat( same.innerBlocks ).filter( ( n ) => 'sgs/button' === n.name ), [] );
	const other = make( [], [ 'L9' ] );
	assert.equal( other.draftChrome, undefined, 'a button repeated by a loop the form is not in is a copy' );
	assert.equal( flat( other.innerBlocks ).filter( ( n ) => 'sgs/button' === n.name ).length, 1 );
	assert.equal( make( [ 'L343' ], [ 'L343', 'L9' ] ).draftChrome, undefined, 'a second loop the form is not in makes it a copy too' );
} );

test( 'a part the calibration holds no slot for is a note, never a made-up slot; a row with no draft element records no actions part', () => {
	const { form, notes } = enquiry( { slotOf: ( p ) => ( 'submit-button' === p ? null : p ) } );
	assert.equal( form.draftSlots[ 'submit-button' ], undefined );
	assert.equal( form.draftChrome.submit, undefined );
	assert.ok( notes.some( ( x ) => /no slot for the submit-button part/.test( x ) ), JSON.stringify( notes ) );
	assert.equal( enquiry( { rowRef: null } ).form.draftSlots[ 'submit-actions' ], undefined, 'no draft element, nothing to read' );
} );

test( 'NEGATIVE: a wrapper that only held the actions row is not the actions row', () => {
	const t = [ nd( 'sgs/form', {}, [
		nd( 'sgs/form-field-text', { label: 'Your name' }, [], null, 'Enq/26#0' ),
		nd( 'sgs/container', {}, [ nd( 'sgs/container', {}, [ nd( 'sgs/button', { label: 'Send' }, [], SUBMIT, 'Enq/42#0' ) ], null, 'Enq/40#0' ) ], null, 'Enq/39#0' ),
	] ) ];
	const absorbed = [];
	const out = formStepNodes( t, { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: ( n, reason, role ) => absorbed.push( { ref: n.draftRef?.tpl, role } ), note: () => {}, slotOf: ( p ) => p } );
	assert.equal( out[ 0 ].draftSlots[ 'submit-actions' ].tpl, 'Enq/40#0', 'the row that held the button, not the wrapper around it' );
	assert.deepEqual( absorbed.filter( ( a ) => 'actions' === a.role ).map( ( a ) => a.ref ), [ 'Enq/40#0' ], 'only the row is settled as the actions row' );
	assert.deepEqual( flat( out[ 0 ].innerBlocks ).map( ( n ) => n.name ), [ 'sgs/form-field-text' ], 'the emptied wrapper goes too' );
} );

test( 'MUST FAIL: a multi-step form\'s separate submit button is its Submit too, and a Next button is never one', () => {
	const steps = [ { key: 'a', label: 'One', fields: [ { name: 'x', label: 'X' } ] }, { key: 'b', label: 'Two', fields: [ { name: 'y', label: 'Y' } ] } ];
	const record = { logic: { statics: { Apply: { entries: [ { name: 'schema', source: 'getter', kind: 'array', length: 2, value: steps } ] } } } };
	const t = [ nd( 'sgs/form', {}, [
		nd( 'sgs/form-field-text', { label: 'X' }, [], null, 'A/1#0' ),
		nd( 'sgs/container', {}, [ nd( 'sgs/button', { label: 'Continue' }, [], { handlers: [ 'next' ], submit: true }, 'A/2#0' ), nd( 'sgs/button', { label: 'Apply now' }, [], SUBMIT, 'A/3#0' ) ], null, 'A/4#0' ),
	] ) ];
	const form = formStepNodes( t, { factRecord: record, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null } )[ 0 ];
	assert.equal( form.draftSlots[ 'next-button' ].tpl, 'A/2#0', 'a button that moves between steps is Next, whatever its type' );
	assert.equal( form.draftSlots[ 'submit-button' ].tpl, 'A/3#0' );
	assert.equal( form.draftChrome.submit, 'Apply now' );
	assert.deepEqual( flat( form.innerBlocks ).filter( ( n ) => 'sgs/button' === n.name ), [] );
} );

// ---- formStepContext reads which draft elements submit their form, and the words they show while sending. ----
const SENDING = parseLogic( "class C { go = () => { this.setState({ sending: true }); setTimeout(() => this.setState({ sending: false }), 900); }; renderVals() { const { sending } = this.state; return { sendLabel: sending ? 'Sending…' : 'Send message' }; } }" );
const draftOf = ( attrs, { holes = [], inFor = false, words = 'Send' } = {} ) => {
	const e = { key: 'C/9', parentKey: 'p', template: { key: 'C/9', component: 'C', tag: 'button', realTag: 'button', attrs, words, holes, inFor, membership: { scFor: [] } } };
	const n = nd( 'sgs/button', { label: 'Send' }, [], null, 'C/9' );
	const ctx = formStepContext( { m: { byKey: { [ e.key ]: e }, blockKids: () => [], words: () => '', els: [], root: { key: 'root' } }, view: { entry: ( x ) => x, realTag: () => 'button' }, nodeOfKey: { [ e.key ]: n }, rowOf: {}, rows: [], rules: RULES, idxFor: () => SENDING } );
	return ctx.draftOf( n );
};
const TEXT = [ { id: 'text#0', where: 'text', path: 'sendLabel', expr: 'sendLabel' } ];

test( 'MUST FAIL: a type="submit" button, and a button with no type and no click handler, submit their form; the sending words come from the draft\'s logic', () => {
	assert.equal( draftOf( { type: 'submit' } ).submit, true );
	assert.equal( draftOf( {} ).submit, true, 'a button in a form submits by default' );
	assert.deepEqual( draftOf( { type: 'submit' }, { holes: TEXT, words: '{{ sendLabel }}' } ).sending, { sending: 'Sending…', resting: 'Send message' } );
} );

test( 'NEGATIVE: type="button", a click handler without a type, a loop copy and a non-button do not submit', () => {
	assert.equal( draftOf( { type: 'button' } ).submit, undefined );
	assert.equal( draftOf( { onClick: '{{ pick }}' } ).submit, undefined );
	assert.deepEqual( draftOf( { type: 'submit' }, { inFor: true } ).loops, [ 'loop' ], 'a button in a loop says so: absorbChrome keeps a copy' );
	assert.equal( draftOf( { type: 'submit' } ).loops, undefined );
	assert.equal( draftOf( { type: 'submit' } ).sending, undefined, 'a plain label has no sending words' );
} );

// ---- Fill: the form's own settings from the recorded words and the icon the draft's button holds. ----
const DEFS = { submitLabel: 'Submit', sendingLabel: undefined, navIcon: '', navIconSvg: '', navIconSize: 18, navIconGap: '10px', navIconStrokeWidth: '', actionsNote: '' };
const def = ( attr ) => ( attr in DEFS ? { default: DEFS[ attr ] } : null );
const asMap = ( r ) => Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: the recorded Submit words give submitLabel and sendingLabel, each only when it differs from the form\'s own', () => {
	assert.deepEqual( asMap( chromeWrites( { chrome: { submit: 'Send message', sending: 'Sending…' }, total: 1, def } ) ), { submitLabel: 'Send message', sendingLabel: 'Sending…' } );
	assert.deepEqual( asMap( chromeWrites( { chrome: { submit: 'Submit' }, total: 1, def } ) ), {}, 'the block\'s own word is not written' );
	assert.deepEqual( chromeWrites( { chrome: { submit: 'Send message' }, total: 1, attributes: { submitLabel: 'Send message' }, def } ).writes, [] );
	assert.equal( chromeWrites( { chrome: { sending: 'x' }, total: 1, def: () => null } ).unmapped[ 0 ].property, 'sendingLabel' );
} );

// The Indus enquiry's arrow (one path, a short arrowhead: no Lucide icon draws it) and Lucide's own arrow-right (two paths, stroke 2).
// The route's read puts each drawing element's resolved paint on the element itself, as the second does.
const ARROW = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const LUCIDE = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="m12 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const snapOf = ( markup, { size = 18, width = 2.2, gap = '10px' } = {} ) => ( { svg: { markup }, stroke: { width, viewBox: [ 24, 24 ], size: [ size, size ], nonScaling: false }, styles: { 'column-gap': gap } } );

test( 'MUST FAIL: a Lucide icon on the draft\'s button is the form\'s navIcon; any other drawing is its navIconSvg; the form\'s own size, stroke and gap are not written', () => {
	assert.equal( navIconOf( LUCIDE ).slug, 'arrow-right' );
	assert.deepEqual( asMap( submitIconWrites( { snap: snapOf( LUCIDE, { size: 20, width: 2 } ), def } ) ), { navIcon: 'arrow-right', navIconSize: 20 } );
	const custom = navIconOf( ARROW );
	assert.equal( custom.slug, undefined );
	assert.match( custom.svg, /^<svg [^>]*viewBox="0 0 24 24"[^>]*><path d="M5 12h14M13 6l6 6-6 6"><\/path><\/svg>$|^<svg [^>]*viewBox="0 0 24 24"[^>]*><path d="M5 12h14M13 6l6 6-6 6"\/><\/svg>$/, custom.svg );
	const w = asMap( submitIconWrites( { snap: snapOf( ARROW ), def } ) );
	assert.deepEqual( Object.keys( w ).sort(), [ 'navIconStrokeWidth', 'navIconSvg' ] );
	assert.equal( w.navIconStrokeWidth, 2.2 );
	assert.deepEqual( asMap( submitIconWrites( { snap: snapOf( LUCIDE, { size: 22, width: 2.4, gap: '6px' } ), def } ) ), { navIcon: 'arrow-right', navIconSize: 22, navIconStrokeWidth: 2.4, navIconGap: '6px' } );
} );

test( 'NEGATIVE: no icon, markup that holds no drawing, and a form without the settings write no icon; a stroke of 2 is the icon\'s own', () => {
	assert.deepEqual( submitIconWrites( { snap: { svg: null }, def } ), { writes: [], unmapped: [], notes: [] } );
	const empty = submitIconWrites( { snap: snapOf( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>x</title></svg>' ), def } );
	assert.deepEqual( empty.writes, [] );
	assert.equal( empty.unmapped[ 0 ].property, 'navIcon' );
	assert.equal( submitIconWrites( { snap: snapOf( LUCIDE ), def: () => null } ).unmapped[ 0 ].property, 'navIcon' );
	assert.deepEqual( asMap( submitIconWrites( { snap: snapOf( LUCIDE, { width: 2 } ), def } ) ), { navIcon: 'arrow-right' } );
	assert.deepEqual( asMap( submitIconWrites( { snap: { ...snapOf( LUCIDE ), stroke: null }, def } ) ), { navIcon: 'arrow-right' }, 'no stroke read, no size or width written' );
} );

const dbf = ( held ) => ( { prepare: () => ( { get: ( block, attr ) => ( 'sgs/form' === block && held.includes( attr ) ? { default_value: JSON.stringify( DEFS[ attr ] ?? null ) } : undefined ) } ) } );
test( 'MUST FAIL: the form pass writes the Submit words and icon on the form, and no isSubmit on any button block', () => {
	const form = { name: 'sgs/form', attributes: {}, innerBlocks: [], draftChrome: { submit: 'Send message', submitSlot: 'S', sending: 'Sending…' } };
	const button = { name: 'sgs/button', attributes: { label: 'Go' }, innerBlocks: [] };
	const reads = { widths: { 1440: { 's#1': snapOf( LUCIDE, { size: 18, width: 2 } ), 'b#1': { form: { tag: 'button', type: 'submit' } } } } };
	const out = formWrites( { nodes: [ { index: 0, name: 'sgs/form', targets: [ { id: 's#1', slot: 'S', finder: { tpl: 'E/42#0' } } ] }, { index: 1, name: 'sgs/button', targets: [ { id: 'b#1', slot: '', finder: { tpl: 'E/43#0' } } ] } ], flat: [ form, button ], refOf: () => 'n', reads, facts: {}, db: dbf( Object.keys( DEFS ) ), component: null } );
	assert.deepEqual( { l: form.attributes.submitLabel, s: form.attributes.sendingLabel, i: form.attributes.navIcon, w: form.attributes.navIconStrokeWidth }, { l: 'Send message', s: 'Sending…', i: 'arrow-right', w: undefined } );
	assert.equal( button.attributes.isSubmit, undefined, 'a button block never gets isSubmit from the cloner' );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( FORM_BLOCK_SETTINGS[ 'sgs/button' ], undefined );
	for ( const a of [ 'submitLabel', 'sendingLabel', 'navIcon', 'navIconSvg', 'navIconSize', 'navIconStrokeWidth', 'navIconGap' ] ) {
		assert.ok( FORM_BLOCK_SETTINGS[ 'sgs/form' ].includes( a ), `${ a } is listed as a setting Fill writes on the form` );
	}
} );
