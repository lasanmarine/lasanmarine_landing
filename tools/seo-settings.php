<?php
/**
 * SEO settings that are not page content (re-runnable, local or server).
 * The site's SEO plugin is SEOPress (free); Yoast SEO is gone.
 *
 *   php tools/seo-settings.php [--dry-run] [--purge-yoast]
 *   WP_PATH=/home/lasanmarinecom/lasanmarine.com WP_HOME=https://lasanmarine.com php ~/lasan-tools/seo-settings.php
 *
 * - Social profiles (TikTok, YouTube): footer, menu panel, schema sameAs.
 * - Site name "Công ty TNHH Lasan Marine" (Settings → General), English
 *   "Lasan Marine Co., Ltd." through Polylang's string translations: it is
 *   %%sitetitle%% in every title and og:site_name.
 * - Titles "<content> | <company>"; search and 404 out of the index; no
 *   author or date archives (one author: they repeat the blog).
 * - Sitemap /sitemaps.xml: pages, posts, projects, post categories.
 * - Open Graph and X cards with the site's social card as the fallback image.
 * - One JSON-LD @graph (the theme fills it: inc/seo-head.php). SEOPress's own
 *   knowledge-graph node is off; the theme's Organization replaces it.
 * - Modules the site does not use stay off: analytics (Complianz handles
 *   consent), instant indexing, llms.txt (the theme writes its own), AI,
 *   404 log, bot, Dublin Core, URL inspection.
 * - Every page's SEO title and description copied into SEOPress's fields from
 *   the theme's own keys (`_lasan_meta_*`, written by tools/content), else
 *   from the ones Yoast left (`_yoast_wpseo_*`).
 * - --purge-yoast: delete Yoast's options, tables and post meta (only once the
 *   SEOPress output is checked).
 *
 * @package Starter_Flexible
 */

if ( 'cli' !== PHP_SAPI ) {
	exit( 1 );
}

$home = (string) ( getenv( 'WP_HOME' ) ?: 'http://localhost' );
$_SERVER['HTTP_HOST']   = $_SERVER['HTTP_HOST'] ?? ( parse_url( $home, PHP_URL_HOST ) . ( parse_url( $home, PHP_URL_PORT ) ? ':' . parse_url( $home, PHP_URL_PORT ) : '' ) );
$_SERVER['REQUEST_URI'] = '/';
if ( str_starts_with( $home, 'https://' ) ) {
	$_SERVER['HTTPS'] = 'on';
}
error_reporting( E_ALL & ~E_DEPRECATED & ~E_NOTICE & ~E_WARNING );
require ( getenv( 'WP_PATH' ) ?: dirname( __DIR__ ) ) . '/wp-load.php';

$dry   = in_array( '--dry-run', $argv, true );
$purge = in_array( '--purge-yoast', $argv, true );

if ( ! defined( 'SEOPRESS_VERSION' ) ) {
	fwrite( STDERR, "SEOPress chưa bật.\n" );
	exit( 1 );
}

$company    = 'Công ty TNHH Lasan Marine';
$company_en = 'Lasan Marine Co., Ltd.';
$tail       = ' %%sep%% %%sitetitle%%';

/** Merge $values into the option $name and report what changes. */
function lasan_seo_set( string $name, array $values, bool $dry ): void {
	$current = (array) get_option( $name, array() );
	$next    = array_replace( $current, $values );
	foreach ( $values as $k => $v ) {
		if ( ( $current[ $k ] ?? null ) !== $v ) {
			printf( "  %s[%s] = %s\n", $name, $k, is_scalar( $v ) ? (string) $v : wp_json_encode( $v, JSON_UNESCAPED_UNICODE ) );
		}
	}
	if ( ! $dry ) {
		update_option( $name, $next );
	}
}

// Modules.
$toggle = array();
foreach ( array( 'titles', 'xml-sitemap', 'social', 'advanced' ) as $on ) {
	$toggle[ 'toggle-' . $on ] = '1';
}
foreach ( array( 'google-analytics', 'instant-indexing', 'dublin-core', 'local-business', 'rich-snippets', 'breadcrumbs', 'robots', 'llms', '404', 'bot', 'inspect-url', 'ai' ) as $off ) {
	$toggle[ 'toggle-' . $off ] = '0';
}
lasan_seo_set( 'seopress_toggle', $toggle, $dry );

// Titles and robots.
$single = array();
foreach ( array( 'post', 'page', 'project' ) as $type ) {
	$single[ $type ] = array(
		'title'       => '%%post_title%%' . $tail,
		'description' => '%%post_excerpt%%',
	);
}
$tax = array(
	'category'         => array( 'title' => '%%_category_title%%' . $tail, 'description' => '%%_category_description%%' ),
	'post_tag'         => array( 'title' => '%%tag_title%%' . $tail, 'description' => '%%tag_description%%', 'noindex' => '1' ),
	'post_format'      => array( 'title' => '%%term_title%%' . $tail, 'description' => '', 'noindex' => '1' ),
	'project_material' => array( 'title' => 'Dự án tàu vỏ %%term_title%%' . $tail, 'description' => '%%term_description%%' ),
	'project_use'      => array( 'title' => 'Dự án tàu %%term_title%%' . $tail, 'description' => '%%term_description%%' ),
	'project_work'     => array( 'title' => '%%term_title%%' . $tail, 'description' => '%%term_description%%' ),
);
if ( taxonomy_exists( 'wpa-stats-type' ) ) {
	$tax['wpa-stats-type'] = array( 'title' => '%%term_title%%' . $tail, 'description' => '', 'noindex' => '1' );
}
lasan_seo_set(
	'seopress_titles_option_name',
	array(
		'seopress_titles_sep'                           => '|',
		'seopress_titles_home_site_title'               => '%%sitetitle%%',
		'seopress_titles_home_site_title_alt'           => 'Lasan Marine',
		'seopress_titles_home_site_desc'                => '',
		'seopress_titles_single_titles'                 => $single,
		'seopress_titles_tax_titles'                    => $tax,
		'seopress_titles_archives_author_disable'       => '1',
		'seopress_titles_archives_author_noindex'       => '1',
		'seopress_titles_archives_date_disable'         => '1',
		'seopress_titles_archives_date_noindex'         => '1',
		'seopress_titles_archives_search_title'         => 'Tìm kiếm: %%search_keywords%%' . $tail,
		'seopress_titles_archives_search_title_noindex' => '1',
		'seopress_titles_archives_404_title'            => 'Không tìm thấy trang' . $tail,
		'seopress_titles_attachments_noindex'           => '1',
		'seopress_titles_paged_rel'                     => '1',
	),
	$dry
);

// Social.
$card_id = (int) ( ( (array) get_option( 'wpseo_social', array() ) )['og_default_image_id'] ?? 0 );
if ( ! $card_id ) {
	$card_id = (int) attachment_url_to_postid( content_url( '/uploads/2026/09/social-card.webp' ) );
}
$card = $card_id ? wp_get_attachment_image_src( $card_id, 'full' ) : false;
lasan_seo_set(
	'seopress_social_option_name',
	array_filter(
		array(
			'seopress_social_facebook_og'                   => '1',
			'seopress_social_twitter_card'                  => '1',
			'seopress_social_twitter_card_og'               => '1',
			'seopress_social_twitter_card_img_size'         => 'large',
			'seopress_social_knowledge_type'                => 'none',
			'seopress_social_facebook_img'                  => $card ? $card[0] : null,
			'seopress_social_facebook_img_attachment_id'    => $card ? (string) $card_id : null,
			'seopress_social_facebook_img_width'            => $card ? (string) $card[1] : null,
			'seopress_social_facebook_img_height'           => $card ? (string) $card[2] : null,
		),
		static fn( $v ) => null !== $v
	),
	$dry
);

// Sitemap.
lasan_seo_set(
	'seopress_xml_sitemap_option_name',
	array(
		'seopress_xml_sitemap_general_enable' => '1',
		'seopress_xml_sitemap_img_enable'     => '1',
		'seopress_xml_sitemap_author_enable'  => '0',
		'seopress_xml_sitemap_html_enable'    => '0',
		'seopress_xml_sitemap_post_types_list' => array(
			'page'    => array( 'include' => '1' ),
			'post'    => array( 'include' => '1' ),
			'project' => array( 'include' => '1' ),
		),
		'seopress_xml_sitemap_taxonomies_list' => array(
			'category' => array( 'include' => '1' ),
		),
	),
	$dry
);

// Advanced: one graph, attachments to their file, no ?replytocom.
lasan_seo_set(
	'seopress_advanced_option_name',
	array(
		'seopress_advanced_advanced_schema_graph'       => '1',
		'seopress_advanced_advanced_attachments'        => '1',
		'seopress_advanced_advanced_replytocom'         => '1',
		'seopress_advanced_advanced_image_auto_alt_txt' => '0',
		'seopress_advanced_appearance_score_col'        => '0',
	),
	$dry
);
// Not "use the site card on every page": a page's own picture comes first.
if ( ! $dry ) {
	$social = (array) get_option( 'seopress_social_option_name', array() );
	unset( $social['seopress_social_facebook_img_default'] );
	update_option( 'seopress_social_option_name', $social );
}
// The setup wizard is done (this script is the setup): no redirect to it.
lasan_seo_set( 'seopress_notices', array( 'notice-wizard' => '1' ), $dry );
if ( ! $dry ) {
	delete_option( 'seopress_activated' );
}
// Instant indexing is off; no key is kept for it.
if ( ! $dry ) {
	delete_option( 'seopress_instant_indexing_option_name' );
}

// Site name, and its English translation.
if ( get_option( 'blogname' ) !== $company ) {
	echo "  blogname = {$company}\n";
	if ( ! $dry ) {
		update_option( 'blogname', $company );
	}
}
// Polylang translates the site name and SEOPress's title templates per
// language (Languages → Translations); on /en/ they read in English. Strings
// left untranslated would keep what Polylang stored for the old values.
if ( class_exists( 'PLL_MO' ) && function_exists( 'PLL' ) ) {
	$en = PLL()->model->get_language( 'en' );
	if ( $en ) {
		$english = array(
			$company                                               => $company_en,
			'|'                                                    => '|',
			'Lasan Marine'                                         => 'Lasan Marine',
			'%%sitetitle%%'                                        => '%%sitetitle%%',
			'%%post_title%%' . $tail                               => '%%post_title%%' . $tail,
			'%%post_excerpt%%'                                     => '%%post_excerpt%%',
			'%%_category_title%%' . $tail                          => '%%_category_title%%' . $tail,
			'%%_category_description%%'                            => '%%_category_description%%',
			'%%tag_title%%' . $tail                                => '%%tag_title%%' . $tail,
			'%%term_title%%' . $tail                               => '%%term_title%%' . $tail,
			'%%term_description%%'                                 => '%%term_description%%',
			'Dự án tàu vỏ %%term_title%%' . $tail                  => 'Projects: %%term_title%%' . $tail,
			'Dự án tàu %%term_title%%' . $tail                     => 'Projects: %%term_title%%' . $tail,
			'Tìm kiếm: %%search_keywords%%' . $tail                => 'Search: %%search_keywords%%' . $tail,
			'Không tìm thấy trang' . $tail                         => 'Page not found' . $tail,
		);
		$mo = new PLL_MO();
		$mo->import_from_db( $en );
		$changed = false;
		foreach ( $english as $vi => $text ) {
			if ( $mo->translate( $vi ) !== $text || ! isset( $mo->entries[ $vi ] ) ) {
				printf( "  en: %s → %s\n", $vi, $text );
				$mo->add_entry( $mo->make_entry( $vi, $text ) );
				$changed = true;
			}
		}
		if ( $changed && ! $dry ) {
			$mo->export_to_db( $en );
		}
	}
}

// The company's channels (Settings → Social): marks in the footer, links in
// the menu panel, and the Organization's sameAs. Replaces the whole list.
$profiles = array(
	array( 'link' => array( 'title' => 'TikTok', 'url' => 'https://www.tiktok.com/@lasanmarine', 'target' => '_blank' ) ),
	array( 'link' => array( 'title' => 'YouTube', 'url' => 'https://www.youtube.com/@lasanmarine', 'target' => '_blank' ) ),
);
if ( function_exists( 'update_field' ) ) {
	$current = array_map(
		static fn( $row ) => (string) ( $row['link']['url'] ?? '' ),
		(array) get_field( 'social', 'option' )
	);
	$next    = array_map( static fn( $row ) => $row['link']['url'], $profiles );
	if ( $current !== $next ) {
		printf( "  social = %s\n", implode( ', ', $next ) );
		if ( ! $dry ) {
			update_field( 'field_sfs_social', $profiles, 'option' );
		}
	}
}

// Page SEO fields → SEOPress.
global $wpdb;
$ids    = $wpdb->get_col( "SELECT DISTINCT post_id FROM {$wpdb->postmeta} WHERE meta_key IN ('_lasan_meta_title','_lasan_meta_description','_yoast_wpseo_title','_yoast_wpseo_metadesc')" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
$copied = 0;
foreach ( array_map( 'intval', $ids ) as $id ) {
	foreach ( array( 'title' => array( '_lasan_meta_title', '_yoast_wpseo_title' ), 'desc' => array( '_lasan_meta_description', '_yoast_wpseo_metadesc' ) ) as $field => $keys ) {
		$value = '';
		foreach ( $keys as $key ) {
			$value = trim( (string) get_post_meta( $id, $key, true ) );
			if ( '' !== $value && false === strpos( $value, '%%' ) ) {
				break;
			}
			$value = '';
		}
		if ( '' !== $value && get_post_meta( $id, '_seopress_titles_' . $field, true ) !== $value ) {
			++$copied;
			if ( ! $dry ) {
				update_post_meta( $id, '_seopress_titles_' . $field, $value );
			}
		}
	}
	if ( '1' === (string) get_post_meta( $id, '_yoast_wpseo_meta-robots-noindex', true ) && 'yes' !== get_post_meta( $id, '_seopress_robots_index', true ) ) {
		++$copied;
		if ( ! $dry ) {
			update_post_meta( $id, '_seopress_robots_index', 'yes' );
		}
	}
}
echo "  {$copied} trường SEO chép sang SEOPress\n";

if ( $purge && ! $dry ) {
	foreach ( $wpdb->get_col( "SHOW TABLES LIKE '{$wpdb->prefix}yoast\\_%'" ) as $table ) { // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$wpdb->query( "DROP TABLE IF EXISTS `{$table}`" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		echo "  DROP {$table}\n";
	}
	$opts = (int) $wpdb->query( "DELETE FROM {$wpdb->options} WHERE option_name LIKE 'wpseo%' OR option_name LIKE '\\_transient\\_wpseo%' OR option_name LIKE '\\_transient\\_timeout\\_wpseo%' OR option_name LIKE 'yoast%'" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$meta = (int) $wpdb->query( "DELETE FROM {$wpdb->postmeta} WHERE meta_key LIKE '\\_yoast\\_%'" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$user = (int) $wpdb->query( "DELETE FROM {$wpdb->usermeta} WHERE meta_key LIKE 'wpseo%' OR meta_key LIKE '\\_yoast%'" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
	echo "  xoá {$opts} option, {$meta} post meta, {$user} user meta của Yoast\n";
	wp_cache_flush();
}

if ( ! $dry ) {
	flush_rewrite_rules( false );
	do_action( 'cache_enabler_clear_complete_cache' );
	echo "Xong.\n";
}
