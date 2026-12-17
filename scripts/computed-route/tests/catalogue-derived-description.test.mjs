// A product's description the draft builds with one of its own methods (EC-129; lib/catalogue-derived.mjs, lib/catalogue-records.mjs::
// descriptionField): `Object.assign( {}, p, { blurb: this.blurb( p ) } )` makes `{{ cur.blurb }}` a field no record holds, so the
// catalogue wrote no description and the product page kept the first product's words as fixed text. The method runs on each record in a
// sandbox, and the field is then the product's description like a stored one. Tests marked MUST FAIL fail without the code.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogueSources } from '../lib/catalogue-source.mjs';
import { descriptionField, recordLists } from '../lib/catalogue-records.mjs';
import { derivedFields, derivedValues } from '../lib/catalogue-derived.mjs';
import { productFieldsOf } from '../lib/template-pieces-context.mjs';
import { parseLogic } from '../lib/intake-ast.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const handoff = ( client ) => path.join( REPO, 'sites', client, 'handoff' );
const LONG = 'is a frame with enough words in its description to read as one';

test( 'MUST FAIL: a description the draft builds with its own method is each product\'s own text, and the product page reads it as the description field', () => {
	const folder = handoff( 'eye-care-ward-end' );
	const ctx = catalogueSources( folder );
	const [ list ] = recordLists( ctx ).lists;
	const field = descriptionField( ctx, list.records, [ list.key, 'name', list.prices.price, list.prices.rrp ].filter( Boolean ) );
	assert.equal( field, 'blurb' );
	const text = ( name ) => list.records.find( ( r ) => r.name === name )[ field ];
	assert.match( text( 'Aviator Classic' ), /^The Ray-Ban Aviator Classic, in Gold \/ Green G-15\. The pilot shape/ );
	assert.match( text( 'Oversized Cat-Eye' ), /^The Gucci Oversized Cat-Eye, in Ivory \/ Brown gradient\. The cat-eye lifts/ );
	assert.equal( new Set( list.records.map( ( r ) => r[ field ] ) ).size, list.records.length, 'every product has its own words' );
	assert.deepEqual( productFieldsOf( folder ).description, [ 'blurb' ] );
} );

test( 'NEGATIVE: a draft whose records hold a stored description keeps it, and builds nothing', () => {
	const ctx = catalogueSources( handoff( 'mamas-munches-redesign' ) );
	const [ list ] = recordLists( ctx ).lists;
	const keys = list.records.map( ( r ) => Object.keys( r ).sort().join() );
	assert.equal( descriptionField( ctx, list.records, [ list.key, 'name', list.prices.price, list.prices.rrp ].filter( Boolean ) ), 'short' );
	assert.deepEqual( list.records.map( ( r ) => Object.keys( r ).sort().join() ), keys, 'no field is added to a record' );
} );

// A one-component fixture: the template shows `{{ cur.<field> }}`; the logic decorates each record by `decorate`.
const ctxOf = ( { decorate, methods = '', template = '<p>{{ cur.blurb }}</p>', state = '' } ) => {
	const logic = `class Page {\n${ state }\n${ methods }\n  vals(p){ ${ decorate } }\n}`;
	const idx = parseLogic( logic );
	return { sources: [ { file: 'Page.dc.html', idx, kind: 'logic', text: template, draft: { cut: { templateStart: 0, templateEnd: template.length } } } ] };
};
const RECORDS = () => [ { id: 'a', name: 'A', shape: 'Round' }, { id: 'b', name: 'B', shape: 'Square' } ];
const BLURB = `  blurb(p){ return p.name + ' ${ LONG } in a ' + p.shape + ' shape.'; }`;
const find = ( ctx, records = RECORDS() ) => ( { field: descriptionField( ctx, records, [ 'id', 'name' ] ), records } );

test( 'MUST FAIL: both decorating shapes are read, and each record gets the method\'s text', () => {
	for ( const decorate of [ 'return Object.assign( {}, p, { blurb: this.blurb( p ) } );', 'return { ...p, blurb: this.blurb( p ) };' ] ) {
		const { field, records } = find( ctxOf( { decorate, methods: BLURB } ) );
		assert.equal( field, 'blurb', decorate );
		assert.deepEqual( records.map( ( r ) => r.blurb ), [ `A ${ LONG } in a Round shape.`, `B ${ LONG } in a Square shape.` ] );
	}
	assert.deepEqual( derivedFields( ctxOf( { decorate: 'return { ...p, blurb: this.blurb( p ), up: 1 };', methods: BLURB } ).sources[ 0 ].idx ), [ { key: 'blurb', method: 'blurb' } ] );
} );

test( 'MUST FAIL: the method runs at the component\'s initial state', () => {
	const methods = `  blurb(p){ return p.name + ' ${ LONG } in size ' + this.state.size + ' with ' + this.helper(p) + '.'; }\n  helper(p){ return p.shape.toLowerCase(); }`;
	const { field, records } = find( ctxOf( { decorate: 'return { ...p, blurb: this.blurb( p ) };', methods, state: "  state = { size: 'M', open: null };" } ) );
	assert.equal( field, 'blurb' );
	assert.equal( records[ 1 ].blurb, `B ${ LONG } in size M with square.` );
} );

test( 'NEGATIVE controls: nothing is written when the method cannot be run, gives short words, is not shown as text, is not the record\'s, or the record holds the field', () => {
	const decorate = 'return { ...p, blurb: this.blurb( p ) };';
	// A method reading a global the sandbox lacks is unread, never guessed.
	assert.equal( find( ctxOf( { decorate, methods: `  blurb(p){ return window.copy + '${ LONG }'; }` } ) ).field, null );
	// Short words are a label, not a description.
	assert.equal( find( ctxOf( { decorate, methods: '  blurb(p){ return p.name + " frame"; }' } ) ).field, null );
	// A method giving a number for a record is no text.
	assert.equal( find( ctxOf( { decorate, methods: '  blurb(p){ return p.name === "A" ? 1 : "x"; }' } ) ).field, null );
	// A field the page does not show as text is not its description.
	assert.equal( find( ctxOf( { decorate, methods: BLURB, template: '<p>{{ cur.name }}</p>' } ) ).field, null );
	// A call with another argument than the decorated record is no decoration of it.
	assert.equal( find( ctxOf( { decorate: 'return { ...p, blurb: this.blurb( p.name ) };', methods: BLURB } ) ).field, null );
	assert.equal( find( ctxOf( { decorate: 'return { ...p, blurb: this.blurb() };', methods: BLURB } ) ).field, null );
	// A record that already holds the field keeps it (a stored description is read as before).
	const stored = RECORDS().map( ( r ) => ( { ...r, blurb: `${ r.name } ${ LONG } written in the record itself.` } ) );
	const kept = find( ctxOf( { decorate, methods: '  blurb(p){ return "x"; }' } ), stored );
	assert.equal( kept.field, 'blurb' );
	assert.equal( kept.records[ 0 ].blurb, `A ${ LONG } written in the record itself.` );
	// A stored field of short words is not rebuilt over, though a method could give long ones.
	const short = RECORDS().map( ( r ) => ( { ...r, blurb: 'x' } ) );
	const left = find( ctxOf( { decorate, methods: BLURB } ), short );
	assert.equal( left.field, null );
	assert.deepEqual( left.records.map( ( r ) => r.blurb ), [ 'x', 'x' ] );
	// A call handing the method another value than the decorated record is no decoration of it.
	assert.equal( find( ctxOf( { decorate: 'const q = p.name; return { ...p, blurb: this.blurb( q ) };', methods: BLURB } ) ).field, null );
	// A method giving anything but words for a record is unread.
	assert.equal( derivedValues( ctxOf( { decorate, methods: '  blurb(p){ return p.name === "A" ? 1 : "x"; }' } ), ctxOf( { decorate, methods: '  blurb(p){ return p.name === "A" ? 1 : "x"; }' } ).sources[ 0 ], 'blurb', RECORDS() ), null );
	// A method still working after the limit is stopped, and gives nothing (a long loop that would end with words).
	// The loop never ends, so only the limit stops it; the test hands a short limit so it does not wait the real one out.
	const slow = `  blurb(p){ for ( ;; ) {} }`;
	const slowCtx = ctxOf( { decorate, methods: slow } );
	assert.equal( derivedValues( slowCtx, slowCtx.sources[ 0 ], 'blurb', RECORDS(), 200 ), null );
	// A method that works for longer than the old 500 ms limit (a starved machine, as a busy build makes it) still gives its words.
	const late = `  blurb(p){ const end = Date.now() + 700; while ( Date.now() < end ) {} return p.name + ' ${ LONG } after a pause.'; }`;
	const lateCtx = ctxOf( { decorate, methods: late } );
	assert.deepEqual( derivedValues( lateCtx, lateCtx.sources[ 0 ], 'blurb', RECORDS().slice( 0, 1 ) ), [ `${ RECORDS()[ 0 ].name } ${ LONG } after a pause.` ] );
} );
