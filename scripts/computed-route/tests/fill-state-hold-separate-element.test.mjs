// A hold never takes a setting that paints another element the node reads on its own (Spec 48 FR-48-81, G158). A form's step
// counter and its Next button are two elements of one node: the counter's resting colour (the form's blue) used to reach the
// Next button's hover setting through the text-colour settings every colour read tries (`alternateSlots`), so the button's own
// hold, at its white label, met "already holds blue" and the label turned blue on the blue fill. A part drawn beside the held element is
// another element's whether or not the draft shows it: a setting that paints it never paints the held one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { recordOwner } from '../lib/fill-resolve-element.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const ACTIONS = '.sgs-form__inner > .sgs-form__actions';
const NEXT = `${ ACTIONS } > .sgs-form__button:nth-of-type(2)`;
const COUNTER = '.sgs-form__status-row > .sgs-form__step-counter';
const rule = ( slot, props, to ) => ( { [ slot ]: Object.fromEntries( props.map( ( p ) => [ p, Object.fromEntries( W.map( ( w ) => [ w, to ] ) ) ] ) ) } );
const setting = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const cal = () => ( { elements: { '': {}, [ COUNTER ]: {}, [ ACTIONS ]: {}, [ NEXT ]: {} }, settings: {
	nextColourText: setting( NEXT, 'color' ),
	nextColourTextHover: setting( NEXT, 'color', { state: 'hover', effects: [ `${ NEXT }|color` ], look: rule( NEXT, [ 'color' ], 'rgb(44, 62, 80)' ) } ),
} } );
const BLUE = 'rgb(10, 126, 168)';
const WHITE = 'rgb(255, 255, 255)';
const run = ( { ids = [ [ 'counter', COUNTER, BLUE ], [ 'next', NEXT, WHITE ] ], calibration = cal } = {} ) => {
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( ids.map( ( [ id, , colour ] ) => [ id, { tag: 'span', styles: { color: colour } } ] ) ) ] ) ), states: {} };
	const tree = [ { name: 'sgs/form', attributes: { className: 'cr-ref-x-0', nextColourText: 'surface-white' }, innerBlocks: [] } ];
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/form', targets: ids.map( ( [ id, slot ] ) => ( { id, slot } ) ) } ], reads, calFor: () => calibration(), db, snapshot } );
	return { ...out, attrs: tree[ 0 ].attributes };
};

test( 'MUST FAIL: the step counter\'s blue never reaches the Next button\'s hover label, which holds its own white', () => {
	const r = run();
	const writes = r.writes.filter( ( w ) => 'nextColourTextHover' === w.attr );
	assert.deepEqual( writes.map( ( w ) => [ w.slot, w.after ] ), [ [ NEXT, '#FFFFFF' ] ], 'one write, from the button\'s own element' );
	assert.ok( ! r.unmapped.some( ( u ) => /nextColourTextHover already holds/.test( u.reason ) ), 'no conflict row' );
} );

test( 'MUST FAIL: a counter whose draft shows no Next button writes nothing in the button\'s hover setting, and no row asks for one', () => {
	const r = run( { ids: [ [ 'counter', COUNTER, BLUE ] ] } );
	assert.equal( r.attrs.nextColourTextHover, undefined );
	assert.deepEqual( r.unmapped.filter( ( u ) => 'color' === u.property ), [] );
} );

// A testimonial's date and its organisation sit side by side in the footer; a testimonial with no organisation has no element for it.
const DATE = '.sgs-testimonial__footer > .sgs-testimonial__date';
const ORG = '.sgs-testimonial__footer > .sgs-testimonial__org';
const testimonial = ( { slots, own = DATE, attrs = {}, wrote = null, others = [] } ) => {
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { date: { tag: 'span', styles: { color: BLUE } } } ] ) ), states: {} };
	const tree = [ { name: 'sgs/testimonial', attributes: { className: 'cr-ref-x-0', ...attrs }, innerBlocks: [] } ];
	const settings = { orgColour: setting( ORG, 'color', { slots } ), orgColourHover: setting( ORG, 'color', { slots, state: 'hover', effects: [ `${ ORG }|color` ], look: rule( ORG, [ 'color' ], 'rgb(44, 62, 80)' ) } ) };
	wrote && recordOwner( { flat: tree, out: {} }, { index: 0 }, { slot: wrote }, 'color', 'orgColour', true );
	const out = fillStates( { tree, nodes: [ { index: 0, name: 'sgs/testimonial', targets: [ { id: 'date', slot: own }, ...others.map( ( slot ) => ( { id: 'other', slot } ) ) ] } ], reads, calFor: () => ( { elements: { '': {}, [ own ]: {}, [ ORG ]: {} }, settings } ), db, snapshot } );
	return { ...out, attrs: tree[ 0 ].attributes };
};

test( 'MUST FAIL: a testimonial date\'s colour is never saved in the organisation\'s hover setting where no organisation is shown', () => {
	const r = testimonial( { slots: [ ORG ] } );
	assert.equal( r.attrs.orgColourHover, undefined );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'MUST FAIL: a saved organisation colour gives the date no hold in its hover setting either', () => {
	assert.equal( testimonial( { slots: [ ORG ], attrs: { orgColour: 'ink' } } ).attrs.orgColourHover, undefined );
} );

test( 'negative control: an element still holds a setting that paints a part inside it', () => {
	assert.equal( testimonial( { slots: [ ORG ], own: '.sgs-testimonial__footer' } ).attrs.orgColourHover, '#0A7EA8' );
} );

test( 'the same part drawn inside another element the draft shows is that element\'s', () => {
	assert.equal( testimonial( { slots: [ ORG ], own: '.sgs-testimonial__top > .sgs-testimonial__org', others: [ '.sgs-testimonial__footer' ] } ).attrs.orgColourHover, undefined );
} );

test( 'negative control: a resting setting the element itself wrote is its own wherever its record was measured, and holds it', () => {
	assert.equal( testimonial( { slots: [ ORG ], attrs: { orgColour: 'ink' }, wrote: DATE } ).attrs.orgColourHover, '#0A7EA8' );
} );

test( 'negative control: one part the block draws in two places is one part, so its setting still holds it', () => {
	assert.equal( testimonial( { slots: [ ORG ], own: '.sgs-testimonial__top > .sgs-testimonial__org' } ).attrs.orgColourHover, '#0A7EA8' );
} );

// A separate element's own inner slot is that element's too: the draft reads a button, the setting paints the label span in it.
const LABEL = `${ NEXT } > span`;
const labelCal = () => ( { elements: { '': {}, [ COUNTER ]: {}, [ ACTIONS ]: {}, [ NEXT ]: {}, [ LABEL ]: {} }, settings: {
	nextColourText: setting( LABEL, 'color' ),
	nextColourTextHover: setting( LABEL, 'color', { state: 'hover', effects: [ `${ LABEL }|color` ], look: rule( LABEL, [ 'color' ], 'rgb(44, 62, 80)' ) } ),
} } );

test( 'MUST FAIL: the counter\'s blue never reaches a hover setting that paints inside the Next button', () => {
	const r = run( { calibration: labelCal } );
	assert.deepEqual( r.writes.filter( ( w ) => 'nextColourTextHover' === w.attr && COUNTER === w.slot ), [], 'nothing held from the counter' );
	assert.ok( ! r.unmapped.some( ( u ) => /nextColourTextHover already holds/.test( u.reason ) ), 'no conflict row' );
} );

test( 'MUST FAIL: with no Next button target the counter writes nothing in a setting that paints inside the button either', () => {
	assert.equal( run( { calibration: labelCal, ids: [ [ 'counter', COUNTER, BLUE ] ] } ).attrs.nextColourTextHover, undefined );
} );

test( 'negative control: a label inside the button still holds the button\'s own setting, the two sharing it', () => {
	const r = run( { calibration: () => ( { elements: { '': {}, [ NEXT ]: {}, [ LABEL ]: {} }, settings: cal().settings } ), ids: [ [ 'label', LABEL, WHITE ], [ 'next', NEXT, WHITE ] ] } );
	assert.ok( r.writes.some( ( w ) => 'nextColourTextHover' === w.attr && LABEL === w.slot ), 'held from the label' );
} );
