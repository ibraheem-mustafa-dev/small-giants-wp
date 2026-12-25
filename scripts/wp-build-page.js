#!/usr/bin/env node
/**
 * wp-build-page.js
 *
 * Builds a whole page (or header, footer, drawer, modal, mega menu) through the
 * real block editor from a JSON block tree, so every block is serialised by its
 * own save() and never hand-written.
 *
 * ============================================================================
 * WHEN TO USE (plain English)
 * ----------------------------------------------------------------------------
 * Use it to lay out a page on a live site. You describe the blocks and their
 * settings in a JSON file; the script opens the WordPress editor, refuses any
 * block that is not registered and any setting name the block does not have,
 * builds the blocks, saves, reloads the editor and checks every block comes
 * back valid and unchanged. It prints the post ID and link.
 * ============================================================================
 *
 * A header or footer tree is refused unless it is the one root block (sgs/site-header or sgs/site-footer, or any
 * container whose edit.js TEMPLATE is slotted rows) holding exactly its template's rows, each with its rowSlot, in
 * order (lib/surface-tree-shape.js; tests/wp-build-page-surface-shape.test.mjs). The check runs before the browser
 * opens and again against the post's own template once the editor is open, also under --dry-run.
 *
 * Tree file: an array of blocks, each
 *   { "name": "sgs/container", "attributes": { ... }, "innerBlocks": [ ... ] }
 *
 * Usage:
 *   node scripts/wp-build-page.js --env-file .claude/secrets/eye-care-test.env --env-key EYECARETEST \
 *     --tree tree.json (--post-id 123 | --create page --title "About" --slug about |
 *                       --template-part sgs-pdp-content | --template single-product) [--status publish] [--dry-run]
 *
 *   --create takes a post type: page, post, sgs_header, sgs_footer, sgs_drawer, sgs_modal, sgs_mega_menu, sgs_form, sgs_choice_flow, wp_block.
 *   --post-id replaces the whole content of an existing post.
 *   --template-part / --template save this site's own copy of a theme template part or template (the copy the
 *   Site Editor saves, which overrides the theme file). The tree is validated in the Site Editor's block registry
 *   and the saved copy is read back and checked exactly like a page.
 *   --dry-run validates the tree in the editor and saves nothing.
 *   --no-reload           skip the reload that checks the saved blocks parse back (a page only read on the front end)
 *   --editor-timeout <ms> how long a page load, the editor boot and a save may each take (default 60000); a large
 *   calibration page on a slow host needs longer.
 *   --save-built <file>   write { id, built, saved } there: the markup built and the markup the editor holds after its last
 *   reload (the saved post), each block keyed by its cr-ref class (the run ledger's build rows, site-run.mjs).
 *   SGS_MAX_RENDERS (environment, default 6): how many of the editor's server-render requests (block-renderer) run
 *   at once, so a surface with many server-rendered blocks stays under the host's concurrent-process limit.
 *
 * Credentials: WP_URL_<KEY>, WP_USER_<KEY>, WP_PWD_<KEY> from --env-file (never printed).
 *
 * Exit codes: 0 ok · 1 argument/tree error · 2 login failed · 3 editor did not load ·
 *             4 unknown block, setting, wrong value type or off-list value · 5 save failed (the message names each REST write that answered 400 or more: method, path, status, the start of the body) ·
 *             6 blocks invalid, or content still changing after one settling save
 */

const fs = require( 'fs' );
const path = require( 'path' );
const { createRequire } = require( 'module' );
const os = require( 'os' );
const crypto = require( 'crypto' );
const { execFileSync } = require( 'child_process' );

const surfaceShape = require( './lib/surface-tree-shape' );
const { asRestReads } = require( './lib/rest-shape' );
const objectAttrCheck = require( './lib/object-attr-check' );
const noSite = require( './lib/no-site' );
const pluginRequire = createRequire( path.join( __dirname, '..', 'plugins', 'sgs-blocks', 'package.json' ) );
const playwright = () => pluginRequire( 'playwright' ).chromium; // loaded when a browser is first opened or joined
const chromium = { launch: ( ...a ) => playwright().launch( ...a ), connectOverCDP: ( ...a ) => playwright().connectOverCDP( ...a ) };

function parseArgs( argv ) {
	const args = { status: 'publish', dryRun: false, editorTimeout: 60000 };
	for ( let i = 2; i < argv.length; i++ ) {
		const a = argv[ i ];
		if ( a === '--env-file' ) args.envFile = argv[ ++i ];
		else if ( a === '--env-key' ) args.envKey = argv[ ++i ];
		else if ( a === '--tree' ) args.tree = argv[ ++i ];
		else if ( a === '--post-id' ) args.postId = argv[ ++i ];
		else if ( a === '--create' ) args.create = argv[ ++i ];
		else if ( a === '--title' ) args.title = argv[ ++i ];
		else if ( a === '--slug' ) args.slug = argv[ ++i ];
		else if ( a === '--status' ) args.status = argv[ ++i ];
		else if ( a === '--template-part' ) args.templatePart = argv[ ++i ];
		else if ( a === '--template' ) args.template = argv[ ++i ];
		else if ( a === '--dry-run' ) args.dryRun = true;
		else if ( a === '--no-reload' ) args.noReload = true;
		else if ( a === '--save-built' ) args.saveBuilt = argv[ ++i ];
		else if ( a === '--editor-timeout' ) args.editorTimeout = Math.max( 1, Number( argv[ ++i ] ) || 60000 );
	}
	return args;
}

function fail( code, msg ) {
	console.error( `[FAIL] ${ msg }` );
	process.exit( code );
}

function readEnv( file, key ) {
	const out = {};
	for ( const line of fs.readFileSync( file, 'utf8' ).split( /\r?\n/ ) ) {
		const m = line.match( /^([A-Z0-9_]+)=(.*)$/ );
		if ( m ) out[ m[ 1 ] ] = m[ 2 ].trim().replace( /^["']|["']$/g, '' );
	}
	const url = out[ `WP_URL_${ key }` ];
	const user = out[ `WP_USER_${ key }` ];
	const pwd = out[ `WP_PWD_${ key }` ];
	if ( ! url || ! user || ! pwd ) fail( 1, `WP_URL_/WP_USER_/WP_PWD_${ key } missing from ${ file }` );
	return { url: url.replace( /\/+$/, '' ), user, pwd };
}

async function waitForEditor( page, timeout ) {
	await page.waitForFunction(
		() => window.wp && window.wp.data && window.wp.blocks &&
			window.wp.data.select( 'core/editor' ) &&
			window.wp.data.select( 'core/editor' ).getCurrentPostId() &&
			window.wp.blocks.getBlockTypes().length > 0,
		{ timeout }
	);
	// The editor can open a page with its template shown (the user's "Show template" preference, rendering mode
	// `template-locked`); the root blocks are then the template's, so `resetBlocks` would replace the template and the
	// save would carry no post content. Post-only mode makes the root blocks the post's own.
	await page.evaluate( () => {
		const editor = window.wp.data.dispatch( 'core/editor' );
		if ( typeof editor.setRenderingMode === 'function' ) editor.setRenderingMode( 'post-only' );
	} );
	// The switch re-renders the editor; wait until the root blocks are the post's own (no template part or post-content
	// wrapper left at the root), so `resetBlocks` never lands on the template's roots.
	await page.waitForFunction(
		() => {
			const editor = window.wp.data.select( 'core/editor' );
			const mode = typeof editor.getRenderingMode === 'function' ? editor.getRenderingMode() : 'post-only';
			const roots = window.wp.data.select( 'core/block-editor' ).getBlocks().map( ( b ) => b.name );
			return 'post-only' === mode && ! roots.some( ( n ) => 'core/template-part' === n || 'core/post-content' === n );
		},
		{ timeout }
	);
}

/**
 * Why a saved or reloaded block list is not the built tree: '' when the top-level block names match in order.
 * A page whose saved content is empty reloads in the editor as the page template's blocks, so a reload that merely
 * "settles" proves nothing unless the top-level blocks are the ones that were built.
 *
 * @param {string[]} built Top-level block names of the tree.
 * @param {string[]} got   Top-level block names read back.
 * @return {string} The reason, or ''.
 */
function topLevelMismatch( built, got ) {
	if ( built.length === got.length && built.every( ( n, i ) => n === got[ i ] ) ) return '';
	return `top-level blocks are [${ got.join( ', ' ) || 'none' }], the build has [${ built.join( ', ' ) }]`;
}

/**
 * Read the post back from the SERVER (REST, context=edit, never the editor's own state) and judge it.
 *
 * @param {Object}   page  Playwright page on the post editor (anything with an `evaluate`).
 * @param {number}   id    The saved post ID.
 * @param {string[]} built Top-level block names of the tree.
 * @return {Promise<string>} The reason the saved content is wrong, or ''.
 */
async function verifySavedPost( page, id, built ) {
	const read = await page.evaluate( async ( postId ) => {
		const type = window.wp.data.select( 'core/editor' ).getCurrentPostType();
		const info = await window.wp.apiFetch( { path: `/wp/v2/types/${ type }?context=edit` } );
		const post = await window.wp.apiFetch( { path: `/wp/v2/${ info.rest_base }/${ postId }?context=edit` } );
		const raw = ( post.content && post.content.raw ) || '';
		return { length: raw.length, names: raw.trim() ? window.wp.blocks.parse( raw ).map( ( b ) => b.name ) : [] };
	}, id );
	// Empty content is the build when the tree was empty (a calibration page cleared), a lost save otherwise.
	if ( read.length === 0 ) return built.length ? `the server holds empty content for post ${ id } (the save was lost)` : '';
	const why = topLevelMismatch( built, read.names );
	return why ? `the content saved on the server for post ${ id } is not the build: ${ why }` : '';
}

/**
 * Save this site's own copy of a theme template part or template through the REST route the Site Editor uses,
 * then read it back: every block must parse valid and serialise to what was saved.
 *
 * @param {Object}  page   Playwright page on the Site Editor.
 * @param {Array}   tree   Block tree.
 * @param {string}  route  'template-parts' or 'templates'.
 * @param {string}  slug   Template (part) slug, e.g. sgs-pdp-content.
 * @param {boolean} dryRun Validate and serialise only.
 * @return {Promise<Object>} Result for the JSON report.
 */
async function buildTemplate( page, tree, route, slug, dryRun ) {
	return page.evaluate( async ( { t, r, sl, dry } ) => {
		// apiFetch rejects with a plain { code, message, data } object, which Playwright reports only as
		// "page.evaluate: Object". Every step is named and a rejection comes back as a result carrying its fields.
		let step = 'serialise';
		// The host refuses a database connection under a burst of requests ("Error establishing a database connection",
		// a 500 wp_die; CR25, 3 of 6 back-to-back shop template builds on 2026-10-07). Every call here is a read or an
		// idempotent replace of the whole template, so a transient server error is retried with backoff.
		const retried = [];
		const apiFetch = async ( options ) => {
			for ( let attempt = 0; ; attempt++ ) {
				try {
					return await window.wp.apiFetch( options );
				} catch ( e ) {
					const transient = e && ( 'wp_die' === e.code || 'fetch_error' === e.code || ( e.data && e.data.status >= 500 ) );
					if ( ! transient || attempt >= 3 ) {
						throw e;
					}
					retried.push( `${ step }: ${ e.code || e.data?.status }` );
					await new Promise( ( done ) => setTimeout( done, 2000 * ( attempt + 1 ) ) );
				}
			}
		};
		try {
			const make = ( b ) => window.wp.blocks.createBlock( b.name, b.attributes || {}, ( b.innerBlocks || [] ).map( make ) );
			let serialised = window.wp.blocks.serialize( t.map( make ) );
			if ( dry ) return { ok: true, dryRun: true, bytes: serialised.length };
			step = 'active theme';
			const themes = await apiFetch( { path: '/wp/v2/themes?status=active' } );
			const id = `${ themes[ 0 ].stylesheet }//${ sl }`;
			const restPath = `/wp/v2/${ r }/${ id }`;
			step = 'save';
			try {
				try {
					await apiFetch( { path: restPath, method: 'POST', data: { content: serialised } } );
				} catch ( e ) {
					// A template the theme ships no file for (a site's own template, Spec 48 FR-48-56) has no copy to save over: it is
					// created as the active theme's own custom template under the same id, as the Site Editor's "Add template" does.
					if ( 'rest_template_not_found' !== e.code ) {
						throw e;
					}
					step = 'create';
					await apiFetch( { path: `/wp/v2/${ r }`, method: 'POST', data: { slug: sl, title: sl, content: serialised, ...( 'template-parts' === r ? { area: 'uncategorized' } : {} ) } } );
				}
		} catch ( e ) {
			return { ok: false, code: 5, error: `${ step } failed: ${ e.message || e.code }` };
		}
		// Read back: every block must parse valid and serialise to what was saved.
		const readBack = async () => {
			const saved = await apiFetch( { path: `${ restPath }?context=edit` } );
			const invalidNames = [];
			const walk = ( bs ) => bs.forEach( ( b ) => {
				if ( b.isValid === false ) invalidNames.push( b.name );
				walk( b.innerBlocks || [] );
			} );
			const parsed = window.wp.blocks.parse( ( saved.content && saved.content.raw ) || '' );
			walk( parsed );
			return { saved, invalidNames, text: window.wp.blocks.serialize( parsed ).trim() };
		};
		step = 'read back';
		let back = await readBack();
		// An empty or foreign saved template must fail, never become the settling baseline.
		const builtNames = t.map( ( b ) => b.name );
		const topNames = ( text ) => window.wp.blocks.parse( text ).map( ( b ) => b.name );
		const sameTop = ( text ) => builtNames.length === topNames( text ).length && builtNames.every( ( n, i ) => n === topNames( text )[ i ] );
		if ( ! sameTop( back.text ) ) {
			return { ok: false, code: 5, step, retried, error: `the saved ${ r } content on the server is not the build: top-level blocks are [${ topNames( back.text ).join( ', ' ) || 'none' }], the build has [${ builtNames.join( ', ' ) }]` };
		}
		// WordPress normalises on save (it adds "theme" to template-part blocks): save the settled
		// text once more; content that then holds still is fine, content that keeps changing is a fault.
		let normalised = false;
		if ( ! back.invalidNames.length && back.text !== serialised.trim() ) {
			const settled = back.text;
			step = 'normalising save';
			await apiFetch( { path: restPath, method: 'POST', data: { content: settled } } );
			step = 'normalising read back';
			back = await readBack();
			normalised = true;
			serialised = settled;
		}
		const saved = back.saved;
		const invalid = back.invalidNames;
		const reloaded = back.text;
		const changed = reloaded !== serialised.trim();
		let firstDiff;
		if ( changed ) {
			let i = 0;
			const sent = serialised.trim();
			while ( i < sent.length && sent[ i ] === reloaded[ i ] ) i++;
			firstDiff = { at: i, sent: sent.slice( Math.max( 0, i - 80 ), i + 160 ), reloaded: reloaded.slice( Math.max( 0, i - 80 ), i + 160 ) };
		}
		return { ok: ! invalid.length && ! changed, id, source: saved.source, invalid, normalisedOnFirstLoad: normalised, changedOnReload: changed, firstDiff, retried, code: 6 };
		} catch ( e ) {
			const fields = e && 'object' === typeof e ? { name: e.name, code: e.code, message: e.message, status: e.data && e.data.status, stack: e.stack } : { message: String( e ) };
			return { ok: false, code: 7, step, retried, error: `${ step } failed: ${ fields.code || fields.name || 'error' }: ${ fields.message || '' }`, thrown: fields };
		}
	}, { t: tree, r: route, sl: slug, dry: dryRun } );
}

async function main() {
	const startedAt = Date.now();
	const args = parseArgs( process.argv );
	if ( ! args.envFile || ! args.envKey || ! args.tree ) fail( 1, '--env-file, --env-key and --tree are required' );
	if ( [ args.postId, args.create, args.templatePart, args.template ].filter( Boolean ).length !== 1 ) {
		fail( 1, 'give exactly one of --post-id, --create <post type>, --template-part <slug> or --template <slug>' );
	}
	let tree;
	try {
		tree = JSON.parse( fs.readFileSync( path.resolve( args.tree ), 'utf8' ) );
	} catch ( e ) {
		fail( 1, `cannot read tree: ${ e.message }` );
	}
	if ( ! Array.isArray( tree ) ) fail( 1, 'tree must be an array of blocks' );
	// A header or footer (any slotted container) is one root block with its slotted rows; refused before the browser opens.
	const shapeProblems = surfaceShape.slottedRootProblems( tree );
	if ( shapeProblems.length ) fail( 4, `tree rejected:\n  ${ shapeProblems.join( '\n  ' ) }` );

	// sgs/form's edit.js assigns a stable formId in a mount effect the first
	// time it's opened in the editor (src/blocks/form/edit.js — the
	// `useEffect` that sets `form-${clientId.substr(0,8)}`) — a tree built
	// by this script never opens the editor, so an sgs/form block with no
	// formId in its JSON reached the REST submission handler with formId=''
	// and 503'd (form_config_unavailable — the config transient/CPT lookup
	// has nothing to key on). Fill any missing/empty formId here,
	// deterministically from the build target + the block's position in the
	// tree, so the same tree run against the same target always gets the
	// same id (submissions and rate-limiting key off it) — never a random
	// id per run. Never touches a formId already present in the tree JSON.
	const sgsFormTarget = args.slug || args.postId || args.templatePart || args.template || 'untitled';
	let sgsFormIdsAssigned = 0;
	( function fillFormIds( blocks, pathPrefix ) {
		blocks.forEach( ( b, i ) => {
			if ( ! b || typeof b !== 'object' ) return;
			const here = `${ pathPrefix }.${ i }`;
			if ( b.name === 'sgs/form' ) {
				b.attributes = b.attributes || {};
				if ( ! b.attributes.formId ) {
					const hash = crypto.createHash( 'sha1' ).update( `${ sgsFormTarget }:${ here }` ).digest( 'hex' );
					b.attributes.formId = `form-${ hash.slice( 0, 8 ) }`;
					sgsFormIdsAssigned++;
				}
			}
			fillFormIds( b.innerBlocks || [], here );
		} );
	} )( tree, '' );
	if ( sgsFormIdsAssigned ) {
		console.error( `[info] assigned formId to ${ sgsFormIdsAssigned } sgs/form block(s) missing one` );
	}

	const { url, user, pwd } = readEnv( path.resolve( args.envFile ), args.envKey );

	// Core blocks that have an SGS replacement are banned on pages (block-replacements.json is the one list).
	const replacements = JSON.parse( fs.readFileSync(
		path.join( __dirname, '..', 'plugins', 'sgs-blocks', 'scripts', 'data', 'block-replacements.json' ), 'utf8' ) );
	const banned = {};
	Object.entries( replacements ).forEach( ( [ sgs, cores ] ) => {
		if ( Array.isArray( cores ) ) cores.forEach( ( c ) => { banned[ c ] = sgs; } );
	} );

	// Settings the framework DB marks as NOT per-device (is_responsive = 0). A
	// {desktop:...} value on one of these is read as a flat value by render.php,
	// finds nothing and silently draws nothing.
	let flatAttrs = {};
	try {
		const db = String( require( '../plugins/sgs-blocks/scripts/lib/framework-db.js' ).frameworkDbPath() ).split( path.sep ).join( '/' );
		const query = "SELECT block_slug, attr_name FROM block_attributes WHERE is_responsive = 0 AND block_slug LIKE 'sgs/%'";
		const out = execFileSync( 'python', [ '-c',
			'import sqlite3,json,sys;c=sqlite3.connect("file:"+sys.argv[1]+"?mode=ro",uri=True);' +
			'print(json.dumps([r[0]+"|"+r[1] for r in c.execute(sys.argv[2])]))',
			db, query ], { encoding: 'utf8', timeout: 30000, maxBuffer: 64 * 1024 * 1024 } );
		flatAttrs = Object.fromEntries( JSON.parse( out ).map( ( k ) => [ k, true ] ) );
	} catch ( e ) {
		console.error( `[warn] per-device shape check skipped (framework DB not readable: ${ String( e.message ).split( /\r?\n/ )[ 0 ] })` );
	}

	// The steps below reach the site (the shared browser, the login, the editor): the kill switch (lib/no-site.js) stops here, after the
	// offline argument and tree checks above.
	try {
		noSite.assertMayContactSite();
	} catch ( e ) {
		fail( 1, e.message );
	}

	// Cloud sessions: the same opt-in proxy trust as scripts/parity/draft-live-walk.mjs
	// (PARITY_PROXY_SPKI + HTTPS_PROXY, PARITY_CHROMIUM). Unset (a local run), nothing changes.
	const cloudProxy = process.env.PARITY_PROXY_SPKI && process.env.HTTPS_PROXY;
	// fail() calls process.exit(), which skips the finally below; the tagged browser still dies.
	const closeOnExit = require( './lib/close-browser-on-exit' );
	const wpSession = require( './lib/wp-session' );
	// SGS_CDP_URL set (scripts/lib/wp-session.js): a tab in the run's shared, logged-in window; the cloud proxy needs its own.
	const shared = cloudProxy ? null : await wpSession.connectShared( chromium );
	shared || closeOnExit.closeBrowserOnExit();
	const browser = shared ? null : await chromium.launch( {
		// SGS_HEADED=1 runs headed (Hostinger's edge challenges a headless browser under load).
		headless: ! process.env.SGS_HEADED,
		args: [ ...closeOnExit.browserOwnerArgs(), ...( cloudProxy ? [ '--ignore-certificate-errors-spki-list=' + process.env.PARITY_PROXY_SPKI ] : [] ) ],
		...( cloudProxy ? { proxy: { server: process.env.HTTPS_PROXY } } : {} ),
		...( process.env.PARITY_CHROMIUM ? { executablePath: process.env.PARITY_CHROMIUM } : {} ),
	} );
	const context = shared ? shared.context : await browser.newContext( { ignoreHTTPSErrors: true } );
	if ( cloudProxy ) {
		// The cloud proxy drops connections when the editor opens its ~600 assets at once
		// (net::ERR_TOO_MANY_RETRIES, then every request stalls). Funnel them through Node,
		// PARITY_MAX_REQUESTS (default 4) at a time, retrying a dropped fetch.
		const { acquire, release } = limiter( Number( process.env.PARITY_MAX_REQUESTS || 4 ) );
		await context.route( '**/*', async ( route ) => {
			if ( /stats\.wp\.com|pixel\.wp\.com|gravatar\.com/.test( route.request().url() ) ) return route.abort();
			await acquire();
			try {
				for ( let attempt = 0; ; attempt++ ) {
					try {
						await route.fulfill( { response: await route.fetch( { timeout: args.editorTimeout, maxRedirects: 0 } ) } );
						break;
					} catch ( e ) {
						if ( attempt >= 3 ) {
							await route.abort().catch( () => {} );
							break;
						}
						await new Promise( ( r ) => setTimeout( r, 1500 * ( attempt + 1 ) ) );
					}
				}
			} finally {
				release();
			}
		} );
	}
	const page = shared ? shared.page : await context.newPage();
	// The editor asks the server to render every server-rendered block at once (block-renderer), and again as its
	// attributes settle. A host that refuses new database sockets past its concurrent-process limit (Hostinger:
	// mysqli 2002 "Operation not permitted" at about 40 parallel requests, so 11 sgs/business-info blocks in one
	// footer fail the save) answers "Error establishing a database connection". SGS_MAX_RENDERS (default 6) render
	// requests run at a time; the cloud proxy's funnel above already caps every request.
	const renders = limiter( Number( process.env.SGS_MAX_RENDERS || 6 ) );
	const renderUrl = /\/wp\/v2\/block-renderer\//;
	const renderRoute = async ( route ) => {
		await renders.acquire();
		try {
			await route.fulfill( { response: await route.fetch( { timeout: args.editorTimeout } ) } );
		} catch ( e ) {
			await route.abort().catch( () => {} );
		} finally {
			renders.release();
		}
	};
	if ( ! cloudProxy ) await page.route( renderUrl, renderRoute );
	try {
		try {
			await wpSession.ensureLoggedIn( page, { url, user, pwd }, args.editorTimeout );
		} catch ( e ) {
			fail( 2, `login failed: ${ e.message }` );
		}

		const templateSlug = args.templatePart || args.template;
		let editorUrl;
		if ( templateSlug ) {
			editorUrl = `${ url }/wp-admin/site-editor.php`;
		} else if ( args.create ) {
			editorUrl = `${ url }/wp-admin/post-new.php?post_type=${ encodeURIComponent( args.create ) }`;
		} else {
			editorUrl = `${ url }/wp-admin/post.php?post=${ encodeURIComponent( args.postId ) }&action=edit`;
		}
		// A load or an editor boot the site was too busy to answer in time is made once more (lib/goto-retry.mjs); nothing is saved yet.
		const { gotoRetrying } = await import( './computed-route/lib/goto-retry.mjs' );
		const openEditor = ( to, ready ) => gotoRetrying( page, to, { waitUntil: 'domcontentloaded', timeout: args.editorTimeout }, { ready, onRetry: ( e ) => console.error( `editor opened again: ${ String( e.message ).split( '\n' )[ 0 ] }` ) } );
		const editorBooted = () => waitForEditor( page, args.editorTimeout );
		try {
			await openEditor( editorUrl, templateSlug ? () => page.waitForFunction(
				() => window.wp && window.wp.blocks && window.wp.apiFetch && window.wp.blocks.getBlockTypes().length > 0,
				{ timeout: args.editorTimeout }
			) : editorBooted );
		} catch ( e ) {
			fail( 3, `editor did not load at ${ editorUrl }: ${ String( e.message ).split( '\n' )[ 0 ] }` );
		}

		// A post type whose own template is one block under lock "all" (sgs_header, sgs_footer, sgs_drawer) takes exactly
		// that root block, with its rows when it is a slotted container.
		if ( ! templateSlug ) {
			const settings = await page.evaluate( () => {
				const s = window.wp.data.select( 'core/editor' ).getEditorSettings();
				return { template: s.template || null, templateLock: s.templateLock || false };
			} );
			const lockProblems = surfaceShape.lockedTemplateProblems( tree, settings );
			if ( lockProblems.length ) fail( 4, `tree rejected:\n  ${ lockProblems.join( '\n  ' ) }` );
		}

		// Validate the whole tree before touching the post.
		const problems = await page.evaluate( ( { t, bannedMap, flat, checkSrc } ) => {
			const objectProblems = new Function( `return ${ checkSrc }` )();
			const out = [];
			const walk = ( blocks, trail ) => blocks.forEach( ( b, i ) => {
				const where = `${ trail }[${ i }] ${ b && b.name }`;
				if ( ! b || typeof b.name !== 'string' ) { out.push( `${ where }: no block name` ); return; }
				if ( bannedMap[ b.name ] ) out.push( `${ where }: banned core block, use ${ bannedMap[ b.name ] }` );
				const type = window.wp.blocks.getBlockType( b.name );
				if ( ! type ) { out.push( `${ where }: block not registered` ); return; }
				Object.entries( b.attributes || {} ).forEach( ( [ k, v ] ) => {
					// The block's own default wins over the DB flag: a default shaped
					// {desktop:...} means the setting IS per-device.
					const def = ( type.attributes[ k ] || {} ).default;
					const defIsTiered = def && typeof def === 'object' && ! Array.isArray( def ) && 'desktop' in def;
					if ( flat[ `${ b.name }|${ k }` ] && ! defIsTiered && v && typeof v === 'object' && ! Array.isArray( v ) ) {
						const keys = Object.keys( v );
						if ( keys.length && keys.every( ( x ) => [ 'desktop', 'tablet', 'mobile' ].includes( x ) ) ) {
							out.push( `${ where }: setting "${ k }" is not per-device; give it the flat value, not {${ keys.join( ',' ) }:...}` );
						}
					}
				} );
				// WordPress silently swaps a wrong-typed or off-enum value for the default.
				const typeOk = ( v, t ) => {
					if ( t === 'null' ) return v === null;
					if ( t === 'rich-text' ) return typeof v === 'string';
					if ( t === 'integer' ) return Number.isInteger( v );
					if ( t === 'number' ) return typeof v === 'number';
					if ( t === 'array' ) return Array.isArray( v );
					if ( t === 'object' ) return v !== null && typeof v === 'object' && ! Array.isArray( v );
					return typeof v === t;
				};
				Object.entries( b.attributes || {} ).forEach( ( [ k, v ] ) => {
					const def = type.attributes[ k ];
					if ( ! def ) { out.push( `${ where }: unknown setting "${ k }"` ); return; }
					const types = [].concat( def.type || [] );
					if ( types.length && ! types.some( ( t ) => typeOk( v, t ) ) ) {
						out.push( `${ where }: setting "${ k }" must be ${ types.join( ' or ' ) }, got ${ JSON.stringify( v ).slice( 0, 60 ) }` );
					}
					if ( Array.isArray( def.enum ) && ! def.enum.includes( v ) ) {
						out.push( `${ where }: setting "${ k }" must be one of ${ JSON.stringify( def.enum ) }, got ${ JSON.stringify( v ) }` );
					}
					// An object attribute that declares `properties` is checked inside (Spec 49 FR-49-34).
					if ( def.properties && v && typeof v === 'object' ) {
						out.push( ...objectProblems( v, def, `${ where }: setting`, k ) );
					}
				} );
				walk( b.innerBlocks || [], `${ where } >` );
			} );
			walk( t, '' );
			return out;
		}, { t: tree, bannedMap: banned, flat: flatAttrs, checkSrc: objectAttrCheck.objectProblems.toString() } );
		if ( problems.length ) fail( 4, `tree rejected:\n  ${ problems.join( '\n  ' ) }` );

		if ( templateSlug ) {
			const result = await buildTemplate( page, asRestReads( tree ), args.templatePart ? 'template-parts' : 'templates', templateSlug, args.dryRun );
			console.log( JSON.stringify( result ) );
			if ( ! result.ok ) process.exitCode = result.code || 6;
			return;
		}

		const built = await page.evaluate( ( { t, title, slug, status, dryRun } ) => {
			const make = ( b ) => window.wp.blocks.createBlock( b.name, b.attributes || {}, ( b.innerBlocks || [] ).map( make ) );
			const blocks = t.map( make );
			const serialised = window.wp.blocks.serialize( blocks );
			if ( dryRun ) return { serialised };
			window.wp.data.dispatch( 'core/block-editor' ).resetBlocks( blocks );
			const edits = { status };
			if ( title ) edits.title = title;
			if ( slug ) edits.slug = slug;
			window.wp.data.dispatch( 'core/editor' ).editPost( edits );
			return { serialised };
		}, { t: asRestReads( tree ), title: args.title, slug: args.slug, status: args.status, dryRun: args.dryRun } );
		if ( args.dryRun ) {
			console.log( JSON.stringify( { ok: true, dryRun: true, bytes: built.serialised.length } ) );
			return;
		}

		// The editor's save notice ("Updating failed.") hides the server's answer, so a failed REST write during the save
		// is kept and named with the error: its status and the start of its body.
		const save = async () => {
			// One pending read per failed response: the body is awaited before the lines are joined.
			const failed = [];
			const onResponse = ( res ) => {
				if ( res.status() >= 400 && /\/wp-json\/|rest_route=/.test( res.url() ) && 'GET' !== res.request().method() ) {
					failed.push( res.text().catch( () => '' ).then( ( body ) => `${ res.request().method() } ${ res.url().replace( /^https?:\/\/[^/]+/, '' ).slice( 0, 120 ) } ${ res.status() }: ${ body.replace( /\s+/g, ' ' ).slice( 0, 300 ) }` ) );
				}
			};
			page.on( 'response', onResponse );
			try {
				await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
				await page.waitForFunction(
					() => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isAutosavingPost(),
					{ timeout: args.editorTimeout }
				);
			} finally {
				page.off( 'response', onResponse );
			}
			const lines = await Promise.all( failed );
			const out = await page.evaluate( () => {
				const errs = ( window.wp.data.select( 'core/notices' ).getNotices() || [] ).filter( ( n ) => n.status === 'error' );
				const ed = window.wp.data.select( 'core/editor' );
				return { error: errs.map( ( n ) => n.content ).join( ' | ' ), id: ed.getCurrentPostId(), link: ed.getPermalink() };
			} );
			return out.error && lines.length ? { ...out, error: `${ out.error } (${ lines.join( ' ; ' ) })` } : out;
		};
		// Reload: every block must parse valid and serialise to what was saved.
		const reload = async ( id ) => {
			await openEditor( `${ url }/wp-admin/post.php?post=${ id }&action=edit`, editorBooted );
			await page.waitForTimeout( 1500 );
			return page.evaluate( () => {
				const invalid = [];
				const walk = ( bs ) => bs.forEach( ( b ) => {
					if ( b.isValid === false ) invalid.push( b.name );
					walk( b.innerBlocks || [] );
				} );
				const blocks = window.wp.data.select( 'core/block-editor' ).getBlocks();
				walk( blocks );
				return { invalid, serialised: window.wp.blocks.serialize( blocks ), names: blocks.map( ( b ) => b.name ) };
			} );
		};

		const builtNames = tree.map( ( b ) => b.name );
		const stageStart = { save: Date.now() };
		const saved = await save();
		const stages = { editorOpenMs: stageStart.save - startedAt, saveMs: Date.now() - stageStart.save };
		if ( saved.error ) fail( 5, `save error: ${ saved.error }` );
		const lost = await verifySavedPost( page, saved.id, builtNames );
		if ( lost ) fail( 5, lost );
		// --save-built <file>: what the build saved, keyed by each block's cr-ref class (the run ledger's build rows read it).
		const saveBuilt = ( savedContent ) => args.saveBuilt && fs.writeFileSync( args.saveBuilt, JSON.stringify( { id: saved.id, built: built.serialised, saved: savedContent } ) );
		// A page read on the front end, not edited (calibration): what the saved content renders is the check.
		if ( args.noReload ) {
			saveBuilt( built.serialised );
			console.log( JSON.stringify( { ok: true, id: saved.id, link: saved.link, invalid: [], stages } ) );
			return;
		}
		let expected = built.serialised;
		stageStart.reload = Date.now();
		let check = await reload( saved.id );
		stages.reloadMs = Date.now() - stageStart.reload;
		const foreign = topLevelMismatch( builtNames, check.names );
		if ( foreign ) fail( 6, `the reloaded editor does not show the build: ${ foreign }` );
		// A block's editor may tidy its own attributes when it first mounts (drop an
		// empty object, add an item key). Save that once and reload again: content
		// that settles is fine; content that keeps changing is a real fault.
		let normalised = false;
		if ( ! check.invalid.length && check.serialised.trim() !== expected.trim() ) {
			const first = check.serialised;
			stageStart.settle = Date.now();
			const resaved = await save();
			if ( resaved.error ) fail( 5, `save error on the settling save: ${ resaved.error }` );
			const lostAgain = await verifySavedPost( page, saved.id, builtNames );
			if ( lostAgain ) fail( 5, lostAgain );
			normalised = true;
			expected = first;
			check = await reload( saved.id );
			stages.settleMs = Date.now() - stageStart.settle;
		}
		saveBuilt( check.serialised );
		const changed = check.serialised.trim() !== expected.trim();
		const result = { ok: ! check.invalid.length && ! changed, id: saved.id, link: saved.link, invalid: check.invalid, normalisedOnFirstLoad: normalised, changedOnReload: changed, stages };
		if ( changed || normalised ) {
			const out = path.join( require( 'os' ).tmpdir(), `wp-build-page-${ saved.id }-diff.json` );
			fs.writeFileSync( out, JSON.stringify( { built: built.serialised, firstLoad: expected, lastLoad: check.serialised } ) );
			result.diffFile = out;
		}
		console.log( JSON.stringify( result ) );
		if ( ! result.ok ) process.exitCode = 6;
	} finally {
		if ( ! cloudProxy ) await page.unroute( renderUrl, renderRoute ).catch( () => {} );
		await ( shared ? shared.close() : browser.close() );
	}
}

// A counting semaphore: acquire() resolves once fewer than max holders are active; release() hands the slot to the
// next waiter.
function limiter( max ) {
	let active = 0;
	const waiting = [];
	const acquire = () => new Promise( ( resolve ) => {
		if ( active < max ) {
			active++;
			resolve();
		} else {
			waiting.push( resolve );
		}
	} );
	const release = () => {
		const next = waiting.shift();
		if ( next ) next(); else active--;
	};
	return { acquire, release };
}

if ( require.main === module ) {
	main().catch( ( e ) => fail( 1, e.stack || e.message ) );
}

module.exports = { buildTemplate, topLevelMismatch, verifySavedPost };
