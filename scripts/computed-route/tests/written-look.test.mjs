// A look read from the draft's markup goes to the block's settings, and to its Custom CSS only where no setting holds it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadCalibration } from '../lib/cache.mjs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadSnapshot } from '../lib/normalise.mjs';
import { fallbackNote, longhands, putLook, writtenLook } from '../lib/written-look.mjs';

const HERE = import.meta.dirname;
const CLIENT = 'mamas-munches-redesign';
const ctx = {
	db: openDb(),
	snapshot: loadSnapshot( path.join( HERE, '..', '..', '..', 'sites', CLIENT, 'theme-snapshot.json' ) ),
	calibration: ( block ) => loadCalibration( path.join( HERE, 'fixtures', 'records' ), block, CLIENT ),
};
const element = { attrs: { style: 'height:60px;box-shadow:4px 4px 0 #3A2A22', 'style-hover': 'transform:translate(-3px,-3px);box-shadow:7px 7px 0 #3A2A22' } };
const put = ( with_ ) => putLook( { name: 'sgs/button', attributes: {} }, writtenLook( element ), { ctx: with_, label: 'x', why: 'x' } ).attributes;

test( 'MUST FAIL: a written look is the block\'s settings, and only the rest is Custom CSS', () => {
	const a = put( ctx );
	assert.equal( a.boxShadow, '4px 4px 0 #3A2A22' );
	assert.equal( a.boxShadowHover, '7px 7px 0 #3A2A22' );
	assert.equal( a.sgsCustomCss, '&{height:60px} &:hover{transform:translate(-3px,-3px)}' );
} );

test( 'negative control: with no look context every declaration stays Custom CSS', () => {
	const a = put( null );
	assert.equal( a.boxShadow, undefined );
	assert.match( a.sgsCustomCss, /box-shadow:4px 4px 0 #3A2A22/ );
} );

test( 'a shorthand is asked side by side, and a border states all four sides', () => {
	assert.deepEqual( longhands( 'padding', '0 30px' ).map( ( [ , v ] ) => v ), [ '0px', '30px', '0px', '30px' ] );
	assert.equal( longhands( 'border', '0' ).length, 4 );
	assert.equal( longhands( 'border', '2px solid rgb(1, 2, 3)' ).length, 12 );
	assert.equal( longhands( 'background', 'url(a.png) center' ), null );
	assert.deepEqual( longhands( 'align-items', 'flex-start' ), [ [ 'align-items', 'start' ] ] );
} );

test( 'MUST FAIL: a hover move in pixels is the motion panel\'s, not Custom CSS', () => {
	const a = put( { ...ctx, motion: motionDb( ctx.db ) } );
	assert.deepEqual( a.sgsMotion.elements.root.hover.state.values, { translateX: -3, translateY: -3 } );
	assert.equal( a.sgsCustomCss, '&{height:60px}' );
} );

test( 'a look that could not be asked for as settings says so', () => {
	assert.match( fallbackNote( null ), /no theme snapshot/ );
	assert.equal( fallbackNote( { unrecorded: new Set() } ), null );
	assert.match( fallbackNote( { unrecorded: new Set( [ 'sgs/button' ] ) } ), /sgs\/button has no default record/ );
} );

test( 'MUST FAIL: a button the draft states no hover look for holds still', () => {
	const a = putLook( { name: 'sgs/button', attributes: {} }, writtenLook( { attrs: { style: 'background:#141414;height:44px' } } ), { ctx, label: 'x', why: 'x' } ).attributes;
	assert.equal( a.builtInHoverLift, false );
	assert.equal( a.colourBackgroundHover, a.colourBackground );
} );

test( 'MUST FAIL: a hover that states only a colour, or a movement of its own, never adds the button style\'s lift', () => {
	const colour = putLook( { name: 'sgs/button', attributes: {} }, writtenLook( { attrs: { style: 'background:#141414;color:#fff', 'style-hover': 'background:#990099' } } ), { ctx, label: 'x', why: 'x' } ).attributes;
	assert.equal( colour.builtInHoverLift, false );
	assert.equal( colour.colourBackgroundHover, '#990099' );
	assert.equal( colour.colourTextHover, colour.colourText );
	const moved = put( { ...ctx, motion: motionDb( ctx.db ) } );
	assert.equal( moved.builtInHoverLift, false );
	assert.deepEqual( moved.sgsMotion.elements.root.hover.state.values, { translateX: -3, translateY: -3 } );
} );

test( 'MUST FAIL: a hover the style sheets state is the block\'s hover look, and what they do not state holds still', () => {
	const blue = { color: { 375: 'rgb(0, 0, 170)', 768: 'rgb(0, 0, 170)', 1440: 'rgb(0, 0, 170)' } };
	const button = ( attrs, hover ) => putLook( { name: 'sgs/button', attributes: {} }, writtenLook( { attrs }, undefined, {}, hover ), { ctx, label: 'x', why: 'x' } ).attributes;
	const a = button( { style: 'background:#141414;color:#fff' }, blue );
	assert.equal( a.colourTextHover, '#0000AA' );
	assert.equal( a.colourBackgroundHover, a.colourBackground );
	assert.equal( a.builtInHoverLift, false );
	assert.equal( button( { style: 'height:44px', 'style-hover': 'color:#990099' }, blue ).colourTextHover, '#990099', 'the element\'s own hover stands over the sheet\'s' );
} );
