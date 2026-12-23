// The check before a surface's build (site-run.mjs::buildStage). The saving run of scripts/wp-build-page.js checks the whole tree
// before it touches the post, so a surface needs no --dry-run of its own. A template's own parts are saved before its page, so a
// page with parts has its tree checked alone first: a refused tree then saves no part.
export async function checkBeforeParts( { parts, builder, exec } ) {
	parts.length && await exec( 'dry', 'node', [ ...builder, '--dry-run' ] );
}
