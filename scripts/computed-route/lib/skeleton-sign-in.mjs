// A part every page carries that changes on a sign-in value is built both ways: the header's account link, a
// menu drawer's sign-in buttons and account pill. A page's own sign-in states are drawn by its working blocks (the account block,
// the checkout), so this acts on layout parts only (header, footer, drawer).
//
// A sign-in value is told by the draft's logic, never by a draft's names: a renderVals key named signed in / logged in (or out),
// the variable it is read from (`signedIn: signed`, `signedIn: !!U`), and any `test ? <signed in> : <signed out>` on either.
//   - The inventory reads a signed-in branch with the value forced (signInBranches, lib/skeleton-data-branches.mjs), so the
//     skeleton holds its blocks. A branch inside a link or a button is that control's own dot or mark, which its block draws
//     (lib/fill-appearing.mjs), so it is not read.
//   - signInPass sets Show-to on the built nodes: a signed-out branch's nodes to logged-out visitors, a signed-in branch's to
//     logged-in ones. A node whose label or address the logic changes is kept for logged-out visitors and copied for logged-in
//     ones; a text reading the customer's own field is bound to the plugin's customer source (`sgs/customer`). Fill reads the
//     draft signed out, so what a node takes for signed-in visitors is carried as its `decided` setting, which no writer changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDraft, keyName } from './intake-ast.mjs';
import { rootDataByReturn } from './fill-list-items.mjs';
import { renderValNode } from './intake-render-vals.mjs';
import { templateKeyOf, parseTemplateKey } from './fact-key.mjs';
import { fieldProperties, customerSourceOf } from './template-piece-account-greeting.mjs';
import { boundAttr, ruleAttr, SUPPORT_FILE, supportedAttributesOf } from './template-piece-order-plugin.mjs';
import { blockSchema } from './resolve.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
const CUSTOMER_FILE = path.join( REPO, 'plugins', 'sgs-blocks', 'includes', 'class-customer-binding.php' );
const PARTS_FILE = path.resolve( HERE, '..', 'data', 'account-parts.json' );

// The surface kinds every page carries.
export const LAYOUT_KINDS = [ 'header', 'footer', 'drawer' ];
const SIGN_KEY = /^(?:is)?_?(?:signed|logged)_?(in|out)$/i;
const CONTROLS = [ 'a', 'button', 'label' ];
const ATTR_HOLE = /^attr:(aria-label|title|href)(?:#|$)/;

const literal = ( n ) => ( 'StringLiteral' === n?.type ? n.value : ( 'TemplateLiteral' === n?.type && ! n.expressions.length ? n.quasis[ 0 ].value.cooked : null ) );
// A test with its negations taken off: [ the node under them, -1 for an odd count else 1 ].
const unnegated = ( n ) => {
	let sign = 1;
	let at = n;
	while ( 'UnaryExpression' === at?.type && '!' === at.operator ) {
		at = at.argument;
		sign = -sign;
	}
	return [ at, sign ];
};

// The names of a component's logic that answer "is the visitor signed in": Map( name -> 1 truthy means signed in, -1 signed out ).
export function signInNames( idx ) {
	const out = new Map();
	// The object literals renderVals returns, the arguments of an `Object.assign( … )` among them.
	const objects = ( terms ) => terms.flatMap( ( t ) => ( t.merge ? objects( t.merge ) : 'ObjectExpression' === t.node?.type ? [ t.node ] : [] ) );
	for ( const p of rootDataByReturn( idx ).flatMap( objects ).flatMap( ( o ) => o.properties ) ) {
		const m = 'ObjectProperty' === p.type ? SIGN_KEY.exec( String( keyName( p ) ) ) : null;
		if ( ! m ) {
			continue;
		}
		const own = 'in' === m[ 1 ].toLowerCase() ? 1 : -1;
		out.set( keyName( p ), own );
		const [ base, sign ] = unnegated( p.value );
		'Identifier' === base?.type && ! out.has( base.name ) && out.set( base.name, own * sign );
	}
	return out;
}

// A `test ? a : b` on a sign-in name, as { signedIn, signedOut } (the two value nodes), or null.
export function signInChoice( node, names ) {
	if ( 'ConditionalExpression' !== node?.type ) {
		return null;
	}
	const [ base, sign ] = unnegated( node.test );
	const means = 'Identifier' === base?.type ? names.get( base.name ) : undefined;
	if ( undefined === means ) {
		return null;
	}
	return means * sign > 0 ? { signedIn: node.consequent, signedOut: node.alternate } : { signedIn: node.alternate, signedOut: node.consequent };
}

// The side an `sc-if` shows its content to ('logged-in' / 'logged-out'), or null when its test is no sign-in name.
function sideOf( element, names ) {
	const raw = String( element?.template?.own?.value ?? '' ).replace( /^\s*\{\{\s*|\s*\}\}\s*$/g, '' ).trim();
	const means = names.get( raw.replace( /^!\s*/, '' ) );
	return undefined === means ? null : ( means * ( raw.startsWith( '!' ) ? -1 : 1 ) > 0 ? 'logged-in' : 'logged-out' );
}

// The signed-in branches of every component of a draft folder, for the inventory's forced read: [ { component, el, test, keys } ].
// `record` is the fact record; `find` is lib/skeleton-data-branches.mjs::dataBranches.
export function signInBranches( { folder, record, find } ) {
	const branches = [];
	const components = new Set( Object.keys( record?.elements || {} ).map( ( k ) => parseTemplateKey( k )?.dc ) );
	for ( const component of components ) {
		if ( ! component || ! fs.existsSync( path.join( folder, `${ component }.dc.html` ) ) ) {
			continue;
		}
		const draft = loadDraft( folder, `${ component }.dc.html` );
		const names = signInNames( draft.idx );
		if ( ! names.size ) {
			continue;
		}
		const adornment = ( el ) => ( record.elements[ el ]?.template?.parentChain || [] ).some( ( k ) => CONTROLS.includes( record.elements[ k ]?.template?.tag ) );
		branches.push( ...find( { record, draft, component, only: ( name ) => names.has( name ) } ).branches.filter( ( b ) => ! adornment( b.el ) && 'logged-in' === sideOf( record.elements[ b.el ], names ) ) );
	}
	return branches;
}

// The words a text of one hole shows each side of sign-in: `'Hello, {{ name }}'` where name is `signed ? (a.first || 'x') : ''`
// gives { lead, tail, prop, fallback }.
function customerText( source, idx, names ) {
	const m = /^([^{}]*)\{\{\s*([A-Za-z_$][\w$]*)\s*\}\}([^{}]*)$/.exec( String( source ?? '' ) );
	const choice = m ? signInChoice( renderValNode( idx, m[ 2 ] ), names ) : null;
	if ( ! choice ) {
		return null;
	}
	let read = choice.signedIn;
	let fallback = '';
	if ( 'LogicalExpression' === read?.type && '||' === read.operator && null !== literal( read.right ) ) {
		fallback = literal( read.right );
		read = read.left;
	}
	return 'MemberExpression' === read?.type && ! read.computed ? { lead: m[ 1 ], tail: m[ 3 ], prop: read.property.name, fallback } : null;
}

// The customer source's facts for one draft folder: { fields, keyTokens, keys, source }.
export function customerFacts( folder ) {
	const template = fs.readdirSync( folder ).filter( ( f ) => f.endsWith( '.dc.html' ) ).map( ( f ) => readDraftText( path.join( folder, f ) ) ).join( '\n' );
	const customer = customerSourceOf( CUSTOMER_FILE );
	return { fields: fieldProperties( template ), keyTokens: JSON.parse( fs.readFileSync( PARTS_FILE, 'utf8' ) ).customerKeys || {}, keys: customer.keys, source: customer.source };
}

// Sets both sides of sign-in on a skeleton tree: { placed, problems }. `record` the fact record, `entry` the surface's entry
// component, `draftOf( component )` its loaded draft (or null), `link( href, element )` the site address of a draft link,
// `customer` customerFacts, `db` the framework database, `supported` the block bindings map.
export function signInPass( { tree, inventory, record, entry, draftOf, link, customer, db, supported = supportedAttributesOf( fs.readFileSync( SUPPORT_FILE, 'utf8' ) ) } ) {
	const placed = [];
	const problems = [];
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const known = new Map();
	const read = ( component ) => {
		if ( ! known.has( component ) ) {
			const draft = draftOf( component );
			known.set( component, { idx: draft?.idx ?? null, names: signInNames( draft?.idx ) } );
		}
		return known.get( component );
	};
	const set = ( node, attributes ) => {
		node.attributes = { ...( node.attributes || {} ), ...attributes };
	};
	// A value only signed-in visitors read, or a bound text's placeholder words: the signed-out read of the draft never replaces it.
	const decide = ( node, attributes ) => {
		set( node, attributes );
		node.decided = { ...( node.decided || {} ), ...attributes };
	};

	// What a node's own element changes on sign-in: the signed-in copy's attributes, and the binding its text takes.
	const changes = ( node, fact, element, { idx, names } ) => {
		const signedIn = {};
		for ( const hole of fact?.template?.holes || [] ) {
			const attr = ATTR_HOLE.exec( String( hole.where ) )?.[ 1 ];
			const choice = attr ? signInChoice( renderValNode( idx, hole.expr ), names ) : null;
			const out = choice ? literal( choice.signedOut ) : null;
			const into = choice ? literal( choice.signedIn ) : null;
			if ( null === out || null === into || out === into ) {
				continue;
			}
			// The setting holding the signed-out label or address takes the signed-in one.
			const [ from, to ] = 'href' === attr ? [ link( out, element ), link( into, element ) ] : [ out, into ];
			const holders = Object.entries( node.attributes || {} ).filter( ( [ , v ] ) => from && v === from ).map( ( [ k ] ) => k );
			// A label is written by Fill from the draft element, so the node does not hold it yet: it goes in the block's label setting.
			'aria-label' === attr && blockSchema( node.name )?.ariaLabel && holders.push( 'ariaLabel' );
			to && holders.forEach( ( k ) => ( signedIn[ k ] = to ) );
		}
		const text = customerText( element?.srcOwnText, idx, names );
		let bind = null;
		if ( text ) {
			const attribute = boundAttr( db, supported, node.name, 'text-content' );
			const key = Object.entries( customer.keyTokens ).find( ( [ k, token ] ) => customer.keys.includes( k ) && ( customer.fields[ token ] || [] ).includes( text.prop ) )?.[ 0 ];
			if ( attribute && key ) {
				bind = { attribute, key, format: `${ text.lead }%s${ text.tail }`, words: `${ text.lead }${ text.fallback }${ text.tail }` };
			} else {
				problems.push( `sign-in: ${ element.key } (${ node.name }) reads the draft's "${ text.prop }", which ${ key ? 'the block has no words setting a binding can write for' : 'no form field of the draft names by a customer token' }` );
			}
		}
		return { signedIn, bind };
	};

	// `inside`: the side an ancestor node already shows to.
	const visit = ( list, inside ) => {
		for ( let i = 0; i < list.length; i++ ) {
			const node = list[ i ];
			const element = byKey.get( node.draftRef?.tpl );
			const factKey = element ? templateKeyOf( element.key, entry ) : null;
			const fact = factKey ? record.elements[ factKey ] : null;
			const own = fact ? read( parseTemplateKey( factKey ).dc ) : null;
			const rule = fact ? ruleAttr( db, node.name, 'logged-in' ) : null;
			const side = own?.names.size ? ( fact.template.membership?.scIf || [] ).map( ( s ) => sideOf( record.elements[ s.key ], own.names ) ).filter( Boolean ).at( -1 ) ?? null : null;
			let shown = inside;
			if ( side && side !== inside ) {
				if ( rule ) {
					set( node, { [ rule ]: side } );
					placed.push( { at: element.key, block: node.name, shownTo: side } );
					shown = side;
				} else if ( ! node.innerBlocks?.length ) {
					problems.push( `sign-in: ${ element.key } is shown only to ${ side } visitors in the draft and ${ node.name } has no Show-to setting` );
				}
			}
			let copy = null;
			if ( own?.names.size ) {
				const { signedIn, bind } = changes( node, fact, element, own );
				if ( bind ) {
					const metadata = node.attributes?.metadata || {};
					decide( node, { [ bind.attribute ]: bind.words } );
					set( node, { metadata: { ...metadata, bindings: { ...( metadata.bindings || {} ), [ bind.attribute ]: { source: customer.source, args: { key: bind.key, format: bind.format } } } } } );
					placed.push( { at: element.key, block: node.name, bound: bind.key, format: bind.format } );
				}
				if ( Object.keys( signedIn ).length && ! shown && rule ) {
					copy = structuredClone( node );
					set( node, { [ rule ]: 'logged-out' } );
					set( copy, { [ rule ]: 'logged-in' } );
					decide( copy, signedIn );
					placed.push( { at: element.key, block: node.name, signedInCopy: signedIn } );
				} else if ( Object.keys( signedIn ).length && 'logged-in' === shown ) {
					decide( node, signedIn );
				}
			}
			node.innerBlocks?.length && visit( node.innerBlocks, shown );
			if ( copy ) {
				list.splice( ++i, 0, copy );
			}
		}
	};
	visit( Array.isArray( tree ) ? tree : [ tree ], null );
	return { placed, problems };
}
