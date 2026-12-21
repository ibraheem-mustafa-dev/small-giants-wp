// A grid the draft declares as an auto-fill track list is followed at every width by that list itself (lib/fill-auto-tracks.mjs,
// lib/fill-step-rungs.mjs::stepRungWrites). The Eye Care mega menu's "All 40 brands" list is `repeat(auto-fill, minmax(150px, 1fr))` with a
// 20px gap in a panel padded 52px a side; the block's column setting (`listColumns`) holds a count per device, written 1, 4 and 7 from
// the tier reads, and the ladder of 16px sweep windows it got beside them put each flip of the count within 16px of the draft's: 7 columns
// at 1120 to 1248 where the draft has 6 and 6 at 1264 to 1279 where the draft has 7 (panel 626px against 659px high). The declared list,
// written once over every width, flips where the draft's does. Real inputs: that list's sweep and tier reads (counts worked from the
// draft's own rule), and the property as Fill wrote it. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepRungWrites } from '../lib/fill-step-rungs.mjs';
import { autoTrackList } from '../lib/fill-auto-tracks.mjs';

const AUTO = 'repeat(auto-fill, minmax(150px, 1fr))';
const widthsOf = Array.from( { length: 101 }, ( _, i ) => 320 + i * 16 );
// The draft's rule: the box is the viewport less the panel's 104px of padding; a track needs 150px and a 20px gap.
const columns = ( w ) => Math.max( 1, Math.floor( ( w - 104 + 20 ) / 170 ) );
const tracks = ( w ) => Array.from( { length: columns( w ) }, () => `${ Math.round( ( ( w - 104 - 20 * ( columns( w ) - 1 ) ) / columns( w ) ) * 1000 ) / 1000 }px` ).join( ' ' );
const sweep = widthsOf.map( ( width ) => ( { width, value: tracks( width ) } ) );
const SLOT = '';

function run( { declared = AUTO, perWidth = null, after = { mobile: 1, tablet: 4, desktop: 7 }, series = sweep, prop = 'grid-template-columns' } = {} ) {
	const flat = [ { name: 'sgs/icon-list', ref: 'n0', attributes: {} } ];
	const nodes = [ { index: 0, name: 'sgs/icon-list', children: [], targets: [ { id: '0:', slot: SLOT } ] } ];
	const W = [ 375, 768, 1440 ];
	const reads = {
		sweep: { '0:': { [ prop ]: series } },
		widths: Object.fromEntries( W.map( ( w ) => [ w, { '0:': { styles: { [ prop ]: 'width' === prop ? '300px' : tracks( w ) }, rect: { w: 1, h: 1 } } } ] ) ),
		declared: Object.fromEntries( W.map( ( w ) => [ w, { '0:': { 'grid-template-columns': perWidth ? perWidth[ w ] : declared } } ] ) ),
	};
	const writes = [ { node: 'n0', slot: SLOT, prop, how: 'tiers', attr: 'listColumns', after } ];
	return { flat, ...stepRungWrites( { nodes, flat, refOf: ( n ) => n.ref, reads, writes, scope: 'brands', entries: [], date: '2026-12-21' } ) };
}
const css = ( r ) => String( r.flat[ 0 ].attributes.sgsCustomCss ?? '' );

test( 'MUST FAIL: a count written beside a declared auto-fill list gets the list itself over every width, not windows round the sweep\'s steps', () => {
	const r = run();
	assert.equal( css( r ), `& { grid-template-columns: ${ AUTO }; }` );
	assert.ok( ! /@media/.test( css( r ) ), 'no @media window' );
	assert.equal( r.gaps.length, 1 );
	assert.equal( r.gaps[ 0 ].how, 'auto tracks' );
	assert.match( r.gaps[ 0 ].control, /minimum column width setting on sgs\/icon-list/ );
} );

test( 'the draft\'s own rule flips its count at the swept widths 1104 and 1280 (the sweep is the evidence)', () => {
	assert.deepEqual( [ 1088, 1104, 1120, 1248, 1264, 1280, 1440 ].map( columns ), [ 5, 6, 6, 6, 6, 7, 7 ] );
} );

test( 'negative control: another property is never given the declared track list', () => {
	const stepped = widthsOf.map( ( width ) => ( { width, value: width < 800 ? '300px' : width < 1100 ? '350px' : '400px' } ) );
	const r = run( { prop: 'width', series: stepped, after: '300px' } );
	assert.ok( ! /auto-fill/.test( css( r ) ), css( r ) );
	assert.match( css( r ), /width: 350px/ );
} );

test( 'auto-fit is the same: the declared list is written', () => {
	assert.equal( css( run( { declared: 'repeat(auto-fit,minmax(150px,1fr))' } ) ), '& { grid-template-columns: repeat(auto-fit,minmax(150px,1fr)); }' );
} );

test( 'negative control: a list that is not auto-fill (a fixed count) keeps the sweep windows', () => {
	const r = run( { declared: 'repeat(5, minmax(0px, 1fr))' } );
	assert.match( css( r ), /@media \(min-width: \d+px\)/ );
	assert.ok( ! r.gaps.some( ( g ) => 'auto tracks' === g.how ) );
} );

test( 'negative control: auto-fill at one width and another list at another is no one list, so the windows stay', () => {
	const r = run( { perWidth: { 375: AUTO, 768: AUTO, 1440: 'repeat(7, minmax(0, 1fr))' } } );
	assert.match( css( r ), /@media/ );
} );

test( 'negative control: a sweep the written tier values already follow needs no rule', () => {
	const tier = ( w ) => ( w < 768 ? 375 : w < 1024 ? 768 : 1440 );
	const r = run( { series: widthsOf.map( ( width ) => ( { width, value: tracks( tier( width ) ) } ) ) } );
	assert.equal( css( r ), '' );
	assert.equal( r.gaps.length, 0 );
} );

test( 'autoTrackList: the one declared list, whitespace folded; null for a missing read, a keyword or a disagreement', () => {
	const target = { id: '0:' };
	const reads = ( list ) => ( { widths: { 375: { '0:': {} }, 768: { '0:': {} }, 1440: { '0:': {} } }, declared: { 375: { '0:': { 'grid-template-columns': list[ 0 ] } }, 768: { '0:': { 'grid-template-columns': list[ 1 ] } }, 1440: { '0:': { 'grid-template-columns': list[ 2 ] } } } } );
	assert.equal( autoTrackList( { reads: reads( [ AUTO, 'repeat(auto-fill,  minmax(150px, 1fr))', AUTO ] ), target } ), AUTO );
	assert.equal( autoTrackList( { reads: reads( [ AUTO, AUTO, 'none' ] ), target } ), null );
	assert.equal( autoTrackList( { reads: reads( [ AUTO, AUTO, undefined ] ), target } ), null );
	assert.equal( autoTrackList( { reads: reads( [ AUTO, AUTO, 'repeat(auto-fill, minmax(160px, 1fr))' ] ), target } ), null );
	assert.equal( autoTrackList( { reads: { widths: { 375: { '0:': { missing: true } } }, declared: {} }, target } ), null );
} );
