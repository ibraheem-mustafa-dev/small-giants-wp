// The page dimming behind the drawers and the basket panel (lib/fill-scrim.mjs; Spec 48 FR-48-8, plan RF1). Real case: Mama's
// draft dims the page with a fixed backdrop painted `rgba(58, 42, 34, 0.45)` that fades its opacity over 0.25s; the hand-built
// site sets `scrimColour` #3a2a22, `scrimOpacity` 0.45 and `scrimFadeDuration` 250 on the drawer and the basket, and the clone wrote
// none, so both dimmed with the block's black at 0.55. The facts are an excerpt of the real fact record.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { backdropLook, backdropCoversHeader, scrimWrites, drawerScrimBlocks } from '../lib/fill-scrim.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const facts = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'scrim', 'mamas-header.facts.json' ), 'utf8' ) );
const db = openDb();
const scrimBlocks = drawerScrimBlocks( db );
const declares = ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );
const defaultOf = ( b, a ) => JSON.parse( db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a )?.default_value ?? 'null' );
const tree = () => [ { name: 'sgs/nav-drawer', attributes: {} }, { name: 'sgs/cart', attributes: {} }, { name: 'sgs/container', attributes: {} } ];
const run = ( f = facts ) => {
	const flat = tree();
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name } ) );
	return { flat, ...scrimWrites( { nodes, flat, refOf: ( n ) => n.name, facts: f, scrimBlocks, defaultOf, declares } ) };
};

test( 'MUST FAIL: the framework DB names the blocks whose scrim sits behind a drawer or the basket panel, and no other scrim block', () => {
	assert.deepEqual( [ ...scrimBlocks ].sort(), [ 'sgs/cart', 'sgs/nav-drawer' ] );
	for ( const other of [ 'sgs/gallery', 'sgs/product-search', 'sgs/nav-bar-menu' ] ) {
		assert.ok( ! scrimBlocks.has( other ), `${ other }'s scrim dims something else (a lightbox, a dropdown, the search)` );
	}
} );

// A backdrop whose declared colour and opacity are the given values, in the fixture's own element.
const withCss = ( edit ) => {
	const f = JSON.parse( JSON.stringify( facts ) );
	const t = f.elements[ 'SiteHeader/55' ].template.style;
	t.static = edit( t.static );
	return f;
};
const colourOf = ( value ) => ( rows ) => rows.map( ( [ p, v ] ) => ( 'background-color' === p ? [ p, value ] : [ p, v ] ) );

test( 'MUST FAIL: a plain rgb() colour has no alpha, so its blue is not read as one', () => {
	assert.deepEqual( backdropLook( withCss( colourOf( 'rgb(58, 42, 34)' ) ) ).opacity, 1 );
	assert.equal( backdropLook( withCss( colourOf( 'rgb(58 42 34 / 45%)' ) ) ).opacity, 0.45 );
	assert.equal( backdropLook( withCss( colourOf( 'rgba(58, 42, 34, 0.45)' ) ) ).opacity, 0.45 );
	assert.equal( backdropLook( withCss( colourOf( 'rgb(58 42 34 / 0.3)' ) ) ).opacity, 0.3 );
} );

test( 'MUST FAIL: a static opacity of 0 (the backdrop hidden at rest) or an opacity the backdrop fades is not its strength', () => {
	const add = ( v ) => ( rows ) => [ ...rows, [ 'opacity', v ] ];
	const still = ( r ) => r.filter( ( [ p ] ) => 'transition-property' !== p );
	assert.equal( backdropLook( withCss( add( '0' ) ) ).opacity, 0.45, 'a class or state shows it later' );
	assert.equal( backdropLook( withCss( ( r ) => add( '0' )( still( r ) ) ) ).opacity, 0.45, 'a static 0 with no transition is still its hidden rest' );
	assert.equal( backdropLook( withCss( ( r ) => add( '0.5' )( r.filter( ( [ p ] ) => 'transition-property' !== p ) ) ) ).opacity, 0.225, 'a constant opacity multiplies the alpha of the colour' );
	assert.equal( backdropLook( withCss( add( '0.5' ) ) ).opacity, 0.45, 'an opacity the backdrop fades is a rest value' );
} );

test( 'MUST FAIL: a block that does not declare a scrim setting is never written it', () => {
	const flat = [ { name: 'sgs/cart', attributes: {} } ];
	const only = ( a ) => ( b, attr ) => attr !== a && declares( b, attr );
	scrimWrites( { nodes: [ { index: 0, name: 'sgs/cart' } ], flat, refOf: ( n ) => n.name, facts, scrimBlocks, defaultOf: () => null, declares: only( 'scrimFadeDuration' ) } );
	assert.equal( flat[ 0 ].attributes.scrimFadeDuration, undefined );
	assert.equal( flat[ 0 ].attributes.scrimColour, '#3a2a22' );
} );

test( 'MUST FAIL: the draft\'s backdrop is read as an opaque colour, a strength and a fade', () => {
	assert.deepEqual( backdropLook( facts ), { colour: '#3a2a22', opacity: 0.45, blur: null, fade: 250 } );
} );

test( 'MUST FAIL: the drawer and the basket take the draft\'s scrim colour, opacity and fade, the container nothing', () => {
	const { flat, writes } = run();
	for ( const n of flat.slice( 0, 2 ) ) {
		assert.equal( n.attributes.scrimColour, '#3a2a22', n.name );
		assert.deepEqual( n.attributes.scrimOpacity, { desktop: 0.45 }, n.name );
		assert.equal( n.attributes.scrimFadeDuration, 250, n.name );
		assert.equal( undefined, n.attributes.scrimBlur, 'a draft with no blur writes none' );
	}
	assert.deepEqual( flat[ 2 ].attributes, {} );
	assert.equal( writes.length, 6 );
} );

test( 'negative control: no backdrop part in the draft writes nothing, and a set value is kept', () => {
	assert.equal( run( { surfaces: {}, elements: {} } ).writes.length, 0 );
	const flat = [ { name: 'sgs/cart', attributes: { scrimColour: '#112233' } } ];
	scrimWrites( { nodes: [ { index: 0, name: 'sgs/cart' } ], flat, refOf: ( n ) => n.name, facts, scrimBlocks, defaultOf, declares } );
	assert.equal( flat[ 0 ].attributes.scrimColour, '#112233' );
} );

test( 'negative control: a value equal to the setting\'s default is not written', () => {
	const same = JSON.parse( JSON.stringify( facts ) );
	same.elements[ 'SiteHeader/55' ].template.style.static = same.elements[ 'SiteHeader/55' ].template.style.static.map( ( [ p, v ] ) => ( 'background-color' === p ? [ p, 'rgba(0, 0, 0, 0.55)' ] : [ p, v ] ) );
	const { flat } = run( same );
	assert.equal( undefined, flat[ 0 ].attributes.scrimColour );
	assert.equal( undefined, flat[ 0 ].attributes.scrimOpacity );
	assert.equal( flat[ 0 ].attributes.scrimFadeDuration, 250 );
} );

// IN-014: a draft that draws its backdrop as a surface of its own (kind backdrop, the one the drawer and the menus share) rather than a
// part of the drawer's surface: the same element's colour, strength and blur are the drawer's scrim.
test( 'MUST FAIL: a surface of kind backdrop gives the scrim as a backdrop part does', () => {
	const f = JSON.parse( JSON.stringify( facts ) );
	const surface = Object.values( f.surfaces ).find( ( x ) => ( x.parts || [] ).some( ( p ) => 'backdrop' === p.kind ) );
	const root = surface.parts.find( ( p ) => 'backdrop' === p.kind ).roots[ 0 ];
	f.elements[ root ].template.style.static.push( [ 'backdrop-filter', 'blur(2px)' ] );
	const part = backdropLook( f );
	surface.parts = surface.parts.filter( ( p ) => 'backdrop' !== p.kind );
	assert.equal( backdropLook( f ), null, 'control: with no backdrop part and no backdrop surface the draft draws none' );
	f.surfaces[ 'S-backdrop' ] = { id: 'S-backdrop', kind: 'backdrop', roots: [ root ], parts: [] };
	assert.deepEqual( backdropLook( f ), part );
	assert.equal( backdropLook( f ).blur, '2px' );
	const r = run( f );
	assert.ok( r.writes.some( ( w ) => 'scrimBlur' === w.attr ), 'the blur reaches the drawer' );
} );

// The drawer's option to dim the header too (scrimCoversHeader, off by default): switched on only when the draft's own backdrop paints above
// the draft's header. The facts get a header element beside the backdrop; the framework DB of the day may not declare the setting yet, so
// the test's own `declares` adds it.
const withHeader = ( header, backdropZ = '90' ) => {
	const f = JSON.parse( JSON.stringify( facts ) );
	f.elements[ 'SiteHeader/55' ].template.style.static.push( [ 'z-index', backdropZ ] );
	f.elements[ 'SiteHeader/13' ] = { template: { tag: 'header', style: { static: header } } };
	return f;
};
const declaresCovers = ( b, a ) => 'scrimCoversHeader' === a || declares( b, a );
const covered = ( f ) => {
	const flat = tree();
	scrimWrites( { nodes: flat.map( ( n, index ) => ( { index, name: n.name } ) ), flat, refOf: ( n ) => n.name, facts: f, scrimBlocks, defaultOf, declares: declaresCovers } );
	return flat.map( ( n ) => n.attributes.scrimCoversHeader );
};

test( 'MUST FAIL: a backdrop that paints above an unpositioned header (Mama\'s: z 90 over a header with no z-index) switches the option on for each scrim block that declares it', () => {
	const f = withHeader( [] );
	assert.equal( backdropCoversHeader( f ), true );
	assert.deepEqual( covered( f ), [ true, true, undefined ], 'the container takes none' );
} );

test( 'MUST FAIL: a header positioned above the backdrop (Indus: sticky z 200 over a backdrop at z 150) leaves the option off', () => {
	const f = withHeader( [ [ 'position', 'sticky' ], [ 'z-index', '200' ] ], '150' );
	assert.equal( backdropCoversHeader( f ), false );
	assert.deepEqual( covered( f ), [ undefined, undefined, undefined ] );
	assert.equal( backdropCoversHeader( withHeader( [ [ 'position', 'sticky' ], [ 'z-index', '90' ] ] ) ), false, 'an equal z-index is not above' );
	assert.equal( backdropCoversHeader( withHeader( [ [ 'position', 'sticky' ], [ 'z-index', '10' ] ] ) ), true, 'a lower z-index is covered' );
} );

test( 'negative control: no header element, an unpositioned backdrop or one with no z-index never claims to cover a header', () => {
	assert.equal( backdropCoversHeader( facts ), false, 'a draft with no header element' );
	const f = withHeader( [] );
	f.elements[ 'SiteHeader/55' ].template.style.static = f.elements[ 'SiteHeader/55' ].template.style.static.filter( ( [ p ] ) => 'z-index' !== p );
	assert.equal( backdropCoversHeader( f ), false, 'no z-index' );
	const g = withHeader( [] );
	g.elements[ 'SiteHeader/55' ].template.style.static = g.elements[ 'SiteHeader/55' ].template.style.static.map( ( [ p, v ] ) => ( 'position' === p ? [ p, 'static' ] : [ p, v ] ) );
	assert.equal( backdropCoversHeader( g ), false, 'an unpositioned backdrop ignores its z-index' );
	assert.deepEqual( covered( withHeader( [] ) ).slice( 0, 1 ), [ true ] );
	const flat = tree();
	scrimWrites( { nodes: flat.map( ( n, index ) => ( { index, name: n.name } ) ), flat, refOf: ( n ) => n.name, facts: withHeader( [] ), scrimBlocks, defaultOf, declares: ( b, a ) => 'scrimCoversHeader' !== a && declares( b, a ) } );
	assert.equal( flat[ 0 ].attributes.scrimCoversHeader, undefined, 'a block that does not declare the option is not written it' );
} );

test( 'MUST FAIL: a draft with two headers is covered only when the backdrop is above both; a z-index that is not a number never covers', () => {
	const f = withHeader( [] );
	f.elements[ 'SiteHeader/14' ] = { template: { tag: 'header', style: { static: [ [ 'position', 'fixed' ], [ 'z-index', '200' ] ] } } };
	assert.equal( backdropCoversHeader( f ), false );
	const g = withHeader( [] );
	g.elements[ 'SiteHeader/55' ].template.style.static = g.elements[ 'SiteHeader/55' ].template.style.static.map( ( [ p, v ] ) => ( 'z-index' === p ? [ p, 'auto' ] : [ p, v ] ) );
	assert.equal( backdropCoversHeader( g ), false );
} );

test( 'negative control: an option the tree already holds is kept', () => {
	const flat = [ { name: 'sgs/nav-drawer', attributes: { scrimCoversHeader: false } } ];
	scrimWrites( { nodes: [ { index: 0, name: 'sgs/nav-drawer' } ], flat, refOf: ( n ) => n.name, facts: withHeader( [] ), scrimBlocks, defaultOf, declares: declaresCovers } );
	assert.equal( flat[ 0 ].attributes.scrimCoversHeader, false );
} );
