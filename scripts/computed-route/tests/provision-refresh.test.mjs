// A later run on a set-up site brings a confirmed detail up to date without undoing a change made on the site
// (plugins/sgs-blocks/scripts/provision-site-info-from-draft.py::plan, lib/site-run-site-info.mjs).
// MUST FAIL: without the record, a value the script itself wrote is never replaced; without `replaces`, WRITE_VALUES_PHP refuses
// every replacement, the address moving onto the draft's lines included.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { refreshSiteInfo } from '../lib/site-run-site-info.mjs';

const SCRIPTS = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'scripts' );
const MODULE = path.join( SCRIPTS, 'provision-site-info-from-draft.py' );
const py = ( code, input ) => spawnSync( 'python', [ '-c', `import importlib.util,sys,json\nsys.path.insert(0,${ JSON.stringify( SCRIPTS ) })\ns=importlib.util.spec_from_file_location('p',${ JSON.stringify( MODULE ) });m=importlib.util.module_from_spec(s);s.loader.exec_module(m)\n${ code }` ], { encoding: 'utf8', input, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } } );
const planOf = ( a ) => {
	const r = py( 'a=json.loads(sys.stdin.read())\ne=[{"owner":a.get("owner","site-info"),"key":a["key"],"address":a["value"],"ref":"r"}]\nrows=m.plan(e,a.get("current",{}),a.get("options",{}),a.get("wrote"),a.get("refresh",False))\nprint(json.dumps([[x["action"],x["reason"]] for x in rows]))', JSON.stringify( a ) );
	assert.equal( r.status, 0, r.stderr );
	return JSON.parse( r.stdout )[ 0 ];
};

test( 'a value still as this script wrote it follows the draft', () => {
	const at = { key: 'phone', value: '0121 000 0002', current: { phone: '0121 000 0001' } };
	assert.deepEqual( planOf( { ...at, wrote: { phone: '0121 000 0001' } } ), [ 'WRITE', '' ] );
	assert.deepEqual( planOf( { ...at, wrote: { phone: '0121 000 0009' } } ), [ 'SKIP', 'already set' ] );
	assert.deepEqual( planOf( at ), [ 'SKIP', 'already set' ] );
} );

test( 'an address moves onto the draft\'s lines with no record', () => {
	assert.deepEqual( planOf( { key: 'address', value: '1 Mill Lane<br>Leeds LS1 4AB', current: { address: '1 Mill Lane, Leeds LS1 4AB' } } ), [ 'WRITE', '' ] );
} );

test( 'on a refresh a site title changed on the site is kept, a recorded one follows the draft, and set-up still writes it', () => {
	const at = { owner: 'wp-option', key: 'blogname', value: 'Acme Bakery', options: { blogname: 'Acme &amp; Co' } };
	assert.deepEqual( planOf( { ...at, refresh: true } ), [ 'SKIP', 'changed on the site' ] );
	assert.deepEqual( planOf( { ...at, refresh: true, wrote: { 'option:blogname': 'Acme &amp; Co' } } ), [ 'WRITE', '' ] );
	assert.deepEqual( planOf( at ), [ 'WRITE', '' ] );
} );

test( 'a replacement names what it replaces', () => {
	const r = py( 'sent={}\nclass S:\n    def read_option(self): return {"phone":"1"}\n    def read_values(self,k): return {"phone": sent.get("v",{}).get("phone","1")}\n    def write_values(self,values,replaces=None):\n        sent.update(v=values,r=replaces)\n        return {"phone":{"ok":True,"value":values["phone"]}}\nimport tempfile,pathlib\nwith tempfile.TemporaryDirectory() as d:\n    m._apply_site_info(S(),{"phone":"2"},pathlib.Path(d))\nprint(json.dumps(sent["r"]))' );
	assert.equal( r.status, 0, r.stderr );
	assert.deepEqual( JSON.parse( r.stdout ), { phone: '1' } );
} );

test( 'a later run calls the set-up command with --refresh, and a client with no intake is left alone', async () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'site-info-' ) );
	const logFile = path.join( repo, 'log' );
	const calls = [];
	const run = async ( cmd, args ) => {
		calls.push( args );
		fs.writeFileSync( logFile, 'phone | 1 | 2 | WRITE\n1 to write, 0 skipped.\n' );
		return { code: 0, tail: '' };
	};
	assert.equal( await refreshSiteInfo( { repo, client: 'acme', site: 'local-acme', run, logFile } ), null );
	fs.mkdirSync( path.join( repo, 'sites', 'acme', 'build', 'intake' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'acme', 'build', 'intake', 'intake.json' ), '{}' );
	const r = await refreshSiteInfo( { repo, client: 'acme', site: 'local-acme', run, logFile } );
	assert.ok( calls[ 0 ].includes( '--apply' ) && calls[ 0 ].includes( '--refresh' ) && calls[ 0 ].includes( 'local-acme' ) );
	assert.equal( r.ok, true );
	assert.match( r.detail, /1 to write/ );
	fs.rmSync( repo, { recursive: true, force: true } );
} );
