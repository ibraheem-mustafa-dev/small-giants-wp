<?php
/**
 * Post Grid — interior HTML: live region, filter buttons, post cards, carousel controls and pagination, echoed between the ob_start() and ob_get_clean() in render.php.
 *
 * Partial of render.php, included with a plain require so it shares render.php's
 * local scope (required once per block instance).
 *
 * Reads: $attributes, $uid, $layout, $query, $show_filters, $filter_taxonomy, $card_params, $carousel_show_arrows, $carousel_show_dots, $carousel_autoplay, $pagination, $total_pages, $current_page.
 * Writes: output only (echoed into the open output buffer); its own loop locals only.
 *
 * @package SGS\Blocks
 */


defined( 'ABSPATH' ) || exit;

// --- Carousel arrows: beside the track they print with the carousel controls below; in the header row (arrowPlacement, the button
// kit's `placement` group) both lift into one row, the root's first child, at the end of its top edge
// (includes/helpers-carousel-arrows.php).
$sgs_pg_arrow_prev = '';
$sgs_pg_arrow_next = '';
if ( 'carousel' === $layout && $carousel_show_arrows ) {
	$sgs_pg_arrow_prev = '<button type="button" class="sgs-post-grid__carousel-prev" aria-label="' . esc_attr__( 'Previous', 'sgs-blocks' ) . '">&#8249;</button>';
	$sgs_pg_arrow_next = '<button type="button" class="sgs-post-grid__carousel-next" aria-label="' . esc_attr__( 'Next', 'sgs-blocks' ) . '">&#8250;</button>';
}
$sgs_pg_arrows     = sgs_carousel_arrows_row( $attributes, $sgs_pg_arrow_prev, $sgs_pg_arrow_next );
$sgs_pg_arrow_prev = $sgs_pg_arrows['prev'];
$sgs_pg_arrow_next = $sgs_pg_arrows['next'];
echo $sgs_pg_arrows['row']; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the helper escapes its own output; the arrows are built above from escaped parts.

// --- Accessible live region for screen reader announcements.
echo '<div class="sgs-post-grid__live-region screen-reader-text" aria-live="polite" aria-atomic="true"></div>';

// --- Category/tag filter buttons.
if ( $show_filters ) :
	$filter_terms = get_terms(
		array(
			'taxonomy'   => $filter_taxonomy,
			'hide_empty' => true,
		)
	);

	if ( ! is_wp_error( $filter_terms ) && ! empty( $filter_terms ) ) :
		// filterOrder: name (get_terms default) | count (most posts first) | term_order (filterTermIds, unlisted terms follow by name).
		$filter_order = (string) ( $attributes['filterOrder'] ?? 'name' );
		if ( 'count' === $filter_order ) {
			usort( $filter_terms, static fn( $a, $b ) => ( $b->count <=> $a->count ) ?: strcasecmp( $a->name, $b->name ) );
		} elseif ( 'term_order' === $filter_order && is_array( $attributes['filterTermIds'] ?? null ) ) {
			$filter_rank = array_flip( array_map( 'intval', array_values( $attributes['filterTermIds'] ) ) );
			usort(
				$filter_terms,
				static fn( $a, $b ) => ( $filter_rank[ $a->term_id ] ?? PHP_INT_MAX ) <=> ( $filter_rank[ $b->term_id ] ?? PHP_INT_MAX ) ?: strcasecmp( $a->name, $b->name )
			);
		}
		$sgs_pg_chips = '<button type="button" class="sgs-post-grid__filter sgs-post-grid__filter--active" data-filter-id="" aria-pressed="true">' . esc_html__( 'All', 'sgs-blocks' ) . '</button>';

		foreach ( $filter_terms as $term ) {
			$sgs_pg_chips .= '<button type="button" class="sgs-post-grid__filter" data-filter-id="' . esc_attr( $term->term_id ) . '" data-filter-taxonomy="' . esc_attr( $filter_taxonomy ) . '" aria-pressed="false">' . esc_html( $term->name ) . '</button>';
		}

		// A saved `filter` entrance staggers the chips as one row (the block's stagger step and offset, never the card grid's columns), each chip indexed by the shared loop attribute.
		$sgs_pg_chip_style = '';
		if ( is_array( $attributes['sgsMotion']['elements']['filter']['entrance']['base'] ?? null ) && is_array( $attributes['sgsMotion']['stagger'] ?? null ) ) {
			$sgs_pg_chip_attrs                                    = $attributes;
			$sgs_pg_chip_attrs['sgsMotion']['stagger']['perRow'] = false;
			$sgs_pg_chip_tagged                                   = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::tag_by_class( $sgs_pg_chips, 'sgs-post-grid__filter' );
			$sgs_pg_chip_style                                    = (string) \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_array( 'sgs/post-grid', $uid, $sgs_pg_chip_attrs, $sgs_pg_chip_tagged['count'], '.sgs-post-grid__filter', 'filter' );
			$sgs_pg_chips                                         = $sgs_pg_chip_tagged['html'];
		}
		echo $sgs_pg_chip_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from integers by Sgs_Motion_Loop_Delays.
		echo '<div class="sgs-post-grid__filters" role="group" aria-label="' . esc_attr__( 'Filter posts', 'sgs-blocks' ) . '">';
		echo $sgs_pg_chips; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every chip is built above from escaped parts; tag_by_class only adds an integer attribute.
		echo '</div>';
	endif;
endif;

/*
 * Draggable + Inertia roster opt-in (Spec 38 FR-38-13), mirroring sgs/gallery.
 *
 * Emitted on `.sgs-post-grid__inner` — the element that actually scrolls
 * (style.css: `.sgs-post-grid--carousel .sgs-post-grid__inner` is the
 * `overflow-x: auto` + `scroll-snap-type: x mandatory` flex row), NOT the block
 * root, which never scrolls. Carousel-only: the grid/list/masonry layouts have
 * nothing to drag-scroll. The shared runtime
 * (shared/effects/gsap/fx-draggable.js) structurally re-verifies the element is
 * a genuine native horizontal scroller before touching it, so this stays safe
 * if a future layout change made the carousel non-scrolling.
 */
$sgs_pg_drag_to_scroll = (bool) ( $attributes['dragToScroll'] ?? false );
$sgs_pg_drag_momentum  = (bool) ( $attributes['dragMomentum'] ?? true );

// Infinite loop (Spec 38 §11 loop FR), mirroring sgs/gallery. A SEPARATE
// marker from `data-sgs-fx="draggable"` above — Bean's ruling that looping
// is an independent control, not a value of the shared `fx` grammar, and
// both can be present on the SAME element at once (a single `data-sgs-fx`
// attribute could never express that). `shared/effects/fx-carousel-loop.js`
// self-boots on `[data-sgs-loop]` and reads this; it never touches
// `gsap/fx-draggable.js`.
$sgs_pg_loop_carousel = (bool) ( $attributes['loopCarousel'] ?? false );

$sgs_pg_inner_fx_attr = '';
if ( 'carousel' === $layout && $sgs_pg_drag_to_scroll ) {
	$sgs_pg_inner_fx_attr = ' data-sgs-fx="draggable"';
	if ( ! $sgs_pg_drag_momentum ) {
		$sgs_pg_inner_fx_attr .= ' data-sgs-fx-momentum="false"';
	}
}
if ( 'carousel' === $layout && $sgs_pg_loop_carousel ) {
	$sgs_pg_inner_fx_attr .= ' data-sgs-loop="1"';
}

// --- Post cards grid.
// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $sgs_pg_inner_fx_attr is built entirely from literal strings above, no dynamic value.
echo '<div class="sgs-post-grid__inner"' . $sgs_pg_inner_fx_attr . '>';
// Loop stagger (Spec 38A §8, FR-38A-26): one scoped rule per card from its index on this page, through the shared
// collector; null when the block has no stagger. The `<style>` string is only non-empty where the collector never flushes (the editor preview).
// Called before the empty-page branch: an empty first page still emits the cards' inherited entrance for cards fetched later.
$sgs_pg_loop_style = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::post_grid( $uid, $attributes, (int) $query->post_count );
echo (string) $sgs_pg_loop_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from integers and a sanitised class by Sgs_Motion_Loop_Delays.
if ( $query->have_posts() ) {
	$card_index = 0;
	// The cards are one loop for image loading (Spec 49 §7.7): the first few load eagerly, the rest lazily.
	$sgs_media_loop = class_exists( 'SGS_Media_Priority' );
	if ( $sgs_media_loop ) {
		SGS_Media_Priority::begin_loop();
	}
	try {
		while ( $query->have_posts() ) {
			$query->the_post();
			if ( $sgs_media_loop ) {
				// Name the item before the card renders, so a lookup inside the card that moves the global post cannot split it.
				SGS_Media_Priority::loop_item( get_the_ID() );
			}
			$card_html                  = \SGS\Blocks\Post_Grid_REST::render_card( get_the_ID(), $card_params );
			if ( null !== $sgs_pg_loop_style ) {
				$card_html = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::tag_item( $card_html, $card_index );
			}
			echo $card_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — render_card() escapes all output internally.
			++$card_index;
		}
	} finally {
		if ( $sgs_media_loop ) {
			SGS_Media_Priority::end_loop();
		}
	}
	wp_reset_postdata();
} else {
	// No posts: the client's own message, or nothing at all (the grid wrapper still closes below).
	$empty_message = trim( (string) ( $attributes['emptyMessage'] ?? '' ) );
	if ( '' !== $empty_message ) {
		echo '<div class="sgs-post-grid__empty" role="status"><p class="sgs-post-grid__empty-text">' . sgs_rich_text_kses( $empty_message ) . '</p></div>';
	}
}
echo '</div>';

// --- Carousel controls.
if ( 'carousel' === $layout ) {
	echo $sgs_pg_arrow_prev . $sgs_pg_arrow_next; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built above from escaped parts.
	if ( $carousel_show_dots ) {
		echo '<div class="sgs-post-grid__carousel-dots" role="tablist" aria-label="' . esc_attr__( 'Carousel navigation', 'sgs-blocks' ) . '"></div>';
	}
	// Pause / play button (WCAG 2.2.2), the shared control, an option (carouselPauseButton, off
	// by default): rendered hidden, view-carousel.js shows it once autoplay runs (never under
	// reduced motion).
	if ( $carousel_autoplay && ! empty( $attributes['carouselPauseButton'] ) ) {
		echo sgs_motion_pause_button( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the helper escapes its own output.
			array(
				'block'     => 'sgs-post-grid',
				'label'     => __( 'Pause carousel', 'sgs-blocks' ),
				'placement' => 'inline',
			)
		);
	}
}

// --- Pagination.
// Delegated to the shared Grid_Pagination helper. MODE_AJAX output keeps view.js's
// selectors (.sgs-post-grid__page-btn / __load-more / __sentinel and their data-*
// attributes) working. sgs/card-grid renders from the same helper in MODE_LINK, so
// there is exactly one copy of this markup.
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- \SGS\Blocks\Grid_Pagination::render() escapes every interpolated value internally.
echo \SGS\Blocks\Grid_Pagination::render(
	array(
		'base_class'     => 'sgs-post-grid',
		'type'           => $pagination,
		'total_pages'    => $total_pages,
		'current_page'   => (int) $current_page,
		'mode'           => \SGS\Blocks\Grid_Pagination::MODE_AJAX,
		'nav_label'      => __( 'Posts pagination', 'sgs-blocks' ),
		'load_more_text' => __( 'Load more', 'sgs-blocks' ),
		// A filter button can load a set with more pages than the first one.
		'keep_empty'     => $show_filters,
	)
);
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
