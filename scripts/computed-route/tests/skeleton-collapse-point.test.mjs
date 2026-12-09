// The width a header's menu collapses at (Spec 48 FR-48-50, lib/skeleton-child-slots.mjs::collapsePoint) where the draft's width
// conditions sit inside the nav: its links shown from a width up and its own menu button below it. The far half of a menu drawn
// in two halves takes the width its links are shown at. The block holds the width in its own breakpoint setting, so the draft's
// exact width is written, never a tier, and no `breakpoint-snap` ledger entry is made (FR-48-50 step 1; Bean 2026-12-09).
// Made-up headers in the readers' shapes.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { collapsePoint } from '../lib/skeleton-child-slots.mjs';
import { cleanTree, skeletonNodes } from '../lib/fill-skeleton.mjs';
import { widthGateWrites } from '../lib/fill-width-gate.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const db = openDb();
const UP = ( n ) => [ [ n, Infinity ] ];
const BELOW = ( n ) => [ [ 0, n ] ];
// collapsePoint over a nav whose children are shown at `ranges` (null: at every width).
const point = ( ranges, o = {} ) => collapsePoint( { e: { membership: [] }, links: ranges, shownAt: ( r ) => r, ...o } );

test( 'MUST FAIL: links shown from 1060 up beside a menu button shown below it collapse at 1060, not at the 1024 tier 36px away', () => {
	assert.deepEqual( point( [ BELOW( 1060 ), UP( 1060 ), UP( 1060 ) ] ), { value: 1060 } );
} );

test( 'negative control: a width off every tier and a width that is a tier stand as the draft has them', () => {
	assert.deepEqual( point( [ BELOW( 1200 ), UP( 1200 ) ] ), { value: 1200 } );
	assert.deepEqual( point( [ UP( 1024 ) ] ), { value: 1024 } );
	assert.deepEqual( point( [ UP( 740 ) ] ), { value: 740 }, 'a width within 5% of the 768 tier is not moved either' );
} );

test( 'negative: no collapse point where a link is shown at every width, links start at two widths, something stays past the width, or nothing is shown from a width up', () => {
	for ( const ranges of [ [ null, UP( 1060 ) ], [ UP( 800 ), UP( 1060 ) ], [ BELOW( 1200 ), UP( 1060 ) ], [ BELOW( 1060 ) ], [ [ [ 0, Infinity ] ] ], [] ] ) {
		assert.match( point( ranges ).note ?? `value ${ point( ranges ).value }`, /^0 width thresholds/, JSON.stringify( ranges ) );
	}
} );

test( 'negative: a threshold the handoff states name for the nav is kept, whatever the links say', () => {
	const states = [ { how_to_reach: 'state.w >= 1200', sc_if_tpl_ids: [ '9' ] } ];
	assert.deepEqual( point( [ UP( 1060 ) ], { e: { membership: [ { kind: 'sc-if', tpl: '9' } ] }, states, thresholds: [ 1200 ] } ), { value: 1200 } );
} );

// A header: a nav holding a menu button (sc-if 20, below `n`) and two links (sc-if 21, from `n` up), a logo, and beside it a group
// with two more links of the same menu (sc-if 22, from `n` up) and an ungated button.
function header( n ) {
	const rows = [ [ 1, null, 'header', '' ], [ 2, 1, 'nav', '' ], [ 3, 2, 'button', 'Menu', 20 ], [ 4, 2, 'a', 'Frames', 21 ], [ 5, 2, 'a', 'Makers', 21 ], [ 6, 1, 'div', '' ], [ 7, 6, 'a', 'Our story', 22 ], [ 8, 6, 'a', 'Support', 22 ], [ 9, 6, 'button', 'Search' ] ];
	const wide = { 20: { 375: true, 768: true, 1440: false }, 21: { 375: false, 768: false, 1440: true } };
	wide[ 22 ] = wide[ 21 ];
	const elements = rows.map( ( [ id, up, tag, words, gate ] ) => ( { key: `Root/${ id }#0`, parentKey: up ? `Root/${ up }#0` : null, depth: up ? ( 1 === up ? 1 : 2 ) : 0, tag, template: 'Root', tpl: id, attrs: 'a' === tag ? { href: `/p${ id }/` } : {}, words, allText: words, srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ id }">${ words }</${ tag }>`,
		membership: gate ? [ { kind: 'sc-if', value: '{{ x }}', tpl: String( gate ) } ] : [], visible: wide[ gate ] ?? { 375: true, 768: true, 1440: true }, box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, false === wide[ gate ]?.[ w ] ? null : { x: id * 90, y: 0, w: 80, h: 20 } ] ) ), display: [ 'header', 'nav', 'div' ].includes( tag ) ? 'flex' : 'block', widths: [ 375, 768, 1440 ], flexDirection: 'row' } ) );
	const entry = ( id, up, tag, gate, extra = {} ) => [ `Root/${ id }`, { template: { key: `Root/${ id }`, component: 'Root', n: String( id ), tag, realTag: tag, attrs: {}, style: { static: [], holes: [] }, pseudo: {}, holes: [], parent: up ? `Root/${ up }` : null, realParent: up ? `Root/${ up }` : null, parentChain: [], membership: { scIf: gate ? [ { key: `Root/${ gate }`, value: '{{ x }}' } ] : [], scFor: [], dcImport: [] }, own: {}, inHelmet: false, inFor: false, ref: null, hooks: {}, events: [], words: '', srcLine: id }, logic: { holes: {}, ...extra }, surfaces: [], instances: [], fingerprint: {} } ];
	const factRecord = { client: 'fixture-client', sources: {}, surfaces: {}, elements: Object.fromEntries( [ ...rows.map( ( [ id, up, tag, , gate ] ) => entry( id, up, tag, gate ) ), entry( 20, 2, 'sc-if', null, { width: { w: '<', n } } ), entry( 21, 2, 'sc-if', null, { width: { w: '>=', n } } ), entry( 22, 6, 'sc-if', null, { width: { w: '>=', n } } ) ] ) };
	const menuItems = [ { region: 'header', menu: 'header', splitAfter: { label: 'Makers' }, items: [ { label: 'Frames' }, { label: 'Makers' }, { label: 'Our story', splitItem: true }, { label: 'Support', splitItem: true } ] } ];
	const r = proposeSkeleton( { inventory: { checks: {}, source: 'fixture', root: 'header', generated: 'fixture', elements }, facts: loadFacts( { db, client: 'fixture-client', repo: REPO } ), surface: 'fixture', surfaceKind: 'header', factRecord, openers: {}, draftLinks: { menuItems }, db } );
	const flat = ( list ) => list.flatMap( ( x ) => [ x, ...flat( x.innerBlocks || [] ) ] );
	return { skeleton: r.skeleton, navs: flat( r.skeleton ).filter( ( x ) => 'sgs/nav-bar-menu' === x.name ), flat };
}

test( 'MUST FAIL: both halves of the menu collapse at the draft\'s 1060, and the skeleton marks no move', () => {
	const { navs } = header( 1060 );
	assert.deepEqual( navs.map( ( x ) => [ x.attributes.collapsePoint, x.draftBreakpointSnap ] ), [ [ 1060, undefined ], [ 1060, undefined ] ] );
	assert.deepEqual( header( 1200 ).navs.map( ( x ) => [ x.attributes.collapsePoint, x.draftBreakpointSnap ] ), [ [ 1200, undefined ], [ 1200, undefined ] ] );
} );

test( 'MUST FAIL: Fill writes no breakpoint-snap ledger entry for the 1060 collapse point, and the built tree keeps 1060', () => {
	const { skeleton, flat } = header( 1060 );
	const tree = cleanTree( skeleton );
	const built = flat( tree );
	const nodes = skeletonNodes( skeleton );
	const r = widthGateWrites( { nodes, flat: built, refOf: ( x ) => `ref-${ built.indexOf( x ) }`, facts: null, db, scope: 'header', entries: [], date: '2026-12-09' } );
	assert.deepEqual( r.ledger, [] );
	assert.deepEqual( built.filter( ( x ) => 'sgs/nav-bar-menu' === x.name ).map( ( x ) => x.attributes.collapsePoint ), [ 1060, 1060 ] );
} );
