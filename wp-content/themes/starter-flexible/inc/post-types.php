<?php
/**
 * Custom post types.
 *
 * Projects are their own post type rather than repeater rows on a page: each
 * vessel has a spec sheet, photographs and a page of its own, and the same
 * record is listed from several places.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The Projects post type plus the two axes every vessel is filed under.
 *
 * `has_archive` is off on purpose: the curated /du-an/ page is the index, and
 * it lists projects through the Project Index block.
 */
function starter_flexible_register_project_post_type(): void {
	register_post_type(
		'project',
		array(
			'labels'        => array(
				'name'               => __( 'Dự án', 'starter-flexible' ),
				'singular_name'      => __( 'Dự án', 'starter-flexible' ),
				'add_new'            => __( 'Thêm dự án', 'starter-flexible' ),
				'add_new_item'       => __( 'Thêm dự án mới', 'starter-flexible' ),
				'edit_item'          => __( 'Sửa dự án', 'starter-flexible' ),
				'new_item'           => __( 'Dự án mới', 'starter-flexible' ),
				'view_item'          => __( 'Xem dự án', 'starter-flexible' ),
				'search_items'       => __( 'Tìm dự án', 'starter-flexible' ),
				'not_found'          => __( 'Chưa có dự án nào.', 'starter-flexible' ),
				'not_found_in_trash' => __( 'Không có dự án trong thùng rác.', 'starter-flexible' ),
				'all_items'          => __( 'Tất cả dự án', 'starter-flexible' ),
				'menu_name'          => __( 'Dự án', 'starter-flexible' ),
			),
			'public'        => true,
			'has_archive'   => false,
			'menu_icon'     => 'dashicons-visibility',
			'menu_position' => 21,
			// No body editor: a project is entered field by field (inc/fields/
			// project.json), with the excerpt as its overview paragraph.
			'supports'      => array( 'title', 'thumbnail', 'excerpt', 'page-attributes', 'revisions' ),
			'rewrite'       => array( 'slug' => 'du-an', 'with_front' => false ),
			'show_in_rest'  => true,
			'hierarchical'  => false,
		)
	);

	$shared = array(
		'public'            => true,
		'hierarchical'      => true,
		'show_admin_column' => true,
		'show_in_rest'      => true,
	);

	register_taxonomy(
		'project_material',
		'project',
		array_merge(
			$shared,
			array(
				'labels'  => array(
					'name'          => __( 'Vật liệu', 'starter-flexible' ),
					'singular_name' => __( 'Vật liệu', 'starter-flexible' ),
					'menu_name'     => __( 'Vật liệu', 'starter-flexible' ),
				),
				'rewrite' => array( 'slug' => 'vat-lieu', 'with_front' => false ),
			)
		)
	);

	register_taxonomy(
		'project_use',
		'project',
		array_merge(
			$shared,
			array(
				'labels'  => array(
					'name'          => __( 'Công dụng', 'starter-flexible' ),
					'singular_name' => __( 'Công dụng', 'starter-flexible' ),
					'menu_name'     => __( 'Công dụng', 'starter-flexible' ),
				),
				'rewrite' => array( 'slug' => 'cong-dung', 'with_front' => false ),
			)
		)
	);

	// The kind of work LASAN MARINE did on the vessel — what the projects page
	// filters by. Not browsable on its own, so no archive or URL.
	register_taxonomy(
		'project_work',
		'project',
		array_merge(
			$shared,
			array(
				'labels'             => array(
					'name'          => __( 'Loại công việc', 'starter-flexible' ),
					'singular_name' => __( 'Loại công việc', 'starter-flexible' ),
					'menu_name'     => __( 'Loại công việc', 'starter-flexible' ),
				),
				'public'             => false,
				'publicly_queryable' => false,
				'show_ui'            => true,
				'rewrite'            => false,
			)
		)
	);
}
add_action( 'init', 'starter_flexible_register_project_post_type' );

/*
 * The project screen is a form, not a page builder: the classic edit screen
 * with the spec fields under the name, the overview, the picture and the
 * three filing axes — no block editor.
 */
add_filter(
	'use_block_editor_for_post_type',
	static fn( $use, $post_type ) => in_array( $post_type, array( 'project', 'post' ), true ) ? false : $use,
	10,
	2
);

/*
 * Posts are entered as a form too: the title, the key points (field group
 * inc/fields/post.json), the article body in the classic editor, then the
 * lead paragraph. The block markup already in a post's body is kept and
 * still rendered as blocks.
 */
// The overview / lead boxes are part of the form: never folded away in
// Screen Options (WordPress hides the excerpt box by default).
add_filter(
	'hidden_meta_boxes',
	static function ( $hidden, $screen ) {
		return ( $screen instanceof WP_Screen && in_array( $screen->post_type, array( 'post', 'project' ), true ) )
			? array_values( array_diff( (array) $hidden, array( 'postexcerpt', 'acf-group_post', 'acf-group_project' ) ) )
			: $hidden;
	},
	10,
	2
);
/*
 * The classic editor keeps the body's own <p> tags. Its default (wpautop)
 * strips them on save and expects them back when the post is shown, but a
 * body written as blocks is shown without that step, so its paragraphs would
 * run together.
 */
add_filter(
	'wp_editor_settings',
	static function ( $settings, $editor_id ) {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( 'content' === $editor_id && $screen && 'post' === $screen->post_type ) {
			$settings['wpautop'] = false;
		}
		return $settings;
	},
	10,
	2
);
add_action(
	'add_meta_boxes_post',
	static function () {
		remove_meta_box( 'postexcerpt', 'post', 'normal' );
		add_meta_box(
			'postexcerpt',
			__( 'Sapo (đoạn mở đầu, hiện dưới tiêu đề bài)', 'starter-flexible' ),
			'post_excerpt_meta_box',
			'post',
			'normal',
			'high'
		);
	}
);
add_filter(
	'enter_title_here',
	static fn( $text, $post ) => ( $post instanceof WP_Post && 'project' === $post->post_type ) ? __( 'Tên dự án, ví dụ: Tàu cá vỏ thép NA-95678-TS', 'starter-flexible' ) : $text,
	10,
	2
);
add_action(
	'add_meta_boxes_project',
	static function () {
		// The excerpt is the overview paragraph on the project page.
		remove_meta_box( 'postexcerpt', 'project', 'normal' );
		add_meta_box(
			'postexcerpt',
			__( 'Tổng quan dự án (hiện ở đầu trang dự án)', 'starter-flexible' ),
			'post_excerpt_meta_box',
			'project',
			'normal',
			'high'
		);
		remove_meta_box( 'pageparentdiv', 'project', 'side' );
		add_meta_box( 'pageparentdiv', __( 'Thứ tự hiển thị', 'starter-flexible' ), 'page_attributes_meta_box', 'project', 'side', 'low' );
	}
);

/**
 * Field groups that belong to post types rather than blocks, read from
 * inc/fields/*.json so the CLI and the editor share one definition.
 */
function starter_flexible_load_post_type_field_groups(): void {
	if ( ! function_exists( 'acf_add_local_field_group' ) ) {
		return;
	}

	foreach ( (array) glob( __DIR__ . '/fields/*.json' ) as $file ) {
		$group = json_decode( (string) file_get_contents( (string) $file ), true );
		if ( is_array( $group ) && ! empty( $group['key'] ) ) {
			acf_add_local_field_group( $group );
		}
	}
}
add_action( 'acf/init', 'starter_flexible_load_post_type_field_groups' );

/**
 * Rewrite rules are only regenerated when the registered types change, so the
 * stored signature is compared on every load and flushed once when it moves.
 */
function starter_flexible_maybe_flush_rewrites(): void {
	$signature = 'project:du-an|vat-lieu|cong-dung:v1';
	if ( get_option( 'starter_flexible_rewrite_signature' ) === $signature ) {
		return;
	}
	flush_rewrite_rules( false );
	update_option( 'starter_flexible_rewrite_signature', $signature );
}
add_action( 'init', 'starter_flexible_maybe_flush_rewrites', 20 );

/**
 * One project prepared for a card: the fields every listing needs, already
 * formatted, so templates and blocks do not each re-implement the maths.
 *
 * @return array<string, mixed>
 */
/**
 * A one-item-per-line text field as a list of its non-empty lines.
 *
 * @param string $text Field value.
 * @return string[]
 */
function starter_flexible_project_lines( string $text ): array {
	return array_values( array_filter( array_map( 'trim', preg_split( '/\R/', $text ) ) ) );
}

function starter_flexible_project_card( WP_Post $post ): array {
	$field = static function ( string $name ) use ( $post ) {
		return function_exists( 'get_field' ) ? get_field( $name, $post->ID ) : get_post_meta( $post->ID, $name, true );
	};

	$number = static function ( $value, int $decimals = 2 ): string {
		return ( null === $value || '' === $value ) ? '' : number_format( (float) $value, $decimals, ',', '.' );
	};

	$dims = array_filter( array( $number( $field( 'lmax' ) ), $number( $field( 'bmax' ) ), $number( $field( 'depth' ) ) ) );
	$dims_str = $dims ? implode( ' × ', $dims ) . ' m' : '';
	$tonnage_str = '' !== $number( $field( 'tonnage' ) ) ? $number( $field( 'tonnage' ) ) . ' T' : '';
	$power_str = '' !== $number( $field( 'power_kw' ), 0 ) ? $number( $field( 'power_kw' ), 0 ) . ' kW' : '';
	$meta = array_filter( array( $dims_str, $tonnage_str, $power_str ) );

	$materials = wp_get_post_terms( $post->ID, 'project_material', array( 'fields' => 'names' ) );
	$uses      = wp_get_post_terms( $post->ID, 'project_use', array( 'fields' => 'names' ) );
	$tags      = array_merge( is_array( $uses ) ? $uses : array(), is_array( $materials ) ? $materials : array() );
	$works     = wp_get_post_terms( $post->ID, 'project_work', array( 'fields' => 'names' ) );
	$scope     = starter_flexible_project_lines( (string) $field( 'scope' ) );

	$image_id = (int) get_post_thumbnail_id( $post->ID );

	return array(
		'id'          => (int) $post->ID,
		'title'       => get_the_title( $post ),
		'url'         => (string) get_permalink( $post ),
		'image_url'   => $image_id ? (string) wp_get_attachment_image_url( $image_id, 'large' ) : '',
		'placeholder' => (string) ( $field( 'vessel_no' ) ?: get_the_title( $post ) ),
		'tag'         => implode( ' · ', $tags ),
		'dims'        => $dims_str,
		'tonnage'     => $tonnage_str,
		'power'       => $power_str,
		'materials_str' => is_array( $materials ) ? implode( ', ', $materials ) : '',
		'uses_str'      => is_array( $uses ) ? implode( ', ', $uses ) : '',
		'meta'        => implode( ' · ', $meta ),
		'region'      => (string) $field( 'region' ),
		'location'    => (string) $field( 'location' ),
		'year'        => (string) $field( 'year' ),
		'status'      => (string) $field( 'status' ),
		'work'        => is_array( $works ) ? implode( ' · ', $works ) : '',
		'scope'       => implode( ' · ', array_slice( $scope, 0, 3 ) ),
		'works'       => array_values( (array) wp_get_post_terms( $post->ID, 'project_work', array( 'fields' => 'slugs' ) ) ),
		'materials'   => array_values( (array) wp_get_post_terms( $post->ID, 'project_material', array( 'fields' => 'slugs' ) ) ),
		'uses'        => array_values( (array) wp_get_post_terms( $post->ID, 'project_use', array( 'fields' => 'slugs' ) ) ),
	);
}

/**
 * The spec sheet rows for one project, skipping whatever was left blank.
 *
 * @return array<int, array<string, string>>
 */
function starter_flexible_project_specs( int $post_id ): array {
	$field = static function ( string $name ) use ( $post_id ) {
		return function_exists( 'get_field' ) ? get_field( $name, $post_id ) : get_post_meta( $post_id, $name, true );
	};
	$number = static function ( $value, int $decimals = 2 ): string {
		return ( null === $value || '' === $value ) ? '' : number_format( (float) $value, $decimals, ',', '.' );
	};

	$materials = wp_get_post_terms( $post_id, 'project_material', array( 'fields' => 'names' ) );
	$uses      = wp_get_post_terms( $post_id, 'project_use', array( 'fields' => 'names' ) );

	$rows = array(
		array( 'label' => __( 'Tên tàu', 'starter-flexible' ), 'value' => (string) $field( 'vessel_name' ) ),
		array( 'label' => __( 'Số hiệu tàu', 'starter-flexible' ), 'value' => (string) $field( 'vessel_no' ) ),
		array( 'label' => __( 'Số ĐKHC / Số đăng kiểm', 'starter-flexible' ), 'value' => (string) $field( 'registry' ) ),
		array( 'label' => __( 'Loại thiết kế', 'starter-flexible' ), 'value' => (string) $field( 'design_type' ) ),
		array( 'label' => __( 'Vật liệu', 'starter-flexible' ), 'value' => is_array( $materials ) ? implode( ', ', $materials ) : '' ),
		array( 'label' => __( 'Công dụng', 'starter-flexible' ), 'value' => is_array( $uses ) ? implode( ', ', $uses ) : '' ),
		array( 'label' => __( 'Lmax', 'starter-flexible' ), 'value' => '' !== $number( $field( 'lmax' ) ) ? $number( $field( 'lmax' ) ) . ' m' : '' ),
		array( 'label' => __( 'Bmax', 'starter-flexible' ), 'value' => '' !== $number( $field( 'bmax' ) ) ? $number( $field( 'bmax' ) ) . ' m' : '' ),
		array( 'label' => __( 'Chiều cao mạn D', 'starter-flexible' ), 'value' => '' !== $number( $field( 'depth' ) ) ? $number( $field( 'depth' ) ) . ' m' : '' ),
		array( 'label' => __( 'Trọng tải', 'starter-flexible' ), 'value' => '' !== $number( $field( 'tonnage' ) ) ? $number( $field( 'tonnage' ) ) . ' T' : '' ),
		array( 'label' => __( 'Công suất máy chính', 'starter-flexible' ), 'value' => '' !== $number( $field( 'power_kw' ), 0 ) ? $number( $field( 'power_kw' ), 0 ) . ' kW' : '' ),
		array( 'label' => __( 'Vùng hoạt động', 'starter-flexible' ), 'value' => (string) $field( 'region' ) ),
		array( 'label' => __( 'Địa phương', 'starter-flexible' ), 'value' => (string) $field( 'location' ) ),
		array( 'label' => __( 'Năm thực hiện', 'starter-flexible' ), 'value' => (string) $field( 'year' ) ),
		array( 'label' => __( 'Trạng thái', 'starter-flexible' ), 'value' => (string) $field( 'status' ) ),
	);

	return array_values( array_filter( $rows, static fn( array $row ): bool => '' !== trim( $row['value'] ) ) );
}
