// The discovered record keeps each slot's own read (card R037): discovered[attr][prop].values[value][slot] = { width: read }, and every
// reader goes through lib/discovered-reads.mjs, which still answers a record written before the change (values[value] = { width: read }).
import test from 'node:test';
import assert from 'node:assert/strict';
import { discoverEffects } from '../lib/calibrate.mjs';
import { foldReadings } from '../tools/site-look-bridge.mjs';
import { readAt, readAny, hasValue, valueNames, readsAt, withoutValues, isLegacyRead } from '../lib/discovered-reads.mjs';
import { resolveDiscovered, discoveredEffects } from '../lib/resolve.mjs';
import { discoveredWrite } from '../lib/css-equivalence/effect.mjs';
import { heldPainters } from '../lib/equal-context.mjs';
import { mayAnswer } from '../lib/discovered-layout.mjs';
import { rawAccesses, selfTest } from '../tools/check-discovered-reads.mjs';

const ITEM1 = '.l > .i:nth-of-type(1)';
const ITEM2 = '.l > .i:nth-of-type(2)';
const def = { 375: { '': { 'max-width': 'calc(5 * 150px)' }, [ ITEM1 ]: { 'max-width': '150px' }, [ ITEM2 ]: { 'max-width': '150px' } }, 1440: { '': { 'max-width': 'calc(5 * 150px)' }, [ ITEM1 ]: { 'max-width': '150px' }, [ ITEM2 ]: { 'max-width': '150px' } } };
const mark = { 375: { '': { 'max-width': 'calc(5 * 150px)' }, [ ITEM1 ]: { 'max-width': 'none' }, [ ITEM2 ]: { 'max-width': '90px' } }, 1440: { '': { 'max-width': 'calc(5 * 150px)' }, [ ITEM1 ]: { 'max-width': 'none' }, [ ITEM2 ]: { 'max-width': '150px' } } };

// The two shapes of one record: what a value read at ITEM1 and ITEM2.
const fresh = { slots: [ ITEM1, ITEM2 ], values: { logos: { [ ITEM1 ]: { 375: 'none', 1440: 'none' }, [ ITEM2 ]: { 375: '90px' } } } };
const legacy = { slots: [ ITEM1, ITEM2 ], values: { logos: { 375: '90px', 1440: 'none' } } };

test( 'MUST FAIL: discoverEffects keeps each slot\'s own read, not the last slot\'s over the others', () => {
	const fx = discoverEffects( def, mark );
	assert.deepEqual( fx[ 'max-width' ].slots, [ ITEM1, ITEM2 ] );
	assert.deepEqual( fx[ 'max-width' ].value, { [ ITEM1 ]: { 375: 'none', 1440: 'none' }, [ ITEM2 ]: { 375: '90px' } } );
} );

test( 'MUST FAIL: foldReadings stores values[value][slot], and a second value is kept beside the first', () => {
	const got = foldReadings( { discover: [ { discover: { attr: 'brandDisplay', value: 'logos' }, def, read: mark }, { discover: { attr: 'brandDisplay', value: 'text' }, def, read: { 375: { '': {}, [ ITEM1 ]: { 'max-width': '10px' } } } } ] } );
	const e = got.discovered.brandDisplay[ 'max-width' ];
	assert.deepEqual( e.values.logos[ ITEM2 ], { 375: '90px' } );
	assert.deepEqual( e.values.text, { [ ITEM1 ]: { 375: '10px' } } );
} );

test( 'readAt gives the slot\'s own read; a slot no read was taken at has none; the root is not an item', () => {
	assert.deepEqual( readAt( fresh, 'logos', ITEM2 ), { 375: '90px' } );
	assert.equal( readAt( fresh, 'logos', '' ), undefined );
	assert.equal( readAt( fresh, 'nope', ITEM1 ), undefined );
	const loose = ( p ) => String( p ).replace( /:nth-of-type\(\d+\)/g, '' );
	// both items share one loose path: each answers with its own read, and only an item the record does not hold takes the first of the shape
	assert.deepEqual( readAt( fresh, 'logos', ITEM2, loose ), fresh.values.logos[ ITEM2 ] );
	assert.deepEqual( readAt( fresh, 'logos', ITEM2.replace( 'nth-of-type(2)', 'nth-of-type(9)' ), loose ), fresh.values.logos[ ITEM1 ] );
} );

test( 'an old record (one read per value) is read as every slot\'s own, so a site look not yet rebuilt still answers', () => {
	assert.equal( isLegacyRead( legacy.values.logos ), true );
	assert.equal( isLegacyRead( fresh.values.logos ), false );
	assert.deepEqual( readAt( legacy, 'logos', ITEM1 ), { 375: '90px', 1440: 'none' } );
	assert.deepEqual( readAt( legacy, 'logos', ITEM2 ), { 375: '90px', 1440: 'none' } );
	assert.deepEqual( readAny( legacy, 'logos' ), { 375: '90px', 1440: 'none' } );
} );

test( 'readAny merges the slots\' reads, the first slot to read a width keeping it', () => {
	assert.deepEqual( readAny( fresh, 'logos' ), { 375: 'none', 1440: 'none' } );
	assert.equal( readAny( fresh, 'nope' ), undefined );
} );

test( 'valueNames, hasValue, readsAt and withoutValues see through either shape', () => {
	for ( const e of [ fresh, legacy ] ) {
		assert.deepEqual( valueNames( e ), [ 'logos' ] );
		assert.equal( hasValue( e, 'logos' ), true );
		assert.equal( hasValue( e, 'x' ), false );
		assert.deepEqual( readsAt( e, ITEM1 ).map( ( [ v ] ) => v ), [ 'logos' ] );
		assert.deepEqual( valueNames( withoutValues( e, [ 'logos' ] ) ), [] );
	}
	assert.deepEqual( readsAt( fresh, '' ), [] );
} );

// resolveDiscovered: a row at ITEM2 reading 90px at 375 is answered by the value that read 90px there, and a row at ITEM1 reading 90px is not.
const cal = ( rec ) => ( { discovered: { brandDisplay: { 'max-width': { slots: [ ITEM1, ITEM2 ], values: { logos: rec, stacked: { [ ITEM1 ]: { 375: '30px' }, [ ITEM2 ]: { 375: '30px' } } } } } }, elements: {}, settings: {} } );
test( 'MUST FAIL: resolveDiscovered judges a row against the read of its own slot', () => {
	const at = ( slot, v ) => resolveDiscovered( { slot, prop: 'max-width', perWidth: { 375: v } }, cal( fresh.values.logos ) );
	assert.deepEqual( at( ITEM2, '90px' )?.writes?.[ 0 ], { attr: 'brandDisplay', value: 'logos', merge: 'replace' } );
	assert.equal( at( ITEM1, '90px' ), null );
	assert.deepEqual( at( ITEM1, 'none' )?.writes?.[ 0 ]?.value, 'logos' );
} );

test( 'resolveDiscovered answers an old record the way it did: the one read stands for every slot', () => {
	const r = resolveDiscovered( { slot: ITEM1, prop: 'max-width', perWidth: { 375: '90px' } }, cal( legacy.values.logos ) );
	assert.equal( r?.writes?.[ 0 ]?.value, 'logos' );
} );

test( 'discoveredEffects names the properties a value changed at the slot, with the slot\'s read', () => {
	assert.deepEqual( discoveredEffects( cal( fresh.values.logos ), 'brandDisplay', 'logos', ITEM2 ), { 'max-width': { 375: '90px' } } );
	assert.deepEqual( discoveredEffects( cal( legacy.values.logos ), 'brandDisplay', 'logos', ITEM2 ), { 'max-width': { 375: '90px', 1440: 'none' } } );
} );

test( 'discoveredWrite (the equivalence engine) reads the slot\'s own record too', () => {
	const c = cal( fresh.values.logos );
	assert.equal( discoveredWrite( c, { slot: ITEM2, prop: 'max-width', perWidth: { 375: '90px' } } )?.value, 'logos' );
	assert.equal( discoveredWrite( c, { slot: ITEM1, prop: 'max-width', perWidth: { 375: '90px' } } ), null );
} );

test( 'heldPainters reads the node\'s slot in either shape', () => {
	const schema = { brandDisplay: { default: 'text' } };
	const calOf = ( e ) => ( { discovered: { brandDisplay: { 'max-width': e } } } );
	assert.equal( heldPainters( calOf( fresh ), schema, { brandDisplay: 'logos' }, ITEM2, 'max-width', 375, '150px' ).length, 1 );
	assert.equal( heldPainters( calOf( legacy ), schema, { brandDisplay: 'logos' }, ITEM2, 'max-width', 375, '150px' ).length, 1 );
	// an old record's one read is no read for a slot the value was never discovered at
	assert.deepEqual( heldPainters( calOf( legacy ), schema, { brandDisplay: 'logos' }, '', 'max-width', 375, '150px' ), [] );
} );

test( 'mayAnswer sees a layout effect recorded in either shape', () => {
	for ( const rec of [ { [ ITEM1 ]: { 375: 'grid' } }, { 375: 'grid' } ] ) {
		assert.equal( mayAnswer( { display: { slots: [ ITEM1 ], values: { cards: rec } } }, 'cards', 'border-width' ), false );
		assert.equal( mayAnswer( { display: { slots: [ ITEM1 ], values: { cards: rec } } }, 'other', 'border-width' ), true );
	}
} );

test( 'the detector flags a raw read of a discovered entry\'s values and leaves the helpers\' callers alone', () => {
	assert.deepEqual( selfTest().ok, true );
	assert.equal( rawAccesses( 'const d = cal.discovered[ a ];\nconst r = d.values[ v ];\n' ).length, 1 );
	assert.equal( rawAccesses( 'const d = cal.discovered[ a ];\nconst r = readAt( d, v, s );\n' ).length, 0 );
} );

// The same answers in both shapes: the scenarios of tests/discovered-paint-layout.test.mjs and tests/discovered-held-sibling.test.mjs, each
// asked of the old record and of the same record with every slot holding its own copy of the read.
import { consult } from '../lib/css-equivalence/index.mjs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { openDb } from '../lib/db.mjs';

const perSlot = ( calibration ) => ( { ...calibration, discovered: Object.fromEntries( Object.entries( calibration.discovered ).map( ( [ attr, props ] ) => [ attr, Object.fromEntries( Object.entries( props ).map( ( [ p, e ] ) => [ p, { ...e, values: Object.fromEntries( Object.entries( e.values ).map( ( [ v, rec ] ) => [ v, Object.fromEntries( e.slots.map( ( s ) => [ s, rec ] ) ) ] ) ) } ] ) ) ] ) ) } );
const THREE = [ 375, 768, 1440 ];
const every = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) );
const PILL = '.o > .p';
const pills = {
	elements: { [ PILL ]: every( { 'border-top-color': 'rgba(0, 0, 0, 0)', display: 'flex' } ), '.o': every( { display: 'flex' } ) },
	discovered: { pillStyle: {
		'border-top-color': { slots: [ PILL ], values: { tile: every( 'rgb(58, 42, 34)' ), filled: every( 'rgb(1, 2, 3)' ) } },
		'min-height': { slots: [ PILL ], values: { tile: every( '44px' ) } },
		display: { slots: [ '.o' ], values: { tile: every( 'grid' ) } },
	} },
};
test( 'a layout-mode value is refused a paint row, and a plain value answers it, in either shape', () => {
	for ( const c of [ pills, perSlot( pills ) ] ) {
		const row = ( prop, value ) => resolveDiscovered( { slot: PILL, prop, perWidth: every( value ), siblings: {} }, c );
		assert.equal( row( 'border-top-color', 'rgb(58, 42, 34)' ), null );
		assert.equal( row( 'min-height', '44px' ), null );
		assert.deepEqual( row( 'border-top-color', 'rgb(1, 2, 3)' ).writes, [ { attr: 'pillStyle', value: 'filled', merge: 'replace' } ] );
		assert.equal( resolveDiscovered( { slot: '.o', prop: 'display', perWidth: every( 'grid' ), siblings: {} }, c ).writes[ 0 ].value, 'tile' );
		assert.equal( discoveredWrite( c, { slot: PILL, prop: 'border-top-color', perWidth: every( 'rgb(58, 42, 34)' ) } ), null );
		assert.equal( discoveredWrite( c, { slot: PILL, prop: 'border-top-color', perWidth: every( 'rgb(1, 2, 3)' ) } ).value, 'filled' );
	}
} );

const PART = '.sgs-mega-panel__content';
const sibling = ( held ) => ( {
	elements: { [ PART ]: every( { display: 'flex', 'flex-wrap': 'wrap', 'row-gap': '8px', color: 'rgb(0, 0, 0)' } ) },
	settings: held ? { wrapMode: { slot: PART, slots: [ PART ], property: 'flex-wrap', enumReads: { nowrap: { 'flex-wrap': every( 'nowrap' ), 'row-gap': every( '0px' ) } } } } : {},
	discovered: { style: {
		color: { slots: [ PART ], values: { a: every( 'rgb(200, 0, 0)' ) } },
		'flex-wrap': { slots: [ PART ], values: { a: every( 'wrap' ) } },
		'row-gap': { slots: [ PART ], values: { a: every( '8px' ) } },
	} },
} );
const mode = ( held ) => ( {
	elements: { [ PART ]: every( { display: 'flex', 'flex-direction': 'row', 'justify-content': 'normal' } ) },
	settings: held ? { direction: { slot: PART, slots: [ PART ], property: 'flex-direction', enumReads: { row: { 'flex-direction': every( 'row' ) } } } } : {},
	discovered: { style: {
		'justify-content': { slots: [ PART ], values: { b: every( 'center' ) } },
		'flex-direction': { slots: [ PART ], values: { b: every( 'column' ) } },
	} },
} );
test( 'a property another setting writes on the part is no evidence against a value, in either shape, through the equivalence path and the resolver', () => {
	const db = openDb();
	const siblings = { display: every( 'flex' ), 'flex-wrap': every( 'nowrap' ), 'row-gap': every( '0px' ) };
	for ( const wrap of [ ( c ) => c, perSlot ] ) {
		for ( const held of [ true, false ] ) {
			const r = consult( { slot: PART, prop: 'color', perWidth: every( 'rgb(200, 0, 0)' ), siblings, parent: null }, { calibration: wrap( sibling( held ) ), db } );
			assert.equal( 'write' === r.verdict, held, `held ${ held }: ${ r.detail }` );
			const m = consult( { slot: PART, prop: 'justify-content', perWidth: every( 'center' ), siblings: { display: every( 'flex' ), 'flex-direction': every( 'row' ) }, parent: null }, { calibration: wrap( mode( held ) ), db } );
			assert.equal( 'write' === m.verdict, held, `mode, held ${ held }` );
		}
		const res = resolveProperty( { node: { attributes: {} }, block: 'sgs/mega-panel', prop: 'color', draft: every( 'rgb(200, 0, 0)' ), baseline: () => 'rgb(0, 0, 0)', slots: [ PART ], calibration: wrap( sibling( true ) ), db, snapshot: null, log: [], fontPx: {}, siblings, initials: {} } );
		assert.deepEqual( ( res.writes || [] ).map( ( w ) => `${ w.attr }=${ w.value }` ), [ 'style=a' ] );
	}
} );

test( 'a per-device (tier object) discovered setting is answered from the slot\'s own read', () => {
	const tier = ( fresh ) => ( { discovered: { swipe: { 'scroll-snap-type': { tier: 'tier_object', slots: [ ITEM1 ], values: fresh ? { on: { [ ITEM1 ]: { 1440: 'x mandatory' } }, tab: { [ ITEM1 ]: { 768: 'x mandatory' } } } : { on: { 1440: 'x mandatory' }, tab: { 768: 'x mandatory' } } } } } } );
	for ( const fresh of [ false, true ] ) {
		const r = resolveDiscovered( { slot: ITEM1, prop: 'scroll-snap-type', perWidth: { 1440: 'x mandatory' }, siblings: {} }, tier( fresh ) );
		assert.deepEqual( r?.writes?.[ 0 ]?.value, { desktop: 'on' }, `fresh ${ fresh }` );
	}
} );
