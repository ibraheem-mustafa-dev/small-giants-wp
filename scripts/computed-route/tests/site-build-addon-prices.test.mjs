// The add-on prices step (lib/site-build-addon-prices.mjs; Spec 43 FR-43-17, Spec 48 FR-48-6): the groups a flow's proposal recorded
// from its draft go to the site's price list, a flow's own groups are replaced and every other group stays. Tests marked MUST FAIL
// fail without the step.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clientWords, draftGroups, planPrices, planWords, runAddonPrices } from '../lib/site-build-addon-prices.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROWS = [ { postType: 'sgs_choice_flow', slug: 'hamper' }, { postType: 'page', slug: 'home' } ];
const BOX = { key: 'hamper-1', label: 'The box', options: [ { key: 'oak', label: 'Oak', price: '10' }, { key: 'tin', label: 'Tin', price: '12.5' } ] };
const WRAP = { key: 'hamper-2', label: 'The wrap', options: [ { key: 'gold', label: 'Gold', price: '4' } ] };
const OTHER = { key: 'lens-type', label: 'Lens type', options: [ { key: 'single', label: 'Single', short: 'SV', price: 50 } ] };
const repoWith = ( prices ) => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'addon-prices-' ) );
	const dir = path.join( repo, 'sites', 'c', 'build', 'skeleton' );
	fs.mkdirSync( dir, { recursive: true } );
	undefined !== prices && fs.writeFileSync( path.join( dir, 'flow-hamper.proposal.json' ), JSON.stringify( { choiceFlow: { prices } } ) );
	return repo;
};
// A site that stores what it is given, as the plugin's normaliser would (prices as numbers).
const site = ( list ) => {
	const calls = [];
	return {
		calls, list: () => list,
		runPhp: ( php ) => {
			calls.push( php );
			const m = /base64_decode\( '([^']+)' \), true \) \) \);/.exec( php );
			m && ( list = JSON.parse( Buffer.from( m[ 1 ], 'base64' ).toString() ).map( ( g ) => ( { ...g, options: g.options.map( ( o ) => ( { short: '', ...o, price: Number( o.price ) } ) ) } ) ) );
			return `Notice: noise\n${ JSON.stringify( list ) }`;
		},
	};
};
const quiet = { log: () => {}, error: () => {} };

test( 'MUST FAIL: a flow\'s groups are written to the site\'s list and read back; every other group stays as it was', () => {
	const s = site( [ OTHER ] );
	assert.equal( runAddonPrices( { repo: repoWith( [ BOX, WRAP ] ), client: 'c', rows: ROWS, runPhp: s.runPhp, apply: true, ...quiet } ), 0 );
	assert.deepEqual( s.list().map( ( g ) => [ g.key, g.options.map( ( o ) => o.price ) ] ), [ [ 'lens-type', [ 50 ] ], [ 'hamper-1', [ 10, 12.5 ] ], [ 'hamper-2', [ 4 ] ] ] );
	assert.match( s.calls[ 1 ], /sgs_addon_price_list_normalise/, 'written through the plugin\'s own normaliser' );
	// Run again: nothing to do.
	const again = s.calls.length;
	assert.equal( runAddonPrices( { repo: repoWith( [ BOX, WRAP ] ), client: 'c', rows: ROWS, runPhp: s.runPhp, apply: true, ...quiet } ), 0 );
	assert.equal( s.calls.length, again + 1, 'one read, no write' );
} );

test( 'NEGATIVE: a dry run writes nothing; a list that reads back otherwise fails; a flow with no proposal changes nothing', () => {
	const dry = site( [] );
	const said = [];
	assert.equal( runAddonPrices( { repo: repoWith( [ BOX ] ), client: 'c', rows: ROWS, runPhp: dry.runPhp, apply: false, log: ( l ) => said.push( l ) } ), 0 );
	assert.equal( dry.calls.length, 1 );
	assert.match( said.join( '\n' ), /group "hamper-1" \(The box\) added: Oak 10\.00, Tin 12\.50/ );
	const deaf = { runPhp: () => '[]' };
	assert.equal( runAddonPrices( { repo: repoWith( [ BOX ] ), client: 'c', rows: ROWS, runPhp: deaf.runPhp, apply: true, ...quiet } ), 1 );
	const none = site( [ OTHER ] );
	assert.equal( runAddonPrices( { repo: repoWith(), client: 'c', rows: ROWS, runPhp: none.runPhp, apply: true, ...quiet } ), 0 );
	assert.equal( none.calls.length, 0 );
	assert.match( draftGroups( { repo: repoWith(), client: 'c', rows: ROWS } ).notes[ 0 ], /flow "hamper": its proposal records no add-on prices/ );
} );

test( 'MUST FAIL: a group the draft changed is replaced and keeps its short cart words; one the draft dropped goes; a look-alike key of another flow stays', () => {
	const now = [ { ...BOX, options: [ { key: 'oak', label: 'Oak', short: 'O', price: 9 } ] }, { key: 'hamper-9', label: 'Old', options: [] }, { key: 'hamper-extra', label: 'Theirs', options: [] }, { key: 'hampers-1', label: 'Theirs too', options: [] } ];
	const plan = planPrices( [ { slug: 'hamper', groups: [ BOX ] } ], now );
	assert.deepEqual( plan.list.map( ( g ) => g.key ), [ 'hamper-1', 'hamper-extra', 'hampers-1' ] );
	assert.deepEqual( plan.list[ 0 ].options.map( ( o ) => [ o.key, o.short, o.price ] ), [ [ 'oak', 'O', '10' ], [ 'tin', '', '12.5' ] ] );
	assert.equal( plan.say.length, 2 );
	assert.equal( planPrices( [ { slug: 'hamper', groups: [ BOX ] } ], [ { ...BOX, options: BOX.options.map( ( o ) => ( { ...o, price: Number( o.price ) } ) ) } ] ).list, null, '10 and "10" are one price' );
} );

test( 'MUST FAIL: the site build runs the step alone and in a whole build, and the site run when it builds a flow post; each through the runner that refuses a protected site', () => {
	const build = fs.readFileSync( path.join( HERE, '..', 'site-build.mjs' ), 'utf8' );
	assert.match( build, /args\.includes\( '--addon-prices' \)[\s\S]*?runAddonPrices\( \{ repo, client, rows: readPageMap\( mapFile \), runPhp: wpEvalRunner\( target, site, repo, \{ readOnly: ! apply \} \), apply \} \)/ );
	assert.match( build, /0 !== runAddonPrices\( \{ repo, client, rows, runPhp, apply: true \} \)/ );
	const run = fs.readFileSync( path.join( HERE, '..', 'site-run.mjs' ), 'utf8' );
	assert.match( run, /const runPhp = wpEvalRunner\( target, site, REPO \);/ );
	assert.match( run, /flowTree && 0 !== runAddonPrices\( \{ repo: REPO, client, rows: rows\.filter\( \( r \) => 'sgs_choice_flow' === r\.postType && surfaceKey\( r \) === key \), runPhp, apply: true/ );
} );

const LENS = { key: 'hamper-1', label: 'How thin', options: [ { key: 'std', label: 'Standard · 1.5', price: '0' }, { key: 'thin', label: 'Thin · 1.6', price: '30' } ] };
const FILE = {
	groups: [ { key: 'lens-thickness', label: 'How thin', options: [ { key: 'std', label: 'Standard · 1.5', short: 'Standard', price: '0.00' }, { key: 'thin', label: 'Thin · 1.6', short: 'Thin', price: '30.00' } ] } ],
	summary: { leadWithAddons: 'Prescription', labelSeparator: ' ', answerSeparator: ': ', attributeLabels: { pa_x: 'Size' }, sizeBand: { axis: 'pa_x', scale: 'S:52,M:57,L' } },
};
const DEFAULTS = { leadWithAddons: '', labelSeparator: ': ', answerSeparator: '', attributeLabels: [], sizeBand: { axis: '', scale: '' } };
const withWords = ( repo ) => {
	const dir = path.join( repo, 'sites', 'c', 'woo-seed' );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, 'addon-prices.json' ), JSON.stringify( FILE ) );
	return repo;
};
// A site with a price list and a wording option.
const shop = ( list, words ) => {
	const prices = site( list );
	return {
		list: prices.list, words: () => words,
		runPhp: ( php ) => {
			if ( ! php.includes( 'sgs_cart_line_summary' ) ) {
				return prices.runPhp( php );
			}
			const m = /base64_decode\( '([^']+)' \)/.exec( php );
			m && ( words = { ...words, ...JSON.parse( Buffer.from( m[ 1 ], 'base64' ).toString() ) } );
			return JSON.stringify( { now: words, defaults: DEFAULTS } );
		},
	};
};

test( 'MUST FAIL: the client\'s line wording and short cart words go to the site, beside the toast words already there', () => {
	const s = shop( [ OTHER ], { addedToBag: 'Added to bag', labelSeparator: ': ' } );
	assert.equal( runAddonPrices( { repo: withWords( repoWith( [ LENS ] ) ), client: 'c', rows: ROWS, runPhp: s.runPhp, apply: true, ...quiet } ), 0 );
	assert.deepEqual( s.words(), { addedToBag: 'Added to bag', ...FILE.summary } );
	assert.deepEqual( s.list().find( ( g ) => 'hamper-1' === g.key ).options.map( ( o ) => o.short ), [ 'Standard', 'Thin' ] );
	assert.equal( s.list()[ 0 ].options[ 0 ].short, 'SV', 'another group keeps its own' );
	const theirs = planPrices( [ { slug: 'hamper', groups: [ LENS ] } ], [ { key: 'theirs', label: 'Theirs', options: [ { key: 'std', label: 'Standard · 1.5', price: 0 } ] } ], new Map( [ [ 'Standard · 1.5', 'Standard' ] ] ) );
	assert.equal( theirs.list[ 0 ].options[ 0 ].short, undefined, 'a group no flow owns is not reworded' );
	// A client with a wording file and no flow still gets its words.
	const plain = shop( [], {} );
	assert.equal( runAddonPrices( { repo: withWords( repoWith() ), client: 'c', rows: [], runPhp: plain.runPhp, apply: true, ...quiet } ), 0 );
	assert.equal( plain.words().leadWithAddons, 'Prescription' );
} );

test( 'NEGATIVE: words a person wrote are left and noted; a dry run writes nothing; no file, no wording; a label shortened two ways stays long', () => {
	const plan = planWords( FILE.summary, { leadWithAddons: 'Lenses', labelSeparator: ': ', attributeLabels: [] }, DEFAULTS );
	assert.equal( plan.set.leadWithAddons, undefined );
	assert.equal( plan.set.labelSeparator, ' ', 'the framework\'s own default is nothing said' );
	assert.match( plan.left[ 0 ], /"leadWithAddons" is "Lenses" on the site/ );
	assert.deepEqual( planWords( FILE.summary, { ...FILE.summary }, DEFAULTS ), { set: {}, left: [] } );
	const dry = shop( [], {} );
	assert.equal( runAddonPrices( { repo: withWords( repoWith( [ LENS ] ) ), client: 'c', rows: ROWS, runPhp: dry.runPhp, apply: false, ...quiet } ), 0 );
	assert.deepEqual( [ dry.words(), dry.list() ], [ {}, [] ] );
	assert.deepEqual( clientWords( { repo: repoWith(), client: 'c' } ), { summary: null, shorts: new Map() } );
	const repo = withWords( repoWith() );
	fs.writeFileSync( path.join( repo, 'sites', 'c', 'woo-seed', 'addon-prices.json' ), JSON.stringify( { groups: [ { options: [ { label: 'Oak', short: 'O' } ] }, { options: [ { label: 'Oak', short: 'Ok' } ] } ] } ) );
	assert.equal( clientWords( { repo, client: 'c' } ).shorts.size, 0 );
} );

test( 'MUST FAIL: the frame shop\'s words file takes the colour out of the bag line, as its draft\'s line does', () => {
	const file = JSON.parse( fs.readFileSync( path.join( HERE, '..', '..', '..', 'sites', 'eye-care-ward-end', 'woo-seed', 'addon-prices.json' ), 'utf8' ) );
	const { set } = planWords( file.summary, {}, DEFAULTS );
	assert.equal( set.nameAttribute, 'pa_colour' );
	assert.equal( set.nameFormat, '{name}' );
	assert.equal( set.orderEndingWithAddons, ', with prescription lenses' );
} );
