<?php
/**
 * Admin settings page for SGS Forms.
 *
 * Holds the webhook URL (stored server-side in wp_options, never exposed to the REST API). Submissions have their own
 * screen: Form_Submissions_Admin.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

class Form_Admin {

	/**
	 * Register admin hooks.
	 */
	public static function register(): void {
		add_action( 'admin_menu', [ __CLASS__, 'add_menu_page' ] );
		add_action( 'admin_init', [ __CLASS__, 'register_settings' ] );
	}

	/**
	 * Add settings page under Settings menu.
	 */
	public static function add_menu_page(): void {
		add_options_page(
			__( 'SGS Forms', 'sgs-blocks' ),
			__( 'SGS Forms', 'sgs-blocks' ),
			'manage_options',
			'sgs-forms',
			[ __CLASS__, 'render_settings_page' ]
		);
	}

	/**
	 * Register settings with the Settings API.
	 */
	public static function register_settings(): void {
		register_setting(
			'sgs_forms_settings',
			'sgs_n8n_webhook_url',
			[
				'type'              => 'string',
				'sanitize_callback' => [ __CLASS__, 'sanitise_webhook_url' ],
				'default'           => '',
			]
		);

		add_settings_section(
			'sgs_forms_webhook',
			__( 'Webhook Configuration', 'sgs-blocks' ),
			[ __CLASS__, 'render_webhook_section' ],
			'sgs-forms'
		);

		add_settings_field(
			'sgs_n8n_webhook_url',
			__( 'N8N Webhook URL', 'sgs-blocks' ),
			[ __CLASS__, 'render_webhook_field' ],
			'sgs-forms',
			'sgs_forms_webhook'
		);
	}

	/**
	 * Sanitise and validate the webhook URL.
	 *
	 * Only HTTPS URLs are accepted.
	 *
	 * @param string $value Raw input.
	 * @return string Sanitised URL or empty string.
	 */
	public static function sanitise_webhook_url( string $value ): string {
		$url = esc_url_raw( trim( $value ), [ 'https' ] );

		if ( $url && 'https' !== wp_parse_url( $url, PHP_URL_SCHEME ) ) {
			add_settings_error(
				'sgs_n8n_webhook_url',
				'invalid_scheme',
				__( 'Webhook URL must use HTTPS.', 'sgs-blocks' )
			);
			return '';
		}

		return $url;
	}

	/**
	 * Render the webhook settings section description.
	 */
	public static function render_webhook_section(): void {
		echo '<p>' . esc_html__(
			'Configure the webhook endpoint for form submission notifications. This URL is stored securely on the server and never exposed to visitors.',
			'sgs-blocks'
		) . '</p>';
	}

	/**
	 * Render the webhook URL input field.
	 */
	public static function render_webhook_field(): void {
		$value = get_option( 'sgs_n8n_webhook_url', '' );
		printf(
			'<input type="url" name="sgs_n8n_webhook_url" value="%s" class="regular-text" placeholder="https://n8n.example.com/webhook/..." />',
			esc_attr( $value )
		);
		echo '<p class="description">' . esc_html__(
			'All forms will send notifications to this URL. Leave empty to disable webhooks.',
			'sgs-blocks'
		) . '</p>';
	}

	/**
	 * Render the settings page.
	 */
	public static function render_settings_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		echo '<div class="wrap">';
		echo '<h1>' . esc_html( get_admin_page_title() ) . '</h1>';

		// Settings form.
		echo '<form action="options.php" method="post">';
		settings_fields( 'sgs_forms_settings' );
		do_settings_sections( 'sgs-forms' );
		submit_button();
		echo '</form>';

		echo '<p><a href="' . esc_url( Form_Submissions_Admin::list_url() ) . '">' . esc_html__( 'See form submissions', 'sgs-blocks' ) . '</a></p>';

		echo '</div>';
	}
}
