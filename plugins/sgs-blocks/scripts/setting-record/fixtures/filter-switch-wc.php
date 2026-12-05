<?php
// The one core function the offline runner's stubs lack that sgs/filter-switch calls: get_term_by() reads the term's name
// for the default "<term> only" words (src/blocks/filter-switch/resolve-switch.php::sgs_filter_switch_config). It answers from
// the registry the runner's taxonomies file sets in $GLOBALS['sgs_qa_taxonomies'] (the fixture's harness.taxonomies).
// Declared only when absent, so a runner that gains it wins. No absolute path: the runner's working directory is the plugin
// folder being rendered.
if ( ! function_exists( 'get_term_by' ) ) {
	function get_term_by( $field, $value, $taxonomy ) {
		foreach ( (array) ( $GLOBALS['sgs_qa_taxonomies'][ $taxonomy ]['terms'] ?? array() ) as $term ) {
			if ( ( $term[ $field ] ?? null ) === $value ) {
				return (object) $term;
			}
		}
		return false;
	}
}
require getcwd() . '/src/blocks/filter-switch/render.php';
