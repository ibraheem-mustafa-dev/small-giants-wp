// The residual writer on a block part that holds more content than the draft element it is paired with (a header's logo and
// step name grouped in one draft box, beside a close button; a review's stars and date in one box, its words beside it).
// Sharing space out or wrapping would move the extra parts, so neither is written. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/card', title: 'Card', category: 'sgs', type: 'dynamic' } ], block_attributes: ext( 'sgs/card' ) } ) );

const W = [ 375, 768, 1440 ];
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const HEAD = '.c__head';

// `parts`: [ child class, draft place, x, y ]; the part itself sits at place 1.0.
function css( parts, rows, direction = 'row' ) {
	const flat = [ { name: 'sgs/card', attributes: {}, ref: 'n0' } ];
	const slots = [ '', HEAD, ...parts.map( ( p ) => `${ HEAD } > ${ p[ 0 ] }` ) ];
	const targets = slots.map( ( slot ) => ( { id: `0:${ slot }`, index: 0, slot, finder: slot || 'a' } ) );
	const nodes = [ { index: 0, name: 'sgs/card', parent: null, node: flat[ 0 ], children: [], targets } ];
	const style = { display: 'flex', 'flex-direction': direction, position: 'static' };
	const snap = ( el, x, y ) => ( { el, rect: { x, y, w: 40, h: 20 }, inFlow: true, styles: style, layoutDisplay: 'flex' } );
	const read = { '0:': { ...snap( '1', 0, 0 ), rect: { x: 0, y: 0, w: 400, h: 200 } }, [ `0:${ HEAD }` ]: { ...snap( '1.0', 0, 0 ), rect: { x: 0, y: 0, w: 400, h: 200 } } };
	parts.forEach( ( [ child, el, x, y ] ) => ( read[ `0:${ HEAD } > ${ child }` ] = snap( el, x, y ) ) );
	const cal = { settings: {}, elements: Object.fromEntries( slots.map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'flex', 'flex-direction': direction, 'flex-wrap': 'wrap' } ] ) ) ] ) ) };
	const unmapped = rows.map( ( [ slot, property, value ] ) => ( { node: 'n0', block: 'sgs/card', slot, state: null, property, value, reason: `no-setting: no ${ property } setting` } ) );
	residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths: Object.fromEntries( W.map( ( w ) => [ w, read ] ) ), sweep: {} }, db, unmapped, calFor: () => cal, snapshot, scope: 'page', date: '2026-12-25' } );
	return flat[ 0 ].attributes.sgsCustomCss ?? '';
}

test( 'MUST FAIL: two grouped parts and a third: the last takes the free space, nothing is shared out', () => {
	const out = css( [ [ '.c__logo', '1.0.0.0', 0, 0 ], [ '.c__name', '1.0.0.1', 50, 0 ], [ '.c__close', '1.0.1', 360, 0 ] ], [ [ HEAD, 'justify-content', 'space-between' ] ] );
	assert.doesNotMatch( out, /space-between/ );
	assert.equal( out, '& .c__head > .c__close { margin-inline-start: auto; }' );
} );

test( 'MUST FAIL: a part holding a row the draft groups, and its words beside it, is not set to one line', () => {
	const out = css( [ [ '.c__stars', '1.0.0', 0, 0 ], [ '.c__date', '1.0.1', 80, 0 ], [ '.c__text', '1.1', 0, 30 ] ], [ [ HEAD, 'flex-wrap', 'nowrap' ], [ `${ HEAD } > .c__text`, 'flex-shrink', '0' ] ] );
	assert.equal( out, '' );
} );

test( 'MUST FAIL: stacked, the last box takes the space above it', () => {
	const out = css( [ [ '.c__a', '1.0.0.0', 0, 0 ], [ '.c__b', '1.0.0.1', 0, 30 ], [ '.c__c', '1.0.1', 0, 180 ] ], [ [ HEAD, 'justify-content', 'space-between' ] ], 'column' );
	assert.equal( out, '& .c__head > .c__c { margin-block-start: auto; }' );
} );

test( 'negative control: a part holding what the draft element holds shares its space and wraps as the draft does', () => {
	const out = css( [ [ '.c__name', '1.0.0', 0, 0 ], [ '.c__close', '1.0.1', 360, 0 ] ], [ [ HEAD, 'justify-content', 'space-between' ], [ HEAD, 'flex-wrap', 'nowrap' ] ] );
	assert.match( out, /& \.c__head \{[^}]*justify-content: space-between/ );
	assert.match( out, /flex-wrap: nowrap/ );
} );
