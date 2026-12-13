// A tie between settings that paint one property on different parts of a block goes by the framework database's placements
// (lib/resolve-placement.mjs). The Eye Care header's menu links draw `padding: 6px 0`: itemPadding paints the link's padding, and
// submenuCaretGap paints `gap` on the link and `padding` on the caret button beside it. The setting record lists both properties for
// every element the setting paints, so Fill refused the side paddings as "ambiguous: itemPadding, submenuCaretGap all paint
// padding-right" and wrote only top and bottom: the clone's links kept the block's 12px side padding (EC-001). The record read here
// is the fixture of each client with the live record's property list for the caret gap (gap and padding).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { placedOn } from '../lib/resolve-placement.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const BLOCK = 'sgs/nav-bar-menu';
const LINK = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(1) > .sgs-nav-bar-menu__link';
const SUBTOGGLE = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(2) > .sgs-nav-bar-menu__submenu-root > .sgs-nav-bar-menu__subtoggle';
const ALL = [ 375, 768, 1440 ];
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 100, h: 30 }, inFlow: true, words: 'Sunglasses', href: null, layoutDisplay: 'flex', layoutChildren: 1, el: '0.2' } );

// The fixture record, its caret gap listing the properties the live record lists for it.
function recordOf( client ) {
	const cal = structuredClone( loadCalibration( FIXTURE_RECORDS, BLOCK, client ) );
	cal.settings.submenuCaretGap.properties = [ 'gap', 'padding' ];
	return cal;
}

function run( { client, styles, slot = LINK } ) {
	const cal = recordOf( client );
	const skeleton = [ { name: BLOCK, draftRef: 'nav', draftSlots: { [ slot ]: 'link' }, attributes: {}, innerBlocks: [] } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const widths = Object.fromEntries( ALL.map( ( w ) => [ w, { '0:': snap( { display: 'flex' } ), [ `0:${ slot }` ]: snap( { display: 'flex', ...styles } ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( ALL.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}
const ambiguous = ( out ) => ( out.unmapped ?? [] ).filter( ( u ) => /^padding/.test( u.property ) && /^ambiguous/.test( u.reason ) );
const SIDES = { 'padding-top': '6px', 'padding-bottom': '6px', 'padding-left': '0px', 'padding-right': '0px' };

for ( const client of [ 'eye-care-ward-end', 'mamas-munches-redesign', 'indus-foods' ] ) {
	test( `${ client }: a menu link with padding 6px 0 is written whole to itemPadding, not refused as ambiguous with the caret gap`, () => {
		const { attrs, out } = run( { client, styles: SIDES } );
		assert.deepEqual( attrs.itemPadding?.desktop, { top: '6px', right: '0px', bottom: '6px', left: '0px' } );
		assert.deepEqual( ambiguous( out ), [] );
	} );
}

test( 'a link whose side padding is 14px is written 14px on both sides', () => {
	const { attrs } = run( { client: 'eye-care-ward-end', styles: { ...SIDES, 'padding-left': '14px', 'padding-right': '14px' } } );
	assert.deepEqual( attrs.itemPadding?.desktop, { top: '6px', right: '14px', bottom: '6px', left: '14px' } );
} );

test( 'control: on the caret button both settings paint padding, so the tie is not broken by placement', () => {
	const rows = [ { attr_name: 'itemPadding' }, { attr_name: 'submenuCaretGap' } ];
	assert.deepEqual( placedOn( rows, { db, block: BLOCK, slot: SUBTOGGLE, names: [ 'padding', 'padding-right' ] } ).map( ( r ) => r.attr_name ), [ 'itemPadding', 'submenuCaretGap' ] );
} );

test( 'on the menu link, padding goes to itemPadding and gap to the caret gap', () => {
	const rows = [ { attr_name: 'itemPadding' }, { attr_name: 'submenuCaretGap' } ];
	assert.deepEqual( placedOn( rows, { db, block: BLOCK, slot: LINK, names: [ 'padding', 'padding-right' ] } ).map( ( r ) => r.attr_name ), [ 'itemPadding' ] );
	assert.deepEqual( placedOn( rows, { db, block: BLOCK, slot: LINK, names: [ 'gap', 'column-gap' ] } ).map( ( r ) => r.attr_name ), [ 'submenuCaretGap' ] );
} );

test( 'control: a setting with no placement on the part stays a candidate, and the rows are unchanged when none would remain', () => {
	const rows = [ { attr_name: 'itemPadding' }, { attr_name: 'noSuchSetting' } ];
	assert.equal( placedOn( rows, { db, block: BLOCK, slot: LINK, names: [ 'gap' ] } ).length, 1, 'the unplaced one stays' );
	const same = [ { attr_name: 'itemPadding' }, { attr_name: 'submenuCaretGap' } ];
	assert.equal( placedOn( same, { db, block: BLOCK, slot: LINK, names: [ 'opacity' ] } ), same );
	assert.equal( placedOn( same, { db, block: BLOCK, slot: '', names: [ 'padding' ] } ), same, 'a root slot has no part' );
} );
