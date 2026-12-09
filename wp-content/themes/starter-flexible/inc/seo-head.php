<?php
/**
 * The theme's part of SEO, next to SEOPress (free).
 *
 * SEOPress prints the title, description, robots, canonical, Open Graph and
 * the sitemap (/sitemaps.xml); its settings live in tools/seo-settings.php.
 * The theme adds what the free plugin does not have:
 *
 *   JSON-LD     one @graph: WebSite, the company (inc/seo.php), WebPage,
 *               BreadcrumbList, Article and the page's image, then the pieces
 *               other files hang on `starter_flexible_schema_graph` (FAQ,
 *               Service, WebApplication, CreativeWork)
 *   projects    a title and description written from the vessel's record
 *               when none was written by hand (inc/seo.php)
 *   English     search and 404 titles in English on /en/
 *   old URLs    Yoast's sitemap addresses redirect to /sitemaps.xml
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* -------------------------------------------------------------------------
 * Values.
 * ---------------------------------------------------------------------- */

/**
 * A post's written SEO field ('title' or 'description'): SEOPress's, else the
 * theme's own key (tools/content), else the one Yoast left behind.
 */
function starter_flexible_seo_meta( int $post_id, string $field ): string {
	$keys = 'title' === $field
		? array( '_seopress_titles_title', '_lasan_meta_title', '_yoast_wpseo_title' )
		: array( '_seopress_titles_desc', '_lasan_meta_description', '_yoast_wpseo_metadesc' );
	foreach ( $keys as $key ) {
		$value = trim( wp_strip_all_tags( (string) get_post_meta( $post_id, $key, true ) ) );
		if ( '' !== $value && false === strpos( $value, '%%' ) ) { // a template is not a written value
			return $value;
		}
	}
	return '';
}

/** " | Công ty TNHH Lasan Marine" in the page's language. */
function starter_flexible_seo_suffix(): string {
	return ' | ' . starter_flexible_company_name();
}

/** A post's SEO title as its page prints it (for llms.txt and the schema). */
function starter_flexible_seo_post_title( WP_Post $post ): string {
	$title = starter_flexible_seo_meta( $post->ID, 'title' );
	return '' !== $title ? $title : wp_strip_all_tags( get_the_title( $post ) ) . starter_flexible_seo_suffix();
}

/** A post's meta description: written, else its excerpt. */
function starter_flexible_seo_post_description( WP_Post $post ): string {
	$desc = starter_flexible_seo_meta( $post->ID, 'description' );
	return '' !== $desc ? $desc : starter_flexible_seo_trim( (string) $post->post_excerpt );
}

/** Plain text cut to about 158 characters on a word. */
function starter_flexible_seo_trim( string $text ): string {
	$text = trim( (string) preg_replace( '/\s+/u', ' ', wp_strip_all_tags( strip_shortcodes( $text ) ) ) );
	if ( mb_strlen( $text ) <= 158 ) {
		return $text;
	}
	$cut = (string) preg_replace( '/\s+\S*$/u', '', mb_substr( $text, 0, 157 ) );
	return rtrim( $cut, ' ,.;:·–-' ) . '…';
}

/** The page that lists the posts (/tin-tuc/), in the current language. */
function starter_flexible_seo_posts_page(): ?WP_Post {
	$id = (int) get_option( 'page_for_posts' );
	if ( $id && function_exists( 'pll_get_post' ) ) {
		$id = (int) ( pll_get_post( $id ) ?: $id );
	}
	$post = $id ? get_post( $id ) : null;
	return $post instanceof WP_Post ? $post : null;
}

/**
 * The current page for the schema: its URL, kind and description.
 *
 * @return array{url:string, type:string|string[], description:string}
 */
function starter_flexible_seo_page(): array {
	$page = array(
		'url'         => '',
		'type'        => 'WebPage',
		'description' => '',
	);
	$paged = max( 1, (int) get_query_var( 'paged' ) );

	if ( is_404() ) {
		$page['type'] = '';
	} elseif ( is_search() ) {
		$page['url']  = home_url( '/?s=' . rawurlencode( get_search_query( false ) ) );
		$page['type'] = array( 'CollectionPage', 'SearchResultsPage' );
	} elseif ( is_home() && ! is_front_page() ) {
		$list = starter_flexible_seo_posts_page();
		if ( $list ) {
			$page['url']         = (string) get_permalink( $list );
			$page['description'] = starter_flexible_seo_post_description( $list );
		}
		$page['type'] = 'CollectionPage';
	} elseif ( is_singular() ) {
		$post                = get_queried_object();
		$page['url']         = (string) get_permalink( $post );
		$page['description'] = starter_flexible_seo_post_description( $post );
		if ( is_singular( 'project' ) && '' === starter_flexible_seo_meta( $post->ID, 'description' ) ) {
			$seo                 = starter_flexible_project_seo();
			$page['description'] = $seo ? $seo['description'] : $page['description'];
		}
	} elseif ( is_category() || is_tag() || is_tax() ) {
		$term = get_queried_object();
		if ( $term instanceof WP_Term ) {
			$page['url']         = (string) get_term_link( $term );
			$page['description'] = starter_flexible_seo_trim( (string) $term->description );
		}
		$page['type'] = 'CollectionPage';
	} elseif ( is_post_type_archive() ) {
		$page['url']  = (string) get_post_type_archive_link( (string) get_query_var( 'post_type' ) );
		$page['type'] = 'CollectionPage';
	} elseif ( is_front_page() ) {
		$page['url'] = home_url( '/' );
	} else {
		$page['type'] = '';
	}

	if ( $paged > 1 && '' !== $page['url'] && ! is_search() ) {
		$page['url'] = trailingslashit( $page['url'] ) . user_trailingslashit( 'page/' . $paged, 'paged' );
	}
	return $page;
}

/* -------------------------------------------------------------------------
 * Schema graph.
 * ---------------------------------------------------------------------- */

/** The crumbs from the home page to the current page: [name, url]. */
function starter_flexible_seo_crumbs(): array {
	$en     = starter_flexible_seo_is_english();
	$home   = function_exists( 'pll_home_url' ) ? (string) pll_home_url() : home_url( '/' );
	$first  = $en ? 'Home' : 'Trang chủ';
	$crumbs = array( array( $first, $home ) );

	if ( is_front_page() ) {
		return array( array( $first, '' ) );
	}
	if ( is_singular() ) {
		$post = get_queried_object();
		if ( 'post' === $post->post_type ) {
			$list = starter_flexible_seo_posts_page();
			if ( $list ) {
				$crumbs[] = array( wp_strip_all_tags( get_the_title( $list ) ), (string) get_permalink( $list ) );
			}
		} elseif ( 'project' === $post->post_type ) {
			$archive = get_post_type_archive_link( 'project' );
			if ( $archive ) {
				$crumbs[] = array( $en ? 'Projects' : 'Dự án', $archive );
			}
		}
		foreach ( array_reverse( get_post_ancestors( $post ) ) as $ancestor ) {
			$crumbs[] = array( wp_strip_all_tags( get_the_title( $ancestor ) ), (string) get_permalink( $ancestor ) );
		}
		$crumbs[] = array( wp_strip_all_tags( get_the_title( $post ) ), '' );
	} elseif ( is_home() ) {
		$list     = starter_flexible_seo_posts_page();
		$crumbs[] = array( $list ? wp_strip_all_tags( get_the_title( $list ) ) : '', '' );
	} elseif ( is_category() || is_tax() || is_tag() ) {
		$term = get_queried_object();
		if ( $term instanceof WP_Term ) {
			foreach ( array_reverse( get_ancestors( $term->term_id, $term->taxonomy, 'taxonomy' ) ) as $parent_id ) {
				$parent   = get_term( $parent_id, $term->taxonomy );
				$crumbs[] = array( $parent->name, (string) get_term_link( $parent ) );
			}
			$crumbs[] = array( $term->name, '' );
		}
	} elseif ( is_post_type_archive() ) {
		$crumbs[] = array( post_type_archive_title( '', false ), '' );
	} elseif ( is_search() ) {
		$crumbs[] = array( ( $en ? 'Search: ' : 'Tìm kiếm: ' ) . get_search_query( false ), '' );
	}
	return $crumbs;
}

/**
 * The common pieces: the site, the page, its crumbs, its image and, for a
 * post, the article. The company node is added by inc/seo.php.
 *
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_schema_base_graph(): array {
	$page    = starter_flexible_seo_page();
	$root    = trailingslashit( (string) get_option( 'home' ) );
	$site_id = $root . '#website';
	$org_id  = home_url( '/#organization' );
	$lang    = starter_flexible_seo_is_english() ? 'en-US' : 'vi';

	$graph   = array();
	$graph[] = array(
		'@type'           => 'WebSite',
		'@id'             => $site_id,
		'url'             => $root,
		'name'            => starter_flexible_company_name(),
		'inLanguage'      => $lang,
		'publisher'       => array( '@id' => $org_id ),
		'potentialAction' => array(
			array(
				'@type'       => 'SearchAction',
				'target'      => array(
					'@type'       => 'EntryPoint',
					'urlTemplate' => $root . '?s={search_term_string}',
				),
				'query-input' => array(
					'@type'         => 'PropertyValueSpecification',
					'valueRequired' => true,
					'valueName'     => 'search_term_string',
				),
			),
		),
	);

	$url = $page['url'];
	if ( '' === $page['type'] || '' === $url ) {
		return $graph;
	}

	$node = array(
		'@type'      => $page['type'],
		'@id'        => $url,
		'url'        => $url,
		'name'       => (string) wp_get_document_title(),
		'isPartOf'   => array( '@id' => $site_id ),
		'inLanguage' => $lang,
		'breadcrumb' => array( '@id' => $url . '#breadcrumb' ),
	);
	if ( '' !== $page['description'] ) {
		$node['description'] = $page['description'];
	}
	if ( is_front_page() ) {
		$node['about'] = array( '@id' => $org_id );
	}

	$image = 0;
	if ( is_singular() ) {
		$node['datePublished']   = (string) get_post_time( 'c', true );
		$node['dateModified']    = (string) get_post_modified_time( 'c', true );
		$node['potentialAction'] = array(
			array(
				'@type'  => 'ReadAction',
				'target' => array( $url ),
			),
		);
		$image = (int) get_post_thumbnail_id( get_queried_object_id() );
	}
	if ( $image ) {
		$src     = wp_get_attachment_image_src( $image, 'full' );
		$caption = trim( (string) ( get_post_meta( $image, '_wp_attachment_image_alt', true ) ?: wp_get_attachment_caption( $image ) ) );
		if ( $src ) {
			$graph[] = array_filter(
				array(
					'@type'      => 'ImageObject',
					'@id'        => $url . '#primaryimage',
					'url'        => $src[0],
					'contentUrl' => $src[0],
					'width'      => $src[1],
					'height'     => $src[2],
					'caption'    => $caption,
					'inLanguage' => $lang,
				)
			);
			$node['primaryImageOfPage'] = array( '@id' => $url . '#primaryimage' );
			$node['image']              = array( '@id' => $url . '#primaryimage' );
			$node['thumbnailUrl']       = $src[0];
		} else {
			$image = 0;
		}
	}
	$graph[] = $node;

	$items = array();
	foreach ( starter_flexible_seo_crumbs() as $i => $crumb ) {
		$item = array(
			'@type'    => 'ListItem',
			'position' => $i + 1,
			'name'     => $crumb[0],
		);
		if ( '' !== $crumb[1] ) {
			$item['item'] = $crumb[1];
		}
		$items[] = $item;
	}
	$graph[] = array(
		'@type'           => 'BreadcrumbList',
		'@id'             => $url . '#breadcrumb',
		'itemListElement' => $items,
	);

	// A post is an article by the company.
	if ( is_singular( 'post' ) ) {
		$post    = get_queried_object();
		$article = array(
			'@type'            => 'Article',
			'@id'              => $url . '#article',
			'isPartOf'         => array( '@id' => $url ),
			'mainEntityOfPage' => array( '@id' => $url ),
			'headline'         => wp_strip_all_tags( get_the_title( $post ) ),
			'datePublished'    => (string) get_post_time( 'c', true, $post ),
			'dateModified'     => (string) get_post_modified_time( 'c', true, $post ),
			'author'           => array( '@id' => $org_id ),
			'publisher'        => array( '@id' => $org_id ),
			'wordCount'        => count( preg_split( '/\s+/u', trim( wp_strip_all_tags( (string) $post->post_content ) ) ) ),
			'inLanguage'       => $lang,
		);
		if ( '' !== $page['description'] ) {
			$article['description'] = $page['description'];
		}
		if ( $image ) {
			$article['image']        = array( '@id' => $url . '#primaryimage' );
			$article['thumbnailUrl'] = $node['thumbnailUrl'];
		}
		$sections = wp_get_post_terms( $post->ID, 'category', array( 'fields' => 'names' ) );
		if ( is_array( $sections ) && $sections ) {
			$article['articleSection'] = $sections;
		}
		$graph[] = $article;
	}

	return $graph;
}

// SEOPress prints one @graph; the theme writes its nodes. SEOPress's own
// WebSite and Organization give way to the theme's (the same @ids, more facts).
add_filter( 'seopress_schemas_graph_enabled', '__return_true' );
add_filter(
	'seopress_schemas_graph',
	static function ( $nodes ) {
		$keep = array();
		foreach ( (array) $nodes as $node ) {
			$types = (array) ( $node['@type'] ?? array() );
			if ( ! array_intersect( $types, array( 'WebSite', 'Organization', 'WebPage', 'BreadcrumbList' ) ) ) {
				$keep[] = $node;
			}
		}
		$graph = apply_filters( 'starter_flexible_schema_graph', starter_flexible_schema_base_graph() ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
		return array_merge( (array) $graph, $keep );
	}
);

/* -------------------------------------------------------------------------
 * Titles SEOPress cannot write from a template.
 * ---------------------------------------------------------------------- */

add_filter(
	'seopress_titles_title',
	static function ( $title ) {
		if ( starter_flexible_seo_is_english() ) {
			if ( is_404() ) {
				return 'Page not found' . starter_flexible_seo_suffix();
			}
			if ( is_search() ) {
				return 'Search: ' . get_search_query( false ) . starter_flexible_seo_suffix();
			}
		}
		return $title;
	}
);

/* -------------------------------------------------------------------------
 * Old addresses.
 * ---------------------------------------------------------------------- */

add_action(
	'template_redirect',
	static function () {
		$path = (string) wp_parse_url( (string) ( $_SERVER['REQUEST_URI'] ?? '' ), PHP_URL_PATH ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		// Yoast's sitemaps (Search Console, cached robots.txt) and WordPress's own.
		// (SEOPress's own are /sitemaps.xml and /<name>-sitemap<n>.xml, with a number.)
		if ( preg_match( '#^/(sitemap_index|sitemap|wp-sitemap|[a-z_]+-sitemap)\.xml$#', $path ) ) {
			wp_safe_redirect( home_url( '/sitemaps.xml' ), 301 );
			exit;
		}
	},
	0
);
