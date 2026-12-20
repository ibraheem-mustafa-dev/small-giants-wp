// A radius setting the media atoms generate (`_generated: "media-atoms"` in block.json: the hero's splitRadius, the media block's
// radius) is read per device as a corner object: plugins/sgs-blocks/includes/media/atoms/shape.php::sgs_media_atom_shape_emit
// takes `sgs_media_own( ..., 'Radius', device )` and prints a corner only for a key of that array, so a plain length per device
// (`{ desktop: '22px' }`) prints no rule. lib/resolve.mjs::radiusWrite writes it as corners per device. A radius with no media
// contract and no box family (the burger's, which holds one length per device) keeps its plain length.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve, blockSchema } from '../lib/resolve.mjs';
import { cornersOf } from '../lib/setting-record.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const cal = ( settings ) => ( { settings } );
const SLOT = '.sgs-hero__media > .sgs-media-el';
const CORNERS = ( v ) => ( { topLeft: v, topRight: v, bottomRight: v, bottomLeft: v } );

test( 'MUST FAIL: the hero\'s split radius is written as corners per device, not a length per device', () => {
	assert.equal( blockSchema( 'sgs/hero' ).splitRadius._generated, 'media-atoms', 'the block names the contract that reads the value' );
	const r = resolve( { block: 'sgs/hero', slot: SLOT, prop: 'border-radius', perWidth: { 1440: '22px' } },
		{ db, snapshot, calibration: cal( { splitRadius: { slot: SLOT, slots: [ SLOT ], property: 'border-radius', forms: [] } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'splitRadius', value: { desktop: CORNERS( '22px' ) }, merge: 'deep' } ], JSON.stringify( r ) );
} );

test( 'the media block\'s radius takes the same shape, per device', () => {
	const r = resolve( { block: 'sgs/media', slot: '.sgs-media-el', prop: 'border-radius', perWidth: { 375: '4px', 1440: '8px' } },
		{ db, snapshot, calibration: cal( { radius: { slot: '.sgs-media-el', slots: [ '.sgs-media-el' ], property: 'border-radius', forms: [] } } ) } );
	assert.deepEqual( r.writes?.[ 0 ]?.value, { mobile: CORNERS( '4px' ), desktop: CORNERS( '8px' ) }, JSON.stringify( r ) );
} );

test( 'negative control: a per-device radius no media atom reads keeps its plain length', () => {
	assert.equal( blockSchema( 'sgs/nav-bar-menu' ).burgerBorderRadius._generated, undefined );
	const r = resolve( { block: 'sgs/nav-bar-menu', slot: '.sgs-nav-bar-menu__burger', prop: 'border-radius', perWidth: { 1440: '12px' } },
		{ db, snapshot, calibration: cal( { burgerBorderRadius: { slot: '.sgs-nav-bar-menu__burger', slots: [ '.sgs-nav-bar-menu__burger' ], property: 'border-radius', forms: [] } } ) } );
	assert.deepEqual( r.writes?.[ 0 ]?.value, { desktop: '12px' }, JSON.stringify( r ) );
} );

// The timeline's cardBorderRadius defaults to an empty object but is one corner object per device (card-panel-controls.js writes
// { desktop, tablet, mobile }), and the framework DB records it as a tier object: Fill writes each width's radius to its own tier.
test( 'MUST FAIL: a tier-object radius with an empty default takes the draft\'s radius per device (the timeline card: 24px at 375 and 768, 30px at 1440)', () => {
	assert.deepEqual( blockSchema( 'sgs/timeline' ).cardBorderRadius.default, {}, 'the block names no tier in its default' );
	const slot = '.sgs-timeline__card';
	const r = resolve( { block: 'sgs/timeline', slot, prop: 'border-radius', perWidth: { 375: '24px', 768: '24px', 1440: '30px' } },
		{ db, snapshot, calibration: cal( { cardBorderRadius: { slot, slots: [ slot ], property: 'border-radius', forms: [] } } ) } );
	assert.deepEqual( r.writes, [ { attr: 'cardBorderRadius', value: { mobile: CORNERS( '24px' ), tablet: CORNERS( '24px' ), desktop: CORNERS( '30px' ) }, merge: 'deep' } ], JSON.stringify( r ) );
} );

// The setting record says which shapes a radius painted in (`corners`: flat, device, text; lib/setting-record.mjs::cornersOf), so a
// per-device radius with no box family takes the draft's four corners where one length cannot say them.
const DIFFER = { 'border-top-left-radius': '20px', 'border-top-right-radius': '20px', 'border-bottom-right-radius': '4px', 'border-bottom-left-radius': '4px' };
const burger = ( corners, prop = 'border-radius', siblings = {} ) => {
	const slot = '.sgs-nav-bar-menu__burger';
	const set = { slot, slots: [ slot ], property: 'border-radius', forms: [], ...( corners ? { corners } : {} ) };
	return resolve( { block: 'sgs/nav-bar-menu', slot, prop, perWidth: { 1440: 'border-radius' === prop ? '12px' : siblings[ prop ] }, siblings: Object.fromEntries( Object.entries( siblings ).map( ( [ k, v ] ) => [ k, { 1440: v } ] ) ) },
		{ db, snapshot, calibration: cal( { burgerBorderRadius: set } ) } );
};

test( 'MUST FAIL: four different corners go to a per-device radius the record painted corners with, and are refused without that proof', () => {
	const got = burger( [ 'flat', 'device', 'text' ], 'border-top-left-radius', DIFFER );
	assert.deepEqual( got.writes?.[ 0 ]?.value, { desktop: { topLeft: '20px', topRight: '20px', bottomRight: '4px', bottomLeft: '4px' } }, JSON.stringify( got ) );
	assert.equal( burger( null, 'border-top-left-radius', DIFFER ).gap, 'shape', 'negative control: nothing proves the setting holds corners' );
	assert.equal( burger( [ 'flat' ], 'border-top-left-radius', DIFFER ).gap, 'shape', 'negative control: one set of corners for every device is no per-device proof' );
} );

test( 'MUST FAIL: one radius stays one length where the setting also painted with a length, and is written as corners where it painted with corners only', () => {
	assert.deepEqual( burger( [ 'device', 'text' ] ).writes?.[ 0 ]?.value, { desktop: '12px' } );
	assert.deepEqual( burger( [ 'device' ] ).writes?.[ 0 ]?.value, { desktop: CORNERS( '12px' ) } );
} );

test( 'cornersOf names the shapes a radius painted in, and nothing for a setting that painted no corners', () => {
	const of = ( ...v ) => cornersOf( [ { setting_values: JSON.stringify( v ) } ] );
	assert.deepEqual( of( CORNERS( '4px' ) ), [ 'flat' ] );
	assert.deepEqual( of( { desktop: CORNERS( '4px' ) }, { desktop: '37px', mobile: '7px' } ), [ 'device', 'text' ] );
	assert.deepEqual( of( { desktop: '37px' }, '4px' ), [] );
	assert.deepEqual( of( { desktop: { topLeft: '4px' } } ), [], 'one corner alone is no set' );
} );
