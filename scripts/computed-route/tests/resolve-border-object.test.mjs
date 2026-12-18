// A setting whose device value is a border object `{ width, style, colour }` (nav-drawer chromeRowBorder, nav-drawer-menu
// badgeBorder: one setting paints the border's width, style and colour per device) takes each of the draft's border properties
// as one MEMBER of every device's object. The resolver wrote the bare value per device (`{ desktop: "2px" }`, `{ desktop: "solid" }`),
// which the block's border emitter (includes/helpers-tiered-border.php::sgs_tiered_border_specs) reads as no member at all, so
// the line under Mama's drawer top row and the drawer badges' border printed nothing (MM-196, MM-017). The shape is read from the
// framework row (lib/resolve.mjs::isBorderObject), never from a block or setting name. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, attrsFor } from '../lib/db.mjs';
import { resolve, isBorderObject, borderMember } from '../lib/resolve.mjs';
import { setAttr } from '../lib/tree.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const BADGE = '.sgs-nav-drawer-menu__badge';
const calibration = { settings: { badgeBorder: { slot: BADGE, slots: [ BADGE ], properties: [ 'border-width', 'border-style', 'border-color' ] } }, elements: { [ BADGE ]: { 375: {}, 768: {}, 1440: {} } } };
const sides = { 'border-top-width': every( '2px' ), 'border-right-width': every( '2px' ), 'border-bottom-width': every( '2px' ), 'border-left-width': every( '2px' ) };
const draw = ( prop, value, extra = {} ) => resolve( { block: 'sgs/nav-drawer-menu', slot: BADGE, prop, perWidth: every( value ), siblings: { ...sides, ...extra }, current: {} }, { db, snapshot, calibration } );
const tiers = ( v ) => ( { mobile: v, tablet: v, desktop: v } );

test( 'MUST FAIL: a draft border style is the style member of each device\'s border object, not the bare keyword', () => {
	const r = draw( 'border-top-style', 'solid', Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `border-${ s }-style`, every( 'solid' ) ] ) ) );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes, [ { attr: 'badgeBorder', value: tiers( { style: 'solid' } ), merge: 'deep' } ] );
} );

test( 'MUST FAIL: a draft border width is the width member of each device\'s border object, not the bare length', () => {
	const r = draw( 'border-top-width', '2px' );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes, [ { attr: 'badgeBorder', value: tiers( { width: '2px' } ), merge: 'deep' } ] );
} );

test( 'MUST FAIL: a draft border colour is the colour member of each device\'s border object', () => {
	const r = draw( 'border-top-color', 'rgb(234, 219, 192)', Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `border-${ s }-color`, every( 'rgb(234, 219, 192)' ) ] ) ) );
	assert.equal( r.gap, undefined, r.detail );
	assert.deepEqual( r.writes, [ { attr: 'badgeBorder', value: tiers( { colour: '#EADBC0' } ), merge: 'deep' } ] );
} );

test( 'MUST FAIL: the three members\' writes merge into one object per device, each keeping the others', () => {
	const node = { attributes: {} };
	for ( const [ prop, value ] of [ [ 'border-top-width', '2px' ], [ 'border-top-style', 'solid' ], [ 'border-top-color', 'rgb(234, 219, 192)' ] ] ) {
		const kind = prop.replace( 'border-top-', '' );
		const r = draw( prop, value, Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => [ `border-${ s }-${ kind }`, every( value ) ] ) ) );
		r.writes.forEach( ( w ) => setAttr( node, w ) );
	}
	assert.deepEqual( node.attributes.badgeBorder, tiers( { width: '2px', style: 'solid', colour: '#EADBC0' } ) );
} );

const BOX_PROPS = 'border-color,border-style,border-width';
test( 'isBorderObject reads the framework row: a setting listing a border\'s width, style and colour (or a border shorthand) is one, a single border property or a box is not', () => {
	const row = ( css_property, extra = {} ) => ( { tier_shape: 'tier_object', css_property, ...extra } );
	assert.equal( isBorderObject( row( 'border-color,border-style,border-width' ) ), true );
	assert.equal( isBorderObject( row( 'border-top-color,border-top-style,border-top-width' ) ), true );
	assert.equal( isBorderObject( row( 'border' ) ), true );
	assert.equal( isBorderObject( row( 'border-bottom' ) ), true );
	assert.equal( isBorderObject( row( 'border-style' ) ), false, 'a tier of one border property holds the bare value' );
	assert.equal( isBorderObject( row( 'border-color' ) ), false );
	assert.equal( isBorderObject( row( 'border-radius' ) ), false );
	assert.equal( isBorderObject( row( 'border-color,border-radius' ) ), false );
	assert.equal( isBorderObject( row( 'border-width', { box_family: 'borderWidth' } ) ), false );
	assert.equal( isBorderObject( row( BOX_PROPS, { box_family: 'border' } ) ), false, 'a box of sides listing the three properties is a box, not a border object' );
	assert.equal( isBorderObject( { tier_shape: 'flat_sibling', css_property: 'border-color,border-style,border-width' } ), false );
	assert.equal( borderMember( row( 'border-color,border-style,border-width' ), 'border-bottom-color' ), 'colour' );
	assert.equal( borderMember( row( 'border-color,border-style,border-width' ), 'border-left-width' ), 'width' );
	assert.equal( borderMember( row( 'border-color,border-style,border-width' ), 'border-bottom-left-radius' ), null );
	assert.equal( borderMember( row( 'border-style' ), 'border-top-style' ), null );
} );

// The sweep: every setting of every block in the framework that the rule reads as a border object, found by the framework rows alone.
test( 'every tier_object setting the rule reads as a border object lists three border members or a border shorthand, and no single-property border setting is one', () => {
	const blocks = db.prepare( "SELECT DISTINCT block_slug FROM block_attributes WHERE tier_shape = 'tier_object' AND css_property LIKE '%border%'" ).all().map( ( r ) => r.block_slug );
	const found = blocks.flatMap( ( b ) => attrsFor( db, b ).filter( isBorderObject ).map( ( r ) => `${ b }::${ r.attr_name }` ) );
	for ( const must of [ 'sgs/nav-drawer::chromeRowBorder', 'sgs/nav-drawer-menu::badgeBorder', 'sgs/testimonial::reviewFooterBorder', 'sgs/choice-flow::headerBandBorder', 'sgs/choice-flow::footerBandBorder', 'sgs/choice-flow::summaryBorder', 'sgs/choice-flow-question::optionBadgeBorder' ] ) {
		assert.ok( found.includes( must ), `${ must } is a border object` );
	}
	assert.ok( ! found.some( ( f ) => /::(borderStyle|borderColour|borderWidth|borderRadius)$/.test( f ) ), 'a one-property tier is no border object' );
} );
