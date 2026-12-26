// The residual writer on words with no element of their own (lib/fill-residual-css.mjs::wordsOnly). A draft row is one button holding its
// words, which the clone draws as a row part and a words part inside it: both read the button. The words part (its placements are all
// text properties) takes text properties only; the button's height, width and ground belong to the row. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const place = ( part, setting, props ) => ( { block_slug: 'sgs/rows', part, setting, state: '', tiers: '[]', props: JSON.stringify( props ) } );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/rows', title: 'Rows', category: 'sgs', type: 'dynamic' } ],
	block_attributes: ext( 'sgs/rows' ),
	setting_placements: [ place( 'r__title', 'titleSize', [ 'font-size', 'line-height' ] ), place( 'r__row', 'rowHeight', [ 'min-height' ] ), place( 'r__row', 'rowColour', [ 'color' ] ), place( 'r__icon', 'iconSize', [ 'width', 'color' ] ) ],
} ) );

const W = [ 375, 768, 1440 ];
const ROW = '.r__row';
const TITLE = `${ ROW } > .r__title`;
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };

function run( { inner = TITLE, rows, elements = { b: 'row', c: 'row' } } ) {
	const flat = [ { name: 'sgs/rows', attributes: {}, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: `0:${ ROW }`, index: 0, slot: ROW, finder: 'b' }, { id: `0:${ inner }`, index: 0, slot: inner, finder: 'c' } ];
	const nodes = [ { index: 0, name: 'sgs/rows', parent: null, node: flat[ 0 ], children: [], targets } ];
	const box = ( h, el ) => ( { rect: { x: 0, y: 0, w: 300, h }, el, styles: { display: 'block' }, layoutDisplay: 'block' } );
	const at = { row: box( 60, '0.0' ), own: { rect: { x: 0, y: 20, w: 200, h: 20 }, el: '0.0.0', styles: { display: 'block' }, layoutDisplay: 'block' } };
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': box( 300, '0' ), [ `0:${ ROW }` ]: at[ elements.b ], [ `0:${ inner }` ]: at[ elements.c ] } ] ) );
	const cal = { settings: {}, elements: {} };
	const unmapped = rows.map( ( [ slot, property, value ] ) => ( { node: 'n0', block: 'sgs/rows', slot, state: null, property, value, reason: `no-setting: no ${ property } setting` } ) );
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped, calFor: () => cal, snapshot, scope: 'page', date: '2026-12-26' } );
	return { css: flat[ 0 ].attributes.sgsCustomCss ?? '', out };
}

const boxRows = ( slot ) => [ [ slot, 'min-height', '60px' ], [ slot, 'width', '100%' ], [ slot, 'background-color', 'rgb(1, 2, 3)' ], [ slot, 'padding-top', '8px' ] ];

test( 'MUST FAIL: words read from the row they sit in take none of its box', () => {
	const { css, out } = run( { rows: boxRows( TITLE ) } );
	assert.equal( css, '' );
	assert.equal( out.answered.filter( ( a ) => /words/.test( a.settledDetail ) ).length, 4 );
} );

test( 'words read from the row keep what words carry', () => {
	const { css } = run( { rows: [ [ TITLE, 'letter-spacing', '2px' ], [ TITLE, 'text-decoration-line', 'underline' ] ] } );
	assert.match( css, /r__title \{[^}]*letter-spacing: 2px/ );
	assert.match( css, /text-decoration-line: underline/ );
} );

test( 'the row\'s own box look is not moved onto its words', () => {
	const { css } = run( { rows: [ [ ROW, 'background-color', 'rgb(1, 2, 3)' ] ] } );
	assert.match( css, /& \.r__row \{[^}]*background-color/ );
} );

test( 'negative control: words with an element of their own keep their box', () => {
	const { css } = run( { elements: { b: 'row', c: 'own' }, rows: [ [ TITLE, 'min-height', '60px' ] ] } );
	assert.match( css, /r__title \{[^}]*min-height: 60px/ );
} );

test( 'negative control: a part with a box setting of its own (an icon) reading the row element is no words part', () => {
	const { css } = run( { inner: `${ ROW } > .r__icon`, rows: [ [ `${ ROW } > .r__icon`, 'min-height', '60px' ] ] } );
	assert.match( css, /r__icon \{[^}]*min-height: 60px/ );
} );
