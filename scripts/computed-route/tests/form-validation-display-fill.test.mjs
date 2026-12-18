// R094: the pipeline half of the form's `validationDisplay` setting. A draft that turns the browser's own checking off
// (`noValidate` on its <form>) or draws its own errors from state (its script writes `errs`) gets `validationDisplay: inline`
// written on the form; a draft that does neither shows only the browser's popup, and gets `validationDisplay: browser` (the form block's
// browser-only mode: no inline messages, outlines or marks; IN-160, IN-161, 18 December 2026). A draft's "choose at least one" copy, set by a flag line (`errs.topic = true` shown by a
// template message), reaches the field as its required copy. Fixtures: tests/fixtures/form-behaviour (Indus enquiry form: noValidate
// and a flag error; Mama's contact form: the browser's popup only), plus excerpts of Indus's trade form (a shared `errs[f.name]`
// line, no noValidate) and Eye Care's form (neither).
// The framework DB read here holds no `validationDisplay` or tiles `msgRequired` row until it is reseeded from block.json, so the
// tests lay those rows over it (`withRows`): the writes are what the pipeline does once the rows are there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { formWrites } from '../lib/fill-form.mjs';
import { validationDisplayOf, validationDisplayWrites } from '../lib/fill-form-behaviour.mjs';
import { requiredCopyOf, copyFor } from '../lib/fill-form-schema.mjs';
import { openDb } from '../lib/db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = path.join( HERE, 'fixtures', 'form-behaviour' );
const read = ( ...p ) => JSON.parse( fs.readFileSync( path.join( FIX, ...p ), 'utf8' ) );
const clone = ( o ) => JSON.parse( JSON.stringify( o ) );

// The DB with `rows` ([ block, attr ]) laid over it as attributes the block holds.
// The rows under test (FORM_ROWS) answer from `rows` alone, whatever the framework DB holds, so a test can stand for a block that has
// them and one that does not yet; every other row comes from the DB.
function withRows( db, rows ) {
	return { prepare: ( sql ) => {
		const st = db.prepare( sql );
		return /FROM block_attributes WHERE block_slug = \? AND attr_name = \?/.test( sql ) ? { ...st, get: ( b, a ) => ( FORM_ROWS.some( ( [ rb, ra ] ) => rb === b && ra === a ) ? ( rows.some( ( [ rb, ra ] ) => rb === b && ra === a ) ? { default_value: null } : undefined ) : st.get( b, a ) ) } : st;
	} };
}
const FORM_ROWS = [ [ 'sgs/form', 'validationDisplay' ], [ 'sgs/form-field-tiles', 'msgRequired' ] ];
const displayOf = ( out ) => out.writes.filter( ( w ) => 'validationDisplay' === w.attr ).map( ( w ) => [ w.block, w.after ] );

function run( { facts, tree, component, folder, rows = FORM_ROWS } ) {
	const flat = [];
	const walk = ( list ) => list.forEach( ( n ) => {
		flat.push( n );
		walk( n.innerBlocks || [] );
	} );
	walk( tree );
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, targets: n.draftRef ? [ { slot: '', id: `t${ index }`, finder: { tpl: n.draftRef.tpl } } ] : [] } ) );
	const reads = { widths: { 1440: Object.fromEntries( flat.map( ( n, i ) => [ `t${ i }`, { form: null } ] ) ) } };
	const db = openDb();
	const out = formWrites( { nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, reads, facts, db: withRows( db, rows ), component, folder } );
	db.close();
	return out;
}

const INDUS_TRADE = `<form onSubmit="{{ submit }}"><sc-for each="{{ fields }}"><input name="{{ f.name }}"/></sc-for></form>
validate() {
  if (f.req && empty) errs[f.name] = f.type === 'chips' ? 'Please choose at least one option' : 'This field is required';
  else if (!empty && f.rx && !f.rx.test(String(val).trim())) errs[f.name] = f.rxMsg;
}`;
const EYE_CARE = `<form onSubmit="{{ book }}" className="eyecare-form"><input type="text" name="name"/><button type="submit">Book</button></form>
book = (e) => { e.preventDefault(); this.setState({ booked: true }); };`;

test( 'validationDisplayOf: noValidate or a script that writes errs is inline; neither is browser', () => {
	assert.equal( validationDisplayOf( { formAttrs: { noValidate: '{{ true }}' }, script: '' } ).mode, 'inline' );
	assert.equal( validationDisplayOf( { formAttrs: { novalidate: '' }, script: '' } ).mode, 'inline', 'a bare attribute' );
	assert.equal( validationDisplayOf( { formAttrs: {}, script: INDUS_TRADE } ).mode, 'inline', 'the shared errs[f.name] line' );
	assert.equal( validationDisplayOf( { formAttrs: {}, script: "if (!v.name) errs.name = 'Please enter your name';" } ).mode, 'inline' );
	assert.equal( validationDisplayOf( { formAttrs: {}, script: 'errs.topic = true' } ).mode, 'inline', 'a flag' );
	assert.equal( validationDisplayOf( { formAttrs: { className: 'eyecare-form' }, script: EYE_CARE } ).mode, 'browser', 'Eye Care\'s form: the browser popup only' );
	assert.equal( validationDisplayOf( { formAttrs: {}, script: '' } ).mode, 'browser' );
	// Controls: a noValidate switched off, and a script that only reads errs, are not inline.
	for ( const off of [ '{{ false }}', '{{ null }}', '{{undefined}}' ] ) {
		assert.equal( validationDisplayOf( { formAttrs: { noValidate: off }, script: '' } ).mode, 'browser', off );
	}
	assert.equal( validationDisplayOf( { formAttrs: {}, script: 'if (errs.name == "x") {} const e = errs.name === 1;' } ).mode, 'browser', 'a comparison is no write' );
	assert.equal( validationDisplayOf( { formAttrs: {}, script: 'errsList.name = 1; myerrs.x = 2' } ).mode, 'browser', 'only the errs state' );
} );

test( 'MUST FAIL: Indus\'s enquiry form (noValidate and its own errors) is written validationDisplay inline', () => {
	const facts = read( 'indus', 'facts.json' );
	const tree = read( 'indus', 'form-enquiry.skeleton.json' );
	const out = run( { facts, tree, component: 'EnquiryForm', folder: path.join( FIX, 'indus' ) } );
	assert.deepEqual( displayOf( out ), [ [ 'sgs/form', 'inline' ] ] );
	assert.equal( tree[ 0 ].attributes.validationDisplay, 'inline', 'written onto the form node' );
	assert.deepEqual( out.unmapped.filter( ( u ) => 'validation display' === u.property ), [] );
} );

test( 'MUST FAIL: Mama\'s contact form (the browser\'s popup only) is written validationDisplay browser, and says why in a note', () => {
	const facts = read( 'mamas', 'facts.json' );
	const tree = read( 'mamas', 'form-send.skeleton.json' );
	const out = run( { facts, tree, component: 'Contact', folder: path.join( FIX, 'mamas' ) } );
	assert.deepEqual( displayOf( out ), [ [ 'sgs/form', 'browser' ] ] );
	assert.equal( tree[ 0 ].attributes.validationDisplay, 'browser' );
	assert.ok( out.notes.some( ( n ) => /validationDisplay browser/.test( n ) ), out.notes.join( '|' ) );
} );

test( 'the same Mama\'s form with noValidate added, or with a script that writes errs, becomes inline (the control for the one above)', () => {
	const facts = read( 'mamas', 'facts.json' );
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'form-vd-' ) );
	for ( const [ label, edit ] of [ [ 'errs', ( s ) => s.replace( 'this.setState({ sent: true });', "errs.name = 'Enter your name'; this.setState({ sent: true });" ) ] ] ) {
		const src = fs.readFileSync( path.join( FIX, 'mamas', 'Contact.dc.html' ), 'utf8' );
		const next = edit( src );
		assert.notEqual( next, src, `${ label } edit applied` );
		fs.writeFileSync( path.join( dir, 'Contact.dc.html' ), next );
		const out = run( { facts, tree: read( 'mamas', 'form-send.skeleton.json' ), component: 'Contact', folder: dir } );
		assert.deepEqual( displayOf( out ), [ [ 'sgs/form', 'inline' ] ], label );
	}
	// noValidate on the template's <form> (the fact record carries the element's attributes).
	const f2 = clone( facts );
	const form = Object.values( f2.elements ).map( ( e ) => e.template ).find( ( t ) => t && 'form' === t.tag );
	assert.ok( form, 'the contact form element is in the fixture' );
	form.attrs = { ...form.attrs, noValidate: '{{ true }}' };
	const out = run( { facts: f2, tree: read( 'mamas', 'form-send.skeleton.json' ), component: 'Contact', folder: path.join( FIX, 'mamas' ) } );
	assert.deepEqual( displayOf( out ), [ [ 'sgs/form', 'inline' ] ] );
} );

test( 'a form block with no validationDisplay setting yet is a named gap, never a silent drop', () => {
	const out = run( { facts: read( 'indus', 'facts.json' ), tree: read( 'indus', 'form-enquiry.skeleton.json' ), component: 'EnquiryForm', folder: path.join( FIX, 'indus' ), rows: [] } );
	assert.deepEqual( displayOf( out ), [] );
	assert.equal( out.unmapped.filter( ( u ) => 'validation display' === u.property ).length, 1 );
} );

test( 'validationDisplayWrites: a node with no form record writes nothing', () => {
	const out = validationDisplayWrites( { node: { attributes: {}, draftRef: { tpl: 'Nowhere/1' } }, block: 'sgs/form', factRecord: read( 'indus', 'facts.json' ), component: 'EnquiryForm', folder: path.join( FIX, 'indus' ), has: () => true } );
	assert.deepEqual( out, { writes: [], unmapped: [], notes: [] } );
} );

test( 'MUST FAIL: a flag line shown by a template message is the field\'s required copy (Indus\'s topic chips)', () => {
	const src = fs.readFileSync( path.join( FIX, 'indus', 'EnquiryForm.dc.html' ), 'utf8' );
	const c = requiredCopyOf( src );
	assert.equal( c.fields.topic?.required, 'Please choose at least one topic' );
	assert.equal( c.fields.name.required, 'Please enter your name', 'the string lines still read' );
	assert.equal( c.fields.email.required, 'Enter a valid email address' );
	assert.deepEqual( copyFor( c, [ 'enq-topic' ], null ), { required: 'Please choose at least one topic' } );
	assert.deepEqual( copyFor( c, [ 'enq-phone' ], null ), {}, 'a control the flag does not name takes no copy' );
	// Controls: a flag with no message in the template gives nothing; a message bound to another flag is not borrowed.
	assert.equal( requiredCopyOf( "errs.topic = true;\n<div>no message</div>" ).fields.topic, undefined );
	assert.equal( requiredCopyOf( src.replace( /errs\.topic = true/, 'errs.other = true' ) ).fields.topic, undefined );
	assert.equal( requiredCopyOf( src.replace( 'if (!this.state.topic.length) errs.topic = true;', 'if (this.state.topic.length > 3) errs.topic = true;' ) ).fields.topic, undefined, 'a guard that is not an empty test names no required copy' );
	const both = requiredCopyOf( src.replace( 'if (!this.state.topic.length) errs.topic = true;', "if (!v.topic) errs.topic = 'Pick a topic';\nif (!this.state.topic.length) errs.topic = true;" ) );
	assert.equal( both.fields.topic.required, 'Pick a topic', 'the copy a string line gave the field is kept' );
} );
