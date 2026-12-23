<?php
/**
 * SGS > Breadcrumbs: the settings screen of the site-wide breadcrumb trail ({@see Page_Breadcrumbs}).
 *
 * The Settings API prints the nonce and `options.php` checks it on save; the page and the save both ask for the SGS
 * menu's own capability.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Class Page_Breadcrumbs_Admin
 */
final class Page_Breadcrumbs_Admin {

	/** The admin page's own slug. */
	const PAGE_SLUG = 'sgs-breadcrumbs';

	/** Settings group, registered with the option in {@see Page_Breadcrumbs::register_data()}. */
	const GROUP_KEY = 'sgs_breadcrumbs';

	/**
	 * Hook the menu page and the save's capability.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'admin_menu', array( __CLASS__, 'add_menu_page' ) );
		\add_filter( 'option_page_capability_' . self::GROUP_KEY, array( __CLASS__, 'capability' ) );
	}

	/**
	 * The capability the screen and its save ask for.
	 *
	 * @return string
	 */
	public static function capability(): string {
		return Sgs_Admin_Menu::CAP;
	}

	/**
	 * Add SGS > Breadcrumbs.
	 *
	 * @return void
	 */
	public static function add_menu_page(): void {
		\add_submenu_page(
			Sgs_Admin_Menu::MENU_SLUG,
			\__( 'Breadcrumbs', 'sgs-blocks' ),
			\__( 'Breadcrumbs', 'sgs-blocks' ),
			self::capability(),
			self::PAGE_SLUG,
			array( __CLASS__, 'render_page' )
		);
	}

	/**
	 * The trail's layers, in words.
	 *
	 * @return array<string,string>
	 */
	private static function layer_labels(): array {
		return array(
			'home'    => \__( 'Home', 'sgs-blocks' ),
			'section' => \__( 'The section or parent page', 'sgs-blocks' ),
			'archive' => \__( 'The shop or blog page', 'sgs-blocks' ),
			'term'    => \__( 'The category or brand', 'sgs-blocks' ),
			'current' => \__( 'The page being viewed', 'sgs-blocks' ),
		);
	}

	/**
	 * Print a row of checkboxes or radio buttons.
	 *
	 * @param string               $type    `checkbox` or `radio`.
	 * @param string               $key     Key inside the option.
	 * @param string               $heading Row heading.
	 * @param array<string,string> $choices Value => label.
	 * @param string[]             $chosen  Chosen values.
	 * @param string               $help    Help text.
	 * @return void
	 */
	private static function choice_row( string $type, string $key, string $heading, array $choices, array $chosen, string $help ): void {
		$id   = 'sgs-breadcrumbs-' . \strtolower( $key );
		$name = Page_Breadcrumbs::OPTION . '[' . $key . ']' . ( 'checkbox' === $type ? '[]' : '' );
		echo '<tr><th scope="row" id="' . \esc_attr( $id ) . '">' . \esc_html( $heading ) . '</th>';
		echo '<td><fieldset aria-labelledby="' . \esc_attr( $id ) . '" aria-describedby="' . \esc_attr( $id ) . '-help">';
		if ( 'checkbox' === $type ) {
			// Sent even when every box is unticked, so "none" is saved as none.
			echo '<input type="hidden" name="' . \esc_attr( $name ) . '" value="" />';
		}
		foreach ( $choices as $value => $label ) {
			echo '<label><input type="' . \esc_attr( $type ) . '" name="' . \esc_attr( $name ) . '" value="' . \esc_attr( $value ) . '"';
			\checked( \in_array( (string) $value, $chosen, true ) );
			echo ' /> ' . \esc_html( $label ) . '</label><br />';
		}
		echo '</fieldset><p class="description" id="' . \esc_attr( $id ) . '-help">' . \esc_html( $help ) . '</p></td></tr>';
	}

	/**
	 * Print the settings page.
	 *
	 * @return void
	 */
	public static function render_page(): void {
		if ( ! \current_user_can( self::capability() ) ) {
			\wp_die( \esc_html__( 'You do not have permission to manage breadcrumbs.', 'sgs-blocks' ), '', array( 'response' => 403 ) );
		}
		$site = Page_Breadcrumbs::site();
		$look = \add_query_arg(
			array(
				'postType' => 'wp_template_part',
				'postId'   => \get_stylesheet() . '//' . Page_Breadcrumbs::PART,
				'canvas'   => 'edit',
			),
			\admin_url( 'site-editor.php' )
		);

		echo '<div class="wrap"><h1>' . \esc_html__( 'Breadcrumbs', 'sgs-blocks' ) . '</h1>';
		\settings_errors();
		echo '<p>' . \esc_html__( 'The trail that shows visitors where they are, such as Home / About / Careers.', 'sgs-blocks' ) . '</p>';
		echo '<form method="post" action="options.php">';
		\settings_fields( self::GROUP_KEY );
		echo '<table class="form-table" role="presentation">';
		self::choice_row(
			'radio',
			'mode',
			\__( 'Show breadcrumbs', 'sgs-blocks' ),
			array(
				Page_Breadcrumbs::MODE_AUTOMATIC => \__( 'Automatically, at the top of each page\'s first section', 'sgs-blocks' ),
				Page_Breadcrumbs::MODE_PLACED    => \__( 'Only where I place a Breadcrumbs block', 'sgs-blocks' ),
				Page_Breadcrumbs::MODE_OFF       => \__( 'Nowhere', 'sgs-blocks' ),
			),
			array( $site['mode'] ),
			\__( 'Automatic breadcrumbs also appear on pages you add later. They never show on the home page, or beside a Breadcrumbs block you placed yourself. "Nowhere" hides placed ones too.', 'sgs-blocks' )
		);
		self::choice_row(
			'checkbox',
			'types',
			\__( 'Automatic on', 'sgs-blocks' ),
			Page_Breadcrumbs::view_types(),
			$site['types'],
			\__( 'Used when breadcrumbs show automatically.', 'sgs-blocks' )
		);
		self::choice_row(
			'checkbox',
			'hideLayers',
			\__( 'Leave out', 'sgs-blocks' ),
			self::layer_labels(),
			$site['hideLayers'],
			\__( 'Ticked parts are left out of the breadcrumbs on every page. To leave one out of a single page, use the Breadcrumbs panel in that page\'s settings.', 'sgs-blocks' )
		);
		echo '<tr><th scope="row">' . \esc_html__( 'Look', 'sgs-blocks' ) . '</th><td>';
		if ( \wp_is_block_theme() ) {
			echo '<a class="button" href="' . \esc_url( $look ) . '">' . \esc_html__( 'Edit the look', 'sgs-blocks' ) . '</a>';
			echo '<p class="description">' . \esc_html__( 'Size, spacing, separator and colours, set once for the whole site. Colours you leave alone follow the text colour of the section the breadcrumbs sit in.', 'sgs-blocks' ) . '</p>';
		}
		echo '</td></tr></table>';
		\submit_button();
		echo '</form></div>';
	}
}
