// lib/solve-compared.mjs (Spec 48 FR-48-113): a Solve whose walk found no element on both pages fails, whatever its counts say. Made-up
// reports only; the wiring is read from solve.mjs. Run: node --test tests/solve-compared.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { comparedPairs, nothingCompared, uncomparedWidths } from '../lib/solve-compared.mjs';

const GONE = { missing: true };
const run = ( width, ...pairs ) => ( { state: 's', width, pairs: { '(state)': { draft: [], live: [], diffs: [] }, ...Object.fromEntries( pairs.map( ( [ draft, live ], i ) => [ `gen-${ i }`, { draft, live } ] ) ) } } );
const BOTH = [ { width: 10 }, { width: 10 } ];
const NO_DRAFT = [ GONE, { width: 10 } ];
const NO_LIVE = [ { width: 10 }, GONE ];

test( 'MUST FAIL WITHOUT THE RULE: a walk with every element missing on one side compared nothing, and says which side at each width', () => {
	const r = { runs: [ run( 375, NO_DRAFT, NO_DRAFT ), run( 1440, NO_LIVE ) ] };
	assert.deepEqual( comparedPairs( r ), { total: 3, compared: 0, widths: { 375: { compared: 0, draft: 2, live: 0 }, 1440: { compared: 0, draft: 0, live: 1 } } } );
	assert.equal( nothingCompared( r ), 'it compared nothing, so it proves nothing: 375px: 2 missing on the draft; 1440px: 1 missing on the live page' );
} );

test( 'one element on both pages at any width is a comparison; a report with no pairs or no runs is not', () => {
	assert.equal( nothingCompared( { runs: [ run( 375, NO_DRAFT ), run( 1440, BOTH, NO_LIVE ) ] } ), null );
	assert.match( nothingCompared( { runs: [ run( 375 ) ] } ), /375px: no pair was read$/ );
	assert.match( nothingCompared( { runs: [] } ), /the walk has no run$/ );
} );

test( 'MUST FAIL WITHOUT THE RULE: a width nothing was compared at is named in the summary of a Solve that compared the others', () => {
	assert.equal( uncomparedWidths( { runs: [ run( 375, NO_LIVE, NO_LIVE ), run( 1440, BOTH ) ] } ), '; nothing compared at 375px (2 missing on the live page)' );
	assert.equal( uncomparedWidths( { runs: [ run( 375, BOTH ), run( 1440, BOTH, NO_LIVE ) ] } ), '' );
	assert.equal( uncomparedWidths( { runs: [ run( 375, NO_LIVE ), { ...run( 375, BOTH ), state: 'open' } ] } ), '', 'another state compared at that width' );
} );

test( 'MUST FAIL WITHOUT THE RULE: solve.mjs judges its final walk, ends with the reason as its last line and exits 1', () => {
	const src = fs.readFileSync( new URL( '../solve.mjs', import.meta.url ), 'utf8' );
	assert.match( src, /uncomparedWidths\( report \)/ );
	assert.match( src, /const empty = nothingCompared\( report \);\s+if \( empty \) \{\s+console\.error\( `solve \$\{ surface \}: \$\{ empty \}` \);\s+process\.exitCode = 1;\s+\}\s+\}\s*$/ );
} );

test( 'MUST FAIL WITHOUT THE RULE: a width no visitor to the draft can open the surface at is named not applicable, never left out', () => {
	const na = ( width ) => ( { state: 's', width, pairs: {}, notApplicable: 'the draft shows no control there' } );
	assert.equal( uncomparedWidths( { runs: [ na( 375 ), run( 768, NO_LIVE ), run( 1440, BOTH ) ] } ), '; nothing compared at 768px (1 missing on the live page); not applicable at 375px (the draft shows no control there)' );
	assert.deepEqual( comparedPairs( { runs: [ na( 375 ) ] } ).widths, {} );
	assert.equal( nothingCompared( { runs: [ na( 375 ), run( 1440, NO_LIVE ) ] } ), 'it compared nothing, so it proves nothing: 1440px: 1 missing on the live page; not applicable at 375px (the draft shows no control there)' );
} );
