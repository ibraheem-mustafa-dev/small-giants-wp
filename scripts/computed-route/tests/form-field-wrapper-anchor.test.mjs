// A form field block with no input part of its own (the file zone, the consent tick) stands on the draft's field wrapper, the <label> round its
// control, and reads the control as its control part (rules.formControl.wrapperAnchored; lib/skeleton-propose.mjs): the control's own look (an
// 18px tick box with a 1px margin, a native file input's dashed border and padding) is the part's, never the field root's. Real case (fix card
// R057, Indus careers form): the block stood on the <input>, so the tick's 18px width landed on the root and the whole consent row was 18px wide,
// the text squeezed and the validation message one letter per line. The consent field's words are its consentText. Fixture: the Indus
// careers form's inventory (tests/fixtures/form-field-anchor, a clone's saved skeleton inventory); Mama's contact and Eye Care's contact
// inventories are the other clients' form drafts (controls that must stay as they were). Offline: proposeSkeleton reads only its arguments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodes } from './fix-skeleton-helper.mjs';

const careers = () => fixture( 'form-field-anchor', 'form-careers.inventory.json' );
const run = ( inv, client = 'indus', surface = 'form-careers' ) => propose( inv, { client, surface, kind: 'form' } );
const fieldNodes = ( r ) => nodes( r.skeleton ).filter( ( n ) => /^sgs\/form-field-/.test( n.name ) );
const byInput = ( r, key ) => fieldNodes( r ).find( ( n ) => n.draftRef?.tpl === key || Object.values( n.draftSlots || {} ).some( ( f ) => f.tpl === key ) );

const CASES = [ [ 'Indus careers CV file field', /^sgs\/form-field-file$/, 'Root/568#0', 'Root/555#5' ], [ 'Indus consent checkbox', /^sgs\/form-field-(consent|checkbox)$/, 'Root/570#0', 'Root/569#0' ] ];
for ( const [ label, name, input, wrapper ] of CASES ) {
	test( `${ label } is anchored on the wrapper ${ wrapper }, with the input ${ input } as a part finder`, () => {
		const n = byInput( run( careers() ), input );
		assert.ok( n && name.test( n.name ), `no ${ name } node carries the input ${ input }` );
		assert.equal( n.draftRef?.tpl, wrapper, `expected the block anchored on the wrapper ${ wrapper }, got draftRef ${ n.draftRef?.tpl } (the <input> itself)` );
		const slots = Object.entries( n.draftSlots || {} ).filter( ( [ , f ] ) => f.tpl === input );
		assert.equal( slots.length, 1, `expected the input ${ input } as one draftSlots finder, got ${ JSON.stringify( n.draftSlots ) }` );
		assert.ok( slots[ 0 ][ 0 ] && slots[ 0 ][ 0 ] !== '', 'the control part has a slot path of its own, never the root' );
		assert.equal( Object.values( n.draftSlots ).some( ( f ) => f.tpl === wrapper ), false, 'the wrapper is the root, not also a part' );
	} );
}

test( 'the draft\'s label text is still the field\'s text, and no label or control element becomes a second block', () => {
	const r = run( careers() );
	const file = byInput( r, 'Root/568#0' );
	assert.equal( file.attributes.label, 'CV' );
	assert.equal( fieldNodes( r ).filter( ( n ) => [ 'Root/555#5', 'Root/568#0', 'Root/569#0', 'Root/570#0' ].some( ( k ) => n.draftRef?.tpl === k || Object.values( n.draftSlots || {} ).some( ( f ) => f.tpl === k ) ) ).length, 2 );
	assert.deepEqual( nodes( r.skeleton ).filter( ( n ) => [ 'Root/555#5', 'Root/569#0' ].includes( n.draftRef?.tpl ) ).map( ( n ) => n.name.replace( /-(consent|checkbox)$/, '-tick' ) ), [ 'sgs/form-field-file', 'sgs/form-field-tick' ], 'each wrapper is one block\'s root only' );
	assert.deepEqual( r.problems, [] );
} );

// A required lone checkbox is the consent field: its words are the block's consentText (the attribute render.php prints), not its label.
test( 'the consent field\'s words are written to consentText', () => {
	const inv = careers();
	inv.elements.find( ( e ) => 'Root/570#0' === e.key ).attrs.required = '';
	const n = byInput( run( inv ), 'Root/570#0' );
	assert.equal( n.name, 'sgs/form-field-consent' );
	assert.equal( n.attributes.consentText, 'I agree to Indus Foods contacting me about this enquiry.' );
	assert.equal( 'label' in n.attributes, false, `the words are not also the label: ${ JSON.stringify( n.attributes ) }` );
	assert.equal( n.draftRef?.tpl, 'Root/569#0' );
} );

// Controls: the fields that have an input part of their own, and a control with no wrapper of its own, stay on the control.
test( 'negative control: a text, email, select and textarea field stay anchored on their own control', () => {
	const r = run( careers() );
	for ( const [ block, key ] of [ [ 'sgs/form-field-text', 'Root/560#0' ], [ 'sgs/form-field-email', 'Root/560#1' ], [ 'sgs/form-field-select', 'Root/562#0' ], [ 'sgs/form-field-textarea', 'Root/566#0' ] ] ) {
		const n = fieldNodes( r ).find( ( x ) => x.name === block && x.draftRef?.tpl === key );
		assert.ok( n, `${ block } stays anchored on ${ key }: ${ JSON.stringify( fieldNodes( r ).map( ( x ) => [ x.name, x.draftRef?.tpl ] ) ) }` );
	}
} );

test( 'negative control: a consent control whose wrapper is not a label (a div the form lays out) stays on the control', () => {
	const inv = careers();
	inv.elements.find( ( e ) => 'Root/569#0' === e.key ).tag = 'div';
	const n = byInput( run( inv ), 'Root/570#0' );
	assert.equal( n.draftRef?.tpl, 'Root/570#0' );
} );

test( 'negative control: a label holding two controls is no one field\'s wrapper, so neither is anchored on it', () => {
	const inv = careers();
	// A second file input in the CV label: the label holds two fields.
	const file = inv.elements.find( ( e ) => 'Root/568#0' === e.key );
	inv.elements.push( { ...structuredClone( file ), key: 'Root/568#1', tpl: 568 } );
	const r = run( inv );
	for ( const n of fieldNodes( r ) ) {
		assert.notEqual( n.draftRef?.tpl, 'Root/555#5', `${ n.name } is anchored on a wrapper holding two fields` );
	}
} );

// The other clients' form drafts: a text control in its own label (Mama's contact) and controls sharing a div (Eye Care's contact) are the
// fields' own text, email, select and textarea blocks, anchored on their controls as before.
for ( const [ client, file, surface ] of [ [ 'mamas', 'mamas-contact.inventory.json', 'contact' ], [ 'eye', 'eye-care-contact.inventory.json', 'contact' ] ] ) {
	test( `${ client }'s contact form: every field block stays anchored on its own control`, () => {
		const r = run( fixture( 'form-field-anchor', file ), client, surface );
		const fields = fieldNodes( r );
		assert.ok( fields.length >= 3, `${ fields.length } field blocks` );
		for ( const n of fields ) {
			assert.ok( /^Root\/\d+#\d+$/.test( n.draftRef?.tpl ), n.name );
			assert.equal( Object.keys( n.draftSlots || {} ).length <= 1, true );
			const key = n.draftRef.tpl;
			const el = fixture( 'form-field-anchor', file ).elements.find( ( e ) => e.key === key );
			assert.ok( [ 'input', 'select', 'textarea', 'sc-raw-select' ].includes( el.tag ), `${ n.name } is anchored on a ${ el.tag }, not a control` );
		}
	} );
}

// A label the skeleton keeps as a block of its own (a wrapper whose looks no part of the field block reads) is never the field block's
// element: one draft element read by two blocks is a proposal problem. Real case (Eye Care checkout and template-checkout, whose inventories
// are the same): the "Create an account" tick sits in a label painted with a flex row, a 12px gap, a 2px top padding and a 44px minimum
// height; its padding has no reader, so the label stays an sgs/container, and the checkbox block stays on its input.
test( 'Eye Care checkout: a label kept as a container is not also the checkbox block\'s element, and the proposal has no problem', () => {
	const inv = fixture( 'form-field-anchor', 'eye-care-checkout.inventory.json' );
	const r = propose( inv, { client: 'eye', surface: 'checkout', kind: 'page' } );
	assert.deepEqual( r.problems, [], `problems: ${ JSON.stringify( r.problems ) }` );
	const label = nodes( r.skeleton ).find( ( n ) => 'Root/758#0' === n.draftRef?.tpl );
	assert.equal( label?.name, 'sgs/container', 'the label is the container it was before' );
	const tick = byInput( r, 'Root/759#0' );
	assert.ok( tick && /^sgs\/form-field-(consent|checkbox)$/.test( tick.name ), 'the tick is a checkbox field block' );
	assert.equal( tick.draftRef?.tpl, 'Root/759#0', 'the tick stands on its own input' );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'Root/758#0' === n.draftRef?.tpl ).length, 1, 'the label is read by one block' );
} );

// The control: where every look of the label has a reader (Indus careers), the label is dissolved and the field stands on it, with no problem.
test( 'Indus careers: a label whose looks the field block reads stays anchored, with no problem', () => {
	const r = run( careers() );
	assert.deepEqual( r.problems, [], `problems: ${ JSON.stringify( r.problems ) }` );
	assert.equal( byInput( r, 'Root/570#0' ).draftRef?.tpl, 'Root/569#0' );
} );
