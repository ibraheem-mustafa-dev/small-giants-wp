// Two readings of one postal address in a client's confirmed Site Info (the same postcode and street line, one adding or leaving
// out a town, district or country part) are one address, and provisioning writes the fuller
// (plugins/sgs-blocks/scripts/provision-site-info-from-draft.py::same_address). Addresses that differ still stop the apply.
// MUST FAIL: without the fold, "644 Washwood Heath Rd, Birmingham B8 2HQ" and "644 Washwood Heath Rd, B8 2HQ" are a conflict and
// the site gets no address at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const SCRIPTS = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'scripts' );
const MODULE = path.join( SCRIPTS, 'provision-site-info-from-draft.py' );
const py = ( code, input ) => spawnSync( 'python', [ '-c', `import importlib.util,sys,json\nsys.path.insert(0,${ JSON.stringify( SCRIPTS ) })\ns=importlib.util.spec_from_file_location('p',${ JSON.stringify( MODULE ) });m=importlib.util.module_from_spec(s);s.loader.exec_module(m)\n${ code }` ], { encoding: 'utf8', input, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } } );

// The plan for confirmed values of one key, in the order given: { rows: [{ address, action, reason, value }], problem }.
const planOf = ( key, values ) => {
	const r = py( 'a=json.loads(sys.stdin.read())\ne=[{"owner":"site-info","key":a["key"],"address":v,"ref":f"r{i}"} for i,v in enumerate(a["values"])]\nrows=m.plan(e,{})\nprint(json.dumps({"rows":[{k:x[k] for k in ("address","action","reason","value")} for x in rows],"problem":m.conflict_problem(rows)}))', JSON.stringify( { key, values } ) );
	assert.equal( r.status, 0, r.stderr );
	return JSON.parse( r.stdout );
};
const written = ( plan ) => plan.rows.filter( ( r ) => 'WRITE' === r.action ).map( ( r ) => r.value );

test( 'an address with and without its town is one address, and the fuller is written in either order', () => {
	const full = '644 Washwood Heath Rd, Birmingham B8 2HQ';
	for ( const values of [ [ full, '644 Washwood Heath Rd, B8 2HQ' ], [ '644 Washwood Heath Rd, B8 2HQ', full ] ] ) {
		const plan = planOf( 'address', values );
		assert.deepEqual( written( plan ), [ full ] );
		assert.equal( plan.problem, '', 'no conflict stops the apply' );
		const short = plan.rows.find( ( r ) => r.address === '644 Washwood Heath Rd, B8 2HQ' );
		assert.equal( short.action, 'SKIP' );
		assert.match( short.reason, /shorter spelling of 644 Washwood Heath Rd, Birmingham B8 2HQ/ );
	}
} );

test( 'a shortened street word, a spaced number range and a country after the postcode are the same address', () => {
	assert.deepEqual( written( planOf( 'address', [ '12 High St, LS1 4AB', '12 High Street, Leeds LS1 4AB' ] ) ), [ '12 High Street, Leeds LS1 4AB' ] );
	assert.deepEqual( written( planOf( 'address', [ '55 – 58 Stratford St N, B11 1BU', '55-58 Stratford Street North, Birmingham B11 1BU' ] ) ), [ '55-58 Stratford Street North, Birmingham B11 1BU' ] );
	assert.deepEqual( written( planOf( 'address', [ '1 Mill Lane, Leeds LS1 4AB', '1 Mill Lane, Leeds LS1 4AB, United Kingdom' ] ) ), [ '1 Mill Lane, Leeds LS1 4AB, United Kingdom' ] );
} );

test( 'negative control: another house number, street or postcode, or a place part only one names, still fails the apply', () => {
	for ( const values of [
		[ '644 Washwood Heath Rd, Birmingham B8 2HQ', '646 Washwood Heath Rd, B8 2HQ' ],
		[ '644 Washwood Heath Rd, Birmingham B8 2HQ', '644 Washwood Heath Rd, B8 2HR' ],
		[ '644 Washwood Heath Rd, Birmingham B8 2HQ', '644 Alum Rock Rd, B8 2HQ' ],
		[ '55-58 Stratford St N, Birmingham B11 1BU, United Kingdom', '55–58 Stratford Street North, Sparkbrook, Birmingham B11 1BU' ],
		[ '1 Mill Lane, Leeds LS1 4AB', '1 Mill Lane, LS1 4AB, England' ],
		[ '1 Mill Lane, Leeds', '1 Mill Lane' ],
	] ) {
		const plan = planOf( 'address', values );
		assert.deepEqual( written( plan ), [], values.join( ' / ' ) );
		assert.match( plan.problem, /address is not written/, values.join( ' / ' ) );
	}
} );

test( 'negative control: only a postal address folds; two other values holding a postcode stay a conflict', () => {
	const plan = planOf( 'copyright', [ '© Acme Ltd, 1 Mill Lane, Leeds LS1 4AB', '© Acme Ltd, 1 Mill Lane, LS1 4AB' ] );
	assert.deepEqual( written( plan ), [] );
	assert.match( plan.problem, /copyright is not written/ );
} );
