// Fill refuses inputs not proved to be this draft's: records with no or other draft hashes (lib/freshness.mjs::assertSkeletonInputsCurrent)
// and a finder that resolves to another tag than the skeleton saved (lib/fill-finder-tag.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { assertSkeletonInputsCurrent, sourcesOf } from '../lib/freshness.mjs';
import { finderTagProblems, finderTagMessage } from '../lib/fill-finder-tag.mjs';

const surface = () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'stale-' ) );
	const handoff = path.join( repo, 'sites', 'c', 'handoff' );
	const dir = path.join( repo, 'sites', 'c', 'build', 'skeleton' );
	fs.mkdirSync( handoff, { recursive: true } );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( handoff, 'Home.dc.html' ), '<div>one</div>' );
	const put = ( kind, record ) => fs.writeFileSync( path.join( dir, `home.${ kind }.json` ), JSON.stringify( record ) );
	const sources = sourcesOf( handoff, { commit: null } );
	put( 'proposal', { sources } );
	put( 'inventory', { sources } );
	const check = () => assertSkeletonInputsCurrent( { skeleton: path.join( dir, 'home.skeleton.json' ), repo, client: 'c', surface: 'home' } );
	return { repo, handoff, dir, put, check };
};

test( 'MUST FAIL: a record with no draft hashes stops the fill, naming the surface and the file', () => {
	for ( const kind of [ 'proposal', 'inventory' ] ) {
		const s = surface();
		s.put( kind, {} );
		assert.throws( s.check, new RegExp( `fill home: sites/c/build/skeleton/home.${ kind }.json records no draft hashes.*propose` ) );
	}
} );

test( 'MUST FAIL: a record read from another version of the draft stops the fill, naming the draft file', () => {
	const s = surface();
	fs.writeFileSync( path.join( s.handoff, 'Home.dc.html' ), '<div>two</div>' );
	assert.throws( s.check, /fill home: sites\/c\/build\/skeleton\/home\.proposal\.json is stale.*Home\.dc\.html changed/ );
} );

test( 'current records pass; a hand-written skeleton and a checkout with no draft are not checked', () => {
	assert.equal( surface().check().length, 2 );
	const hand = surface();
	fs.rmSync( path.join( hand.dir, 'home.proposal.json' ) );
	fs.rmSync( path.join( hand.dir, 'home.inventory.json' ) );
	assert.deepEqual( hand.check(), [] );
	const bare = surface();
	bare.put( 'proposal', {} );
	fs.rmSync( bare.handoff, { recursive: true } );
	assert.deepEqual( bare.check(), [] );
} );

const node = ( over = {} ) => ( { index: 1, name: 'sgs/text', node: { draftRef: { tpl: 'Root/3#0' }, draftFingerprint: { tag: 'div' }, ...over } } );
const reads = ( tag, at = '1440' ) => ( { widths: { 375: { '1:': { tag: 'div' } }, [ at ]: { '1:': { tag } } } } );

test( 'MUST FAIL: a finder that reads another tag than the skeleton saved is refused at its width', () => {
	const problems = finderTagProblems( { nodes: [ node() ], reads: reads( 'a' ) } );
	assert.deepEqual( problems, [ { index: 1, block: 'sgs/text', tpl: 'Root/3#0', saved: 'div', read: 'a', width: 1440 } ] );
	assert.match( finderTagMessage( 'home', problems ), /^stale-finder: fill home: 1 finder resolves .*node 1 sgs\/text Root\/3#0 saved <div>, read <a> at 1440px$/ );
} );

test( 'the same tag, a missing element, a selector finder, no saved tag and width alternatives pass', () => {
	const none = ( n, r ) => assert.deepEqual( finderTagProblems( { nodes: [ n ], reads: r } ), [] );
	none( node(), reads( 'div' ) );
	none( node(), { widths: { 1440: { '1:': { missing: true, tag: 'a' } } } } );
	none( node( { draftRef: '.x' } ), reads( 'a' ) );
	none( node( { draftFingerprint: undefined } ), reads( 'a' ) );
	none( node( { widthAlternatives: [ {} ] } ), reads( 'a' ) );
} );
