// The deploy-or-reseed check (lib/tree.mjs::busyCommands, R-47-11, used by assertQuiet before calibration and builds): a Python
// process counts only when its script is build-deploy.py, sgs-update*.py or a seed-/seed_ script. It had matched `seed-`
// anywhere in a command line, so a render check's `--seed-step` argument stopped every calibration on the machine (MUST FAIL).
// Pure function; no process list is read. Mutation list: tests/fixtures/tree-busy-commands/mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { busyCommands, busyProcesses, reseedTarget, parseWinProcesses } from '../lib/tree.mjs';

test( 'MUST FAIL: a script argument naming a seed step is no reseed; the deploy and reseed scripts are', () => {
	const lines = [
		String.raw`C:\Python313\python.exe C:\repo\scripts\render-check\render-check.py --from local-x --seed-step "wsl -- php seed-thing.php" --jobs 4`,
		String.raw`C:\Python313\python.exe C:\repo\plugins\sgs-blocks\scripts\build-deploy.py --target sandybrown`,
		String.raw`"C:\Python313\python.exe" "C:\repo\plugins\sgs-blocks\scripts\dbschema\seed_reference_data.py"`,
		'/usr/bin/python3 /repo/plugins/sgs-blocks/scripts/seed-component-adoption.py --check',
		String.raw`python C:\Users\x\.claude\skills\sgs-wp-engine\scripts\sgs-update-v2.py`,
	].join( '\r\n' );
	const busy = busyCommands( lines );
	assert.equal( busy.length, 4, 'MUST FAIL: the render check is not busy' );
	assert.ok( ! busy.some( ( l ) => /render-check/.test( l ) ) );
} );

test( 'MUST FAIL (gate-only): a deploy run that only builds and gates holds nothing; one that also syncs a mirror, and a real deploy, do', () => {
	const gate = String.raw`C:\Python313\python.exe C:\repo\plugins\sgs-blocks\scripts\build-deploy.py --gate-only`;
	const gateWithTarget = String.raw`python plugins/sgs-blocks/scripts/build-deploy.py --target sandybrown --gate-only --blocks-only`;
	const withEditor = String.raw`python plugins/sgs-blocks/scripts/build-deploy.py --gate-only --editor-check local-indus`;
	const deploy = String.raw`python plugins/sgs-blocks/scripts/build-deploy.py --target sandybrown`;
	const named = String.raw`python plugins/sgs-blocks/scripts/build-deploy.py --target sandybrown --note=--gate-only-later`;
	assert.deepEqual( busyCommands( [ gate, gateWithTarget ].join( '\n' ) ), [], 'MUST FAIL: a gate-only run is not a deploy' );
	assert.deepEqual( busyCommands( [ gate, withEditor, deploy, named ].join( '\n' ) ), [ withEditor, deploy, named ] );
	// The flag exempts only the deploy script: a reseed carrying the same word is still a reseed.
	assert.equal( busyCommands( String.raw`python C:\x\sgs-update-v2.py --gate-only` ).length, 1 );
} );

test( 'negative control: other Python scripts and empty input are quiet', () => {
	assert.deepEqual( busyCommands( String.raw`python C:\repo\scripts\check-md-wrap.py --check` + '\npython -m http.server' ), [] );
	assert.deepEqual( busyCommands( '' ), [] );
	assert.deepEqual( busyCommands( String.raw`python C:\repo\scripts\reseed_notes.py` ), [], 'a script whose name only contains seed is not a reseed' );
} );

// busyProcesses: a reseed holds a run back only when it writes the database the run reads. On 2026-12-09 a builder's
// `sgs-update-v2.py --db <its copy>` and the seeder it started stopped every Solve on the machine though neither touched
// the shared database (MUST FAIL). A seeder names no database itself: its parent's --db, or an SGS_FRAMEWORK_DB
// assignment on an ancestor's line, decides; with none it writes the shared one.
const SHARED = String.raw`C:\Users\x\.claude\skills\sgs-wp-engine\sgs-framework.db`;
const COPY = 'E:/sgs-tmp/tmp-ec-lens/fw.db';
const update = { pid: 10, ppid: 1, cmd: String.raw`C:\Python313\python.exe plugins/sgs-blocks/scripts/sgs-update-v2.py --db ${ COPY }` };
const seeder = { pid: 11, ppid: 10, cmd: String.raw`C:\Python313\python.exe E:\sgs-tmp\wt-ec-lens\plugins\sgs-blocks\scripts\seed-component-adoption.py --apply` };

test( 'MUST FAIL: a reseed of another database copy, and the seeder it starts, hold nothing', () => {
	assert.deepEqual( busyProcesses( [ update, seeder ], SHARED, SHARED ), [], 'MUST FAIL: the copy reseed stops a run on the shared database' );
	assert.equal( reseedTarget( seeder, new Map( [ [ 10, update ], [ 11, seeder ] ] ), SHARED ), COPY );
} );

test( 'a reseed of the database this run reads holds it, named or by default', () => {
	assert.equal( busyProcesses( [ update, seeder ], String.raw`e:\sgs-tmp\tmp-ec-lens\FW.db`, SHARED ).length, 2, 'the same copy, other slashes and case' );
	const lone = { pid: 20, ppid: 5, cmd: 'python C:/repo/plugins/sgs-blocks/scripts/seed-component-adoption.py --apply' };
	const npm = { pid: 5, ppid: 1, cmd: 'node npm-cli.js run build' };
	assert.deepEqual( busyProcesses( [ npm, lone ], SHARED, SHARED ), [ lone.cmd ], 'no database named anywhere: the shared one' );
	assert.deepEqual( busyProcesses( [ npm, lone ], COPY, SHARED ), [], 'a run on its own copy is not held by a shared reseed' );
	const shared = { pid: 30, ppid: 1, cmd: `python sgs-update-v2.py --db="${ SHARED }" --stage 1` };
	assert.equal( busyProcesses( [ shared ], SHARED, SHARED ).length, 1, 'a quoted --db= naming the shared database' );
} );

test( 'a shell-wide SGS_FRAMEWORK_DB on an ancestor decides a seeder\'s database; a shell\'s other words do not', () => {
	const bash = { pid: 40, ppid: 1, cmd: `bash -c "export SGS_FRAMEWORK_DB=${ COPY } && npm run build"` };
	const npm = { pid: 41, ppid: 40, cmd: 'node npm-cli.js run build' };
	const seed = { pid: 42, ppid: 41, cmd: 'python seed-component-adoption.py --apply' };
	assert.deepEqual( busyProcesses( [ bash, npm, seed ], SHARED, SHARED ), [] );
	const ps = { pid: 50, ppid: 1, cmd: `powershell -Command "$env:SGS_FRAMEWORK_DB='${ COPY }'; npm run build"` };
	assert.deepEqual( busyProcesses( [ ps, { ...seed, pid: 51, ppid: 50 } ], SHARED, SHARED ), [] );
	// MUST FAIL: seen live on 2026-12-09, a shell whose script ran one reseed with --db <copy> and then another without it.
	const script = { pid: 80, ppid: 1, cmd: `bash -c "python sgs-update-v2.py --db ${ COPY } & sleep 4; python sgs-update-v2.py --stage 1 &"` };
	const second = { pid: 81, ppid: 80, cmd: String.raw`C:\Python313\python.exe sgs-update-v2.py --stage 1` };
	assert.deepEqual( busyProcesses( [ script, second ], SHARED, SHARED ), [ second.cmd ], 'MUST FAIL: another command\'s --db in the shell script frees the shared reseed' );
	const prefix = { pid: 90, ppid: 1, cmd: `bash -c "SGS_FRAMEWORK_DB=${ COPY } npm test; npm run build"` };
	assert.equal( busyProcesses( [ prefix, { ...seed, pid: 91, ppid: 90 } ], SHARED, SHARED ).length, 1, 'a one-command prefix may cover another command: it holds' );
	const deploy = { pid: 60, ppid: 1, cmd: `python plugins/sgs-blocks/scripts/build-deploy.py --target sandybrown --db ${ COPY }` };
	assert.equal( busyProcesses( [ deploy ], SHARED, SHARED ).length, 1, 'a deploy holds whatever database it names' );
	const loop = { pid: 70, ppid: 71, cmd: 'python seed_reference_data.py' };
	assert.equal( busyProcesses( [ loop, { pid: 71, ppid: 70, cmd: 'x' } ], SHARED, SHARED ).length, 1, 'a parent loop ends' );
} );

// parseWinProcesses: Windows PowerShell's JSON leaves a raw control character in a command line (a \x1a seen live on
// 2026-12-09), which JSON.parse refuses; the check then crashed Solve instead of reading the list (MUST FAIL).
test( 'MUST FAIL: a raw control character in a command line still parses, and the reseed beside it is still seen', () => {
	const out = '[{"ProcessId":7,"ParentProcessId":1,"CommandLine":"bash -c \\"x \u001a y\ttab\\""},'
		+ '{"ProcessId":8,"ParentProcessId":1,"CommandLine":"python sgs-update-v2.py --stage 1"},'
		+ '{"ProcessId":4,"ParentProcessId":0,"CommandLine":null}]\r\n';
	const procs = parseWinProcesses( out );
	assert.equal( procs.length, 3, 'MUST FAIL: the list does not parse' );
	assert.equal( procs[ 0 ].cmd, 'bash -c "x \u001a y\ttab"', 'the command line keeps its characters' );
	assert.equal( procs[ 2 ].cmd, '' );
	assert.deepEqual( busyProcesses( procs, SHARED, SHARED ), [ 'python sgs-update-v2.py --stage 1' ] );
	assert.deepEqual( parseWinProcesses( '' ), [] );
	assert.equal( parseWinProcesses( '{"ProcessId":9,"ParentProcessId":1,"CommandLine":"one"}' ).length, 1, 'a lone process is one row' );
} );

// On 2027-01-02 an update of a hosted test site stopped 39 pages of a clone that measured a copy on this computer.
test( 'a deploy to a hosted site holds a run on a hosted site, never one on a local copy; one that opens a local copy holds both', () => {
	const deploy = { pid: 1, ppid: 0, cmd: 'python build-deploy.py --target some-test' };
	const editor = { pid: 2, ppid: 0, cmd: 'python build-deploy.py --target some-test --editor-check local-some' };
	const seed = { pid: 3, ppid: 0, cmd: 'python sgs-update-v2.py' };
	assert.deepEqual( busyProcesses( [ deploy, editor, seed ], SHARED, SHARED ).length, 3 );
	assert.deepEqual( busyProcesses( [ deploy, editor, seed ], SHARED, SHARED, { hosted: false } ), [ editor.cmd, seed.cmd ] );
} );
