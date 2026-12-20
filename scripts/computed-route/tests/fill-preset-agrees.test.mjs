// lib/fill-preset.mjs: what a site's button preset has to agree with. A preset's colour named by a role slug is the shade the role points at
// (the snapshot's colourRoles); a minimum height the drawn button already reaches is agreed but not given; a key the block leaves to the
// button's own settings decides nothing. Mama's sign-in button: yellow, 60px high, under a primary preset with a 48px minimum.
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchPreset, presetMisses, presetPresses } from '../lib/fill-preset.mjs';
import { slugColourOf, parseColour } from '../lib/normalise.mjs';
import { declaredButtons } from '../lib/fill-builtin-button.mjs';

const role = ( slug ) => `var(--wp--preset--color--${ slug })`;
const snapshot = {
	palette: [ { slug: 'mm-yellow', colour: parseColour( '#F9CF6E' ) }, { slug: 'mm-cocoa', colour: parseColour( '#3A2A22' ) }, { slug: 'border', colour: parseColour( '#ffffff' ) } ],
	roles: { primary: 'mm-yellow', border: 'mm-cocoa', error: '#DC2626' },
};
const PRIMARY = { background: role( 'primary' ), border: role( 'border' ), padding: '0px 30px 0px 30px', 'min-height': '48px' };
const STYLES = { 'background-color': 'rgb(249, 207, 110)', 'border-top-color': 'rgb(58, 42, 34)', 'padding-top': '0px', 'padding-right': '30px', 'padding-bottom': '0px', 'padding-left': '30px', 'font-size': '17px', 'min-height': 'auto', height: '60px' };
const ALL = [ 375, 768, 1440 ];
const reads = ( over = {}, only = ALL ) => ( { widths: Object.fromEntries( ALL.map( ( w ) => [ w, { b: { styles: { ...STYLES, ...( only.includes( w ) ? over : {} ) } } } ] ) ), states: {} } );
const match = ( over, { omits, only } = {} ) => matchPreset( { presets: { primary: PRIMARY }, reads: reads( over, only ), id: 'b', snapshot, omits } );
const misses = ( over, omits ) => presetMisses( { presets: { primary: PRIMARY }, reads: reads( over ), id: 'b', snapshot, omits } );

test( 'MUST FAIL: a colour role is the shade it points at, over a palette entry of its own name; a role may hold a hex', () => {
	assert.deepEqual( slugColourOf( snapshot, 'primary' ), parseColour( '#F9CF6E' ) );
	assert.deepEqual( slugColourOf( snapshot, 'border' ), parseColour( '#3A2A22' ), 'the role wins over the palette entry of the same name' );
	assert.deepEqual( slugColourOf( snapshot, 'error' ), parseColour( '#DC2626' ) );
	assert.deepEqual( slugColourOf( snapshot, 'mm-cocoa' ), parseColour( '#3A2A22' ), 'a shade slug is itself' );
	assert.equal( slugColourOf( snapshot, 'nothing' ), null );
	assert.deepEqual( slugColourOf( { palette: snapshot.palette }, 'border' ), parseColour( '#ffffff' ), 'a snapshot with no roles reads its palette' );
} );

test( 'MUST FAIL: a button taller than the preset\'s minimum matches it, and keeps its own height', () => {
	const m = match();
	assert.equal( m?.variant, 'primary' );
	assert.ok( ! m.props.includes( 'min-height' ), 'the preset\'s minimum is not what gives the button its 60px' );
	assert.ok( m.props.includes( 'background-color' ) && m.props.includes( 'padding-left' ) );
} );

test( 'a button whose own minimum equals the preset\'s is given it', () => {
	assert.ok( match( { 'min-height': '48px', height: '48px' } ).props.includes( 'min-height' ) );
} );

test( 'MUST FAIL: a minimum equal at one width and only reached at the others is not given', () => {
	assert.ok( ! match( { 'min-height': '48px', height: '48px' }, { only: [ 375 ] } ).props.includes( 'min-height' ) );
} );

test( 'MUST FAIL: a button shorter than the preset\'s minimum, or of unread height, does not match', () => {
	assert.equal( match( { height: '40px' } ), null );
	assert.equal( match( { height: undefined } ), null );
	assert.match( misses( { height: '40px' } ).primary.join(), /min-height/ );
	assert.deepEqual( misses(), {}, 'a reached minimum is no miss' );
} );

test( 'only the minimum height is loosened: a wider padding than the preset\'s is still a difference', () => {
	assert.equal( match( { 'padding-left': '40px' } ), null );
} );

test( 'MUST FAIL: a key the block leaves to the button\'s own settings neither blocks the match nor is given by it', () => {
	const m = match( { 'padding-left': '40px' }, { omits: [ 'padding', 'font-size', 'min-height' ] } );
	assert.equal( m?.variant, 'primary' );
	assert.deepEqual( m.props.sort(), [ 'background-color', 'border-top-color' ] );
	assert.deepEqual( misses( { 'padding-left': '40px' }, [ 'padding' ] ), {} );
} );

test( 'the account block declares the three roles its sign-in and register buttons keep', () => {
	for ( const prefix of [ 'loginButton', 'registerButton' ] ) {
		assert.deepEqual( declaredButtons( 'sgs/account' ).find( ( b ) => prefix === b.prefix ).presetOmits, [ 'padding', 'font-size', 'min-height' ] );
	}
	assert.equal( declaredButtons( 'sgs/account' ).find( ( b ) => 'emptyState' === b.prefix ).presetOmits, undefined );
} );

test( 'MUST FAIL: a preset presses where it, or the site\'s default preset, holds an active look', () => {
	assert.equal( presetPresses( { primary: { 'active-transform': 'x' } }, 'primary' ), true );
	assert.equal( presetPresses( { primary: {}, default: { 'active-shadow': 'x' } }, 'primary' ), true );
	assert.equal( presetPresses( { primary: { 'hover-transform': 'x' }, secondary: { 'active-shadow': 'x' } }, 'primary' ), false );
} );
