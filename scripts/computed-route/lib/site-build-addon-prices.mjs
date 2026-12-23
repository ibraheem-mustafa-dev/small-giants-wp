// The add-on prices of a client's choice flows (Spec 43 FR-43-17, FR-43-18; Spec 48 FR-48-6): a cloned question names a group of the
// site's add-on price list (`priceGroup`) and holds no price itself, so the group must be in that list for an option to show a
// price and for the total to count it. The groups are the ones the flow's proposal recorded from the draft
// (`choiceFlow.prices`, lib/choice-flow-options.mjs); this step writes them to the site's `sgs_addon_price_list` through the plugin's own
// normaliser and reads them back. It runs when a site run builds a flow post, in a whole site build and alone
// (`site-build.mjs --addon-prices`). A flow owns the groups named `<flow slug>-<number>`: they are replaced by the draft's, a group the
// draft no longer has is removed, and every other group stays as it is. A protected site is refused by the runner
// (lib/site-contact.mjs): the pipeline prices a clone, never a site that sells.
//
// The words of the bag's line under each item (Spec 43 FR-43-17: the lead words, the separators, the short attribute names, the size bands)
// and each option's short cart word are the client's own, kept in `sites/<client>/woo-seed/addon-prices.json`, the file
// `wp sgs addon-prices seed` reads. This step writes them through the same two normalisers as that command, but never replaces the list or
// the wording whole: a flow's groups and the toast's words are already on the site. A wording key the site holds with words of its own is
// left and noted.
import fs from 'node:fs';
import path from 'node:path';
import { surfaceKey } from './manifest-build.mjs';

const FLOW = 'sgs_choice_flow';
const OPTION = 'sgs_addon_price_list';
const WORDS_OPTION = 'sgs_cart_line_summary';
const WORDS_FILE = [ 'woo-seed', 'addon-prices.json' ];

// The groups each flow row's proposal holds: [{ slug, groups }], a flow whose proposal was not made yet left out with a note.
export function draftGroups( { repo, client, rows } ) {
	const notes = [];
	const flows = rows.filter( ( r ) => FLOW === r.postType ).flatMap( ( r ) => {
		const file = path.join( repo, 'sites', client, 'build', 'skeleton', `${ surfaceKey( r ) }.proposal.json` );
		const read = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).choiceFlow?.prices : null;
		! read && notes.push( `flow "${ r.slug }": its proposal records no add-on prices yet (propose the flow first), so its groups are left as they are` );
		return read ? [ { slug: r.slug, groups: read } ] : [];
	} );
	return { flows, notes };
}

const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

// The client's own wording and short cart words: { summary, shorts: Map( option label => short ) }. A label the file shortens two ways
// is left long.
export function clientWords( { repo, client } ) {
	const file = path.join( repo, 'sites', client, ...WORDS_FILE );
	const data = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : {};
	const found = new Map();
	for ( const o of ( data.groups || [] ).flatMap( ( g ) => g.options || [] ).filter( ( x ) => squash( x.short ) ) ) {
		const label = squash( o.label );
		found.set( label, found.has( label ) && found.get( label ) !== o.short ? null : o.short );
	}
	return { summary: data.summary || null, shorts: new Map( [ ...found ].filter( ( [ , short ] ) => short ) ) };
}

const price = ( v ) => Number( v ).toFixed( 2 );
const same = ( a, b ) => !! a && a.label === b.label && a.options.length === b.options.length && b.options.every( ( o, i ) => a.options[ i ].key === o.key && a.options[ i ].label === o.label && price( a.options[ i ].price ) === price( o.price ) );

// The list the site should hold: { list (null when it already does), say [text] }. A group kept by name keeps its place and each
// option's short cart wording, which no draft has.
export function planPrices( flows, now, shorts = new Map() ) {
	const say = [];
	const owner = ( key ) => flows.find( ( f ) => key.startsWith( `${ f.slug }-` ) && /^\d+$/.test( key.slice( f.slug.length + 1 ) ) );
	const wanted = new Map( flows.flatMap( ( f ) => f.groups.map( ( g ) => [ g.key, g ] ) ) );
	const text = ( g ) => g.options.map( ( o ) => `${ o.label } ${ price( o.price ) }` ).join( ', ' );
	const list = now.flatMap( ( g ) => {
		const to = wanted.get( g.key );
		wanted.delete( g.key );
		if ( ! to && ! owner( g.key ) ) {
			return [ g ];
		}
		if ( ! to ) {
			say.push( `group "${ g.key }" removed: the draft has no such priced question` );
			return [];
		}
		if ( same( g, to ) ) {
			return [ g ];
		}
		say.push( `group "${ g.key }" (${ to.label }) changed: ${ text( g ) } -> ${ text( to ) }` );
		return [ { ...to, options: to.options.map( ( o ) => ( { ...o, short: g.options.find( ( x ) => x.key === o.key )?.short ?? '' } ) ) } ];
	} );
	for ( const g of wanted.values() ) {
		say.push( `group "${ g.key }" (${ g.label }) added: ${ text( g ) }` );
		list.push( g );
	}
	// A flow's options take the client's short cart words; a word the site already holds stays.
	const shortened = list.map( ( g ) => {
		if ( ! owner( g.key ) ) {
			return g;
		}
		const options = g.options.map( ( o ) => {
			const short = shorts.get( squash( o.label ) );
			if ( ! short || o.short ) {
				return o;
			}
			say.push( `group "${ g.key }": "${ o.label }" reads "${ short }" in the bag line` );
			return { ...o, short };
		} );
		return { ...g, options };
	} );
	return { list: say.length ? shortened : null, say };
}

// Whether a wording value says nothing: absent, blank, or an empty set.
const none = ( v ) => null == v || '' === v || ( 'object' === typeof v && Object.values( v ).every( none ) );
const equal = ( a, b ) => ( none( a ) && none( b ) ) || JSON.stringify( a ) === JSON.stringify( b );

// The wording the site should take: { set: { key: value }, left: [ say ] }. `now`: what the site stores; `defaults`: the plugin's own.
export function planWords( summary, now = {}, defaults = {} ) {
	const out = { set: {}, left: [] };
	for ( const [ key, value ] of Object.entries( summary || {} ) ) {
		if ( equal( now?.[ key ], value ) ) {
			continue;
		}
		if ( none( now?.[ key ] ) || equal( now[ key ], defaults[ key ] ) ) {
			out.set[ key ] = value;
		} else {
			out.left.push( `the bag line wording "${ key }" is ${ JSON.stringify( now[ key ] ) } on the site, the client's file says ${ JSON.stringify( value ) }; it is left` );
		}
	}
	return out;
}

const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );
export const wordsStatePhp = () => `if ( ! function_exists( '\\SGS\\Blocks\\sgs_cart_line_summary_wording_normalise' ) ) {
	echo 'null';
	return;
}
echo wp_json_encode( array( 'now' => (object) get_option( '${ WORDS_OPTION }', array() ), 'defaults' => \\SGS\\Blocks\\sgs_cart_line_summary_wording_normalise( array() ) ) );`;
export const wordsApplyPhp = ( set ) => `update_option( '${ WORDS_OPTION }', \\SGS\\Blocks\\sgs_cart_line_summary_wording_normalise( array_merge( (array) get_option( '${ WORDS_OPTION }', array() ), json_decode( base64_decode( '${ b64( set ) }' ), true ) ) ), false );
${ wordsStatePhp() }`;

export const pricesStatePhp = () => `echo wp_json_encode( array_values( (array) get_option( '${ OPTION }', array() ) ) );`;
export const pricesApplyPhp = ( list ) => `if ( ! function_exists( '\\SGS\\Blocks\\sgs_addon_price_list_normalise' ) ) {
	echo 'null';
	return;
}
update_option( '${ OPTION }', \\SGS\\Blocks\\sgs_addon_price_list_normalise( json_decode( base64_decode( '${ Buffer.from( JSON.stringify( list ) ).toString( 'base64' ) }' ), true ) ) );
${ pricesStatePhp() }`;

// The reply is the last line: WordPress may print notices before it.
const reply = ( text ) => JSON.parse( String( text ).trim().split( /\r?\n/ ).pop() );

// Writes the client's bag line wording. Returns the exit code.
function runWords( { summary, runPhp, apply, log, error } ) {
	const state = reply( runPhp( wordsStatePhp() ) );
	if ( ! state ) {
		error( 'FAILED: the site\'s sgs-blocks plugin has no bag line wording' );
		return 1;
	}
	const plan = planWords( summary, state.now, state.defaults );
	plan.left.forEach( ( l ) => log( `note: ${ l }` ) );
	const keys = Object.keys( plan.set );
	if ( ! keys.length ) {
		return 0;
	}
	log( `bag line wording: ${ keys.map( ( k ) => `${ k } = ${ JSON.stringify( plan.set[ k ] ) }` ).join( ', ' ) }` );
	if ( ! apply ) {
		log( `${ keys.length } wording key(s) to write (dry run: re-run with --apply)` );
		return 0;
	}
	const back = reply( runPhp( wordsApplyPhp( plan.set ) ) );
	const missing = Object.keys( planWords( plan.set, back?.now, state.defaults ).set );
	if ( missing.length ) {
		error( `FAILED: the bag line wording ${ missing.join( ', ' ) } is not what was written` );
		return 1;
	}
	log( `  done: ${ keys.length } wording key(s) written` );
	return 0;
}

// Runs the step for `rows` (the page map's, or one flow's row): prints the plan and, with `apply`, writes it and reads it back. Returns
// the exit code (0 done or nothing to do, 1 the list or the wording read back otherwise).
export function runAddonPrices( { repo, client, rows, runPhp, apply, log = console.log, error = console.error } ) {
	const { flows, notes } = draftGroups( { repo, client, rows } );
	notes.forEach( ( n ) => log( `note: ${ n }` ) );
	const { summary, shorts } = clientWords( { repo, client } );
	const worded = summary ? runWords( { summary, runPhp, apply, log, error } ) : 0;
	const plan = flows.length ? planPrices( flows, reply( runPhp( pricesStatePhp() ) ), shorts ) : { list: null, say: [] };
	if ( ! plan.list ) {
		log( 'add-on prices: nothing to do' );
		return worded;
	}
	log( 'add-on prices:' );
	plan.say.forEach( ( s ) => log( `  ${ s }` ) );
	if ( ! apply ) {
		log( `${ plan.say.length } price list change(s) to write (dry run: re-run with --apply)` );
		return worded;
	}
	const back = reply( runPhp( pricesApplyPhp( plan.list ) ) );
	const left = back ? planPrices( flows, back, shorts ).say : [ 'the site\'s sgs-blocks plugin has no add-on price list' ];
	if ( left.length ) {
		error( `FAILED: the add-on price list is not what was written: ${ left.join( '; ' ) }` );
		return 1;
	}
	log( `  done: ${ plan.say.length } price list change(s) written` );
	return worded;
}
