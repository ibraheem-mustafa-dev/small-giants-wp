// The built-in button step runs after the modes' writes are in the build: a button the modes set to show its price (`addToCartShowPrice`) lays its
// label and price at the two ends of its own, so a draft that centres the content (Mama's "Add to basket · £21.50") must write centre.
// Before, the step ran first, read the button as the plain one (centre is its own) and wrote nothing, so the live button put the price at the right edge.
// lib/fill-builtin-button.mjs::joinModesAndButtons is the order part-look.mjs runs. Run: node tools/run-tests.mjs tests/part-look-modes-then-buttons.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { buildLook, READ_PROPS } from '../lib/fill-part-look.mjs';
import { applyBuiltinButtons, joinModesAndButtons } from '../lib/fill-builtin-button.mjs';

const BLOCK = 'sgs/buybox';
const PART = 'add-to-cart';
const row = ( name, extra = {} ) => ( { block_slug: BLOCK, attr_name: name, attr_type: 'string', source: 'sgs', css_element: PART, ...extra } );
const ROWS = [
	row( 'addToCartContentAlign', { attr_type: 'object', role: 'layout', css_property: 'justify-content', tier_shape: 'tier_object' } ),
	row( 'addToCartHoverLiftDistance', { role: 'styling', css_property: 'transform', css_state: 'hover' } ),
	row( 'addToCartShowPrice', { attr_type: 'boolean', role: 'content', css_element: null } ),
].map( ( r ) => ( { css_property: null, css_state: null, css_tier: null, is_responsive: 0, tier_shape: null, enum_values: null, ...r } ) );
const NAMES = new Set( ROWS.map( ( r ) => r.attr_name ) );
const db = openDb( fixtureDb( { blocks: [ { slug: BLOCK, title: 'Buy box', category: 'sgs', type: 'dynamic' } ], block_attributes: ROWS } ) );
const SNAPSHOT = { palette: [], spacing: [], fontSizes: [] };

const styles = ( justify ) => ( { ...Object.fromEntries( READ_PROPS.map( ( p ) => [ p, '' ] ) ), display: 'flex', 'justify-content': justify, transform: 'none' } );
const instance = ( justify ) => ( { key: 'div:0>button:0', tag: 'button', text: 'Add to basket', box: { w: 335, h: 56 }, styles: styles( justify ), hover: { transform: 'none' } } );
const readsOf = ( justify ) => ( { [ PART ]: Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, [ instance( justify ) ] ] ) ) } );
const modesWith = ( writes ) => ( { writes, gaps: [], settings: Object.fromEntries( writes.map( ( w ) => [ w.attr, { code: 'written' } ] ) ) } );
const showPrice = ( value ) => ( { attr: 'addToCartShowPrice', value, part: null, property: '(content)', mode: true } );

function surface( { justify, modes } ) {
	const reads = readsOf( justify );
	const build = buildLook( { block: BLOCK, rows: ROWS, names: NAMES, locators: { anchors: {}, parts: { [ PART ]: {} } }, reads, snapshot: null } );
	const out = joinModesAndButtons( {
		build, modes: modesWith( modes ),
		buttons: () => applyBuiltinButtons( { block: BLOCK, build, rows: ROWS, names: NAMES, db, reads, presets: {}, snapshot: SNAPSHOT, buttons: [ { prefix: 'addToCart', part: PART } ], schemaOf: () => null } ),
	} );
	return { build, out, value: ( a ) => build.writes.find( ( w ) => w.attr === a )?.value };
}

test( 'a price-in-button the draft centres (Mama\'s Add to basket) writes content alignment centre', () => {
	const { value, build, out } = surface( { justify: 'center', modes: [ showPrice( true ) ] } );
	assert.deepEqual( value( 'addToCartContentAlign' ), { desktop: 'center' } );
	assert.equal( build.settings.addToCartContentAlign.status, 'written' );
	assert.deepEqual( out.buttons[ 0 ].contentAlign, { desktop: 'center' } );
} );

test( 'the modes\' writes are joined to the build as before: the price write, the count and the setting record', () => {
	const { build, value } = surface( { justify: 'center', modes: [ showPrice( true ) ] } );
	assert.equal( value( 'addToCartShowPrice' ), true );
	assert.equal( build.counts.modes, 1 );
	assert.equal( build.settings.addToCartShowPrice.code, 'written' );
} );

test( 'control: a button that shows no price (Indus and Eye Care draw none in the label) writes no content alignment when the draft centres it', () => {
	assert.equal( surface( { justify: 'center', modes: [] } ).value( 'addToCartContentAlign' ), undefined );
	assert.equal( surface( { justify: 'center', modes: [ showPrice( false ) ] } ).value( 'addToCartContentAlign' ), undefined );
} );

test( 'control: a price-in-button the draft spreads like the block does writes nothing new, and one the draft starts at the left writes flex-start', () => {
	assert.equal( surface( { justify: 'space-between', modes: [ showPrice( true ) ] } ).value( 'addToCartContentAlign' ), undefined );
	assert.deepEqual( surface( { justify: 'flex-start', modes: [ showPrice( true ) ] } ).value( 'addToCartContentAlign' ), { desktop: 'flex-start' } );
} );
