// A width alternative's targets read their own text styles exactly where its node's targets do (lib/fill-read.mjs::ownsText): the root of a
// node that holds a part reads its own words, never the part's (a timeline whose outlined year type landed on the whole list).
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobsFor } from '../lib/fill-read.mjs';
import { alternateJobs } from '../lib/fill-read-alternates.mjs';

const target = ( id, slot = '' ) => ( { id, slot, finder: { tpl: 'Root/2#0' } } );
const node = ( extra ) => ( { index: 0, children: [], targets: [ target( '0:' ), target( '0:date', '.date' ) ], node: { widthAlternatives: [ { key: 'Root/6#0', slots: { '.date': 'Root/7#0' } } ] }, ...extra } );
const own = ( n, nodes = [ n ] ) => Object.fromEntries( [ ...jobsFor( [ n ] ), ...alternateJobs( nodes ) ].map( ( j ) => [ j.id, j.own ] ) );

test( 'MUST FAIL: the root alternate of a node holding a part reads its own words, as the node does', () => {
	const o = own( node() );
	assert.equal( o[ '0:' ], true );
	assert.equal( o[ '0:>alt:0' ], true );
} );

test( 'negative control: a part with no child blocks reads the words it holds, in both', () => {
	const o = own( node() );
	assert.equal( o[ '0:date' ], false );
	assert.equal( o[ '0:date>alt:0' ], false );
} );

test( 'negative control: a node with a root target only reads the words it holds', () => {
	const o = own( node( { targets: [ target( '0:' ) ] } ) );
	assert.equal( o[ '0:' ], false );
	assert.equal( o[ '0:>alt:0' ], false );
} );
