// The add-on prices step (lib/site-build-addon-prices.mjs; Spec 43 FR-43-17, Spec 48 FR-48-6): the groups a flow's proposal recorded
// from its draft go to the site's price list, a flow's own groups are replaced and every other group stays. Tests marked MUST FAIL
// fail without the step.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { draftGroups, planPrices, runAddonPrices } from '../lib/site-build-addon-prices.mjs';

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
