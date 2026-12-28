// A part drawn only after a press (`revealedBy`, the card a folded order summary bar opens) was never painted in the block's site look,
// so the resolver, which writes only a value whose effect it measured, would refuse its ground, padding and corners: the value is written
// directly, flagged `defaultNotRead` (lib/fill-part-look.mjs::buildLook). Planted reads and a resolver that refuses everything.
// Run: SGS_NO_SITE=1 node --test tests/part-look-revealed-write.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import test from 'node:test';
import { READ_PROPS, buildLook } from '../lib/fill-part-look.mjs';

const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, /-width$|^margin|^padding|radius$|-gap$/.test( p ) ? '0px' : '' ] ) );
const card = { key: 'b:0>f:0', tag: 'div', text: 'x', styles: { ...BASE, 'padding-top': '16px', 'padding-right': '16px', 'padding-bottom': '16px', 'padding-left': '16px', 'decl:padding-top': '16px', 'decl:padding-right': '16px', 'decl:padding-bottom': '16px', 'decl:padding-left': '16px', 'background-color': 'rgb(255, 250, 240)' } };
const reads = { panel: { 1440: [], 768: [], 375: [ card ] } };
const row = ( attr, type, property ) => ( { attr_name: attr, attr_type: type, css_property: property, css_element: 'panel', css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, default_value: null } );
const ROWS = [ row( 'panelPadding', 'object', 'padding' ), row( 'panelBackground', 'string', 'background-color' ) ];
const refusing = { block: 'woocommerce/checkout', cal: { settings: {}, elements: {} }, holds: () => true, paintsOwn: () => false, placement: () => ( { slots: [ '' ] } ), resolve: () => ( { status: 'gap', gap: 'no-effect', detail: 'no setting\'s measured effect reaches it' } ) };
const run = ( loc ) => buildLook( { block: 'woocommerce/checkout', rows: ROWS, names: ROWS.map( ( r ) => r.attr_name ), locators: { anchors: {}, parts: { panel: loc } }, reads, resolver: refusing } );

test( 'MUST FAIL: the card a press opens is given its ground and padding, though its effect was never measured', () => {
	const out = run( { from: 'page', match: {}, revealedBy: 'bar' } );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.defaultNotRead ] ).sort(), [ [ 'panelBackground', true ], [ 'panelPadding', true ] ] );
} );

test( 'control: a part on show as the page opens is still the resolver\'s to refuse', () => {
	const out = run( { from: 'page', match: {} } );
	assert.deepEqual( out.writes, [] );
	assert.equal( out.settings.panelBackground.code, 'resolverGap' );
} );
