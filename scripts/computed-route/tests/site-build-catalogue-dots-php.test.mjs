// Spec 48 FR-48-92: a colour dot the catalogue holds differently is corrected on a site the route built, and left where any
// product the route did not make wears the term. The catalogue step's own read and write PHP runs under php against a
// stand-in WooCommerce, through lib/site-build-catalogue.mjs::runCatalogue. Tests marked MUST FAIL fail on the step before
// the rule. Needs `php` on PATH.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { dotLacks } from '../lib/site-build-catalogue-facets.mjs';
import { run, seed, setup, shop, term } from './fixtures/catalogue/php-shop.mjs';

// The honey jar with a colour on a choice (Grain), a pick group term and a facet term, in the draft's words.
function coloured() {
	const { repo, catalogue } = setup( { picks: true } );
	catalogue.products[ 0 ].picks[ 0 ].options[ 0 ].swatch = '#A0522D';
	catalogue.facets[ 0 ].terms[ 0 ].swatch = '#336633';
	fs.writeFileSync( path.join( repo, 'sites', 'demo', 'build', 'catalogue.json' ), `${ JSON.stringify( catalogue, null, 2 ) }\n` );
	return repo;
}
const DRAFT = { 'Fine set': '#e8c468', 'Coarse set': '#b8862b', Nuts: '#a0522d', hills: '#336633' };
const dots = ( st ) => Object.fromEntries( Object.values( st.terms ).filter( ( t ) => t.meta?._sgs_swatch_color ).map( ( t ) => [ t.name, t.meta._sgs_swatch_color.toLowerCase() ] ) );
const termId = ( st, name ) => Number( Object.keys( st.terms ).find( ( id ) => st.terms[ id ].name === name ) );
const line = ( r ) => r.out.find( ( l ) => /^ {2}(complete|exists|create) jar:/.test( l ) );

// The shop after one full run, then every dot repainted (`to( name, drafts colour )`), and `edit( state )`.
function built( repo, to, edit = () => {} ) {
	const first = shop( seed() );
	assert.equal( run( repo, first.runPhp, true ).code, 0 );
	const st = first.state();
	assert.deepEqual( dots( st ), DRAFT, 'an empty dot is filled' );
	for ( const t of Object.values( st.terms ) ) {
		if ( DRAFT[ t.name ] ) {
			t.meta._sgs_swatch_color = to( t.name, DRAFT[ t.name ] );
		}
	}
	edit( st );
	return shop( st );
}

test( 'MUST FAIL: on a route-made product a choice dot, a pick dot and a facet dot in another colour are planned and corrected; a fresh read plans nothing', () => {
	const repo = coloured();
	const s = built( repo, () => '#111111' );
	assert.match( line( run( repo, s.runPhp, false ) ), /^ {2}complete jar: .*dot #E8C468 for Fine set \(now #111111\), dot #B8862B for Coarse set \(now #111111\), dot #A0522D for Nuts \(now #111111\)/ );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.deepEqual( dots( s.state() ), DRAFT );
	assert.ok( done.out.some( ( l ) => /done: swatch hills #336633 in place of #111111/.test( l ) ), done.out.join( '\n' ) );
	assert.match( line( run( repo, s.runPhp, false ) ), /^ {2}exists jar:/ );
} );

test( 'opposite: a term a product the route did not make wears keeps its dot, and nothing is planned for it', () => {
	const repo = coloured();
	// A hand-made product wears one term of each kind.
	const s = built( repo, () => '#111111', ( st ) => {
		st.posts[ 99 ] = { type: 'simple', parent: 0, status: 'publish', name: 'Hand made', slug: 'hand-made', sku: 'HM-1', price: '3', thumb: 0, gallery: [], attrs: {}, defaults: {}, vattrs: {}, meta: {} };
		st.objterms[ 99 ] = Object.fromEntries( [ [ 'pa_grain', 'Fine set' ], [ 'pa_top', 'Nuts' ], [ 'pa_origin', 'hills' ] ].map( ( [ tax, name ] ) => [ tax, [ termId( st, name ) ] ] ) );
	} );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.deepEqual( dots( s.state() ), { ...DRAFT, 'Fine set': '#111111', Nuts: '#111111', hills: '#111111' } );
	assert.match( line( run( repo, s.runPhp, false ) ), /^ {2}exists jar:/ );
} );

test( 'opposite: a new product the route makes never repaints a hand-set dot on a term a hand-made product wears', () => {
	const repo = coloured();
	const state = seed();
	delete state.posts[ 50 ];
	delete state.posts[ 51 ];
	delete state.posts[ 52 ];
	state.objterms = { 99: { pa_grain: [ 20 ] } };
	state.posts[ 99 ] = { type: 'simple', parent: 0, status: 'publish', name: 'Hand made', slug: 'hand-made', sku: 'HM-1', price: '3', thumb: 0, gallery: [], attrs: {}, defaults: {}, vattrs: {}, meta: {} };
	state.attrs.pa_grain = { id: 3, name: 'Grain' };
	const [ id, held ] = term( 20, 'pa_grain', 'Fine set', 'fine-set' );
	state.terms[ id ] = { ...held, meta: { _sgs_swatch_color: '#000000' } };
	const s = shop( state );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.equal( dots( s.state() )[ 'Fine set' ], '#000000' );
	assert.equal( dots( s.state() )[ 'Coarse set' ], '#b8862b', 'its own empty terms are filled' );
} );

test( 'invented: the same colour in other letters is no difference; one stale term among several is the only one named; a name stored with an entity is matched', () => {
	const repo = coloured();
	const s = built( repo, ( name, colour ) => ( 'Coarse set' === name ? '#123456' : colour ) );
	const dry = line( run( repo, s.runPhp, false ) );
	assert.match( dry, /dot #B8862B for Coarse set \(now #123456\)/ );
	assert.equal( ( dry.match( /dot #/g ) ?? [] ).length, 1 );
	const record = { attributes: [ { slug: 'shade', options: [ { term: 'Salt & plum', swatch: '#445566' }, { term: 'Ink', swatch: null } ] } ], picks: [] };
	assert.deepEqual( dotLacks( record, { dots: { pa_shade: { 'Salt &amp; plum': '#000000', Ink: '#000000' } } } ), [ 'dot #445566 for Salt & plum (now #000000)' ] );
	assert.deepEqual( dotLacks( record, {} ), [] );
} );
