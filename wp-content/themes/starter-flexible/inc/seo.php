<?php
/**
 * SEO pieces of the theme (next to SEOPress, see inc/seo-head.php): the
 * business itself in the schema graph, and written titles and descriptions
 * for projects nobody has filled in by hand.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Whether the current request is the English side of the site.
 */
function starter_flexible_seo_is_english(): bool {
	return function_exists( 'pll_current_language' ) && 'en' === pll_current_language( 'slug' );
}

/**
 * The company's full legal name in the page's language: what the logo is
 * called (alt, aria-label) and the name the schema leads with, so every
 * signal Google reads for the site name says the same thing.
 */
function starter_flexible_company_name(): string {
	return starter_flexible_seo_is_english() ? 'Lasan Marine Co., Ltd.' : 'Công ty TNHH Lasan Marine';
}

/** A raster logo for structured data: Google does not accept SVG logos. */
function starter_flexible_schema_logo(): array {
	return array(
		'url'    => get_template_directory_uri() . '/assets/images/logo-lasan-square.png',
		'width'  => 600,
		'height' => 600,
	);
}

/* -------------------------------------------------------------------------
 * Schema: the company as an Organization / ProfessionalService node.
 * ---------------------------------------------------------------------- */

/**
 * Add the company node to the graph and make it the site's publisher.
 *
 * Everything here comes from the theme's Site Settings, so the footer and the
 * schema can never disagree about the address or the phone number.
 *
 * @param array<int, array<string, mixed>> $graph Schema graph pieces.
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_schema_organization( $graph ) {
	if ( ! is_array( $graph ) ) {
		return $graph;
	}

	$org_id     = home_url( '/#organization' );
	$is_english = starter_flexible_seo_is_english();
	// The name Google shows above the link in results is the WebSite name:
	// the company's name in the page's language (the site title, Settings →
	// General, says the same). The registered name goes in legalName.
	$brand      = (string) get_bloginfo( 'name' );
	$name       = starter_flexible_company_name();
	$legal_name = 'Công ty TNHH Lasan Marine';
	// Every way people type the name, so a search for any of them — "Lasan
	// Marine" as two words, the capitalised logo form, the domain's one word,
	// the English company name — resolves to this organisation.
	$alt_names  = array_values(
		array_unique(
			array_filter(
				array( 'Lasan Marine', 'LASAN MARINE', 'lasanmarine', 'Lasan Marine Co., Ltd.', $brand, $legal_name ),
				static fn( $n ) => '' !== $n && $n !== $name
			)
		)
	);
	$phone      = (string) starter_flexible_setting( 'phone', '' );
	$email      = (string) starter_flexible_setting( 'email', '' );
	$address    = (string) starter_flexible_setting( 'address', '' );
	$tax_code   = (string) starter_flexible_setting( 'tax_code', '' );

	$same_as = array();
	foreach ( (array) starter_flexible_setting( 'social', array() ) as $row ) {
		$link = starter_flexible_link( $row['link'] ?? array() );
		// Only real profiles elsewhere: a link back to this site is not one.
		$host = (string) wp_parse_url( (string) $link['url'], PHP_URL_HOST );
		if ( '' !== $host && $host !== (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) {
			$same_as[] = $link['url'];
		}
	}

	// Zalo is the company's one public channel (zalo.me/<phone>).
	$zalo = preg_replace( '/\D+/', '', (string) starter_flexible_setting( 'phone', '' ) );
	if ( '' !== $zalo ) {
		$same_as[] = 'https://zalo.me/' . $zalo;
	}
	$same_as = array_values( array_unique( $same_as ) );

	$org = array(
		'@type'       => array( 'Organization', 'ProfessionalService' ),
		'@id'         => $org_id,
		'name'          => $name,
		'alternateName' => $alt_names,
		'url'         => home_url( '/' ),
		'logo'        => array(
			'@type'      => 'ImageObject',
			'@id'        => home_url( '/#logo' ),
			'url'        => starter_flexible_schema_logo()['url'],
			'contentUrl' => starter_flexible_schema_logo()['url'],
			'width'      => starter_flexible_schema_logo()['width'],
			'height'     => starter_flexible_schema_logo()['height'],
			'caption'    => starter_flexible_company_name(),
		),
		'image'       => array( '@id' => home_url( '/#logo' ) ),
		'description' => $is_english
			? 'Lasan Marine Co., Ltd. is a naval architecture and marine software firm in Nha Trang, Vietnam: fishing vessel, support vessel and passenger boat design, conversions, stability and structural calculations, approval documents, and marine engineering software development.'
			: 'Công ty TNHH Lasan Marine là công ty thiết kế tàu và phần mềm hàng hải tại Nha Trang, Khánh Hòa: thiết kế tàu cá, tàu hậu cần thủy sản, cano chở khách; hoán cải, tính toán ổn định, kết cấu, hồ sơ thiết kế, đăng kiểm và phát triển phần mềm chuyên ngành hàng hải.',
		'areaServed'  => array( '@type' => 'Country', 'name' => 'Vietnam' ),
		'knowsAbout'  => $is_english
			? array( 'Ship design', 'Naval architecture', 'Fishing vessel design', 'Vessel conversion', 'Stability calculation', 'Hull structure', 'Marine R&D', 'CFD simulation', 'Marine engineering software development', 'Software outsourcing' )
			: array( 'Thiết kế tàu', 'Thiết kế tàu cá', 'Thiết kế tàu vỏ thép', 'Thiết kế tàu composite', 'Hoán cải tàu cá', 'Hồ sơ đăng kiểm tàu cá', 'Tính toán ổn định tàu', 'Mô phỏng CFD', 'Phần mềm chuyên ngành hàng hải', 'Gia công phần mềm' ),
	);

	if ( '' !== $legal_name ) {
		$org['legalName'] = $legal_name;
	}
	if ( '' !== $phone ) {
		$org['telephone'] = $phone;
	}
	if ( '' !== $email ) {
		$org['email'] = $email;
	}
	if ( '' !== $tax_code ) {
		$org['taxID'] = $tax_code;
	}
	if ( '' !== $address ) {
		$org['address'] = array(
			'@type'           => 'PostalAddress',
			'streetAddress'   => $address,
			'addressLocality' => 'Nha Trang',
			'addressRegion'   => 'Khánh Hòa',
			'addressCountry'  => 'VN',
		);
	}
	if ( $same_as ) {
		$org['sameAs'] = $same_as;
	}

	$has_org = false;
	foreach ( $graph as $i => $piece ) {
		$types = (array) ( $piece['@type'] ?? array() );
		if ( in_array( 'Organization', $types, true ) ) {
			$graph[ $i ] = array_merge( $piece, $org );
			$has_org     = true;
		}
		if ( in_array( 'WebSite', $types, true ) ) {
			$graph[ $i ]['name']          = $name;
			$graph[ $i ]['alternateName'] = $alt_names;
			$graph[ $i ]['publisher']     = array( '@id' => $org_id );
			if ( empty( $piece['description'] ) ) {
				$graph[ $i ]['description'] = $org['description'];
			}
		}
	}
	if ( ! $has_org ) {
		$graph[] = $org;
	}

	return $graph;
}
add_filter( 'starter_flexible_schema_graph', 'starter_flexible_schema_organization', 20 );

/* -------------------------------------------------------------------------
 * Projects: a title and description written from the vessel's own record.
 * ---------------------------------------------------------------------- */

/**
 * The generated title and description for the current project, or null when
 * this is not a project page. Hand-written SEO values always win.
 *
 * @return array{title: string, description: string}|null
 */
function starter_flexible_project_seo(): ?array {
	static $cache = false;
	if ( false !== $cache ) {
		return $cache;
	}
	if ( ! is_singular( 'project' ) ) {
		return $cache = null; // phpcs:ignore Squiz.PHP.DisallowMultipleAssignments
	}

	$post = get_queried_object();
	if ( ! $post instanceof WP_Post ) {
		return $cache = null; // phpcs:ignore Squiz.PHP.DisallowMultipleAssignments
	}

	$card       = starter_flexible_project_card( $post );
	$is_english = starter_flexible_seo_is_english();
	$materials  = wp_get_post_terms( $post->ID, 'project_material', array( 'fields' => 'names' ) );
	$material   = is_array( $materials ) && $materials ? mb_strtolower( (string) $materials[0] ) : '';

	// The material joins the title only when the vessel's name does not already say it.
	$suffix = ( '' !== $material && false === mb_stripos( $card['title'], $material ) ) ? ' vỏ ' . $material : '';
	// "<content> | Company": the site's title pattern (see tools/content/*.json).
	$title  = $is_english
		? sprintf( '%s Design | Lasan Marine Co., Ltd.', $card['title'] )
		: sprintf( 'Thiết kế %s%s | Công ty TNHH Lasan Marine', mb_strtolower( mb_substr( $card['title'], 0, 1 ) ) . mb_substr( $card['title'], 1 ), $suffix );

	$facts = implode( ', ', array_filter( array( $card['tag'], $card['meta'], $card['location'] ) ) );
	$tail  = $is_english
		? 'Design, conversion and approval drawings by Lasan Marine.'
		: 'Thiết kế, hoán cải và hồ sơ đăng kiểm: Lasan Marine.';
	$head  = $card['title'] . ( '' !== $facts ? ': ' . $facts : '' ) . '.';

	// The facts give way before the closing line does: it carries the keywords.
	$room = 158 - mb_strlen( $tail ) - 1;
	if ( mb_strlen( $head ) > $room ) {
		$head = rtrim( mb_substr( $head, 0, $room - 1 ), ' ,.;:·' ) . '….';
	}
	$description = $head . ' ' . $tail;

	return $cache = array( 'title' => $title, 'description' => $description ); // phpcs:ignore Squiz.PHP.DisallowMultipleAssignments
}

/**
 * A project section heading that names the vessel, so the page's headings
 * carry what it is about: "Thông số kỹ thuật tàu cá vỏ thép NA-95678-TS",
 * "Specifications: Steel fishing vessel NA-95678-TS".
 */
function starter_flexible_project_heading( string $label ): string {
	$name = wp_strip_all_tags( get_the_title() );
	if ( '' === $name ) {
		return $label;
	}
	if ( starter_flexible_seo_is_english() ) {
		return $label . ': ' . $name;
	}
	// A common noun in mid-sentence ("tàu cá…"); a code-first name stays as is.
	$first = mb_substr( $name, 0, 1 );
	$rest  = mb_substr( $name, 1 );
	$lower = ( mb_strtoupper( mb_substr( $rest, 0, 1 ) ) !== mb_substr( $rest, 0, 1 ) ) ? mb_strtolower( $first ) . $rest : $name;
	return $label . ' ' . $lower;
}

// SEOPress: the project's own text when no SEO title or description was written.
add_filter(
	'seopress_titles_title',
	static function ( $title ) {
		$seo = starter_flexible_project_seo();
		return ( $seo && '' === starter_flexible_seo_meta( get_queried_object_id(), 'title' ) ) ? $seo['title'] : $title;
	}
);
add_filter(
	'seopress_titles_desc',
	static function ( $description ) {
		$seo = starter_flexible_project_seo();
		return ( $seo && '' === starter_flexible_seo_meta( get_queried_object_id(), 'description' ) ) ? $seo['description'] : $description;
	}
);

/* -------------------------------------------------------------------------
 * v2 SEO additions.
 * ---------------------------------------------------------------------- */

/**
 * hreflang x-default → the Vietnamese version (the site's default language).
 */
add_filter(
	'pll_rel_hreflang_attributes',
	static function ( $hreflangs ) {
		if ( is_array( $hreflangs ) && isset( $hreflangs['vi'] ) && ! isset( $hreflangs['x-default'] ) ) {
			$hreflangs['x-default'] = $hreflangs['vi'];
		}
		return $hreflangs;
	}
);

/**
 * The ACF blocks of the current page, parsed once.
 *
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_seo_page_blocks(): array {
	static $blocks = null;
	if ( null === $blocks ) {
		$post   = is_singular() ? get_post( get_queried_object_id() ) : null;
		$blocks = $post ? parse_blocks( (string) $post->post_content ) : array();
	}
	return $blocks;
}

/**
 * FAQPage from the page's accordion blocks, and Service for capability pages.
 *
 * @param array<int, array<string, mixed>> $graph Schema graph pieces.
 * @return array<int, array<string, mixed>>
 */
function starter_flexible_schema_page_extras( $graph ) {
	if ( ! is_array( $graph ) || ! is_singular( 'page' ) ) {
		return $graph;
	}
	$url = get_permalink( get_queried_object_id() );

	// FAQ: every accordion item with a question and an answer.
	$faq = array();
	foreach ( starter_flexible_seo_page_blocks() as $block ) {
		if ( 'acf/accordion' !== ( $block['blockName'] ?? '' ) ) {
			continue;
		}
		$data  = (array) ( $block['attrs']['data'] ?? array() );
		$count = (int) ( $data['items'] ?? 0 );
		for ( $i = 0; $i < $count; $i++ ) {
			$q = trim( wp_strip_all_tags( (string) ( $data[ "items_{$i}_title" ] ?? '' ) ) );
			$a = trim( wp_strip_all_tags( (string) ( $data[ "items_{$i}_content" ] ?? '' ) ) );
			if ( '' !== $q && '' !== $a ) {
				$faq[] = array(
					'@type'          => 'Question',
					'name'           => $q,
					'acceptedAnswer' => array( '@type' => 'Answer', 'text' => $a ),
				);
			}
		}
	}
	if ( $faq ) {
		$graph[] = array(
			'@type'      => 'FAQPage',
			'@id'        => $url . '#faq',
			'mainEntity' => $faq,
		);
	}

	// Service: pages under the capabilities section.
	$path = (string) wp_parse_url( (string) $url, PHP_URL_PATH );
	if ( preg_match( '#/(nang-luc|capabilities)/.+#', $path ) ) {
		$desc    = starter_flexible_seo_meta( get_queried_object_id(), 'description' );
		$graph[] = array(
			'@type'       => 'Service',
			'@id'         => $url . '#service',
			'name'        => wp_strip_all_tags( get_the_title( get_queried_object_id() ) ),
			'description' => $desc,
			'url'         => $url,
			'provider'    => array( '@id' => home_url( '/#organization' ) ),
			'areaServed'  => array( '@type' => 'Country', 'name' => 'Vietnam' ),
		);
	}

	// WebApplication: a tool page that opens the tool full screen.
	if ( 'page-app.php' === get_page_template_slug( get_queried_object_id() ) ) {
		$desc    = starter_flexible_seo_meta( get_queried_object_id(), 'description' );
		$graph[] = array(
			'@type'               => 'WebApplication',
			'@id'                 => $url . '#app',
			'name'                => wp_strip_all_tags( get_the_title( get_queried_object_id() ) ),
			'description'         => $desc,
			'url'                 => $url,
			'applicationCategory' => 'DesignApplication',
			'operatingSystem'     => 'Any (web browser)',
			'browserRequirements' => 'Requires JavaScript',
			'inLanguage'          => starter_flexible_seo_is_english() ? 'en' : 'vi',
			'isAccessibleForFree' => true,
			'offers'              => array(
				'@type'         => 'Offer',
				'price'         => '0',
				'priceCurrency' => 'VND',
			),
			'publisher'           => array( '@id' => home_url( '/#organization' ) ),
			'mainEntityOfPage'    => array( '@id' => $url ),
		);
	}

	return $graph;
}
add_filter( 'starter_flexible_schema_graph', 'starter_flexible_schema_page_extras', 30 );

/*
 * Sitemaps: what they list is set in SEOPress (tools/seo-settings.php):
 * pages, posts, projects and post categories; not the thin project filter
 * archives (material, use), which only re-list the projects page.
 */
