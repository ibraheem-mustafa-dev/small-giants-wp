// Where a width-capped box sits (lib/fill-capped-place.mjs, Spec 48 FR-48-8, R-47-5): a cap whose setting also centres the box is
// answered with the draft's own place, per device, through Fill with the real framework database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeAt, placeSetting, laysOut } from '../lib/fill-capped-place.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const DEFAULT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'max-width': 'none', 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '0px', 'margin-bottom': '0px' };
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], ...extra } );
const calOf = ( block, effects ) => ( { block, elements: { '': tiers( DEFAULT ) }, settings: { maxWidth: setting( 'max-width', { effects } ), margin: setting( 'margin' ) } } );

// A parent holding one capped box. margins( w ) -> { left, right, declared }; parent: the draft parent's display.
// parentAt: where the parent node's element is drawn ({ y, h }), when it is not the box holding the capped element (a closed
// accordion copy whose answer reads the open copy's element).
function run( margins, { block = 'sgs/text', parent = 'block', effects = [ '|margin' ], drop = [], parentAt = { y: 0, h: 400 }, inFlow, parentStyles = {} } = {} ) {
	const skel = [ { name: 'sgs/container', draftRef: '.p', attributes: {}, innerBlocks: [ { name: block, draftRef: '.b', attributes: {} } ] } ];
	const snap = ( styles, rect ) => ( { rect, styles: { ...DEFAULT, ...styles }, layoutDisplay: styles.display ?? 'block', layoutChildren: 1 } );
	const widths = Object.fromEntries( THREE.map( ( w ) => {
		const m = margins( w );
		return [ w, { '0:': snap( { display: 'function' === typeof parent ? parent( w ) : parent, ...parentStyles }, { x: 0, ...parentAt, w } ), '1:': { ...snap( { 'max-width': '300px', 'margin-left': m.left, 'margin-right': m.right }, { x: parseFloat( m.left ), y: 0, w: 300, h: 100 } ), ...( undefined === inFlow ? {} : { inFlow } ) } } ];
	} ) );
	const declared = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': { 'max-width': '300px', ...( margins( w ).declared || {} ) } } ] ) );
	const cal = { 'sgs/container': calOf( 'sgs/container', [ '|margin' ] ), [ block ]: calOf( block, effects ) };
	drop.forEach( ( a ) => delete cal[ block ].settings[ a ] );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	const out = fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => cal[ b ] ?? null, ledger: [], ledgerStates: [], rawSnapshot: null } );
	return { box: tree[ 0 ].innerBlocks[ 0 ].attributes, ...out };
}
const flush = () => ( { left: '0px', right: '0px' } );
const auto = ( px ) => ( { left: px, right: px, declared: { 'margin-left': 'auto', 'margin-right': 'auto' } } );
const end = () => ( { left: '75px', right: '0px', declared: { 'margin-left': 'auto' } } );

test( 'MUST FAIL: a capped paragraph the draft leaves at the start edge is written left, not centred by its cap', () => {
	const r = run( flush );
	assert.equal( r.box.maxWidth.desktop, '300px' );
	assert.deepEqual( r.box.maxWidthAlign, { desktop: 'left' } );
	assert.equal( ( r.settled || [] ).some( ( s ) => 'margin-left' === s.property && 'equal' === s.reason && /-1$/.test( s.node ) ), false, 'the margin is no longer judged equal to the uncapped look' );
	assert.equal( r.unread.some( ( u ) => /maxWidthAlign/.test( JSON.stringify( u ) ) ), false );
} );

test( 'MUST FAIL: the place is per device, and a box pushed to the end is right', () => {
	assert.deepEqual( run( end ).box.maxWidthAlign, { desktop: 'right' } );
	assert.deepEqual( run( ( w ) => ( 1440 === w ? flush() : auto( '37px' ) ) ).box.maxWidthAlign, { desktop: 'left', tablet: 'centre' } );
	assert.deepEqual( run( ( w ) => ( 375 === w ? flush() : auto( '37px' ) ) ).box.maxWidthAlign, { mobile: 'left' } );
} );

test( 'MUST FAIL: a block with no position setting takes 0 side margins, and with no margin setting either the row is raised', () => {
	const r = run( flush, { block: 'sgs/container' } );
	assert.equal( 'maxWidthAlign' in r.box, false );
	assert.deepEqual( [ r.box.margin.desktop?.left ?? r.box.margin.left, r.box.margin.desktop?.right ?? r.box.margin.right ], [ '0px', '0px' ] );
	const pushed = run( end, { block: 'sgs/container' } ).box.margin;
	assert.deepEqual( [ pushed.desktop?.left ?? pushed.left, pushed.desktop?.right ?? pushed.right ], [ undefined, '0px' ], 'a box at the end keeps the automatic left margin' );
	const none = run( flush, { block: 'sgs/info-box', drop: [ 'margin' ] } );
	assert.deepEqual( none.unmapped.filter( ( u ) => /^no-setting: maxWidth centres the capped box and no setting of sgs\/info-box places it at the left edge/.test( u.reason ) ).map( ( u ) => u.property ), [ 'margin-left', 'margin-right' ] );
} );

test( "MUST FAIL: a capped item a flex or grid parent places at the start takes 0px margins, never the cap's centring or the position setting's left", () => {
	for ( const parent of [ 'flex', 'grid', 'inline-flex' ] ) {
		const box = run( flush, { block: 'sgs/container', parent } ).box;
		assert.deepEqual( [ box.margin.desktop?.left ?? box.margin.left, box.margin.desktop?.right ?? box.margin.right ], [ '0px', '0px' ], parent );
		const text = run( flush, { parent } ).box;
		assert.equal( 'maxWidthAlign' in text, false, `${ parent }: the position setting's left takes the free space on the right` );
		assert.deepEqual( [ text.margin.desktop?.left ?? text.margin.left, text.margin.desktop?.right ?? text.margin.right ], [ '0px', '0px' ], parent );
	}
	// A parent that lays the box out at one device only still rules out the position setting's left there.
	const mixed = run( flush, { parent: ( w ) => ( 375 === w ? 'flex' : 'block' ) } ).box;
	assert.equal( 'maxWidthAlign' in mixed, false );
	assert.equal( mixed.margin.desktop?.left ?? mixed.margin.left, '0px' );
	// Negative controls: an item the draft centres or pushes to the end in a flex parent keeps the setting's own place.
	assert.equal( 'maxWidthAlign' in run( () => auto( '37px' ), { parent: 'flex' } ).box, false );
	assert.deepEqual( run( end, { parent: 'flex' } ).box.maxWidthAlign, { desktop: 'right' } );
} );

test( 'negative controls: a centred box, a cap that centres nothing and a box with its own margins are left alone', () => {
	assert.equal( 'maxWidthAlign' in run( () => auto( '37px' ) ).box, false );
	assert.equal( 'maxWidthAlign' in run( () => auto( '0px' ) ).box, false, 'a cap that does not bind at a width still centres by its auto margins' );
	assert.equal( 'maxWidthAlign' in run( flush, { effects: [] } ).box, false );
	assert.equal( 'maxWidthAlign' in run( () => ( { left: '20px', right: '0px', declared: { 'margin-left': '20px' } } ) ).box, false );
	assert.equal( 'maxWidthAlign' in run( ( w ) => ( 1440 === w ? { left: '20px', right: '0px', declared: { 'margin-left': '20px' } } : flush() ) ).box, false, 'margins the look pass wrote for one device hold the others too' );
} );

test( 'placeAt and placeSetting: what the draft shows and the setting that holds it', () => {
	const snap = ( left, right ) => ( { styles: { 'margin-left': left, 'margin-right': right } } );
	assert.equal( placeAt( { snap: snap( '40px', '40px' ), parentDisplay: 'block' } ), 'centre', 'equal margins centre, declared or not' );
	assert.equal( placeAt( { snap: snap( '40px', '0px' ), parentDisplay: 'block' } ), null, 'a plain left margin is no place' );
	assert.equal( placeAt( { snap: { missing: true }, parentDisplay: 'block' } ), null );
	assert.equal( placeAt( { snap: snap( '0px', '0px' ) } ), 'left', "the parent's display no longer hides the place" );
	assert.equal( laysOut( 'inline-flex' ), true );
	assert.equal( laysOut( 'grid' ), true );
	assert.equal( laysOut( 'block' ), false );
	assert.equal( laysOut( undefined ), false );
	assert.deepEqual( placeSetting( db, 'sgs/text' ), { attr: 'maxWidthAlign', words: { left: 'left', centre: 'centre', right: 'right' } } );
	assert.equal( placeSetting( db, 'sgs/container' ), null );
	assert.equal( placeSetting( db, 'sgs/accordion' ), null, 'a position setting of an inner part never places the root' );
} );

test( "MUST FAIL: a capped box read from another copy's element, outside its parent node's, is placed from its own margins", () => {
	// A closed accordion item draws only its header (a flex row), and its answer reads the open item's answer, below it.
	const closed = run( flush, { parent: 'flex', parentAt: { y: 600, h: 60 } } );
	assert.deepEqual( closed.box.maxWidthAlign, { desktop: 'left' }, "the closed copy's answer opens at the start edge, as the open one" );
	for ( const parentAt of [ { y: -200, h: 60 }, { x: 2000, y: 0, h: 400 }, { x: -3000, y: 0, h: 400 } ] ) {
		assert.deepEqual( run( flush, { parent: 'flex', parentAt } ).box.maxWidthAlign, { desktop: 'left' }, `apart on any side: ${ JSON.stringify( parentAt ) }` );
	}
	// Negative controls: a flex parent sharing area with the box still places it (0px margins, never the position setting), as it
	// does an out-of-flow box or with no size.
	const placed = run( flush, { parent: 'flex', parentAt: { y: 50, h: 10 } } ).box;
	assert.equal( 'maxWidthAlign' in placed, false, 'a parent sharing area holds the box' );
	assert.equal( placed.margin.desktop?.left ?? placed.margin.left, '0px' );
	assert.equal( 'maxWidthAlign' in run( flush, { parent: 'flex', parentAt: { y: 100, h: 60 } } ).box, true, "a parent that only touches the box's edge shares no area" );
	assert.equal( 'maxWidthAlign' in run( flush, { parent: 'flex', parentAt: { y: 600, h: 60 }, inFlow: false } ).box, false, 'a box out of flow may sit outside its parent, which still lays it out' );
	assert.equal( 'maxWidthAlign' in run( flush, { parent: 'flex', parentAt: { y: 600, h: 0 } } ).box, false, 'a parent with no size is never apart' );
} );

test( 'MUST FAIL: a parent that clips or scrolls its content still lays out a child it hides past its edge', () => {
	// A carousel track (flex, overflow hidden or auto) holds slides drawn beyond its box: the track still lays them out.
	for ( const [ p, v ] of [ [ 'overflow-x', 'hidden' ], [ 'overflow-x', 'auto' ], [ 'overflow-y', 'scroll' ], [ 'overflow-x', 'clip' ] ] ) {
		const slide = run( flush, { parent: 'flex', parentAt: { x: -3000, y: 0, h: 400 }, parentStyles: { [ p ]: v } } );
		assert.equal( 'maxWidthAlign' in slide.box, false, `a ${ p }: ${ v } parent keeps its flex display for a box past its edge` );
	}
	// Negative control: visible overflow on both axes is no clip, so a box outside stays outside.
	const open = run( flush, { parent: 'flex', parentAt: { x: -3000, y: 0, h: 400 }, parentStyles: { 'overflow-x': 'visible', 'overflow-y': 'visible' } } );
	assert.deepEqual( open.box.maxWidthAlign, { desktop: 'left' } );
} );
