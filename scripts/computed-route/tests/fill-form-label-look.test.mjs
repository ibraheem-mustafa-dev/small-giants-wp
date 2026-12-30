// The form's label settings follow the labels and group questions the draft draws (lib/fill-form-behaviour.mjs::labelLookWrites).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { labelLookWrites, questionPlacementWrites, questionLine } from '../lib/fill-form-behaviour.mjs';
import { formWrites } from '../lib/fill-form.mjs';
import { openDb } from '../lib/db.mjs';

const at = ( size, weight = '700', colour = 'rgb(58, 46, 38)' ) => ( { size, weight, colour } );
const views = ( d, t = d, m = t ) => ( { desktop: d, tablet: t, mobile: m } );
const has = () => true;
const run = ( o ) => Object.fromEntries( labelLookWrites( { has, ...o } ).map( ( w ) => [ w.attr, w.value ] ) );

test( 'agreeing labels and questions give the label settings alone', () => {
	const w = run( { labels: [ views( at( 13.5 ) ), views( at( 13.5 ) ) ], legends: [ views( at( 13.5 ) ) ] } );
	assert.deepEqual( w, { labelColour: '#3A2E26', labelFontSize: { desktop: 13.5 }, labelFontWeight: '700' } );
} );

test( 'a question drawn another way takes the legend settings', () => {
	const w = run( { labels: [ views( at( 13 ), at( 13 ), at( 12 ) ) ], legends: [ views( at( 15 ) ) ] } );
	assert.deepEqual( w.labelFontSize, { desktop: 13, mobile: 12 } );
	assert.deepEqual( w.legendFontSize, { desktop: 15 } );
} );

test( 'labels that disagree, or none drawn, write nothing; a saved value is not written again', () => {
	assert.deepEqual( run( { labels: [ views( at( 13 ) ), views( at( 14 ) ) ] } ), {} );
	assert.deepEqual( run( {} ), {} );
	assert.deepEqual( run( { labels: [ views( at( 13 ) ) ], attributes: { labelFontSize: { desktop: 13 }, labelFontWeight: '700', labelColour: '#3A2E26' } } ), {} );
} );

// A field outside any sgs/form (a product's gift note) has no form to carry its label's look: the field's own settings take
// it (lib/fill-form.mjs::formWrites). The database answers for a setting the field's block.json declares, as a seeded one does.
const BLOCKS = new URL( '../../../plugins/sgs-blocks/src/blocks/', import.meta.url );
function seededDb() {
	const db = openDb();
	const declares = ( block, attr ) => !! JSON.parse( fs.readFileSync( new URL( `${ block.slice( 4 ) }/block.json`, BLOCKS ), 'utf8' ) ).attributes?.[ attr ];
	return {
		prepare: ( sql ) => {
			const real = db.prepare( sql );
			return {
				get: ( ...args ) => real.get( ...args ) ?? ( sql.includes( 'FROM block_attributes' ) && 2 === args.length && args[ 0 ].startsWith( 'sgs/form-field-' ) && declares( ...args ) ? { default_value: null, enum_values: null } : undefined ),
				all: ( ...args ) => real.all( ...args ),
			};
		},
	};
}
const field = ( name, index, parent ) => ( { index, name, parent, targets: [ { slot: '', id: `t${ index }`, finder: { tpl: `R/${ index }#0` } } ] } );
function pass( { inForm } ) {
	const area = { name: 'sgs/form-field-textarea', attributes: { label: 'Your message' }, innerBlocks: [] };
	const wrap = { name: inForm ? 'sgs/form' : 'sgs/container', attributes: {}, innerBlocks: [ area ] };
	const nodes = [ { index: 0, name: wrap.name, parent: null, targets: [] }, field( area.name, 1, 0 ) ];
	const form = { tag: 'textarea', type: 'textarea', id: null, name: null, required: false, labelLook: at( 15, '700', 'rgb(58, 42, 34)' ) };
	const reads = { widths: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { t1: { form } } ] ) ) };
	const out = formWrites( { rawSnapshot: null, nodes, flat: [ wrap, area ], refOf: ( n ) => ( n === area ? 'field' : 'wrap' ), reads, facts: {}, db: seededDb() } );
	return ( block ) => Object.fromEntries( out.writes.filter( ( w ) => w.block === block && /^(label|legend)(Colour|Font)/.test( w.attr ) ).map( ( w ) => [ w.attr, w.after ] ) );
}

test( 'a field outside any form takes its own label look', () => {
	const of = pass( { inForm: false } );
	assert.deepEqual( of( 'sgs/form-field-textarea' ), { labelColour: '#3A2A22', labelFontSize: { desktop: 15 }, labelFontWeight: '700' } );
} );

test( 'a field inside a form leaves its label look to the form', () => {
	const of = pass( { inForm: true } );
	assert.deepEqual( of( 'sgs/form-field-textarea' ), {} );
	assert.deepEqual( of( 'sgs/form' ), { labelColour: '#3A2A22', labelFontSize: { desktop: 15 }, labelFontWeight: '700' } );
} );

const place = ( widths, attributes ) => Object.fromEntries( questionPlacementWrites( { widths, attributes } ).map( ( w ) => [ w.attr, w.value ] ) );
const side = ( gap ) => ( { beside: true, gap } );
const over = { beside: false, gap: null };

test( 'MUST FAIL: a question beside its choices on wide screens and above them on a phone is placed per device', () => {
	assert.deepEqual( place( [ side( 16 ), side( 16 ), over ] ), { questionPlacement: { desktop: 'beside', mobile: 'above' }, questionGap: '16px' } );
} );

test( 'negative control: a question above its choices everywhere writes nothing; the block\'s own gap is not written', () => {
	assert.deepEqual( place( [ over, over, over ] ), {} );
	assert.deepEqual( place( [ null, null, null ] ), {} );
	assert.deepEqual( place( [ side( 12 ), side( 12 ), side( 12 ) ] ), { questionPlacement: { desktop: 'beside' } } );
	assert.deepEqual( place( [ side( 12 ), null, null ], { questionPlacement: { desktop: 'beside' } } ), {} );
} );

test( 'MUST FAIL: the question and the first choice are compared by their boxes: same line and before it, or not', () => {
	const box = ( x, y, w, h ) => ( { x, y, w, h } );
	// The leftmost box read on the choices is the first choice, whichever slot holds it.
	assert.deepEqual( questionLine( box( 141, 2096, 61, 24 ), [ box( 305, 2088, 80, 41 ), box( 218, 2088, 75, 41 ) ] ), { beside: true, gap: 16 } );
	// A 4px margin after the question is its own, so the gap between the two is the other 12px.
	assert.deepEqual( questionLine( box( 141, 2096, 61, 24 ), [ box( 218, 2088, 75, 41 ) ], 4 ), { beside: true, gap: 12 } );
	assert.deepEqual( questionLine( box( 141, 2040, 61, 24 ), [ box( 141, 2088, 75, 41 ) ] ), { beside: false, gap: null } );
	assert.equal( questionLine( undefined, [ box( 141, 2088, 75, 41 ) ] ), null );
	assert.equal( questionLine( box( 141, 2040, 61, 24 ), [ undefined ] ), null );
} );

// A field the page never rendered (`draftUnrendered`): the mark is on the skeleton node, and the output node has none.
function unrendered( labelInside ) {
	const count = { name: 'sgs/form-field-number', attributes: { label: 'How many' }, innerBlocks: [] };
	const wrap = { name: 'sgs/form', attributes: {}, innerBlocks: [ count ] };
	const root = { slot: '', id: 't1', lookOnly: true, finder: { tpl: 'R/0#0' } };
	const nodes = [ { index: 0, name: wrap.name, parent: null, targets: [], node: wrap }, { index: 1, name: count.name, parent: 0, targets: [ root ], node: { ...count, draftUnrendered: { tpl: 'R/1', like: 'R/0#0' } } } ];
	const reads = { widths: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, { t1: { form: { tag: 'input', type: 'text', labelInside } } } ] ) ) };
	const out = formWrites( { rawSnapshot: null, nodes, flat: [ wrap, count ], refOf: ( n ) => ( n === count ? 'field' : 'wrap' ), reads, facts: {}, db: seededDb() } );
	return Object.fromEntries( out.writes.filter( ( w ) => /^floatingLabel/.test( w.attr ) ).map( ( w ) => [ w.attr, w.after ] ) );
}

test( 'MUST FAIL: a field never rendered takes the label place of the field it is drawn like', () => {
	assert.deepEqual( unrendered( false ), { floatingLabel: false } );
	assert.deepEqual( unrendered( true ), { floatingLabelPosition: 'inside' } );
} );
