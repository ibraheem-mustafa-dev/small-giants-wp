// The account page's band outside the account block that the draft draws only while it draws the sign-in forms (shop investigation
// F-41, EC-230). The skeleton is built from the account page read signed out, so every band node is on the page for every visitor, and
// the block itself swaps its sign-in forms for the account views once the customer is signed in. A band node the draft draws inside the
// same branch (`sc-if`) as the sign-in forms is drawn only with them: its Show-to setting is `account-sign-in`, so neither the signed-in account
// page nor a lost-password screen prints a "Sign in or create an account" heading.
// The branch is the innermost `sc-if` of the draft's password field (the forms' own), read from each inventory element's `membership`
// ([ { kind, value, tpl } ]); a node is in it when its draft element (draftRef.tpl, the inventory element key) lists that `sc-if`. A page
// the draft draws the forms on with no branch of their own (a sign-in page the draft shows to signed-out visitors only) has no branch to
// read, so nothing is set. A node with no element of its own (a wrapper the skeleton made) is signed-out only when every child is.
import { ruleAttr } from './template-piece-order-plugin.mjs';

// The branch the draft's sign-in forms sit in: { tpl, value } of the innermost `sc-if` of the first password field, or null.
export function formsBranch( elements ) {
	const pw = ( elements || [] ).find( ( e ) => 'input' === e.tag && 'password' === String( e.attrs?.type ?? '' ).toLowerCase() );
	const own = ( pw?.membership || [] ).filter( ( m ) => 'sc-if' === m.kind );
	return own.length ? { tpl: own[ own.length - 1 ].tpl, value: own[ own.length - 1 ].value } : null;
}

// The views the forms show on: signed out, and not on a lost-password screen.
const RULE = 'account-sign-in';

// Sets Show-to `account-sign-in` on the topmost band nodes drawn only inside the forms' branch: { placed, notes }. `tree` the page tree;
// `elements` the surface's inventory elements; `block` the account block's name; `db` the framework database.
export function applySignedOutBand( { tree, elements, block, db } ) {
	const placed = [];
	const notes = [];
	const branch = formsBranch( elements );
	if ( ! branch ) {
		return { placed, notes };
	}
	const byKey = new Map( ( elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const inBranch = ( node ) => {
		const e = byKey.get( node.draftRef?.tpl );
		return !! e && ( e.membership || [] ).some( ( m ) => 'sc-if' === m.kind && m.tpl === branch.tpl );
	};
	const holdsAccount = ( node ) => block === node.name || ( node.innerBlocks || [] ).some( holdsAccount );
	const only = ( node ) => ! holdsAccount( node ) && ( inBranch( node ) || ( ! node.draftRef?.tpl && ( node.innerBlocks || [] ).length > 0 && node.innerBlocks.every( only ) ) );
	const visit = ( list ) => {
		for ( const node of list ) {
			if ( ! only( node ) ) {
				visit( node.innerBlocks || [] );
				continue;
			}
			const attr = ruleAttr( db, node.name, RULE );
			if ( attr ) {
				node.attributes = { ...( node.attributes || {} ), [ attr ]: RULE };
				placed.push( { at: node.draftRef?.tpl ?? null, block: node.name, attribute: attr, branch: branch.value } );
			} else {
				notes.push( `${ node.draftRef?.tpl ?? node.name }: ${ node.name } has no Show-to setting, so it is not hidden on the other account views although the draft draws it only with the sign-in forms ${ branch.value }` );
				visit( node.innerBlocks || [] );
			}
		}
	};
	visit( tree || [] );
	return { placed, notes };
}
