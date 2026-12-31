// The residual Custom CSS writer (lib/fill-residual-css.mjs, Spec 48 FR-48-109): what all five equivalence layers failed and
// no setting paints on that part is written as one scoped rule per block instance, part, state and width range in the
// block's Additional CSS, listed with its reason, and each distinct block, part and property is a gap row; what a setting
// holds, what paints nothing and what is not a style never reaches it. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites, wrapperMarginSlot, classifyRow, isUnsetValue, tokenised, zeroShadow, PAGE_CAP_BYTES } from '../lib/fill-residual-css.mjs';
import { resolve } from '../lib/resolve.mjs';
import { defaultPaint, resolveProperty } from '../lib/fill-prop.mjs';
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

test( 'MUST FAIL WITHOUT THE WRITER: the planted pair: the declaration no setting holds is Custom CSS and listed; the one a setting holds is the setting', () => {
	const w = world();
	// Both declarations go through the generic resolver first, as Fill sends them.
	const ctx = { db, calibration: cal, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, log: [] };
	const colour = resolve( { block: 'sgs/field', prop: 'color', slot: '.f__input', perWidth: perW( 'rgb(200, 0, 0)' ) }, ctx );
	const size = resolve( { block: 'sgs/field', prop: 'font-size', slot: '.f__input', perWidth: perW( '17px' ) }, ctx );
	assert.ok( colour.writes?.some( ( x ) => 'fieldColour' === x.attr ), 'the colour is the setting\'s' );
	assert.equal( size.gap, 'no-setting', 'no setting holds the font size' );
	assert.equal( size.equivalence?.verdict, 'gap', 'all five layers failed' );
	w.flat[ 0 ].attributes.fieldColour = colour.writes[ 0 ].value;
	const r = run( w, [ row( { property: 'font-size', value: '17px', reason: `no-setting: ${ size.detail }` } ) ] );
	assert.equal( css( w ), '& .f__input { font-size: 17px; }' );
	assert.equal( r.rules.length, 1 );
	assert.deepEqual( r.rules[ 0 ].declarations, [ 'font-size: 17px' ] );
	assert.match( r.rules[ 0 ].reason, /no setting of the block paints it/ );
	assert.deepEqual( r.backlog.map( ( g ) => [ g.block, g.part, g.property, g.class ] ), [ [ 'sgs/field', '.f__input', 'font-size', 'F-setting' ] ] );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 1 );
	assert.doesNotMatch( css( w ), /color/, 'the colour a setting holds is never CSS' );
	assert.ok( w.flat[ 0 ].attributes.sgsCustomCssId, 'the rule is scoped to the instance' );
} );

test( 'MUST FAIL WITHOUT THE SLOT-MAP RAIL: a no-setting row whose property a setting paints on that part is a route fault, never CSS', () => {
	const w = world();
	const r = run( w, [ row( { property: 'color', value: 'rgb(200, 0, 0)' } ) ] );
	assert.equal( css( w ), undefined );
	assert.equal( r.classes.route, 1 );
	assert.match( classifyRow( row( { property: 'color', value: 'x' } ), { calFor, db } ).cause, /^equal-judging: fieldColour/ );
	assert.equal( r.unmapped.length, 1, 'the row stays UNMAPPED' );
} );

test( 'MUST FAIL WITHOUT THE SAME-BOX RAIL: a setting that paints the property on a part calibration measured as the same box is a route fault (pairing)', () => {
	const w = world();
	const r = run( w, [ row( { property: 'padding-left', value: '52px' } ) ] );
	assert.equal( css( w ), undefined );
	assert.match( classifyRow( row( { property: 'padding-left', value: '52px' } ), { calFor, db } ).cause, /^pairing: boxPadLeft/ );
	assert.equal( r.classes.route, 1 );
	assert.equal( classifyRow( { ...row( { property: 'padding-left', value: '52px' } ), slot: '' }, { calFor, db } ).cls, 'residual', 'the root is not the same box as .f__box' );
} );

// Mama's framed cards: the look merges the block's variants, so it holds a part (the layer's own picture) measured as the
// root's box, whose padding setting pairs the frame's mat away; a card that holds its picture as a block never prints that
// part (its node view lists it as `undrawn`), so the mat is Custom CSS on the frame (proof run 6, 2026-11-23).
test( 'MUST FAIL WITHOUT THE NODE VIEW: a row is judged against its own node\'s view, so a part the node never prints is no same-box home', () => {
	const box = perW( { display: 'block', width: '300px', height: '80px', 'padding-left': '0px' } );
	const merged = { settings: { boxPadLeft: { slot: '.f__box', slots: [ '.f__box' ], property: 'padding-left', state: null, reachedAt: W, effects: [] } }, elements: { '': box, '.f__box': box } };
	const nodeView = ( b, rec ) => ( 'sgs/field' === b ? ( rec ? { ...merged, undrawn: [ '.f__box' ] } : merged ) : null );
	const r0 = { node: 'n0', block: 'sgs/field', slot: '', state: null, property: 'padding-left', value: '8px', reason: gapReason( 'padding-left' ) };
	assert.match( classifyRow( r0, { calFor: nodeView, db } ).cause, /^pairing: boxPadLeft/, 'control: the merged look pairs the row away' );
	const w = world();
	const out = run( w, [ r0 ], { calFor: nodeView } );
	assert.equal( out.classes.residual, 1 );
	assert.match( css( w ) ?? '', /padding-left: 8px/ );
} );

// Eye Care's signed-in dot (trial c3): a part printed only under its own switch has no measured paint, and the draft's unset zeros
// (no border, no padding, no margin, no minimum) were each written as a rule.
test( 'MUST FAIL: a zero that is what the property computes to where nothing sets it is no rule on a part with no measured paint', () => {
	const unmeasured = '.f__dot';
	const cls = ( property, value, o = {} ) => classifyRow( { ...row( { property, value } ), slot: unmeasured }, { calFor, db, ...o } ).cls;
	for ( const p of [ 'border-top-width', 'border-left-width', 'outline-width', 'padding-top', 'margin-left' ] ) {
		assert.equal( cls( p, '0px' ), 'unneeded', `${ p }: 0px is the unset value` );
		assert.equal( cls( p, '3px' ), 'residual', `${ p }: a length the draft sets is a rule` );
	}
	assert.equal( cls( 'min-height', '0px', { positionAt: () => 'absolute' } ), 'unneeded', 'an auto minimum computes to 0px out of flow' );
	assert.equal( cls( 'min-height', '0px', { positionAt: () => 'static' } ), 'residual', 'a flex item reads 0px only where the draft states it' );
	assert.equal( cls( 'border-radius', '50%' ), 'residual' );
	assert.equal( isUnsetValue( 'transform', 'none' ), true );
	assert.equal( isUnsetValue( 'opacity', '0' ), false, 'a zero that is not the initial value is a stated one' );
	const painted = classifyRow( row( { property: 'padding-top', value: '0px' } ), { calFor: () => ( { ...cal, elements: { ...paint, '.f__input': perW( { 'padding-top': '16px' } ) } } ), db } );
	assert.equal( painted.cls, 'residual', 'the block paints 16px there, so the draft\'s 0px is a rule' );
	const rested = { ...cal, elements: { ...paint, '.f__input': perW( { opacity: '1' } ) } };
	assert.equal( classifyRow( row( { property: 'opacity', value: '1' } ), { calFor: () => rested, db } ).cls, 'unneeded', 'the resting paint is the unset value' );
	assert.equal( classifyRow( row( { property: 'opacity', value: '1', state: 'hover' } ), { calFor: () => rested, db } ).cls, 'residual', 'a hover value undoes a resting rule' );
	const under = { ...cal, elements: { '': paint[ '' ], '.f__box > .f__input': perW( { 'padding-top': '16px' } ) } };
	assert.equal( classifyRow( row( { property: 'padding-top', value: '0px' } ), { calFor: () => under, db } ).cls, 'residual', 'the same paint, measured under the part\'s full path' );
} );

test( 'negative control: held, inert-zero, initial-value, timing and non-style rows never reach the writer', () => {
	const w = world();
	const rows = [
		row( { property: 'padding-left', value: '16px', code: 'held:default' } ),
		row( { property: 'box-shadow', value: 'rgb(58, 42, 34) 0px 0px 0px 0px' } ),
		row( { property: 'transform', value: 'none' } ),
		row( { property: 'transition-duration', value: '0.2s' } ),
		row( { property: 'aria-label', value: 'Search', reason: 'no setting of the block holds the aria-label' } ),
		row( { property: 'border-top-style', value: 'solid', reason: 'shape: borderStyle holds one value for every side' } ),
	];
	const r = run( w, rows );
	assert.equal( css( w ), undefined );
	assert.deepEqual( r.classes, { residual: 0, route: 1, unneeded: 3, outside: 2 } );
	assert.equal( r.unmapped.length, rows.length );
} );

test( 'MUST FAIL WITHOUT THE INHERITED RULE: an inherited property\'s initial value is no proof of nothing to paint (the parent passes its own)', () => {
	assert.equal( classifyRow( row( { property: 'line-height', value: 'normal' } ), { calFor, db } ).cls, 'residual' );
	assert.equal( classifyRow( row( { property: 'transform', value: 'none' } ), { calFor, db } ).cls, 'unneeded', 'not inherited: the initial value with nothing measured' );
} );

test( 'MUST FAIL WITHOUT THE PER-WIDTH RANGES: a value that changes by width is one @media rule per range; hover is its own rule', () => {
	const w = world();
	const r = run( w, [ row( { property: 'font-size', value: '{"375":"15px","768":"17px","1440":"17px"}' } ), row( { property: 'letter-spacing', value: '0.5px', state: 'hover' } ) ] );
	assert.equal( css( w ), '& .f__input:hover { letter-spacing: 0.5px; } @media (max-width: 767px) { & .f__input { font-size: 15px; } } @media (min-width: 768px) { & .f__input { font-size: 17px; } }' );
	assert.equal( r.rules.length, 3 );
	assert.equal( r.backlog.length, 2 );
} );

test( 'MUST FAIL WITHOUT TOKEN REFERENCES: a palette colour and a spacing preset are written as their references', () => {
	const w = world();
	run( w, [ row( { property: 'outline-color', value: 'rgb(58, 42, 34)' } ), row( { property: 'padding-right', value: '20px' } ) ] );
	assert.equal( css( w ), '& .f__input { outline-color: var(--wp--preset--color--ink); padding-right: var(--wp--preset--spacing--50); }' );
	assert.equal( tokenised( 'box-shadow', 'rgb(58, 42, 34) 4px 4px 0px 0px', snapshot ).value, 'var(--wp--preset--color--ink) 4px 4px 0px 0px' );
	assert.equal( tokenised( 'font-family', '"Young Serif", Georgia, serif', snapshot ).value, 'var(--wp--preset--font-family--display)' );
	assert.equal( tokenised( 'font-size', '13px', snapshot ).value, '13px', 'a value the snapshot lacks stays literal' );
} );

test( 'MUST FAIL WITHOUT THE SAME-ELEMENT RULE: two parts reading one draft element take the property once, on the part the block paints its look on', () => {
	const w = world( { same: true } );
	w.reads.widths[ 375 ][ '0:' ].rect.h = 62;
	[ 768, 1440 ].forEach( ( x ) => ( w.reads.widths[ x ][ '0:' ].rect.h = 62 ) );
	const r = run( w, [ row( { property: 'font-size', value: '17px', slot: '' } ), row( { property: 'font-size', value: '17px' } ) ] );
	assert.equal( css( w ), '& .f__input { font-size: 17px; }' );
	assert.equal( r.answered.length, 2, 'the root row is settled as written on the input' );
	assert.equal( r.unmapped.length, 0 );
} );

test( 'MUST FAIL WITHOUT THE INNER-PAINT RULE: a root reading the same draft element as its input part draws no second box, whatever became of the input row', () => {
	// Mama's gifts, help and contact forms 2026-12-09 (MM-083, MM-084, MM-097): the field's root and its input read one draft input;
	// the input's border and ground went to its own settings, and the root's rows became a second bordered box round label and input.
	const w = world( { same: true } );
	W.forEach( ( x ) => ( w.reads.widths[ x ][ '0:' ].rect.h = 62 ) );
	const r = run( w, [ row( { property: 'border-top-width', value: '2px', slot: '' } ), row( { property: 'border-top-style', value: 'solid', slot: '' } ), row( { property: 'background-color', value: 'rgb(58, 42, 34)', slot: '' } ), row( { property: 'box-shadow', value: 'rgb(58, 42, 34) 4px 4px 0px 0px', slot: '' } ), row( { property: 'width', value: '300px', slot: '' } ) ] );
	assert.equal( css( w ), '& { width: 300px; }', 'only what sizes the element stays on the root' );
	assert.equal( r.answered.filter( ( a ) => /reads the same draft element and paints it/.test( a.settledDetail ) ).length, 4, JSON.stringify( r.answered.map( ( a ) => a.settledDetail ) ) );
	assert.ok( r.notes.some( ( n ) => /border-top-width: the root and \.f__input read one draft element; held on \.f__input/.test( n ) ) );
	// Negative controls: a root that is its own draft element keeps its box; a hover row is left to the state rule.
	const own = world();
	run( own, [ row( { property: 'border-top-width', value: '2px', slot: '' } ) ] );
	assert.equal( css( own ), '& { border-top-width: 2px; }' );
	const hov = world( { same: true } );
	W.forEach( ( x ) => ( hov.reads.widths[ x ][ '0:' ].rect.h = 62 ) );
	run( hov, [ row( { property: 'border-top-width', value: '3px', slot: '', state: 'hover' } ) ] );
	assert.match( css( hov ), /hover/ );
	// Negative control: two paths to one element under different wrappers (the glyph with and without the icon's link) are
	// alternatives; the one the block prints without the link keeps its row.
	const alt = world( { same: true } );
	alt.nodes[ 0 ].targets = [ { id: '0:.f__glyph', index: 0, slot: '.f__glyph', finder: 'a' }, { id: '0:.f__link > .f__glyph', index: 0, slot: '.f__link > .f__glyph', finder: 'b' } ];
	W.forEach( ( x ) => {
		alt.reads.widths[ x ] = { '0:.f__glyph': { ...alt.reads.widths[ x ][ '0:.f__input' ] }, '0:.f__link > .f__glyph': { ...alt.reads.widths[ x ][ '0:.f__input' ] } };
	} );
	run( alt, [ row( { property: 'border-top-width', value: '2px', slot: '.f__glyph' } ) ] );
	assert.equal( css( alt ), '& .f__glyph { border-top-width: 2px; }' );
} );

test( 'MUST FAIL: two draft elements that share a box each keep their own value (a logo host sized by its height, the drawing at 100% of it)', () => {
	// Indus header 2026-12-09: the logo's host and its svg are one 280x63 box; the host states the height, the svg 100%. Written
	// once on the inner part, the host's height was lost and the clone's svg drew at its own 3741x848.
	const place = ( w, a, b ) => W.forEach( ( x ) => {
		w.reads.widths[ x ][ '0:' ].el = a;
		w.reads.widths[ x ][ '0:.f__input' ].el = b;
	} );
	const two = world( { same: true } );
	place( two, '0.1.0', '0.1.0.0' );
	const r = run( two, [ row( { property: 'height', value: '63px', slot: '' } ), row( { property: 'height', value: '100%' } ) ] );
	assert.equal( css( two ), '& { height: 63px; } & .f__input { height: 100%; }' );
	assert.ok( ! r.notes.some( ( n ) => /read one draft element/.test( n ) ), 'neither row is settled as the other\'s' );
	// Negative control: the same element read for both parts is still one element, written once on the inner part.
	const one = world( { same: true } );
	place( one, '0.1.0', '0.1.0' );
	const r1 = run( one, [ row( { property: 'height', value: '63px', slot: '' } ), row( { property: 'height', value: '63px' } ) ] );
	assert.equal( css( one ), '& .f__input { height: 63px; }' );
	assert.ok( r1.notes.some( ( n ) => /read one draft element/.test( n ) ) );
} );

test( 'MUST FAIL WITHOUT THE REFUSALS: display, an out-of-flow position with its offsets, a layout property read at one width, a container property on a different layout, a block with no Custom CSS', () => {
	const w = world( { styles: { display: 'grid' } } );
	const r = run( w, [
		row( { property: 'display', value: 'grid' } ),
		row( { property: 'position', value: 'absolute', slot: '' } ),
		row( { property: 'left', value: '20px', slot: '' } ),
		row( { property: 'transform', value: 'matrix(1, 0, 0, 1, 0, -12)', slot: '' } ),
		row( { property: 'justify-content', value: 'space-between' } ),
	] );
	assert.equal( css( w ), undefined );
	assert.deepEqual( r.refused.map( ( x ) => x.property ), [ 'display', 'position', 'left', 'transform', 'justify-content' ] );
	assert.match( r.refused[ 4 ].reason, /lays them out differently/ );
	// The element is drawn at every width, and the draft states the width at 1440 alone: the layout value is not held at the others.
	const one = world();
	const r2 = run( one, [ row( { property: 'width', value: JSON.stringify( { 1440: '100%' } ) } ) ] );
	assert.match( r2.refused[ 0 ].reason, /layout property and the draft states it only at 1440/ );
	// A width the element is not drawn at (no read there) states nothing, so a value at the widths it is drawn at is complete.
	const undrawn = world( { missing: [ 375, 768 ] } );
	const r2b = run( undrawn, [ row( { property: 'width', value: '100%' } ) ] );
	assert.deepEqual( r2b.refused, [] );
	assert.equal( css( undrawn ), '& .f__input { width: 100%; }' );
	const core = world( { block: 'core/group' } );
	const r3 = run( core, [ { ...row( { property: 'font-size', value: '17px' } ), block: 'core/group' } ], { calFor: () => cal } );
	assert.match( r3.refused[ 0 ].reason, /has no Custom CSS setting/ );
	assert.equal( css( core ), undefined );
} );

test( 'MUST FAIL: a layout property is stated at every drawn width, not just as many widths as are drawn', () => {
	// The element is display none at 375 and drawn at 768 and 1440; the draft states the width at 375 and 1440: two widths for two
	// drawn widths, but 768 is not one of them.
	const w = world();
	w.reads.widths[ 375 ][ '0:.f__input' ].styles.display = 'none';
	const r = run( w, [ row( { property: 'width', value: JSON.stringify( { 375: '100%', 1440: '100%' } ) } ) ] );
	assert.equal( css( w ), undefined );
	assert.match( r.refused[ 0 ].reason, /layout property and the draft states it only at 375, 1440/ );
	// Stated at the two drawn widths it is complete.
	const ok = world();
	ok.reads.widths[ 375 ][ '0:.f__input' ].styles.display = 'none';
	assert.deepEqual( run( ok, [ row( { property: 'width', value: JSON.stringify( { 768: '100%', 1440: '100%' } ) } ) ] ).refused, [] );
} );

test( 'negative control: a container property on the same layout is written; a visibility toggle is no home for a shown display', () => {
	const w = world();
	run( w, [ row( { property: 'column-gap', value: '8px' } ) ] );
	assert.equal( css( w ), '& .f__input { column-gap: 8px; }' );
	assert.equal( classifyRow( row( { property: 'display', value: 'inline', slot: '' } ), { calFor, db } ).cls, 'residual' );
	assert.equal( classifyRow( row( { property: 'display', value: 'none', slot: '' } ), { calFor, db } ).cls, 'route' );
} );

test( 'MUST FAIL WITHOUT THE COPY RULE: a part path naming one copy of a repeated element is refused; one property is declared once per rule', () => {
	const w = world();
	w.nodes[ 0 ].targets.push( { id: '0:.f__item:nth-of-type(2) > .f__head', index: 0, slot: '.f__item:nth-of-type(2) > .f__head', finder: 'c' } );
	W.forEach( ( x ) => ( w.reads.widths[ x ][ '0:.f__item:nth-of-type(2) > .f__head' ] = { rect: { x: 0, y: 100, w: 300, h: 68 }, styles: {} } ) );
	const r = run( w, [ row( { property: 'min-height', value: '68px', slot: '.f__item:nth-of-type(2) > .f__head' } ), row( { property: 'outline-style', value: 'solid' } ), { ...row( { property: 'outline-style', value: 'solid' } ), reason: `${ gapReason( 'outline-style' ) } (again)` } ] );
	assert.match( r.refused[ 0 ].reason, /names one copy of a repeated part/ );
	assert.equal( css( w ), '& .f__input { outline-style: solid; }' );
} );

test( 'MUST FAIL WITHOUT THE LEAK RULE: an inherited property is refused where a block inside renders another value, written where every one renders it', () => {
	const make = ( kidValue ) => {
		const w = world();
		w.flat.push( { name: 'sgs/field', attributes: {}, ref: 'n1' } );
		w.nodes[ 0 ].children = [ 1 ];
		w.nodes.push( { index: 1, name: 'sgs/field', parent: 0, node: w.flat[ 1 ], children: [], targets: [ { id: '1:', index: 1, slot: '', finder: 'k' } ] } );
		W.forEach( ( x ) => ( w.reads.widths[ x ][ '1:' ] = { rect: { x: 0, y: 200, w: 300, h: 40 }, styles: { 'line-height': kidValue } } ) );
		return w;
	};
	const leak = make( '24px' );
	const r = run( leak, [ row( { property: 'line-height', value: 'normal', slot: '' } ) ] );
	assert.match( r.refused[ 0 ].reason, /inherited and would pass to the blocks inside/ );
	assert.equal( css( leak ), undefined );
	const same = make( 'normal' );
	run( same, [ row( { property: 'line-height', value: 'normal', slot: '' } ) ] );
	assert.equal( css( same ), '& { line-height: normal; }' );
} );

test( 'MUST FAIL: a rule on a part beside the blocks inside reaches none of them, so their own values never refuse it', () => {
	// The look draws its child block in `.f__panel`; the input sits beside it.
	const withChild = { ...cal, elements: { ...paint, '.f__panel > .f__kid': {} }, pathClasses: { '.f__panel > .f__kid': [ 'wp-block-sgs-text' ] } };
	const w = world();
	w.flat.push( { name: 'sgs/text', attributes: {}, ref: 'n1' } );
	w.nodes[ 0 ].children = [ 1 ];
	w.nodes.push( { index: 1, name: 'sgs/text', parent: 0, node: w.flat[ 1 ], children: [], targets: [ { id: '1:', index: 1, slot: '', finder: 'k' } ] } );
	W.forEach( ( x ) => ( w.reads.widths[ x ][ '1:' ] = { rect: { x: 0, y: 200, w: 300, h: 40 }, styles: { 'line-height': '26px' } } ) );
	run( w, [ row( { property: 'line-height', value: '24px', slot: '.f__input' } ) ], { calFor: () => withChild } );
	assert.equal( css( w ), '& .f__input { line-height: 24px; }' );
} );

test( 'MUST FAIL WITHOUT THE MOTION AND EFFECT RULES: a resting transform or origin on a block with motion targets is a pose the motion layer holds; an alignment equal in effect to the paint needs nothing', () => {
	const card = ( o ) => ( { ...row( o ), block: 'sgs/card', slot: '' } );
	assert.match( classifyRow( card( { property: 'transform', value: 'matrix(0.999, -0.035, 0.035, 0.999, 0, 0)' } ), { calFor, db } ).cause, /^motion-rest/ );
	assert.match( classifyRow( card( { property: 'transform-origin', value: '0px 15px' } ), { calFor, db } ).cause, /^motion-rest/ );
	assert.equal( classifyRow( card( { property: 'transform', value: 'none', state: 'hover' } ), { calFor, db } ).cls === 'route' && /motion-rest/.test( classifyRow( card( { property: 'transform', value: 'none', state: 'hover' } ), { calFor, db } ).cause ), false, 'a hover look is not the resting pose' );
	assert.equal( classifyRow( row( { property: 'transform', value: 'matrix(0.999, -0.035, 0.035, 0.999, 0, 0)', slot: '' } ), { calFor, db } ).cls, 'residual', 'no motion targets: residual' );
	paint[ '.f__input' ][ 1440 ][ 'justify-content' ] = 'flex-start';
	paint[ '.f__input' ][ 768 ][ 'justify-content' ] = 'flex-start';
	paint[ '.f__input' ][ 375 ][ 'justify-content' ] = 'flex-start';
	assert.match( classifyRow( row( { property: 'justify-content', value: 'normal' } ), { calFor, db } ).cause, /equal in effect/ );
	assert.equal( classifyRow( row( { property: 'justify-content', value: 'center' } ), { calFor, db } ).cls, 'residual' );
	[ 375, 768, 1440 ].forEach( ( x ) => delete paint[ '.f__input' ][ x ][ 'justify-content' ] );
} );

test( 'MUST FAIL WITHOUT THE WRITTEN-SETTING RULE: an alignment a setting this instance holds already does is refused, not written', () => {
	// The part paints centre by default, so the draft's normal (its start) is a real difference the written setting holds.
	W.forEach( ( x ) => ( paint[ '.f__input' ][ x ][ 'justify-content' ] = 'center' ) );
	const w = world();
	w.flat[ 0 ].attributes.boxJustify = 'flex-start';
	const r = run( w, [ row( { property: 'justify-content', value: 'normal' } ) ] );
	assert.equal( css( w ), undefined );
	assert.match( r.refused[ 0 ].reason, /boxJustify already holds flex-start/ );
	const other = world();
	other.flat[ 0 ].attributes.boxJustify = 'center';
	run( other, [ row( { property: 'justify-content', value: 'normal' } ) ] );
	assert.equal( css( other ), '& .f__input { justify-content: normal; }', 'a held value doing something else does not hold the row' );
	W.forEach( ( x ) => delete paint[ '.f__input' ][ x ][ 'justify-content' ] );
} );

test( 'MUST FAIL WITHOUT THE CAP: past the page cap a rule is refused and listed, and the bytes are counted', () => {
	const w = world();
	const r = run( w, [ row( { property: 'font-size', value: '17px' } ) ], { cap: 10 } );
	assert.equal( css( w ), undefined );
	assert.match( r.refused[ 0 ].reason, /cap of 10 bytes/ );
	const ok = run( world(), [ row( { property: 'font-size', value: '17px' } ) ] );
	assert.equal( ok.bytes, Buffer.byteLength( '& .f__input { font-size: 17px; }' ) );
	assert.ok( PAGE_CAP_BYTES <= 100 * 1024 / 5 );
} );

test( 'zero shadows paint nothing; any non-zero length paints', () => {
	assert.equal( zeroShadow( 'rgb(58, 42, 34) 0px 0px 0px 0px' ), true );
	assert.equal( zeroShadow( 'rgb(58, 42, 34) 4px 4px 0px 0px' ), false );
	assert.equal( zeroShadow( 'none' ), false );
	assert.equal( zeroShadow( 'rgb(0, 0, 0) 0px 0px 0px 0px, rgb(1, 1, 1) 0px 2px 0px 0px' ), false );
} );

test( 'MUST FAIL: an inner part that reads only the properties it names (a glyph drawn as a character, read for font-size) holds just those; the root keeps the rest of the one element', () => {
	// Mama's order confirmation 2026-12-10: the tick and the numerals are one draft element, the block's root and its glyph. The glyph
	// part reads the element's font-size only, so the element's font-weight stayed with the root; held on the glyph it was written nowhere.
	const w = world( { same: true } );
	w.nodes[ 0 ].targets[ 1 ].only = [ 'font-size' ];
	const r = run( w, [ row( { property: 'font-weight', value: '700', slot: '' } ), row( { property: 'font-size', value: '17px', slot: '' } ) ] );
	assert.equal( css( w ), '& { font-weight: 700; }', 'the weight is written on the root' );
	assert.ok( r.notes.some( ( n ) => /font-size: the root and \.f__input read one draft element; held on \.f__input/.test( n ) ) );
	assert.ok( ! r.notes.some( ( n ) => /font-weight: the root and/.test( n ) ) );
	// Negative control: an inner part that names no properties holds every resting row of the root.
	const all = world( { same: true } );
	run( all, [ row( { property: 'font-weight', value: '700', slot: '' } ) ] );
	assert.equal( css( all ), undefined );
} );

test( 'MUST FAIL: a state a part takes from the hover of another part of its block fires on that part; one from outside the block stays on the part', () => {
	const built = ( driver ) => {
		const w = world( { styles: { 'border-top-color': 'rgb(255, 255, 255)' } } );
		w.nodes[ 0 ].targets[ 0 ].finder = { tpl: 'Root/10#0' };
		const look = { states: [ 'hover' ], declared: { 'border-top-color': 'rgb(216, 202, 80)' }, rendered: { 'border-top-color': 'rgb(216, 202, 80)' }, ancestorDriven: { id: driver } };
		w.reads.states = Object.fromEntries( W.map( ( width ) => [ width, { looks: { '0:.f__input': [ look ] } } ] ) );
		run( w, [ row( { property: 'border-top-color', state: 'hover', value: JSON.stringify( perW( 'rgb(216, 202, 80)' ) ) } ) ] );
		return css( w );
	};
	assert.match( built( '10' ), /&:hover \.f__input \{ border-top-color:/ );
	assert.match( built( '99' ), /& \.f__input:hover \{ border-top-color:/ );
} );

test( 'a transform that only centres a placed box is part of its placement, not the motion layer\'s resting pose', () => {
	const moved = { property: 'transform', value: 'matrix(1, 0, 0, 1, -131, 0)' };
	const cls = ( declared ) => classifyRow( { node: 'n0', block: 'sgs/card', slot: '', state: null, reason: gapReason( 'transform' ), ...moved }, { calFor, db, declaredAt: () => declared } );
	for ( const d of [ 'translateX(-50%)', 'translate(-50%, -50%)', 'translate(-50%, 0px)', 'translateY(-50%)' ] ) {
		assert.doesNotMatch( cls( d ).cause, /^motion-rest/, d );
	}
	for ( const d of [ 'translateX(-105%)', 'translate(-50%, 16px)', 'rotate(-2deg)', 'translateX(-50%) rotate(3deg)', 'translateX(0)', null ] ) {
		assert.match( cls( d ).cause, /^motion-rest/, String( d ) );
	}
} );

test( 'a centring shift is written as the draft declares it, one rule for every width, not as one px matrix per width', () => {
	const w = world();
	W.forEach( ( x ) => ( w.reads.declared = { ...w.reads.declared, [ x ]: { '0:.f__input': { transform: 'translateX(-50%)' } } } ) );
	run( w, [ row( { property: 'transform', value: '{"375":"matrix(1, 0, 0, 1, -91, 0)","768":"matrix(1, 0, 0, 1, -109, 0)","1440":"matrix(1, 0, 0, 1, -131, 0)"}' } ) ] );
	assert.equal( css( w ), '& .f__input { transform: translateX(-50%); }' );
} );

test( 'MUST FAIL: a flex draft element and an inline-flex block part lay their children out alike, so a gap between them is written', () => {
	const w = world( { styles: { display: 'inline-flex' } } );
	run( w, [ row( { property: 'column-gap', value: '8px' } ) ] );
	assert.equal( css( w ), '& .f__input { column-gap: 8px; }' );
} );

test( 'MUST FAIL: a margin on a part inside the block\'s own wrapper, which has a margin of its own there, is written on the wrapper', () => {
	const ROW = '.f__controls';
	const DOTS = '.f__controls > .f__dots';
	const paint = ( o ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, o ] ) );
	const look = { elements: {
		[ ROW ]: paint( { display: 'flex', 'flex-direction': 'column', 'margin-top': '14px', 'margin-bottom': '0px' } ),
		[ DOTS ]: paint( { display: 'flex', 'margin-top': '0px', 'margin-bottom': '0px' } ),
		'.f__controls > .f__pause': paint( { display: 'flex', 'margin-top': '0px', 'margin-bottom': '0px' } ),
	} };
	const ask = ( over = {} ) => wrapperMarginSlot( { cal: look, slot: DOTS, prop: 'margin-top', ...over } );
	assert.equal( ask(), ROW );
	assert.equal( ask( { prop: 'margin-bottom' } ), DOTS, 'the wrapper has no margin there' );
	assert.equal( ask( { slot: '.f__controls > .f__pause' } ), '.f__controls > .f__pause', 'not the first child' );
	assert.equal( ask( { targets: [ { slot: ROW } ] } ), DOTS, 'the draft has an element for the wrapper' );
} );

// A row the resolver refused because its setting paints another part (`unpaired-part`) has no setting on its own part, as a
// `no-setting` row has none: a part's size, spacing or line height survives a neighbour getting a setting of its own.
const otherPart = ( p ) => `unpaired-part: fieldLabelSize paints the label part (calibrated at ".f__label"), but ${ p } was read from ".f__input", an element the draft does not pair to that part`;
const notOwn = ( w, props ) => W.forEach( ( x ) => { w.reads.widths[ x ][ '0:.f__input' ].notOwnText = props; } );

test( 'MUST FAIL: a value refused because its setting paints another part is written as the part\'s own Custom CSS', () => {
	const w = world();
	const r = run( w, [ row( { property: 'font-size', value: '16px', reason: otherPart( 'font-size' ) } ) ] );
	assert.equal( css( w ), '& .f__input { font-size: 16px; }' );
	assert.equal( r.unmapped.length, 0 );
} );

// The draft's stars and date are one row and its words the next box; the block lays all three out in one box.
const reviewed = ( wordsY ) => {
	const w = world();
	w.nodes[ 0 ].targets.push( { id: '0:.f__text', index: 0, slot: '.f__input > .f__text', finder: 'c' } );
	W.forEach( ( x ) => { w.reads.widths[ x ][ '0:.f__text' ] = { rect: { x: 0, y: wordsY, w: 300, h: 40 }, styles: {}, layoutDisplay: 'block' }; } );
	return w;
};
const lineGap = ( w, property = 'row-gap' ) => {
	run( w, [ row( { property, value: '9px', reason: otherPart( property ) } ) ] );
	return css( w );
};

test( 'MUST FAIL: a row\'s gap between lines is not written on a block\'s box that also holds what the draft keeps below the row', () => {
	assert.equal( lineGap( reviewed( 74 ) ), undefined );
} );

test( 'a row that holds the part in the draft too keeps its gap between lines, and the gap between its items is always written', () => {
	assert.match( lineGap( reviewed( 10 ) ), /row-gap: 9px/ );
	assert.match( lineGap( reviewed( 74 ), 'column-gap' ), /column-gap: 9px/ );
} );

test( 'an unpaired row whose property a setting paints on this very part stays that setting\'s', () => {
	const w = world();
	run( w, [ row( { property: 'color', value: 'rgb(200, 0, 0)', reason: otherPart( 'color' ) } ) ] );
	assert.equal( css( w ), undefined );
} );

test( 'MUST FAIL: a title\'s family and size are not written on the box round it, and a size the box itself has is', () => {
	const rows = () => [ row( { property: 'font-size', value: '22px', slot: '', reason: otherPart( 'font-size' ) } ), row( { property: 'font-family', value: '"Young Serif", serif', slot: '', reason: otherPart( 'font-family' ) } ) ];
	const titled = world();
	W.forEach( ( x ) => { titled.reads.widths[ x ][ '0:' ].notOwnText = [ 'color', 'font-weight', 'letter-spacing', 'font-family', 'font-size' ]; } );
	run( titled, rows() );
	assert.equal( css( titled ), undefined );
	const own = world();
	W.forEach( ( x ) => { own.reads.widths[ x ][ '0:' ].notOwnText = [ 'color', 'font-weight', 'letter-spacing' ]; } );
	run( own, rows() );
	assert.match( css( own ), /font-size: 22px/ );
} );

test( 'MUST FAIL: colour, weight and spacing of another part\'s row are written only where the element itself holds words', () => {
	const rows = () => [ 'color', 'font-weight', 'letter-spacing', 'line-height' ].map( ( p ) => row( { property: p, value: { color: 'rgb(200, 0, 0)', 'font-weight': '700', 'letter-spacing': '2px', 'line-height': '27px' }[ p ], slot: '', reason: otherPart( p ) } ) );
	const box = world();
	W.forEach( ( x ) => { box.reads.widths[ x ][ '0:' ].notOwnText = [ 'color', 'font-weight', 'letter-spacing' ]; } );
	run( box, rows() );
	assert.equal( css( box ), '& { line-height: 27px; }', 'a box of other elements keeps only the line height it gives its words' );
	const words = world();
	run( words, rows() );
	assert.match( css( words ), /color: rgb\(200, 0, 0\)/ );
	assert.match( css( words ), /letter-spacing: 2px/ );
	// A drawing beside words: its colour is the drawing's (currentColor), the other two are not its own.
	const drawing = world();
	notOwn( drawing, [ 'font-weight', 'letter-spacing' ] );
	run( drawing, [ row( { property: 'font-weight', value: '700', reason: otherPart( 'font-weight' ) } ), row( { property: 'letter-spacing', value: '2px', reason: otherPart( 'letter-spacing' ) } ) ] );
	assert.equal( css( drawing ), undefined );
} );

test( 'MUST FAIL: a hover transform the root\'s hover motion already holds for the same draft element is not written on the part', () => {
	const hover = 'matrix(1.04425, 0.109755, -0.109755, 1.04425, 0, 0)';
	const rows = () => [ row( { property: 'transform', state: 'hover', value: hover } ) ];
	const made = ( { tpl = 't1', values = { rotate: 6, scale: 1.05 } } = {} ) => {
		const w = world();
		w.nodes[ 0 ].targets[ 0 ].finder = { tpl: 't1' };
		w.nodes[ 0 ].targets[ 1 ].finder = { tpl };
		w.flat[ 0 ].attributes.sgsMotion = { v: 1, elements: { root: { hover: { state: { values } } } } };
		return w;
	};
	const held = made();
	const r = run( held, rows() );
	assert.equal( css( held ), undefined );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 1 );
	// Another draft element, or a pose that is not the draft's, keeps the rule.
	for ( const other of [ made( { tpl: 't2' } ), made( { values: { rotate: 3, scale: 1.05 } } ), made( { values: { duration: 600 } } ) ] ) {
		run( other, rows() );
		assert.match( css( other ), /:hover \{ transform: matrix/ );
	}
	// The root gave this element's move to a part (lib/hover-move-owner.mjs): the part pass says so on its write, and no rule repeats it.
	const given = made( { tpl: 'Cart>Head@7#0/4#0', values: { duration: 600 } } );
	const holdsMove = { element: '>Head@7#0/4#0', part: 'trigger', drafts: [ hover ] };
	const g = run( given, rows(), { writes: [ { node: rows()[ 0 ].node, block: rows()[ 0 ].block, slot: '', attr: 'sgsMotion', holdsMove } ] } );
	assert.equal( css( given ), undefined );
	assert.equal( g.answered.length, 1 );
} );

test( 'MUST FAIL: a children-laying property refused on one copy of a repeated part is written on no copy through the class', () => {
	const item = ( n ) => `.f__item:nth-of-type(${ n })`;
	const made = () => {
		const w = world();
		w.nodes[ 0 ].targets.push( ...[ 1, 2, 3 ].map( ( n ) => ( { id: `0:${ item( n ) }`, index: 0, slot: item( n ), finder: `i${ n }` } ) ) );
		for ( const x of W ) {
			[ 1, 2, 3 ].forEach( ( n ) => ( w.reads.widths[ x ][ `0:${ item( n ) }` ] = { rect: { x: 0, y: n * 20, w: 300, h: 20 }, styles: { display: 1 === n ? 'block' : 'flex', 'flex-direction': 'row', 'align-items': 'center', 'justify-content': 'center' }, layoutDisplay: 1 === n ? 'block' : 'flex' } ) );
		}
		return w;
	};
	const itemPaint = perW( { display: 'flex', 'flex-direction': 'row', 'align-items': 'normal', color: 'rgb(0, 0, 0)' } );
	const calItem = { settings: {}, elements: { ...paint, ...Object.fromEntries( [ '.f__item', item( 1 ), item( 2 ), item( 3 ) ].map( ( x ) => [ x, itemPaint ] ) ) } };
	const rows = ( props ) => props.map( ( [ n, property, value ] ) => row( { slot: item( n ), property, value } ) );
	const refused = made();
	const r = run( refused, rows( [ [ 1, 'align-items', 'center' ], [ 2, 'align-items', 'center' ], [ 3, 'align-items', 'center' ] ] ), { calFor: () => calItem } );
	assert.equal( css( refused ), undefined );
	assert.equal( r.refused.length, 3 );
	assert.ok( ! r.answered.some( ( a ) => /wrote it as Custom CSS/.test( a.settledDetail ) ), 'a refused row is not listed as written' );
	// A copy refused another property keeps the rule of this one.
	const kept = made();
	run( kept, rows( [ [ 1, 'justify-content', 'center' ], [ 2, 'align-items', 'center' ], [ 3, 'align-items', 'center' ] ] ), { calFor: () => calItem } );
	assert.equal( css( kept ), '& .f__item { align-items: center; }' );
} );

test( 'MUST FAIL: a gap refused on one copy of a repeated part takes the margins written with it away too', () => {
	const item = ( n ) => `.f__item:nth-of-type(${ n })`;
	const made = ( { first = 'flex' } = {} ) => {
		const w = world();
		w.nodes[ 0 ].targets.push( ...[ 1, 2 ].map( ( n ) => ( { id: `0:${ item( n ) }`, index: 0, slot: item( n ), finder: `i${ n }` } ) ) );
		for ( const x of W ) {
			[ 1, 2 ].forEach( ( n ) => ( w.reads.widths[ x ][ `0:${ item( n ) }` ] = { rect: { x: 0, y: n * 60, w: 300, h: 50 }, styles: { display: 1 === n ? first : 'flex', 'flex-direction': 'column', 'row-gap': '10px' }, layoutDisplay: 1 === n ? first : 'flex', layoutChildren: 2 } ) );
		}
		const child = perW( { 'margin-top': '0px', 'margin-bottom': '4px' } );
		const box = perW( { display: 'flex', 'flex-direction': 'column', 'row-gap': '16px' } );
		const elements = { ...paint, ...Object.fromEntries( [ item( 1 ), item( 2 ) ].flatMap( ( s ) => [ [ s, box ], [ `${ s } > .f__glyph`, child ], [ `${ s } > .f__title`, child ] ] ) ) };
		run( w, [ 1, 2 ].map( ( n ) => row( { slot: item( n ), property: 'row-gap', value: '10px' } ) ), { calFor: () => ( { settings: {}, elements } ) } );
		return css( w );
	};
	assert.equal( made(), '& .f__item { row-gap: 10px; } & .f__item > .f__glyph { margin-bottom: 0px; }' );
	assert.equal( made( { first: 'block' } ), undefined );
} );

test( 'MUST FAIL: a row gap of nothing from a draft block is written where the block\'s part is a column that paints a gap', () => {
	const made = ( { direction = 'column', gap = '2px', children = 2 } = {} ) => {
		const w = world();
		for ( const x of W ) {
			Object.assign( w.reads.widths[ x ][ '0:.f__input' ], { styles: { display: 'block', 'row-gap': '0px' }, layoutDisplay: 'block', layoutChildren: children } );
		}
		const calGap = { settings: {}, elements: { ...paint, '.f__input': perW( { display: 'flex', 'flex-direction': direction, 'row-gap': gap } ) } };
		run( w, [ row( { property: 'row-gap', value: '0px' } ) ], { calFor: () => calGap } );
		return css( w );
	};
	assert.equal( made(), '& .f__input { row-gap: 0px; }' );
	assert.equal( made( { direction: 'row' } ), undefined );
	assert.equal( made( { gap: '0px' } ), undefined );
	assert.equal( made( { children: 1 } ), undefined );
} );

test( 'MUST FAIL: the property route hands the draft box\'s children to the gap rule, so a 0 the clone\'s column would paint over is not held as inert', () => {
	const widths = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
	const cal = { settings: {}, elements: { '.x__meta': perW( { display: 'flex', 'flex-direction': 'column', 'row-gap': '2px' } ) } };
	const made = ( children ) => resolveProperty( { node: { attributes: {} }, block: 'sgs/testimonial', prop: 'row-gap', draft: widths( '0px' ), baseline: ( slot, w ) => defaultPaint( cal, slot, w, 'row-gap' ), slots: [ '.x__meta' ], calibration: cal, db: openDb(), snapshot: { palette: [], spacing: [], fontSizes: [] }, log: [], siblings: { display: widths( 'block' ), position: widths( 'static' ), 'column-count': widths( 'auto' ), 'column-width': widths( 'auto' ) }, layoutChildren: widths( children ) } );
	assert.doesNotMatch( JSON.stringify( made( 2 ) ), /held:inert/ );
	assert.match( JSON.stringify( made( 1 ) ), /held:inert/ );
} );

test( 'MUST FAIL: a draft textarea drawn inline-block saves that display on the textarea; a block one, and any other element, keep the refusal', () => {
	const made = ( tag, value ) => {
		const w = world();
		for ( const x of W ) {
			Object.assign( w.reads.widths[ x ][ '0:.f__input' ], { styles: { display: value }, form: { tag } } );
		}
		run( w, [ row( { property: 'display', value } ) ] );
		return css( w );
	};
	assert.equal( made( 'textarea', 'inline-block' ), '& textarea.f__input { display: inline-block; }' );
	assert.equal( made( 'textarea', 'flex' ), undefined );
	assert.equal( made( 'input', 'inline-block' ), undefined );
} );

test( 'MUST FAIL: a gap written on a column takes the block\'s own margin between two children the draft has no partner for', () => {
	const made = ( { direction = 'column', property = 'row-gap', margin = '1px' } = {} ) => {
		const w = world();
		w.nodes[ 0 ].targets.push( { id: '0:t', index: 0, slot: '.f__input > .f__title', finder: 'c' } );
		for ( const x of W ) {
			w.reads.widths[ x ][ '0:t' ] = { rect: { x: 0, y: 0, w: 300, h: 20 }, styles: { display: 'block' } };
			Object.assign( w.reads.widths[ x ][ '0:.f__input' ], { styles: { display: 'flex', 'flex-direction': 'column', [ property ]: '10px' }, layoutDisplay: 'flex', layoutChildren: 2 } );
		}
		const child = perW( { 'margin-top': '0px', 'margin-bottom': margin } );
		const elements = { ...paint, '.f__input': perW( { display: 'flex', 'flex-direction': direction, 'row-gap': '16px' } ), '.f__input > .f__glyph': child, '.f__input > .f__title': child, '.f__input > .f__last': child };
		run( w, [ row( { property, value: '10px' } ) ], { calFor: () => ( { settings: {}, elements } ) } );
		return css( w );
	};
	assert.equal( made(), '& .f__input { row-gap: 10px; } & .f__input > .f__glyph { margin-bottom: 0px; }' );
	assert.equal( made( { margin: '0px' } ), '& .f__input { row-gap: 10px; }' );
	assert.doesNotMatch( String( made( { direction: 'row' } ) ), /margin/ );
	assert.doesNotMatch( String( made( { property: 'column-gap' } ) ), /margin/ );
} );

test( 'MUST FAIL: an alignment word the setting\'s list lacks is written on the row and on its direct children', () => {
	const lacks = ( v ) => `shape: boxAlign holds flex-start, center, flex-end, stretch; none paints align-items ${ v } at 375px`;
	const w = world( { styles: { 'align-items': 'baseline' } } );
	const out = run( w, [ row( { property: 'align-items', value: 'baseline', reason: lacks( 'baseline' ) } ) ] );
	assert.equal( css( w ), '& .f__input { align-items: baseline; } & .f__input > * { align-self: baseline; }' );
	assert.equal( out.unmapped.length, 0 );
	assert.deepEqual( out.gaps.map( ( g ) => g.slot ), [ '.f__input' ], 'the children\'s rule is part of the row\'s, not a second gap' );
	// The initial value states no alignment, and a word its list holds by another spelling is left to the setting's pass.
	const initial = world( { styles: { 'align-items': 'normal' } } );
	run( initial, [ row( { property: 'align-items', value: 'normal', reason: lacks( 'normal' ) } ) ] );
	assert.equal( css( initial ), undefined );
	const other = world( { styles: { 'align-items': 'baseline' } } );
	run( other, [ row( { property: 'align-items', value: 'baseline', reason: 'unit: boxAlign holds no unit' } ) ] );
	assert.equal( css( other ), undefined );
	// A setting whose choices hold a word of the block's own chooses a layout, not an alignment word: nothing is written for it.
	const mode = world( { styles: { 'align-items': 'baseline' } } );
	run( mode, [ row( { property: 'align-items', value: 'baseline', reason: 'shape: markAlign holds center, first-line; none paints align-items baseline at 1440px' } ) ] );
	assert.equal( css( mode ), undefined );
	// A property no child sets for itself is written on the row alone.
	const content = world( { styles: { 'justify-content': 'space-evenly' } } );
	run( content, [ row( { property: 'justify-content', value: 'space-evenly', reason: 'enum: boxJustify space-evenly is not one of start, center' } ) ] );
	assert.equal( css( content ), '& .f__input { justify-content: space-evenly; }' );
} );

test( 'MUST FAIL: align-items is written where the draft\'s box and the block\'s part apply it along the same axis, whatever their layout names', () => {
	const made = ( block, draft ) => {
		const w = world();
		for ( const x of W ) {
			Object.assign( w.reads.widths[ x ][ '0:.f__input' ], { styles: { ...draft, 'align-items': 'baseline' }, layoutDisplay: draft.display } );
		}
		const calAxis = { settings: {}, elements: { ...paint, '.f__input': perW( block ) } };
		const out = run( w, [ row( { property: 'align-items', value: 'baseline' } ) ], { calFor: () => calAxis } );
		return [ css( w ), out.refused.length ];
	};
	const written = [ '& .f__input { align-items: baseline; }', 0 ];
	const refused = [ undefined, 1 ];
	// A grid and a flex row act down the page; a flex column acts across it.
	assert.deepEqual( made( { display: 'grid', 'flex-direction': 'column' }, { display: 'flex', 'flex-direction': 'row' } ), written );
	assert.deepEqual( made( { display: 'flex', 'flex-direction': 'row-reverse' }, { display: 'grid' } ), written );
	assert.deepEqual( made( { display: 'flex', 'flex-direction': 'column' }, { display: 'grid' } ), refused );
	assert.deepEqual( made( { display: 'flex', 'flex-direction': 'row' }, { display: 'flex', 'flex-direction': 'column' } ), refused );
	// A box that is neither a flex nor a grid one, or a flex box whose direction was not read, has no axis.
	assert.deepEqual( made( { display: 'block' }, { display: 'flex', 'flex-direction': 'row' } ), refused );
	assert.deepEqual( made( { display: 'grid' }, { display: 'flex' } ), refused );
	// The comparison is for align-items alone.
	const w = world( { styles: { 'justify-content': 'center' } } );
	run( w, [ row( { property: 'justify-content', value: 'center' } ) ], { calFor: () => ( { settings: {}, elements: { ...paint, '.f__input': perW( { display: 'grid' } ) } } ) } );
	assert.equal( css( w ), undefined );
} );

test( 'MUST FAIL: the every-copy note is raised by the write: a row refused after its copies were paired says nothing', () => {
	const noted = ( block ) => {
		const w = world();
		for ( const x of W ) {
			const at = w.reads.widths[ x ];
			Object.assign( at[ '0:.f__input' ], { styles: { display: 'flex', 'flex-direction': 'row', 'align-items': 'baseline' }, layoutDisplay: 'flex' } );
			at[ '1:.f__input:nth-of-type(2)' ] = at[ '0:.f__input' ];
		}
		const { targets } = w.nodes[ 0 ];
		targets[ 1 ].slot = '.f__input:nth-of-type(1)';
		targets.push( { id: '1:.f__input:nth-of-type(2)', index: 0, slot: '.f__input:nth-of-type(2)', finder: 'c' } );
		const cal = { settings: {}, elements: { ...paint, '.f__input:nth-of-type(1)': perW( block ), '.f__input:nth-of-type(2)': perW( block ) } };
		const out = run( w, [ row( { property: 'align-items', value: 'baseline', slot: '.f__input:nth-of-type(1)' } ) ], { calFor: () => cal } );
		return [ Boolean( css( w ) ), out.notes.filter( ( n ) => n.includes( 'written as a rule on every copy' ) ).length ];
	};
	assert.deepEqual( noted( { display: 'grid' } ), [ true, 1 ] );
	assert.deepEqual( noted( { display: 'flex', 'flex-direction': 'column' } ), [ false, 0 ] );
} );
