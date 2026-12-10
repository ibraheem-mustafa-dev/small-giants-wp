// A draft element pinned by a px height beside an aspect ratio of the same shape is written as the ratio alone where the instance
// holds the box's width in a setting (lib/fill-residual-css.mjs::ratioHeld). Eye Care's header logos are 48 by 22 and 110 by 32
// with `aspect-ratio: auto 48 / 22`; Fill wrote the width setting (and the header's shrunk width) and also pinned the image
// `width: 48px; height: 22px`, so the logo stayed 48 by 22 after the header shrank where the draft goes to 40 by 18.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/mark', title: 'Mark', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [
		...ext( 'sgs/mark' ),
		{ block_slug: 'sgs/mark', attr_name: 'markWidth', attr_type: 'number', css_property: 'width', role: 'layout' },
	],
} ) );
const W = [ 375, 768, 1440 ];
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const cal = {
	settings: { markWidth: { slot: '', slots: [ '' ], property: 'width', state: null, reachedAt: W, effects: [] } },
	elements: { '': perW( { display: 'block', width: '30px', height: '15px' } ), '.m__img': perW( { display: 'block', width: '12px', height: '15px' } ) },
};
const gap = ( p ) => `no-setting: sgs/mark has no setting for ${ p }; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting's measured effect reaches ${ p } on this element | 5 judges: nothing written`;
const row = ( property, value, slot = '', state = null ) => ( { node: 'n0', block: 'sgs/mark', slot, state, property, value, reason: gap( property ) } );
// The draft draws the mark 48 by 22: the host and the image inside it are two elements (`el`) of one box, unless `img` says otherwise.
function run( attributes, rows, { img = { w: 48, h: 22 }, root = { w: 48, h: 22 } } = {} ) {
	const flat = [ { name: 'sgs/mark', attributes: { ...attributes }, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/mark', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: '0:.m__img', index: 0, slot: '.m__img', finder: 'b' } ] } ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { el: 'host', rect: { x: 0, y: 0, ...root }, styles: { display: 'block' }, layoutDisplay: 'block' }, '0:.m__img': { el: 'img', rect: { x: 0, y: 0, ...img }, styles: { display: 'block' }, layoutDisplay: 'block' } } ] ) );
	const out = residualCssWrites( { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: rows, calFor: () => cal, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'h', date: '2026-12-09' } );
	return { out, css: flat[ 0 ].attributes.sgsCustomCss ?? '' };
}
const pins = () => [
	row( 'object-fit', 'contain' ), row( 'aspect-ratio', 'auto 48 / 22' ), row( 'height', '22px' ),
	row( 'aspect-ratio', 'auto 48 / 22', '.m__img' ), row( 'width', '48px', '.m__img' ), row( 'height', '22px', '.m__img' ),
];

test( 'MUST FAIL: a logo whose width a setting holds takes the draft\'s ratio, not its px height and width', () => {
	const { out, css } = run( { markWidth: 48 }, pins() );
	assert.match( css, /& \{ object-fit: contain; aspect-ratio: 48 \/ 22; \}/, 'the root keeps its fit and takes the ratio without `auto`' );
	assert.match( css, /& \.m__img \{ aspect-ratio: 48 \/ 22; \}/, 'the image takes the ratio' );
	assert.doesNotMatch( css, /height:|width: 48px/, 'no px height or width pins the box' );
	assert.equal( out.answered.filter( ( a ) => 'height' === a.property ).length, 2, 'both height rows are answered' );
	assert.match( out.answered.find( ( a ) => 'width' === a.property ).settledDetail, /markWidth holds the width of the root's box/ );
	// The image the draft pins 48 by 22 was read at its natural shape (48 by 24.1): the root's box, which the image fills, is the height drawn.
	const natural = run( { markWidth: 48 }, pins(), { img: { w: 48, h: 24.109 } } ).css;
	assert.match( natural, /& \.m__img \{ aspect-ratio: 48 \/ 22; \}/, 'a picture read at its natural shape still takes the ratio' );
	assert.doesNotMatch( natural, /height:|width: 48px/ );
} );

test( 'negative controls: no width setting, a height off the ratio, an image narrower than the root and a state row keep the pins', () => {
	assert.match( run( {}, pins() ).css, /height: 22px/, 'no width written on this instance: the draft\'s px stand' );
	assert.match( run( { markWidth: 48 }, pins().map( ( r ) => ( 'height' === r.property ? { ...r, value: '30px' } : r ) ), { root: { w: 48, h: 30 }, img: { w: 48, h: 30 } } ).css, /height: 30px/, 'a height the ratio does not give is the draft\'s own' );
	const narrow = run( { markWidth: 48 }, pins().map( ( r ) => ( '.m__img' === r.slot ? { ...r, value: { width: '40px', height: '18.33px' }[ r.property ] ?? r.value } : r ) ), { img: { w: 40, h: 18.33 } } ).css;
	assert.match( narrow, /\.m__img \{[^}]*width: 40px; [^}]*height: 18.33px/, 'an image that is not the root\'s width keeps its px width and height' );
	assert.match( narrow, /& \{ object-fit: contain; aspect-ratio: 48 \/ 22; \}/, 'the root, the sized box, still takes the ratio' );
	const slim = run( { markWidth: 48 }, pins().map( ( r ) => ( '.m__img' === r.slot ? { ...r, value: { width: '40px', height: '18.33px' }[ r.property ] ?? r.value } : r ) ), { img: { w: 40, h: 18.33 }, root: { w: 48, h: 18.33 } } ).css;
	assert.match( slim, /\.m__img \{[^}]*width: 40px/, 'an image narrower than the root keeps its px width even where the root\'s height matches its shape' );
	assert.match( run( { markWidth: 48 }, [ row( 'height', '22px', '', 'hover' ), row( 'aspect-ratio', 'auto 48 / 22', '', 'hover' ) ] ).css, /:hover \{[^}]*height: 22px/, 'a hover look is no resting size' );
	assert.match( run( { markWidth: 48 }, pins().map( ( r ) => ( 'height' === r.property ? { ...r, value: '30px' } : r ) ) ).css, /height: 30px/, 'a px height that is not the box the draft drew is not the ratio\'s' );
	const drifting = pins().map( ( r ) => ( 'aspect-ratio' === r.property ? { ...r, value: JSON.stringify( { 375: 'auto 48 / 22', 768: 'auto 48 / 22', 1440: 'auto 50 / 22' } ) } : r ) );
	assert.match( run( { markWidth: 48 }, drifting ).css, /height: 22px/, 'a ratio that changes with the width is no one ratio' );
} );
