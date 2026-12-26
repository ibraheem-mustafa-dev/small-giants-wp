// A tick box on a later step of a form is read at its option row and drawn box, pressed first when the draft shows it ticked,
// and a boxed row becomes the field's card look (Spec 48 FR-48-57).
import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverFormSteps } from '../lib/fill-form-steps-read.mjs';
import { optionCardWrites, OPTION_ROW_SLOT, OPTION_BOX_SLOT } from '../lib/fill-form-inset.mjs';

const RECORDS = [ { kind: 'form-step', dc: 'Apply', states: [ { state_keys: { step: 0 } } ] }, { kind: 'form-step', dc: 'Apply', states: [ { state_keys: { step: 1 } } ] } ];
const PAGE = `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { step: 0, on: true }, setState(p) { Object.assign(this.state, p); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
function draw() {
	host.innerHTML = logic.state.step === 0 ? '<label data-dc-tpl="53">Name</label><input data-dc-tpl="39">'
		: '<button type="button" role="checkbox" aria-checked="' + logic.state.on + '" data-dc-tpl="60"><span data-dc-tpl="62"></span><span data-dc-tpl="63">Same address</span></button>';
	const tick = host.querySelector('[role=checkbox]');
	tick && (tick.onclick = () => logic.setState({ on: ! logic.state.on }));
}
draw();
</script></body>`;

test( 'MUST FAIL WITHOUT THE PRESS: a ticked tick box is read unticked, at its row and its box', async () => {
	const nodes = [];
	const add = ( name, node, parent ) => {
		const rec = { index: nodes.length, name, node, parent, children: [], targets: [] };
		nodes.push( rec );
		null !== parent && nodes[ parent ].children.push( rec.index );
		return rec;
	};
	const form = add( 'sgs/form', { draftRef: { tpl: 'Root/1#0' } }, null );
	add( 'sgs/form-step', {}, form.index );
	const step = add( 'sgs/form-step', {}, form.index );
	const tick = add( 'sgs/form-field-checkbox', { attributes: { options: [ { label: 'Same address' } ] } }, step.index );
	const url = `data:text/html;base64,${ Buffer.from( PAGE ).toString( 'base64' ) }`;
	await discoverFormSteps( { nodes, calFor: () => ( {} ), records: RECORDS.map( ( r ) => ( { ...r, dc: 'Root' } ) ), read: { url, headless: true } } );
	assert.deepEqual( tick.targets.map( ( t ) => [ t.slot, t.finder.tpl, t.reveal.keys.step, t.reveal.keys.on ] ),
		[ [ OPTION_ROW_SLOT, 'Root/60#0', 1, false ], [ OPTION_BOX_SLOT, 'Root/62#0', 1, false ] ] );
} );

const CARD = { 'border-top-width': '1px', 'border-right-width': '1px', 'border-bottom-width': '1px', 'border-left-width': '1px', 'border-top-style': 'solid', 'border-top-color': 'rgb(220, 227, 233)', 'background-color': 'rgb(247, 249, 250)',
	'border-top-left-radius': '16px', 'border-top-right-radius': '16px', 'border-bottom-right-radius': '16px', 'border-bottom-left-radius': '16px', 'padding-top': '16px', 'padding-right': '18px', 'padding-bottom': '16px', 'padding-left': '18px', 'column-gap': '14px' };
const BOX = { width: '20px', 'border-top-left-radius': '7px' };
const rec = { targets: [ { id: 'row', slot: OPTION_ROW_SLOT }, { id: 'box', slot: OPTION_BOX_SLOT } ] };
const reads = ( row ) => ( { widths: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { row: { styles: row }, box: { styles: BOX } } ] ) ) } );
const run = ( block, row ) => optionCardWrites( { block, rec, reads: reads( row ), has: () => true } );

test( 'a boxed row writes the card look, one tier where the widths agree', () => {
	const out = run( 'sgs/form-field-checkbox', CARD );
	const value = Object.fromEntries( out.writes.map( ( w ) => [ w.attr, w.value ] ) );
	assert.equal( value.optionPresentation, 'card' );
	assert.deepEqual( value.rowPadding, { desktop: { top: '16px', right: '18px', bottom: '16px', left: '18px' } } );
	assert.deepEqual( value.rowBorderRadius, { desktop: { topLeft: '16px', topRight: '16px', bottomRight: '16px', bottomLeft: '16px' } } );
	assert.equal( value.rowBorderStyle, undefined );
	assert.deepEqual( [ value.rowGap, value.boxSize, value.boxRadius ], [ '14px', '24px', '7px' ] );
	assert.equal( out.notes.length, 1, 'the box under 24px is raised and said' );
} );

const ROWS_PAGE = `<!doctype html><style>label{border:1px solid rgb(220,227,233);background:rgb(247,249,250)}label:has(input:checked){border-color:rgb(10,126,168);background:rgb(230,242,246)}</style>
<body><div class="sc-host" data-sc-name="Root" id="h"><label><input type="checkbox" checked>Same address</label><label><input type="checkbox">I agree</label></div></body>`;

test( 'MUST FAIL WITHOUT THE SECOND READ: each tick row of a one-step form is read ticked, however it rests', async () => {
	const tick = ( label, index ) => ( { index, name: 'sgs/form-field-checkbox', node: { attributes: { options: [ { label } ] } }, children: [], targets: [ { id: `${ index }:`, slot: '' } ] } );
	const nodes = [ tick( 'Same address', 0 ), tick( 'I agree', 1 ) ];
	const url = `data:text/html;base64,${ Buffer.from( ROWS_PAGE ).toString( 'base64' ) }`;
	await discoverFormSteps( { nodes, calFor: () => ( {} ), records: [], read: { url, headless: true } } );
	const on = { 'background-color': 'rgb(230, 242, 246)', 'border-top-color': 'rgb(10, 126, 168)' };
	assert.deepEqual( nodes.map( ( n ) => n.tickedRow ), [ on, on ] );
} );

test( 'a ticked row look that differs is written to the ticked settings, one that matches is not', () => {
	const ticked = ( tickedRow ) => Object.fromEntries( optionCardWrites( { block: 'sgs/form-field-checkbox', rec: { ...rec, tickedRow }, reads: reads( CARD ), has: () => true } ).writes.map( ( w ) => [ w.attr, w.value ] ) );
	const differs = ticked( { 'background-color': 'rgba(10, 126, 168, 0.06)', 'border-top-color': 'rgba(10, 126, 168, 0.35)' } );
	assert.ok( differs.rowBackgroundChecked && differs.rowBorderColourChecked );
	assert.notEqual( differs.rowBackgroundChecked, differs.rowBackground );
	const same = ticked( { 'background-color': CARD[ 'background-color' ], 'border-top-color': CARD[ 'border-top-color' ] } );
	assert.deepEqual( [ same.rowBackgroundChecked, same.rowBorderColourChecked ], [ undefined, undefined ] );
} );

test( 'MUST PASS: a bare row, and another block, write nothing', () => {
	assert.deepEqual( run( 'sgs/form-field-checkbox', { ...CARD, 'border-top-style': 'none', 'background-color': 'rgba(0, 0, 0, 0)' } ).writes, [] );
	assert.deepEqual( run( 'sgs/form-field-consent', CARD ).writes, [] );
} );
