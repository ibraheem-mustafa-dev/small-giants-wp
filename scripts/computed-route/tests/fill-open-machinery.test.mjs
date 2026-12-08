// On a surface read through its opener (a drawer, panel or modal read open), what shows or hides it is never a resting rule
// (Spec 48 FR-48-95, FR-48-109; lib/fill-open-machinery.mjs, asked by lib/fill-residual-css.mjs::residualCssWrites). `.f__input`
// stands for a modal's dialog: a part the block's own default look hides at rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/field', title: 'Field', category: 'sgs', type: 'dynamic' }, { slug: 'sgs/card', title: 'Card', category: 'sgs', type: 'dynamic' }, { slug: 'core/group', title: 'Group', category: 'design', type: 'static', source: 'core' } ],
	block_attributes: [
		...ext( 'sgs/field' ),
		{ block_slug: 'sgs/field', attr_name: 'fieldColour', attr_type: 'string', css_property: 'color', role: 'colour' },
		{ block_slug: 'sgs/field', attr_name: 'boxPadLeft', attr_type: 'string', css_property: 'padding-left', role: 'spacing' },
		{ block_slug: 'sgs/field', attr_name: 'boxJustify', attr_type: 'string', css_property: 'justify-content', role: 'layout' },
		{ block_slug: 'sgs/field', attr_name: 'fieldGap', attr_type: 'string', css_property: 'gap', role: 'layout' },
		{ block_slug: 'sgs/field', attr_name: 'sgsHideOnMobile', attr_type: 'boolean', css_property: 'display', role: 'layout', source: 'sgs-ext' },
		{ block_slug: 'core/group', attr_name: 'tagName', attr_type: 'string', role: 'layout', source: 'core' },
		...ext( 'sgs/card' ),
	],
	motion_targets: [ { block_slug: 'sgs/card', target: 'root', css_element: 'root', kind: 'root' } ],
	motion_fields: [
		{ def_name: 'HoverStateValues', field: 'restOrigin', panel: 'hover', layer: 'hover.state', field_path: 'elements.<target>.hover.state.values.restOrigin', field_type: 'choice', css_property: 'transform-origin', state: 'rest', per_device: 1 },
		{ def_name: 'HoverStateValues', field: 'restRotate', panel: 'hover', layer: 'hover.state', field_path: 'elements.<target>.hover.state.values.restRotate', field_type: 'angle', css_property: '--sgs-rot-rest', state: 'rest', per_device: 1 },
	],
} ) );

const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
// The block's calibration: fieldColour paints color on the input; the root and the input are measured at every width.
const paint = { '': perW( { display: 'block', 'font-size': '16px', color: 'rgb(0, 0, 0)', 'box-shadow': 'none' } ), '.f__input': perW( { display: 'flex', 'flex-direction': 'row', 'font-size': '14px', color: 'rgb(0, 0, 0)', 'padding-left': '16px', 'box-shadow': 'none', width: '300px', height: '62px', _tag: 'input' } ), '.f__box': perW( { width: '300px', height: '62px' } ) };
const cal = {
	settings: {
		fieldColour: { slot: '.f__input', slots: [ '.f__input' ], property: 'color', state: null, reachedAt: W, effects: [] },
		boxPadLeft: { slot: '.f__box', slots: [ '.f__box' ], property: 'padding-left', state: null, reachedAt: W, effects: [] },
		fieldGap: { slot: '', slots: [ '' ], property: 'gap', state: null, reachedAt: W, effects: [] },
		sgsHideOnMobile: { slot: '', slots: [ '' ], property: 'display', state: null, reachedAt: [ 375 ], effects: [] },
	},
	elements: paint,
};
const calFor = ( b ) => ( [ 'sgs/field', 'sgs/card' ].includes( b ) ? cal : null );
const snapshot = { palette: [ { slug: 'ink', colour: { r: 58, g: 42, b: 34, a: 1 } } ], spacing: [ { slug: '50', px: 20 } ], fontSizes: [], fontFamilies: [ { slug: 'display', family: 'young serif' } ] };

// One node of `block` with a root and an input part, both read on draft elements; `same` reads one element for both.
function world( { block = 'sgs/field', styles = {}, same = false, missing = [] } = {} ) {
	const flat = [ { name: block, attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: block, parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: '0:.f__input', index: 0, slot: '.f__input', finder: 'b' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, {
		'0:': missing.includes( w ) ? { missing: true } : { rect: { x: 0, y: 0, w: 300, h: same ? 62 : 80 }, styles: { ...styles, display: 'block' }, layoutDisplay: 'block' },
		'0:.f__input': missing.includes( w ) ? { missing: true } : { rect: { x: 0, y: 0, w: 300, h: 62 }, styles: { display: 'flex', 'flex-direction': 'row', ...styles }, layoutDisplay: styles.display ?? 'flex' },
	} ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const gapReason = ( p ) => `no-setting: sgs/field has no setting for ${ p }; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;
const row = ( o ) => ( { node: 'n0', block: 'sgs/field', slot: '.f__input', state: null, reason: gapReason( o.property ), ...o } );
const run = ( w, rows, o = {} ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor, snapshot, scope: 'help', date: '2026-11-19', ...o } );
const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss;

// The block's own closed look, as calibration measures it on the page at rest: hidden, transparent, not clickable.
const CLOSED = { display: 'none', visibility: 'hidden', opacity: '0', 'pointer-events': 'none', 'content-visibility': 'hidden', 'z-index': 'auto' };
const shut = { ...cal, elements: { ...paint, '': perW( { ...paint[ '' ][ 375 ], ...CLOSED } ), '.f__input': perW( { ...paint[ '.f__input' ][ 375 ], ...CLOSED } ) } };
const OPEN = [ [ 'visibility', 'visible' ], [ 'opacity', '1' ], [ 'pointer-events', 'auto' ], [ 'content-visibility', 'visible' ] ];
const PARTLY = { ...cal, elements: { ...paint, '.f__input': shut.elements[ '.f__input' ] } };
const write = ( { slot = '', property, value, look = shut, opened = true, state = null, more = null } ) => {
	const w = world();
	if ( more ) {
		w.flat.push( { name: 'sgs/card', attributes: {}, ref: 'n1' } );
		w.nodes.push( { index: 1, name: 'sgs/card', parent: more.parent, node: w.flat[ 1 ], children: [], targets: [] } );
	}
	const out = run( w, [ row( { slot, property, value, state } ) ], { calFor: () => look, opened } );
	return { css: css( w ), out };
};

for ( const [ property, value ] of OPEN ) {
	test( `MUST FAIL: ${ property }: ${ value } read on an opened surface's root is refused with its reason, never a resting rule`, () => {
		const r = write( { property, value } );
		assert.equal( r.css, undefined );
		assert.match( r.out.refused[ 0 ].reason, /read with this surface open/ );
		assert.equal( r.out.unmapped.length, 1, 'the row stays listed' );
	} );
	test( `MUST FAIL: ${ property }: ${ value } read on an opened surface's dialog, which the block hides at rest, is never a resting rule`, () => {
		assert.equal( write( { slot: '.f__input', property, value, look: PARTLY } ).css, undefined );
	} );
}

test( 'MUST FAIL: the opened root is refused where the default look shows it too (a mega panel its menu hides: a visible child shows through a hidden parent)', () => {
	assert.equal( write( { property: 'visibility', value: 'visible', look: cal } ).css, undefined );
	assert.equal( write( { property: 'opacity', value: '0.98', look: cal } ).css, undefined );
} );

test( 'negative control: the same values on a surface not read open are written (a caption the block reveals on hover and the draft always shows)', () => {
	assert.equal( write( { slot: '.f__input', property: 'opacity', value: '1', opened: false } ).css, '& .f__input { opacity: 1; }' );
} );

test( 'negative control: on an opened surface, a part the block shows, another property and a hover look are written', () => {
	assert.equal( write( { slot: '.f__input', property: 'opacity', value: '0.5', look: cal } ).css, '& .f__input { opacity: 0.5; }' );
	assert.equal( write( { property: 'mix-blend-mode', value: 'multiply' } ).css, '& { mix-blend-mode: multiply; }' );
	assert.match( write( { property: 'opacity', value: '0.5', state: 'hover' } ).css, /:hover \{ opacity: 0\.5; \}/ );
} );

test( 'negative control: a modal post holding only the dialog\'s content has several top-level blocks, none of them the opened element', () => {
	assert.equal( write( { property: 'opacity', value: '0.5', look: cal, more: { parent: null } } ).css, '& { opacity: 0.5; }' );
	assert.equal( write( { property: 'opacity', value: '0.5', look: cal, more: { parent: 0 } } ).css, undefined, 'control: a block inside the root leaves it the root' );
} );
