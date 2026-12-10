<?php
/**
 * The group-heading eyebrow preset of sgs/mega-panel's columns style.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_mega_panel_eyebrow_css' ) ) {
	/**
	 * The rule that paints a columns-style group heading as an eyebrow (mono 11px .14em uppercase muted,
	 * margin-bottom 16px) on every sgs/heading directly inside a mega group.
	 *
	 * The preset is a default a heading's own settings override, so its specificity sits between the two rules around
	 * it, never level with either: (0,1,1) is above the heading's unset baseline (`.wp-block-sgs-heading`, 0,1,0) and
	 * the theme's h1-h6 element rules (0,0,1), and below the heading's own scoped rule
	 * (`.sgs-hdg-{md5}.wp-block-sgs-heading`, 0,2,0). A rule level with the heading's own would win by printing later,
	 * and it does: the panel renders after the blocks inside it, so its rules come after theirs in the collected
	 * stylesheet. The panel scope sits inside :where() (adds nothing) and `:is()` takes the most specific tag in its list
	 * (0,0,1): the tags are every one sgs/heading renders (h1 to h6 for a heading, p or div for a subheading).
	 *
	 * @param string $eyebrow_scope The panel's own columns-style group selector (root, style, headings-on, group).
	 */
	function sgs_mega_panel_eyebrow_css( string $eyebrow_scope ): string {
		$rel_heading_list = array( '.sgs-heading', '.wp-block-sgs-heading' );
		$eyebrow_sel_list = array();
		foreach ( $rel_heading_list as $rel_heading_branch ) {
			$eyebrow_sel_list[] = ':where(' . $eyebrow_scope . ') > ' . $rel_heading_branch . ':is(h1,h2,h3,h4,h5,h6,p,div)';
		}
		return implode( ', ', $eyebrow_sel_list ) . '{'
			. 'font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;'
			. 'font-size:11px;'
			. 'font-weight:500;'
			. 'letter-spacing:.14em;'
			. 'text-transform:uppercase;'
			. 'color:var(--sgs-mm-muted);'
			. 'margin:0 0 16px;'
			. 'line-height:1.2;'
			. '}';
	}
}
