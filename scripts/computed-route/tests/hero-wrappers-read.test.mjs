// A split hero's dissolved wrappers are read and written on the hero itself (fix card R003; Indus inner-page heroes, IN-169, IN-170,
// IN-173, MM-091). The skeleton (lib/skeleton-rules.mjs rule heroInner) dissolves the grid wrapper, the content wrapper and the media
// wrapper, so the hero must be handed each one (the content column as the draft element of the hero's content slot, the grid and media
// wrappers as `draftHostWrappers`, lib/skeleton-hero-wrappers.mjs) and Fill must read the grid's columns, gaps and alignment as the
// hero's own (lib/fill-host-wrappers.mjs). The skeleton halves run on a synthetic draft and on a trimmed real draft of each client;
// the Fill half runs the real resolver on the Indus hero's setting record. Pure functions only, real framework DB.
// Mutation list: tests/hero-wrappers-read.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import zlib from 'zlib';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree, skeletonProblems, HOST_GRID_SLOT, HOST_MEDIA_SLOT } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { foldHostWrappers } from '../lib/fill-host-wrappers.mjs';
import { ledgerTargets } from '../lib/ledger-pairs.mjs';
import { namedReads } from '../lib/skeleton-paint-conservation.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const db = openDb();
const facts = loadFacts( { db, client: 'fixture-client', repo: REPO } );
const CONTENT = '.sgs-hero__content';
const MEDIA = '.sgs-bg-media > .sgs-media-stack > .sgs-media-el';
// The Indus hero's setting record (the plain block's settings and the slot each paints at), which every client's hero is calibrated from.
const heroRecord = JSON.parse( zlib.gunzipSync( fs.readFileSync( path.join( HERE, 'fixtures/records/indus-foods/hero.record.json.gz' ) ) ) );
const calSettings = ( slug ) => ( 'sgs/hero' === slug ? heroRecord.settings : {} );

function inventory( rows ) {
	const els = [];
	const add = ( id, parent, tag, words = '', style = '' ) => {
		const depth = parent ? els.find( ( p ) => p.key === `Root/${ parent }#0` ).depth + 1 : 0;
		els.push( { key: `Root/${ id }#0`, parentKey: parent ? `Root/${ parent }#0` : null, depth, tag, template: 'Root', tpl: id, attrs: style ? { style } : {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ id }">${ words }</${ tag }>`, box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, 21 === parent && id > 21 ? { x: ( id - 21 ) * 50, y: 630, w: 40, h: 20 } : { x: 0, y: id * 30, w: 100, h: 20 } ] ) ), visible: { 375: true, 768: true, 1440: true }, display: style.includes( 'grid' ) ? 'grid' : style.includes( 'flex' ) ? 'flex' : 'block', flexDirection: style.includes( 'column' ) ? 'column' : 'row', screenshots: {} } );
	};
	add( 1, null, 'main' );
	add( 2, 1, 'section', '', 'padding:64px 40px' );
	rows.forEach( ( r ) => add( ...r ) );
	add( 90, 1, 'section', '', 'padding:72px 40px' );
	add( 91, 90, 'div', '', 'display:flex;flex-direction:column;gap:24px' );
	add( 92, 91, 'h2', 'Write to us' );
	add( 93, 91, 'p', 'We reply within a day.' );
	for ( const e of [ ...els ].reverse() ) {
		const parent = els.find( ( p ) => p.key === e.parentKey );
		parent && ( parent.allText = [ parent.allText, e.allText ].filter( Boolean ).join( ' ' ).trim() );
	}
	return { checks: {}, source: 'fixture', root: 'main', generated: 'fixture', elements: els };
}
const propose = ( inv ) => proposeSkeleton( { inventory: inv, facts, surface: 'fixture', surfaceKind: 'page', surfaceName: 'Fixture', db, calSettings } );
const all = ( list ) => list.flatMap( ( n ) => [ n, ...all( n.innerBlocks || [] ) ] );
const heroOf = ( r ) => all( r.skeleton ).find( ( n ) => 'sgs/hero' === n.name );
const run = ( rows ) => propose( inventory( rows ) );
const real = ( name ) => propose( JSON.parse( fs.readFileSync( path.join( HERE, `fixtures/hero-wrappers/${ name }.inventory.json` ), 'utf8' ) ) );

const COL = 'display:flex;flex-direction:column;gap:12px';
// section 2 (the hero) > grid wrapper 3 (two columns) > [ content wrapper 4 (heading, lead, more words), media wrapper 8 (picture 9) ]
const GRID = 'display:grid;grid-template-columns:1.05fr .95fr;gap:72px;align-items:center';
const HERO = [ [ 3, 2, 'div', '', GRID ], [ 4, 3, 'div', '', COL ], [ 5, 4, 'h1', 'Supporting the trade' ], [ 6, 4, 'p', 'Questions about an order? Get in touch.' ], [ 7, 4, 'p', 'More words here' ], [ 8, 3, 'div', '', 'display:block' ], [ 9, 8, 'img' ] ];
// the same hero with a breadcrumb trail in a band above its columns: band 20 > [ trail 21 (Home / Products / Rice), grid 3 ]
const TRAIL = [ [ 20, 2, 'div', '', 'max-width:1240px;margin:0 auto' ], [ 21, 20, 'div', '', 'display:flex;gap:8px' ], [ 22, 21, 'a', 'Home' ], [ 23, 21, 'span', '/' ], [ 24, 21, 'a', 'Products' ], [ 25, 21, 'span', '/' ], [ 26, 21, 'span', 'Rice' ] ];
const inBand = ( rows ) => [ ...TRAIL, ...rows.map( ( r ) => ( 2 === r[ 1 ] ? [ r[ 0 ], 20, ...r.slice( 2 ) ] : r ) ) ];

test( 'the hero is handed its grid wrapper and media wrapper, and keeps its content wrapper as the content column', () => {
	const hero = heroOf( run( HERO ) );
	assert.ok( hero, 'the first section is the hero' );
	assert.deepEqual( hero.draftHostWrappers?.grid, { tpl: 'Root/3#0' }, 'the grid wrapper' );
	assert.deepEqual( hero.draftHostWrappers?.media, { tpl: 'Root/8#0' }, 'the media wrapper' );
	assert.equal( hero.draftHostWrappers?.mediaSlot, MEDIA, 'the media part the media wrapper folds onto' );
	assert.deepEqual( hero.draftSlots?.[ CONTENT ], { tpl: 'Root/4#0' }, 'the content wrapper (control: unchanged)' );
	assert.deepEqual( skeletonProblems( [ hero ] ), [], 'the key is one Fill accepts' );
} );

test( 'controls: a picture that is the grid\'s own cell has no media wrapper; a hero with no picture has no wrappers; a hero\'s grid is no wrapper of a stacked hero', () => {
	const cell = heroOf( run( [ [ 3, 2, 'div', '', GRID ], [ 4, 3, 'div', '', COL ], [ 5, 4, 'h1', 'Supporting the trade' ], [ 6, 4, 'p', 'Questions about an order? Get in touch.' ], [ 9, 3, 'img' ] ] ) );
	assert.deepEqual( cell.draftHostWrappers?.grid, { tpl: 'Root/3#0' } );
	assert.equal( cell.draftHostWrappers?.media, undefined, 'no wrapper between the grid and the picture' );
	assert.equal( cell.draftHostWrappers?.mediaSlot, undefined, 'no media slot without a media wrapper' );
	const plain = heroOf( run( [ [ 3, 2, 'div', '', GRID ], [ 4, 3, 'div', '', COL ], [ 5, 4, 'h1', 'Supporting the trade' ], [ 6, 4, 'p', 'Questions about an order? Get in touch.' ] ] ) );
	assert.equal( plain.draftHostWrappers, undefined, 'a hero without a picture hands Fill no wrapper' );
	const stacked = heroOf( run( [ [ 3, 2, 'div', '', COL ], [ 5, 3, 'h1', 'Supporting the trade' ], [ 6, 3, 'p', 'Questions about an order? Get in touch.' ], [ 9, 3, 'img' ] ] ) );
	assert.equal( stacked.draftHostWrappers, undefined, 'a picture with no worded column beside it has no grid' );
} );

test( 'the breadcrumb trail above the columns is the hero\'s own part: the content wrapper is still the content column (IN-173)', () => {
	const hero = heroOf( run( inBand( HERO ) ) );
	assert.deepEqual( hero.draftSlots?.[ CONTENT ], { tpl: 'Root/4#0' } );
	assert.deepEqual( hero.draftHostWrappers?.grid, { tpl: 'Root/3#0' } );
	assert.deepEqual( hero.draftHostWrappers?.media, { tpl: 'Root/8#0' } );
} );

test( 'negative control: words outside the content wrapper that are no trail keep it from being the content column', () => {
	const tagline = [ [ 20, 2, 'div', '', 'max-width:1240px;margin:0 auto' ], [ 21, 20, 'p', 'Free delivery on every trade order' ], ...HERO.map( ( r ) => ( 2 === r[ 1 ] ? [ r[ 0 ], 20, ...r.slice( 2 ) ] : r ) ) ];
	const hero = heroOf( run( tagline ) );
	assert.equal( hero.draftSlots?.[ CONTENT ], undefined, 'the column does not hold every word of the hero' );
	assert.deepEqual( hero.draftHostWrappers?.grid, { tpl: 'Root/3#0' }, 'the grid is still handed over' );
} );

test( 'real drafts: Indus names its grid, media wrapper and content column behind a breadcrumb row; Mama\'s names a grid whose picture is its cell; Eye Care\'s background hero names none', () => {
	const indus = heroOf( real( 'indus-certifications' ) );
	assert.deepEqual( indus.draftHostWrappers, { grid: { tpl: 'Root/329#0' }, media: { tpl: 'Root/340#0' }, mediaSlot: MEDIA } );
	assert.deepEqual( indus.draftSlots[ CONTENT ], { tpl: 'Root/330#0' }, 'the content div beside the breadcrumb row' );
	assert.deepEqual( indus.draftSlots[ MEDIA ], { tpl: 'Root/341#0' }, 'the picture frame (control: unchanged)' );
	assert.deepEqual( indus.decided, { contentWidth: { desktop: '1240px' } }, 'the width cap (control: unchanged)' );
	const mamas = heroOf( real( 'mamas-contact' ) );
	assert.deepEqual( mamas.draftHostWrappers, { grid: { tpl: 'Root/10#0' } } );
	assert.deepEqual( mamas.draftSlots[ CONTENT ], { tpl: 'Root/11#0' }, 'control: unchanged' );
	const eye = heroOf( real( 'eyecare-home' ) );
	assert.equal( eye.draftHostWrappers, undefined, 'a hero drawn over a background picture has no split wrappers' );
	assert.deepEqual( eye.draftSlots[ CONTENT ], { tpl: 'Root/117#0' }, 'control: unchanged' );
} );

// ---- Fill ----

const W = [ 375, 768, 1440 ];
const snap = ( styles ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 100 }, layoutRect: { x: 0, y: 0, w: 300, h: 100 }, inFlow: true, words: '', href: null } );
// The Indus certifications hero (Root/316): the section is a block; its grid wrapper (Root/329) is two columns at 1440 and one at 768 and 375.
const GRID_READ = { 1440: { cols: '613.188px 554.797px', declared: 'minmax(0px, 1.05fr) minmax(0px, 0.95fr)', gap: '72px' }, 768: { cols: '704px', declared: '1fr', gap: '44px' }, 375: { cols: '335px', declared: '1fr', gap: '36px' } };
const skeleton = ( wrappers = { grid: { tpl: 'Root/329#0' }, media: { tpl: 'Root/340#0' }, mediaSlot: MEDIA } ) => [ { name: 'sgs/hero', attributes: { variant: 'split' }, draftRef: { tpl: 'Root/316#0' }, draftSlots: { [ CONTENT ]: { tpl: 'Root/330#0' }, [ MEDIA ]: { tpl: 'Root/341#0' } }, draftHostWrappers: wrappers, innerBlocks: [] } ];

function readsFor( nodes, { grid = ( w ) => ( { display: 'grid', 'grid-template-columns': GRID_READ[ w ].cols, 'row-gap': GRID_READ[ w ].gap, 'column-gap': GRID_READ[ w ].gap, 'align-items': 'center' } ), gridDeclared = ( w ) => ( { 'grid-template-columns': GRID_READ[ w ].declared, gap: GRID_READ[ w ].gap, 'align-items': 'center' } ), media = () => ( { 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' } ), mediaDeclared = () => ( {} ), part = () => ( {} ), partDeclared = () => ( {} ), drawn = () => true, layout = false } = {} ) {
	const id = ( slot ) => nodes[ 0 ].targets.find( ( t ) => t.slot === slot )?.id;
	const widths = {};
	const declared = {};
	for ( const w of W ) {
		widths[ w ] = {
			[ id( '' ) ]: { ...snap( { display: 'block', 'grid-template-columns': 'none', 'row-gap': 'normal', 'column-gap': 'normal', 'align-items': 'normal', 'padding-top': '64px' } ), ...( layout ? { layoutDisplay: 'block', layoutChildren: 3 } : {} ) },
			[ id( CONTENT ) ]: snap( { 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' } ),
			[ id( MEDIA ) ]: snap( { 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', ...part( w ) } ),
		};
		declared[ w ] = { [ id( '' ) ]: {}, [ id( CONTENT ) ]: {}, [ id( MEDIA ) ]: partDeclared( w ) };
		if ( id( HOST_GRID_SLOT ) ) {
			// A width the wrapper is not drawn at reads as missing, whatever styles the browser still reports.
			widths[ w ][ id( HOST_GRID_SLOT ) ] = { ...snap( grid( w ) ), ...( layout ? { layoutDisplay: grid( w ).display, layoutChildren: 2 } : {} ), ...( drawn( w ) ? {} : { missing: true } ) };
			declared[ w ][ id( HOST_GRID_SLOT ) ] = gridDeclared( w );
		}
		if ( id( HOST_MEDIA_SLOT ) ) {
			widths[ w ][ id( HOST_MEDIA_SLOT ) ] = snap( media( w ) );
			declared[ w ][ id( HOST_MEDIA_SLOT ) ] = mediaDeclared( w );
		}
	}
	return { widths, declared, sweep: { [ id( '' ) ]: { 'column-gap': [ { width: 1440, value: 'normal' } ] }, [ id( HOST_GRID_SLOT ) ]: { gap: [ { width: 1440, value: '72px' } ] } }, origin: 'http://127.0.0.1:1' };
}

function fill( { wrappers, cal = heroRecord, ...o } = {}, fold = true ) {
	const sk = skeleton( wrappers );
	const nodes = skeletonNodes( sk );
	const tree = cleanTree( sk );
	addRefs( tree, 'page' );
	const reads = readsFor( nodes, o );
	const lines = fold ? foldHostWrappers( reads, nodes ) : [];
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => cal, fixtures: null, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { out, node: tree[ 0 ], lines, reads, nodes };
}

test( 'the grid wrapper\'s columns, gap and alignment are written on the hero per device (IN-169, MM-091)', () => {
	const { node, lines, reads, nodes } = fill();
	assert.deepEqual( node.attributes.gap, { mobile: '36px', tablet: '44px', desktop: '72px' } );
	assert.equal( node.attributes.alignItems?.desktop, 'center' );
	assert.match( node.attributes.gridTemplateColumns?.desktop ?? '', /1\.05fr.*0\.95fr/, JSON.stringify( node.attributes.gridTemplateColumns ) );
	assert.equal( node.attributes.gridTemplateColumns?.tablet, '1fr', 'one column at 768, where the draft stacks' );
	assert.ok( lines.some( ( l ) => /grid wrapper \(Root\/329#0\)/.test( l ) ), lines.join( '\n' ) );
	assert.deepEqual( nodes[ 0 ].targets.map( ( t ) => t.slot ), [ '', CONTENT, MEDIA ], 'the wrapper targets are gone before anything resolves' );
	assert.ok( W.every( ( w ) => Object.keys( reads.widths[ w ] ).every( ( k ) => ! k.includes( '>host-' ) ) ), 'the wrappers\' reads are gone' );
} );

test( 'without the fold the same reads write none of it (the hero keeps the block\'s own two equal columns)', () => {
	const { node } = fill( {}, false );
	assert.equal( node.attributes.gap, undefined );
	assert.equal( node.attributes.gridTemplateColumns, undefined );
} );

test( 'controls: a width the wrapper is not drawn at keeps the hero\'s own read; a flex wrapper hands the hero its gap but no grid display; the content and media reads stay', () => {
	const hidden = fill( { drawn: ( w ) => 375 !== w } );
	assert.equal( hidden.reads.widths[ 375 ][ '0:' ].styles[ 'column-gap' ], 'normal', 'no wrapper read at 375: the hero\'s own read stays there' );
	assert.deepEqual( [ 768, 1440 ].map( ( w ) => hidden.reads.widths[ w ][ '0:' ].styles[ 'column-gap' ] ), [ '44px', '72px' ] );
	const flex = fill( { grid: ( w ) => ( { display: 'flex', 'grid-template-columns': 'none', 'row-gap': GRID_READ[ w ].gap, 'column-gap': GRID_READ[ w ].gap, 'align-items': 'center' } ), gridDeclared: ( w ) => ( { gap: GRID_READ[ w ].gap } ) } );
	assert.deepEqual( flex.node.attributes.gap, { mobile: '36px', tablet: '44px', desktop: '72px' } );
	assert.equal( flex.reads.widths[ 1440 ][ '0:' ].styles.display, 'block', 'the hero\'s own display stays: only a grid wrapper makes it a grid' );
	const grid = fill();
	assert.deepEqual( grid.reads.widths[ 1440 ][ '0:' ].styles[ 'padding-top' ], '64px', 'the hero\'s own padding is the section\'s' );
	assert.equal( grid.node.attributes.contentPadding, undefined, 'the content column pads nothing (control: unchanged)' );
} );

test( 'a hero handed no wrapper folds nothing', () => {
	const sk = skeleton( undefined );
	delete sk[ 0 ].draftHostWrappers;
	const nodes = skeletonNodes( sk );
	assert.deepEqual( foldHostWrappers( readsFor( nodes ), nodes ), [] );
} );

test( 'the media wrapper\'s padding adds to the media part\'s, and a box size only it declares becomes the part\'s; a size the part declares stays', () => {
	const pad = ( w ) => ( { 'padding-top': '10px', 'padding-right': '12px', 'padding-bottom': '0px', 'padding-left': '12px', height: '416.1px', 'min-height': '300px' } );
	const own = ( w ) => ( { 'padding-top': '4px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'min-height': '200px' } );
	const { reads } = fill( { media: pad, mediaDeclared: () => ( { height: '416px', 'min-height': '300px' } ), part: own, partDeclared: () => ( { 'min-height': '200px' } ) } );
	const part = reads.widths[ 1440 ][ '0:' + MEDIA ];
	assert.equal( part.styles[ 'padding-top' ], '14px', '10 + 4' );
	assert.equal( part.styles[ 'padding-right' ], '12px' );
	assert.equal( part.styles[ 'padding-bottom' ], '0px', 'a side the wrapper does not pad is unchanged' );
	assert.equal( part.styles.height, '416.1px', 'the wrapper declares the box height, the part none' );
	assert.equal( part.styles[ 'min-height' ], '200px', 'the part declares its own minimum, so the wrapper\'s does not replace it' );
	assert.equal( reads.declared[ 1440 ][ '0:' + MEDIA ].height, '416px' );
} );

test( 'a media wrapper whose hero reads no media part folds nothing and says so (an unmapped row, never silent)', () => {
	const { lines, reads } = fill( { wrappers: { grid: { tpl: 'Root/329#0' }, media: { tpl: 'Root/340#0' } } } );
	assert.ok( lines.some( ( l ) => /media wrapper \(Root\/340#0\) folded nothing onto the hero/.test( l ) ), lines.join( '\n' ) );
	assert.equal( reads.widths[ 1440 ][ '0:' + MEDIA ].styles[ 'padding-top' ], '0px' );
} );

test( 'the key is a draft key: stripped from the block tree, checked, paired with no live element and read for no paint', () => {
	const sk = skeleton();
	assert.equal( 'draftHostWrappers' in cleanTree( sk )[ 0 ], false );
	assert.deepEqual( skeletonProblems( sk ), [] );
	assert.match( skeletonProblems( skeleton( { grid: { text: 'x' } } ) ).join( ' ' ), /draftHostWrappers must be/ );
	assert.match( skeletonProblems( skeleton( { grid: { tpl: 'Root/1#0' }, extra: 1 } ) ).join( ' ' ), /draftHostWrappers must be/ );
	assert.match( skeletonProblems( skeleton( { mediaSlot: MEDIA } ) ).join( ' ' ), /draftHostWrappers must be/ );
	assert.ok( ledgerTargets( sk, 'about' ).every( ( t ) => ! [ HOST_GRID_SLOT, HOST_MEDIA_SLOT ].includes( t.slot ) ), 'the ledger pairs no live element with them' );
	const named = namedReads( sk );
	assert.equal( named.has( 'Root/329#0' ) || named.has( 'Root/340#0' ), false, 'paint conservation counts the wrappers as unread paint' );
	assert.equal( named.get( 'Root/330#0' ), 'full', 'the content column is read in full (control)' );
} );

// ---- The folded grid keeps its layout for the gap judge, and a centring grid still writes alignItems (IN-170, IN-197, MM-091) ----

test( 'MUST FAIL: the wrapper\'s gap is judged by the wrapper\'s grid layout once it is the hero\'s, not by the hero\'s own block box (IN-170)', () => {
	const { node, reads } = fill( { layout: true } );
	assert.equal( reads.widths[ 1440 ][ '0:' ].layoutDisplay, 'grid', 'the hero\'s read now carries the wrapper\'s layout' );
	assert.equal( reads.widths[ 1440 ][ '0:' ].layoutChildren, 2 );
	assert.deepEqual( node.attributes.gap, { mobile: '36px', tablet: '44px', desktop: '72px' }, 'the gap a grid of two items paints is written' );
} );

test( 'negative control: a flex wrapper keeps the hero\'s own block layout, so the hero\'s display is not made a grid', () => {
	const flex = fill( { layout: true, grid: ( w ) => ( { display: 'flex', 'grid-template-columns': 'none', 'row-gap': GRID_READ[ w ].gap, 'column-gap': GRID_READ[ w ].gap, 'align-items': 'center' } ) } );
	assert.equal( flex.reads.widths[ 1440 ][ '0:' ].layoutDisplay, 'block' );
} );

// A hero whose own default paint already centres its items (the site look measured `align-items: center` on the root): the draft's
// centring grid is equal to it, yet the block fills its media into the row unless alignItems is set.
const centring = () => {
	const cal = JSON.parse( JSON.stringify( heroRecord ) );
	for ( const w of Object.keys( cal.elements[ '' ] ) ) {
		cal.elements[ '' ][ w ][ 'align-items' ] = 'center';
	}
	return cal;
};

test( 'MUST FAIL: a draft grid that centres its items is written alignItems although the block\'s own paint already centres (IN-197, MM-091)', () => {
	const { node, out } = fill( { cal: centring(), layout: true } );
	assert.equal( node.attributes.alignItems?.desktop, 'center', JSON.stringify( node.attributes.alignItems ) );
	assert.ok( out.notes.some( ( n ) => /lib\/fill-split-align\.mjs/.test( n ) ), 'the pass says it wrote it' );
	assert.ok( ! ( out.settled || [] ).some( ( r ) => 'align-items' === r.property && '' === r.slot && 'equal' === r.reason ), 'no equal row is left for it' );
} );

test( 'negative controls: a draft grid that stretches its items, a hero with no dissolved wrapper and a hero that already holds alignItems get no write from the pass', () => {
	const stretch = fill( { cal: centring(), layout: true, grid: ( w ) => ( { display: 'grid', 'grid-template-columns': GRID_READ[ w ].cols, 'row-gap': GRID_READ[ w ].gap, 'column-gap': GRID_READ[ w ].gap, 'align-items': 'normal' } ), gridDeclared: ( w ) => ( { gap: GRID_READ[ w ].gap } ) } );
	assert.equal( stretch.out.notes.some( ( n ) => /lib\/fill-split-align\.mjs/.test( n ) ), false );
	const none = fill( { cal: centring(), layout: true }, false );
	assert.equal( none.out.notes.some( ( n ) => /lib\/fill-split-align\.mjs/.test( n ) ), false );
} );
