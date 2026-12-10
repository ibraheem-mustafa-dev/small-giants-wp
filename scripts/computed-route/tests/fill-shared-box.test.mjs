// A part the draft draws as the same box as the block's root (lib/fill-shared-box.mjs, Spec 48 FR-48-8, EC-019): a draft link
// that is both the card and the shape is one element, which Fill read as a used width (nothing written) and a root
// `min-height` (Custom CSS), so the clone's shape kept the block's own size inside a stretched root. A Site Info row child is
// the same case (lib/fill-row-lift.mjs::liftChildren places it) and its glyph's size goes to iconSize (a guard: it held before).
// Through Fill with the real framework database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedBoxSetting } from '../lib/fill-shared-box.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree, expandSiteInfoRows } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const SHAPE = '.sgs-icon__shape';
const GLYPH = '.sgs-icon__shape > .sgs-icon__glyph';
const BOX = { display: 'inline-flex', width: '44px', height: '44px', 'min-height': '0px',  color: 'rgb(20, 20, 20)', 'font-size': '16px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const at = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], ...extra } );
// sgs/icon's calibration as the real one has it: the shape is the root's box, the glyph is its own element, shapeSize paints the shape.
const iconCal = ( { shape = BOX, drop = [] } = {} ) => {
	const cal = {
		block: 'sgs/icon',
		elements: { '': tiers( BOX ), [ SHAPE ]: tiers( shape ), [ GLYPH ]: tiers( { display: 'flex', width: '24px', height: '24px' } ) },
		settings: { shapeSize: at( SHAPE, 'height', { properties: [ 'height', 'width' ] } ), iconSize: at( GLYPH, 'font-size', { properties: [ 'font-size', 'width' ] } ), iconColour: at( SHAPE, 'color' ) },
		discovered: {},
	};
	drop.forEach( ( a ) => delete cal.settings[ a ] );
	return cal;
};
const snap = ( styles, rect ) => ( { rect, styles: { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', ...styles }, layoutDisplay: 'block', layoutChildren: 1 } );

// A column holding one icon. The draft's icon box is `w` wide x `boxH` high, declaring `declared`.
function run( { attrs = { sgsChildSizing: { desktop: 'fill' } }, boxW = ( w ) => w - 48, boxH = () => 46, declared = { 'min-height': '46px' }, cal = iconCal() } = {} ) {
	const skel = [ { name: 'sgs/container', draftRef: '.p', attributes: { layout: 'stack' }, innerBlocks: [ { name: 'sgs/icon', draftRef: '.i', attributes: { ...attrs } } ] } ];
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': snap( { display: 'flex', 'flex-direction': 'column', 'padding-left': '24px', 'padding-right': '24px' }, { x: 0, y: 0, w, h: 400 } ),
		'1:': snap( { display: 'flex', 'min-height': 'function' === typeof declared ? declared( w )[ 'min-height' ] ?? '0px' : declared[ 'min-height' ] ?? '0px' }, { x: 24, y: 0, w: boxW( w ), h: boxH( w ) } ),
	} ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': { ...( 'function' === typeof declared ? declared( w ) : declared ) } } ] ) );
	const container = { block: 'sgs/container', elements: { '': tiers( { display: 'block', width: 'auto' } ) }, settings: {} };
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/icon' === b ? cal : container ), ledger: [], ledgerStates: [], rawSnapshot: null } );
	return { icon: tree[ 0 ].innerBlocks[ 0 ].attributes, ...out };
}
const minHeightRows = ( r ) => r.unmapped.filter( ( u ) => 'min-height' === u.property && '' === ( u.slot ?? '' ) && 'sgs/icon' === u.block );

test( 'the setting that is the root\'s own box is found from the calibration, never by name', () => {
	assert.deepEqual( sharedBoxSetting( { db }, { name: 'sgs/icon' }, iconCal() ), { attr: 'shapeSize', slot: SHAPE } );
	assert.equal( sharedBoxSetting( { db }, { name: 'sgs/icon' }, iconCal( { drop: [ 'shapeSize' ] } ) ), null, 'no size setting calibrated on a part' );
	assert.equal( sharedBoxSetting( { db }, { name: 'sgs/icon' }, iconCal( { shape: { ...BOX, width: '60px' } } ) ), null, 'a shape that is not the root\'s box' );
} );

test( 'MUST FAIL: a root whose cell the layout hands to the shape takes the shape width 100%', () => {
	const r = run();
	assert.deepEqual( r.icon.shapeSize?.desktop?.width, '100%' );
	assert.equal( r.writes.find( ( w ) => 'shapeSize' === w.attr && 'width' === w.prop )?.how, 'shared-box' );
} );

test( 'MUST FAIL: a declared min-height the box is exactly as tall as is the shape height, and no Custom CSS row is left for it', () => {
	const r = run();
	assert.equal( r.icon.shapeSize?.desktop?.height, '46px' );
	assert.equal( r.icon.shapeSizeLinked, false, 'the height follows the width while the link switch is on' );
	assert.deepEqual( minHeightRows( r ), [], 'the min-height row is held by shapeSize' );
} );

test( 'negative controls: nothing is written when the draft does not show one box with a held size', () => {
	const none = ( r ) => ! r.icon.shapeSize;
	assert.ok( none( run( { attrs: {} } ) ) || undefined === run( { attrs: {} } ).icon.shapeSize?.desktop?.width, 'a block whose child sizing is not fill: no width' );
	assert.equal( run( { attrs: {} } ).icon.shapeSize?.desktop?.width, undefined );
	assert.equal( run( { declared: { width: '200px', 'min-height': '46px' } } ).icon.shapeSize?.desktop?.width, undefined, 'a declared width is the declared path' );
	assert.equal( run( { boxH: () => 62 } ).icon.shapeSize?.desktop?.height, undefined, 'content raised the box above the minimum' );
	assert.equal( run( { boxH: ( w ) => ( 375 === w ? 46 : 52 ) } ).icon.shapeSize?.desktop?.height, undefined, 'a box that is not the minimum at every width' );
	assert.equal( run( { declared: ( w ) => ( { 'min-height': 375 === w ? '46px' : '52px' } ), boxH: ( w ) => ( 375 === w ? 46 : 52 ) } ).icon.shapeSize?.desktop?.height, undefined, 'a minimum that differs by width is not one value' );
	assert.equal( run( { declared: ( w ) => ( { 'min-height': 375 === w ? '46px' : '40px' } ), boxH: () => 46 } ).icon.shapeSize?.desktop?.height, undefined, 'a box as tall as the first width\'s minimum, but other widths declare another' );
	assert.equal( run( { declared: {} } ).icon.shapeSize?.desktop?.height, undefined, 'no declared height' );
	assert.equal( none( run( { cal: iconCal( { shape: { ...BOX, width: '60px' } } ) } ) ), true, 'a shape that is not the root\'s box' );
	assert.equal( none( run( { cal: iconCal( { drop: [ 'shapeSize' ] } ) } ) ), true, 'a block with no size setting on the part' );
} );

test( 'a size the tree already holds on the same axis is not written over, and another axis merges', () => {
	const held = run( { attrs: { sgsChildSizing: { desktop: 'fill' }, shapeSize: { desktop: { width: '60px', height: '50px' } }, shapeSizeLinked: false } } );
	assert.deepEqual( held.icon.shapeSize, { desktop: { width: '60px', height: '50px' } } );
	const merged = run( { attrs: { sgsChildSizing: { desktop: 'fill' }, shapeSize: { desktop: { width: '100%' } } } } );
	assert.equal( merged.icon.shapeSize.desktop.width, '100%' );
	assert.equal( merged.icon.shapeSize.desktop.height, '46px', 'the other axis is added' );
} );

// The footer row: three brand links, each a root that is also the shape, 102px wide and 46px high, holding an 18px glyph.
const ROW_BOX = { display: 'flex', width: '102px', 'min-height': '46px', 'background-color': 'rgb(255, 255, 255)' };
function runRow( { glyphW = () => '18px', rowChild = { sgsChildSizing: { desktop: 'fill' } }, declaredW = () => '' } = {} ) {
	const skeleton = expandSiteInfoRows( [ { name: 'sgs/social-icons', attributes: {}, draftRef: '.row', siteInfoRow: [ 'instagram', 'google' ], childRefs: { instagram: 'a.ig', google: 'a.gg' }, childAttributes: rowChild } ] );
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'footer' );
	const glyphTarget = ( i ) => nodes[ i ].targets.find( ( t ) => '' !== t.slot );
	const byWidth = () => ( {
		'0:': snap( { display: 'flex', gap: '10px' }, { x: 0, y: 0, w: 300, h: 60 } ),
		...Object.fromEntries( [ 1, 2 ].flatMap( ( i ) => [ [ `${ i }:`, snap( { ...ROW_BOX, 'min-height': '46px' }, { x: 0, y: 0, w: 102, h: 46 } ) ], [ glyphTarget( i ).id, snap( { width: glyphW( i ) }, { x: 0, y: 0, w: 18, h: 18 } ) ] ] ) ),
	} );
	const declared = Object.fromEntries( THREE.map( ( w ) => [ w, Object.fromEntries( [ 1, 2 ].flatMap( ( i ) => [ [ `${ i }:`, { 'min-height': '46px', ...( declaredW( i ) ? { width: declaredW( i ) } : {} ) } ], [ glyphTarget( i ).id, { width: glyphW( i ) } ] ] ) ) ] ) );
	const reads = { widths: Object.fromEntries( THREE.map( ( w ) => [ w, byWidth() ] ) ), declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const rowCal = { block: 'sgs/social-icons', elements: { '': tiers( { display: 'flex', gap: '20px' } ) }, settings: {}, discovered: {} };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/icon' === b ? iconCal() : rowCal ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { icons: tree[ 0 ].innerBlocks.map( ( c ) => c.attributes ), ...out };
}

test( 'a row child\'s 18px glyph is the glyph\'s iconSize, never the shape\'s height (holds at the branch base too: the fault was not reproduced there)', () => {
	const r = runRow();
	for ( const icon of r.icons ) {
		assert.notEqual( icon.shapeSize?.desktop?.height, '18px', 'the 18px svg is not the shape\'s height' );
		assert.deepEqual( icon.iconSize, { desktop: '18px' } );
	}
	assert.ok( ! r.unmapped.some( ( u ) => 'width' === u.property && /^ambiguous: iconSize, shapeSize/.test( u.reason ) ), 'no ambiguity row for the glyph width' );
} );

test( 'MUST FAIL: a row child whose shape is its root takes the shape width and height, with no root min-height row', () => {
	const r = runRow();
	for ( const icon of r.icons ) {
		assert.equal( icon.shapeSize?.desktop?.width, '100%' );
		assert.equal( icon.shapeSize?.desktop?.height, '46px' );
		assert.equal( icon.shapeSizeLinked, false );
	}
	assert.deepEqual( minHeightRows( r ), [] );
	assert.equal( runRow( { rowChild: {} } ).icons[ 0 ].shapeSize?.desktop?.width, undefined, 'negative: no fill sizing, no width' );
} );
