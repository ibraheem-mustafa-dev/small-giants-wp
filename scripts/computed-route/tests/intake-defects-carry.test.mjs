// Spec 48 FR-48-28, lib/intake-defects.mjs::unreachedDefects: a component that only one route loads. A one-at-a-time run
// reads its rows' conditions on that route and forces them on every later visit; the side-by-side copies of the other
// routes never load it, so each copy starts with what the units before it read (readUnit) and the runs agree. The
// fixture is written here: Home mounts Panel only at #/b, and Panel holds a state that forcing reaches and one that
// nothing reaches. Its HAR is recorded once into the OS temp folder (the first run needs the network).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { recheckManifest } from '../lib/intake-sandbox.mjs';
import { recordExport } from '../lib/intake-record.mjs';
import { staticCensus, applyRuntime } from '../lib/intake-census.mjs';
import { runtimeCensus } from '../lib/intake-census-runtime.mjs';
import { unreachedDefects } from '../lib/intake-defects.mjs';

const SUPPORT = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'intake-defects', 'support.js' );
const ENTRY = 'Home.dc.html';
const page = ( markup, script ) => `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><script src="./support.js"></script></head>
<body>
<x-dc>
${ markup }
</x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
${ script }
}
</script>
</body>
</html>
`;
const HOME = page( `<main style="min-height:1200px;padding:24px">
  <h1>Routes fixture</h1>
  <sc-if value="{{ menu }}"><p class="menu">Menu</p></sc-if>
  <sc-if value="{{ onB }}"><dc-import name="Panel" hint-size="100%,60px"></dc-import></sc-if>
</main>`, `  state = { menu: false, route: location.hash };
  componentDidMount() {
    window.addEventListener( 'hashchange', () => this.setState( { route: location.hash } ) );
  }
  renderVals() {
    return { menu: this.state.menu, onB: this.state.route === '#/b' };
  }` );
const PANEL = page( `<div class="panel">
  <span>Panel</span>
  <sc-if value="{{ open }}"><p class="open" style-hover="color:#0a0">Open</p></sc-if>
  <sc-if value="{{ never }}"><p class="never">Never</p></sc-if>
</div>`, `  state = { open: false, mode: 'none' };
  renderVals() {
    return { open: this.state.open, never: this.state.mode === 'a' && this.state.mode === 'b' };
  }` );

const sha = ( b ) => crypto.createHash( 'sha256' ).update( b ).digest( 'hex' );
function writeFixture() {
	const files = { [ ENTRY ]: Buffer.from( HOME ), 'Panel.dc.html': Buffer.from( PANEL ), 'support.js': fs.readFileSync( SUPPORT ) };
	const root = path.join( os.tmpdir(), 'sgs-intake-defects-carry', sha( Buffer.concat( Object.values( files ) ) ).slice( 0, 16 ) );
	const folder = path.join( root, 'export' );
	fs.mkdirSync( folder, { recursive: true } );
	Object.entries( files ).forEach( ( [ f, b ] ) => fs.writeFileSync( path.join( folder, f ), b ) );
	fs.writeFileSync( path.join( folder, 'MANIFEST.json' ), JSON.stringify( {
		schema_version: '1.0', generated: '2026-12-25', project: 'Routes fixture', entry_drafts: [ ENTRY ], runtime_sha256: sha( files[ 'support.js' ] ),
		files: Object.entries( files ).sort().map( ( [ f, b ] ) => ( { path: f, bytes: b.length, sha256: sha( b ) } ) ),
	}, null, 2 ) );
	return { folder, harPath: path.join( root, 'replay.har' ) };
}

const VISITS = [ 'a', 'b', 'c', 'd' ].map( ( h ) => `${ ENTRY }#/${ h }` );
const base = {};
const KEYS = [ 'INTAKE_POOL', 'INTAKE_PARALLEL_VISITS', 'INTAKE_PARALLEL_WIDTHS' ];
const saved = Object.fromEntries( KEYS.map( ( k ) => [ k, process.env[ k ] ] ) );
const env = ( set ) => KEYS.forEach( ( k ) => ( undefined === set[ k ] ? delete process.env[ k ] : ( process.env[ k ] = set[ k ] ) ) );
const verdicts = ( r ) => JSON.stringify( { rows: r.rows, notDefects: r.notDefects, gaps: r.gaps } );

test.before( async () => {
	const { folder, harPath } = writeFixture();
	recheckManifest( folder );
	if ( ! fs.existsSync( harPath ) ) {
		await recordExport( { folder, index: ENTRY, harPath } );
	}
	const at = { folder, entry: ENTRY, harPath };
	const st = await staticCensus( at );
	const rt = await runtimeCensus( { ...at, census: st, visits: VISITS } );
	Object.assign( base, at, { visits: VISITS, census: { rows: applyRuntime( st.rows, rt ), sources: st.sources } } );
	env( { INTAKE_POOL: '1' } );
	base.one = await unreachedDefects( base );
} );
test.after( () => env( saved ) );

test( 'the fixture holds what it is for: rows of a component that only one route loads, one reached when forced and one never', () => {
	const panel = ( list ) => list.filter( ( r ) => /^(tpl:)?Panel:/.test( r.draftId ) );
	assert.ok( panel( base.one.notDefects ).some( ( r ) => 'reached-when-forced' === r.why ), verdicts( base.one ) );
	assert.ok( panel( base.one.gaps ).some( ( g ) => /Panel is not mounted/.test( g.error ) ), 'a one-at-a-time run forces the row on routes without the component and says so' );
} );

test( 'MUST FAIL: side by side, the later copies start with the conditions read before them, so nothing runs twice and the verdicts are the one-at-a-time run\'s', async () => {
	env( { INTAKE_POOL: '4', INTAKE_PARALLEL_VISITS: '2' } );
	const side = await unreachedDefects( base );
	assert.equal( side.fellBack, undefined, 'the copies agree' );
	assert.equal( side.units, 6 );
	assert.equal( verdicts( side ), verdicts( base.one ) );
} );

test( 'negative control: without the readings carried over, the copies disagree and everything runs again one at a time', async () => {
	env( { INTAKE_POOL: '4', INTAKE_PARALLEL_VISITS: '2' } );
	const side = await unreachedDefects( { ...base, force: { carry: false } } );
	assert.equal( side.fellBack, true );
	assert.equal( verdicts( side ), verdicts( base.one ) );
} );
