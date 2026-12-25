// IN-022 (R056): only today's hours row is gold and bold. The draft's one row that looks different from the usual rows is today's, and
// its colour, weight and ground are the opening-hours block's own today settings (hoursTodayColour, hoursTodayWeight,
// hoursTodayBackground), written at the block where they differ from the usual row, so the block root and the usual rows keep the
// usual look. Real rows: Indus footer hours (Root/677#0 gold 216,202,80 and bold 700, the rest 220,228,234 and 400). Run:
// node tools/run-tests.mjs tests/fix-IN-022.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodes } from './skeleton-offline-helper.mjs';
import { hoursTodayLook } from '../lib/skeleton-hours-layout.mjs';

const indus = ( mutate = ( inv ) => inv ) => propose( mutate( fixture( 'skeleton-hours-rows', 'indus-footer-hours.inventory.json' ) ), { client: 'indus', surface: 'footer', kind: 'footer' } );
const hours = ( r ) => nodes( r.skeleton ).find( ( n ) => 'sgs/business-info' === n.name && 'hours' === n.attributes?.displayType );
const TODAY = [ 'hoursTodayColour', 'hoursTodayWeight', 'hoursTodayBackground' ];
const setInline = ( inv, key, decl ) => { const e = inv.elements.find( ( x ) => x.key === key ); e.attrs.style = `${ e.attrs.style } ${ decl }`; return inv; };

test( 'IN-022: Indus footer hours: today\'s gold and bold are the block\'s today colour and weight, and the block root keeps the usual look', () => {
	const r = indus();
	const a = hours( r ).decided;
	assert.equal( a.hoursTodayColour, '#D8CA50' );
	assert.equal( a.hoursTodayWeight, '700' );
	assert.equal( a.hoursTodayBackground, undefined, 'today\'s row paints no ground, so none is written' );
	assert.notEqual( hours( r ).draftRef.tpl, 'Root/677#0', 'the block root is read at a usual row, never today\'s' );
	assert.deepEqual( r.problems, [] );
} );

test( 'IN-022: a today ground that paints is the block\'s today background; rows that all look alike write no today setting', () => {
	const r = indus( ( inv ) => setInline( inv, 'Root/677#0', 'background-color: rgb(19, 87, 155);' ) );
	assert.equal( hours( r ).decided.hoursTodayBackground, '#13579B' );
	const alike = indus( ( inv ) => {
		const at = ( k ) => inv.elements.find( ( e ) => e.key === k );
		const cells = ( k ) => inv.elements.filter( ( e ) => e.parentKey === k );
		[ at( 'Root/677#0' ), ...cells( 'Root/677#0' ) ].forEach( ( e, i ) => { const src = [ at( 'Root/677#1' ), ...cells( 'Root/677#1' ) ][ i ]; e.attrs = { ...e.attrs, style: src.attrs.style }; e.resolved = JSON.parse( JSON.stringify( src.resolved ) ); } );
		return inv;
	} );
	assert.deepEqual( TODAY.filter( ( k ) => k in ( hours( alike ).decided ?? {} ) ), [] );
} );

test( 'IN-022 negative controls: no today row, one row, a weight the block cannot take and a transparent ground write nothing', () => {
	const row = ( style, weight ) => ( { resolved: { 1440: { 'font-weight': weight } }, attrs: { style } } );
	const usual = row( 'color: rgb(220, 228, 234);', '400' );
	assert.deepEqual( hoursTodayLook( {} ), {} );
	assert.deepEqual( hoursTodayLook( { today: null, usual } ), {} );
	assert.deepEqual( hoursTodayLook( { today: usual, usual } ), {}, 'a row is not its own today row' );
	assert.deepEqual( hoursTodayLook( { today: row( 'color: rgb(220, 228, 234);', '400' ), usual } ), {}, 'the same look is no today look' );
	assert.deepEqual( hoursTodayLook( { today: row( 'color: rgb(220, 228, 234);', '450' ), usual } ), {}, 'a weight the setting does not list is not written' );
	assert.deepEqual( hoursTodayLook( { today: row( 'color: rgb(220, 228, 234); background-color: rgba(0, 0, 0, 0);', '400' ), usual } ), {} );
	assert.deepEqual( hoursTodayLook( { today: row( 'color: rgb(216, 202, 80);', '700' ), usual } ), { hoursTodayColour: '#D8CA50', hoursTodayWeight: '700' } );
} );
