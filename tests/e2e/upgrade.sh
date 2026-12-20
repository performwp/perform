#!/usr/bin/env bash
set -euo pipefail

# Never replace plugins or create content on a developer's configured site.
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]]
runner="$PWD/node_modules/.bin/wp-env"
fixture=$(mktemp -d "$RUNNER_TEMP/perform-upgrade.XXXXXXXX")
mkdir "$fixture/packages"
cp perform.zip "$fixture/packages/"
node -e '
	const { core, phpVersion } = require("./.wp-env.json");
	console.log(JSON.stringify({
		core, phpVersion, port: 8891, plugins: [],
		mappings: { packages: "./packages" },
		// WooCommerce loads the REST controllers when rebuilding rewrite rules.
		config: { WP_MEMORY_LIMIT: "256M" },
	}));
' > "$fixture/.wp-env.json"
cd "$fixture"
curl -fsSL --retry 3 https://downloads.wordpress.org/plugin/perform.1.7.0.zip -o packages/perform.1.7.0.zip
echo '64a005c10ea8937a52739c6cb218d04f1a6ce9e7fc49d8114d6d701c16bd550a  packages/perform.1.7.0.zip' | sha256sum -c -

wp() { "$runner" run cli wp "$@"; }
trap '"$runner" stop' EXIT
"$runner" start
wp core version
wp core verify-checksums --version=7.2
wp plugin install packages/perform.1.7.0.zip --activate
wp eval 'if ( "1.7.0" !== PERFORM_VERSION ) { throw new Exception( "Unexpected upgrade source" ); }'
wp option update perform_settings '{"enable_page_cache":1,"page_cache_ttl":"900"}' --format=json
wp plugin install packages/perform.zip --force
wp plugin is-active perform
wp eval '
	$s = get_option( "perform_settings" );
	if ( "1.8.0" !== PERFORM_VERSION || empty( $s["enable_page_cache"] ) || "900" !== (string) $s["page_cache_ttl"] ) {
		throw new Exception( "Upgrade or settings retention failed" );
	}
	echo "Perform 1.7.0 -> 1.8.0: cache enabled, TTL 900";
'
wp plugin install woocommerce --version=11.4.1 --activate
wp plugin is-active woocommerce
wp plugin verify-checksums woocommerce
wp plugin get woocommerce --field=version
wp rewrite structure '/%postname%/' --hard
wp eval 'WC_Install::create_pages();'
wp eval 'if ( home_url( "/cart/" ) !== wc_get_page_permalink( "cart" ) ) { throw new Exception( "Unexpected cart permalink" ); }'
wp post create --post_type=page --post_status=publish --post_title=Probe --post_name=cache-probe --post_content=before-edit

visit() {
	curl -fsS --max-time 30 -D headers -o body "http://localhost:8891/$1"
	grep -E '^HTTP/[^ ]+ 200 ' headers
	grep -i '^x-perform-cache:' headers || true
}
visit cache-probe/
visit cache-probe/
grep -qi '^x-perform-cache: HIT' headers
grep -q before-edit body
wp eval '$page = get_page_by_path( "cache-probe" ); wp_update_post( [ "ID" => $page->ID, "post_content" => "after-edit" ] );'
visit cache-probe/
grep -q after-edit body
for path in cart/ '?wc-ajax=get_refreshed_fragments'; do
	for attempt in 1 2; do
		visit "$path"
		if [[ $path == '?wc-ajax=get_refreshed_fragments' ]]; then
			jq -e 'has("cart_hash") and (.fragments | type == "object")' body
		fi
		if grep -Eqi '^x-perform-cache: (HIT|STALE)' headers; then
			echo "Unexpected cached WooCommerce response: $path" >&2
			exit 1
		fi
	done
done
