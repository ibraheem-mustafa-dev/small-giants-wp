// The content band in Fill's unread list (Spec 48 FR-48-101): a block on the container wrapper draws one draft element as its root
// and its content band, so where the look holds the two as one box the band's settings were judged with the root and are not
// listed unread (lib/fill-unread.mjs::unreadOf).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { unreadOf } from '../lib/fill-unread.mjs';
import { widthLadderWrites } from '../lib/fill-width-ladder.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs, refOf } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const BAND = '.sgs-container__inner';
const ITEM = `${ BAND } > p:nth-of-type(1)`;
const ZERO = Object.fromEntries( [ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `padding-${ s }`, '0px' ], [ `margin-${ s }`, '0px' ], [ `border-${ s }-width`, '0px' ] ] ) );
const PAINT = { display: 'grid', color: 'rgb(20, 20, 20)', 'font-size': '13px', width: 'auto', height: 'auto', ...ZERO, 'grid-auto-rows': 'auto', 'justify-items': 'normal', 'align-content': 'normal', 'justify-content': 'normal' };
const tiers = ( over = {} ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT, ...over } ] ) );
const setting = ( slot, property ) => ( { slot, slots: [ slot ], reaches: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const calOf = ( band = {} ) => ( {
	block: 'sgs/container', contentBand: BAND,
	elements: { '': tiers(), [ BAND ]: tiers( { width: '100%', ...band } ), [ ITEM ]: tiers() },
	settings: { padding: setting( BAND, 'padding' ), contentWidth: setting( BAND, 'max-width' ), gridAutoRows: setting( BAND, 'grid-auto-rows' ), justifyItems: setting( BAND, 'justify-items' ), alignContent: setting( BAND, 'align-content' ), justifyContent: setting( BAND, 'justify-content' ), flexWrap: setting( BAND, 'flex-wrap' ), gridItemPadding: setting( ITEM, 'padding' ), minHeight: setting( '', 'min-height' ) },
	presence: {}, text: {}, discovered: {},
} );

// One container whose draft element paints `styles` (or styles( width )); the attributes after Fill's walk and the width ladder.
function run( styles, { band = {}, gutter = null } = {} ) {
	const at = ( w ) => ( 'function' === typeof styles ? styles( w ) : styles );
	const sk = [ { name: 'sgs/container', draftRef: 'section', attributes: {} } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const nodes = skeletonNodes( sk );
	const cal = calOf( band );
	const reads = { widths: Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': { styles: { ...PAINT, ...at( w ) }, layoutDisplay: 'grid', layoutChildren: 3, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 20 }, inFlow: true, words: '', href: null } } ] ) ), declared: Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': { ...at( w ) } } ] ) ), sweep: {}, sweepWidths: [], origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: gutter ? { gutter } : {} } }, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const ladder = widthLadderWrites( { earlier: [], nodes, flat: tree, refOf, reads, db, unmapped: out.unmapped, calFor: () => cal, scope: 'fx' } );
	return { attrs: tree[ 0 ].attributes, unread: out.unread.flatMap( ( u ) => u.settings ), left: ladder.unmapped.map( ( u ) => u.property ), css: tree[ 0 ].attributes.sgsCustomCss };
}

test( 'MUST FAIL: the band the draft root is also read as is not listed unread; the children\'s settings still are', () => {
	const { unread } = run( { 'justify-content': 'center' } );
	assert.ok( unread.includes( 'gridItemPadding' ), 'a setting of the band\'s children is another element' );
	assert.deepEqual( [ 'gridAutoRows', 'justifyItems', 'alignContent', 'flexWrap' ].filter( ( a ) => unread.includes( a ) ), [] );
} );

const unread = ( cal, slots ) => unreadOf( { db, block: 'sgs/container', cal, slots } ).filter( ( u ) => 'element' === u.kind ).flatMap( ( u ) => u.settings );

test( 'negative controls: a band that is another box, a block with no band and a root never read leave the settings of the band listed', () => {
	const cal = calOf();
	assert.ok( ! unread( cal, [ '' ] ).includes( 'alignContent' ), 'control: one box with the root' );
	assert.ok( ! unread( calOf( { width: '600px' } ), [ '' ] ).includes( 'alignContent' ), 'control: a narrower band centred in the root is still the draft element (declaredOneBox)' );
	assert.ok( unread( calOf( { 'margin-top': '24px' } ), [ '' ] ).includes( 'alignContent' ), 'a band set apart from the root by its own margin is another box' );
	assert.ok( unread( { ...cal, contentBand: undefined }, [ '' ] ).includes( 'alignContent' ), 'no band named' );
	assert.ok( unread( cal, [ ITEM ] ).includes( 'alignContent' ), 'the root was not read' );
} );
