// An inherited property Fill writes on a part of a block reaches the parts inside it (lib/fill-part-inherit.mjs). The Mama's
// drawer menu wrote `itemFontFamily` (the heading font) on each row's link and then judged the arrow inside the link equal, against
// the font the node's root showed before the pass: `itemTrailingIconFontFamily` was never written and the arrow showed the heading
// font where the draft's arrow is the body font. The part now takes the value the part above it was written as, whichever of the two
// the skeleton lists first. No site, no browser.
// Mutation list: tests/fill-part-inherit.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { baselineSourceFn, BASELINE_SOURCES } from '../lib/fill-resolve-state.mjs';
import { partsAbove, partWritten, recordPartPaint } from '../lib/fill-part-inherit.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const BLOCK = 'sgs/nav-drawer-menu';
const LINK = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const ICON = `${ LINK } > .sgs-nav-drawer-menu__trailing-icon`;
const DEEP = `${ ICON } > .sgs-nav-drawer-menu__deep`;
const BODY = 'Karla, system-ui, sans-serif';
const SERIF = '"Young Serif", Georgia, serif';
const PAINT = { _parentDisplay: 'block', display: 'block', 'font-family': BODY, color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'padding-left': '0px', 'outline-style': 'none', 'outline-width': '0px', 'outline-color': 'rgb(0, 0, 0)' };
const loose = ( p ) => p.replace( /:nth-of-type\(\d+\)/g, '' );

// The block's look: the root, the link and the arrow inside it, with the two font-family settings each painting its own part.
const calFor = ( { own = {} } = {} ) => ( {
	block: BLOCK,
	elements: Object.fromEntries( [ '', loose( LINK ), loose( ICON ), loose( DEEP ) ].map( ( s ) => [ s, Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT, ...( own[ s ] ?? {} ) } ] ) ) ] ) ),
	settings: {
		itemFontFamily: { slot: loose( LINK ), slots: [ loose( LINK ) ], property: 'font-family', state: null, reachedAt: THREE, effects: [] },
		itemTrailingIconFontFamily: { slot: loose( ICON ), slots: [ loose( ICON ) ], property: 'font-family', state: null, reachedAt: THREE, effects: [] },
		ornamentTextFontFamily: { slot: loose( DEEP ), slots: [ loose( DEEP ) ], property: 'font-family', state: null, reachedAt: THREE, effects: [] },
	},
	discovered: {},
} );

const read = ( styles ) => ( { styles: { ...PAINT, ...styles }, layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );

// One or more menu nodes, each read at the root, the link and the arrow. `menus`: [ { link, icon, listIconFirst } ] font families.
function run( menus, { cal = calFor(), iconFirst = false, listed = null } = {} ) {
	const slotOf = { [ LINK ]: `.l`, [ ICON ]: `.i`, [ DEEP ]: `.d` };
	const order = listed ?? ( iconFirst ? [ ICON, LINK ] : [ LINK, ICON ] );
	const skeleton = menus.map( ( m, i ) => ( { name: BLOCK, draftRef: `.m${ i }`, attributes: {}, draftSlots: Object.fromEntries( order.map( ( s ) => [ s, `${ slotOf[ s ] }${ i }` ] ) ) } ) );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, Object.fromEntries( menus.flatMap( ( m, i ) => [
		[ `${ i }:`, read( {} ) ],
		[ `${ i }:${ LINK }`, read( { 'font-family': m.link, ...( m.linkColor ? { color: m.linkColor } : {} ) } ) ],
		[ `${ i }:${ ICON }`, read( { 'font-family': m.icon, ...( m.iconColor ? { color: m.iconColor } : {} ) } ) ],
		...( m.deep ? [ [ `${ i }:${ DEEP }`, read( { 'font-family': m.deep } ) ] ] : [] ),
	] ) ) ] ) );
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const wrote = ( out, node, attr ) => out.writes.filter( ( w ) => w.node.endsWith( `-${ node }` ) && w.attr === attr );
const equalRow = ( out, node, slot, property ) => out.settled.find( ( r ) => 'equal' === r.reason && r.property === property && r.node.endsWith( `-${ node }` ) && r.slot === slot );

test( 'MUST FAIL before the fix: a part below a part written as the heading font is judged against that font, so its own setting is written', () => {
	const out = run( [ { link: SERIF, icon: BODY } ] );
	assert.equal( wrote( out, 0, 'itemFontFamily' ).length, 1, 'the link\'s font is written on the link setting' );
	assert.equal( wrote( out, 0, 'itemTrailingIconFontFamily' ).length, 1, 'the arrow, drawn in the body font under a heading-font link, is written on its own setting' );
	assert.equal( equalRow( out, 0, ICON, 'font-family' ), undefined, 'the arrow is not judged equal to the root\'s body font' );
} );

test( 'MUST FAIL before the fix: the verdict does not depend on which of the two parts the skeleton lists first', () => {
	for ( const iconFirst of [ false, true ] ) {
		const out = run( [ { link: SERIF, icon: BODY } ], { iconFirst } );
		assert.equal( wrote( out, 0, 'itemTrailingIconFontFamily' ).length, 1, `icon first: ${ iconFirst }` );
	}
} );

test( 'MUST FAIL before the fix: a part drawn in the very font the part above was written as needs no setting of its own', () => {
	const out = run( [ { link: SERIF, icon: SERIF } ] );
	assert.equal( wrote( out, 0, 'itemFontFamily' ).length, 1 );
	assert.equal( wrote( out, 0, 'itemTrailingIconFontFamily' ).length, 0, 'the arrow inherits the link\'s font: a second write would only repeat it' );
	assert.ok( BASELINE_SOURCES.includes( 'part-written' ) );
} );

test( 'negative control: the part above is not written (it is equal to the root), so the part below is judged against the root as before', () => {
	const out = run( [ { link: BODY, icon: BODY } ] );
	assert.equal( wrote( out, 0, 'itemFontFamily' ).length, 0 );
	assert.equal( wrote( out, 0, 'itemTrailingIconFontFamily' ).length, 0 );
	assert.equal( equalRow( out, 0, ICON, 'font-family' )?.baseline, 'own-element' );
} );

test( 'negative control: a part written on another node never moves this node\'s baseline', () => {
	// Node 0 writes its link as the heading font; node 1 draws the same link and arrow in the body font and is judged on its own.
	const out = run( [ { link: SERIF, icon: BODY }, { link: BODY, icon: BODY } ] );
	assert.equal( wrote( out, 0, 'itemTrailingIconFontFamily' ).length, 1 );
	assert.equal( wrote( out, 1, 'itemFontFamily' ).length, 0 );
	assert.equal( wrote( out, 1, 'itemTrailingIconFontFamily' ).length, 0 );
	assert.equal( equalRow( out, 1, ICON, 'font-family' )?.baseline, 'own-element' );
} );

// The baseline function over a hand-made state: what a written part gives the slots below it.
const stateOf = ( held ) => {
	const st = { page: () => ( { own: () => false, value: () => undefined } ), flat: [ { attributes: {} } ], nodes: [ { index: 0, parent: null, name: BLOCK } ], db, fixtures: null, shown: new Map( [ [ '0|font-family', { 1440: BODY } ] ] ) };
	held && ( st.shownParts = new Map( [ [ '0|font-family', new Map( [ [ loose( LINK ), { 1440: SERIF } ] ] ) ] ] ) );
	return st;
};

test( 'baselineSourceFn: the nearest written part above the slot answers, a sibling branch and the part itself do not', () => {
	const st = stateOf( true );
	const at = ( slot, cal = calFor(), prop = 'font-family' ) => baselineSourceFn( st, st.nodes[ 0 ], cal, prop )( slot, 1440 );
	assert.deepEqual( at( ICON ), { value: SERIF, source: 'part-written' } );
	assert.deepEqual( at( `${ ICON } > .sgs-nav-drawer-menu__deeper` ), { value: SERIF, source: 'part-written' }, 'two steps below the written part' );
	assert.equal( at( LINK ).value, BODY, 'the written part itself is judged against the root, not against its own write' );
	assert.equal( at( LINK ).source, 'own-element' );
	assert.equal( at( '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__other' ).source, 'own-element', 'a part on another branch of the node' );
	assert.notEqual( at( '' ).source, 'part-written', 'the root reads no part' );
} );

test( 'baselineSourceFn: a non-inherited property and a painted layer never read a written part (negative controls)', () => {
	const st = stateOf( true );
	st.shownParts.set( '0|padding-left', new Map( [ [ loose( LINK ), { 1440: '99px' } ] ] ) );
	const padding = baselineSourceFn( st, st.nodes[ 0 ], calFor(), 'padding-left' )( ICON, 1440 );
	assert.notEqual( padding.source, 'part-written' );
	assert.equal( padding.value, '0px' );
	for ( const layer of [ '::before', '::after' ] ) {
		const r = baselineSourceFn( st, st.nodes[ 0 ], calFor(), 'font-family' )( `${ ICON }${ layer }`, 1440 );
		assert.notEqual( r.source, 'part-written', layer );
	}
} );

test( 'baselineSourceFn: an element calibration never measured, that a setting paints, is left to that setting (negative control)', () => {
	const st = stateOf( true );
	const cal = calFor();
	delete cal.elements[ loose( ICON ) ];
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'font-family' )( ICON, 1440 ), { value: undefined, source: 'context-uncalibrated' } );
} );

test( 'baselineSourceFn: a nearer part of the block\'s own stylesheet beats the written part, a part written nearer beats the stylesheet', () => {
	const st = stateOf( true );
	const mid = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item > .sgs-nav-drawer-menu__link > .sgs-nav-drawer-menu__mid';
	const below = `${ mid } > .sgs-nav-drawer-menu__low`;
	const cal = calFor();
	for ( const s of [ mid, below ] ) {
		cal.elements[ s ] = Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT } ] ) );
	}
	// The stylesheet sets the family on the part between the written link and the slot: it is nearer, so it answers.
	cal.elements[ mid ][ 1440 ] = { ...PAINT, '_own:font-family': 'Mono', _fs: '16px' };
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'font-family' )( below, 1440 ), { value: 'Mono', source: 'block-own' } );
	// The stylesheet sets it on the link itself (a write on the same part replaces it): the written value answers.
	delete cal.elements[ mid ][ 1440 ][ '_own:font-family' ];
	cal.elements[ loose( LINK ) ][ 1440 ] = { ...PAINT, '_own:font-family': 'Mono', _fs: '16px' };
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'font-family' )( below, 1440 ), { value: SERIF, source: 'part-written' } );
	// The slot's own element states its own paint: that is the baseline, whatever is written above it.
	cal.elements[ below ][ 1440 ] = { ...PAINT, '_own:font-family': 'Sans', _fs: '16px' };
	assert.deepEqual( baselineSourceFn( st, st.nodes[ 0 ], cal, 'font-family' )( below, 1440 ), { value: 'Sans', source: 'block-own' } );
} );

test( 'recordPartPaint keeps the first value a part is written as, per width, under the setting\'s painted path with no position', () => {
	const st = {};
	const cal = calFor();
	const res = { writes: [ { attr: 'itemFontFamily' } ], slot: LINK };
	recordPartPaint( { st, rec: { index: 3 }, cal, prop: 'font-family', draft: { 375: SERIF, 1440: SERIF }, widths: [ 1440 ], res } );
	recordPartPaint( { st, rec: { index: 3 }, cal, prop: 'font-family', draft: { 375: 'Other', 1440: 'Other' }, widths: [ 375, 1440 ], res } );
	assert.deepEqual( partWritten( { st, index: 3, prop: 'font-family', slot: ICON, width: 1440 } ), { value: SERIF, depth: 3 } );
	assert.deepEqual( partWritten( { st, index: 3, prop: 'font-family', slot: ICON, width: 375 } ), { value: 'Other', depth: 3 }, 'a width not yet held takes the value' );
	// A path the record gives with a position still holds every row: the setting paints each of them.
	const placed = { settings: { itemFontFamily: { slots: [ '.a:nth-of-type(2) > .b' ] } } };
	recordPartPaint( { st, rec: { index: 5 }, cal: placed, prop: 'font-family', draft: { 1440: SERIF }, widths: [ 1440 ], res: { writes: [ { attr: 'itemFontFamily' } ] } } );
	assert.deepEqual( partWritten( { st, index: 5, prop: 'font-family', slot: '.a:nth-of-type(3) > .b > .c', width: 1440 } ), { value: SERIF, depth: 2 } );
	assert.equal( partWritten( { st, index: 4, prop: 'font-family', slot: ICON, width: 1440 } ), undefined, 'another node holds nothing' );
	assert.equal( partWritten( { st, index: 3, prop: 'color', slot: ICON, width: 1440 } ), undefined, 'another property holds nothing' );
} );

test( 'a setting that paints the root records no part (the root\'s value is the node\'s shown value)', () => {
	const st = {};
	const cal = { settings: { fontFamily: { slot: '', slots: [ '' ] } } };
	recordPartPaint( { st, rec: { index: 0 }, cal, prop: 'font-family', draft: { 1440: SERIF }, widths: [ 1440 ], res: { writes: [ { attr: 'fontFamily' } ], slot: '' } } );
	assert.equal( st.shownParts.size, 0 );
} );

test( 'a line height below a written part is carried as its ratio of the part\'s font size', () => {
	const st = { shown: new Map(), shownParts: new Map( [
		[ '0|line-height', new Map( [ [ '.a', { 1440: '30px' } ] ] ) ],
		[ '0|font-size', new Map( [ [ '.a', { 1440: '20px' } ] ] ) ],
	] ) };
	assert.deepEqual( partWritten( { st, index: 0, prop: 'line-height', slot: '.a > .b', width: 1440, ownFontPx: 10 } ), { value: '15px', depth: 1 } );
	assert.deepEqual( partWritten( { st, index: 0, prop: 'line-height', slot: '.a > .b', width: 1440 } ), { value: '30px', depth: 1 } );
} );

test( 'partsAbove lists the parts above a target, the shallowest first, with positions and the root left out', () => {
	const t = ( slot ) => ( { slot, id: slot } );
	const ids = ( list ) => list.map( ( x ) => x.id );
	const all = [ t( '.a > .b > .c' ), t( '.a' ), t( '.a > .b' ), t( '.z' ), t( '' ), t( '.a > .bb' ) ];
	assert.deepEqual( ids( partsAbove( all, all[ 0 ] ) ), [ '.a', '.a > .b' ] );
	assert.deepEqual( ids( partsAbove( all, all[ 1 ] ) ), [], 'a top part has none above it, and the root is none' );
	assert.deepEqual( ids( partsAbove( all, all[ 5 ] ) ), [ '.a' ], 'a sibling whose name starts the same is no part above' );
	assert.deepEqual( ids( partsAbove( [ t( '.i:nth-of-type(2) > .l' ), t( '.i > .l > .k' ) ], t( '.i > .l > .k' ) ) ), [ '.i:nth-of-type(2) > .l' ], 'positions are not part of the match' );
} );

test( 'each property of a part listed after the part below it is answered once (its inherited pass ahead, the rest on its turn)', () => {
	const rows = ( out ) => out.settled.filter( ( r ) => r.slot === LINK ).map( ( r ) => `${ r.property }|${ r.reason }` ).sort();
	const before = rows( run( [ { link: SERIF, icon: BODY } ] ) );
	const after = rows( run( [ { link: SERIF, icon: BODY } ], { iconFirst: true } ) );
	assert.deepEqual( after, before, 'the same rows whichever part the skeleton lists first' );
	assert.ok( after.some( ( r ) => r.startsWith( 'outline' ) ), 'the case reads a property no inherited pass answers' );
	const writes = ( out ) => out.writes.map( ( w ) => `${ w.attr }|${ JSON.stringify( w.after ) }` ).sort();
	assert.deepEqual( writes( run( [ { link: SERIF, icon: BODY } ], { iconFirst: true } ) ), writes( run( [ { link: SERIF, icon: BODY } ] ) ) );
} );

test( 'MUST FAIL before the fix: three parts listed deepest first are judged top down (the middle one before the deepest)', () => {
	// The link is the heading font, the arrow in it is the body font again (written: it differs from the link), and the part in the arrow
	// is the body font too (equal to the arrow, so not written). Judged out of order the arrow would look equal to the root and the part
	// in it would be written against the link's font.
	for ( const listed of [ [ DEEP, ICON, LINK ], [ ICON, DEEP, LINK ], [ LINK, ICON, DEEP ] ] ) {
		const out = run( [ { link: SERIF, icon: BODY, deep: BODY } ], { listed } );
		assert.equal( wrote( out, 0, 'itemTrailingIconFontFamily' ).length, 1, `listed ${ listed.length } ${ listed[ 0 ].length }` );
		assert.equal( wrote( out, 0, 'ornamentTextFontFamily' ).length, 0, 'the part in the arrow already shows the arrow\'s font' );
	}
} );

test( 'MUST FAIL before the fix: an element drawn in the colour its part above was written as is not asked of another slot that paints a different colour', () => {
	// The close button's icon: the button is written as the draft's colour, the icon inside it shows that colour by inheritance, and a
	// setting that also paints a later slot (a part with its own colour) must not turn that equal into a question about the later slot.
	const RED = 'rgb(200, 30, 30)';
	const cal = calFor( { own: { [ loose( DEEP ) ]: { color: 'rgb(0, 0, 255)' } } } );
	cal.settings.itemColour = { slot: loose( LINK ), slots: [ loose( LINK ) ], property: 'color', state: null, reachedAt: THREE, effects: [] };
	cal.settings.arrowColour = { slot: loose( ICON ), slots: [ loose( ICON ), loose( DEEP ) ], property: 'color', state: null, reachedAt: THREE, effects: [] };
	const out = run( [ { link: BODY, icon: BODY } ], { cal } );
	assert.equal( out.writes.length, 0, 'the case needs no write before the colours are drawn' );
	const coloured = ( m ) => run( [ m ], { cal } );
	const o = coloured( { link: BODY, icon: BODY, linkColor: RED, iconColor: RED } );
	assert.equal( wrote( o, 0, 'itemColour' ).length, 1 );
	assert.equal( wrote( o, 0, 'arrowColour' ).length, 0, 'the arrow inherits the link colour that was just written' );
	assert.equal( o.unmapped.filter( ( r ) => r.property === 'color' && /ambiguous/.test( r.reason ) ).length, 0 );
	assert.equal( equalRow( o, 0, ICON, 'color' )?.baseline, 'part-written' );
} );
