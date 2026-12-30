// R254, Spec 48 FR-48-57: a form's Submit button that is a direct child of the form (no actions row of its own to read the placement
// from) gives the form's `submitAlign` from where its box sits in its draft parent at each width read
// (lib/form-submit-align.mjs::submitPlaces and submitAlignOf, lib/skeleton-form-steps.mjs::formStepContext and absorbChrome record it
// as form.draftChrome.submitPlace, lib/fill-form-buttons.mjs::chromeWrites writes it through the setting's own values). Planted: the
// Indus careers and Mama's form-send shape, a 631px form row holding a 200px button.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { formStepNodes, formStepContext } from '../lib/skeleton-form-steps.mjs';
import { formWrites } from '../lib/fill-form.mjs';
import { chromeWrites } from '../lib/fill-form-buttons.mjs';
import { submitPlaces, submitAlignOf } from '../lib/form-submit-align.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const RULES = loadFacts( { db, client: 'fixture-client', repo: REPO } ).decisions.rules;
const VALUES = [ '', 'start', 'center', 'end', 'space-between' ];
const WIDTHS = [ 375, 768, 1440 ];

// A draft form row 631px wide at x 141 (padding 0) holding the button of width `w` at x `x`, at every width unless `at` overrides one.
const boxes = ( x, w, at = {} ) => Object.fromEntries( WIDTHS.map( ( k ) => [ k, at[ k ] ?? { x, y: 600, w, h: 54 } ] ) );
const parentBox = Object.fromEntries( WIDTHS.map( ( k ) => [ k, { x: 141, y: 500, w: 631, h: 300 } ] ) );
const form = { key: 'F/1#0', parentKey: null, box: parentBox, resolved: Object.fromEntries( WIDTHS.map( ( k ) => [ k, { 'padding-left': '0px', 'padding-right': '0px' } ] ) ) };
const button = ( box ) => ( { key: 'F/2#0', parentKey: form.key, tag: 'button', box, visible: { 375: true, 768: true, 1440: true }, template: { key: 'F/2#0', component: 'F', tag: 'button', realTag: 'button', attrs: { type: 'submit' }, words: 'Send message', holes: [], inFor: false, membership: { scFor: [] } } } );

test( 'MUST FAIL: a 200px button centred in the 631px row is centre, one at the left edge left, one at the right edge right, one filling the row full', () => {
	const at = ( x, w ) => Object.values( submitPlaces( button( boxes( x, w ) ), form ) );
	assert.deepEqual( at( 141 + 215.5, 200 ), [ 'centre', 'centre', 'centre' ] );
	assert.deepEqual( at( 141, 200 ), [ 'left', 'left', 'left' ] );
	assert.deepEqual( at( 141 + 431, 200 ), [ 'right', 'right', 'right' ] );
	assert.deepEqual( at( 141, 631 ), [ 'full', 'full', 'full' ] );
	assert.deepEqual( at( 141 + 40, 200 ), [ null, null, null ], 'an offset on one side only is no place' );
} );

test( 'the parent\'s padding is outside the place: a button at the padded content edge is left', () => {
	const padded = { ...form, resolved: Object.fromEntries( WIDTHS.map( ( k ) => [ k, { 'padding-left': '24px', 'padding-right': '24px' } ] ) ) };
	assert.deepEqual( Object.values( submitPlaces( button( boxes( 165, 200 ) ), padded ) ), [ 'left', 'left', 'left' ] );
	assert.deepEqual( Object.values( submitPlaces( button( boxes( 165 + 191.5, 200 ) ), padded ) ), [ 'centre', 'centre', 'centre' ], 'centred in the content box, not the padded one' );
} );

test( 'MUST FAIL: the form\'s submitAlign is written through the setting\'s own values: centre is center, left is start; right is the stylesheet\'s own end and writes nothing', () => {
	const w = ( p, current = '' ) => submitAlignOf( { places: { 375: p, 768: p, 1440: p }, values: VALUES, current } );
	assert.equal( w( 'centre' ).value, 'center' );
	assert.equal( w( 'left' ).value, 'start' );
	assert.equal( w( 'right' ).value, undefined );
	assert.equal( w( 'right', 'center' ).value, 'end', 'a form already centred is moved back to its end' );
	assert.equal( w( 'centre', 'center' ).value, undefined, 'already what the draft shows' );
	assert.equal( w( 'centre' ).unmapped, null );
	assert.match( submitAlignOf( { places: { 1440: 'centre' }, values: [ '', 'start', 'end' ] } ).unmapped, /no value for a button placed centre/ );
} );

test( 'NEGATIVE: a width where the button fills its row says nothing; widths that disagree write the widest one and say so; no place writes nothing', () => {
	const mixed = submitAlignOf( { places: { 375: 'full', 768: 'centre', 1440: 'centre' }, values: VALUES } );
	assert.equal( mixed.value, 'center' );
	assert.deepEqual( mixed.notes, [] );
	const split = submitAlignOf( { places: { 375: 'centre', 768: 'centre', 1440: 'left' }, values: VALUES } );
	assert.equal( split.value, 'start', 'the desktop place' );
	assert.equal( split.notes.length, 1 );
	assert.deepEqual( submitAlignOf( { places: { 375: 'full', 768: 'full', 1440: 'full' }, values: VALUES } ), { value: undefined, notes: [], unmapped: null } );
	assert.equal( submitAlignOf( { places: { 1440: null }, values: VALUES } ).notes.length, 1 );
	assert.equal( submitAlignOf( { places: {}, values: VALUES } ).value, undefined );
} );

// The skeleton: sgs/form > the draft's submit button as a direct child, the draft's inventory planted behind it.
const node = ( name, attributes = {}, innerBlocks = [], ref = null ) => ( { name, attributes, innerBlocks, ...( ref ? { draftRef: { tpl: ref } } : {} ) } );
function skeletonFor( box, { inRow = false } = {} ) {
	const submit = node( 'sgs/button', { label: 'Send message' }, [], 'F/2#0' );
	const kids = inRow ? [ node( 'sgs/container', {}, [ submit ], 'F/3#0' ) ] : [ submit ];
	const f = node( 'sgs/form', {}, [ node( 'sgs/form-field-text', { label: 'Name' }, [], 'F/4#0' ), ...kids ] );
	const els = [ form, button( box ) ];
	const nodeOfKey = { 'F/2#0': submit };
	const ctx = formStepContext( { m: { byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ), blockKids: () => [], words: () => '', els, root: { key: 'root' } }, view: { entry: ( x ) => x, realTag: () => 'button' }, nodeOfKey, rowOf: {}, rows: [], rules: RULES } );
	formStepNodes( [ f ], { factRecord: {}, surfaceKind: 'form', ...ctx, slotOf: ( p ) => p } );
	return f;
}

test( 'MUST FAIL: the skeleton keeps the place of a direct-child submit button at the form, and Fill writes submitAlign center on the form', () => {
	const f = skeletonFor( boxes( 141 + 215.5, 200 ) );
	assert.deepEqual( f.draftChrome.submitPlace, { 375: 'centre', 768: 'centre', 1440: 'centre' } );
	const out = formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: 'sgs/form', targets: [] } ], flat: [ f ], refOf: () => 'n', reads: { widths: {} }, facts: {}, db, component: null } );
	assert.equal( f.attributes.submitAlign, 'center' );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'NEGATIVE: a button in an actions row records no place (the row\'s own placement is read), and a button at the form\'s end writes no submitAlign', () => {
	assert.equal( skeletonFor( boxes( 141 + 215.5, 200 ), { inRow: true } ).draftChrome.submitPlace, undefined );
	const f = skeletonFor( boxes( 141 + 431, 200 ) );
	assert.equal( f.draftChrome.submitPlace[ 1440 ], 'right' );
	formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: 'sgs/form', targets: [] } ], flat: [ f ], refOf: () => 'n', reads: { widths: {} }, facts: {}, db, component: null } );
	assert.equal( f.attributes.submitAlign, undefined );
} );

test( 'a form block with no submitAlign setting names it UNMAPPED, never a silent skip', () => {
	const r = chromeWrites( { chrome: { submitPlace: { 1440: 'centre' } }, total: 1, def: () => null } );
	assert.equal( r.unmapped.length, 1 );
	assert.equal( r.unmapped[ 0 ].property, 'submitAlign' );
} );
