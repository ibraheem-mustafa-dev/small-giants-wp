// Why the site run's apply stage (site-run.mjs::applyStage) does not run a surface, or null when it does. The applier works on a post or on
// the saved template a surface's blocks live in (lib/apply-template-surface.mjs), on a local mirror only.
//   applySkip( { entry, site, address } ) -> { why, na } | null    `na`: the stage does not apply to the surface (not a failure to note)
import { ownTemplateOf } from './apply-template-surface.mjs';

export function applySkip( { entry, site, address } ) {
	if ( entry.target?.template && ! ownTemplateOf( entry ) ) {
		return { why: 'a template copy with no draft surface of its own: its blocks are its pages\' or the theme template\'s', na: true };
	}
	if ( ! entry.target?.postId && ! ownTemplateOf( entry ) ) {
		return { why: 'no post behind this surface', na: true };
	}
	if ( ownTemplateOf( entry ) && null === address ) {
		return { why: `the ${ entry.target.template } template shows only at a WooCommerce endpoint, so there is no live page to read`, na: true };
	}
	return /^local-/.test( site ) ? null : { why: `${ site } is not a local mirror`, na: false };
}
