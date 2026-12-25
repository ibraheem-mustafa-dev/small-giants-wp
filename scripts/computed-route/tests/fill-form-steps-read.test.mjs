// A later form step's fields read their look on the step that shows them (lib/fill-form-steps-read.mjs).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { stepKeys, steppedForms, fieldWords, discoverFormSteps } from '../lib/fill-form-steps-read.mjs';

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
