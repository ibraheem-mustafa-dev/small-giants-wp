// R084: a coloured section number inside a heading is kept as its own piece. Indus terms: the h3 "01Trade accounts" holds a leading span "01" in its own
// type (14px, colour #0A7EA8, margin-right 12px). A heading's rich text cannot carry a span's own colour and size, so the skeleton absorbed the span into the
// heading and the number printed in the heading's type and colour. A leading worded child in its own type becomes a piece of its own in a row.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fixture, propose, nodes, rowAt, REPO, CLIENTS, db } from './fix-skeleton-helper.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { recordFor } from '../lib/skeleton-record.mjs';

// The heading's words are read in order from the draft's source through its fact record (sites/<client>/build/intake/facts.json, gitignored):
// without it the heading's pieces cannot be read, and the same rule is proved on a synthetic draft in skeleton-inline-heading-pieces.test.mjs.
const FACTS = fs.existsSync( path.join( REPO, 'sites/indus-foods/build/intake/facts.json' ) ) ? false : 'needs sites/indus-foods/build/intake/facts.json (gitignored; run intake --facts indus-foods)';

// The helper never reads a fact record on its own; this test needs the heading's words, so it passes the record it skips without.
const record = () => recordFor( loadFacts( { db, client: CLIENTS.indus, repo: REPO, siteName: null } ) );

test( 'R084: the leading number span 01 (Root/651#0) is a block of its own beside the heading, whose words are just "Trade accounts"', { skip: FACTS }, () => {
	const r = propose( fixture( 'fix-R084', 'indus-terms-section.inventory.json' ), { client: 'indus', surface: 'page-terms', rootComponent: 'Indus Foods Website v2', factRecord: record() } );
	assert.notEqual( rowAt( r, 'Root/651#0' )?.action, 'absorbed', `expected the number span kept as its own piece, got ${ rowAt( r, 'Root/651#0' )?.action } (${ rowAt( r, 'Root/651#0' )?.reason })` );
	const own = nodes( r.skeleton ).filter( ( n ) => [ n.attributes?.text, n.attributes?.content, n.attributes?.label ].some( ( v ) => '01' === String( v ?? '' ).replace( /<[^>]+>/g, '' ).trim() ) );
	assert.equal( own.length >= 1, true, 'expected a block whose own words are "01" (the number as a piece), found none' );
} );

test( 'R084 (2): a client decision that names the same block as the rule (sgs/heading for "Trade accounts") builds the same heading, number piece and handover as no decision', { skip: FACTS }, () => {
	const inv = fixture( 'fix-R084', 'indus-terms-section.inventory.json' );
	const shape = ( r ) => nodes( r.skeleton ).map( ( n ) => [ n.name, n.draftRef?.tpl, n.attributes, ( n.handover || [] ).length ] );
	const without = propose( inv, { client: 'indus', surface: 'page-terms', rootComponent: 'Indus Foods Website v2', factRecord: record() } );
	const decided = propose( inv, { client: 'indus', surface: 'page-terms', rootComponent: 'Indus Foods Website v2', factRecord: record(), clientDecisions: { surfaces: { 'page-terms': { 'Root/650#0': { block: 'sgs/heading', signature: 'h3|Trade accounts', reason: 'Bean marked block:sgs/heading in the intake review on 2026-10-19' } } } } } );
	assert.deepEqual( shape( decided ), shape( without ), 'the decision replaced the inline-heading candidate: the heading lost its number "01" and its handover row' );
} );
