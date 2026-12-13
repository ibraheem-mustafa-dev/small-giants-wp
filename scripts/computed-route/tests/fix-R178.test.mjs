// R178: Indus Home timeline draw-in line. The draft's observer animates `en.target`, an element a loop earlier tagged by the attribute query
// `sec.querySelectorAll('[data-draw]').forEach(el => { el._rv = { kind: 'draw' }; targets.add(el); })`. The record for the scaleX(0) to scaleX(1) draw
// (A-08 in the real intake) must name the template element carrying data-draw, not "resolved at runtime" with no template id.
// The logic below is the reduced shape of Indus Foods Website v2.dc.html setupReveal (lines around 1220 to 1245).
import test from 'node:test';
import assert from 'node:assert/strict';
import { animationRecords } from '../lib/intake-inventory-anim.mjs';
import { codeModel } from '../lib/intake-inventory-code.mjs';
import { connectorLine } from '../lib/apply-chrome-state.mjs';

const logic = `class Component extends DCComponent {
  setupReveal() {
    const targets = new Set();
    const sec = this._mainEl;
    sec.querySelectorAll('[data-draw]').forEach((el) => { el._rv = { kind: 'draw' }; targets.add(el); });
    this._io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target, rv = el._rv || {};
        this._io.unobserve(el);
        if (rv.kind === 'draw') el.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1400, delay: 200, fill: 'backwards' });
        else el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, fill: 'backwards' });
      });
    }, { threshold: 0.12 });
    targets.forEach((el) => this._io.observe(el));
  }
}`;
const census = { sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic, logicLine: 1, logicColumn: 0, scripts: [], stamped: { elements: [
	{ n: '1', parent: null, tag: 'section', attrs: [], texts: [] },
	{ n: '2', parent: '1', tag: 'span', attrs: [ [ 'data-draw', '' ], [ 'style', 'position:absolute;left:0;right:0;top:27px;height:2px' ] ], texts: [] },
] } } ], rows: [] };
// One census row per el.animate call, at the call's own place (as the runtime census names it).
const calls = codeModel( census ).progs.get( 'App' ).nodes.filter( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
census.rows = calls.map( ( c, i ) => ( { id: `waapi@App:${ i + 1 }`, kind: 'waapi', component: 'App', draftId: `App:js:${ c.loc.start.line }:${ c.loc.start.column }`, detail: {} } ) );

test( 'the draw-in record names the template element its data-draw query tags', () => {
	const all = animationRecords( census ).records;
	const recs = all.filter( ( r ) => 'waapi' === r.mechanism && r.properties.some( ( p ) => /scaleX/.test( String( p.from ) ) ) );
	assert.equal( recs.length, 1, 'one draw animation record' );
	assert.equal( String( recs[ 0 ].element.template_tpl_id ), '2', `expected template_tpl_id 2, got ${ JSON.stringify( recs[ 0 ].element.template_tpl_id ) } (${ recs[ 0 ].element.selection_rule })` );
} );

// A second tag set: the draw-in line (kind 'draw') and a heading (kind 'head') are both handed to the one observer; the draw-in animation sits under
// `rv.kind === 'draw'`, so its record names only the draw-tagged element, and the fade in the else branch names both.
const mixed = logic.replace( "    sec.querySelectorAll('[data-draw]')", "    sec.querySelectorAll('h2').forEach((el) => { el._rv = { kind: 'head' }; targets.add(el); });\n    sec.querySelectorAll('[data-draw]')" );
const mixedCensus = { sources: [ { ...census.sources[ 0 ], logic: mixed, stamped: { elements: [
	...census.sources[ 0 ].stamped.elements,
	{ n: '3', parent: '1', tag: 'h2', attrs: [], texts: [] },
] } } ], rows: [] };
const mixedCalls = codeModel( mixedCensus ).progs.get( 'App' ).nodes.filter( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
mixedCensus.rows = mixedCalls.map( ( c, i ) => ( { id: `waapi@App:${ i + 1 }`, kind: 'waapi', component: 'App', draftId: `App:js:${ c.loc.start.line }:${ c.loc.start.column }`, detail: {} } ) );

test( 'a guard on the animation narrows the observed elements to those tagged the same way', () => {
	const all = animationRecords( mixedCensus ).records.filter( ( r ) => 'waapi' === r.mechanism );
	const draw = all.find( ( r ) => r.properties.some( ( p ) => /scaleX/.test( String( p.from ) ) ) );
	const fade = all.find( ( r ) => ! r.properties.some( ( p ) => /scaleX/.test( String( p.from ) ) ) );
	assert.equal( String( draw.element.template_tpl_id ), '2', 'the draw-in record names only the data-draw element' );
	assert.notEqual( String( fade.element.template_tpl_id ), '2', 'the unguarded fade does not name only the draw-in element' );
	assert.ok( fade.element.template_tpl_id, 'the fade names the observed elements' );
} );

test( 'negative control: an observer entry whose observer never observes a template element stays unresolved', () => {
	const none = { sources: [ { ...census.sources[ 0 ], logic: logic.replace( "[data-draw]", "[data-nothing]" ) } ], rows: [] };
	const cs = codeModel( none ).progs.get( 'App' ).nodes.filter( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
	none.rows = cs.map( ( c, i ) => ( { id: `waapi@App:${ i + 1 }`, kind: 'waapi', component: 'App', draftId: `App:js:${ c.loc.start.line }:${ c.loc.start.column }`, detail: {} } ) );
	const recs = animationRecords( none ).records.filter( ( r ) => 'waapi' === r.mechanism );
	assert.ok( recs.every( ( r ) => null == r.element.template_tpl_id ), 'no template element is named when the selector matches none' );
} );

test( 'only the callback\'s own observer and the collection it observes count', () => {
	const noisy = logic.replace( '    targets.forEach((el) => this._io.observe(el));', "    targets.forEach((el) => this._io.observe(el));\n    const other = new Set();\n    sec.querySelectorAll('h2').forEach((el) => { other.add(el); });\n    this._io2 = new IntersectionObserver(() => {});\n    sec.querySelectorAll('h2').forEach((el) => this._io2.observe(el));" );
	const c = { sources: [ { ...census.sources[ 0 ], logic: noisy, stamped: { elements: [ ...census.sources[ 0 ].stamped.elements, { n: '3', parent: '1', tag: 'h2', attrs: [], texts: [] } ] } } ], rows: [] };
	const cs = codeModel( c ).progs.get( 'App' ).nodes.filter( ( n ) => 'CallExpression' === n.type && 'animate' === n.callee?.property?.name );
	c.rows = cs.map( ( x, i ) => ( { id: `waapi@App:${ i + 1 }`, kind: 'waapi', component: 'App', draftId: `App:js:${ x.loc.start.line }:${ x.loc.start.column }`, detail: {} } ) );
	const draw = animationRecords( c ).records.find( ( r ) => 'waapi' === r.mechanism && r.properties.some( ( p ) => /scaleX/.test( String( p.from ) ) ) );
	assert.equal( String( draw.element.template_tpl_id ), '2', 'a second observer and an unobserved collection add no elements' );
	const fade = animationRecords( c ).records.find( ( r ) => 'waapi' === r.mechanism && ! r.properties.some( ( p ) => /scaleX/.test( String( p.from ) ) ) );
	assert.equal( String( fade.element.template_tpl_id ), '2', 'the unguarded animation names exactly what was added to the observed collection' );
} );

test( 'the connector line step finds the draw-in line from the record, so the timeline\'s connector settings follow', () => {
	const records = animationRecords( census ).records.filter( ( r ) => 'waapi' === r.mechanism );
	const found = connectorLine( { target: { key: 'timeline', reach: [ 1, 2 ] }, recordsIndex: new Map( [ [ 'a', records ] ] ) } );
	assert.deepEqual( found.map( ( x ) => x.tpl ), [ 'Root/2#0' ] );
	assert.deepEqual( connectorLine( { target: { key: 'timeline', reach: [ 1 ] }, recordsIndex: new Map( [ [ 'a', records ] ] ) } ), [], 'a block whose reach does not hold the element finds none' );
} );
