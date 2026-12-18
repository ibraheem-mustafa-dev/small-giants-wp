// A header menu's button face from what the draft's button draws at each width (lib/fill-burger-trigger.mjs): Eye Care's shows the
// bars alone at 375, the bars with "Menu" beside them at 768 and is not drawn at 1440 (the bar shows). Fill wrote none of it, so the
// clone's 768 button was the bars alone, 44px wide, against the draft's 83.5px.
// Run: node --test tests/fill-burger-trigger.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { burgerTriggerWrites, modesByWidth, tiersOf } from '../lib/fill-burger-trigger.mjs';
import { belowBreakpointReads } from '../lib/fill-width-gate.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const BASE = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const target = ( id, slot ) => ( { id, slot } );
const targets = () => [ target( 'btn', BASE ), target( 'icon', `${ BASE } > .sgs-nav-bar-menu__burger-icon` ), target( 'text', `${ BASE } > .sgs-nav-bar-menu__burger-text` ) ];
const box = ( w, words = '', x = 0 ) => ( { rect: { x, y: 0, w, h: 44 }, words } );
const gone = { rect: { x: 0, y: 0, w: 0, h: 0 }, words: 'Menu' };
// The draft's reads: width -> target id -> snapshot.
const eyeCare = ( words = 'Menu' ) => ( { widths: {
	375: { btn: box( 38 ), icon: box( 22 ), text: { ...gone, words } },
	768: { btn: box( 83.5 ), icon: box( 22, '', 28 ), text: box( 35.5, words, 60 ) },
	1440: { btn: { missing: true }, icon: { missing: true }, text: { missing: true } },
} } );
const run = ( over = {} ) => {
	const node = { attributes: over.attributes || {} };
	const out = burgerTriggerWrites( {
		nodes: [ { index: 0, name: over.name || 'sgs/nav-bar-menu', targets: over.targets || targets() } ], flat: [ node ], refOf: () => 'cr-ref-h-4', reads: over.reads || eyeCare(),
		declares: ( b, a ) => 'sgs/nav-bar-menu' === b && [ 'triggerMode', 'triggerLabel', 'triggerIconPosition', 'burgerIconWidth' ].includes( a ),
		paintedWidthOf: over.paintedWidthOf || ( () => 24 ),
		...( over.collapsePoint ? { widen: ( rec, snaps ) => belowBreakpointReads( { db, block: rec.name, attributes: node.attributes, snaps } ) } : {} ),
		defaultOf: ( b, a ) => ( { triggerMode: { desktop: 'icon' }, triggerLabel: 'Menu', triggerIconPosition: 'after' } )[ a ],
	} );
	return { ...out, node };
};

test( 'MUST FAIL: a button that draws the bars alone at 375 and the bars with its word at 768 writes the face per device', () => {
	const { writes, node } = run();
	assert.deepEqual( node.attributes.triggerMode, { desktop: 'icon', tablet: 'icon-and-text', mobile: 'icon' }, 'icon and word at tablet, the bars alone again at mobile' );
	assert.deepEqual( writes.map( ( w ) => w.attr ), [ 'triggerMode', 'triggerIconPosition', 'burgerIconWidth' ], 'the face, the side the bars sit on, the width of their box' );
	assert.equal( node.attributes.triggerLabel, undefined, 'the draft word is the block default, so nothing is written for it' );
	// negative control: the same draft with the word hidden everywhere writes no face at all
	const bars = eyeCare();
	bars.widths[ 768 ].text = { ...gone };
	assert.equal( run( { reads: bars } ).node.attributes.triggerMode, undefined, 'bars alone at every drawn width is the default' );
} );

test( 'MUST FAIL: a word that is not the block default is written as the label, a text-only face as text', () => {
	const { node } = run( { reads: eyeCare( 'Navigate' ) } );
	assert.equal( node.attributes.triggerLabel, 'Navigate' );
	const onlyWord = eyeCare();
	onlyWord.widths[ 768 ] = { btn: box( 60 ), icon: { ...gone }, text: box( 35.5, 'Menu' ) };
	assert.equal( run( { reads: onlyWord } ).node.attributes.triggerMode.tablet, 'text' );
} );

test( 'MUST FAIL: a face the node already holds, a block without the settings and a button the draft never reads are left alone', () => {
	assert.deepEqual( run( { attributes: { triggerMode: { desktop: 'text' } } } ).node.attributes.triggerMode, { desktop: 'text' }, 'an earlier pass wins' );
	assert.equal( run( { attributes: { triggerLabel: 'Open' }, reads: eyeCare( 'Navigate' ) } ).node.attributes.triggerLabel, 'Open', 'a word an earlier pass wrote wins' );
	assert.equal( run( { name: 'sgs/other' } ).node.attributes.triggerMode, undefined );
	assert.equal( run( { targets: targets().filter( ( t ) => t.id !== 'btn' ) } ).node.attributes.triggerMode, undefined, 'no button target' );
	assert.equal( run( { targets: targets().filter( ( t ) => t.id !== 'icon' ) } ).node.attributes.triggerMode, undefined, 'no icon target' );
	const hidden = { widths: { 375: { btn: { missing: true } }, 768: { btn: { missing: true } }, 1440: { btn: { missing: true } } } };
	assert.equal( run( { reads: hidden } ).node.attributes.triggerMode, undefined, 'a button drawn at no width says nothing' );
} );

test( 'a width the button is not drawn at inherits the tier above, and the first drawn width starts from the block default', () => {
	assert.deepEqual( modesByWidth( { reads: eyeCare(), parts: { button: targets()[ 0 ], icon: targets()[ 1 ], text: targets()[ 2 ] } } ), { 375: 'icon', 768: 'icon-and-text' } );
	assert.deepEqual( tiersOf( { 375: 'icon', 768: 'icon-and-text' } ), { tablet: 'icon-and-text', mobile: 'icon' } );
	assert.deepEqual( tiersOf( { 768: 'icon-and-text' } ), { tablet: 'icon-and-text' }, 'mobile not drawn inherits tablet' );
	assert.equal( tiersOf( { 375: 'icon', 768: 'icon' } ), null );
	assert.deepEqual( tiersOf( { 1440: 'text', 768: 'text', 375: 'icon' } ), { desktop: 'text', mobile: 'icon' } );
} );

test( 'MUST FAIL: the bars drawn ahead of the word are before it, and a bars box the block paints at another width is written at the widths it differs', () => {
	const { node } = run();
	assert.equal( node.attributes.triggerIconPosition, 'before' );
	assert.deepEqual( node.attributes.burgerIconWidth, { tablet: '22px', mobile: '22px' }, 'the draft box is 22px where the block paints 24px' );
	// negative controls: the bars after the word, a block painting the draft's width, a position already written
	const after = eyeCare();
	after.widths[ 768 ].icon = box( 22, '', 90 );
	assert.equal( run( { reads: after } ).node.attributes.triggerIconPosition, undefined, 'the word first leaves the block default' );
	assert.equal( run( { paintedWidthOf: () => 22 } ).node.attributes.burgerIconWidth, undefined, 'the same width needs no setting' );
	assert.equal( run( { paintedWidthOf: () => undefined } ).node.attributes.burgerIconWidth, undefined, 'a paint the calibration does not hold writes nothing' );
	assert.equal( run( { attributes: { triggerIconPosition: 'after', burgerIconWidth: { desktop: '30px' } } } ).node.attributes.triggerIconPosition, 'after' );
	assert.deepEqual( run( { attributes: { burgerIconWidth: { desktop: '30px' } } } ).node.attributes.burgerIconWidth, { desktop: '30px' } );
} );

// Eye Care's menu collapses at 1060, so between 1024 and 1059 the collapsed header shows the button at the desktop tier: the face the
// draft draws at 768 (the word beside the bars, a 22px bars box) is the desktop tier's, and the phone returns to the bars alone.
test( 'MUST FAIL: a menu that collapses above the tablet edge writes the button face at the desktop tier too', () => {
	const { node } = run( { attributes: { collapsePoint: 1060 }, collapsePoint: 1060 } );
	assert.deepEqual( node.attributes.triggerMode, { desktop: 'icon-and-text', mobile: 'icon' }, JSON.stringify( node.attributes.triggerMode ) );
	assert.deepEqual( node.attributes.burgerIconWidth, { desktop: '22px', tablet: '22px', mobile: '22px' }, JSON.stringify( node.attributes.burgerIconWidth ) );
	// negative controls: a collapse at the tablet edge (1024), none of its own, and a button the draft also draws at 1440 keep their reads
	for ( const attributes of [ { collapsePoint: 1024 }, { collapsePoint: 768 }, {} ] ) {
		const held = run( { attributes, collapsePoint: 1 } ).node.attributes;
		assert.deepEqual( held.triggerMode, { desktop: 'icon', tablet: 'icon-and-text', mobile: 'icon' }, JSON.stringify( attributes ) );
		assert.equal( held.burgerIconWidth.desktop, undefined, JSON.stringify( attributes ) );
	}
	const wide = eyeCare();
	wide.widths[ 1440 ] = { btn: box( 60 ), icon: box( 24 ), text: { ...gone } };
	assert.deepEqual( run( { attributes: { collapsePoint: 1060 }, collapsePoint: 1060, reads: wide } ).node.attributes.triggerMode, { desktop: 'icon', tablet: 'icon-and-text', mobile: 'icon' }, 'its own desktop read stays' );
} );
