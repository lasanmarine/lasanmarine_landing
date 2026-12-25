<?php
/**
 * Small helpers used across modules.
 *
 * @package Starter_Flexible
 * @since 1.0.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Return a stable version string for a local file (cache-busting).
 *
 * Falls back to theme version when the file doesn't exist.
 */
function starter_flexible_file_version( string $absolute_path ): string {
	if ( is_file( $absolute_path ) ) {
		return (string) filemtime( $absolute_path );
	}

	if ( defined( 'STARTER_FLEXIBLE_THEME_VERSION' ) ) {
		return (string) STARTER_FLEXIBLE_THEME_VERSION;
	}

	return '1.0.0';
}

function starter_flexible_get_option_field( string $key, $default = '' ) {
	if ( function_exists( 'get_field' ) ) {
		$value = get_field( $key, 'option' );
		if ( null !== $value && '' !== $value ) {
			return $value;
		}
	}

	return $default;
}

/**
 * Merge block classes from ACF field and editor-assigned className.
 */
function starter_flexible_merge_block_classes( ...$sources ): string {
	$classes = array();

	foreach ( $sources as $source ) {
		if ( ! is_string( $source ) || '' === trim( $source ) ) {
			continue;
		}

		$parts = preg_split( '/\s+/', trim( $source ) );
		if ( ! is_array( $parts ) ) {
			continue;
		}

		foreach ( $parts as $part ) {
			$part = sanitize_html_class( $part );
			if ( '' !== $part ) {
				$classes[] = $part;
			}
		}
	}

	$classes = array_values( array_unique( $classes ) );

	return implode( ' ', $classes );
}

/**
 * Power units shared by the converter and the shaft calculator. `factor`
 * converts a value in that unit to kW. CV (cheval vapeur) and PS
 * (Pferdestärke) are the same metric horsepower, hence the same factor.
 *
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_power_units(): array {
	return array(
		array( 'id' => 'kw', 'label' => 'kW', 'factor' => 1.0, 'is_default' => true ),
		array( 'id' => 'hp', 'label' => 'HP', 'factor' => 0.7457, 'is_default' => false ),
		array( 'id' => 'cv', 'label' => 'CV', 'factor' => 0.735499, 'is_default' => false ),
		array( 'id' => 'ps', 'label' => 'PS (mã lực)', 'factor' => 0.735499, 'is_default' => false ),
	);
}

/**
 * Propeller shaft materials and their K3: QCVN 91:2025/BNNMT, item 2.3.2,
 * Table 6/4, with each one's yield and tensile strength (N/mm²). Shared by the
 * Shaft Diameter tool and the Design Brief. Regulation figures, so they are
 * kept here and not in Site Settings.
 *
 * Briefs already sent and drafts carry the codes: never reuse one. VL-007 was
 * once "L<15m".
 *
 * @return array<int, array{code: string, name: string, yield: int, tensile: int, k3: float}>
 */
function starter_flexible_shaft_k3_table(): array {
	$row = static fn( string $code, string $name, int $yield, int $tensile, float $k3 ): array => compact( 'code', 'name', 'yield', 'tensile', 'k3' );

	return array(
		$row( 'VL-001', __( 'Thép các bon, thép các bon măng gan', 'starter-flexible' ), 200, 400, 119.7 ),
		$row( 'VL-008', __( 'Thép không rỉ 304L', 'starter-flexible' ), 175, 480, 104.0 ),
		$row( 'VL-002', __( 'Thép không rỉ 316', 'starter-flexible' ), 205, 520, 98.8 ),
		$row( 'VL-003', __( 'Thép không rỉ 431', 'starter-flexible' ), 675, 850, 89.3 ),
		$row( 'VL-004', __( 'Đồng măng gan', 'starter-flexible' ), 245, 510, 87.4 ),
		$row( 'VL-005', __( 'Đồng nhôm niken', 'starter-flexible' ), 390, 740, 80.7 ),
		$row( 'VL-009', __( 'Hợp kim đồng niken (Monel K400)', 'starter-flexible' ), 350, 550, 80.7 ),
		$row( 'VL-006', __( 'Hợp kim đồng niken (Monel K500)', 'starter-flexible' ), 690, 960, 67.5 ),
	);
}

function starter_flexible_build_module_class( string $base_class, string $custom_class = '' ): string {
	$merged = starter_flexible_merge_block_classes( $base_class, $custom_class );

	return '' !== $merged ? $merged : $base_class;
}

function starter_flexible_render_hero_button( array $link, string $variant, string $icon ): void {
	if ( empty( $link ) ) {
		return;
	}
	// A phone link reads as a call: phone icon instead of an arrow.
	if ( 0 === strpos( (string) $link['url'], 'tel:' ) ) {
		$icon = 'phone';
	}
	get_template_part( 'template-parts/components/button', null, array(
		'href' => $link['url'], 'label' => $link['label'], 'size' => 'lg',
		'variant' => $variant, 'icon' => $icon,
		'attrs' => '_blank' === $link['target'] ? array( 'target' => '_blank', 'rel' => 'noopener' ) : array(),
	) );
}

/**
 * Return normalized block fields shared by all flexible blocks.
 */
function starter_flexible_get_block_fields( array $block ): array {
	$fields = function_exists( 'get_fields' ) ? get_fields() : array();
	$fields = is_array( $fields ) ? $fields : array();

	unset( $fields['full_html'] );

	$block_slug = str_replace( 'acf/', '', (string) ( $block['name'] ?? '' ) );
	if ( '' !== $block_slug ) {
		$field_defs = starter_flexible_get_block_field_definitions( $block_slug );
		if ( $field_defs ) {
			$fields = array_replace(
				starter_flexible_extract_block_data_fields( $block, $field_defs ),
				$fields
			);
		}

	}

	$fields['custom_class'] = starter_flexible_merge_block_classes(
		isset( $fields['custom_class'] ) ? (string) $fields['custom_class'] : '',
		isset( $block['className'] ) ? (string) $block['className'] : ''
	);

	return $fields;
}

/**
 * Load top-level ACF field definitions for a block from its JSON config.
 *
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_get_block_field_definitions( string $block_slug ): array {
	$theme_dir   = defined( 'STARTER_FLEXIBLE_THEME_DIR' ) ? STARTER_FLEXIBLE_THEME_DIR : get_template_directory();
	$block_dir   = $theme_dir . '/blocks/' . $block_slug;
	$json_files  = glob( $block_dir . '/*.json' );

	if ( ! is_array( $json_files ) ) {
		return array();
	}

	foreach ( $json_files as $json_file ) {
		if ( 'block.json' === basename( $json_file ) || ! is_file( $json_file ) ) {
			continue;
		}

		$json = file_get_contents( $json_file );
		if ( false === $json ) {
			continue;
		}

		$config = json_decode( $json, true );
		if ( ! is_array( $config ) || empty( $config['fields'] ) || ! is_array( $config['fields'] ) ) {
			continue;
		}

		return $config['fields'];
	}

	return array();
}

/**
 * Extract current editor block data, including repeater rows, from $block['data'].
 *
 * @param array<int, array<string, mixed>> $field_defs Top-level field definitions.
 *
 * @return array<string, mixed>
 */
function starter_flexible_extract_block_data_fields( array $block, array $field_defs ): array {
	$block_data = isset( $block['data'] ) && is_array( $block['data'] ) ? $block['data'] : array();
	if ( ! $block_data ) {
		return array();
	}

	$extracted = array();

	foreach ( $field_defs as $field_def ) {
		$name = isset( $field_def['name'] ) ? (string) $field_def['name'] : '';
		$type = isset( $field_def['type'] ) ? (string) $field_def['type'] : '';

		if ( '' === $name ) {
			continue;
		}

		if ( 'repeater' === $type ) {
			if ( array_key_exists( $name, $block_data ) || starter_flexible_block_data_has_repeater_rows( $block_data, $name ) ) {
				$extracted[ $name ] = starter_flexible_extract_repeater_block_data( $block_data, $field_def );
			}
			continue;
		}

		if ( array_key_exists( $name, $block_data ) ) {
			$extracted[ $name ] = $block_data[ $name ];
		}
	}

	return $extracted;
}

function starter_flexible_block_data_has_repeater_rows( array $block_data, string $field_name ): bool {
	foreach ( $block_data as $key => $value ) {
		if ( ! is_string( $key ) ) {
			continue;
		}

		if ( 0 === strpos( $key, $field_name . '_' ) ) {
			return true;
		}
	}

	return false;
}

/**
 * @param array<string, mixed> $block_data
 * @param array<string, mixed> $field_def
 *
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_extract_repeater_block_data( array $block_data, array $field_def ): array {
	$name       = isset( $field_def['name'] ) ? (string) $field_def['name'] : '';
	$sub_fields = isset( $field_def['sub_fields'] ) && is_array( $field_def['sub_fields'] ) ? $field_def['sub_fields'] : array();

	if ( '' === $name ) {
		return array();
	}

	if ( isset( $block_data[ $name ] ) && is_array( $block_data[ $name ] ) ) {
		return $block_data[ $name ];
	}

	$row_count = isset( $block_data[ $name ] ) ? absint( $block_data[ $name ] ) : 0;
	$rows      = array();

	for ( $index = 0; $index < $row_count; $index++ ) {
		$row = array();

		foreach ( $sub_fields as $sub_field ) {
			$sub_name = isset( $sub_field['name'] ) ? (string) $sub_field['name'] : '';
			if ( '' === $sub_name ) {
				continue;
			}

			$compound_key = $name . '_' . $index . '_' . $sub_name;
			if ( array_key_exists( $compound_key, $block_data ) ) {
				$row[ $sub_name ] = $block_data[ $compound_key ];
			}
		}

		if ( $row ) {
			$rows[] = $row;
		}
	}

	return $rows;
}

/**
 * Recursively find files by extension inside a directory (no SPL iterators).
 *
 * @param string   $dir        Absolute directory path.
 * @param string[] $extensions Lowercase extensions without dot (e.g. ['js','css']).
 *
 * @return string[] Absolute paths.
 */
function starter_flexible_find_files_recursive( string $dir, array $extensions ): array {
	if ( ! is_dir( $dir ) ) {
		return array();
	}

	$extensions = array_values(
		array_filter(
			array_map( 'strtolower', $extensions ),
			static function ( $ext ) {
				return is_string( $ext ) && '' !== $ext;
			}
		)
	);

	$result = array();
	$items  = scandir( $dir );

	if ( false === $items ) {
		return array();
	}

	foreach ( $items as $item ) {
		if ( '.' === $item || '..' === $item ) {
			continue;
		}

		$path = $dir . '/' . $item;

		if ( is_dir( $path ) ) {
			$result = array_merge( $result, starter_flexible_find_files_recursive( $path, $extensions ) );
			continue;
		}

		if ( ! is_file( $path ) ) {
			continue;
		}

		$ext = strtolower( pathinfo( $path, PATHINFO_EXTENSION ) );
		if ( in_array( $ext, $extensions, true ) ) {
			$result[] = $path;
		}
	}

	return $result;
}

/**
 * Decorate the first HTML tag of a block's rendered markup (the module wrapper
 * that carries $data->module_class): add the per-module `lasanmarine-<slug>`
 * hook class and, when set, the Padding Top / Padding Bottom inline style.
 */
function starter_flexible_decorate_module_markup( string $html, string $block_slug, string $style_attr ): string {
	$hook_class = '' !== $block_slug ? 'lasanmarine-' . sanitize_html_class( $block_slug ) : '';

	if ( '' === $hook_class && '' === $style_attr ) {
		return $html;
	}

	return preg_replace_callback(
		'/<[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*?)?>/',
		static function ( array $m ) use ( $hook_class, $style_attr ) {
			$tag = $m[0];

			if ( '' !== $hook_class ) {
				if ( preg_match( '/\sclass=("|\')(.*?)\1/', $tag, $c ) ) {
					$tag = str_replace(
						$c[0],
						' class=' . $c[1] . trim( $c[2] . ' ' . $hook_class ) . $c[1],
						$tag
					);
				} else {
					$tag = substr( $tag, 0, -1 ) . ' class="' . $hook_class . '">';
				}
			}

			return substr( $tag, 0, -1 ) . $style_attr . '>';
		},
		$html,
		1
	);
}

/**
 * The URL of a page by the stable key the content CLI stores on it, so links
 * in templates survive a slug change.
 *
 * @param string $key           e.g. "projects".
 * @param string $fallback_slug Used when nothing carries the key.
 */
function starter_flexible_content_page_url( string $key, string $fallback_slug = '' ): string {
	$found = get_posts(
		array(
			'post_type'      => 'page',
			'post_status'    => 'publish',
			'posts_per_page' => 1,
			'fields'         => 'ids',
			'meta_key'       => '_lasan_content_key', // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'     => $key,                 // phpcs:ignore WordPress.DB.SlowDBQuery
			'lang'           => '',                   // Polylang: any language, filtered below.
		)
	);

	if ( ! $found && '' !== $fallback_slug ) {
		$page  = get_page_by_path( $fallback_slug );
		$found = $page ? array( $page->ID ) : array();
	}
	if ( ! $found ) {
		return '';
	}

	$id = (int) $found[0];
	if ( function_exists( 'pll_get_post' ) ) {
		$translated = pll_get_post( $id );
		if ( $translated ) {
			$id = (int) $translated;
		}
	}

	return (string) get_permalink( $id );
}

/**
 * Claim the page's one "largest contentful paint" image slot.
 *
 * Returns true the first time it is asked on a request and false after: the
 * first picture drawn (a hero, a page hero, a post photograph or the first card
 * of a listing) is fetched eagerly at high priority, everything after it lazily.
 */
function starter_flexible_claim_lcp(): bool {
	static $claimed = false;
	if ( $claimed ) {
		return false;
	}
	$claimed = true;
	return true;
}

/**
 * Loading attributes for an image, depending on whether it is the page's first.
 *
 * @param array<string, string> $attrs Extra attributes to merge in.
 * @return array<string, string>
 */
function starter_flexible_image_priority_attrs( array $attrs = array() ): array {
	$first = starter_flexible_claim_lcp();

	return array_merge(
		array(
			'loading'       => $first ? 'eager' : 'lazy',
			'fetchpriority' => $first ? 'high' : 'auto',
			'decoding'      => 'async',
		),
		$attrs
	);
}

/**
 * The media library ID behind an uploads URL, including a resized copy's URL
 * (`name-1024x768.jpg`) and a big image's `-scaled` original. 0 when the file
 * is not a library attachment. Remembered for the request.
 */
function starter_flexible_attachment_id_from_url( string $url ): int {
	static $cache = array();
	if ( isset( $cache[ $url ] ) ) {
		return $cache[ $url ];
	}

	$uploads = wp_get_upload_dir();
	if ( '' === $url || ! str_starts_with( $url, (string) $uploads['baseurl'] ) ) {
		return $cache[ $url ] = 0; // phpcs:ignore Squiz.PHP.DisallowMultipleAssignments
	}

	$id = attachment_url_to_postid( $url );
	if ( ! $id ) {
		$original = (string) preg_replace( '/-\d+x\d+(\.[a-z0-9]+)$/i', '$1', $url );
		$id       = attachment_url_to_postid( $original );
		if ( ! $id ) {
			$id = attachment_url_to_postid( (string) preg_replace( '/(\.[a-z0-9]+)$/i', '-scaled$1', $original ) );
		}
	}

	return $cache[ $url ] = (int) $id; // phpcs:ignore Squiz.PHP.DisallowMultipleAssignments
}
