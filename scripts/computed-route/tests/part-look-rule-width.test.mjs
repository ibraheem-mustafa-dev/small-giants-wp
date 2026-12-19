// A setting for the width of one side's rule (a link's bottom rule that replaces its underline: the account's loginLinkRuleWidth,
// headerBackRuleWidth, addressEditRuleWidth, accountLegendRuleWidth) holds a length per device, not a four-sided box (EC-188). It is the
// draft's border-bottom-width (border-top-width for a top rule) where that side has a style, and nothing where the side draws none, unless the
// live block draws a rule there by itself: then 0, but never on words the draft underlines as text decoration. A boolean switch on the same property stays unsupported.
// Run: SGS_NO_SITE=1 node --test tests/part-look-rule-width.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLook, COVERS } from '../lib/fill-part-look.mjs';

const at = ( s ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ { key: 'a', text: 'x', styles: s } ] ] ) );
const row = ( property, type = 'object', shape = 'tier_object' ) => ( { attr_name: 'aRuleWidth', attr_type: type, css_property: property, css_element: 'link', css_state: null, css_tier: null, is_responsive: 'tier_object' === shape ? 1 : 0, tier_shape: shape, enum_values: null, default_value: null } );
const run = ( r, styles ) => buildLook( { block: 'sgs/account', rows: [ r ], names: [ 'aRuleWidth' ], locators: { anchors: {}, parts: { link: { from: 'page', match: {} } } }, reads: { link: at( styles ) } } );
const SIDES = { 'border-top-width': '0px', 'border-top-style': 'none', 'border-bottom-width': '1px', 'border-bottom-style': 'solid' };

test( 'MUST FAIL: a rule width setting takes the draft\'s bottom rule width as a length per device, not a box of four sides', () => {
	const out = run( row( 'border-bottom-width' ), SIDES );
	assert.deepEqual( out.writes.map( ( w ) => [ w.attr, w.value ] ), [ [ 'aRuleWidth', { desktop: '1px' } ] ] );
	const top = run( row( 'border-top-width' ), { ...SIDES, 'border-top-width': '2px', 'border-top-style': 'solid' } );
	assert.deepEqual( top.writes.map( ( w ) => w.value ), [ { desktop: '2px' } ] );
	assert.deepEqual( run( row( 'border-bottom-width', 'string', null ), SIDES ).writes.map( ( w ) => w.value ), [ '1px' ] );
} );

test( 'negative control: a side with no rule, or a rule whose style is none, writes nothing, so an underline drawn as text decoration stays', () => {
	for ( const styles of [ { ...SIDES, 'border-bottom-width': '0px', 'border-bottom-style': 'none' }, { ...SIDES, 'border-bottom-width': '3px', 'border-bottom-style': 'none' }, { ...SIDES, 'border-bottom-width': '0px', 'border-bottom-style': 'solid' } ] ) {
		const out = run( row( 'border-bottom-width' ), styles );
		assert.deepEqual( out.writes, [], JSON.stringify( styles ) );
	}
} );

test( 'negative control: a boolean switch on a side width (the basket\'s hide-separators) is still not written', () => {
	const out = run( row( 'border-top-width', 'boolean', null ), { ...SIDES, 'border-top-width': '1px', 'border-top-style': 'solid' } );
	assert.deepEqual( out.writes, [] );
	assert.equal( out.settings.aRuleWidth.code, 'unsupported' );
} );

test( 'a part holding a side\'s rule width covers the border width look, so the report does not ask for a setting for it', () => {
	assert.ok( COVERS[ 'border-width' ].includes( 'border-bottom-width' ) && COVERS[ 'border-width' ].includes( 'border-top-width' ) );
} );

test( 'MUST FAIL: a rule the live block draws by itself is written 0 where the draft draws none, never on underlined words', () => {
	const kept = { ...SIDES, 'keep:initial': 'border-top-width' };
	assert.deepEqual( run( row( 'border-top-width' ), kept ).writes.map( ( w ) => w.value ), [ { desktop: '0px' } ] );
	assert.deepEqual( run( row( 'border-top-width' ), SIDES ).writes, [] );
	assert.deepEqual( run( row( 'border-top-width' ), { ...kept, 'text-decoration-line': 'underline' } ).writes, [] );
} );
