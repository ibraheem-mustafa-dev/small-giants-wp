// Spec 48 FR-48-92, Spec 27 FR-27-PS1: the catalogue step writes a product's pick group (lib/site-build-catalogue-picks.mjs,
// lib/site-build-catalogue-php.mjs) as an attribute that creates no variations, with its terms and its flags written through the
// sgs-blocks plugin's own sanitiser into Configurator_Groups::FLAGS_META. The step's read and write PHP run under php against
// a stand-in WooCommerce (tests/fixtures/catalogue/wc-stub.php, which loads the plugin's real Pick a set rules). MUST FAIL
// before the write: the record's pick group never reached the product, so the buy box drew no pick-several group and its
// cart check refused every pick. Negative controls: another author's product and a group the record does not name keep theirs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';
import { pickLacks, pickNotes } from '../lib/site-build-catalogue-picks.mjs';

const TOPS = { multi: true, least: 1, most: 3, overflow: 'refuse', startWith: 'nuts', share: 'none' };
const termNames = ( st, ids ) => ids.map( ( id ) => st.terms[ id ].name );

test( 'MUST FAIL: a route-made product gains its pick group as an attribute with no variations and its flags through the plugin; a fresh read plans nothing and a second apply writes nothing', () => {
	const { repo } = setup( { picks: true } );
	const s = shop( seed() );
	const dry = run( repo, s.runPhp, false ).out.find( ( l ) => /^ {2}complete jar:/.test( l ) );
	assert.match( dry, /the pick group Top \(Nuts\/Seeds\/Comb\), the Pick a set flags of pa_top \(multi true, least 1, most 3, overflow refuse, startWith nuts, share none\)/ );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ) );
	const st = s.state();
	const top = st.posts[ 50 ].attrs.pa_top;
	assert.deepEqual( [ top.variation, top.visible, termNames( st, top.options ) ], [ false, true, [ 'Nuts', 'Seeds', 'Comb' ] ] );
	assert.deepEqual( top.options.map( ( id ) => st.terms[ id ].meta.order ), [ 0, 1, 2 ], 'the draft\'s order on each new term' );
	assert.deepEqual( st.objterms[ 50 ].pa_top, top.options );
	assert.deepEqual( st.posts[ 50 ].meta._sgs_attribute_flags, { pa_top: TOPS } );
	// The choices are untouched: the pick group makes no variation.
	assert.ok( Object.values( st.posts ).filter( ( p ) => p && 'variation' === p.type && 'publish' === p.status ).every( ( v ) => ! ( 'pa_top' in v.vattrs ) ) );
	const again = shop( st );
	const second = run( repo, again.runPhp, true );
	assert.equal( second.code, 0 );
	assert.ok( ! second.out.some( ( l ) => /pick group|Pick a set flags/.test( l ) ), 'a settled pick group reports nothing' );
	assert.equal( JSON.stringify( again.state().posts[ 50 ] ), JSON.stringify( st.posts[ 50 ] ) );
} );

test( 'negative control: a flag set the record does not name is kept beside the record\'s group, and a differing flag of the group takes the record\'s', () => {
	const { repo } = setup( { picks: true } );
	const s = shop( seed( { extra: { meta: { _sgs_draft_product: 'jar', _sgs_rrp: '', _sgs_attribute_flags: { pa_extra: { multi: true, least: 1, most: 2, overflow: 'replace', startWith: '', share: 'none' }, pa_top: { ...TOPS, most: 2 } } } } } ) );
	assert.equal( run( repo, s.runPhp, true ).code, 0 );
	assert.deepEqual( s.state().posts[ 50 ].meta._sgs_attribute_flags, { pa_extra: { multi: true, least: 1, most: 2, overflow: 'replace', startWith: '', share: 'none' }, pa_top: TOPS } );
} );

test( 'negative control: a product the route did not make keeps its own attributes and flags, and a note names the group it lacks', () => {
	const { repo } = setup( { picks: true } );
	const s = shop( seed( { sku: 'HAND-MADE' } ) );
	const done = run( repo, s.runPhp, true );
	const st = s.state();
	assert.equal( 'pa_top' in st.posts[ 50 ].attrs, false );
	assert.equal( st.posts[ 50 ].meta._sgs_attribute_flags, undefined );
	assert.ok( done.out.some( ( l ) => /was not made by the route, so it keeps its own pick groups; it lacks the pick group Top/.test( l ) ), done.out.join( '\n' ) );
} );

test( 'a site whose plugin has no Pick a set rules is not asked for flags, and says so; a read from before pick groups compares nothing', () => {
	const p = { draftId: 'jar', picks: [ { key: 'tops', label: 'Top', slug: 'top', options: [ { value: 'nuts', term: 'Nuts', swatch: null }, { value: 'comb', term: 'Comb', swatch: null } ], least: 1, most: 2, overflow: 'refuse', startWith: null, share: 'none' } ] };
	const held = { id: 50, sku: 'sgs-draft-jar', attributes: [ 'pa_top' ], variationAttributes: [], attributeTerms: { pa_top: [ 'Nuts', 'Comb' ] } };
	assert.deepEqual( pickLacks( p, { ...held, pickFlags: null } ), [] );
	assert.match( pickNotes( p, { ...held, attributes: [], pickFlags: null }, true )[ 0 ], /no Pick a set rules/ );
	assert.deepEqual( pickLacks( p, { ...held, attributes: [] } ), [], 'no pickFlags key: a read from before pick groups' );
	assert.equal( pickLacks( p, { ...held, pickFlags: {} } ).length, 1, 'the flags are compared once the read gathers them' );
	assert.match( pickLacks( p, { ...held, variationAttributes: [ 'pa_top' ], pickFlags: null } )[ 0 ], /the pick group Top/, 'a variation attribute of the slug is no pick group' );
} );
