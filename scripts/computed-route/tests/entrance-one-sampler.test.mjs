// One entrance sampler (Spec 48 FR-48-47; board R252): Fill's entrance probe is the walker's `sampleEntrances`
// (scripts/parity/lib/entrances.mjs) in its probe mode, not a second probe of its own. The raw pose record a planted delayed
// entrance gives is the same whichever way it is asked for, and lib/fill-entrance.mjs holds no sampler of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { serveDraft } from '../lib/draft.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { sampleEntrances as fillSample, shapeEntrance } from '../lib/fill-entrance.mjs';
import { sampleEntrances as oneSampler } from '../../parity/lib/entrances.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
@keyframes rise { from { opacity: 0; transform: translateY(24px) } to { opacity: 1; transform: none } }
.late { animation: rise 400ms linear 600ms both }
</style></head><body><p class="late">A delayed entrance</p><p class="still">Still</p></body></html>`;

const JOBS = [ { id: 'late', finder: '.late' }, { id: 'still', finder: '.still' } ];

test( 'MUST FAIL: the walker\'s sampler, asked for a probe, returns the raw pose record Fill shapes, and Fill\'s own sample is the same entrance', async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'one-sampler-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	const served = await serveDraft( dir );
	const { chromium } = await loadChromium();
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		const probe = { jobs: JOBS, windowMs: 2500, sweep: null, load: async () => { await page.goto( served.url ); } };
		const walker = await oneSampler( page, 'draft', {}, { probe } );
		const mine = shapeEntrance( walker.late );
		assert.ok( mine, 'the walker sampler read the delayed entrance as an entrance' );
		assert.equal( shapeEntrance( walker.still ), null, 'the still element is no entrance' );
		const fill = shapeEntrance( ( await fillSample( { url: served.url, jobs: JOBS, windowMs: 2500, sweep: null } ) ).late );
		assert.ok( fill, 'Fill read the delayed entrance as an entrance' );
		for ( const key of [ 'trigger', 'delayMs', 'durationMs', 'distancePx', 'opacityFrom' ] ) {
			assert.equal( fill[ key ], mine[ key ], `${ key }: Fill ${ fill[ key ] }, the walker's sampler ${ mine[ key ] }` );
		}
		assert.equal( mine.delayMs, 600, 'the delay the draft sets' );
	} finally {
		await browser.close();
		await served.close();
	}
} );

test( 'MUST FAIL: lib/fill-entrance.mjs holds no probe of its own: it calls the walker\'s sampleEntrances', () => {
	const src = fs.readFileSync( path.join( HERE, '..', 'lib', 'fill-entrance.mjs' ), 'utf8' );
	assert.ok( ! /requestAnimationFrame|__fillProbe|addInitScript/.test( src ), 'no in-page probe, no init script in fill-entrance.mjs' );
	assert.match( src, /import \{[^}]*\bsampleEntrances\b[^}]*\} from '\.\.\/\.\.\/parity\/lib\/entrances\.mjs'/, 'it imports the walker\'s sampler' );
} );
