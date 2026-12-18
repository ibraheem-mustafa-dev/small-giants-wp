// A part drawn only below its block's own breakpoint W (the nav's burger under `collapsePoint`) is written for every tier up to the
// one that holds W (lib/fill-width-gate.mjs::belowBreakpointReads, used by lib/fill-resolve-element.mjs::fillElement). The burger is
// hidden at the 1440 read and read at 375 and 768 only; with a collapse at 1060 the collapsed header between 1024 and 1059 shows it
// at the desktop tier, which held no value, so it drew the block's bare defaults (Eye Care EC-006, EC-008: no padding, bars 2px
// apart). Asserts the value each width ends up showing (a tier left empty shows the next wider one), not the keys of the tier object.
// Inputs: Eye Care's header (collapse 1060, 8px padding), Indus's header (collapse 1200 and 1260, 13px side padding) and Mama's
// header, whose burger is read at the desktop width too (its own desktop read stays).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const THREE = [ 375, 768, 1440 ];
const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const DEFAULT = { display: 'flex', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };
const setting = ( slot, property ) => ( { slot, slots: [ slot ], reaches: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const cal = { block: 'sgs/nav-bar-menu', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...DEFAULT } ] ) ), [ BURGER ]: Object.fromEntries( THREE.map( ( w ) => [ w, { ...DEFAULT } ] ) ) }, settings: { burgerPadding: setting( BURGER, 'padding' ) }, discovered: {} };
const read = ( styles, rect ) => ( { styles: { ...DEFAULT, ...styles }, pseudo: {}, rect, inFlow: true, words: '', href: null } );
const sides = ( top, right, bottom, left ) => ( { 'padding-top': top, 'padding-right': right, 'padding-bottom': bottom, 'padding-left': left } );

// The tier a width shows, and the value it shows: a tier left empty shows the next wider one.
const CHAIN = ( w ) => ( w < 768 ? [ 'mobile', 'tablet', 'desktop' ] : w < 1024 ? [ 'tablet', 'desktop' ] : [ 'desktop' ] );
const shown = ( value, w ) => CHAIN( w ).map( ( t ) => value?.[ t ] ).find( ( v ) => undefined !== v );

// atDesktop: the burger's read at the 1440 width (null: hidden there, as a burger under its collapse point is).
function run( { collapsePoint = 1060, pad, mobilePad = null, atDesktop = null, noPoint = false } ) {
	const sk = [ { name: 'sgs/nav-bar-menu', draftRef: '.nav', draftSlots: { [ BURGER ]: '.burger' }, attributes: noPoint ? {} : { collapsePoint } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const burgerId = `0:${ BURGER }`;
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, {
		'0:': read( {}, { x: 0, y: 0, w: 900, h: 60 } ),
		[ burgerId ]: w <= 768 ? read( 375 === w && mobilePad ? mobilePad : pad, { x: 0, y: 0, w: 44, h: 44 } ) : ( atDesktop && 1440 === w ? read( atDesktop, { x: 0, y: 0, w: 44, h: 44 } ) : { missing: true } ),
	} ] ) );
	fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/nav-bar-menu' === b ? cal : null ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes.burgerPadding;
}

const EC = sides( '8px', '8px', '8px', '8px' );
const IN = sides( '0px', '13px', '0px', '13px' );

test( 'Eye Care header (collapse 1060): the burger shows its read at every width, the collapsed 1024 to 1059 included', () => {
	const padding = run( { collapsePoint: 1060, pad: EC } );
	assert.ok( padding, 'burgerPadding is written' );
	for ( const w of [ 375, 768, 1023, 1024, 1040, 1059 ] ) {
		assert.deepEqual( shown( padding, w ), { top: '8px', right: '8px', bottom: '8px', left: '8px' }, `${ w }px: ${ JSON.stringify( padding ) }` );
	}
} );

test( 'Indus header (collapse 1200 and 1260): the burger shows its side padding across the whole collapsed range', () => {
	for ( const collapsePoint of [ 1200, 1260 ] ) {
		const padding = run( { collapsePoint, pad: IN } );
		assert.ok( padding, 'burgerPadding is written' );
		for ( const w of [ 375, 768, 1024, 1199 ] ) {
			const v = shown( padding, w );
			assert.equal( v?.right, '13px', `${ collapsePoint } at ${ w }px: ${ JSON.stringify( padding ) }` );
			assert.equal( v?.left, '13px' );
		}
	}
} );

test( 'control: a collapse at or below the tablet edge (768, 900, 1024) writes nothing for the desktop width', () => {
	for ( const collapsePoint of [ 768, 900, 1024 ] ) {
		const padding = run( { collapsePoint, pad: EC } );
		assert.ok( padding, `${ collapsePoint }: burgerPadding is written` );
		assert.equal( padding.desktop, undefined, `${ collapsePoint }: ${ JSON.stringify( padding ) }` );
		assert.deepEqual( shown( padding, 768 ), { top: '8px', right: '8px', bottom: '8px', left: '8px' } );
	}
} );

test( 'control: a block with no breakpoint of its own never gets a desktop value for a part hidden at 1440', () => {
	const padding = run( { noPoint: true, pad: EC } );
	assert.ok( padding, 'burgerPadding is written' );
	assert.equal( padding.desktop, undefined, JSON.stringify( padding ) );
} );

test( 'control (Mama\'s header): a burger the draft also draws at the desktop width keeps its own desktop read', () => {
	const padding = run( { collapsePoint: 1060, pad: EC, atDesktop: sides( '2px', '2px', '2px', '2px' ) } );
	assert.deepEqual( shown( padding, 1440 ), { top: '2px', right: '2px', bottom: '2px', left: '2px' }, JSON.stringify( padding ) );
	assert.deepEqual( shown( padding, 768 ), { top: '8px', right: '8px', bottom: '8px', left: '8px' }, JSON.stringify( padding ) );
} );

test( 'a burger read differently on a phone and a tablet keeps both, and the desktop tier takes the tablet read', () => {
	const padding = run( { collapsePoint: 1060, pad: EC, mobilePad: sides( '6px', '6px', '6px', '6px' ) } );
	assert.deepEqual( shown( padding, 375 ), { top: '6px', right: '6px', bottom: '6px', left: '6px' }, JSON.stringify( padding ) );
	assert.deepEqual( shown( padding, 768 ), { top: '8px', right: '8px', bottom: '8px', left: '8px' }, JSON.stringify( padding ) );
	assert.deepEqual( shown( padding, 1040 ), { top: '8px', right: '8px', bottom: '8px', left: '8px' }, JSON.stringify( padding ) );
} );

// The declared read goes with the carried snap: a height the draft's code declares on a bar part (Eye Care's burger bars, 1.5px at 375
// and 768, the burger not drawn at 1440) is a value the setting holds, where a width with no declaration is a used size. The thickness
// was written for the tablet tier only, so the collapsed header between 1024 and 1059 drew the block's 2px bars.
const BAR = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger > .sgs-nav-bar-menu__burger-icon > .sgs-nav-bar-menu__burger-bar:nth-of-type(1)';
const BAR_DEFAULT = { display: 'block', height: '2px', 'background-color': 'rgb(0, 0, 0)' };
const barCal = { block: 'sgs/nav-bar-menu', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...DEFAULT } ] ) ), [ BAR ]: Object.fromEntries( THREE.map( ( w ) => [ w, { ...BAR_DEFAULT } ] ) ) }, settings: { burgerBarThickness: setting( BAR, 'height' ) }, discovered: {} };
function runBar( { collapsePoint = 1060, declared = true, noPoint = false, declaredAt = [ 375, 768 ] } ) {
	const sk = [ { name: 'sgs/nav-bar-menu', draftRef: '.nav', draftSlots: { [ BAR ]: '.bar' }, attributes: noPoint ? {} : { collapsePoint } } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const id = `0:${ BAR }`;
	const bar = ( w ) => w <= 768 ? { styles: { ...BAR_DEFAULT, height: '1.5px' }, pseudo: {}, rect: { x: 0, y: 0, w: 22, h: 8 }, inFlow: true, words: '', href: null } : { missing: true };
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( {}, { x: 0, y: 0, w: 900, h: 60 } ), [ id ]: bar( w ) } ] ) );
	const decl = Object.fromEntries( FIVE.map( ( w ) => [ w, { [ id ]: declared && declaredAt.includes( w ) ? { height: '1.5px' } : {} } ] ) );
	fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/nav-bar-menu' === b ? barCal : null ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return tree[ 0 ].attributes.burgerBarThickness;
}

test( 'MUST FAIL: a bar thickness the draft declares at the widths the burger is drawn at is also the desktop tier\'s up to the collapse point', () => {
	const thickness = runBar( {} );
	assert.ok( thickness, 'burgerBarThickness is written' );
	for ( const w of [ 375, 768, 1040, 1059 ] ) {
		assert.equal( shown( thickness, w ), '1.5px', `${ w }px: ${ JSON.stringify( thickness ) }` );
	}
} );

test( 'control: a bar thickness of a menu that collapses at the tablet edge, or has no breakpoint, gets no desktop value', () => {
	for ( const over of [ { collapsePoint: 1024 }, { noPoint: true } ] ) {
		const thickness = runBar( over );
		assert.ok( thickness, 'burgerBarThickness is written' );
		assert.equal( thickness.desktop, undefined, JSON.stringify( [ over, thickness ] ) );
	}
} );

// The declared read a carried width takes is the one of the width its snap was copied from (the widest drawn read), never another drawn
// width's: the bar declares its 1.5px at the tablet width only (the phone shows it as a used size), and the collapsed header up to the
// breakpoint takes the tablet's declaration with the tablet's read.
test( 'MUST FAIL: a carried width takes the declared read of the width its snap came from, not of another drawn width', () => {
	const thickness = runBar( { declaredAt: [ 768 ] } );
	assert.ok( thickness, 'burgerBarThickness is written' );
	for ( const w of [ 768, 1040, 1059 ] ) {
		assert.equal( shown( thickness, w ), '1.5px', `${ w }px: ${ JSON.stringify( thickness ) }` );
	}
} );
