// What the check before a clone cannot see, and what an agreed difference excuses: lib/value-needs.mjs and lib/value-agreed.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stagesTouched, needsOf, pagesFault } from '../lib/value-needs.mjs';
import { readIntent } from '../lib/fill-diff.mjs';
import { entriesOf, agreedChanges, EVERY } from '../lib/value-agreed.mjs';

const none = { build: {}, solve: {}, apply: {}, reread: {}, foundation: {}, fill: {} };
const code = ( more ) => ( { ...none, solve: { 'r/solve.mjs run': 'a', 'r/lib/x.mjs one': 'a', 'r/lib/x.mjs two': 'a' }, apply: { 'r/lib/x.mjs two': 'a' }, ...more } );

test( 'MUST FAIL: a changed file counts in the stages that run the declaration that changed, and in no other', () => {
	const after = code( { solve: { 'r/solve.mjs run': 'b', 'r/lib/x.mjs one': 'b', 'r/lib/x.mjs two': 'a' } } );
	assert.deepEqual( stagesTouched( [ 'r/solve.mjs', 'r/lib/x.mjs' ], code(), after ), { 'r/solve.mjs': [ 'solve' ], 'r/lib/x.mjs': [ 'solve' ] } );
	assert.deepEqual( stagesTouched( [ 'r/lib/x.mjs' ], code(), code( { apply: { 'r/lib/x.mjs two': 'b' } } ) ), { 'r/lib/x.mjs': [ 'apply' ] } );
	assert.deepEqual( stagesTouched( [ 'r/lib/x.mjs' ], code(), code( { apply: {} } ) ), { 'r/lib/x.mjs': [ 'apply' ] }, 'a declaration that went counts' );
} );

test( 'a table or a command counts in the stages that run a file naming it, followed upwards', () => {
	const names = { 'r/data.json': [ 'r/tool.py' ], 'r/tool.py': [ 'r/lib/x.mjs' ], 'r/alone.mjs': [ 'r/tools/hand.mjs' ] };
	assert.deepEqual( stagesTouched( [ 'r/data.json', 'r/alone.mjs' ], code(), code(), ( f ) => names[ f ] ?? [] ), { 'r/data.json': [ 'solve', 'apply' ], 'r/alone.mjs': [] } );
} );

const kinds = ( o ) => needsOf( { touched: {}, ...o } ).needs.map( ( n ) => n.kind );
test( 'MUST FAIL: code the comparison cannot see is a need, never silence', () => {
	const touched = { 'scripts/computed-route/apply.mjs': [ 'apply' ], 'scripts/computed-route/intake.mjs': [ 'reread' ], 'scripts/computed-route/manifest.mjs': [ 'foundation' ] };
	const { needs, stages } = needsOf( { changed: Object.keys( touched ), touched } );
	assert.deepEqual( needs.map( ( n ) => [ n.kind, n.files ] ), [ [ 'pages', [ 'scripts/computed-route/apply.mjs' ] ], [ 'reread', [ 'scripts/computed-route/intake.mjs' ] ], [ 'records', [ 'scripts/computed-route/manifest.mjs' ] ] ] );
	assert.deepEqual( stages, [ 'apply' ] );
	assert.deepEqual( kinds( { changed: [ 'plugins/sgs-blocks/src/blocks/x/render.php' ] } ), [ 'database', 'render' ] );
	assert.deepEqual( kinds( { changed: [ 'theme/sgs-theme/style.css' ] } ), [ 'render' ] );
	assert.deepEqual( kinds( { changed: [], records: [ 'sites/a/handoff/x.dc.html' ] } ), [ 'records' ] );
	assert.deepEqual( kinds( { changed: Object.keys( touched ).slice( 1, 2 ), touched: { 'scripts/computed-route/intake.mjs': [ 'reread' ] }, settled: { reread: true } } ), [] );
} );

test( 'code Fill runs is judged by its values, and a file nothing runs is named as such', () => {
	const { needs, idle } = needsOf( { changed: [ 'scripts/a.mjs', 'scripts/b.mjs', 'scripts/tests/c.mjs' ], touched: { 'scripts/a.mjs': [ 'fill' ], 'scripts/b.mjs': [], 'scripts/tests/c.mjs': [] } } );
	assert.deepEqual( [ needs, idle ], [ [], [ 'scripts/b.mjs' ] ] );
} );

const answer = ( extra = {} ) => ( { format: 1, before: 'x', after: 'y', stages: [ 'solve', 'apply' ], surfaces: [ { client: 'a', surface: 'home', ok: true, differences: 0, error: null } ], ...extra } );
const fault = ( a, surfaces = [ 'a/home' ] ) => pagesFault( { answer: a, stages: [ 'solve' ], before: 'x', after: 'y', surfaces } );
test( 'MUST FAIL: a pages answer settles this change only when it is of this change, whole and without an error', () => {
	assert.equal( fault( answer() ), null );
	assert.match( fault( null ), /none given/ );
	assert.match( fault( answer( { after: 'z' } ) ), /another change/ );
	assert.match( fault( answer( { format: 2 } ) ), /another change/ );
	assert.match( fault( answer( { stages: [ 'apply' ] } ) ), /did not run solve/ );
	assert.match( fault( answer( { surfaces: [] } ), [] ), /compared no page/ );
	assert.match( fault( answer(), [ 'a/home', 'a/shop' ] ), /left out a\/shop/ );
	assert.match( fault( answer( { surfaces: [ { client: 'a', surface: 'home', ok: false, differences: 3, error: null } ] } ) ), /a\/home: not ok/ );
	assert.match( fault( answer( { surfaces: [ { client: 'a', surface: 'home', ok: true, differences: 0, error: 'timed out' } ] } ) ), /timed out/ );
	const o = { changed: [ 'scripts/s.mjs' ], touched: { 'scripts/s.mjs': [ 'solve' ] }, before: 'x', after: 'y', surfaces: [ 'a/home' ] };
	assert.deepEqual( [ needsOf( { ...o, settled: { pages: answer() } } ).needs.length, needsOf( { ...o, settled: { pages: answer( { before: 'q' } ) } } ).needs.length ], [ 0, 1 ] );
} );

const entry = ( extra = {} ) => ( { id: 'D-1', node: 'cr-ref-home-7', block: 'sgs/text', property: 'margin-bottom', state: '*', expected: { value: '20px' }, reason: 'asked for', decided: '2026-12-01', ...extra } );
const row = ( extra = {} ) => ( { surface: 'home', state: 'default', width: 1440, kind: 'style', key: 'margin-bottom', ref: 'cr-ref-home-7', block: 'sgs-text', path: '', draft: '10px', live: '20px', ...extra } );
const agreed = ( before, after, rows = [ row(), row( { width: 375 } ) ] ) => agreedChanges( { rows, before, after, tplOf: () => 'Root/7#0' } );

test( 'MUST FAIL: an entry a change adds is shown with every saved difference it now excuses', () => {
	const { changes, entries } = agreed( [], [ entry() ] );
	assert.deepEqual( entries.map( ( e ) => [ e.id, e.what, e.rows, e.pages ] ), [ [ 'D-1', 'added', 2, [ 'home' ] ] ] );
	assert.deepEqual( changes.home.map( ( c ) => [ c.kind, c.node, c.path, c.widths, c.before, c.after ] ), [ [ 'agreed', 'Root/7#0', 'agreed margin-bottom', [ 375, 1440 ], null, 'agreed by D-1' ] ] );
	assert.deepEqual( agreed( [ entry() ], [] ).changes.home.map( ( c ) => [ c.before, c.after ] ), [ [ 'agreed by D-1', null ] ], 'one that is removed no longer excuses them' );
	assert.deepEqual( agreed( [ entry() ], [ entry() ] ), { changes: {}, entries: [] } );
} );

test( 'MUST FAIL: an added entry that matches no saved difference is still a change', () => {
	const { changes, entries } = agreed( [], [ entry( { expected: { value: '99px' } } ) ] );
	assert.deepEqual( [ entries[ 0 ].rows, changes.home.length ], [ 0, 1 ] );
	assert.match( changes.home[ 0 ].reason, /0 saved difference\(s\) match it/ );
	assert.deepEqual( Object.keys( agreed( [], [ entry( { node: 'sgs/text', expected: { value: '99px' } } ) ] ).changes ), [ EVERY ], 'one with no page is put under a name no intent can give' );
	assert.throws( () => readIntent( { changes: [ { why: 'x', fault: 'F1', surfaces: [ `a/${ EVERY }` ], settings: [ 'margin-bottom' ], values: [ '99px' ], kinds: [ 'agreed' ] } ] } ), /is no surface/ );
} );

test( 'Fill\'s own entries are known by what they say, and come from the run where there is one', () => {
	const own = ( extra ) => entry( { by: 'fill', scope: 'home', ...extra } );
	const at = ( records, frozen = [ own( { id: 'D-9' } ) ] ) => entriesOf( { committed: [ entry() ], frozen, client: 'a', records } ).map( ( e ) => e.id );
	assert.deepEqual( at( {} ), at( {}, [ own( { id: 'D-12', decided: '2026-12-29' } ) ] ), 'a new number or date is no change' );
	assert.equal( at( { 'a/home': { agreed: [] } } ).length, 1, 'the run says it writes none' );
	assert.notDeepEqual( at( { 'a/home': { agreed: [ own( { reason: 'other' } ) ] } } ), at( {} ) );
	assert.equal( at( { 'b/home': { agreed: [] } } ).length, 2, 'another client\'s run says nothing here' );
} );
