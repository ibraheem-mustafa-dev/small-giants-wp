// The sign-in page's band, worded per view (Spec 48 FR-48-87). A sign-in draft keeps one band above its forms and changes the band's words
// with the view it shows: a band text is one logic value read from a table of words per mode (`copy = { signin: [ … ], forgot: [ … ] }[mode]`).
// The skeleton holds the words of the view the draft opens on, so without this every other view keeps them. Each band text gets one node per
// wording, each shown only on its views through the Show-to setting.
//
// Which view a mode is, is told by the panel its condition shows, never by the mode's name:
//   - the panel holding the sign-in form, and the one holding the create-account form;
//   - the panel holding a form that asks for an address and no password: the reset-link request;
//   - the panel holding a form of new-password fields only: the new-password view;
//   - the mode the request form's own submit handler sets: the link-sent view.
// A mode that is none of these (signed in already; the new password saved) has no view on the site and is left out, with a note where its
// words are its own. The site's two form tabs switch in the page, so their wordings use the tab rules.
// Pure over its inputs; `db` is read only for which setting holds the rule.
import { below, authForms, holeKey } from './template-piece-account-read.mjs';
import { modeOf, modeSetBy, wordsInMode, holeName, modesOf } from './template-piece-account-logic.mjs';
import { boundAttr, ruleAttr } from './template-piece-order-plugin.mjs';

const SIGN_IN = [ 'signin', 'register' ];
const LOST = [ 'request', 'sent', 'reset' ];
const RULES = { signin: 'account-tab-sign-in', register: 'account-tab-register', request: 'account-lost-request', sent: 'account-lost-sent', reset: 'account-lost-reset' };

const fieldsOf = ( form ) => below( form ).filter( ( n ) => 'input' === n.tag );
const tokenOf = ( n ) => String( n.attrs.autocomplete ?? '' ).toLowerCase().trim();
const isPassword = ( n ) => 'password' === String( n.attrs.type ?? '' ).toLowerCase();

// The mode of each view: { signin, register, request, sent, reset } (a view the draft does not draw is left out).
export function viewModes( root, idx, tokens ) {
	const out = {};
	const panelMode = ( form ) => {
		for ( let p = form?.parent; p; p = p.parent ) {
			const m = [ 'sc-if', 'sc-else' ].includes( p.tag ) ? modeOf( idx, p ) : null;
			if ( m ) {
				return m;
			}
		}
		return null;
	};
	const take = ( view, form ) => {
		const m = form ? panelMode( form ) : null;
		m && ( out[ view ] = m.mode );
		return m;
	};
	const { signIn, register } = authForms( root, tokens );
	take( 'signin', signIn );
	take( 'register', register );
	const forms = below( root ).filter( ( n ) => 'form' === n.tag );
	const asks = forms.filter( ( f ) => ! fieldsOf( f ).some( isPassword ) && fieldsOf( f ).some( ( n ) => tokens.identity.includes( tokenOf( n ) ) || 'email' === n.attrs.type ) );
	const renews = forms.filter( ( f ) => f !== register && fieldsOf( f ).some( isPassword ) && fieldsOf( f ).every( ( n ) => isPassword( n ) && tokens.newPassword === tokenOf( n ) ) );
	if ( 1 === asks.length ) {
		const m = take( 'request', asks[ 0 ] );
		const sent = m ? modeSetBy( idx, holeKey( asks[ 0 ].attrs.onsubmit ), m.modeVar ) : null;
		sent && sent !== m.mode && ( out.sent = sent );
	}
	1 === renews.length && take( 'reset', renews[ 0 ] );
	return out;
}

// The Show-to rules that cover exactly these views: the whole sign-in pair or every lost-password view the draft draws as one rule.
export function rulesFor( views, drawn ) {
	const rest = new Set( views );
	const out = [];
	for ( const [ group, rule ] of [ [ SIGN_IN, 'account-sign-in' ], [ LOST, 'account-lost' ] ] ) {
		const of = group.filter( ( v ) => drawn.includes( v ) );
		if ( of.length && of.every( ( v ) => rest.has( v ) ) ) {
			out.push( rule );
			of.forEach( ( v ) => rest.delete( v ) );
		}
	}
	return [ ...out, ...[ ...rest ].map( ( v ) => RULES[ v ] ) ];
}

// What each band text says per view: [ { tpl, shown: [ { words, rules } ] } ] and notes. `els` are the surface's inventory elements
// ({ key, srcOwnText, words }). A text with one wording on every view is left alone.
export function modeBandPlan( { els, root, idx, tokens } ) {
	const plan = [];
	const notes = [];
	const modes = viewModes( root, idx, tokens );
	const drawn = Object.keys( modes );
	if ( ! idx || ! modes.signin || drawn.length < 2 ) {
		return { plan, notes };
	}
	for ( const e of els || [] ) {
		const key = holeName( e.srcOwnText );
		const own = key ? wordsInMode( idx, key, modes.signin ) : null;
		// The band holds the words of the view the draft opens on, which is the sign-in view.
		if ( null === own || own !== String( e.words ?? '' ).trim() ) {
			continue;
		}
		const byWords = new Map();
		for ( const view of drawn ) {
			const words = wordsInMode( idx, key, modes[ view ] );
			if ( null === words ) {
				notes.push( `${ e.key }: the draft's ${ view } view gives this text no plain words, so it has none there` );
				continue;
			}
			byWords.set( words, [ ...( byWords.get( words ) || [] ), view ] );
		}
		const unplaced = modesOf( idx, key ).filter( ( m ) => ! Object.values( modes ).includes( m ) ).map( ( m ) => wordsInMode( idx, key, m ) ).filter( ( w ) => w && ! byWords.has( w ) );
		unplaced.length && notes.push( `${ e.key }: the draft words this text ${ unplaced.map( ( w ) => JSON.stringify( w ) ).join( ', ' ) } in a view the site does not have` );
		byWords.size > 1 && plan.push( { tpl: e.key, shown: [ ...byWords ].map( ( [ words, views ] ) => ( { words, rules: rulesFor( views, drawn ) } ) ) } );
	}
	return { plan, notes };
}

// Applies the plan to the tree: { placed, notes }. The node keeps its own words for the sign-in view; a copy beside it takes each other
// wording, one copy per rule.
export function applyModeBand( { tree, plan, db, supported } ) {
	const placed = [];
	const notes = [];
	const visit = ( list ) => {
		for ( let i = 0; i < list.length; i++ ) {
			const node = list[ i ];
			const step = plan.find( ( p ) => p.tpl === node.draftRef?.tpl );
			if ( ! step ) {
				node.innerBlocks?.length && visit( node.innerBlocks );
				continue;
			}
			const attr = boundAttr( db, supported, node.name, 'text-content' );
			const rows = step.shown.flatMap( ( s ) => s.rules.map( ( rule ) => ( { words: s.words, rule, setting: ruleAttr( db, node.name, rule ) } ) ) );
			if ( ! attr || rows.some( ( r ) => ! r.setting ) ) {
				notes.push( `${ step.tpl }: ${ node.name } has no ${ attr ? 'Show-to setting for the account views' : 'words setting' }, so it keeps the sign-in view's words on every view` );
				continue;
			}
			const made = rows.map( ( r, at ) => {
				const n = 0 === at ? node : structuredClone( node );
				return [ n, r ];
			} );
			for ( const [ n, r ] of made ) {
				n.attributes = { ...( n.attributes || {} ), [ attr ]: n === node ? n.attributes?.[ attr ] : r.words, [ r.setting ]: r.rule };
				placed.push( { at: step.tpl, block: n.name, attribute: r.setting, rule: r.rule, words: r.words } );
			}
			list.splice( i + 1, 0, ...made.slice( 1 ).map( ( [ n ] ) => n ) );
			i += made.length - 1;
		}
	};
	visit( tree || [] );
	return { placed, notes };
}
