// A later form step's fields read their look on the step that shows them (lib/fill-form-steps-read.mjs).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { stepKeys, steppedForms, fieldWords, conditionPress, discoverFormSteps } from '../lib/fill-form-steps-read.mjs';
import { conditionsFromSource } from '../lib/fill-form-schema.mjs';

let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( async () => {
	await browser?.close();
} );

const RECORDS = [
	{ kind: 'form-step', dc: 'Apply', states: [ { name: 'active', state_keys: { step: 1 } } ] },
	{ kind: 'form-step', dc: 'Apply', states: [ { name: 'active', state_keys: { step: 0 } } ] },
	{ kind: 'form-step', dc: 'Other', states: [ { name: 'active', state_keys: { step: 2 } } ] },
];

const field = ( name, label, draft = null ) => ( { name: `sgs/form-field-${ name }`, label, draft } );
// form > [ step > fields ]: the records lib/fill-skeleton.mjs::skeletonNodes gives.
const build = ( steps ) => {
	const nodes = [];
	const add = ( name, node, parent ) => {
		const rec = { index: nodes.length, name, node, parent, children: [], targets: node.draftRef ? [ { id: `${ nodes.length }:`, index: nodes.length, slot: '', finder: node.draftRef, scoped: false } ] : [] };
		nodes.push( rec );
		null !== parent && nodes[ parent ].children.push( rec.index );
		return rec.index;
	};
	const form = add( 'sgs/form', { draftRef: { tpl: 'Root>Apply@9#0/1#0' } }, null );
	for ( const fields of steps ) {
		const step = add( 'sgs/form-step', {}, form );
		fields.forEach( ( f ) => add( f.name, { attributes: f.name.endsWith( 'checkbox' ) ? { options: [ { label: f.label } ] } : { label: f.label }, ...( f.draft ? { draftRef: { tpl: f.draft } } : {} ) }, step ) );
	}
	return nodes;
};

test( 'the step keys of a component come from its form-step records, in step order', () => {
	assert.deepEqual( stepKeys( RECORDS, 'Apply' ), [ { step: 0 }, { step: 1 } ] );
	assert.deepEqual( stepKeys( RECORDS, 'Nothing' ), [] );
} );

test( 'a tick box, which has no label, is found by its own words', () => {
	assert.deepEqual( fieldWords( { attributes: { label: 'Town' } } ), { id: 'Town', label: 'Town' } );
	assert.deepEqual( fieldWords( { attributes: { options: [ { label: 'Same address' } ] } } ), { id: 'Same address', tick: 'Same address' } );
} );

// A draft stand-in: one template per control, step 2 rendering a second text control (template 39), a chips row (47) whose
// chips are template 48, a label wearing an "Optional" tag (template 54), and a ticked and an unticked tick box.
const PAGE = `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { step: 0 }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
function draw() {
	host.innerHTML = logic.state.step === 0
		? '<label data-dc-tpl="53" for="a">Name</label><input data-dc-tpl="39" id="a"><label data-dc-tpl="53">Kind</label><div data-dc-tpl="47"><button data-dc-tpl="48">x</button></div>'
		: '<label data-dc-tpl="53" for="b">Town<span data-dc-tpl="54">Optional</span></label><input data-dc-tpl="39" id="b"><button data-dc-tpl="81">Back</button><button role="checkbox" aria-checked="true" data-dc-tpl="60">Same address</button><button role="checkbox" aria-checked="false" data-dc-tpl="61">I agree</button><label data-dc-tpl="53">Days</label><div data-dc-tpl="47"><button data-dc-tpl="48">Mon</button><button data-dc-tpl="48">Tue</button></div>';
}
draw();
</script></body>`;

test( 'MUST FAIL WITHOUT THE READER: a later step\'s fields get targets read on that step, and the optional tag goes to the form', async () => {
	const url = `data:text/html;base64,${ Buffer.from( PAGE ).toString( 'base64' ) }`;
	const nodes = build( [
		[ field( 'text', 'Name', 'Root>Apply@9#0/39#0' ), field( 'tiles', 'Kind', 'Root>Apply@9#0/47#0' ), field( 'text', 'Company number' ) ],
		[ field( 'text', 'Town' ), field( 'tiles', 'Days' ), field( 'text', 'Not drawn' ), field( 'checkbox', 'Same address' ), field( 'checkbox', 'I agree' ) ],
	] );
	// The stamped stand-in draws component Root, so the donors' keys are the ones tplKeyOf gives there.
	for ( const rec of nodes ) {
		rec.targets.forEach( ( t ) => ( t.finder = { tpl: t.finder.tpl.replace( /.*\//, 'Root/' ) } ) );
	}
	nodes[ 3 ].targets.push( { id: '3:.tile', index: 3, slot: '.tile', finder: { tpl: 'Root/48#0' }, scoped: true, state: null } );
	const calFor = () => ( { settings: { optionalColour: { slot: '.optional' }, prevColourText: { slot: '.prev' } } } );
	const facts = { elements: { back: { template: { key: 'Apply/81', tag: 'button', words: 'Back', attrs: { onClick: '{{ back }}' } } } } };
	const out = await discoverFormSteps( { nodes, calFor, records: RECORDS, facts, rootComponent: 'Apply', read: { url, headless: true } } );
	const [ form, , name, , company, , town, days, missing, ticked, unticked ] = nodes;
	const shape = ( rec ) => rec.targets.map( ( t ) => [ t.slot, t.finder.tpl, t.reveal?.keys?.step ?? null, !! t.lookOnly ] );
	assert.deepEqual( shape( town ), [ [ '', 'Root/39#0', 1, true ], [ '.sgs-form-field__input', 'Root/39#0', 1, true ] ], out.notes.join( '; ' ) );
	assert.deepEqual( shape( days ), [ [ '', 'Root/47#0', 1, true ], [ '.tile', 'Root/48#0', 1, true ] ], 'the donor\'s part, at the same template inside this control' );
	assert.deepEqual( shape( company ), [ [ '', 'Root/39#0', null, true ] ], 'a field no step shows takes the first read field of its block' );
	assert.deepEqual( shape( missing ), shape( company ) );
	assert.deepEqual( shape( unticked ), [ [ '.sgs-form-field__option', 'Root/61#0', 1, true ] ], 'a tick box is read at its option row' );
	assert.deepEqual( shape( ticked ), [ [ '.sgs-form-field__option', 'Root/61#0', 1, true ] ], 'a ticked box the press does not untick takes the look of an unticked one' );
	assert.deepEqual( shape( name ), [ [ '', 'Root/39#0', null, false ] ], 'a read field keeps its own targets' );
	assert.deepEqual( form.targets.filter( ( t ) => '.prev' === t.slot ).map( ( t ) => [ t.finder.tpl, t.reveal.keys.step, t.lookOnly ] ), [ [ 'Root/81#0', 1, true ] ], 'the Previous button is read from the draft\'s Back button, on the step that shows it' );
	assert.deepEqual( form.targets.filter( ( t ) => '.optional' === t.slot ).map( ( t ) => [ t.finder.tpl, t.reveal.keys.step ] ), [ [ 'Root/54#0', 1 ] ] );
} );

test( 'MUST PASS: a form of one step, or one whose later fields are all drawn, opens nothing', async () => {
	const nodes = build( [ [ field( 'text', 'Name' ) ] ] );
	assert.equal( steppedForms( nodes ).length, 0 );
	const two = build( [ [ field( 'text', 'Name', 'Root/39#0' ) ], [ field( 'text', 'Town', 'Root/39#1' ) ] ] );
	// A url that cannot load would throw if the page were opened.
	assert.deepEqual( await discoverFormSteps( { nodes: two, calFor: () => null, records: RECORDS, read: { url: 'http://127.0.0.1:1/' } } ), { notes: [] } );
} );

// Two steps with a Next button (template 85) that is the Submit on the last one; a heading shown while a tick box is unticked
// and one shown while a chip is chosen. Next marks the page as submitted, which nothing may do.
const CONDITIONS_PAGE = `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { step: 0, same: true, pay: '' }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
function draw() {
	const s = logic.state;
	const head = (t) => '<span data-dc-tpl="31">' + t + '</span>';
	host.innerHTML = (s.step === 0
		? '<label data-dc-tpl="53" for="a">Name</label><input data-dc-tpl="39" id="a"><button type="button" role="checkbox" aria-checked="' + s.same + '" data-dc-tpl="60">Deliver here</button>' + (s.same ? '' : head('Delivery address'))
		: '<label data-dc-tpl="53">Payment</label><div data-dc-tpl="47"><button type="button" data-dc-tpl="48">Card</button><button type="button" data-dc-tpl="48">Credit</button></div>' + (s.pay === 'Credit' ? head('Credit details') : ''))
		+ '<button type="button" data-dc-tpl="85">' + (s.step === 1 ? 'Submit application' : 'Continue') + '</button>';
	host.querySelector('[role=checkbox]')?.addEventListener('click', () => logic.setState({ same: !s.same }));
	host.querySelectorAll('[data-dc-tpl="48"]').forEach((b) => b.addEventListener('click', () => logic.setState({ pay: b.textContent })));
	host.querySelector('[data-dc-tpl="85"]').addEventListener('click', () => { document.body.textContent = 'sent'; });
}
draw();
</script></body>`;

test( 'MUST FAIL WITHOUT THE READER: a heading that waits on a field is read after pressing that field, and the Submit on the last step', async () => {
	const url = `data:text/html;base64,${ Buffer.from( CONDITIONS_PAGE ).toString( 'base64' ) }`;
	const nodes = build( [ [ field( 'text', 'Name', 'Root/39#0' ) ], [ field( 'tiles', 'Payment' ) ] ] );
	const head = ( step, content ) => {
		const parent = nodes.filter( ( r ) => 'sgs/form-step' === r.name )[ step ];
		const rec = { index: nodes.length, name: 'sgs/heading', node: { attributes: { content } }, parent: parent.index, children: [], targets: [] };
		nodes.push( rec );
		parent.children.push( rec.index );
		return rec;
	};
	const [ delivery, credit ] = [ head( 0, 'Delivery address' ), head( 1, 'Credit details' ) ];
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'form-' ) );
	fs.writeFileSync( path.join( folder, 'Apply.dc.html' ), `const diffDel = v.sameDelivery === false;
const credit = v.payment === 'Credit';
{ name: 'delHead', label: 'Delivery address', type: 'heading', show: diffDel },
{ name: 'creditHead', label: 'Credit details', type: 'heading', show: credit },
` );
	const schema = [
		{ label: 'Delivery', fields: [ { name: 'sameDelivery', type: 'check', text: 'Deliver here' }, { name: 'delHead', label: 'Delivery address', type: 'heading' } ] },
		{ label: 'Payment', fields: [ { name: 'payment', type: 'chips', label: 'Payment', options: [ 'Card', 'Credit' ] }, { name: 'creditHead', label: 'Credit details', type: 'heading' } ] },
	];
	const facts = {
		elements: { next: { template: { key: 'Apply/85', tag: 'button', words: 'Continue', attrs: { onClick: '{{ next }}' } } } },
		logic: { statics: { Apply: { entries: [ { kind: 'array', name: 'schema', value: schema } ] } } },
	};
	const calFor = () => ( { settings: { submitBackground: { slot: '.submit' } } } );
	const out = await discoverFormSteps( { nodes, calFor, records: RECORDS, facts, rootComponent: 'Apply', folder, read: { url, headless: true } } );
	fs.rmSync( folder, { recursive: true, force: true } );
	const shape = ( t ) => [ t.finder.tpl, t.reveal.keys ];
	assert.deepEqual( delivery.targets.map( shape ), [ [ 'Root/31#0', { same: false } ] ], out.notes.join( '; ' ) );
	assert.deepEqual( credit.targets.map( shape ), [ [ 'Root/31#0', { step: 1, pay: 'Credit' } ] ] );
	assert.deepEqual( nodes[ 0 ].targets.filter( ( t ) => '.submit' === t.slot ).map( shape ), [ [ 'Root/85#0', { step: 1 } ] ] );
} );

test( 'only a condition one press can meet is pressed', () => {
	const schema = { steps: [ { fields: [ { name: 'same', type: 'check', text: 'Same' }, { name: 'head', label: 'Other address', type: 'heading' }, { name: 'kind', type: 'select', label: 'Kind' }, { name: 'more', label: 'More', type: 'heading' } ] } ] };
	const conditions = { head: { field: 'same', op: 'is_empty', value: '' }, more: { field: 'kind', op: 'contains', value: 'L' } };
	assert.deepEqual( conditionPress( { words: 'Other address' }, schema, conditions ), { tick: 'Same' } );
	assert.equal( conditionPress( { words: 'More' }, schema, conditions ), null );
	assert.equal( conditionPress( { words: 'No such heading' }, schema, conditions ), null );
} );

// A draft whose last step reviews the answers: each question, then what it holds.
const REVIEW_PAGE = `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { step: 0 }, setState(next) { Object.assign(this.state, next); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
function draw() {
	const row = (l, v) => '<div><span data-dc-tpl="70">' + l + '</span><span data-dc-tpl="71">' + v + '</span></div>';
	host.innerHTML = logic.state.step === 2 ? row('Name', 'EMPTY') + row('Town', 'EMPTY') + row('Same address', 'Yes')
		: '<label data-dc-tpl="53" for="a">' + (logic.state.step ? 'Town' : 'Name') + '</label><input data-dc-tpl="39" id="a"><button data-dc-tpl="81">Back</button>';
}
draw();
</script></body>`;

test( 'MUST FAIL: the word the draft\'s review shows for an unanswered question is read on the review step', async () => {
	const records = [ 0, 1, 2 ].map( ( step ) => ( { kind: 'form-step', dc: 'Apply', states: [ { name: 'active', state_keys: { step } } ] } ) );
	const read = async ( word ) => {
		const nodes = build( [ [ field( 'text', 'Name', 'Root/39#0' ) ], [ field( 'text', 'Town' ) ], [] ] );
		const review = { index: nodes.length, name: 'sgs/form-review', node: {}, parent: nodes[ 0 ].children[ 2 ], children: [], targets: [] };
		nodes.push( review );
		nodes[ nodes[ 0 ].children[ 2 ] ].children.push( review.index );
		const url = `data:text/html;base64,${ Buffer.from( REVIEW_PAGE.replaceAll( 'EMPTY', word ), 'utf8' ).toString( 'base64' ) }`;
		await discoverFormSteps( { nodes, calFor: () => ( { settings: {} } ), records, rootComponent: 'Apply', read: { url, headless: true } } );
		return nodes[ 0 ].unanswered;
	};
	assert.equal( await read( 'None' ), 'None' );
	assert.equal( await read( '' ), null, 'a review showing nothing for an empty answer names no word' );
} );

test( 'MUST FAIL: every field a real application form shows after a choice has a press of its own, and says when it is required', () => {
	const real = JSON.parse( fs.readFileSync( new URL( './fixtures/form-hidden-fields/application.json', import.meta.url ), 'utf8' ) );
	const schema = { steps: real.steps };
	const conditions = conditionsFromSource( real.script.join( '\n' ), schema );
	const press = ( name ) => conditionPress( { name }, schema, conditions );
	const credit = { label: 'How would you like to pay?', value: 'Credit account (30 days)' };
	assert.deepEqual( press( 'companyNo' ), { label: 'Business structure', value: 'Limited company' }, 'an either-or list is met by its first listed option' );
	assert.deepEqual( [ press( 'delAddr' ), press( 'delPostcode' ) ], [ { tick: 'Deliver to this address' }, { tick: 'Deliver to this address' } ] );
	assert.deepEqual( [ 'creditLimit', 'ref1', 'ref2', 'creditOk' ].map( press ), [ credit, credit, credit, credit ] );
	assert.deepEqual( [ press( 'addr1' ), press( 'city' ), press( 'ownerPostcode' ) ], [ null, null, null ], 'NEGATIVE: a field shown at rest has no press' );
	const required = Object.keys( conditions ).filter( ( name ) => conditions[ name ].required );
	assert.deepEqual( required, [ 'companyNo', 'delAddr', 'delPostcode', 'creditLimit', 'ref1', 'creditOk' ], 'the second reference is asked only where shown, never required' );
} );

// A draft nobody has built: two fields waiting on two values of one select (one press would undo the other), a field waiting on
// either of two chips, one waiting on an unticked box, and one shown while a value is NOT chosen, which no press is made for.
const HIDDEN_PAGE = `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { step: 0, who: '', how: '', same: true }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
const label = (id, words) => '<label data-dc-tpl="53" for="' + id + '">' + words + '</label>';
function draw() {
	const s = logic.state;
	const options = ['', 'A charity', 'A school'].map((v) => '<option' + (s.who === v ? ' selected' : '') + '>' + v + '</option>').join('');
	host.innerHTML = (s.step === 0
		? label('a', 'Your name') + '<input data-dc-tpl="39" id="a">' + label('w', 'Who are you?') + '<select data-dc-tpl="44" id="w">' + options + '</select>'
			+ (s.who === 'A charity' ? label('c', 'Charity number<span data-dc-tpl="55">*</span>') + '<input data-dc-tpl="40" id="c">' : '')
			+ (s.who === 'A school' ? label('r', 'Roll number') + '<textarea data-dc-tpl="41" id="r"></textarea>' : '')
		: '<button type="button" role="checkbox" aria-checked="' + s.same + '" data-dc-tpl="60">Use my address</button>'
			+ (s.same ? '' : label('d', 'Drop-off place') + '<input data-dc-tpl="42" id="d">')
			+ label('m', 'How should it come?') + '<div data-dc-tpl="47"><button type="button" data-dc-tpl="48">Post</button><button type="button" data-dc-tpl="48">Courier</button><button type="button" data-dc-tpl="48">Collect</button></div>'
			+ (s.how.startsWith('Co') ? label('k', 'Code for the door') + '<input data-dc-tpl="43" id="k">' : ''))
		+ '<button type="submit" data-dc-tpl="85">Send</button>';
	host.querySelector('select')?.addEventListener('change', (e) => logic.setState({ who: e.target.value }));
	host.querySelector('[role=checkbox]')?.addEventListener('click', () => logic.setState({ same: !s.same }));
	host.querySelectorAll('[data-dc-tpl="48"]').forEach((b) => b.addEventListener('click', () => logic.setState({ how: b.textContent })));
	host.querySelector('[data-dc-tpl="85"]').addEventListener('click', () => { document.body.textContent = 'sent'; });
}
draw();
</script></body>`;

test( 'MUST FAIL: a field the draft shows only after a choice is pressed into view and read from its own box', async () => {
	const url = `data:text/html;base64,${ Buffer.from( HIDDEN_PAGE ).toString( 'base64' ) }`;
	const nodes = build( [
		[ field( 'text', 'Your name', 'Root/39#0' ), field( 'select', 'Who are you?', 'Root/44#0' ), field( 'text', 'Charity number' ), field( 'textarea', 'Roll number' ), field( 'text', 'Only the rest' ) ],
		[ field( 'checkbox', 'Use my address' ), field( 'text', 'Drop-off place' ), field( 'tiles', 'How should it come?' ), field( 'text', 'Code for the door' ) ],
	] );
	const fields = nodes.filter( ( r ) => r.name.startsWith( 'sgs/form-field-' ) );
	const names = [ 'name', 'who', 'charity', 'roll', 'rest', 'same', 'drop', 'how', 'code' ];
	fields.forEach( ( rec, n ) => ( rec.node.attributes.fieldName = names[ n ] ) );
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'form-' ) );
	fs.writeFileSync( path.join( folder, 'Apply.dc.html' ), `const isCharity = v.who === 'A charity';
const isSchool = v.who === 'A school';
const toDoor = ['Courier', 'Collect'].includes(v.how);
const other = v.same === false;
{ name: 'charity', label: 'Charity number', req: isCharity, show: isCharity },
{ name: 'roll', label: 'Roll number', show: isSchool },
{ name: 'rest', label: 'Only the rest', show: !isSchool },
{ name: 'drop', label: 'Drop-off place', show: other },
{ name: 'code', label: 'Code for the door', show: toDoor },
` );
	const schema = [
		{ label: 'You', fields: [ { name: 'name', label: 'Your name' }, { name: 'who', type: 'select', label: 'Who are you?', options: [ 'A charity', 'A school' ] }, { name: 'charity', label: 'Charity number' }, { name: 'roll', label: 'Roll number', type: 'textarea' }, { name: 'rest', label: 'Only the rest' } ] },
		{ label: 'Sending', fields: [ { name: 'same', type: 'check', text: 'Use my address' }, { name: 'drop', label: 'Drop-off place' }, { name: 'how', type: 'chips', label: 'How should it come?', options: [ 'Post', 'Courier', 'Collect' ] }, { name: 'code', label: 'Code for the door' } ] },
	];
	const facts = { elements: {}, logic: { statics: { Apply: { entries: [ { kind: 'array', name: 'schema', value: schema } ] } } } };
	const out = await discoverFormSteps( { nodes, calFor: () => ( { settings: {} } ), records: RECORDS, facts, rootComponent: 'Apply', folder, read: { url, headless: true } } );
	fs.rmSync( folder, { recursive: true, force: true } );
	const [ , , charity, roll, rest, , drop, , code ] = fields;
	const own = ( rec ) => rec.targets.filter( ( t ) => '' === t.slot ).map( ( t ) => [ t.finder.tpl, t.reveal?.keys ?? null, !! t.ownControl ] );
	assert.deepEqual( own( charity ), [ [ 'Root/40#0', { who: 'A charity' }, true ] ], out.notes.join( '; ' ) );
	assert.deepEqual( own( roll ), [ [ 'Root/41#0', { who: 'A school' }, true ] ] );
	assert.deepEqual( own( drop ), [ [ 'Root/42#0', { step: 1, same: false }, true ] ] );
	assert.deepEqual( own( code ).map( ( [ tpl, keys, is ] ) => [ tpl, keys.how, is ] ), [ [ 'Root/43#0', 'Courier', true ] ] );
	assert.deepEqual( own( rest ).map( ( [ tpl, , is ] ) => [ tpl, is ] ), [ [ 'Root/39#0', false ] ], 'NEGATIVE: no press meets "not chosen", so it borrows a read field\'s look' );
} );
