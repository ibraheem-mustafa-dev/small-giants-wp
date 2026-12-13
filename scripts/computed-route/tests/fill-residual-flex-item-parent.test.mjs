// Fix card R033: a flex-item leftover (grow, shrink, basis, or the `flex` shorthand) is not copied from a different parent. The draft's lens flow
// header (display flex, justify-content space-between) holds a wrapper (logo + eyebrow) and the Close button; Fill measured flex-grow 0 on the
// eyebrow, whose draft parent is the wrapper, and lib/fill-residual-css.mjs wrote it on the clone's eyebrow, whose parent is the header itself (the
// block draws logo, eyebrow and Close as flat children): the block's own flex 1 1 auto would put Close at the right, the written grow 0 leaves it
// beside the eyebrow (EC-LF-03). A flex-item residual on a block's root is written only where the draft element sits directly in the draft element of
// the block above (its place in the page, `el`, is one step below the parent's). Residual pass on a two-node page with the real framework database.
// Real inputs: the three clones' Custom CSS logs (build/qa/custom-css-log.json) hold flex-item rules on parts (Mama's nav drawer logo flex-shrink 1,
// Indus's and Eye Care's WhatsApp icon flex-shrink 1) and on roots (Indus's mega group flex-basis 0%): they stay written where the draft element is a
// direct child, and a part never takes the parent check.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const calOf = ( block, slot, paint ) => ( { block, elements: { [ slot ]: Object.fromEntries( W.map( ( w ) => [ w, paint ] ) ) }, settings: {}, discovered: {} } );

// Node 0 the block above (draft place '0.2', plus an optional part at '0.2.0'), node 1 the block under test, its target at `slot`, drawn at
// `place` (a string, or { width: place } where the places differ by width). The row is the leftover `property: value` Fill could not place.
function run( { place, property = 'flex-grow', value = '0', block = 'sgs/label', slot = '', parentPlace = '0.2', parentPart = null, parentRead = true, cal = calOf( block, slot, { display: 'block', 'flex-grow': '1', 'flex-shrink': '1', 'flex-basis': 'auto' } ) } ) {
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'h' }, { name: block, attributes: {}, ref: 'e' } ];
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: index ? 0 : null, node: n, children: index ? [] : [ 1 ], targets: index ? [ { id: '1:', index, slot, finder: 'f1' } ] : [ { id: '0:', index, slot: '', finder: 'f0' }, ...( parentPart ? [ { id: '0p:', index, slot: '.part', finder: 'f0p' } ] : [] ) ] } ) );
	const box = ( el, rect, styles = {} ) => ( { rect, styles: { display: 'flex', [ property ]: value, ...styles }, layoutDisplay: 'flex', ...( undefined === el ? {} : { el } ), inFlow: true } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, {
		'0:': box( parentRead ? parentPlace : undefined, { x: 0, y: 0, w, h: 60 } ),
		...( parentPart ? { '0p:': box( parentRead ? parentPart : undefined, { x: 0, y: 0, w, h: 60 } ) } : {} ),
		'1:': box( 'string' === typeof place ? place : place[ w ], { x: 80, y: 10, w: 300, h: 30 } ),
	} ] ) );
	const row = { node: 'e', block, slot, state: null, property, value, reason: `no-setting: no ${ property } setting on ${ block } paints "${ slot }"; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ property } on this element | 5 judges: nothing written` };
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {}, declared: Object.fromEntries( W.map( ( w ) => [ w, {} ] ) ) }, db, unmapped: [ row ], calFor: ( b ) => ( b === block ? cal : calOf( b, '', {} ) ), snapshot, scope: 'fix', date: '2026-12-12' } );
	return { css: flat[ 1 ].attributes.sgsCustomCss, refused: out.refused ?? [] };
}

// ---- the rule ------------------------------------------------------------------------------------------------------------------------
test( 'a flex-grow read on an element whose draft parent is a wrapper (not the block above) is not written on the clone\'s eyebrow', () => {
	const r = run( { place: '0.2.0.1' } );
	assert.equal( r.css, undefined, `residual rule written from another parent: ${ r.css }` );
	assert.match( r.refused.map( ( x ) => x.reason ).join( ' ' ), /not a direct child/ );
} );

for ( const [ property, value ] of [ [ 'flex-shrink', '0' ], [ 'flex-basis', '120px' ], [ 'flex', '0 0 auto' ] ] ) {
	test( `${ property }: ${ value } from a wrapper's child is refused, and written from a direct child`, () => {
		assert.equal( run( { place: '0.2.0.1', property, value } ).css, undefined );
		assert.match( run( { place: '0.2.1', property, value } ).css ?? '', new RegExp( `${ property }: ${ value.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }` ) );
	} );
}

test( 'a draft element nested in a wrapper at one width only (a mobile layout) is refused', () => {
	assert.equal( run( { place: { 375: '0.2.0.1', 768: '0.2.1', 1440: '0.2.1' } } ).css, undefined );
} );

// ---- controls: what the rule must not reach ------------------------------------------------------------------------------------------
test( 'control: a flex-grow read on a direct child of the block above is still written, with the draft\'s value', () => {
	assert.match( run( { place: '0.2.1' } ).css ?? '', /flex-grow: 0/ );
} );

test( 'control: a direct child of one of the block above\'s parts (another element it draws) is judged against that part, and written', () => {
	assert.match( run( { place: '0.2.0.3', parentPart: '0.2.0' } ).css ?? '', /flex-grow: 0/ );
} );

test( 'control: where the block above\'s draft element carries no place (not read), nothing is judged and the leftover is written as before', () => {
	assert.match( run( { place: '0.2.0.1', parentRead: false } ).css ?? '', /flex-grow: 0/ );
} );

test( 'control: a part of the block (not its root) takes no parent check: its item value stays written', () => {
	const slot = '.sgs-nav-drawer__chrome > .sgs-nav-drawer__chrome-logo';
	const r = run( { block: 'sgs/nav-drawer', slot, property: 'flex-shrink', value: '1', place: '0.2.0.0.4', cal: calOf( 'sgs/nav-drawer', slot, { display: 'block', 'flex-shrink': '0' } ) } );
	assert.match( r.css ?? '', /flex-shrink: 1/, `refused: ${ JSON.stringify( r.refused ) }` );
} );

test( 'control: a property that is not a flex-item one (text-transform) from a wrapper\'s child is not stopped by this rule', () => {
	const r = run( { place: '0.2.0.1', property: 'text-transform', value: 'uppercase' } );
	assert.match( r.css ?? '', /text-transform: uppercase/, `refused: ${ JSON.stringify( r.refused ) }` );
} );

// ---- the clones' real rules ----------------------------------------------------------------------------------------------------------
test( 'real (Indus mega group root, flex-basis 0%): written where its draft element is a direct child of the panel, refused from a wrapper', () => {
	assert.match( run( { block: 'sgs/mega-group', property: 'flex-basis', value: '0%', place: '0.2.1', cal: calOf( 'sgs/mega-group', '', { display: 'block', 'flex-basis': 'auto' } ) } ).css ?? '', /flex-basis: 0%/ );
	assert.equal( run( { block: 'sgs/mega-group', property: 'flex-basis', value: '0%', place: '0.2.0.1', cal: calOf( 'sgs/mega-group', '', { display: 'block', 'flex-basis': 'auto' } ) } ).css, undefined );
} );
