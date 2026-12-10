<?php
/**
 * Lasan Marine for Software Engineering: an English section of four pages
 * (home, About, Capabilities, Products & Projects) with its own dark header
 * and footer. The pages use the "Software Engineering" template
 * (page-software.php) and the se-* blocks.
 *
 * Content: tools/content/80-se-*.en.json (keys se_home, se_about,
 * se_capabilities, se_products).
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const STARTER_FLEXIBLE_SE_TEMPLATE = 'page-software.php';

/** Is the current request one of the Software Engineering pages? */
function starter_flexible_is_se(): bool {
	return is_singular( 'page' ) && STARTER_FLEXIBLE_SE_TEMPLATE === get_page_template_slug( get_queried_object_id() );
}

/**
 * The section's menu, in order. Labels are fixed English; URLs follow the
 * pages' content keys, so a slug change does not break the menu.
 *
 * @return array<int, array{key: string, label: string, url: string}>
 */
function starter_flexible_se_nav(): array {
	$items = array(
		array( 'key' => 'se_about', 'label' => 'About' ),
		array( 'key' => 'se_capabilities', 'label' => 'Capabilities' ),
		array( 'key' => 'se_products', 'label' => 'Products & Projects' ),
	);
	foreach ( $items as $i => $item ) {
		$items[ $i ]['url'] = starter_flexible_content_page_url( $item['key'] );
	}
	return array_values( array_filter( $items, static fn( $item ) => '' !== $item['url'] ) );
}

add_filter(
	'body_class',
	static function ( array $classes ): array {
		if ( starter_flexible_is_se() ) {
			$classes[] = 'se-site';
		}
		return $classes;
	}
);

/*
 * The old software service pages (Vietnamese and English) now live here: a
 * permanent redirect keeps their links and search standing.
 */
add_action(
	'template_redirect',
	static function () {
		if ( is_preview() || ! in_array( $_SERVER['REQUEST_METHOD'] ?? 'GET', array( 'GET', 'HEAD' ), true ) ) {
			return;
		}
		$path = untrailingslashit( (string) wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ?? '/' ), PHP_URL_PATH ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		$old  = array( '/nang-luc/dich-vu-cntt', '/en/capabilities/software' );
		if ( ! in_array( $path, $old, true ) ) {
			return;
		}
		$target = starter_flexible_content_page_url( 'se_home' );
		if ( '' !== $target ) {
			wp_safe_redirect( $target, 301, 'Lasan Software Engineering' );
			exit;
		}
	},
	0
);

/**
 * Schema: each Software Engineering page describes the service it sells.
 *
 * @param array<int, array<string, mixed>> $graph Schema graph pieces.
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_se_schema( $graph ) {
	if ( ! is_array( $graph ) || ! starter_flexible_is_se() ) {
		return $graph;
	}
	$id      = get_queried_object_id();
	$url     = (string) get_permalink( $id );
	$graph[] = array(
		'@type'       => 'Service',
		'@id'         => $url . '#service',
		'name'        => wp_strip_all_tags( get_the_title( $id ) ),
		'serviceType' => 'Engineering software development',
		'description' => starter_flexible_seo_meta( $id, 'description' ),
		'url'         => $url,
		'provider'    => array( '@id' => home_url( '/#organization' ) ),
		'areaServed'  => 'Worldwide',
		'inLanguage'  => 'en',
		'audience'    => array(
			'@type'        => 'BusinessAudience',
			'audienceType' => 'Shipyards, naval architecture and marine engineering firms, engineering teams',
		),
	);
	return $graph;
}
add_filter( 'starter_flexible_schema_graph', 'starter_flexible_se_schema', 35 );

/**
 * Non-empty lines of a textarea.
 *
 * @return array<int, string>
 */
function starter_flexible_se_lines( $text ): array {
	return array_values( array_filter( array_map( 'trim', preg_split( '/\R/', (string) $text ) ?: array() ), 'strlen' ) );
}

/**
 * Paragraphs of a textarea (a blank line between them).
 *
 * @return array<int, string>
 */
function starter_flexible_se_paragraphs( $text ): array {
	return array_values( array_filter( array_map( 'trim', preg_split( '/\R\s*\R/', (string) $text ) ?: array() ), 'strlen' ) );
}

/**
 * One section button. Variants: solid (aqua), ghost (outlined), link.
 *
 * @param mixed  $link    ACF link.
 * @param string $variant solid|ghost|link.
 */
function starter_flexible_se_button( $link, string $variant = 'solid' ): string {
	$link = starter_flexible_link( $link );
	if ( '' === $link['url'] || '' === $link['label'] ) {
		return '';
	}
	$class = 'link' === $variant ? 'se-link' : 'se-btn' . ( 'ghost' === $variant ? ' se-btn--ghost' : '' );
	$attrs = '_blank' === $link['target'] ? ' target="_blank" rel="noopener"' : '';
	return sprintf(
		'<a class="%1$s" href="%2$s"%3$s><span>%4$s</span>%5$s</a>',
		esc_attr( $class ),
		esc_url( $link['url'] ),
		$attrs,
		esc_html( $link['label'] ),
		starter_flexible_icon( 'arrowUpRight', 'link' === $variant ? 15 : 17 )
	);
}
