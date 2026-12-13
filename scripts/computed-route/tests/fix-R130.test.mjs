// R130: a multi-step form's own chrome (step count, saved-progress text, the note beside Next) is recognised, absorbed and
// recorded as the form's draftSlots, never left as stray text blocks. Fixture: tests/skeleton-form-steps.test.mjs.
// The multi-step form in the skeleton (Spec 48 FR-48-57; lib/skeleton-form-steps.mjs::formStepNodes,
// lib/skeleton-form-step-parts.mjs). A planted fact record holds a schema of three steps (two with fields, a review) and the
// rendered form shows the first step only, as a draft's step state does: its fields, a heading bound to the current step's
// record, the draft's step list, step count and Continue button. The proposal is sgs/form > sgs/form-step x2 + sgs/form-review,
// each step holding its schema fields (the rendered ones where the page drew them, the rest built from the schema by type),
// the bound heading in every step, and the step list, count and Continue absorbed (the form block draws them). The rules
// are the standing ones (data/skeleton-decisions.json) and the attribute checks the framework DB's.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { formStepNodes } from '../lib/skeleton-form-steps.mjs';
import { skeletonProblems } from '../lib/fill-skeleton.mjs';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { lintSkeleton } from '../lint.mjs';
import { chromeWrites, counterFormat } from '../lib/fill-form-buttons.mjs';
import { formWrites } from '../lib/fill-form.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const FACTS = loadFacts( { db, client: 'fixture-client', repo: REPO } );
const RULES = FACTS.decisions.rules;
const has = ( b, a ) => !! FACTS.attr( b, a );

const SCHEMA = () => [
	{ key: 'a', label: 'Your business', title: 'About you', note: 'Note A', fields: [
		{ name: 'kind', label: 'Kind', type: 'chips', req: true, options: [ 'Shop', 'Cafe' ] },
		{ name: 'tradingName', label: 'Trading name', req: true },
		{ name: 'companyNo', label: 'Company number', show: false, req: false },
		{ name: 'email', label: 'Email', type: 'email', hint: 'We reply here.' },
	] },
	{ key: 'b', label: 'How you order', title: 'Ordering', note: 'Note B', fields: [
		{ name: 'notes', label: 'Notes', type: 'textarea', hint: 'Anything else' },
		{ name: 'when', label: 'When', type: 'select', req: true, options: [ 'Weekly', 'Monthly' ] },
		{ name: 'extraHead', label: 'Credit details', type: 'heading', show: false },
		{ name: 'okay', type: 'check', req: true, text: 'I agree to a credit check' },
		{ name: 'same', type: 'check', text: 'Deliver here' },
		{ name: 'stars', label: 'Stars', type: 'rating' },
	] },
	{ key: 'review', label: 'Review', title: 'Check it', fields: [] },
];
const RECORD = ( steps = SCHEMA() ) => ( { logic: { statics: { Apply: { entries: [ { name: 'schema', source: 'getter', kind: 'array', length: steps.length, value: steps } ] } } } } );

// Nodes, each carrying `d` (what draftOf answers for it: its chips, holes, loop and handlers).
const nd = ( name, attributes = {}, innerBlocks = [], d = null, ref = null ) => ( { name, attributes, innerBlocks, ...( ref ? { draftRef: { tpl: ref } } : {} ), ...( d ? { d } : {} ) } );
const text = ( t, d ) => nd( 'sgs/text', { text: t }, [], d );
const tree = () => [ nd( 'sgs/form', {}, [
	text( 'Welcome' ),
	nd( 'sgs/container', {}, [
		nd( 'sgs/container', {}, [
			nd( 'sgs/label', { text: 'Step 1 of 3' } ),
			text( 'Saves as you go' ),
			nd( 'sgs/container', {}, [ text( '1' ), text( 'Your business', { holes: [ { where: 'text', path: 'st.label' } ], inLoop: true } ), text( '2' ), text( 'How you order', { inLoop: true } ), text( '3' ), text( 'Review', { inLoop: true } ) ] ),
		] ),
		nd( 'sgs/heading', { content: 'About you' }, [], { holes: [ { where: 'text', path: 'cur.title' } ] }, 'Root/23#0' ),
		nd( 'sgs/container', {}, [
			nd( 'sgs/form-field-tiles', {}, [], { chips: [ 'Shop', 'Cafe' ] }, 'Root/47#0' ),
			nd( 'sgs/form-field-text', { label: 'Trading name' }, [], null, 'Root/39#0' ),
			nd( 'sgs/form-field-email', { label: 'Email' }, [], null, 'Root/39#1' ),
			nd( 'sgs/form-field-text', { label: 'Promo code' }, [], null, 'Root/39#2' ),
			nd( 'sgs/form-field-text', { label: 'Trading name' }, [], null, 'Root/39#3' ),
			nd( 'sgs/form-field-tiles', {}, [], { chips: [ 'Red', 'Blue' ] }, 'Root/47#1' ),
			nd( 'sgs/form-field-text', { label: 'Credit details' }, [], null, 'Root/39#4' ),
		] ),
		nd( 'sgs/text', { text: 'Note A' }, [], { holes: [ { where: 'text', path: 'cur.note' } ] }, 'Root/70#0' ),
		nd( 'sgs/container', {}, [ text( 'Takes 5 minutes' ), nd( 'sgs/button', { label: 'Continue' }, [], { handlers: [ 'next' ] } ) ] ),
	] ),
	nd( 'sgs/button', { label: 'Call us' } ),
] ) ];
const run = ( t = tree(), o = {} ) => {
	const absorbed = [];
	const notes = [];
	const out = formStepNodes( t, { factRecord: o.record || RECORD(), surfaceKind: 'form', rules: o.rules || RULES, has, draftOf: ( n ) => n.d || null, absorb: ( n, reason, role ) => absorbed.push( { n, reason, role } ), note: ( x ) => notes.push( x ) } );
	return { out, form: out[ 0 ], steps: out[ 0 ].innerBlocks.filter( ( n ) => 'sgs/form-step' === n.name && ! n.innerBlocks.some( ( k ) => 'sgs/form-review' === k.name ) ), reviewStep: out[ 0 ].innerBlocks.find( ( n ) => 'sgs/form-step' === n.name && n.innerBlocks.some( ( k ) => 'sgs/form-review' === k.name ) ), absorbed, notes };
};
const names = ( list ) => list.map( ( n ) => n.name );
const REFS = { 'Step 1 of 3': 'Root/90#0', 'Saves as you go': 'Root/91#0', 'Takes 5 minutes': 'Root/92#0' };
const withRefs = ( t ) => {
	const walk = ( list ) => list.forEach( ( n ) => {
		const words = n.attributes?.text;
		REFS[ words ] && ( n.draftRef = { tpl: REFS[ words ] } );
		walk( n.innerBlocks || [] );
	} );
	walk( t );
	return t;
};
const build = () => {
	const t = withRefs( tree() );
	return formStepNodes( t, { factRecord: RECORD(), surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: () => {}, note: () => {} } )[ 0 ];
};
const flat = ( list, out = [] ) => {
	list.forEach( ( n ) => {
		out.push( n );
		flat( n.innerBlocks || [], out );
	} );
	return out;
};

test( 'the saved-progress text and the note beside Next are the form\'s chrome, not stray text blocks', () => {
	const form = build();
	const stray = flat( form.innerBlocks ).filter( ( n ) => 'sgs/text' === n.name && [ 'Saves as you go', 'Takes 5 minutes' ].includes( n.attributes?.text ) ).map( ( n ) => n.attributes.text );
	assert.deepEqual( stray, [], `stray text blocks left in the form: ${ JSON.stringify( stray ) }` );
} );

test( 'the form records the draft element of each absorbed chrome part (counter, saved-progress text, note) as a draftSlots finder', () => {
	const form = build();
	const recorded = Object.values( form.draftSlots || {} ).map( ( f ) => f.tpl ).sort();
	assert.deepEqual( recorded, [ 'Root/90#0', 'Root/91#0', 'Root/92#0' ], `form.draftSlots finders: ${ JSON.stringify( form.draftSlots ) }` );
} );

// ---- The roles are read by structure, not by words: a second form with other words and another layout. ----
// A "Page 2 of 3" count with a plain text beside it, and a note in the row of the "Go on" / "Return" buttons (their handlers name
// the move, not their words).
const second = ( { savedBound = false, noteRow = true, twoBacks = false } = {} ) => {
	const t = [ nd( 'sgs/form', {}, [
		nd( 'sgs/container', {}, [
			nd( 'sgs/container', {}, [
				nd( 'sgs/text', { text: 'Page 1 of 3' }, [], null, 'Q/10#0' ),
				nd( 'sgs/text', { text: 'Your answers are kept' }, [], savedBound ? { holes: [ { where: 'text', path: 'msg' } ] } : null, 'Q/11#0' ),
				nd( 'sgs/container', {}, [ text( '1' ), text( 'Your business', { inLoop: true } ), text( '2' ), text( 'How you order', { inLoop: true } ), text( '3' ), text( 'Review', { inLoop: true } ) ] ),
			] ),
			nd( 'sgs/heading', { content: 'About you' }, [], { holes: [ { where: 'text', path: 'cur.title' } ] }, 'Q/23#0' ),
			nd( 'sgs/container', {}, [
				nd( 'sgs/form-field-text', { label: 'Trading name' }, [], null, 'Q/39#0' ),
				nd( 'sgs/form-field-email', { label: 'Email' }, [], null, 'Q/39#1' ),
			] ),
			nd( 'sgs/container', {}, [
				...( noteRow ? [ nd( 'sgs/text', { text: 'Reply within a day' }, [], null, 'Q/12#0' ) ] : [] ),
				nd( 'sgs/button', { label: 'Go on' }, [], { handlers: [ 'forward' ] }, 'Q/13#0' ),
				nd( 'sgs/button', { label: 'Return' }, [], { handlers: [ 'prev' ] }, 'Q/14#0' ),
				...( twoBacks ? [ nd( 'sgs/button', { label: 'Return again' }, [], { handlers: [ 'prev' ] }, 'Q/15#0' ) ] : [] ),
			] ),
		] ),
		nd( 'sgs/text', { text: 'Reply within a day' }, [], null, 'Q/99#0' ),
	] ) ];
	return formStepNodes( t, { factRecord: RECORD(), surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: () => {}, note: () => {} } )[ 0 ];
};

test( 'MUST FAIL: a second form with other words records the counter, saved text, note and Next and Back buttons by where they sit', () => {
	const form = second();
	const strays = flat( form.innerBlocks ).filter( ( n ) => 'sgs/text' === n.name ).map( ( n ) => n.attributes.text );
	assert.ok( ! strays.includes( 'Page 1 of 3' ) && ! strays.includes( 'Your answers are kept' ), `stray chrome text: ${ JSON.stringify( strays ) }` );
	assert.deepEqual( Object.keys( form.draftSlots ).sort(), [ 'actions-note', 'next-button', 'prev-button', 'saved-notice', 'step-counter' ] );
	assert.deepEqual( form.draftSlots[ 'step-counter' ], { tpl: 'Q/10#0' } );
	assert.deepEqual( form.draftSlots[ 'saved-notice' ], { tpl: 'Q/11#0' } );
	assert.deepEqual( form.draftSlots[ 'actions-note' ], { tpl: 'Q/12#0' } );
	assert.deepEqual( form.draftSlots[ 'next-button' ], { tpl: 'Q/13#0' } );
	assert.deepEqual( form.draftSlots[ 'prev-button' ], { tpl: 'Q/14#0' } );
	assert.deepEqual( form.draftChrome, { count: 'Page 1 of 3', saved: 'Your answers are kept', note: 'Reply within a day', next: 'Go on', back: 'Return' } );
} );

test( 'NEGATIVE: a text outside the count and button rows, or bound to the draft\'s data, stays a text block', () => {
	const bound = second( { savedBound: true } );
	assert.ok( flat( bound.innerBlocks ).some( ( n ) => 'Your answers are kept' === n.attributes?.text ), 'a text with a hole is the draft\'s data, never the saved notice' );
	assert.equal( bound.draftSlots[ 'saved-notice' ], undefined );
	const loose = second( { noteRow: false } );
	assert.ok( flat( loose.innerBlocks ).some( ( n ) => 'Reply within a day' === n.attributes?.text ), 'the text outside every button row stays' );
	assert.equal( loose.draftSlots[ 'actions-note' ], undefined );
} );

test( 'NEGATIVE: two nodes of one role record the first only', () => {
	const form = second( { twoBacks: true } );
	assert.deepEqual( form.draftSlots[ 'prev-button' ], { tpl: 'Q/14#0' } );
	assert.equal( form.draftChrome.back, 'Return' );
} );

test( 'a part the calibration holds no slot for is a note, never a made-up slot', () => {
	const notes = [];
	const t = tree();
	withRefs( t );
	const form = formStepNodes( t, { factRecord: RECORD(), surfaceKind: 'form', rules: RULES, has, draftOf: ( n ) => n.d || null, absorb: () => {}, note: ( x ) => notes.push( x ), slotOf: ( part ) => ( 'saved-notice' === part ? null : part ) } )[ 0 ];
	assert.equal( form.draftSlots[ 'saved-notice' ], undefined );
	assert.ok( notes.some( ( x ) => /no slot for the saved-notice part/.test( x ) ), JSON.stringify( notes ) );
	assert.ok( form.draftSlots[ 'step-counter' ] );
} );

// ---- Fill writes the form's own settings from the recorded words (lib/fill-form-buttons.mjs::chromeWrites). ----
const DEFS = { stepCounter: false, stepCounterLabel: 'Step %1$d of %2$d', savedProgress: false, savedProgressLabel: 'Saves as you go', actionsNote: '' };
const def = ( attr ) => ( attr in DEFS ? { default: DEFS[ attr ] } : null );
const wr = ( chrome, attributes = {}, d = def ) => chromeWrites( { chrome, total: 3, attributes, def: d } );
const asMap = ( r ) => Object.fromEntries( r.writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: the count text gives the counter on with its wording, and the saved text and note give their settings', () => {
	assert.deepEqual( asMap( wr( { count: 'Page 1 of 3', saved: 'Autosaved', note: 'Takes 5 minutes' } ) ), { stepCounter: true, stepCounterLabel: 'Page %1$d of %2$d', savedProgress: true, savedProgressLabel: 'Autosaved', actionsNote: 'Takes 5 minutes' } );
	assert.equal( counterFormat( 'Step 2 of 3', 3 ).label, 'Step %1$d of %2$d' );
} );

test( 'NEGATIVE: wording equal to the block default, a node already holding it, a total that is not the step count and a block without the setting write nothing', () => {
	assert.deepEqual( asMap( wr( { count: 'Step 1 of 3', saved: 'Saves as you go' } ) ), { stepCounter: true, savedProgress: true }, 'a default wording is not written' );
	assert.deepEqual( wr( { note: 'Takes 5 minutes' }, { actionsNote: 'Takes 5 minutes' } ).writes, [] );
	const off = wr( { count: 'Step 1 of 9' } );
	assert.deepEqual( off.writes, [] );
	assert.ok( /not "<n> of 3"/.test( off.notes[ 0 ] ), off.notes[ 0 ] );
	const missing = wr( { note: 'Hi' }, {}, () => null );
	assert.deepEqual( missing.writes, [] );
	assert.equal( missing.unmapped[ 0 ].property, 'actionsNote' );
	assert.match( wr( { count: 'Step 1 of 3 · Business' } ).notes[ 0 ], /Business/ );
	assert.deepEqual( wr( {} ), { writes: [], unmapped: [], notes: [] } );
} );

test( 'MUST FAIL: the form pass writes the settings from the node\'s draftChrome, and nothing without it', () => {
	const held = new Set( Object.keys( DEFS ) );
	const dbf = { prepare: () => ( { get: ( block, attr ) => ( 'sgs/form' === block && held.has( attr ) ? { default_value: JSON.stringify( DEFS[ attr ] ) } : undefined ) } ) };
	const run = ( chrome ) => {
		const form = { name: 'sgs/form', attributes: {}, innerBlocks: [], ...( chrome ? { draftChrome: chrome } : {} ) };
		const out = formWrites( { nodes: [ { index: 0, name: 'sgs/form', targets: [] } ], flat: [ form ], refOf: () => 'form', reads: { widths: { 1440: {} } }, facts: RECORD(), db: dbf, component: null } );
		return { form, out };
	};
	const { form, out } = run( { count: 'Page 1 of 3', saved: 'Autosaved', note: 'Takes 5 minutes' } );
	assert.deepEqual( { stepCounter: form.attributes.stepCounter, stepCounterLabel: form.attributes.stepCounterLabel, savedProgressLabel: form.attributes.savedProgressLabel, actionsNote: form.attributes.actionsNote }, { stepCounter: true, stepCounterLabel: 'Page %1$d of %2$d', savedProgressLabel: 'Autosaved', actionsNote: 'Takes 5 minutes' } );
	assert.deepEqual( out.unmapped, [] );
	assert.deepEqual( run( null ).form.attributes, {}, 'no recorded chrome, no writes' );
} );
