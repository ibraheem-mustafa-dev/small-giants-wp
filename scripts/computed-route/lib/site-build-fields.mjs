// The site build's page fields step on its own (`site-build.mjs --fields`, Spec 48 FR-48-55): the title, slug, parent and page template the page map now
// gives each post already on the site, and nothing else. From the whole plan (lib/site-build-plan.mjs::planBuild) it keeps the posts
// phase's `update` actions, which leave a value a person changed and list it. It makes, rebuilds and removes nothing, so an edited post or
// template the whole build would stop on does not hold a title back.

// The step's actions of a whole plan: { actions, waiting } where `waiting` are updates naming a post this site has no id for yet.
export function fieldsStep( plan ) {
	const all = ( plan.planned ?? plan ).actions.filter( ( a ) => 'posts' === a.phase && 'update' === a.type );
	const needsPost = ( a ) => Object.values( a.fields ).some( ( v ) => v && 'object' === typeof v && v.ref );
	return { actions: all.filter( ( a ) => ! needsPost( a ) ), waiting: all.filter( needsPost ) };
}

// Runs the step. `planFor()` returns the plan read fresh from the site. A page map problem stops it before any write; another step's
// problem is left to the whole build. Without `apply` it prints the step and writes nothing. With it, it writes the fields, reads the
// site again and fails unless that read plans none. Returns { code, changed }: the exit code and the fields written.
export function runFields( { planFor, apply, wp, applyPhase, log = console.log, error = console.error } ) {
	const first = planFor();
	first.notes.forEach( ( n ) => log( `note: ${ n }` ) );
	const stops = first.problemsByStep ? first.problemsByStep.map : first.problems;
	if ( stops.length ) {
		stops.forEach( ( p ) => error( `STOP ${ p }` ) );
		error( `FAILED: ${ stops.length } problem(s); nothing was written` );
		return { code: 1, changed: [] };
	}
	const step = fieldsStep( first );
	log( 'page fields:' );
	step.actions.forEach( ( a ) => log( `  ${ a.say }` ) );
	step.waiting.forEach( ( a ) => log( `  left to the whole build, which makes the post it names: ${ a.say }` ) );
	if ( ! apply ) {
		log( `${ step.actions.length } page field step(s) to run (dry run: re-run with --apply)` );
		return { code: 0, changed: [] };
	}
	const noPost = () => {
		throw new Error( 'the page fields step makes no post' );
	};
	applyPhase( step.actions, 'posts', { wp, build: noPost, onId: noPost, log, refs: {} } );
	const left = fieldsStep( planFor() ).actions;
	if ( left.length ) {
		error( `FAILED: a fresh read still plans ${ left.length } page field step(s): ${ left.map( ( a ) => a.say ).join( '; ' ) }` );
		return { code: 1, changed: [] };
	}
	log( `${ step.actions.length } page field step(s) run; a fresh read plans 0` );
	return { code: 0, changed: step.actions.flatMap( ( a ) => Object.keys( a.fields ) ) };
}
