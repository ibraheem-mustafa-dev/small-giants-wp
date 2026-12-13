// The inventory of a surface from the one intake saved (`sites/<client>/build/intake/inventories/<intakeSurface>.json`), in the
// served draft's key space, for a surface whose root is not a selector the draft shows on its own (a form on its page: intake
// read it at its route with the rendering state it needed). Intake names the entry draft's root host after its component
// (`<component>/<n>#<copy>`, an import's `<component>><Child>@...`); the served runtime names it `Root`, and Fill's finders
// resolve in the served space only (lib/key-space.mjs).
import fs from 'fs';
import path from 'path';
import { servedKey, SERVED_ROOT } from './key-space.mjs';
import { recId } from './reveal-merge.mjs';

// inv: a saved inventory; rootComponent: the entry component's name (checks.rootName). Returns the inventory in the served space.
export function servedInventoryOf( inv, rootComponent ) {
	const served = ( key ) => servedKey( rootComponent && String( key ).startsWith( `${ rootComponent }>` ) ? `${ SERVED_ROOT }${ String( key ).slice( rootComponent.length ) }` : key, rootComponent );
	const ownTemplate = ( e ) => ( e.template === rootComponent ? SERVED_ROOT : e.template );
	const checks = inv.checks ? { ...inv.checks, ...( inv.checks.rootName === rootComponent ? { rootName: SERVED_ROOT } : {} ), ...( inv.checks.rootKey ? { rootKey: served( inv.checks.rootKey ) } : {} ) } : inv.checks;
	// The saved inventory's top element hangs under a parent that is not in it; the surface root has no parent.
	const keys = new Set( inv.elements.map( ( e ) => e.key ) );
	// The elements only a state shows (`revealed`, lib/skeleton-reveal.mjs) hang under an opening element or under another revealed one.
	const held = new Set( [ ...keys, ...( inv.revealed || [] ).map( ( e ) => e.key ) ] );
	// The state that shows one is set on the served draft's component, which the served runtime names `Root` too.
	const stateOf = ( r ) => ( r && rootComponent && r.component === rootComponent ? { ...r, component: SERVED_ROOT } : r );
	const inServed = ( e, own ) => ( { ...e, key: served( e.key ), ...( e.parentKey && own.has( e.parentKey ) ? { parentKey: served( e.parentKey ) } : { parentKey: null } ), template: ownTemplate( e ), ...( e.reveal ? { reveal: stateOf( e.reveal ) } : {} ) } );
	// A revealed record's `after` names the record before it by recId (its key and state): the same record under its served names.
	const elements = inv.elements.map( ( e ) => inServed( e, keys ) );
	const revealed = ( inv.revealed || [] ).map( ( e ) => inServed( e, held ) );
	const inServedList = [ ...elements, ...revealed ];
	const renamed = new Map( [ ...inv.elements, ...( inv.revealed || [] ) ].map( ( e, i ) => [ recId( e ), recId( inServedList[ i ] ) ] ) );
	return { ...inv, checks, elements, ...( inv.revealed ? { revealed: revealed.map( ( e ) => ( null == e.after ? e : { ...e, after: renamed.get( e.after ) ?? e.after } ) ) } : {} ) };
}

// The saved inventory of a manifest surface in the served space. surfaces: the parsed surfaces.json; intake: the parsed
// intake.json. Throws when the surface names no intake skeleton or intake saved no inventory for it.
export function savedInventoryOf( { repo, client, surface, surfaces, intake } ) {
	const slug = surfaces[ surface ]?.intakeSurface;
	const entry = slug ? intake?.skeletons?.[ slug ] : null;
	if ( ! entry ) {
		throw new Error( `"${ surface }" names no intake skeleton (intakeSurface) in sites/${ client }/build/surfaces.json` );
	}
	const file = path.join( repo, 'sites', client, 'build', 'intake', 'inventories', `${ slug }.json` );
	if ( ! fs.existsSync( file ) ) {
		throw new Error( `intake saved no inventory for ${ slug } (${ path.relative( repo, file ) })` );
	}
	return servedInventoryOf( JSON.parse( fs.readFileSync( file, 'utf8' ) ), entry.inventory?.checks?.rootName ?? null );
}

// The elements intake saved, in intake's own keys (the key space of decisions.json): ( intake surface, key ) -> the element, or
// null when intake saved no inventory for the surface or it holds no such key. Each inventory is read once.
export function savedElements( repo, client ) {
	const bySurface = new Map();
	return ( surface, key ) => {
		if ( ! bySurface.has( surface ) ) {
			const file = path.join( repo, 'sites', client, 'build', 'intake', 'inventories', `${ surface }.json` );
			bySurface.set( surface, new Map( ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).elements : [] ).map( ( e ) => [ e.key, e ] ) ) );
		}
		return bySurface.get( surface ).get( key ) ?? null;
	};
}
