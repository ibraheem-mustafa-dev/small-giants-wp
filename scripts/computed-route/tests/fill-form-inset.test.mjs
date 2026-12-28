// A form card's inner padding when its steps came out of a padded body wrapper (Spec 48 FR-48-57): the skeleton marks the
// body (lib/skeleton-form-steps.mjs::formStepNodes, `draftFormBody`) and Fill moves the inset the children share onto the form
// (lib/fill-form-inset.mjs::formInsetWrites), the setting the finished site pads its form with.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gapMarginOf } from '../lib/fill-gap-margin.mjs';
import { formInsetWrites, foldFormInset, formGridWrites, foldFormGrid, foldSubmitSpace, submitSpaceWrites, consentRowWrites, sideAt } from '../lib/fill-form-inset.mjs';
import { formStepNodes } from '../lib/skeleton-form-steps.mjs';

const P = ( desktop, mobile ) => ( { desktop, ...( mobile ? { mobile } : {} ) } );
// The draft card: a header strip padded 40 40 0 40 (22 on mobile), the steps, and the body's Next / Back row padded 28 40 40 40.
const card = ( { header = P( { top: '40px', right: '40px', left: '40px' }, { top: '22px', right: '22px', left: '22px' } ), body = P( { top: '28px', right: '40px', bottom: '40px', left: '40px' }, { right: '22px', bottom: '22px', left: '22px' } ), marked = true, order = 'hsb' } = {} ) => {
	const make = {
		h: { name: 'sgs/container', attributes: { padding: header }, innerBlocks: [], ref: 'header' },
		s: { name: 'sgs/form-step', attributes: { label: 'One' }, innerBlocks: [], ref: 'step' },
		b: { name: 'sgs/container', attributes: { padding: body }, innerBlocks: [], ref: 'body', ...( marked ? { draftFormBody: true } : {} ) },
	};
	const kids = [ ...order ].map( ( k ) => make[ k ] );
	const flat = [ { name: 'sgs/form', attributes: {}, innerBlocks: kids, ref: 'form' }, ...kids ];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0 } ) );
	const out = formInsetWrites( { nodes, flat, refOf: ( n ) => n.ref, has: () => true } );
	return { out, at: ( ref ) => flat.find( ( n ) => n.ref === ref )?.attributes?.padding };
};

test( 'sideAt reads the side in force at a tier', () => {
	const p = P( { top: '28px', left: '40px' }, { left: '22px' } );
	assert.equal( sideAt( p, 'mobile', 'top' ), 28, 'a side the tier leaves unset is the larger tier\'s' );
	assert.equal( sideAt( p, 'tablet', 'left' ), 40 );
	assert.equal( sideAt( p, 'mobile', 'left' ), 22 );
	assert.equal( sideAt( p, 'desktop', 'bottom' ), 0 );
	assert.equal( sideAt( P( { left: '2rem' } ), 'desktop', 'left' ), null );
} );

test( 'MUST FAIL: the form takes the inset its body gave the steps; the header strip and the body give it up, and the steps keep the gap below the header', () => {
	const { at } = card();
	assert.deepEqual( at( 'form' ), { desktop: { top: '40px', right: '40px', bottom: '40px', left: '40px' }, mobile: { top: '22px', right: '22px', bottom: '22px', left: '22px' } } );
	assert.deepEqual( at( 'header' ), { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } }, 'the header strip keeps no padding: the form holds all of it' );
	assert.deepEqual( at( 'body' ), { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px' } }, 'the body\'s sides and bottom are the form\'s, its top the steps\'' );
	assert.deepEqual( at( 'step' ), { desktop: { top: '28px', right: '0px', bottom: '0px', left: '0px' } } );
} );

test( 'MUST FAIL: with no header strip the form\'s top is the body\'s and the steps take none; a body that is not last keeps its bottom', () => {
	const { at } = card( { order: 'sb' } );
	assert.deepEqual( at( 'form' ).desktop, { top: '28px', right: '40px', bottom: '40px', left: '40px' } );
	assert.equal( at( 'step' ), undefined );
	const mid = card( { order: 'hbs' } );
	assert.deepEqual( mid.at( 'form' ).desktop, { top: '40px', right: '40px', bottom: '0px', left: '40px' } );
	assert.deepEqual( mid.at( 'body' ).desktop, { top: '0px', right: '0px', bottom: '40px', left: '0px' } );
} );

test( 'NEGATIVE: nothing moves without the marked body, past a child padded less than the body, or with a value not in px', () => {
	const unmarked = card( { marked: false } );
	assert.equal( unmarked.at( 'form' ), undefined );
	assert.deepEqual( unmarked.out.writes, [] );
	const flush = card( { header: P( { top: '40px' } ) } );
	assert.equal( flush.at( 'form' ), undefined, 'a header drawn edge to edge would move inward' );
	assert.match( flush.out.notes.join( '\n' ), /padded less than the body/ );
	const rem = card( { body: P( { top: '28px', right: '2.5rem', bottom: '40px', left: '40px' } ) } );
	assert.equal( rem.at( 'form' ), undefined );
	assert.match( rem.out.notes.join( '\n' ), /not in px/ );
} );

test( 'MUST FAIL: the skeleton marks the body wrapper the step content came out of, when it still holds the Next / Back row', () => {
	const field = ( label ) => ( { name: 'sgs/form-field-text', attributes: { label }, innerBlocks: [] } );
	const header = { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Saves as you go' }, innerBlocks: [] } ] };
	const nav = { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Takes 5 minutes' }, innerBlocks: [] } ] };
	const body = { name: 'sgs/container', attributes: {}, innerBlocks: [ field( 'Name' ), nav ] };
	const form = { name: 'sgs/form', attributes: {}, innerBlocks: [ header, body ] };
	const SCHEMA = [ { key: 'a', label: 'One', fields: [ { name: 'name', label: 'Name' } ] }, { key: 'b', label: 'Two', fields: [ { name: 'city', label: 'City' } ] } ];
	const factRecord = { logic: { statics: { F: { entries: [ { name: 'schema', kind: 'array', value: SCHEMA } ] } } } };
	formStepNodes( [ form ], { factRecord, surfaceKind: 'form' } );
	assert.deepEqual( form.innerBlocks.map( ( n ) => n.name ), [ 'sgs/container', 'sgs/form-step', 'sgs/form-step', 'sgs/container' ] );
	assert.equal( body.draftFormBody, true );
	assert.equal( header.draftFormBody, undefined, 'NEGATIVE: the header strip held no step content' );
	const bare = { name: 'sgs/form', attributes: {}, innerBlocks: [ header, field( 'Name' ) ] };
	formStepNodes( [ bare ], { factRecord, surfaceKind: 'form' } );
	assert.ok( ! bare.innerBlocks.some( ( n ) => n.draftFormBody ), 'NEGATIVE: fields standing in the form itself mark no body' );
	const strip = { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Saves as you go' }, innerBlocks: [] } ] };
	const empty = { name: 'sgs/form', attributes: {}, innerBlocks: [ strip ] };
	formStepNodes( [ empty ], { factRecord, surfaceKind: 'form' } );
	assert.equal( strip.draftFormBody, undefined, 'NEGATIVE: a form whose children hold no step content has no body' );
} );

// A body wrapper that held only the steps' content stands no more (the Next / Back row is the form's own chrome): the skeleton names its
// draft element on the form (`draftFormInset`), Fill reads the padding there (foldFormInset) and the form takes it.
const SCHEMA2 = [ { key: 'a', label: 'One', fields: [ { name: 'name', label: 'Name' } ] }, { key: 'b', label: 'Two', fields: [ { name: 'city', label: 'City' } ] } ];
const field2 = ( label ) => ( { name: 'sgs/form-field-text', attributes: { label }, innerBlocks: [] } );

test( 'MUST FAIL: the skeleton names the dissolved body wrapper on the form, once the step content has left it empty', () => {
	const header = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'h' }, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Saves as you go' }, innerBlocks: [] } ] };
	const body = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'b' }, innerBlocks: [ field2( 'Name' ), field2( 'City' ) ] };
	const form = { name: 'sgs/form', attributes: {}, draftRef: { tpl: 'f' }, innerBlocks: [ header, body ] };
	const factRecord = { logic: { statics: { F: { entries: [ { name: 'schema', kind: 'array', value: SCHEMA2 } ] } } } };
	formStepNodes( [ form ], { factRecord, surfaceKind: 'form' } );
	assert.deepEqual( form.draftFormInset, { tpl: 'b' } );
	assert.equal( body.draftFormBody, undefined, 'the wrapper no longer stands' );
	const bare = { name: 'sgs/form', attributes: {}, draftRef: { tpl: 'f' }, innerBlocks: [ { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'h' }, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'x' }, innerBlocks: [] } ] }, field2( 'Name' ) ] };
	formStepNodes( [ bare ], { factRecord, surfaceKind: 'form' } );
	assert.equal( bare.draftFormInset, undefined, 'NEGATIVE: a field standing in the form itself is no wrapper' );
	const held = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'b2' }, innerBlocks: [ field2( 'Name' ), { name: 'sgs/container', attributes: {}, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Takes 5 minutes' }, innerBlocks: [] } ] } ] };
	const kept = { name: 'sgs/form', attributes: {}, draftRef: { tpl: 'f' }, innerBlocks: [ held ] };
	formStepNodes( [ kept ], { factRecord, surfaceKind: 'form' } );
	assert.equal( kept.draftFormInset, undefined, 'NEGATIVE: a wrapper still standing is the marked body (draftFormBody), not a dissolved one' );
	assert.equal( held.draftFormBody, true );
} );

const read = ( top, right, bottom, left ) => ( { styles: { 'padding-top': top, 'padding-right': right, 'padding-bottom': bottom, 'padding-left': left } } );
test( 'MUST FAIL: foldFormInset takes the dissolved wrapper\'s padding per width off the reads and removes its target', () => {
	const rec = { index: 0, targets: [ { id: '0:', slot: '' }, { id: '0:>form-inset', slot: '>form-inset' } ] };
	const reads = { widths: { 1440: { '0:>form-inset': read( '28px', '40px', '40px', '40px' ) }, 768: { '0:>form-inset': read( '28px', '40px', '40px', '40px' ) }, 375: { '0:>form-inset': read( '20px', '22px', '22px', '22px' ) } } };
	const lines = foldFormInset( reads, [ rec ] );
	assert.deepEqual( rec.formInset.mobile, { top: '20px', right: '22px', bottom: '22px', left: '22px' } );
	assert.deepEqual( rec.formInset.desktop, { top: '28px', right: '40px', bottom: '40px', left: '40px' } );
	assert.equal( rec.targets.length, 1, 'the wrapper is no target any more' );
	assert.equal( reads.widths[ 1440 ][ '0:>form-inset' ], undefined );
	assert.equal( 1, lines.length );
	const none = { index: 1, targets: [ { id: '1:', slot: '' } ] };
	assert.deepEqual( foldFormInset( { widths: {} }, [ none ] ), [], 'NEGATIVE: a form with no dissolved wrapper folds nothing' );
	assert.equal( none.formInset, undefined );
} );

test( 'MUST FAIL: a form whose body wrapper stands no more takes that wrapper\'s padding as its own, the header strip and the steps giving up their share', () => {
	const header = { name: 'sgs/container', attributes: { padding: P( { top: '40px', right: '40px', left: '40px' }, { top: '22px', right: '22px', left: '22px' } ) }, innerBlocks: [], ref: 'header' };
	const step = { name: 'sgs/form-step', attributes: { label: 'One' }, innerBlocks: [], ref: 'step' };
	const flat = [ { name: 'sgs/form', attributes: {}, innerBlocks: [ header, step ], ref: 'form' }, header, step ];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0 } ) );
	nodes[ 0 ].formInset = { desktop: { top: '28px', right: '40px', bottom: '40px', left: '40px' }, mobile: { top: '28px', right: '22px', bottom: '22px', left: '22px' } };
	const out = formInsetWrites( { nodes, flat, refOf: ( n ) => n.ref, has: () => true } );
	assert.deepEqual( flat[ 0 ].attributes.padding, { desktop: { top: '40px', right: '40px', bottom: '40px', left: '40px' }, mobile: { top: '22px', right: '22px', bottom: '22px', left: '22px' } } );
	assert.deepEqual( header.attributes.padding.desktop, { top: '0px', right: '0px', bottom: '0px', left: '0px' } );
	assert.deepEqual( step.attributes.padding, { desktop: { top: '28px', right: '0px', bottom: '0px', left: '0px' } } );
	assert.ok( out.writes.length >= 2 );
	const flush = { ...nodes[ 0 ], formInset: undefined };
	const bare = [ flush, ...nodes.slice( 1 ) ];
	const none = formInsetWrites( { nodes: bare, flat: [ { name: 'sgs/form', attributes: {}, innerBlocks: [], ref: 'form2' }, header, step ], refOf: ( n ) => n.ref, has: () => true } );
	assert.deepEqual( none.writes, [], 'NEGATIVE: no marked body and no read wrapper is no inset' );
} );

test( 'MUST FAIL: a header band holding only the form\'s own chrome is named on the form, and its top inset stays the form\'s', () => {
	const row = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'r' }, innerBlocks: [ { name: 'sgs/text', attributes: { text: 'Step 1 of 2' }, innerBlocks: [] }, { name: 'sgs/label', attributes: { text: 'Saves as you go', dot: true }, innerBlocks: [] } ] };
	const header = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'h' }, innerBlocks: [ row ] };
	const body = { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'b' }, innerBlocks: [ field2( 'Name' ), field2( 'City' ) ] };
	const form = { name: 'sgs/form', attributes: {}, draftRef: { tpl: 'f' }, innerBlocks: [ header, body ] };
	const factRecord = { logic: { statics: { F: { entries: [ { name: 'schema', kind: 'array', value: SCHEMA2 } ] } } } };
	const rules = JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).rules;
	formStepNodes( [ form ], { factRecord, surfaceKind: 'form', rules } );
	assert.ok( ! form.innerBlocks.includes( header ), 'the form draws the band\'s content itself' );
	assert.deepEqual( form.draftFormHeader, { tpl: 'h' } );
	const step = { name: 'sgs/form-step', attributes: { label: 'One' }, innerBlocks: [], ref: 'step' };
	const flat = [ { name: 'sgs/form', attributes: {}, innerBlocks: [ step ], ref: 'form' }, step ];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0 } ) );
	nodes[ 0 ].formInset = { desktop: { top: '28px', right: '40px', bottom: '40px', left: '40px' } };
	nodes[ 0 ].formHeader = { desktop: { top: '40px', right: '40px', bottom: '0px', left: '40px' } };
	formInsetWrites( { nodes, flat, refOf: ( n ) => n.ref, has: () => true } );
	assert.deepEqual( flat[ 0 ].attributes.padding.desktop, { top: '40px', right: '40px', bottom: '40px', left: '40px' } );
	assert.deepEqual( step.attributes.padding.desktop, { top: '28px', right: '0px', bottom: '0px', left: '0px' } );
} );

test( 'MUST FAIL: a flattened field grid is named on the form, and its gap is the form\'s, the lead text and the buttons row giving the row gap back', () => {
	const item = ( n ) => ( { name: 'sgs/container', attributes: {}, draftRef: { tpl: `item${ n }` }, innerBlocks: [] } );
	const a = { ...field2( 'Name' ), draftRef: { tpl: 'i1' } };
	const b = { ...field2( 'City' ), draftRef: { tpl: 'i2' } };
	const form = { name: 'sgs/form', attributes: {}, draftRef: { tpl: 'f' }, innerBlocks: [ a, b ] };
	formStepNodes( [ form ], { factRecord: null, surfaceKind: 'form', fieldGrid: ( fields ) => ( 2 === fields.length ? 'g' : null ) } );
	assert.deepEqual( form.draftFieldGrid, { tpl: 'g' } );
	const standing = { name: 'sgs/form', attributes: {}, draftRef: { tpl: 'f' }, innerBlocks: [ { ...item( 1 ), draftRef: { tpl: 'g' }, innerBlocks: [ a, b ] } ] };
	formStepNodes( [ standing ], { factRecord: null, surfaceKind: 'form', fieldGrid: () => 'g' } );
	assert.equal( standing.draftFieldGrid, undefined, 'NEGATIVE: a grid the proposal keeps is filled as itself' );

	const heading = { name: 'sgs/heading', attributes: { margin: { desktop: { bottom: '0px' } } }, ref: 'h' };
	const lead = { name: 'sgs/text', attributes: { margin: { desktop: { top: '8px' } } }, ref: 'p' };
	const one = { name: 'sgs/form-field-text', attributes: {}, ref: 'one' };
	const flat = [ { name: 'sgs/form', attributes: { actionsTopMargin: { desktop: '34px' }, gap: { desktop: '0px' } }, ref: 'form' }, heading, lead, one ];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0, targets: [] } ) );
	nodes[ 0 ].targets = [ { id: '0:>form-grid', slot: '>form-grid' } ];
	foldFormGrid( { widths: { 1440: { '0:>form-grid': { styles: { 'row-gap': '20px', 'column-gap': '18px' } } } } }, nodes );
	formGridWrites( { nodes, flat, refOf: ( n ) => n.ref, has: () => true } );
	assert.deepEqual( flat[ 0 ].attributes.gap, { desktop: '20px 18px' } );
	assert.deepEqual( flat[ 0 ].attributes.actionsTopMargin, { desktop: '14px' } );
	assert.equal( lead.attributes.margin.desktop.top, '-12px' );
	assert.deepEqual( heading.attributes.margin, { desktop: { bottom: '0px' } }, 'NEGATIVE: the first child follows nothing' );
	assert.equal( one.attributes.margin, undefined, 'NEGATIVE: a field is spaced by the gap' );
} );

test( 'MUST FAIL: a flattened field grid gives its own top margin, less the row gap, to each field of its first row', () => {
	const run = ( { top, lead = true } ) => {
		const fields = [ 'half', 'half', 'full' ].map( ( width ) => ( { name: 'sgs/form-field-text', attributes: { width }, ref: width } ) );
		const flat = [ { name: 'sgs/form', attributes: {}, ref: 'form' }, ...( lead ? [ { name: 'sgs/text', attributes: {}, ref: 'p' } ] : [] ), ...fields ];
		const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0, targets: [] } ) );
		nodes[ 0 ].targets = [ { id: '0:>form-grid', slot: '>form-grid' } ];
		const snap = ( t ) => ( { '0:>form-grid': { styles: { 'row-gap': '20px', 'column-gap': '18px', 'margin-top': t } } } );
		foldFormGrid( { widths: { 1440: snap( top ), 375: snap( top ) } }, nodes );
		formGridWrites( { nodes, flat, refOf: ( n ) => n.ref, has: () => true } );
		return fields.map( ( f ) => f.attributes.margin );
	};
	const [ left, right, below ] = run( { top: '28px' } );
	assert.deepEqual( left, { desktop: { top: '8px' } } );
	assert.deepEqual( right, { desktop: { top: '8px' }, mobile: { top: '0px' } }, 'the second half stacks under the first on a phone' );
	assert.equal( below, undefined, 'NEGATIVE: a later row is spaced by the gap' );
	assert.equal( run( { top: '20px' } )[ 0 ], undefined, 'NEGATIVE: a margin the row gap already holds' );
	assert.deepEqual( run( { top: '28px', lead: false } )[ 0 ], { desktop: { top: '28px' } }, 'nothing above: no gap to give back' );
} );

test( 'MUST FAIL: a Submit button standing in its form gives its top margin to the actions row, whose own padding goes to 0', () => {
	const slot = '.sgs-form__inner > .sgs-form__actions > .sgs-form__button:nth-of-type(3)';
	const node = { name: 'sgs/form', attributes: {}, ref: 'form', draftChrome: { submitSlot: slot, submitPlace: { 1440: 'left' } } };
	const nodes = [ { index: 0, name: 'sgs/form', node, parent: null, targets: [ { id: `0:${ slot }`, slot } ] } ];
	const snap = () => ( { styles: { 'margin-top': '26px', 'padding-top': '16px' } } );
	const reads = { widths: { 1440: { [ `0:${ slot }` ]: snap() }, 768: { [ `0:${ slot }` ]: snap() }, 375: { [ `0:${ slot }` ]: snap() } }, declared: { 1440: { [ `0:${ slot }` ]: { 'margin-top': '26px' } } } };
	foldSubmitSpace( reads, nodes );
	assert.deepEqual( reads.widths[ 1440 ][ `0:${ slot }` ].styles, { 'padding-top': '16px' }, 'the margin is taken off the button\'s own reads' );
	assert.deepEqual( reads.declared[ 1440 ][ `0:${ slot }` ], {} );
	submitSpaceWrites( { nodes, flat: [ node ], refOf: ( n ) => n.ref, has: () => true } );
	assert.deepEqual( node.attributes.actionsTopMargin, { desktop: '26px' } );
	assert.deepEqual( node.attributes.actionsTopPadding, { desktop: '0px' } );
	const rowed = { name: 'sgs/form', attributes: {}, ref: 'rowed', draftChrome: { submitSlot: slot } };
	const other = [ { index: 0, name: 'sgs/form', node: rowed, parent: null, targets: [ { id: `0:${ slot }`, slot } ] } ];
	foldSubmitSpace( { widths: { 1440: { [ `0:${ slot }` ]: snap() } } }, other );
	submitSpaceWrites( { nodes: other, flat: [ rowed ], refOf: ( n ) => n.ref, has: () => true } );
	assert.deepEqual( rowed.attributes, {}, 'NEGATIVE: a button in a row of its own keeps its margin and the row its padding' );
} );

test( 'MUST FAIL: the consent row takes the draft row\'s smallest drawn height, never under the touch floor', () => {
	const node = { draftRef: { tpl: 'label' }, draftSlots: { '.sgs-form-field__consent > input': { tpl: 'box' } } };
	const at = ( h ) => ( { '1:': { layoutRect: { h } } } );
	const run = ( widths, n = node ) => consentRowWrites( { block: 'sgs/form-field-consent', node: n, target: { id: '1:' }, reads: { widths }, has: () => true } );
	assert.deepEqual( run( { 1440: at( 30 ), 375: at( 42 ) } ).writes, [ { attr: 'optionRowMinHeight', value: '30px', merge: 'replace' } ] );
	const small = run( { 1440: at( 21 ), 375: at( 42 ) } );
	assert.equal( small.writes[ 0 ].value, '24px' );
	assert.match( small.notes[ 0 ], /raised to 24px \(touch target\)/ );
	assert.deepEqual( run( { 1440: at( 18 ) }, { ...node, draftRef: { tpl: 'box' } } ).writes, [], 'NEGATIVE: a box with no row round it says nothing' );
} );

test( 'MUST FAIL: where the first field has no margin setting, the lead text holds the space over the grid under itself', () => {
	const run = ( { top, has = ( block ) => ! block.startsWith( 'sgs/form-field' ) } ) => {
		const lead = { name: 'sgs/text', attributes: { margin: { desktop: { top: '8px' } } }, ref: 'p' };
		const field = { name: 'sgs/form-field-tiles', attributes: {}, ref: 'f' };
		const flat = [ { name: 'sgs/form', attributes: {}, ref: 'form' }, { name: 'sgs/heading', attributes: {}, ref: 'h' }, lead, field ];
		const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, node: n, parent: 0 === i ? null : 0, targets: [] } ) );
		nodes[ 0 ].targets = [ { id: '0:>form-grid', slot: '>form-grid' } ];
		const snap = () => ( { '0:>form-grid': { styles: { 'row-gap': '20px', 'column-gap': '18px', 'margin-top': top } } } );
		foldFormGrid( { widths: { 1440: snap(), 768: snap(), 375: snap() } }, nodes );
		formGridWrites( { nodes, flat, refOf: ( n ) => n.ref, has } );
		return { lead, field };
	};
	const { lead, field } = run( { top: '28px' } );
	assert.deepEqual( lead.attributes.margin, { desktop: { top: '-12px', bottom: '8px' } } );
	assert.equal( field.attributes.margin, undefined );
	assert.deepEqual( gapMarginOf( lead ), { 375: 8, 768: 8, 1440: 8 }, 'Solve leaves the margin' );
	assert.deepEqual( run( { top: '20px' } ).lead.attributes.margin, { desktop: { top: '-12px' } }, 'NEGATIVE: the row gap already is the space' );
	assert.deepEqual( run( { top: '28px', has: () => true } ).lead.attributes.margin, { desktop: { top: '-12px' } }, 'NEGATIVE: a field with a margin setting takes its own' );
} );
