// A top-level section whose draft has no vertical padding is written as 0 top and bottom padding, where the theme's section-padding
// token would otherwise pad it (lib/fill-gutter.mjs::sectionPadBaseline, the vertical twin of the gutter's baseline). The site look
// draws a container nested in a banded wrapper, so its default paint of vertical padding is 0px and a draft 0 read as "equal"; a
// section straight in the page's main is paid the token by theme/sgs-theme/assets/css/layout-tokens.css (104px at Eye Care, 108px
// at Indus, 112px at Mama's: MM-150, EC-132, EC-128). The token ladders below are each clone's own (their theme-snapshot.json).
// The calibration is the checked-in record of sgs/container for Mama's (tests/fixtures/records/mamas-munches-redesign, default paint of
// vertical padding 0px at every width: the instance nested in the site look's wrapper); Indus's older record (default paint equal to
// its token) is the control for a calibration that already shows the token.
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { sectionPadBaseline, paysSectionPadding } from '../lib/fill-gutter.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const W3 = [ 375, 768, 1440 ];
const GUTTER = { mobile: '20px', tablet: '32px', desktop: '40px' };
const TOKENS = {
	mamas: { mobile: '64px', tablet: '80px', desktop: '112px' },
	indus: { mobile: '64px', tablet: '88px', desktop: '108px' },
	eyeCare: { mobile: '56px', tablet: '104px', desktop: '104px' },
};
const CAL = { 'sgs/container': loadCalibration( FIXTURE_RECORDS, 'sgs/container', 'mamas-munches-redesign' ) };
const INDUS_CAL = { 'sgs/container': loadCalibration( FIXTURE_RECORDS, 'sgs/container', 'indus-foods' ) };
for ( const cal of [ CAL, INDUS_CAL ] ) {
	if ( ! cal[ 'sgs/container' ]?.elements?.[ '' ] ) {
		throw new Error( 'no fixture record of sgs/container: node tools/record-fixtures.mjs --client <slug> --blocks sgs/container' );
	}
}
const test = nodeTest;
const box = ( top, bottom = top ) => ( { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'padding-top': `${ top }px`, 'padding-right': '0px', 'padding-bottom': `${ bottom }px`, 'padding-left': '0px' } );

// main > [wrappers...] > section; `pad`: the section's draft vertical padding [ top, bottom ] at every width; `wrappers`: attributes of
// the containers the section sits inside (the page's main first). Every element but the section draws zero padding.
function run( { pad = [ 0, 0 ], wrappers = [ { tagName: 'main', contentWidth: { desktop: 'full' } } ], section = TOKENS.mamas, sectionAttrs = {}, padAt = null, nested = false, cals = CAL } = {} ) {
	let leaf = { name: 'sgs/container', draftRef: '.sec', attributes: { tagName: 'section', ...sectionAttrs }, innerBlocks: nested ? [ { name: 'sgs/container', draftRef: '.in', attributes: { tagName: 'div' }, innerBlocks: [] } ] : [] };
	for ( const attributes of [ ...wrappers ].reverse() ) {
		leaf = { name: 'sgs/container', draftRef: '.w', attributes, innerBlocks: [ leaf ] };
	}
	const sk = [ leaf ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const depth = wrappers.length;
	const el = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 1000, h: 100 }, inFlow: true, words: '', href: null } );
	const widths = Object.fromEntries( [ ...W3, 1024, 1920 ].map( ( w ) => {
		const row = {};
		for ( let i = 0; i < depth; i++ ) {
			row[ `${ i }:` ] = el( box( 0 ) );
		}
		const p = padAt?.[ w ] ?? pad;
		row[ `${ depth }:` ] = el( box( p[ 0 ], p[ 1 ] ) );
		nested && ( row[ `${ depth + 1 }:` ] = el( box( 0 ) ) );
		return [ w, row ];
	} ) );
	const out = fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: { gutter: GUTTER, ...( section ? { section: { padding: section } } : {} ) } } }, calFor: ( b ) => cals[ b ] ?? null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { out, tree, index: depth };
}
const VERT = /^padding-(top|bottom)$/;
const rowsOf = ( out, index, list, key = 'property' ) => list.filter( ( x ) => VERT.test( x[ key ] ) && x.node.endsWith( `-${ index }` ) );
const equalVert = ( { out, index } ) => rowsOf( out, index, out.settled ).filter( ( x ) => 'equal' === x.reason ).map( ( x ) => x.property ).sort();
const handled = ( { out, index } ) => [ ...rowsOf( out, index, out.unmapped ), ...rowsOf( out, index, out.writes, 'prop' ).map( ( x ) => ( { property: x.prop } ) ) ].map( ( x ) => x.property ).sort();
const summary = ( r ) => JSON.stringify( [ r.out.settled.map( ( x ) => [ x.node, x.property, x.reason ] ), r.out.unmapped.map( ( x ) => [ x.node, x.property ] ), r.out.writes.map( ( x ) => [ x.node, x.prop, x.attr ] ), r.tree ] );

for ( const [ client, tokens ] of Object.entries( TOKENS ) ) {
	test( `${ client }: a top-level section drawn with no vertical padding is not settled equal to the calibrated default; its zero is written or asked`, () => {
		const r = run( { section: tokens } );
		assert.deepEqual( equalVert( r ), [], 'not equal to the default' );
		assert.deepEqual( handled( r ), [ 'padding-bottom', 'padding-top' ], 'the zero top and bottom go on to the setting that paints them' );
	} );
}

test( 'control: a calibration that already shows the token (Indus\'s older record) still has the zero written or asked, as before', () => {
	const r = run( { section: TOKENS.indus, cals: INDUS_CAL } );
	assert.deepEqual( equalVert( r ), [] );
	assert.deepEqual( handled( r ), [ 'padding-bottom', 'padding-top' ] );
} );

test( 'a section drawn with the token\'s own padding at a width is judged as before (negative control: the baseline is the default there)', () => {
	const withToken = run( { pad: [ 38, 38 ] } );
	const without = run( { pad: [ 38, 38 ], section: null } );
	assert.equal( summary( withToken ), summary( without ), 'a padded section is written the same whatever the token' );
} );

test( 'a section with a vertical padding at some width only is judged as before (it pays no token once its padding is written)', () => {
	const padAt = { 375: [ 0, 0 ], 768: [ 0, 0 ], 1024: [ 0, 0 ], 1440: [ 38, 38 ], 1920: [ 38, 38 ] };
	assert.equal( summary( run( { padAt } ) ), summary( run( { padAt, section: null } ) ) );
} );

test( 'negative control: a container nested in the section pays no section padding, so its zero stays equal', () => {
	assert.deepEqual( equalVert( { ...run( { nested: true } ), index: 2 } ), [ 'padding-bottom', 'padding-top' ] );
} );

test( 'negative control: a section inside a container other than main stays equal (the theme rule skips it)', () => {
	const r = run( { wrappers: [ { tagName: 'main', contentWidth: { desktop: 'full' } }, { tagName: 'div', contentWidth: { desktop: 'wide' } } ] } );
	assert.deepEqual( equalVert( r ), [ 'padding-bottom', 'padding-top' ] );
} );

test( 'negative control: a section inside a header or a footer element stays equal', () => {
	for ( const tagName of [ 'header', 'footer' ] ) {
		const r = run( { wrappers: [ { tagName, contentWidth: { desktop: 'full' } } ] } );
		assert.deepEqual( equalVert( r ), [ 'padding-bottom', 'padding-top' ], tagName );
	}
} );

test( 'negative control: a site with no section-padding token keeps the calibrated default', () => {
	assert.deepEqual( equalVert( run( { section: null } ) ), [ 'padding-bottom', 'padding-top' ] );
} );

test( 'negative control: a token of 0 is the default paint too', () => {
	assert.deepEqual( equalVert( run( { section: { mobile: '0px', tablet: '0px', desktop: '0px' } } ) ), [ 'padding-bottom', 'padding-top' ] );
} );

test( 'a section at the top of the page (no wrapper node: the theme\'s main holds it) pays the token too', () => {
	assert.deepEqual( equalVert( run( { wrappers: [] } ) ), [] );
} );

test( 'the side padding is judged exactly as before (the gutter rule is untouched)', () => {
	const sides = ( r ) => JSON.stringify( r.out.settled.filter( ( x ) => /^padding-(left|right)$/.test( x.property ) ).map( ( x ) => [ x.node, x.property, x.reason ] ) );
	assert.equal( sides( run() ), sides( run( { section: null } ) ) );
} );

// The drift guard: the exclusions fill-gutter.mjs::insideNoPad encodes are the ones the theme rule lists.
test( 'the theme rule\'s exclusions are the ones Fill encodes (a section class on an ancestor, header, footer, a container other than main)', () => {
	const css = fs.readFileSync( new URL( '../../../theme/sgs-theme/assets/css/layout-tokens.css', import.meta.url ), 'utf8' );
	const selectors = [ ...css.matchAll( /:where\(\.sgs-container--section-pad:not\(([^\n]*?)\)\)\s*\{/g ) ].map( ( m ) => m[ 1 ] );
	assert.ok( selectors.length >= 3, 'the rule is printed for each tier' );
	for ( const sel of selectors ) {
		assert.equal( sel, '.sgs-container--section-pad .sgs-container--section-pad, header *, footer *, .sgs-container:not(main) .sgs-container--section-pad' );
	}
} );

// The baseline function itself, on a hand-made state (the fill-gutter.test.mjs shape).
const state = ( nodes ) => ( { db, flat: nodes.map( ( n ) => ( { attributes: n.attributes ?? {} } ) ), nodes: nodes.map( ( n ) => ( { name: n.name, parent: n.parent ?? null, targets: [] } ) ), rawSnapshot: { settings: { custom: { gutter: GUTTER, section: { padding: TOKENS.eyeCare } } } }, reads: { widths: {} } } );
const zero = { 375: '0px', 768: '0px', 1440: '0px' };
const drafts = { 'padding-top': zero, 'padding-bottom': zero, 'padding-left': zero, 'padding-right': zero };
const base = () => '0px';

test( 'the baseline is the token of the tier the width shows, on the root slot only, where the draft value is 0', () => {
	const st = state( [ { name: 'sgs/container' } ] );
	const rec = { index: 0, name: 'sgs/container', parent: null };
	const at = sectionPadBaseline( st, rec, 'padding-top', zero, drafts, base );
	assert.equal( at( '', 375 ), '56px' );
	assert.equal( at( '', 768 ), '104px' );
	assert.equal( at( '', 1440 ), '104px' );
	assert.equal( at( '.sgs-container__inner', 1440 ), '0px', 'the band part keeps its calibrated default' );
	assert.equal( sectionPadBaseline( st, rec, 'padding-top', { ...zero, 768: '24px' }, drafts, base )( '', 768 ), '0px', 'a width whose value is not 0 is judged against the default' );
	assert.equal( sectionPadBaseline( st, rec, 'padding-left', zero, drafts, base ), base, 'a side padding is the gutter\'s, never the token' );
	assert.equal( sectionPadBaseline( st, rec, 'padding-top', zero, { ...drafts, 'padding-bottom': { ...zero, 1440: '10px' } }, base ), base, 'a vertical padding at any width: the default as before' );
} );

test( 'a block that is not a page section (a hero, a header row) pays no section padding even where it has a band', () => {
	for ( const name of [ 'sgs/hero', 'sgs/site-header', 'sgs/tabs' ] ) {
		const st = state( [ { name, attributes: { contentWidth: { desktop: 'wide' } } } ] );
		assert.equal( paysSectionPadding( st, { index: 0, name, parent: null }, drafts ), null, name );
		const asSection = state( [ { name: 'sgs/container', attributes: { contentWidth: { desktop: 'wide' } } } ] );
		assert.ok( paysSectionPadding( asSection, { index: 0, name: 'sgs/container', parent: null }, drafts ), 'the same band on a container pays it' );
	}
} );

test( 'a section inside an element the theme rule skips pays none, whatever block prints that element', () => {
	for ( const tagName of [ 'header', 'footer' ] ) {
		const st = state( [ { name: 'core/group', attributes: { tagName } }, { name: 'sgs/container', parent: 0 } ] );
		assert.equal( paysSectionPadding( st, { index: 1, name: 'sgs/container', parent: 0 }, drafts ), null, tagName );
	}
	const plain = state( [ { name: 'core/group', attributes: { tagName: 'div' } }, { name: 'sgs/container', parent: 0 } ] );
	assert.ok( paysSectionPadding( plain, { index: 1, name: 'sgs/container', parent: 0 }, drafts ), 'a plain wrapper that is no container does not stop it' );
} );
