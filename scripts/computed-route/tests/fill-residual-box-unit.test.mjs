// The residual writer on a draft element's box (lib/fill-residual-css.mjs::boxHolder and widthless). Two parts of a block can read one
// draft circle (an accordion's icon holder and the glyph inside it): the holder's width and colour are settings, and a border style left
// on the glyph draws a second ring at the browser's 3px. One part draws the box, and no border style is written where nothing gives the
// part a width. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/ring', title: 'Ring', category: 'sgs', type: 'dynamic' } ], block_attributes: ext( 'sgs/ring' ) } ) );

const W = [ 375, 768, 1440 ];
const HOLD = '.r__icons';
const GLYPH = `${ HOLD } > .r__open`;
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };

function run( { attrs = {}, rows, settings, defaultWidth = '0px' } ) {
	const flat = [ { name: 'sgs/ring', attributes: { ...attrs }, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ HOLD }`, index: 0, slot: HOLD, finder: 'b' }, { id: `0:${ GLYPH }`, index: 0, slot: GLYPH, finder: 'c' } ];
	const nodes = [ { index: 0, name: 'sgs/ring', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = ( s ) => ( { rect: { x: 0, y: 0, w: s, h: s }, styles: { display: 'block' }, layoutDisplay: 'block' } );
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( 80 ), [ `0:${ HOLD }` ]: box( 36 ), [ `0:${ GLYPH }` ]: box( 36 ) } ] ) );
	const cal = {
		settings: settings ?? {
			ringWidth: { slot: HOLD, slots: [ HOLD ], property: 'border-width', state: null, reachedAt: W, effects: [] },
			ground: { slot: HOLD, slots: [ HOLD ], property: 'background-color', state: null, reachedAt: W, effects: [] },
		},
		elements: Object.fromEntries( [ '', HOLD, GLYPH ].map( ( k ) => [ k, Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'border-top-width': defaultWidth } ] ) ) ] ) ),
	};
	const unmapped = rows.map( ( [ slot, property, value ] ) => ( { node: 'n0', block: 'sgs/ring', slot, state: null, property, value, reason: `no-setting: no ${ property } setting` } ) );
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped, calFor: () => cal, snapshot, scope: 'page', date: '2026-12-25' } );
	return { css: flat[ 0 ].attributes.sgsCustomCss, out };
}

const ring = [ [ GLYPH, 'border-top-style', 'solid' ], [ GLYPH, 'border-top-left-radius', '999px' ] ];

test( 'MUST FAIL: a setting draws the ring on the holder, so the glyph gets no style or radius of its own', () => {
	const { css } = run( { attrs: { ringWidth: '2px' }, rows: ring } );
	assert.doesNotMatch( css ?? '', /r__open/ );
	assert.match( css, /& \.r__icons \{[^}]*border-top-left-radius: 999px/ );
} );

test( 'MUST FAIL: a ground held on the holder takes the border with it, style and width together', () => {
	const { css } = run( { attrs: { ground: 'red' }, rows: [ [ GLYPH, 'border-top-style', 'solid' ], [ GLYPH, 'border-top-width', '2px' ] ] } );
	assert.doesNotMatch( css, /r__open/ );
	assert.match( css, /& \.r__icons \{[^}]*border-top-style: solid[^}]*border-top-width: 2px|& \.r__icons \{[^}]*border-top-width: 2px[^}]*border-top-style: solid/ );
} );

test( 'negative control: with no box setting held, the glyph keeps its own border, style and width together', () => {
	const { css } = run( { rows: [ [ GLYPH, 'border-top-style', 'solid' ], [ GLYPH, 'border-top-width', '2px' ] ] } );
	assert.match( css, /r__open \{[^}]*border-top-style: solid/ );
	assert.match( css, /r__open \{[^}]*border-top-width: 2px/ );
} );

test( 'MUST FAIL: a style alone on a part with no width is not written, and is listed', () => {
	const { css, out } = run( { rows: [ [ GLYPH, 'border-top-style', 'solid' ] ] } );
	assert.equal( css, undefined );
	assert.match( out.refused[ 0 ].reason, /no border width/ );
} );

test( 'negative control: a part whose own look already has a width keeps the draft\'s style', () => {
	const { css } = run( { defaultWidth: '1px', rows: [ [ GLYPH, 'border-top-style', 'dashed' ] ] } );
	assert.match( css, /border-top-style: dashed/ );
} );
