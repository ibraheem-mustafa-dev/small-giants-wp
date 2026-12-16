// R243 (Spec 48 FR-48-81, the states wave): where the route sets a block's hover from the draft, it writes every hover
// property the block's default would otherwise paint: the draft's value, which is the resting value where the draft's hover
// does not change that property. The preset's hover colours, the built hover switches (a pill's `pillHoverStill` and its
// shift, a shadow's `...ShadowLiftOnHover`) and the preset's lift. Against the real framework DB, with small planted calibrations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { presetWrites } from '../lib/fill-preset.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const hoverOf = ( slot, property ) => setting( property, { slot, slots: [ slot ], state: 'hover' } );
const look = ( declared, extra = {} ) => ( { states: [ 'hover' ], declared, rendered: declared, ...extra } );
const reads = ( styles, looks ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, { t: { tag: 'a', styles } } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { t: looks } } ] ) ),
} );
function run( { block, cal, attributes = {}, slot = '', styles, looks, presets = null } ) {
	const tree = [ { name: block, attributes: { className: 'cr-ref-x-0', ...attributes }, innerBlocks: [] } ];
	const result = fillStates( { tree, nodes: [ { index: 0, name: block, targets: [ { id: 't', slot } ] } ], reads: reads( styles, looks ), calFor: () => cal, db, snapshot, rawSnapshot: presets ? { settings: { custom: { buttonPresets: presets } } } : null } );
	return { ...result, attrs: tree[ 0 ].attributes };
}

// Indus: the gold "Open a trade account" button. The draft's hover changes the label, the shadow and the weight and keeps the gold
// ground; the default `primary` preset paints #2c3e50 on hover.
const GOLD = 'rgb(216, 202, 80)';
const INDUS_PRESETS = { primary: { background: '#0a7ea8', text: '#ffffff', 'hover-background': '#2c3e50', 'hover-transform': 'matrix(1.05, 0, 0, 1.05, 0, -2.1)' } };
const buttonCal = () => ( { elements: { '': {} }, settings: {
	colourTextHover: hoverOf( '', 'color' ), colourBackgroundHover: hoverOf( '', 'background-color' ), boxShadowHover: hoverOf( '', 'box-shadow' ),
} } );
const GOLD_BUTTON = { 'background-color': GOLD, color: 'rgb(30, 42, 60)', 'box-shadow': 'none' };
const tradeButton = ( over = {} ) => run( { block: 'sgs/button', cal: buttonCal(), styles: GOLD_BUTTON, looks: [ look( { color: 'rgb(255, 255, 255)', 'box-shadow': 'rgba(0, 0, 0, 0.25) 0px 8px 22px 0px' } ) ], presets: INDUS_PRESETS, ...over } );

test( 'MUST FAIL: the gold trade button whose draft keeps its ground on hover gets colourBackgroundHover at the resting gold, so the preset navy does not show', () => {
	const r = tradeButton();
	assert.ok( r.attrs.colourBackgroundHover, 'the hover ground is written' );
	assert.equal( r.writes.find( ( w ) => 'colourBackgroundHover' === w.attr ).how, 'fill-state-hold' );
	assert.equal( r.attrs.colourTextHover ? 'declared' : 'missing', 'declared', 'the draft\'s own hover label is still written' );
} );

test( 'a ground the draft\'s hover changes keeps the draft value, and a preset hover equal to the resting look holds nothing', () => {
	const changed = tradeButton( { looks: [ look( { 'background-color': 'rgb(10, 20, 30)' } ) ] } );
	assert.equal( changed.writes.find( ( w ) => 'colourBackgroundHover' === w.attr )?.how, 'fill-state', 'the declared look is the state pass\'s write' );
	const same = tradeButton( { presets: { primary: { 'hover-background': '#d8ca50' } } } );
	assert.equal( same.attrs.colourBackgroundHover, undefined, 'the preset paints the gold already: no write' );
	const none = tradeButton( { presets: null } );
	assert.equal( none.attrs.colourBackgroundHover, undefined, 'a site with no presets has no preset hover to hold against' );
} );

// Eye Care and Mama's option pills.
const PILL = '.sgs-option-picker__pill';
const pillCal = () => ( { elements: { '': {}, [ PILL ]: {} }, settings: {
	pillBgColourHover: hoverOf( PILL, 'background-color' ), pillTextColourHover: hoverOf( PILL, 'color' ), pillBorderColourHover: hoverOf( PILL, 'border-color' ),
	pillHoverOffsetX: hoverOf( PILL, 'translate' ), pillHoverOffsetY: hoverOf( PILL, 'translate-y' ),
} } );
const PILL_REST = { 'background-color': 'rgba(0, 0, 0, 0)', color: 'rgb(20, 20, 20)', 'border-top-color': 'rgb(230, 225, 218)', 'border-top-width': '1px' };
const pill = ( looks ) => run( { block: 'sgs/option-picker', cal: pillCal(), slot: PILL, styles: PILL_REST, looks } );

test( 'MUST FAIL: a pill whose draft keeps its fill and label colour on hover gets pillHoverStill, and its hover shift becomes the offsets', () => {
	const r = pill( [ look( { 'border-top-color': 'rgb(20, 20, 20)', transform: 'matrix(1, 0, 0, 1, -2, -3)' } ) ] );
	assert.equal( r.attrs.pillHoverStill, true );
	assert.equal( r.attrs.pillHoverOffsetX, '-2px' );
	assert.equal( r.attrs.pillHoverOffsetY, '-3px' );
	assert.equal( pill( [] ).attrs.pillHoverStill, true, 'a draft with no hover look keeps its colour too' );
	assert.equal( pill( [] ).attrs.pillHoverOffsetX, undefined, 'and moves nowhere: no offset written' );
} );

test( 'MUST FAIL: a draft whose hover changes the fill and the label, by its stylesheet or by script, is never held still', () => {
	const declared = pill( [ look( { 'background-color': 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)' } ) ] );
	assert.equal( declared.attrs.pillHoverStill, undefined, 'declared colour change' );
	const script = pill( [ look( { 'background-color': 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)' }, { read: 'script', script: { kind: 'class-toggle' } } ) ] );
	assert.equal( script.attrs.pillHoverStill, undefined, 'a hover a script sets counts as a change' );
	const onlyFill = pill( [ look( { 'background-color': 'rgb(0, 0, 0)' } ) ] );
	assert.equal( onlyFill.attrs.pillHoverStill, true, 'the unchanged label is still held (an explicit hover setting wins over the switch)' );
} );

// A block that holds a switch but no placement for its part (no calibrated slot) is never written.
test( 'a pill switch is written only where the block\'s own hover settings place its part on the target', () => {
	const r = run( { block: 'sgs/option-picker', cal: { elements: { '': {}, [ PILL ]: {} }, settings: {} }, slot: PILL, styles: PILL_REST, looks: [] } );
	assert.equal( r.attrs.pillHoverStill, undefined );
} );

// Forms: the submit button rests on a shadow and the draft's hover leaves it.
const SUBMIT = '.sgs-form__submit';
const formCal = () => ( { elements: { '': {}, [ SUBMIT ]: {} }, settings: { submitShadowHover: hoverOf( SUBMIT, 'box-shadow' ), submitBackgroundHover: hoverOf( SUBMIT, 'background-color' ) } } );
const submit = ( looks, styles = { 'background-color': GOLD, 'box-shadow': 'rgba(0, 0, 0, 0.2) 0px 4px 8px 0px' } ) => run( { block: 'sgs/form', cal: formCal(), slot: SUBMIT, styles, looks } );

test( 'MUST FAIL: a resting shadow the draft\'s hover leaves alone turns the automatic shadow lift off; a hover shadow or no shadow leaves it on', () => {
	assert.equal( submit( [ look( { 'background-color': 'rgb(1, 2, 3)' } ) ] ).attrs.submitShadowLiftOnHover, false );
	assert.equal( submit( [ look( { 'box-shadow': 'rgba(0, 0, 0, 0.3) 0px 8px 16px 0px' } ) ] ).attrs.submitShadowLiftOnHover, undefined, 'the draft states its own hover shadow' );
	assert.equal( submit( [ look( { 'background-color': 'rgb(1, 2, 3)' } ) ], { 'background-color': GOLD, 'box-shadow': 'none' } ).attrs.submitShadowLiftOnHover, undefined, 'no resting shadow, nothing to lift' );
} );

// The preset's own lift: a draft that keeps the button still switches the lift off (the same switch as a draft that lifts differently).
const STILL = { rendered: { 'background-color': 'rgb(10, 126, 168)', color: 'rgb(255, 255, 255)', 'border-top-color': 'rgb(10, 126, 168)' } };
test( 'MUST FAIL: a preset button the draft keeps still gets builtInHoverLift off, like one that lifts differently', () => {
	const presets = { primary: { background: '#0a7ea8', text: '#ffffff', 'hover-transform': 'matrix(1, 0, 0, 1, 0, -3)' } };
	const one = ( hover ) => {
		const styles = { 'background-color': 'rgb(10, 126, 168)', color: 'rgb(255, 255, 255)', 'border-top-color': 'rgb(10, 126, 168)', transform: 'none' };
		const rd = { widths: Object.fromEntries( W.map( ( w ) => [ w, { t: { styles } } ] ) ), states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { t: hover ? [ { states: [ 'hover' ], declared: {}, ...hover } ] : [] } } ] ) ) };
		const flat = [ { name: 'sgs/button', attributes: {}, ref: 'r0' } ];
		return presetWrites( { nodes: [ { index: 0, name: 'sgs/button', targets: [ { id: 't', slot: '' } ] } ], flat, refOf: ( n ) => n.ref, reads: rd, rawSnapshot: { settings: { custom: { buttonPresets: presets } } }, snapshot, writes: [], db } );
	};
	assert.equal( one( STILL ).writes.find( ( x ) => 'builtInHoverLift' === x.attr )?.after, false, 'still draft' );
	assert.equal( one( { rendered: { ...STILL.rendered, transform: 'matrix(1, 0, 0, 1, 0, -2)' } } ).writes.find( ( x ) => 'builtInHoverLift' === x.attr )?.after, false, 'a different lift (R177)' );
	assert.equal( one( { rendered: { ...STILL.rendered, transform: 'matrix(1, 0, 0, 1, 0, -3)' } } ).writes.find( ( x ) => 'builtInHoverLift' === x.attr ), undefined, 'the same lift stays on' );
	assert.equal( one( null ).writes.find( ( x ) => 'builtInHoverLift' === x.attr )?.after, false, 'a draft with no hover look at all' );
} );
