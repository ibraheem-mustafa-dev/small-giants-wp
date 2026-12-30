// The form parts no field node stands for, a file field's drop area and the review step, and a sub-heading's own box
// (lib/fill-form-parts.mjs, lib/fill-form-steps-read.mjs::stepControls).
import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverFormSteps } from '../lib/fill-form-steps-read.mjs';
import { formPartWrites } from '../lib/fill-form-parts.mjs';
import { readFileSync } from 'node:fs';

const RECORDS = [ 0, 1, 2 ].map( ( step ) => ( { kind: 'form-step', dc: 'Apply', states: [ { name: 'active', state_keys: { step } } ] } ) );

// form > [ step > fields ], with a sub-heading where a field is a heading.
const build = ( steps ) => {
	const nodes = [];
	const add = ( name, node, parent, finder = null ) => {
		const rec = { index: nodes.length, name, node, parent, children: [], targets: finder ? [ { id: `${ nodes.length }:`, index: nodes.length, slot: '', finder: { tpl: finder }, scoped: false } ] : [] };
		nodes.push( rec );
		null !== parent && nodes[ parent ].children.push( rec.index );
		return rec.index;
	};
	const form = add( 'sgs/form', { draftRef: { tpl: 'Root>Apply@9#0/1#0' } }, null );
	for ( const fields of steps ) {
		const step = add( 'sgs/form-step', {}, form );
		fields.forEach( ( [ name, attributes, finder ] ) => add( name, { attributes }, step, finder ?? null ) );
	}
	return nodes;
};
const NAME = [ 'sgs/form-field-text', { label: 'Name' }, 'Root/39#0' ];
const FILE = [ 'sgs/form-field-file', { label: 'Your certificate' } ];
const HEAD = [ 'sgs/heading', { content: 'Owner or director' } ];
const REVIEW = [ 'sgs/form-review', {} ];

// A draft stand-in drawn as the design runtime draws one: a bound value sits in an element of its own with no name.
const page = ( { upload, term = ( w ) => `<span data-dc-tpl="70">${ w }</span>` } ) => `<!doctype html><body><div class="sc-host" data-sc-name="Root" id="h"></div><script>
const host = document.getElementById('h');
const logic = { state: { step: 0 }, setState(next) { Object.assign(this.state, next); draw(); } };
host['__reactFiber$x'] = { stateNode: { logic, __name: 'Root' }, return: null };
const b = (w) => '<span>' + w + '</span>';
function draw() {
	const term = ${ term.toString() };
	const row = (l, v) => '<div>' + term(b(l)) + '<span data-dc-tpl="71">' + b(v) + '</span></div>';
	host.innerHTML = [
		'<label data-dc-tpl="53" for="a">Name</label><input data-dc-tpl="39" id="a">',
		'<div data-dc-tpl="40" style="grid-column:1/-1;display:flex;flex-direction:column"><div data-dc-tpl="41" style="padding-top:10px;border-top:1px solid rgb(238,242,245);margin-top:4px;display:flex"><span data-dc-tpl="42" style="padding-top:14px">' + b('Owner or director') + '</span></div></div><label data-dc-tpl="44" for="f">Your certificate</label>' + ${ JSON.stringify( upload ) },
		'<h2 data-dc-tpl="60" style="font-size:34px">' + b('Check and submit') + '</h2><p data-dc-tpl="67" style="color:rgb(74,85,99)">' + b('Read it over before you send it.') + '</p><div data-dc-tpl="61" style="display:flex;flex-direction:column;gap:14px;margin-top:26px">'
			+ '<div data-dc-tpl="62" style="border:1px solid rgb(228,234,239);border-radius:20px;padding:20px 22px;background:rgb(250,251,252)">'
			+ '<div data-dc-tpl="63"><span data-dc-tpl="64" style="font-size:18px;font-weight:700">' + b('About you') + '</span><button data-dc-tpl="65" style="border:1px solid rgb(213,222,229);border-radius:999px;padding:7px 16px;background:transparent">Edit</button></div>'
			+ '<div data-dc-tpl="66" style="display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin-top:14px">' + row('Name', 'None') + row('Your certificate', 'None') + '</div></div></div>',
	][logic.state.step];
}
draw();
</script></body>`;
const urlOf = ( html ) => `data:text/html;base64,${ Buffer.from( html, 'utf8' ).toString( 'base64' ) }`;
const run = async ( html ) => {
	const nodes = build( [ [ NAME ], [ HEAD, FILE ], [ REVIEW ] ] );
	await discoverFormSteps( { nodes, calFor: () => ( { settings: {} } ), records: RECORDS, rootComponent: 'Apply', read: { url: urlOf( html ), headless: true } } );
	return nodes;
};
const writesOf = ( block, parts ) => Object.fromEntries( formPartWrites( { block, parts, has: () => true } ).writes.map( ( w ) => [ w.attr, w.value ] ) );

const ZONE = '<label data-dc-tpl="50" for="f" style="display:flex;gap:16px;padding:18px;border:1px dashed rgb(197,208,217);border-radius:16px;background:rgb(247,249,250)"><span data-dc-tpl="51" style="width:46px;height:46px;border-radius:50%;background:rgb(216,202,80)"><svg width="20" height="20"></svg></span><span data-dc-tpl="52" style="font-size:16px;font-weight:700"><span>Choose a file</span></span></label><input type="file" id="f" style="display:none">';

test( 'MUST FAIL WITHOUT THE READER: a drop area and a review step are read part by part, each from its draft element', async () => {
	const [ form, , , , head ] = await run( page( { upload: ZONE } ) );
	const block = writesOf( 'sgs/form', form.parts );
	assert.equal( block.fileLabelBorderStyle, 'dashed' );
	assert.deepEqual( block.fileIconBoxSize, { desktop: '46px' } );
	assert.deepEqual( block.filePromptFontSize, { desktop: 16 } );
	assert.deepEqual( block.reviewHeadingFontSize, { desktop: 34 } );
	const review = writesOf( 'sgs/form-review', form.parts );
	assert.equal( review.heading, 'Check and submit' );
	assert.equal( review.cardPadding, '20px 22px' );
	assert.deepEqual( review.cardTitleFontSize, { desktop: 18 } );
	assert.deepEqual( review.cardsGap, { desktop: '14px' } );
	assert.deepEqual( review.listColumnGap, { desktop: '24px' } );
	// The sub-heading's box is the drawn one inside the grid's cell; its words' own padding is read beside it.
	assert.deepEqual( head.targets.map( ( t ) => [ t.finder.tpl, !! t.innerPadding ] ), [ [ 'Root/41#0', false ], [ 'Root/42#0', true ] ] );
	assert.equal( block.fileLabelBorderColourHover, undefined, 'nothing changes on hover, so no hover colour' );
	assert.equal( review.editButtonBorderColourHover, undefined );
} );

test( 'MUST FAIL WITHOUT THE HOVER READ: the border a drop area and an Edit button take under the pointer are written', async () => {
	const hover = '<style>label[for="f"]:hover{border-color:rgb(10,126,168)!important;background:rgb(255,255,255)!important}button:hover{border-color:rgb(10,126,168)!important}</style>';
	const [ form ] = await run( page( { upload: ZONE } ).replace( '<body>', `<body>${ hover }` ) );
	const block = writesOf( 'sgs/form', form.parts );
	assert.match( String( block.fileLabelBorderColourHover ), /10,\s*126,\s*168|#0a7ea8/i );
	assert.match( String( block.fileLabelBackgroundColourHover ), /255,\s*255,\s*255|#fff/i );
	assert.match( String( writesOf( 'sgs/form-review', form.parts ).editButtonBorderColourHover ), /10,\s*126,\s*168|#0a7ea8/i );
} );

test( 'MUST FAIL WITHOUT THE COLOUR READS: the help line and the review introduction give their colour, a hover one only when it changes', async () => {
	const nodes = build( [ [ NAME ], [ HEAD, [ 'sgs/form-field-file', { label: 'Your certificate', helpText: 'PDF or photo.' } ] ], [ REVIEW ] ] );
	const hint = '<span data-dc-tpl="55" style="color:rgb(94,104,115)"><span>PDF or photo.</span></span>';
	const html = page( { upload: ZONE + hint } ).replace( '<body>', '<body><style>[data-dc-tpl="67"]:hover{color:rgb(10,126,168)!important}</style>' );
	await discoverFormSteps( { nodes, calFor: () => ( { settings: {} } ), records: RECORDS, rootComponent: 'Apply', read: { url: urlOf( html ), headless: true } } );
	const form = writesOf( 'sgs/form', nodes[ 0 ].parts );
	const review = writesOf( 'sgs/form-review', nodes[ 0 ].parts );
	assert.match( String( form.helpTextColour ), /94,\s*104,\s*115|#5e6873/i );
	assert.equal( form.helpTextColourHover, undefined );
	assert.match( String( review.introColour ), /74,\s*85,\s*99|#4a5563/i );
	assert.match( String( review.introColourHover ), /10,\s*126,\s*168|#0a7ea8/i );
} );

test( 'a field\'s own drop area border is written only where the form\'s shared upload zone does not give it', () => {
	const edge = { base: 'rgb(201, 194, 184)', hover: 'rgb(20, 20, 20)' };
	const own = writesOf( 'sgs/form-field-file', { edge } );
	assert.match( String( own.fileLabelBorderColour ), /201,\s*194,\s*184|#c9c2b8/i );
	assert.match( String( own.fileLabelBorderColourHover ), /20,\s*20,\s*20|#141414/i );
	const shared = { 1440: { zone: { box: { 'border-top-color': edge.base }, hover: { 'border-top-color': edge.hover } } } };
	assert.deepEqual( writesOf( 'sgs/form-field-file', { edge, upload: shared } ), {} );
} );

test( 'MUST PASS: a plain file control is the browser\'s own, so no drop area is written', async () => {
	const [ form ] = await run( page( { upload: '<input data-dc-tpl="50" type="file" id="f" aria-label="Your certificate">' } ) );
	assert.equal( Object.keys( writesOf( 'sgs/form', form.parts ) ).some( ( a ) => a.startsWith( 'file' ) ), false );
} );

test( 'a part drawn with no draft element stops the check', async () => {
	const invented = page( { upload: ZONE, term: ( w ) => `<i>${ w }</i>` } ).replace( '<div data-dc-tpl="66"', '<div data-dc-tpl="66"' );
	await assert.rejects( run( invented ), /no draft element for the review question/ );
} );

test( 'a field\'s line of help on a later step is read there and saved as the form\'s help type', async () => {
	const nodes = build( [ [ NAME ], [ HEAD, [ 'sgs/form-field-file', { label: 'Your certificate', helpText: 'PDF or photo.' } ] ], [ REVIEW ] ] );
	const hint = '<span data-dc-tpl="55" style="font-size:15px;font-weight:400"><span>PDF or photo.</span></span>';
	await discoverFormSteps( { nodes, calFor: () => ( { settings: {} } ), records: RECORDS, rootComponent: 'Apply', read: { url: urlOf( page( { upload: ZONE + hint } ) ), headless: true } } );
	const made = writesOf( 'sgs/form', nodes[ 0 ].parts );
	assert.deepEqual( made.helpTextFontSize, { desktop: 15 } );
	assert.equal( made.helpTextFontWeight, '400' );
} );

test( 'a form whose fields have no line of help gets no help type', async () => {
	const nodes = await run( page( { upload: ZONE } ) );
	assert.equal( writesOf( 'sgs/form', nodes[ 0 ].parts ).helpTextFontSize, undefined );
} );

// The review step as a draft that stacks each answer under its question draws it.
const STACKED = ( html ) => html.replace( '<body>', '<body style="font-family:\'Source Sans 3\',sans-serif"><style>[data-dc-tpl="70"],[data-dc-tpl="71"]{display:block}[data-dc-tpl="64"]{font-family:Montserrat,sans-serif;letter-spacing:.5px}[data-dc-tpl="65"]{height:37px;font-family:inherit}</style>' ).replace( /border:1px solid rgb\(213,222,229\)/, 'border:1.5px solid rgb(213,222,229)' );

test( 'MUST FAIL WITHOUT THE REVIEW READS: answers under their questions, the card title\'s font, the Edit button\'s height and its 1.5px border', async () => {
	const [ form ] = await run( STACKED( page( { upload: ZONE } ) ) );
	const review = writesOf( 'sgs/form-review', form.parts );
	assert.equal( review.rowLayout, 'stacked' );
	assert.match( review.cardTitleFontFamily, /^Montserrat/ );
	assert.deepEqual( review.editButtonMinHeight, { desktop: '37px' } );
	assert.equal( review.editButtonBorderWidth.top, '1.5px' );
	assert.equal( review.editButtonFontFamily, undefined, 'the page\'s own font needs no setting' );
} );

test( 'MUST FAIL: an Edit button the draft draws 18px high is written 18px high', async () => {
	const [ form ] = await run( STACKED( page( { upload: ZONE } ) ).replace( 'height:37px', 'height:18px;box-sizing:border-box;padding:0' ) );
	assert.deepEqual( writesOf( 'sgs/form-review', form.parts ).editButtonMinHeight, { desktop: '18px' } );
} );

test( 'MUST PASS: answers beside their questions and a button of 44px or more keep the block\'s own layout and height', async () => {
	const [ form ] = await run( page( { upload: ZONE } ).replace( '<body>', '<body><style>[data-dc-tpl="65"]{height:48px}</style>' ) );
	const review = writesOf( 'sgs/form-review', form.parts );
	assert.equal( review.rowLayout, undefined );
	assert.equal( review.editButtonMinHeight, undefined );
} );

test( 'MUST FAIL WITHOUT THE STEP OUT OF THE RUNTIME\'S WRAPPER: the word an unanswered question shows is read beside the question', async () => {
	const [ form ] = await run( page( { upload: ZONE } ) );
	assert.equal( form.unanswered, 'None' );
} );

// The review step's settings no draft look is read for, each with its reason.
const NOT_READ = [
	[ /^(?:term|value)ColourGradient$/, 'gradient words: the parts reader reads a solid ink' ],
	[ /^sgs(?:ChildSizing|ChildWidth|FocusRests|HideOn(?:Desktop|Tablet|Mobile))$/, 'the framework\'s own settings, on every block' ],
];

test( 'every setting of the review step that paints a look is written from a draft that draws it, or named here with its reason', async () => {
	const all = '<style>[data-dc-tpl="62"]{background-image:linear-gradient(rgb(1,2,3),rgb(4,5,6))!important}[data-dc-tpl="62"]:hover{border-color:rgb(9,9,9)!important}[data-dc-tpl="64"],[data-dc-tpl="65"]{font-family:Montserrat,sans-serif!important;font-style:italic;text-transform:uppercase;letter-spacing:.5px;line-height:20px}[data-dc-tpl="65"]{background:rgb(240,240,240)!important}[data-dc-tpl="65"]:hover{background:rgb(1,1,1)!important;color:rgb(2,2,2)!important;border-color:rgb(3,3,3)!important}[data-dc-tpl="67"]:hover{color:rgb(10,126,168)!important}</style>';
	const [ form ] = await run( STACKED( page( { upload: ZONE } ) ).replace( /<div class="sc-host"/, `${ all }<div class="sc-host"` ) );
	const written = new Set( Object.keys( writesOf( 'sgs/form-review', form.parts ) ) );
	const record = JSON.parse( readFileSync( new URL( '../../../plugins/sgs-blocks/scripts/data/setting-records/form-review.json', import.meta.url ), 'utf8' ) );
	const unread = [ ...new Set( record.entries.map( ( e ) => e.setting ) ) ].filter( ( s ) => ! written.has( s ) && ! NOT_READ.some( ( [ rule ] ) => rule.test( s ) ) );
	assert.deepEqual( unread, [] );
} );
