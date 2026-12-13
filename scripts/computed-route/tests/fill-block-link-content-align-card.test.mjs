// Fix card R224 (MM-145): a link-styled button inside a linked card gets the draft's content alignment, as a button that is itself a link does
// (tests/fill-block-link-content-align.test.mjs). On Mama's order confirmation 'Send one ->' is a display:block <span> (text-align start, the
// card's width less its padding: 287 / 294 / 442px) inside the card's <a href>, so the draft element has no address of its own; the clone block
// is a sgs/button drawn visual-only (a span, no link) that centres its content in a flex box, and `contentAlign` is the setting that places the
// label. The alignment is written where the draft element sits in a linked block above (the parent's draft root is a link) and the button is
// visual-only; a button with no enclosing link, a visual-only hero or container, and a link that is a flex box still write nothing. Through Fill
// with the real framework database and sgs/button's real setting records (Mama's and Indus's fixture records).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const tiers = ( paint ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) );
const setting = ( property ) => ( { slot: '', slots: [ '' ], reaches: [], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], tiers: [ [] ], variants: [ 0 ] } );
const parentCal = { block: 'sgs/container', elements: { '': tiers( { display: 'block', width: 'auto', color: 'rgb(20, 20, 20)', 'font-size': '16px' } ) }, settings: { margin: setting( 'margin' ) } };
const mamasButton = loadCalibration( FIXTURE_RECORDS, 'sgs/button', 'mamas-munches-redesign' );
const indusButton = loadCalibration( FIXTURE_RECORDS, 'sgs/button', 'indus-foods' );
// The draft widths of the 'Send one ->' span in Mama's card (card width less its 22px padding each side).
const MAMAS = { 375: 287, 768: 294, 1440: 442 };

// The block above is a card whose draft root is a link when `cardHref` is set (the <a> card); the node under test is drawn inside it.
function run( { cal = mamasButton, block = 'sgs/button', align = 'start', display = 'block', cardHref = '/product', href = null, visualOnly = true, widthsPx = MAMAS, cardDisplay = 'flex', elPlaces = [ '0.2', '0.2.3' ] } = {} ) {
	const skel = [ { name: 'sgs/container', draftRef: '.card', attributes: {}, innerBlocks: [ { name: block, draftRef: '.b', attributes: visualOnly ? { visualOnly: true } : {} } ] } ];
	const snap = ( styles, rect, extra ) => ( { rect, styles: { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'max-width': 'none', 'margin-left': '0px', 'margin-right': '0px', 'margin-top': '0px', 'margin-bottom': '0px', ...styles }, layoutDisplay: styles.display, layoutChildren: 1, inFlow: true, pseudo: {}, words: 'Send one', ...extra } );
	const widths = Object.fromEntries( THREE.map( ( w ) => [ w, {
		'0:': snap( { display: cardDisplay, 'flex-direction': 'column', 'padding-left': '22px', 'padding-right': '22px' }, { x: 0, y: 0, w: widthsPx[ w ] + 44, h: 180 }, { href: cardHref, el: elPlaces[ 0 ] } ),
		'1:': snap( { display, 'text-align': align }, { x: 22, y: 100, w: widthsPx[ w ], h: 24 }, { href, el: elPlaces[ 1 ] } ),
	} ] ) );
	const decl = Object.fromEntries( THREE.map( ( w ) => [ w, { '1:': {} } ] ) );
	const tree = cleanTree( skel );
	addRefs( tree, 'fx' );
	fillTree( { tree, nodes: skeletonNodes( skel ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/container' === b ? parentCal : cal ), ledger: [], ledgerStates: [], rawSnapshot: null } );
	return tree[ 0 ].innerBlocks[ 0 ].attributes;
}
const flat = ( v ) => JSON.stringify( v );

test( 'Mama\'s card: a visual-only button inside the linked card, its text left (start), writes contentAlign flex-start, the same at every device', () => {
	const a = run();
	assert.deepEqual( a.contentAlign, { desktop: 'flex-start' }, `contentAlign: ${ flat( a.contentAlign ) } (textAlign ${ flat( a.textAlign ) }, customWidth ${ flat( a.customWidth ) })` );
} );

test( 'a right-aligned label inside a linked card writes flex-end, and a per-device alignment is written per device', () => {
	assert.deepEqual( run( { align: 'right' } ).contentAlign, { desktop: 'flex-end' } );
} );

test( 'a card whose draft root is not at the button\'s place above it is judged by the places: a button outside the card element writes nothing', () => {
	assert.equal( run( { elPlaces: [ '0.2', '0.5.1' ] } ).contentAlign, undefined );
} );

// ---- controls ------------------------------------------------------------------------------------------------------------------------
test( 'control: a button with no enclosing link (the card is no link) writes no contentAlign', () => {
	assert.equal( run( { cardHref: null } ).contentAlign, undefined );
} );

test( 'control: a button that is a real block (not visual-only) inside a linked card writes nothing here', () => {
	assert.equal( run( { visualOnly: false } ).contentAlign, undefined );
} );

test( 'control: a centred label inside a linked card writes no contentAlign (the block centres by default)', () => {
	assert.equal( run( { align: 'center' } ).contentAlign, undefined );
} );

test( 'control: an inline-block label inside a linked card writes nothing', () => {
	assert.equal( run( { display: 'inline-block' } ).contentAlign, undefined );
} );

test( 'control: a draft element that is itself a flex box inside a linked card writes nothing', () => {
	assert.equal( run( { display: 'flex' } ).contentAlign, undefined );
} );

test( 'control: a visual-only container inside a linked card writes nothing', () => {
	const flexRoot = { block: 'sgs/container', elements: { '': tiers( { display: 'flex', width: 'auto', color: 'rgb(20, 20, 20)', 'font-size': '16px' } ) }, settings: { margin: setting( 'margin' ) } };
	const a = run( { block: 'sgs/container', cal: flexRoot } );
	assert.equal( a.contentAlign, undefined );
	assert.equal( a.justifyContent, undefined );
} );

// ---- Indus ---------------------------------------------------------------------------------------------------------------------------
test( 'Indus: the same visual-only button inside a linked card (text start, 125.391px wide) writes flex-start', () => {
	assert.deepEqual( run( { cal: indusButton, widthsPx: { 375: 125.391, 768: 125.391, 1440: 125.391 } } ).contentAlign, { desktop: 'flex-start' } );
} );

test( 'Indus control: a plain button (a link of its own, text centred, no card) is unchanged', () => {
	assert.equal( run( { cal: indusButton, cardHref: null, href: '/x', align: 'center' } ).contentAlign, undefined );
} );
