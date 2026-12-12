// Fix card R008: a tile whose words sit in a part of the block (sgs/form-field-tiles: the label and description spans) reads the
// label's text look as the root's own. lib/fill-read.mjs::jobsFor marks a target `own` (read its own element's text styles) only for a
// node with child nodes, so a leaf node's root target reads the first text descendant's font (Montserrat 17px/700, the label's)
// instead of the draft button's own (13.33px/400), and the residual pass writes that as Custom CSS on the tile root, so the
// description span inherits 700 (Indus contact form, IN-147; 56 root reads across the three clones, lib/fill-read.mjs). The settled
// change: a target whose element holds a text-bearing part target of the same node reads `own: true`. Also the block's base tile rule
// centres its content vertically (D11-e: `:where(.sgs-form-tile)` carries `justify-content: center`).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { jobsFor, hasPartBelow } from '../lib/fill-read.mjs';
import { textLeak } from '../lib/fill-text-home.mjs';

const LABEL = '.sgs-form-tile__label';
const node = ( o = {} ) => ( { index: 0, children: [], targets: [ { id: '0:', slot: '', finder: '.tile' }, { id: `0:${ LABEL }`, slot: LABEL, finder: '.tile > span', scoped: true } ], ...o } );

test( 'MUST FAIL: a leaf node\'s root target, whose element holds the node\'s own text part, reads its own element\'s text styles', () => {
	const jobs = jobsFor( [ node() ] );
	const root = jobs.find( ( j ) => j.root );
	assert.equal( root.own, true, `root job ${ JSON.stringify( root ) }` );
} );

test( 'negative control: a leaf node with no part target below its root keeps the first-text read (the root is the only element)', () => {
	const jobs = jobsFor( [ node( { targets: [ { id: '0:', slot: '', finder: '.tile' } ] } ) ] );
	assert.equal( jobs[ 0 ].own, false );
} );

test( 'negative control: a node with child nodes still reads its own text at every target', () => {
	const jobs = jobsFor( [ node( { children: [ 1 ] } ) ] );
	assert.deepEqual( jobs.map( ( j ) => j.own ), [ true, true ] );
} );

test( 'MUST FAIL: the base tile rule centres the tile\'s content vertically at zero specificity (D11-e)', () => {
	const css = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/form/tiles-sheet/style.css', import.meta.url ), 'utf8' );
	const rule = /:where\(\.sgs-form-tile\)\s*\{([^}]*)\}/g;
	const bodies = [ ...css.matchAll( rule ) ].map( ( m ) => m[ 1 ] );
	assert.ok( bodies.some( ( b ) => /justify-content:\s*center/.test( b ) ), 'no :where(.sgs-form-tile) rule sets justify-content: center' );
} );

// Widened (builder-block): the tile's parts come from each client's real settings record, the root's reads from the draft's values.
const record = ( client ) => JSON.parse( zlib.gunzipSync( fs.readFileSync( new URL( `./fixtures/records/${ client }/form-field-tiles.record.json.gz`, import.meta.url ) ) ) );
const slotOf = ( rec, attr ) => rec.settings[ attr ].slot;
const tileNode = ( rec ) => ( {
	index: 0, children: [],
	targets: [ { id: '0:', slot: '', finder: '.tile' }, { id: 'label', slot: slotOf( rec, 'tileLabelFontWeight' ), finder: '.tile > .l', scoped: true }, ...( rec.settings.tileDescriptionFontWeight ? [ { id: 'desc', slot: slotOf( rec, 'tileDescriptionFontWeight' ), finder: '.tile > .d', scoped: true } ] : [] ) ],
} );

for ( const client of [ 'indus-foods', 'mamas-munches-redesign' ] ) {
	test( `${ client }: the real tile's root reads its own text styles, and each part target reads its own element's too`, () => {
		const jobs = jobsFor( [ tileNode( record( client ) ) ] );
		assert.equal( jobs.find( ( j ) => j.root ).own, true );
		assert.ok( jobs.filter( ( j ) => ! j.root ).every( ( j ) => false === j.own ), 'a part target reads the first text below its own element (its own words)' );
		assert.ok( hasPartBelow( tileNode( record( client ) ) ) );
	} );
}

test( 'control: Eye Care\'s plain text block, whose root is its only element, reads the first text descendant as before', () => {
	const eye = JSON.parse( zlib.gunzipSync( fs.readFileSync( new URL( './fixtures/records/eye-care-ward-end/heading.record.json.gz', import.meta.url ) ) ) );
	const slots = Object.values( eye.settings ).map( ( s ) => s.slot ).filter( ( s ) => s );
	assert.ok( slots.every( ( s ) => ! /sgs-form-tile/.test( s ) ) );
	assert.equal( jobsFor( [ node( { targets: [ { id: '0:', slot: '', finder: 'h2' } ] } ) ] )[ 0 ].own, false );
} );

test( 'special and pseudo-element targets below the root are no text part: a root holding only those keeps the first-text read', () => {
	const only = ( slot ) => jobsFor( [ node( { targets: [ { id: '0:', slot: '', finder: '.tile' }, { id: 'x', slot, finder: '.tile' } ] } ) ] ).find( ( j ) => j.root ).own;
	assert.equal( only( '>host-grid' ), false );
	assert.equal( only( '.sgs-form-tile::before' ), false );
	assert.equal( only( '.sgs-form-tile__label' ), true );
} );

// textLeak: the safeguard. The draft's tile: label 17px/700, description 13.33px/400; the root reads its own value.
const rd = ( root, label = { 'font-weight': '700' }, desc = { 'font-weight': '400' }, words = { label: 'Wedding', desc: 'Details' } ) => ( { widths: { 1440: { root: { styles: root }, label: { words: words.label, styles: label }, desc: { words: words.desc, styles: desc } } } } );
const LEAK_REC = { targets: [ { id: 'root', slot: '' }, { id: 'label', slot: '.l' }, { id: 'desc', slot: '.d' }, { id: 'before', slot: '.l::before' }, { id: 'host', slot: '>host-grid' } ] };
const own = ( slot, property = 'font-weight', state = null ) => ( { slot, slots: [ slot ], property, state } );
const calOf = ( ...entries ) => ( { settings: Object.fromEntries( entries.map( ( e, i ) => [ `s${ i }`, e ] ) ) } );
const leak = ( o = {} ) => textLeak( { rec: LEAK_REC, reads: rd( { 'font-weight': '700' } ), target: LEAK_REC.targets[ 0 ], cal: calOf( own( '.l' ) ), prop: 'font-weight', ...o } );

test( 'MUST FAIL: a root weight of 700 that would reach the description (400 in the draft, no setting of its own) is a leak onto the description', () => {
	assert.equal( leak()?.id, 'desc' );
	assert.equal( leak( { reads: rd( { 'font-weight': '400' }, { 'font-weight': '700' }, { 'font-weight': '400' } ), cal: calOf( own( '.d' ) ) } )?.id, 'label', 'the label is the part the root disagrees with, with no setting' );
} );

test( 'negative controls: a part with its own setting, an agreeing part, a part with no words, a state, a non-inherited property, a part root and unread targets leak nothing', () => {
	assert.equal( leak( { cal: calOf( own( '.l' ), own( '.d' ) ) } ), null, 'both parts hold the property: the root rule cannot reach their look' );
	assert.equal( leak( { reads: rd( { 'font-weight': '400' } ), cal: calOf( own( '.l' ) ) } ), null, 'the description agrees with the root' );
	assert.equal( leak( { reads: rd( { 'font-weight': '700' }, undefined, undefined, { label: 'Wedding', desc: '' } ) } ), null, 'no words in the description' );
	assert.equal( leak( { state: 'hover' } ), null );
	assert.equal( leak( { prop: 'padding-top', reads: rd( { 'padding-top': '4px' }, { 'padding-top': '0px' }, { 'padding-top': '0px' } ) } ), null, 'padding does not inherit' );
	assert.equal( leak( { target: LEAK_REC.targets[ 2 ] } ), null, 'only the root is judged' );
	assert.equal( leak( { reads: { widths: { 1440: { root: { missing: true } } } } } ), null );
	assert.equal( leak( { cal: calOf( own( '.l' ), own( '.d', 'font-weight', 'hover' ) ) } )?.id, 'desc', 'a hover setting is not a setting at rest' );
	assert.equal( leak( { cal: calOf( own( '.l' ), own( '.d', 'font-size' ) ) } )?.id, 'desc', 'a setting of another property is not its own' );
} );

test( 'a pseudo-element and a special slot are no text part (a part read as before:: or >host-grid holds no words of its own)', () => {
	const r = { widths: { 1440: { root: { styles: { 'font-weight': '700' } }, before: { words: 'x', styles: { 'font-weight': '400' } }, host: { words: 'x', styles: { 'font-weight': '400' } } } } };
	assert.equal( leak( { reads: r, cal: calOf( own( '.l' ), own( '.d' ) ) } ), null );
} );

for ( const client of [ 'indus-foods', 'mamas-munches-redesign' ] ) {
	test( `${ client }: the real tile's settings hold the weight on the label and the description (where it has one), so a root weight leaks nowhere`, () => {
		const rec = record( client );
		const cal = { settings: Object.fromEntries( Object.entries( rec.settings ).map( ( [ k, v ] ) => [ k, { slot: v.slot, slots: [ v.slot ], property: v.property, state: v.state ?? null } ] ) ) };
		const r = tileNode( rec );
		const reads = { widths: { 1440: Object.fromEntries( r.targets.map( ( t ) => [ t.id, { words: t.id, styles: { 'font-weight': '' === t.slot ? '700' : '400' } } ] ) ) } };
		const held = textLeak( { rec: r, reads, target: r.targets[ 0 ], cal, prop: 'font-weight' } );
		assert.equal( held, null, 'every real text part of the tile holds font-weight' );
		const without = textLeak( { rec: r, reads, target: r.targets[ 0 ], cal: { settings: {} }, prop: 'font-weight' } );
		assert.ok( without, 'with no setting on any part, a root 700 leaks onto the parts reading 400' );
	} );
}

// The residual writer: a root rule for an inherited text property the root reads is refused when a text part below that no setting
// holds shows another value (it would reach that part by inheritance); it is written when every part holds it or agrees.
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const rdb = openDb( fixtureDb( { blocks: [ { slug: 'sgs/tile', title: 'Tile', category: 'sgs', type: 'dynamic' } ], block_attributes: [ ...ext( 'sgs/tile' ) ] } ) );
const gap = 'no-setting: sgs/tile has no setting for font-weight; equivalence: 1 spelling | 2 values | 3 inert: no | 4 effect: no setting\'s measured effect reaches font-weight on this element | 5 judges: nothing written';
function tileWorld( descWeight ) {
	const flat = [ { name: 'sgs/tile', attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: 'sgs/tile', parent: null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'a' }, { id: '0:.d', index: 0, slot: '.d', finder: 'b' } ] } ];
	const at = { '0:': { rect: { x: 0, y: 0, w: 300, h: 80 }, styles: { display: 'flex', 'font-weight': '700' }, layoutDisplay: 'flex' }, '0:.d': { words: 'Details', rect: { x: 0, y: 0, w: 300, h: 20 }, styles: { display: 'block', 'font-weight': descWeight }, layoutDisplay: 'block' } };
	return { flat, nodes, reads: { widths: { 375: at, 768: at, 1440: at }, sweep: {} }, refOf: ( n ) => n.ref };
}
const cal2 = { settings: {}, elements: { '': { 375: {}, 768: {}, 1440: {} } } };
const go = ( w ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: rdb, unmapped: [ { node: 'n0', block: 'sgs/tile', slot: '', property: 'font-weight', state: null, value: '700', reason: gap } ], calFor: () => cal2, snapshot: { palette: [], spacing: [], fontSizes: [], fontFamilies: [] }, scope: 'help', date: '2026-12-12' } );

test( 'MUST FAIL: the residual writer writes no root weight that a description the draft sets to 400 would inherit', () => {
	const out = go( tileWorld( '400' ) );
	assert.equal( out.refused.length, 1, JSON.stringify( out.refused ) );
	assert.match( out.refused[ 0 ].reason, /would reach \.d/ );
	assert.equal( tileWorld( '400' ).flat[ 0 ].attributes.sgsCustomCss, undefined );
} );

test( 'control: the same root weight over a description that agrees (700) is written as before', () => {
	const w = tileWorld( '700' );
	const out = go( w );
	assert.equal( out.refused.length, 0, JSON.stringify( out.refused ) );
	assert.match( w.flat[ 0 ].attributes.sgsCustomCss ?? '', /font-weight/ );
} );
