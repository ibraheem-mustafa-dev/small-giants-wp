<?php
// The drawer copy of a mega panel (includes/helpers-mega-render.php::sgs_mega_render_panel_content, context 'drawer') prints the
// drawer's own settings (`drawer*`: the link rows, the aside card and its tag, the copy's typography), which a render in the bar's
// floating panel never prints. The nav drawer puts 'drawer' on the render-context stack while it renders the panel's post; the
// offline runner has no nav drawer, so a render whose block name is `metadata.name: sgs-record-mega-drawer` (set by the fixture's
// `drawer*` preconditions alone) pushes it here, and every other render stays the bar's: the fixture's variants named
// `sgs-cal-mega-drawer` are the bar's panel, whose settings (the panel's border, shadow and ground, the aside width) paint only there.
// No absolute path: the runner's working directory is the plugin folder being rendered.
if ( 'sgs-record-mega-drawer' === ( $attributes['metadata']['name'] ?? '' ) ) {
	$GLOBALS['sgs_mega_render_context_stack'][] = 'drawer';
}
require getcwd() . '/src/blocks/mega-panel/render.php';
if ( 'sgs-record-mega-drawer' === ( $attributes['metadata']['name'] ?? '' ) ) {
	array_pop( $GLOBALS['sgs_mega_render_context_stack'] );
}
