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
import { skeletonProblems } from '../lib/fill-skeleton.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { recordView, staleInventoryProblem } from '../lib/skeleton-record.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const FACTS = loadFacts( { db, client: 'fixture-client', repo: REPO } );
const RULES = FACTS.decisions.rules;
const has = ( b, a ) => !! FACTS.attr( b, a );
const defW = ( attr ) => ( [ 'submitLabel', 'sendingLabel', 'actionsNote', 'savedProgress', 'savedProgressLabel', 'savedProgressSavedLabel', 'stepCounter', 'stepCounterLabel' ].includes( attr ) ? { default: '' } : null );
const asMapW = ( r ) => Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) );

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

test( 'MUST FAIL: the words of an absorbed part never wait on a calibrated slot: with no slot the look is not read (a note says so) but submit, sending and note words are still recorded', () => {
	const { form, notes } = enquiry( { slotOf: () => null } );
	assert.equal( form.draftSlots, undefined, 'no slot, no finder recorded' );
	assert.deepEqual( form.draftChrome, { submit: 'Send message', sending: 'Sending…', note: 'We reply within one working day.' }, 'the words are the draft\'s own; the wordless actions row records nothing without a slot' );
	assert.ok( notes.some( ( x ) => /no slot for the submit-button part/.test( x ) ), JSON.stringify( notes ) );
	assert.ok( notes.some( ( x ) => /no slot for the actions-note part/.test( x ) ), JSON.stringify( notes ) );
	assert.deepEqual( flat( form.innerBlocks ).filter( ( n ) => [ 'sgs/button', 'sgs/text' ].includes( n.name ) ), [], 'the button and the note are still the form\'s, not left as blocks' );
	assert.deepEqual( asMapW( chromeWrites( { chrome: form.draftChrome, total: 1, def: defW } ) ), { submitLabel: 'Send message', sendingLabel: 'Sending…', actionsNote: 'We reply within one working day.' }, 'Fill writes them with no slot' );
	const some = enquiry( { slotOf: ( p ) => ( 'submit-button' === p ? null : p ) } ).form;
	assert.equal( some.draftSlots[ 'submit-button' ], undefined, 'only the part with no slot loses its look' );
	assert.equal( some.draftChrome.submit, 'Send message' );
	assert.equal( some.draftSlots[ 'actions-note' ].tpl, 'Enq/41#0' );
	assert.equal( enquiry( { rowRef: null } ).form.draftSlots[ 'submit-actions' ], undefined, 'a row with no draft element records no look to read' );
} );

test( 'MUST FAIL: a multi-step form with no calibrated slots still records the step count, saved notice and note words', () => {
	const steps = [ { key: 'a', label: 'One', fields: [ { name: 'x', label: 'X' } ] }, { key: 'b', label: 'Two', fields: [ { name: 'y', label: 'Y' } ] } ];
	const record = { logic: { statics: { Apply: { entries: [ { name: 'schema', source: 'getter', kind: 'array', length: 2, value: steps } ] } } } };
	const t = [ nd( 'sgs/form', {}, [
		nd( 'sgs/form-field-text', { label: 'X' }, [], null, 'A/1#0' ),
		nd( 'sgs/text', { text: 'Step 1 of 2' }, [], null, 'A/5#0' ),
		nd( 'sgs/text', { text: 'Saves as you go' }, [], { stateText: { resting: 'Saves as you go', other: 'Progress saved' } }, 'A/6#0' ),
		nd( 'sgs/container', {}, [ nd( 'sgs/text', { text: 'No spam.' }, [], null, 'A/7#0' ), nd( 'sgs/button', { label: 'Apply now' }, [], SUBMIT, 'A/3#0' ) ], null, 'A/4#0' ),
	] ) ];
	const form = formStepNodes( t, { factRecord: record, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, slotOf: () => null } )[ 0 ];
	assert.equal( form.draftSlots, undefined );
	assert.deepEqual( { c: form.draftChrome.count, s: form.draftChrome.saved, o: form.draftChrome.savedOther, n: form.draftChrome.note, b: form.draftChrome.submit }, { c: 'Step 1 of 2', s: 'Saves as you go', o: 'Progress saved', n: 'No spam.', b: 'Apply now' } );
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
	const out = formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: 'sgs/form', targets: [ { id: 's#1', slot: 'S', finder: { tpl: 'E/42#0' } } ] }, { index: 1, name: 'sgs/button', targets: [ { id: 'b#1', slot: '', finder: { tpl: 'E/43#0' } } ] } ], flat: [ form, button ], refOf: () => 'n', reads, facts: {}, db: dbf( Object.keys( DEFS ) ), component: null } );
	assert.deepEqual( { l: form.attributes.submitLabel, s: form.attributes.sendingLabel, i: form.attributes.navIcon, w: form.attributes.navIconStrokeWidth }, { l: 'Send message', s: 'Sending…', i: 'arrow-right', w: undefined } );
	assert.equal( button.attributes.isSubmit, undefined, 'a button block never gets isSubmit from the cloner' );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( FORM_BLOCK_SETTINGS[ 'sgs/button' ], undefined );
	for ( const a of [ 'submitLabel', 'sendingLabel', 'navIcon', 'navIconSvg', 'navIconSize', 'navIconStrokeWidth', 'navIconGap' ] ) {
		assert.ok( FORM_BLOCK_SETTINGS[ 'sgs/form' ].includes( a ), `${ a } is listed as a setting Fill writes on the form` );
	}
} );

// ---- A record out of step with the inventory, and a submit button nothing absorbed. ----
const draftOfStale = ( recordTemplate, rendered ) => {
	const e = { key: 'C/9', parentKey: 'p', ...rendered };
	const n = nd( 'sgs/button', { label: 'Send message' }, [], null, 'C/9' );
	const ctx = formStepContext( { m: { byKey: { [ e.key ]: e }, blockKids: () => [], words: () => '', els: [], root: { key: 'root' } }, view: { entry: () => ( { template: recordTemplate } ), realTag: () => 'button' }, nodeOfKey: { [ e.key ]: n }, rowOf: {}, rows: [], rules: RULES, idxFor: () => SENDING } );
	return ctx.draftOf( n );
};
// The Eye Care contact form: the inventory (taken before the draft grew) names the Send button's template by a number that now belongs to
// the Thanks line beside it, a span inside an sc-if.
const THANKS = { key: 'D/698', component: 'D', tag: 'span', realTag: 'span', attrs: {}, words: 'Thanks. I will come back to you shortly.', holes: [], inFor: false, membership: { scFor: [], scIf: [ { key: 'D/697' } ] } };

test( 'MUST FAIL: a template of another tag than the rendered element is never read for it; the rendered type="submit" button submits', () => {
	const d = draftOfStale( THANKS, { tag: 'button', attrs: { type: 'submit', class: 'scpp' } } );
	assert.equal( d.submit, true, 'the rendered button is the form\'s Submit, not the Thanks span\'s template' );
	assert.equal( d.renderedSubmit, true );
	assert.equal( d.sending, undefined, 'no sending words are read from another element\'s template' );
	assert.deepEqual( d.holes, [] );
	const plain = draftOfStale( THANKS, { tag: 'button', attrs: { type: 'button' } } );
	assert.equal( plain.submit, undefined, 'a rendered button that is not type="submit" is no Submit' );
	const none = draftOfStale( undefined, { tag: 'button', attrs: { type: 'submit' } } );
	assert.deepEqual( [ none.submit, none.renderedSubmit ], [ true, true ], 'an element with no record entry is read from its rendered attributes' );
	const agree = draftOfStale( { ...THANKS, tag: 'button', realTag: 'button', attrs: { type: 'submit' }, words: 'Send' }, { tag: 'button', attrs: { type: 'submit' } } );
	assert.equal( agree.submit, true, 'a template of the same tag is read as before' );
} );

test( 'MUST FAIL: a submit button the form did not absorb is a named skeleton problem, never a silent plain button', () => {
	const copy = nd( 'sgs/button', { label: 'Send application' }, [], { ...SUBMIT, loops: [ 'L9' ] }, 'Car/71#0' );
	const second = nd( 'sgs/button', { label: 'Save draft' }, [], SUBMIT, 'Enq/43#0' );
	const { form } = enquiry( { rowExtra: [ second ] } );
	const kept = flat( form.innerBlocks ).find( ( n ) => 'Save draft' === n.attributes?.label );
	assert.match( kept.draftProblems[ 0 ], /"Save draft" is not absorbed as the form's Submit \(the form already has its Submit\)/ );
	const f2 = nd( 'sgs/form', {}, [ nd( 'sgs/form-field-text', { label: 'Name' }, [], null, 'Car/60#0' ), copy ], { loops: [] }, 'Car/50#0' );
	const out = formStepNodes( [ f2 ], { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: () => {}, note: () => {}, slotOf: ( p ) => p } );
	assert.match( flat( out ).find( ( n ) => 'sgs/button' === n.name ).draftProblems[ 0 ], /copy repeated by a loop the form is not in/ );
	const lines = skeletonProblems( out );
	assert.ok( lines.some( ( l ) => /sgs\/button\) the draft's type="submit" button "Send application" is not absorbed/.test( l ) ), JSON.stringify( lines ) );
	// Nothing to name when the button was absorbed, outside any form, or does not submit.
	assert.deepEqual( enquiry().form.draftProblems, undefined );
	assert.equal( flat( enquiry().out ).some( ( n ) => n.draftProblems ), false );
	const loose = formStepNodes( [ nd( 'sgs/container', {}, [ nd( 'sgs/button', { label: 'Subscribe' }, [], SUBMIT, 'X/1#0' ) ] ) ], { factRecord: {}, surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null } );
	assert.equal( flat( loose ).some( ( n ) => n.draftProblems ), false, 'a submit button in no form is a plain button on purpose' );
	const chip = nd( 'sgs/button', { label: 'Weekly' }, [], { handlers: [ 'pick' ] }, 'Enq/50#0' );
	assert.equal( flat( enquiry( { rowExtra: [ chip ] } ).out ).some( ( n ) => n.draftProblems ), false, 'a button that does not submit is no problem' );
} );

test( 'MUST FAIL: the record view lists a template of another tag than the rendered element as a disagreement, and an agreeing tag as none', () => {
	const entry = ( tag ) => ( { template: { tag, realTag: tag, realParent: null, attrs: {}, style: { static: [], holes: [] }, membership: { scFor: [], scIf: [] } } } );
	const view = recordView( { elements: { 'Root/698': entry( 'span' ), 'Root/699': entry( 'button' ), 'Root/701': entry( 'dc-import' ) } } );
	view.checkTag( { key: 'Root/698#0', template: 'Root', tpl: 698, tag: 'button' } );
	view.checkTag( { key: 'Root/699#0', template: 'Root', tpl: 699, tag: 'button' } );
	view.checkTag( { key: 'Root/700#0', template: 'Root', tpl: 700, tag: 'button' } );
	view.checkTag( { key: 'Root/701#0', template: 'Root', tpl: 701, tag: 'div' } );
	assert.deepEqual( view.disagreements, [ { key: 'Root/698', field: 'tag', record: 'span', render: 'button' } ] );
} );

test( 'MUST FAIL: tag disagreements between the inventory and the record are one named problem (the inventory is out of step with the draft), and none is none', () => {
	assert.equal( staleInventoryProblem( [] ), null );
	assert.equal( staleInventoryProblem( [ { key: 'D/1', field: 'parent', record: 'a', render: 'b' } ] ), null, 'a parent disagreement is not a tag one' );
	const p = staleInventoryProblem( [ { key: 'D/698', field: 'tag', record: 'span', render: 'button' }, { key: 'D/699', field: 'tag', record: 'div', render: 'a' } ] );
	assert.match( p, /2 inventory elements are a different tag from the fact record's template/ );
	assert.match( p, /D\/698 is a button but its template is a span/ );
	assert.match( p, /take the inventory again/ );
} );

// The proposal end to end, for a contact form whose inventory is out of step with its fact record: the Send button's template number is
// the Thanks span's now.
function staleSurface() {
	const elements = [];
	const recs = {};
	let n = 0;
	const add = ( tag, o, parentKey, depth, chain, kids = [], recTag = tag ) => {
		const id = ++n;
		const key = `Root/${ id }#0`;
		const tk = `Root/${ id }`;
		const words = o.words || '';
		const el = { key, parentKey, depth, tag, template: 'Root', tpl: id, attrs: o.attrs || {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ id }">${ words }</${ tag }>`,
			box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: id * 30, w: 300, h: 20 } ] ) ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {} };
		elements.push( el );
		recs[ tk ] = { template: { key: tk, component: 'Root', n: String( id ), tag: recTag, realTag: recTag, attrs: 'span' === recTag ? {} : o.attrs || {}, style: { static: [], holes: [] }, pseudo: {}, holes: [], parent: chain[ 0 ] || null, realParent: chain[ 0 ] || null, parentChain: chain, membership: { scIf: [], scFor: [], dcImport: [] }, own: {}, inHelmet: false, inFor: false, ref: null, hooks: {}, events: [], words: '', srcLine: 1 }, logic: { holes: {} }, surfaces: [], instances: [], fingerprint: {} };
		const texts = kids.map( ( [ t, ko, kk, rt ] ) => add( t, ko, key, depth + 1, [ tk, ...chain ], kk, rt ) );
		el.allText = [ words, ...texts ].filter( Boolean ).join( ' ' );
		return el.allText;
	};
	add( 'div', {}, null, 0, [], [
		[ 'div', {}, [ [ 'label', { words: 'Name' } ], [ 'input', { attrs: { type: 'text' } } ] ] ],
		[ 'button', { words: 'Send message', attrs: { type: 'submit' } }, [], 'span' ],
	] );
	const record = { schema: '1', client: 'fixture-client', elements: recs, surfaces: {}, sources: { files: {} } };
	return { inventory: { checks: {}, source: 'fixture', root: 'div', generated: 'fixture', elements }, record };
}

test( 'MUST FAIL: a proposal from an inventory out of step with the record still makes the rendered Send button the form\'s Submit, and names the stale inventory', () => {
	const s = staleSurface();
	const r = proposeSkeleton( { inventory: s.inventory, facts: loadFacts( { db, client: 'fixture-client', repo: REPO } ), surface: 'fixture', surfaceKind: 'form', surfaceName: 'Fixture', motion: new Set(), db, factRecord: s.record, openers: {} } );
	const form = flat( r.skeleton ).find( ( x ) => 'sgs/form' === x.name );
	assert.equal( form.draftChrome?.submit, 'Send message', 'the rendered type="submit" button is the form\'s Submit' );
	assert.deepEqual( flat( r.skeleton ).filter( ( x ) => 'sgs/button' === x.name ), [], 'no plain button that submits nothing is left' );
	assert.ok( r.problems.some( ( p ) => /1 inventory elements are a different tag from the fact record's template \(Root\/5 is a button but its template is a span\)/.test( p ) ), JSON.stringify( r.problems ) );
	assert.deepEqual( r.proposal.recordDisagreements.filter( ( d ) => 'tag' === d.field ).map( ( d ) => d.key ), [ 'Root/5' ] );
} );
