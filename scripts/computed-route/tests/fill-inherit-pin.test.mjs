// R255 (IN-120, IN-147): a residual rule for an inherited text property on a part (a tile) passes to the words of the parts inside it
// (the tile's description), which Fill had judged equal to their own paint before that rule existed. Those parts keep the draft's
// value: lib/fill-inherit-pin.mjs::inheritPins gives each a rule of its own beside the parent's.
// Inputs: the Indus enquiry form's tiles field (build record qa/fill/form-enquiry fill-report): tile font-family heading and weight
// 700 written as a residual rule, description read as Source Sans 3 at 400, its font-family and font-weight settled "equal".
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { calOf, db, snapshot, W } from './fixtures/fix-pipeline-world.mjs';

const BLOCK = 'sgs/form-field-tiles';
const GROUP = '.sgs-form-field__group > .sgs-container > .sgs-form-tile';
const TILE = ( n ) => `${ GROUP }:nth-of-type(${ n })`;
const DESC = ( n ) => `${ TILE( n ) } > .sgs-form-tile__description`;
const LABEL = ( n ) => `${ TILE( n ) } > .sgs-form-tile__label`;
const HEADING = '"Montserrat", sans-serif';
const BODY = '"Source Sans 3", system-ui, sans-serif';

// A tiles field with two tiles: the tile reads Montserrat 700, the description inside it Source Sans 3 400, and (when given) the
// label inside it Montserrat 700.
function tiles( { attrs = {}, inner = null, extra = false, desc = { 'font-family': BODY, 'font-weight': '400', 'min-height': '0px' }, label = null, second = desc, descWords = 'Details' } = {} ) {
	const flat = [ { name: BLOCK, attributes: { ...attrs }, ref: 'n0' } ];
	const slots = [ '', TILE( 1 ), DESC( 1 ), TILE( 2 ), DESC( 2 ), ...( label ? [ LABEL( 1 ), LABEL( 2 ) ] : [] ), ...( extra ? [ '.sgs-form-field__hint', `${ DESC( 1 ) }::before`, `${ DESC( 2 ) }::before` ] : [] ), ...( inner ? [ `${ DESC( 1 ) } > span`, `${ DESC( 2 ) } > span` ] : [] ) ];
	const targets = slots.map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot || 'root' } ) );
	const nodes = [ { index: 0, name: BLOCK, parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = { rect: { x: 0, y: 0, w: 300, h: 40 }, layoutDisplay: 'block' };
	const styleOf = ( slot ) => slot.endsWith( '> span' ) ? inner : /hint|::before/.test( slot ) ? { 'font-family': BODY, 'font-weight': '300', 'min-height': '9px' } : ( slot.startsWith( TILE( 1 ) ) || slot.startsWith( TILE( 2 ) ) ) && slot.includes( '__description' ) ? ( slot.startsWith( TILE( 1 ) ) ? desc : second ) : slot.includes( '__label' ) ? label : { 'font-family': HEADING, 'font-weight': '700' };
	const at = Object.fromEntries( targets.map( ( t ) => [ t.id, { ...box, rect: { x: t.slot.includes( '(2)' ) ? 400 : 0, y: 0, w: 300 - 40 * t.slot.split( '>' ).length, h: 40 }, words: /> span|hint|::before/.test( t.slot ) ? 'x' : t.slot.includes( '__description' ) ? descWords : t.slot.includes( '__label' ) ? 'Email' : undefined, styles: { display: 'block', ...styleOf( t.slot ) } } ] ) );
	return { flat, nodes, reads: { widths: Object.fromEntries( W.map( ( w ) => [ w, at ] ) ), sweep: {} }, refOf: ( n ) => n.ref };
}
const gap = ( p ) => `no-setting: no ${ p } setting on ${ BLOCK } paints the tile; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;
const tileRows = ( props = { 'font-family': HEADING, 'font-weight': '700' } ) => [ 1, 2 ].flatMap( ( n ) => Object.entries( props ).map( ( [ property, value ] ) => ( { node: 'n0', block: BLOCK, slot: TILE( n ), state: null, property, value, reason: gap( property ) } ) ) );
const go = ( w, rows = tileRows() ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: () => calOf( BLOCK, 'indus-foods' ), snapshot, scope: 'fix', date: '2026-12-16' } );
const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss ?? '';
const ruleFor = ( out, slot ) => out.rules.find( ( r ) => r.part === slot );

test( 'MUST FAIL: the description inside a tile that gets Montserrat 700 keeps its draft Source Sans 3 400', () => {
	const w = tiles();
	const out = go( w );
	const tile = ruleFor( out, TILE( 1 ) );
	assert.ok( tile, `the tile rule is still written: ${ JSON.stringify( out.refused ) }` );
	assert.match( tile.css, /font-weight: 700/ );
	const desc = ruleFor( out, DESC( 1 ) );
	assert.ok( desc, `no rule keeps the description's draft font: ${ css( w ) }` );
	assert.match( desc.css, /font-family: "Source Sans 3", system-ui, sans-serif/ );
	assert.doesNotMatch( desc.css, /font-weight/, 'the weight is a setting of the description, written below, not a rule' );
	assert.ok( ruleFor( out, DESC( 2 ) ), 'the second tile\'s description too' );
} );

test( 'a pin is no framework gap and no settled row: the tile\'s own rule is, the description\'s pin is a consequence of it', () => {
	const out = go( tiles() );
	assert.ok( ruleFor( out, DESC( 1 ) ), 'the pin exists' );
	assert.ok( out.backlog.some( ( b ) => b.part === TILE( 1 ) ) );
	assert.ok( ! out.backlog.some( ( b ) => /__description/.test( b.part ) ), JSON.stringify( out.backlog.map( ( b ) => b.part ) ) );
	assert.ok( ! out.gaps.some( ( g ) => /__description/.test( g.slot ) ) );
	assert.ok( ! out.answered.some( ( a ) => /__description/.test( a.slot ?? '' ) ) );
} );

test( 'negative controls: a description that agrees, one with no words, one a set setting holds, and a non-inherited property get no pin', () => {
	assert.ok( ruleFor( go( tiles() ), DESC( 1 ) ), 'control: the same world with a disagreeing description is pinned' );
	const agree = tiles( { desc: { 'font-family': HEADING, 'font-weight': '700' } } );
	assert.ok( ! ruleFor( go( agree ), DESC( 1 ) ), 'agrees with the tile: nothing to keep' );
	const wordless = tiles( { descWords: '' } );
	assert.ok( ! ruleFor( go( wordless ), DESC( 1 ) ), 'no words inside: nothing inherits it' );
	const held = tiles( { attrs: { tileDescriptionFontFamily: 'body', tileDescriptionFontWeight: '400' } } );
	assert.ok( ! ruleFor( go( held ), DESC( 1 ) ), 'a set setting of the description holds its font already' );
	const pad = go( tiles(), tileRows( { 'min-height': '44px' } ) );
	assert.ok( ! ruleFor( pad, DESC( 1 ) ), 'min-height is not inherited' );
} );

test( 'a part inside the description keeps what it inherits from the description\'s pin, not the tile\'s', () => {
	// The label sits beside the description inside the tile and agrees with the tile (Montserrat 700): it inherits the tile's rule
	// as the draft does, so it needs no pin.
	const w = tiles( { label: { 'font-family': HEADING, 'font-weight': '700' } } );
	const out = go( w );
	assert.ok( ruleFor( out, DESC( 1 ) ) );
	assert.ok( ! ruleFor( out, LABEL( 1 ) ), 'the label agrees with the tile' );
} );

test( 'copies that differ cannot share a rule: the description of the copy that disagrees is pinned alone, per copy', () => {
	const w = tiles( { second: { 'font-family': HEADING, 'font-weight': '700' } } );
	const out = go( w );
	assert.ok( ruleFor( out, DESC( 1 ) ) );
	assert.ok( ! ruleFor( out, DESC( 2 ) ), 'the second description agrees with its tile' );
} );

test( 'a span inside a pinned description that the draft draws like the tile is pinned back to the tile\'s value (it would inherit the description\'s)', () => {
	const out = go( tiles( { inner: { 'font-family': HEADING, 'font-weight': '700' } } ) );
	assert.ok( ruleFor( out, DESC( 1 ) ) );
	assert.match( ruleFor( out, `${ DESC( 1 ) } > span` )?.css ?? '', /font-weight: 700/ );
	const same = go( tiles( { inner: { 'font-family': BODY, 'font-weight': '400' } } ) );
	assert.ok( ! ruleFor( same, `${ DESC( 1 ) } > span` ), 'a span that agrees with the description inherits what the draft shows' );
} );

test( 'a pin the writer refuses is listed as refused and leaves no unmapped row (it is no draft row)', () => {
	const out = go( tiles( { desc: { 'font-family': '"x"; color: red', 'font-weight': '400' } } ) );
	assert.ok( out.refused.some( ( r ) => /__description/.test( r.slot ) && /not safe CSS/.test( r.reason ) ), JSON.stringify( out.refused ) );
	assert.ok( ! out.unmapped.some( ( u ) => /inherit-pin/.test( u.reason ?? '' ) ) );
	assert.ok( ruleFor( out, TILE( 1 ) ), 'the tile\'s own rule is still written' );
} );

test( 'a part outside the rule\'s part and a pseudo-element are no part inside it; a property that does not inherit and a state pin nothing', () => {
	const w = tiles( { extra: true } );
	const out = go( w );
	assert.ok( ruleFor( out, DESC( 1 ) ) );
	assert.ok( ! ruleFor( out, '.sgs-form-field__hint' ), 'a sibling of the tile does not inherit from it' );
	assert.ok( ! ruleFor( out, `${ DESC( 1 ) }::before` ), 'a pseudo-element is no text part' );
	const pad = go( tiles( { extra: true } ), tileRows( { 'min-height': '44px' } ) );
	assert.ok( pad.rules.length, `min-height is written: ${ JSON.stringify( pad.refused ) }` );
	assert.deepEqual( pad.rules.map( ( r ) => r.part ).filter( ( p ) => ! p.includes( '> .sgs-form-tile__' ) ), pad.rules.map( ( r ) => r.part ), 'min-height is written on the tiles only' );
	const hw = tiles();
	const hover = go( hw, [ { node: 'n0', block: BLOCK, slot: '', state: 'hover', property: 'font-weight', value: '700', reason: gap( 'font-weight' ) } ] );
	assert.ok( hover.rules.length && hover.rules.every( ( r ) => 'hover' === r.state && '' === r.part ), `the root's hover rule is written: ${ JSON.stringify( hover.refused ) }` );
	assert.ok( ! hover.rules.some( ( r ) => /__description/.test( r.part ) ), 'a state is read apart from the parts inside it: no pin' );
	assert.deepEqual( hover.writes.filter( ( x ) => 'inherit-pin' === x.how ), [], 'and no setting is written for one' );
	assert.equal( hw.flat[ 0 ].attributes.tileDescriptionFontWeight, undefined );
} );

// The description has settings for the weight (tileDescriptionFontWeight) and the family (tileDescriptionFontFamily), both unset on the node.
// The weight is a value the resolver writes; the family is not (no measured value of the setting equals the draft's font in this record).
test( 'MUST FAIL: where the part has a setting for the property, the pin is that setting, written by the main resolver, not a Custom CSS rule', () => {
	const w = tiles();
	const out = go( w );
	assert.equal( w.flat[ 0 ].attributes.tileDescriptionFontWeight, '400' );
	assert.ok( ! /font-weight: 400/.test( css( w ) ), css( w ) );
	const wrote = out.writes.filter( ( x ) => 'inherit-pin' === x.how );
	assert.deepEqual( wrote.map( ( x ) => x.attr ), [ 'tileDescriptionFontWeight' ] );
	assert.equal( wrote[ 0 ].block, BLOCK );
	assert.match( ruleFor( out, DESC( 1 ) ).css, /font-family/, 'the family no setting value answers stays a rule: Custom CSS holds only what no setting can' );
	assert.deepEqual( ruleFor( out, DESC( 1 ) ).pinned, [ 'font-family' ] );
	assert.match( ruleFor( out, TILE( 1 ) ).css, /font-weight: 700/, 'the tile\'s own rule is written as before' );
} );

test( 'a part with no setting for the property keeps the rule: the span has none', () => {
	const out = go( tiles( { inner: { 'font-family': HEADING, 'font-weight': '700' } } ) );
	assert.match( ruleFor( out, `${ DESC( 1 ) } > span` ).css, /font-weight: 700/ );
} );

test( 'the copies of a part share one setting: a copy that needs another value than the one the setting holds gets a rule, the setting is never overwritten', () => {
	const w = tiles( { second: { 'font-family': BODY, 'font-weight': '300' } } );
	const out = go( w );
	assert.equal( w.flat[ 0 ].attributes.tileDescriptionFontWeight, '400', 'the first copy\'s value' );
	assert.match( ruleFor( out, DESC( 2 ) ).css, /font-weight: 300/ );
	assert.doesNotMatch( ruleFor( out, DESC( 1 ) ).css, /font-weight/ );
} );

test( 'a setting the node already holds is the part\'s own: no write, no rule (the held control, with the resolver in the way)', () => {
	const w = tiles( { attrs: { tileDescriptionFontFamily: 'body', tileDescriptionFontWeight: '400' } } );
	const out = go( w );
	assert.deepEqual( out.writes.filter( ( x ) => 'inherit-pin' === x.how ), [] );
	assert.equal( w.flat[ 0 ].attributes.tileDescriptionFontWeight, '400' );
} );
