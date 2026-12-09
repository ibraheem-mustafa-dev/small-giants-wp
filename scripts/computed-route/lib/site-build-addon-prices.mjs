// The add-on prices of a client's choice flows (Spec 43 FR-43-17, FR-43-18; Spec 48 FR-48-6): a cloned question names a group of the
// site's add-on price list (`priceGroup`) and holds no price itself, so the group must be in that list for an option to show a
// price and for the total to count it. The groups are the ones the flow's proposal recorded from the draft
// (`choiceFlow.prices`, lib/choice-flow-options.mjs); this step writes them to the site's `sgs_addon_price_list` through the plugin's own
// normaliser and reads them back. It runs when a site run builds a flow post, in a whole site build and alone
// (`site-build.mjs --addon-prices`). A flow owns the groups named `<flow slug>-<number>`: they are replaced by the draft's, a group the
// draft no longer has is removed, and every other group stays as it is. A protected site is refused by the runner
// (lib/site-contact.mjs): the pipeline prices a clone, never a site that sells.
import fs from 'node:fs';
import path from 'node:path';
import { surfaceKey } from './manifest-build.mjs';

const FLOW = 'sgs_choice_flow';
const OPTION = 'sgs_addon_price_list';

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

const price = ( v ) => Number( v ).toFixed( 2 );
const same = ( a, b ) => !! a && a.label === b.label && a.options.length === b.options.length && b.options.every( ( o, i ) => a.options[ i ].key === o.key && a.options[ i ].label === o.label && price( a.options[ i ].price ) === price( o.price ) );

// The list the site should hold: { list (null when it already does), say [text] }. A group kept by name keeps its place and each
// option's short cart wording, which no draft has.
export function planPrices( flows, now ) {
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
	return { list: say.length ? list : null, say };
}

export const pricesStatePhp = () => `echo wp_json_encode( array_values( (array) get_option( '${ OPTION }', array() ) ) );`;
export const pricesApplyPhp = ( list ) => `if ( ! function_exists( '\\SGS\\Blocks\\sgs_addon_price_list_normalise' ) ) {
	echo 'null';
	return;
}
update_option( '${ OPTION }', \\SGS\\Blocks\\sgs_addon_price_list_normalise( json_decode( base64_decode( '${ Buffer.from( JSON.stringify( list ) ).toString( 'base64' ) }' ), true ) ) );
${ pricesStatePhp() }`;

// The reply is the last line: WordPress may print notices before it.
const reply = ( text ) => JSON.parse( String( text ).trim().split( /\r?\n/ ).pop() );

// Runs the step for `rows` (the page map's, or one flow's row): prints the plan and, with `apply`, writes it and reads it back. Returns
// the exit code (0 done or nothing to do, 1 the list read back otherwise).
export function runAddonPrices( { repo, client, rows, runPhp, apply, log = console.log, error = console.error } ) {
	const { flows, notes } = draftGroups( { repo, client, rows } );
	notes.forEach( ( n ) => log( `note: ${ n }` ) );
	const plan = flows.length ? planPrices( flows, reply( runPhp( pricesStatePhp() ) ) ) : { list: null, say: [] };
	if ( ! plan.list ) {
		log( 'add-on prices: nothing to do' );
		return 0;
	}
	log( 'add-on prices:' );
	plan.say.forEach( ( s ) => log( `  ${ s }` ) );
	if ( ! apply ) {
		log( `${ plan.say.length } group(s) to write (dry run: re-run with --apply)` );
		return 0;
	}
	const back = reply( runPhp( pricesApplyPhp( plan.list ) ) );
	const left = back ? planPrices( flows, back ).say : [ 'the site\'s sgs-blocks plugin has no add-on price list' ];
	if ( left.length ) {
		error( `FAILED: the add-on price list is not what was written: ${ left.join( '; ' ) }` );
		return 1;
	}
	log( `  done: ${ plan.say.length } group(s) written` );
	return 0;
}
