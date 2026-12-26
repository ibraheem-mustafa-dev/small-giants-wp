// One colour setting that paints an element and the parts it reaches (a burger's colour: the button's text colour, and the bars, which draw
// their ground from currentColor): the draft reads the button's colour as the browser's default black and each bar's declared #141414,
// and a write of the button's read paints the bars black. A colour the draft declares on a reached part beats one the element only has
// from the browser's default; two declared colours that differ keep the element's read and name the conflict (lib/fill-colour-echo.mjs).
// MUST FAIL: without the echo the setting takes the browser's black.
import test from 'node:test';
import assert from 'node:assert/strict';
import { colourEcho, echoFollowers, reachedSlots, opaque, holdEchoedColour } from '../lib/fill-colour-echo.mjs';

const BTN = '.wrap > .burger';
const BAR1 = '.wrap > .burger > .icon > .bar:nth-of-type(1)';
const BAR2 = '.wrap > .burger > .icon > .bar:nth-of-type(2)';
const DARK = 'rgb(20, 20, 20)';
const BLACK = 'rgb(0, 0, 0)';

// The record: burgerColour paints `color` on the button and reaches both bars; the bars' ground has no setting of its own.
const cal = ( over = {} ) => ( {
	settings: {
		burgerColour: { property: 'color', state: null, slot: BTN, slots: [ BTN ], reaches: [ BTN, BAR1, BAR2 ] },
		burgerSize: { property: 'height', state: null, slot: BTN, slots: [ BTN ], reaches: [ BTN ] },
		...over,
	},
	elements: {
		[ BAR1 ]: { 1440: { 'background-color': DARK, 'border-top-color': DARK } },
		[ BAR2 ]: { 1440: { 'background-color': DARK, 'border-top-color': DARK } },
	},
} );

const reads = ( { bar1 = DARK, bar2 = DARK, declared1 = '#141414', declared2 = '#141414', border = '0px' } = {} ) => ( {
	reads: {
		widths: { 1440: {
			1: { styles: { color: BLACK } },
			2: { styles: { 'background-color': bar1, 'border-top-color': bar1, 'border-top-width': border } },
			3: { styles: { 'background-color': bar2, 'border-top-color': bar2, 'border-top-width': border } },
		} },
		declared: { 1440: { 1: {}, 2: { 'background-color': declared1 }, 3: { 'background-color': declared2 } } },
	},
} );

const rec = { targets: [ { id: 1, slot: BTN }, { id: 2, slot: BAR1 }, { id: 3, slot: BAR2 } ] };
const followers = ( st, c = cal() ) => echoFollowers( { st, rec, target: rec.targets[ 0 ], cal: c, ownAt: () => DARK, widths: [ 1440 ] } );

test( 'a colour setting reaches the slots its record names, minus its own element', () => {
	assert.deepEqual( [ ...reachedSlots( cal(), BTN ) ], [ '.wrap > .burger > .icon > .bar' ], 'both bars, as one slot without its position' );
	assert.equal( reachedSlots( cal(), '.elsewhere' ).size, 0, 'a slot no colour setting paints reaches nothing' );
} );

test( 'a part that draws its ground from currentColor and declares its own is a follower', () => {
	const f = followers( reads() );
	assert.deepEqual( f.map( ( x ) => `${ x.slot } ${ x.prop }` ), [ `${ BAR1 } background-color`, `${ BAR2 } background-color` ] );
	assert.equal( f[ 0 ].at[ 1440 ].value, DARK );
} );

test( 'a part is no follower when the draft declares nothing, paints nothing, has a setting of its own or draws another default', () => {
	assert.equal( followers( reads( { declared1: null, declared2: null } ) ).length, 0, 'nothing declared' );
	assert.equal( followers( reads( { bar1: 'rgba(0, 0, 0, 0)', bar2: 'rgba(0, 0, 0, 0)' } ) ).length, 0, 'transparent' );
	assert.equal( followers( reads(), cal( { barGround: { property: 'background-color', state: null, slot: BAR1, slots: [ BAR1 ], reaches: [ BAR1 ] } } ) ).filter( ( x ) => BAR1 === x.slot ).length, 0, 'a setting paints it' );
	const other = cal();
	other.elements[ BAR1 ][ 1440 ][ 'background-color' ] = 'rgb(255, 255, 255)';
	assert.equal( followers( reads(), other ).filter( ( x ) => BAR1 === x.slot ).length, 0, 'its own default is not the element colour' );
	assert.equal( followers( reads( { border: '1px' } ) ).filter( ( x ) => 'border-top-color' === x.prop ).length, 0, 'a border colour with no declaration is no follower' );
} );

test( 'MUST FAIL without the echo: the button\'s browser-default black gives way to the colour its bars declare', () => {
	const out = colourEcho( { draft: { 1440: BLACK }, ownDeclared: () => null, followers: followers( reads() ) } );
	assert.equal( out.draft[ 1440 ], DARK );
	assert.equal( out.taken.length, 1 );
	assert.deepEqual( out.conflicts, [] );
} );

test( 'a colour the element declares itself is kept, and a bar declaring another is a conflict row', () => {
	const out = colourEcho( { draft: { 1440: BLACK }, ownDeclared: () => '#000', followers: followers( reads() ) } );
	assert.equal( out.draft[ 1440 ], BLACK );
	assert.equal( out.taken.length, 0 );
	assert.equal( out.conflicts.length, 1 );
	assert.deepEqual( out.conflicts[ 0 ].widths, [ 1440 ] );
	assert.match( out.conflicts[ 0 ].reason, /declares #000/ );
} );

test( 'bars that declare different colours keep the read and name the conflict', () => {
	const out = colourEcho( { draft: { 1440: BLACK }, ownDeclared: () => null, followers: followers( reads( { bar2: 'rgb(200, 0, 0)' } ) ) } );
	assert.equal( out.draft[ 1440 ], BLACK );
	assert.equal( out.conflicts.length, 1 );
	assert.match( out.conflicts[ 0 ].reason, /rgb\(200, 0, 0\)/ );
} );

test( 'a part that already shows the element\'s colour changes nothing', () => {
	const out = colourEcho( { draft: { 1440: DARK }, ownDeclared: () => null, followers: followers( reads() ) } );
	assert.equal( out.draft[ 1440 ], DARK );
	assert.equal( out.taken.length, 0 );
	assert.equal( out.conflicts.length, 0 );
} );

test( 'a transparent colour paints nothing', () => {
	assert.equal( opaque( 'rgba(0, 0, 0, 0)' ), false );
	assert.equal( opaque( 'rgba(0, 0, 0, 0.5)' ), true );
	assert.equal( opaque( 'rgb(1, 2, 3)' ), true );
	assert.equal( opaque( 'transparent' ), false );
} );

// Through Fill: Eye Care's header. The burger is read at 375 and 768 (hidden at the 1440 read), its text colour the browser's black
// with no declaration, each bar declaring #141414, which is also the site's default text colour. Without the echo the button's black
// is written as the burger colour and the bars turn black; with it the colour is the one the bars declare.
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const ICON = `${ BURGER } > .sgs-nav-bar-menu__burger-icon`;
const BARS = [ 1, 2 ].map( ( n ) => `${ ICON } > .sgs-nav-bar-menu__burger-bar:nth-of-type(${ n })` );
const BASE = { display: 'flex', color: DARK, 'font-size': '16px', 'line-height': '24px' };
const row = ( styles ) => ( { styles: { ...BASE, ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 44, h: 44 }, inFlow: true, words: '', href: null } );
const colourSetting = { slot: BURGER, slots: [ BURGER ], reaches: [ BURGER, ICON, ...BARS ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] };
const navCal = {
	block: 'sgs/nav-bar-menu',
	elements: {
		'': Object.fromEntries( THREE.map( ( w ) => [ w, { ...BASE } ] ) ),
		[ BURGER ]: Object.fromEntries( THREE.map( ( w ) => [ w, { ...BASE } ] ) ),
		...Object.fromEntries( BARS.map( ( b ) => [ b, Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'background-color': DARK } ] ) ) ] ) ),
	},
	settings: { burgerColour: colourSetting },
	discovered: {},
};

function run( { buttonDeclares = null, bar2 = DARK, declaredBars = true, buttonAlwaysRead = false } ) {
	const sk = [ { name: 'sgs/nav-bar-menu', draftRef: '.nav', draftSlots: { [ BURGER ]: '.burger', [ BARS[ 0 ] ]: '.bar1', [ BARS[ 1 ] ]: '.bar2' }, attributes: { collapsePoint: 1060 } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const ids = [ BURGER, ...BARS ].map( ( s ) => `0:${ s }` );
	const at = ( w ) => ( w <= 768 ? [ row( { color: BLACK } ), row( { 'background-color': DARK } ), row( { 'background-color': bar2 } ) ] : [ buttonAlwaysRead ? row( { color: BLACK } ) : { missing: true }, { missing: true }, { missing: true } ] );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': row( {} ), ...Object.fromEntries( ids.map( ( id, i ) => [ id, at( w )[ i ] ] ) ) } ] ) );
	const declared = Object.fromEntries( FIVE.map( ( w ) => [ w, ( w <= 768 ) ? { [ ids[ 0 ] ]: buttonDeclares ? { color: buttonDeclares } : {}, [ ids[ 1 ] ]: declaredBars ? { 'background-color': '#141414' } : {}, [ ids[ 2 ] ]: declaredBars ? { 'background-color': '#141414' } : {} } : {} ] ) );
	const reads = { widths, declared, sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/nav-bar-menu' === b ? navCal : null ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { colour: tree[ 0 ].attributes.burgerColour, out, reads, ids };
}

test( 'MUST FAIL without the echo: Eye Care burger, a button with no colour of its own and bars declaring #141414, is written #141414, not black', () => {
	const { colour, out } = run( {} );
	assert.equal( colour, '#141414' );
	assert.ok( ( out.notes || [] ).some( ( n ) => /takes rgb\(20, 20, 20\) from/.test( n ) ), 'the row names the colour taken and from which parts' );
} );

test( 'control: bars the draft declares nothing on leave the button\'s black as it was', () => {
	assert.equal( run( { declaredBars: false } ).colour, '#000000' );
} );

test( 'control: a button that declares its own black keeps it, and the bars\' other colour is a conflict row', () => {
	const { colour, out } = run( { buttonDeclares: '#000' } );
	assert.equal( colour, '#000000' );
	assert.ok( ( out.unmapped || [] ).some( ( u ) => /^conflict: one colour setting paints this element and parts it reaches/.test( u.reason ) ), JSON.stringify( ( out.unmapped || [] ).map( ( u ) => u.reason ).slice( 0, 3 ) ) );
} );

test( 'control: bars that declare two different colours keep the button\'s read and name the conflict', () => {
	const { colour, out } = run( { bar2: 'rgb(200, 0, 0)' } );
	assert.equal( colour, '#000000' );
	assert.ok( ( out.unmapped || [] ).some( ( u ) => /conflict: one colour setting/.test( u.reason ) ) );
} );

test( 'the bars are drawn below the block\'s collapse point only: the button read at a wide width takes the colour they declare below it', () => {
	const { colour, out } = run( { buttonAlwaysRead: true } );
	assert.equal( colour, '#141414' );
	assert.ok( ( out.notes || [] ).some( ( n ) => /1440px takes rgb\(20, 20, 20\)/.test( n ) ), 'the desktop read, where the bars are not drawn, takes the colour they declare below the collapse point' );
	assert.ok( ! ( out.unmapped || [] ).some( ( u ) => /conflict: one colour setting/.test( u.reason ) ) );
} );

test( 'a part the colour setting does not reach, and a part read in a state, are no followers', () => {
	const c = cal();
	const t = [ ...rec.targets, { id: 4, slot: '.elsewhere > .bar' }, { id: 5, slot: BAR1, state: 'hover' } ];
	const st = reads();
	st.reads.widths[ 1440 ][ 4 ] = { styles: { 'background-color': DARK } };
	st.reads.widths[ 1440 ][ 5 ] = { styles: { 'background-color': DARK } };
	st.reads.declared[ 1440 ][ 4 ] = { 'background-color': '#141414' };
	st.reads.declared[ 1440 ][ 5 ] = { 'background-color': '#141414' };
	c.elements[ '.elsewhere > .bar' ] = { 1440: { 'background-color': DARK } };
	const f = echoFollowers( { st, rec: { targets: t }, target: t[ 0 ], cal: c, ownAt: () => DARK, widths: [ 1440 ] } );
	assert.deepEqual( f.map( ( x ) => x.slot ), [ BAR1, BAR2 ], 'only the resting parts the record reaches' );
} );

test( 'MUST FAIL: a part a setting paints through a shorthand (border-color) is that setting\'s, never a follower', () => {
	const bordered = reads( { border: '2px', declared1: null, declared2: null } );
	bordered.reads.declared[ 1440 ][ 2 ] = { 'border-top-color': '#141414' };
	assert.deepEqual( followers( bordered ).map( ( x ) => `${ x.slot } ${ x.prop }` ), [ `${ BAR1 } border-top-color` ], 'no setting paints the line: it follows' );
	const painted = cal( { barLine: { property: 'border-color', properties: [ 'border-color', 'border-style', 'border-width' ], state: null, slot: BAR1, slots: [ BAR1 ], reaches: [ BAR1 ] } } );
	assert.equal( followers( bordered, painted ).length, 0 );
} );

// A state hold reads the element's resting colour from the read's `ownColour` (lib/fill-state.mjs::restingOf). The colour the echo gave the
// setting is that colour: held at the browser's black, the hover would turn the bars black over a menu button the draft draws #141414.
test( 'MUST FAIL: the echo hands the colour it took to the state hold at the widths it took it, and leaves a read that is not drawn alone', () => {
	const reads = { widths: { 375: { 1: { styles: { color: BLACK } } }, 768: { 1: { styles: { color: BLACK } } }, 1440: { 1: { missing: true } } } };
	holdEchoedColour( { reads, id: 1, taken: [ { width: '375', value: DARK }, { width: '1440', value: DARK } ] } );
	assert.equal( reads.widths[ 375 ][ 1 ].ownColour, DARK );
	assert.equal( reads.widths[ 768 ][ 1 ].ownColour, undefined, 'a width the echo took nothing at' );
	assert.equal( reads.widths[ 1440 ][ 1 ].ownColour, undefined, 'an element not drawn at the width' );
	assert.equal( reads.widths[ 375 ][ 1 ].styles.color, BLACK, 'the read itself is not rewritten' );
	holdEchoedColour( { reads, id: 9, taken: [ { width: '375', value: DARK } ] } );
	holdEchoedColour( { reads: {}, id: 1, taken: [ { width: '375', value: DARK } ] } );
} );

test( 'MUST FAIL: through Fill the burger the echo repainted keeps the colour its bars declare as its resting colour for the hover hold', () => {
	const { reads, ids } = run( {} );
	const id = ids[ 0 ];
	assert.equal( reads.widths[ 375 ][ id ].ownColour, DARK );
	assert.equal( reads.widths[ 768 ][ id ].ownColour, DARK );
} );

test( 'control: with no colour taken from the bars the element has no colour of its own to hold', () => {
	const { reads, ids } = run( { declaredBars: false } );
	assert.equal( reads.widths[ 375 ][ ids[ 0 ] ].ownColour, undefined );
} );
