// The rows of a footer link list the draft lays out in one column with their heading (lib/fill-list-gap.mjs): both shops' footer
// links touched each other in the clone, since the column's 10px (Eye Care) and 2px (Mama's) gap was read by nothing.
// Run: node --test tests/fill-list-gap.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validate } from '../lib/ledger.mjs';
import { judgeDivergence } from '../../parity/lib/divergences.mjs';
import { listGapWrites, onFirstItem } from '../lib/fill-list-gap.mjs';

const W = [ 1440, 768, 375 ];
const ITEM = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(1) > .sgs-icon-list__text > .sgs-icon-list__item-link';
const column = ( gap ) => ( { display: 'flex', 'flex-direction': 'column', 'row-gap': gap } );
const run = ( { box = () => column( '10px' ), place = '0.1.2', first = 'A', items = 3, status = 'written', entries = [] } = {} ) => {
	const asked = [];
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'c' }, { name: 'sgs/icon-list', attributes: { items: Array.from( { length: items }, () => ( { text: 'x' } ) ) }, ref: 'l' } ];
	const nodes = [ { index: 0, name: 'sgs/container', parent: null, targets: [ { id: '0:', slot: '', finder: { tpl: 'C' } } ] }, { index: 1, name: 'sgs/icon-list', parent: 0, targets: [ { id: '1:', slot: '', finder: { tpl: 'A' } }, { id: '1:a', slot: ITEM, finder: { tpl: first } } ] } ];
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:': { el: '0.1', styles: box( w ) }, '1:': { el: place, styles: { display: 'block' } } } ] ) ) };
	const resolver = ( { prop, draft } ) => {
		asked.push( { prop, draft } );
		return { status, gap: 'no-setting', writes: 'written' === status ? [ { attr: 'gap', value: { desktop: draft[ 1440 ] }, merge: 'deep' } ] : [], included: draft };
	};
	return { ...listGapWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, db: null, calFor: () => null, resolver, scope: 'footer', entries, date: '2026-12-19' } ), asked, list: flat[ 1 ].attributes };
};

test( 'the list takes the row gap of the column its links and their heading sit in, per device', () => {
	const r = run( { box: ( w ) => column( 375 === w ? '6px' : '10px' ) } );
	assert.deepEqual( r.asked, [ { prop: 'row-gap', draft: { 375: '6px', 768: '10px', 1440: '10px' } } ] );
	assert.deepEqual( r.list.gap, { desktop: '10px' } );
	assert.equal( r.writes[ 0 ].how, 'list-gap' );
	assert.equal( run( { box: () => ( { display: 'grid', 'row-gap': '10px' } ) } ).writes.length, 1 );
} );

test( 'a list with an element of its own, one row, a row of links, no gap or a box further up writes nothing', () => {
	for ( const over of [ { first: 'B' }, { items: 1 }, { box: () => ( { ...column( '10px' ), 'flex-direction': 'row' } ) }, { box: () => ( { display: 'block', 'row-gap': '10px' } ) }, { box: () => column( 'normal' ) }, { place: '0.1.2.0' }, { place: '0.11.2' }, { place: '0.11' } ] ) {
		assert.deepEqual( run( over ).writes, [], JSON.stringify( over ) );
	}
} );

test( 'a gap no setting holds is noted, not lost', () => {
	const r = run( { status: 'gap' } );
	assert.equal( r.writes.length, 0 );
	assert.match( r.notes[ 0 ], /10px gap between its rows has no setting/ );
} );

test( 'a list standing on its first item, and Fill runs the step before the band that is not confirmed', () => {
	const t = ( slot, tpl ) => ( { id: slot, slot, finder: { tpl } } );
	assert.equal( onFirstItem( { targets: [ t( '', 'A' ), t( ITEM, 'A' ) ] } ), true );
	assert.equal( onFirstItem( { targets: [ t( '', 'A' ), t( '.sgs-icon-list__heading', 'A' ) ] } ), false );
	assert.equal( onFirstItem( { targets: [ t( ITEM, 'A' ) ] } ), false );
	const fill = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( fill, /result\.writes\.push\( \.\.\.listGaps\.writes \)/ );
	assert.match( fill, /EMPTY_SLOT, PASS_LIST_GAP, PASS_RESIDUAL/ );
} );

test( 'MUST FAIL: Solve and the walker leave the gap alone, where they read the first link, whose own gap is none', () => {
	const judge = ( ledger, width, live, path = '' ) => judgeDivergence( ledger, { state: 'base', width }, { ref: 'l', path, key: 'row-gap', draft: '0px', live }, 1 );
	const one = run().ledger;
	assert.equal( validate( one ), true );
	assert.deepEqual( one.map( ( e ) => [ e.property, e.expected.value, e.widths ] ), [ [ 'row-gap', '10px', undefined ], [ 'gap', '10px', undefined ] ] );
	assert.ok( judge( one, 1920, '10px' ) );
	assert.equal( judge( one, 1440, '0px' ), null, 'a lost gap is still a fault' );
	assert.equal( judge( one, 1440, '10px', ' > li' ), null, 'an element inside the list keeps its own comparison' );
	assert.deepEqual( run( { entries: one } ).ledger, [], 'a second run adds nothing' );
	const two = run( { box: ( w ) => column( 375 === w ? '6px' : '10px' ) } ).ledger;
	assert.equal( validate( two ), true );
	assert.ok( judge( two, 375, '6px' ) && judge( two, 768, '10px' ) && judge( two, 1920, '10px' ) );
	assert.equal( judge( two, 375, '10px' ), null );
	assert.deepEqual( run( { place: '0.11' } ).ledger, [], 'no gap written, nothing to hold' );
	const fill = fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' );
	assert.match( fill, /addEntries\( ledgerFile, listGaps\.ledger \)/ );
} );
