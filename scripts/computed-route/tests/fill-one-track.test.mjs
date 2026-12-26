// A setting that holds one track of the block's grid template (a media column beside a flexible one) takes that track's share of
// the draft's list, never the whole list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { trackLength, oneTrackSetting } from '../lib/fill-one-track.mjs';
import { holdsOneTrack } from '../lib/setting-record.mjs';

const db = openDb();
const ALL = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const ENTRY = '.sgs-timeline__list > .sgs-timeline__entry:nth-of-type(1)';
const MEDIA = `${ ENTRY } > .sgs-timeline__media-slot`;
const at = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, styles ] ) );
const box = { display: 'block', 'margin-top': '0px', 'margin-bottom': '0px' };
const cal = { block: 'sgs/timeline', elements: { '': at( box ), [ ENTRY ]: at( { ...box, display: 'grid' } ), [ MEDIA ]: at( box ) },
	settings: { entryWidth: { slot: ENTRY, slots: [ ENTRY, MEDIA ], reaches: [], property: 'grid-template-columns', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ], oneTrack: true } } };

test( 'MUST FAIL: the media column takes its own share of the draft\'s two tracks, not the list', () => {
	const skeleton = [ { name: 'sgs/timeline', draftRef: 'root', attributes: {}, draftSlots: { [ ENTRY ]: { tpl: 'e' }, [ MEDIA ]: { tpl: 'm' } } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'sp' );
	const node = ( styles, x, w ) => ( { styles, pseudo: {}, rect: { x, y: 0, w, h: 400 }, inFlow: true } );
	const grid = { display: 'grid', 'grid-template-columns': '528px 432px', 'column-gap': '28px', 'row-gap': 'normal' };
	const read = { '0:': node( { display: 'block' }, 0, 988 ), [ `0:${ ENTRY }` ]: node( grid, 0, 988 ), [ `0:${ MEDIA }` ]: node( { display: 'block' }, 556, 432 ) };
	const declared = { ...Object.fromEntries( Object.keys( read ).map( ( k ) => [ k, {} ] ) ), [ `0:${ ENTRY }` ]: { display: 'grid', 'grid-template-columns': 'minmax(0px, 1.1fr) minmax(0px, 0.9fr)' } };
	const by = ( v ) => Object.fromEntries( ALL.map( ( w ) => [ w, v ] ) );
	const out = fillTree( { tree, nodes, reads: { widths: by( read ), declared: by( declared ), sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [] } );
	assert.equal( tree[ 0 ].attributes.entryWidth?.desktop, '0.818fr', JSON.stringify( { attrs: tree[ 0 ].attributes, writes: out.writes.map( ( w ) => [ w.attr, w.how ] ), unmapped: out.unmapped.map( ( u ) => [ u.property, u.reason?.slice( 0, 80 ) ] ) } ) );
} );

test( 'a declared fixed track is written as declared; either order of the columns works', () => {
	assert.equal( trackLength( { used: '220px 700px', declared: '220px 1fr', index: null } ), '220px' );
	assert.equal( trackLength( { used: '700px 300px', declared: 'minmax(0, 1fr) 300px', index: 1 } ), '300px' );
	assert.equal( trackLength( { used: '300px 900px', declared: undefined, index: 0 } ), '0.333fr' );
} );

test( 'a stacked width, a three-track list and two flexible tracks with no element are not written', () => {
	assert.equal( trackLength( { used: '343px', declared: undefined, index: 0 } ), null );
	assert.equal( trackLength( { used: '100px 100px 100px', declared: undefined, index: 0 } ), null );
	assert.equal( trackLength( { used: '528px 432px', declared: '1.1fr 0.9fr', index: null } ), null );
} );

test( 'only a setting tried with single lengths, alone on the slot, is a one-track setting', () => {
	const row = { css_property: 'grid-template-columns,left,max-width,rule' };
	const value = ( v ) => ( { kind: 'value', props: [ 'grid-template-columns' ], setting_values: JSON.stringify( v ) } );
	assert.equal( holdsOneTrack( [ value( { desktop: '240px', mobile: '30%' } ) ], row ), true );
	assert.equal( holdsOneTrack( [ value( '240px 1fr' ) ], row ), false );
	assert.equal( holdsOneTrack( [ value( '240px' ) ], { css_property: 'gap' } ), false );
	assert.equal( oneTrackSetting( cal, ENTRY ), 'entryWidth' );
	assert.equal( oneTrackSetting( { settings: { columns: { property: 'grid-template-columns', slots: [ ENTRY ] } } }, ENTRY ), null );
	assert.equal( oneTrackSetting( cal, '.sgs-timeline__list' ), null );
} );
