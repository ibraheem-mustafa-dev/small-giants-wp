// The site build's writer (Spec 48 FR-48-55): runs one phase of a plan (lib/site-build-plan.mjs) against a site.
// Every post is built through scripts/wp-build-page.js (the editor serialises each block); every other write is a
// WP-CLI call: `wp option update` (the hash each template copy was built from, beside part 4's options), `wp post update` and `wp post meta update` (the row key and tree hash the next run compares, and a mega
// panel's section page), `wp menu`
// and `wp menu item` (part 3; a new menu is marked with its page-map name, and no item is ever deleted), `wp option update` (part 4), `wp rewrite` (part 5) and `wp sgs <area> set-active`
// (part 7, through Sgs_Active_Layout::set_active, never a raw option write); a site option the draft sets (the route
// fade, lib/site-build-options.mjs) is one `wp option update <name> <json> --format=json` of the stored array with the draft's keys over it.
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { readTargets, secretsOf, secretsPath } from './site-targets.mjs';
import { NAV_CURRENT_META, CONTENT_META, FIELDS_META, MENU_META, ROW_META, SECTION_META, TEMPLATE_CONTENT_OPTION, TEMPLATE_OPTION, TREE_META } from './site-build-state.mjs';

// How long each editor load and save may take: twice wp-build-page.js's 60 s default, since a shared host can stall an
// admin page past it; a run stopped by a stall resumes from the posts already made.
const EDITOR_TIMEOUT = 120000;

// A build runner over wp-build-page.js for one site's secrets file (lib/site-targets.mjs::secretsOf names the file and key from the
// site's entry in `targets`, default repo's; secretsPath places it under SGS_SECRETS_ROOT, else `repo`): ({ create, title, slug } | { postId }, tree) -> id.
export function wpBuildPage( repo, site, targets = readTargets( { repo } ) ) {
	const { envFile, envKey } = secretsOf( site, targets );
	return ( target, tree ) => {
		const file = path.join( os.tmpdir(), `site-build-${ process.pid }-${ Date.now() }.tree.json` );
		fs.writeFileSync( file, JSON.stringify( tree ) );
		const args = [ path.join( repo, 'scripts', 'wp-build-page.js' ), '--env-file', secretsPath( envFile, repo ), '--env-key', envKey, '--tree', file,
			...( target.template ? [ '--template', target.template ] : target.templatePart ? [ '--template-part', target.templatePart ] : target.postId ? [ '--post-id', String( target.postId ) ] : [ '--create', target.create, '--title', target.title, '--slug', target.slug ] ), '--status', 'publish', '--editor-timeout', String( EDITOR_TIMEOUT ) ];
		let out = '';
		try {
			out = execFileSync( process.execPath, args, { encoding: 'utf8', timeout: 600000, stdio: [ 'ignore', 'pipe', 'pipe' ] } );
		} catch ( e ) {
			const err = new Error( `wp-build-page.js failed (exit ${ e.status }): ${ String( e.stderr || '' ).trim().slice( -600 ) || String( e.stdout || '' ).trim().slice( -600 ) }` );
			err.id = lastJson( e.stdout )?.id || null;
			throw err;
		} finally {
			fs.rmSync( file, { force: true } );
		}
		const result = lastJson( out );
		// A template or template part save answers with its `<theme>//<slug>` id, not a post id.
		if ( ( target.template || target.templatePart ) && result?.ok ) {
			return result.id;
		}
		if ( ! result?.ok || ! Number.isInteger( result.id ) ) {
			const err = new Error( `wp-build-page.js printed no saved post: ${ out.trim().slice( -400 ) }` );
			err.id = result?.id || null;
			throw err;
		}
		return result.id;
	};
}

// The PHP recording a template copy the way the site build does after its own build (FR-48-56): the hash of the tree it
// was built from (when `hash` is given) and the hash of the content the site saved, so the next site build sees the copy
// as its own and a later difference as a person's edit. The site run records each copy it builds through this.
export function templateRecordPhp( slug, hash = null ) {
	// A template slug may hold an underscore (WooCommerce's taxonomy-product_attribute); nothing that can leave the PHP string.
	if ( ! /^[a-z0-9_-]+$/.test( slug ) || ( null !== hash && ! /^[a-f0-9]{64}$/.test( hash ) ) ) {
		throw new Error( `template slug "${ slug }" or hash "${ hash }" is not plain` );
	}
	return `<?php
$t = get_block_template( get_stylesheet() . '//${ slug }', 'wp_template' );
${ null === hash ? '' : `$h = (array) get_option( '${ TEMPLATE_OPTION }', array() );
$h['${ slug }'] = '${ hash }';
update_option( '${ TEMPLATE_OPTION }', $h );
` }$o = (array) get_option( '${ TEMPLATE_CONTENT_OPTION }', array() );
if ( $t ) {
	$o['${ slug }'] = hash( 'sha256', (string) $t->content );
	update_option( '${ TEMPLATE_CONTENT_OPTION }', $o );
}
`;
}

// The PHP dropping a template's saved-content marker once its saved copy is deleted.
export function templateForgetPhp( slug ) {
	if ( ! /^[a-z0-9_-]+$/.test( slug ) ) {
		throw new Error( `template slug "${ slug }" is not plain` );
	}
	return `<?php
$o = (array) get_option( '${ TEMPLATE_CONTENT_OPTION }', array() );
unset( $o['${ slug }'] );
update_option( '${ TEMPLATE_CONTENT_OPTION }', $o );
`;
}

// The PHP storing a post's content marker: the hash of the content as the site holds it now, read back on the site so
// both sides hash the same text. The site build writes it after each save and the site run after each post it builds, applies or
// writes a shop look into.
export function contentMarkPhp( id ) {
	if ( ! Number.isInteger( id ) || id <= 0 ) {
		throw new Error( `post id "${ id }" is not a post id` );
	}
	return `<?php
update_post_meta( ${ id }, '${ CONTENT_META }', hash( 'sha256', get_post_field( 'post_content', ${ id }, 'raw' ) ) );
`;
}

// The PHP printing `marked` when the post's stored content marker equals the hash of the content the site holds now (no person has
// edited it since the clone last marked it), else `unmarked` (no marker, or a content that differs: a hand edit, or a post the clone
// never built). It hashes the same text `contentMarkPhp` does.
export function contentMarkedPhp( id ) {
	if ( ! Number.isInteger( id ) || id <= 0 ) {
		throw new Error( `post id "${ id }" is not a post id` );
	}
	return `<?php
$m = (string) get_post_meta( ${ id }, '${ CONTENT_META }', true );
echo ( '' !== $m && hash_equals( $m, hash( 'sha256', get_post_field( 'post_content', ${ id }, 'raw' ) ) ) ) ? 'marked' : 'unmarked';
`;
}

// Whether `postId`'s content still matches its stored marker, read through `runPhp` before a stage patches the post: true only when the
// site's last printed line is `marked`. A surface with no post id, an `unmarked` reply and a read that fails (reported through `note`,
// never thrown) are all false, so a stage that cannot tell leaves the post unmarked and the next site build stops on it.
export function contentMarked( { postId, runPhp, note } ) {
	if ( ! Number.isInteger( postId ) ) {
		return false;
	}
	try {
		return 'marked' === String( runPhp( contentMarkedPhp( postId ) ) ).trim().split( /\r?\n/ ).pop().trim();
	} catch ( e ) {
		note && note( `the content marker of post ${ postId } could not be read (${ e.message }); it is left as it is` );
		return false;
	}
}

// Tries a marker write three times, as `applyPhase`'s bookkeeping writes are (a dropped connection must not leave a built post unmarked).
// With `note` a marker that still fails is reported through it and the run goes on: the marker is bookkeeping, and a post without a
// current one only makes the next site build stop or rebuild it, so it never fails the stage that built the post. Without `note` it throws.
function tried( write, note, what ) {
	let last;
	for ( let i = 0; i < 3; i++ ) {
		try {
			return write();
		} catch ( e ) {
			last = e;
		}
	}
	if ( ! note ) {
		throw last;
	}
	note( `the ${ what } marker was not written (${ last.message }); the next site build may stop on this post or rebuild it` );
}

// The site run's build of one post: `build` runs first (it throws on a failed build, so a failed build writes no marker),
// then the post's content marker is stored through `runPhp` (lib/calibration-refs.mjs::wpEvalRunner) so the next site
// build sees the clone's own build as its own and not as a person's edit. A surface with no post id (a template copy,
// recorded by templateRecordPhp) is built and left unmarked. Returns what `build` returned.
export async function buildThenMarkPost( { build, postId, runPhp, note } ) {
	const said = await build();
	markPost( { postId, runPhp, note } );
	return said;
}

// Stores the content marker of `postId` over the content the site holds now (a surface with no post id writes none). The site run
// calls it again after the applier, which patches the same post's content once the build has marked it.
export function markPost( { postId, runPhp, note } ) {
	Number.isInteger( postId ) && tried( () => runPhp( contentMarkPhp( postId ) ), note, 'content' );
}

// The PHP recording the hash of the tree a post was built from (what the site build's `build` and `create` actions record), so a
// later site build reads the clone's own build as built from the tree file the run kept (lib/site-run-solve-tree.mjs) and does
// not rebuild the post from that file or from the placeholder on a hash it never recorded.
export function treeMarkPhp( id, hash ) {
	if ( ! Number.isInteger( id ) || id <= 0 ) {
		throw new Error( `post id "${ id }" is not a post id` );
	}
	if ( ! /^[0-9a-f]{64}$/.test( String( hash ) ) ) {
		throw new Error( `tree hash "${ hash }" is not a sha256 hex digest` );
	}
	return `<?php
update_post_meta( ${ id }, '${ TREE_META }', '${ hash }' );
`;
}

// Stores the tree hash of `postId` through `runPhp` (a surface with no post id, a template copy, records its own hash), as `markPost` does.
export function markTree( { postId, hash, runPhp, note } ) {
	Number.isInteger( postId ) && tried( () => runPhp( treeMarkPhp( postId, hash ) ), note, 'built-tree' );
}

// The meta key that marks an order the site run made only to show the order confirmation (FR-48-56).
export const TEST_ORDER_META = '_sgs_site_run_test_order';

// The PHP making one order with the site's first published product, so the order confirmation template has an order to
// show: status `pending`, which sends no customer or admin email (WooCommerce mails on the move to processing, on-hold
// or completed), marked with `meta` (TEST_ORDER_META, or calibration's own key, so neither deletes the other's order).
// The order is delivered, as an order a shopper places is, so the words for a delivered order show. A guest's order is dated a day ahead:
// WooCommerce shows a guest order without asking for its email only for ten minutes after its date, and a run reads the page up to hours
// after making the order, when the page would hold the email form in place of every block for the order's viewer.
// With `customer` (a login) the order is that user's own, as the account block's latest-order card needs
// (a test order for a signed-in user); without it the order is a guest's. Prints { id, url } (the order-received address with its
// key), or { error } when the site has no WooCommerce, no product or no such user.
export function testOrderPhp( { customer = null, meta = TEST_ORDER_META } = {} ) {
	const login = null === customer ? null : `'${ String( customer ).replace( /\\/g, '\\\\' ).replace( /'/g, "\\'" ) }'`;
	return `<?php
if ( ! function_exists( 'wc_create_order' ) ) { echo wp_json_encode( array( 'error' => 'WooCommerce is not active' ) ); return; }
$p = wc_get_products( array( 'status' => 'publish', 'limit' => 1, 'orderby' => 'ID', 'order' => 'ASC' ) );
if ( ! $p ) { echo wp_json_encode( array( 'error' => 'the site has no published product' ) ); return; }
${ null === login ? '' : `$u = get_user_by( 'login', ${ login } );
if ( ! $u ) { echo wp_json_encode( array( 'error' => 'no user with the login the order is for' ) ); return; }
` }$o = wc_create_order( array( 'status' => 'pending' ) );
${ null === login ? '' : `$o->set_customer_id( $u->ID );
` }$o->add_product( $p[0], 1 );
$o->set_billing_first_name( 'Test' );
$o->set_billing_last_name( 'Order' );
$o->set_billing_email( 'test-order@example.invalid' );
$s = new WC_Order_Item_Shipping();
$s->set_method_title( 'Delivery' );
$s->set_method_id( 'flat_rate' );
$o->add_item( $s );
${ null === login ? `$o->set_date_created( time() + DAY_IN_SECONDS );
` : '' }$o->calculate_totals();
$o->update_meta_data( '${ meta }', '1' );
$o->save();
echo wp_json_encode( array( 'id' => $o->get_id(), 'url' => $o->get_checkout_order_received_url() ) );
`;
}

// The PHP deleting every order marked with `meta` (the site run's TEST_ORDER_META by default); prints how many.
export function deleteTestOrdersPhp( { meta = TEST_ORDER_META } = {} ) {
	return `<?php
$n = 0;
if ( function_exists( 'wc_get_orders' ) ) {
	foreach ( wc_get_orders( array( 'limit' => -1, 'status' => 'any', 'meta_key' => '${ meta }', 'meta_value' => '1' ) ) as $o ) { $o->delete( true ); $n++; }
}
echo wp_json_encode( array( 'deleted' => $n ) );
`;
}

function lastJson( text ) {
	const line = String( text || '' ).trim().split( /\r?\n/ ).reverse().find( ( l ) => l.startsWith( '{' ) );
	try {
		return line ? JSON.parse( line ) : null;
	} catch {
		return null;
	}
}

// Runs the plan's actions of one phase in order. `wp(args)` runs WP-CLI and returns its stdout; `build(target, tree)`
// returns the saved post id; `onId(key, id)` records a row's new id (the caller writes the page map at once, so a
// failure later keeps every post made before it). `refs` maps the refs of posts, menus and items made so far.
export function applyPhase( actions, phase, { wp, build, onId, log = () => {}, refs = {} } ) {
	const val = ( v ) => {
		if ( v && 'object' === typeof v && v.ref ) {
			if ( ! refs[ v.ref ] ) {
				throw new Error( `${ v.ref } was not made before the step that needs it` );
			}
			return refs[ v.ref ];
		}
		return v;
	};
	const porcelain = ( out ) => {
		const id = parseInt( String( out ).trim().split( /\s+/ ).pop(), 10 );
		if ( ! Number.isInteger( id ) || id <= 0 ) {
			throw new Error( `expected an id, WP-CLI printed: ${ String( out ).trim().slice( 0, 200 ) }` );
		}
		return id;
	};
	// The title, slug and parent the site build saved, with what it asked for (`asked`), so a later run tells its own value from a person's
	// change, and a field WordPress saved differently (a slug made unique: 'about-2'; a title it filtered: '&amp;') whose request has not
	// changed is settled instead of planned again on every run. `saved` and `asked` hold the post_title, post_name and post_parent values.
	const recordFields = ( id, saved, asked ) => {
		const plain = ( fields ) => Object.fromEntries( Object.entries( fields ).map( ( [ k, v ] ) => [ k, 'post_parent' === k ? Number( val( v ) ) || 0 : String( val( v ) ) ] ) );
		return again( () => wp( [ 'post', 'meta', 'update', String( id ), FIELDS_META, JSON.stringify( { ...plain( saved ), asked: plain( asked ) } ) ] ) );
	};
	const saved = ( id ) => again( () => {
		const out = String( wp( [ 'post', 'get', String( id ), '--fields=post_title,post_name,post_parent', '--format=json' ] ) );
		const got = JSON.parse( out.slice( Math.max( 0, out.indexOf( '{' ) ) ) );
		if ( ! [ 'post_title', 'post_name', 'post_parent' ].every( ( k ) => k in got ) ) {
			throw new Error( `post ${ id } was read back without its title, slug and parent: ${ out.trim().slice( 0, 200 ) }` );
		}
		return { post_title: got.post_title, post_name: got.post_name, post_parent: got.post_parent };
	} );
	// WordPress ignores an empty page_template, so clearing one sends `default` (get_page_template_slug reads it as '').
	const fieldArgs = ( fields ) => Object.entries( fields ).map( ( [ k, v ] ) => `--${ k }=${ 'page_template' === k && '' === v ? 'default' : val( v ) }` );
	// A bookkeeping write after a save is tried three times: a dropped connection must not leave a saved post unrecorded.
	const again = ( fn ) => {
		let last;
		for ( let i = 0; i < 3; i++ ) {
			try {
				return fn();
			} catch ( e ) {
				last = e;
			}
		}
		throw last;
	};
	const mark = ( id, key ) => again( () => wp( [ 'post', 'meta', 'update', String( id ), ROW_META, key ] ) );
	// The hash of what a save produced, read and written on the site so the two sides hash the same text (a later difference is a person's edit).
	const markContent = ( id ) => again( () => wp( [ 'eval-file', '-' ], contentMarkPhp( id ) ) );
	const markTemplateContent = ( slug ) => {
		const php = templateRecordPhp( slug );
		again( () => wp( [ 'eval-file', '-' ], php ) );
	};
	let done = 0;
	for ( const a of actions.filter( ( x ) => x.phase === phase ) ) {
		log( `  ${ a.say }` );
		if ( 'adopt' === a.type ) {
			refs[ `post:${ a.key }` ] = a.id;
			// The mark first: a failed mark leaves the page map empty and the next run plans the adoption again.
			if ( a.mark ) {
				mark( a.id, a.key );
			}
			onId( a.key, a.id );
		} else if ( 'create' === a.type ) {
			let id;
			try {
				id = build( { create: a.postType, title: a.title, slug: a.slug }, a.tree );
			} catch ( e ) {
				if ( e.id ) {
					onId( a.key, e.id );
				}
				throw e;
			}
			refs[ `post:${ a.key }` ] = id;
			onId( a.key, id );
			try {
				mark( id, a.key );
			} catch ( e ) {
				throw new Error( `post ${ id } was saved but not marked (${ e.message }); its id is in the page map, and the next run marks it, or mark it with "wp post meta update ${ id } ${ ROW_META } ${ a.key }"` );
			}
			again( () => wp( [ 'post', 'meta', 'update', String( id ), TREE_META, a.hash ] ) );
			markContent( id );
			if ( Object.keys( a.fields ).length ) {
				wp( [ 'post', 'update', String( id ), ...fieldArgs( a.fields ) ] );
			}
			recordFields( id, saved( id ), { post_title: a.title, post_name: a.slug, post_parent: a.fields.post_parent ?? 0 } );
		} else if ( 'build' === a.type ) {
			try {
				build( { postId: a.id }, a.tree );
			} catch ( e ) {
				// A save may have landed before the failure: the stored content hash no longer describes it, so it is cleared.
				try {
					wp( [ 'post', 'meta', 'delete', String( a.id ), CONTENT_META ] );
				} catch {
					// The original failure is the one to report.
				}
				throw e;
			}
			again( () => wp( [ 'post', 'meta', 'update', String( a.id ), TREE_META, a.hash ] ) );
			markContent( a.id );
		} else if ( 'template' === a.type ) {
			// The hash is recorded before the build and put back when the build fails, so a build that stops after its save is never "unrecorded".
			const record = ( hashes ) => again( () => wp( [ 'option', 'update', TEMPLATE_OPTION, JSON.stringify( hashes ), '--format=json' ] ) );
			record( a.hashes );
			try {
				( a.parts || [] ).forEach( ( p ) => build( { templatePart: p.slug }, p.tree ) );
				build( { template: a.template }, a.tree );
			} catch ( e ) {
				try {
					record( a.previous || {} );
				} catch {
					// The original failure is the one to report.
				}
				throw e;
			}
			markTemplateContent( a.template );
		} else if ( 'template-remove' === a.type ) {
			// Only the saved wp_template post goes (the theme or plugin file stands); its recorded hash and content marker go with it.
			if ( ! Number.isInteger( a.id ) || a.id < 1 ) {
				throw new Error( `the saved ${ a.template } template has no post id in the site's state` );
			}
			again( () => wp( [ 'post', 'delete', String( a.id ), '--force' ] ) );
			again( () => wp( [ 'option', 'update', TEMPLATE_OPTION, JSON.stringify( a.hashes ), '--format=json' ] ) );
			again( () => wp( [ 'eval-file', '-' ], templateForgetPhp( a.template ) ) );
		} else if ( 'section' === a.type ) {
			wp( [ 'post', 'meta', 'update', String( val( a.id ) ), SECTION_META, String( val( a.page ) ) ] );
		} else if ( 'nav-current' === a.type ) {
			wp( [ 'post', 'meta', 'update', String( val( a.id ) ), NAV_CURRENT_META, String( a.value ) ] );
		} else if ( 'update' === a.type ) {
			wp( [ 'post', 'update', String( a.id ), ...fieldArgs( a.fields ) ] );
			// What the update changed is read back; the fields it left alone keep the record the planner carried.
			if ( a.record ) {
				const { asked = {}, ...kept } = a.record;
				const own = Object.entries( a.fields ).filter( ( [ k ] ) => k in kept );
				recordFields( a.id, { ...kept, ...Object.fromEntries( Object.entries( saved( a.id ) ).filter( ( [ k ] ) => k in a.fields ) ) }, { ...asked, ...Object.fromEntries( own ) } );
			}
		} else if ( 'menu' === a.type ) {
			refs[ `menu:${ a.name }` ] = porcelain( wp( [ 'menu', 'create', a.name, '--porcelain' ] ) );
			wp( [ 'term', 'meta', 'update', String( refs[ `menu:${ a.name }` ] ), MENU_META, a.name ] );
		} else if ( 'item-add' === a.type ) {
			const parent = val( a.parent );
			const tail = [ `--position=${ a.position }`, ...( parent ? [ `--parent-id=${ parent }` ] : [] ), ...( a.description ? [ `--description=${ a.description }` ] : [] ), '--porcelain' ];
			refs[ a.key ] = porcelain( 'post' === a.kind
				? wp( [ 'menu', 'item', 'add-post', String( val( a.menu ) ), String( val( a.object ) ), ...( a.title ? [ `--title=${ a.title }` ] : [] ), ...tail ] )
				: wp( [ 'menu', 'item', 'add-custom', String( val( a.menu ) ), a.title, a.url || '#', ...tail ] ) );
		} else if ( 'item-delete' === a.type ) {
			wp( [ 'menu', 'item', 'delete', String( a.id ) ] );
		} else if ( 'item-update' === a.type ) {
			wp( [ 'menu', 'item', 'update', String( a.id ), `--position=${ a.position }`, `--parent-id=${ val( a.parent ) || 0 }`, ...( a.title ? [ `--title=${ a.title }` ] : [] ), ...( a.url ? [ `--link=${ a.url }` ] : [] ), ...( undefined !== a.description ? [ `--description=${ a.description }` ] : [] ) ] );
		} else if ( 'location' === a.type ) {
			wp( [ 'menu', 'location', 'assign', String( val( a.menu ) ), a.location ] );
		} else if ( 'option' === a.type ) {
			wp( [ 'option', 'update', a.name, String( val( a.value ) ) ] );
		} else if ( 'site-option' === a.type ) {
			wp( [ 'option', 'update', a.name, JSON.stringify( a.value ), '--format=json' ] );
		} else if ( 'permalinks' === a.type ) {
			wp( [ 'rewrite', 'structure', a.value, '--hard' ] );
			wp( [ 'rewrite', 'flush', '--hard' ] );
		} else if ( 'pointer' === a.type ) {
			wp( [ 'sgs', a.area, 'set-active', String( val( a.id ) ) ] );
		} else {
			throw new Error( `unknown action ${ a.type }` );
		}
		done++;
	}
	return done;
}
