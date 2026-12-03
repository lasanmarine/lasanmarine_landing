#!/usr/bin/env bash
# Query count, time and memory per page on the local Docker site, for before/after comparisons.
#
#   tools/perf/run.sh                 # print a table
#   tools/perf/run.sh > before.tsv    # keep a baseline
#   tools/perf/run.sh --top /du-an/   # also print the callers running the most queries on one URL
#
# Each URL is fetched with a query string, so Cache Enabler passes it to WordPress, and with the
# header X-Lasan-Perf: 1, which wakes tools/perf/lasan-perf.php (copied into mu-plugins here).
set -euo pipefail

BASE="${LASAN_BASE:-http://192.168.1.199:49731}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
RUNS="${RUNS:-3}"

mkdir -p "$ROOT/wp-content/mu-plugins"
cp "$ROOT/tools/perf/lasan-perf.php" "$ROOT/wp-content/mu-plugins/lasan-perf.php"

URLS=(
	/
	/en/
	/cong-cu/
	/cong-cu/tra-cuu-dong-co/
	/cong-cu/mo-phong-on-dinh-tau/
	/cong-cu/nhiem-vu-thu/
	/du-an/
	/du-an/tau-ca-vo-thep-qna-91304-ts/
	/tin-tuc/
	/kiem-tra-ket-cau-dam-be-may-khi-nang-cong-suat-dong-co/
	'/?s=tau'
)

probe() { # url -> the lasan-perf comment
	local sep='?'; [[ "$1" == *\?* ]] && sep='&'
	curl -s -L -H 'X-Lasan-Perf: 1' "$BASE$1${sep}perf=$RANDOM" | sed -n '/<!-- lasan-perf/,/-->/p'
}

if [[ "${1:-}" == "--top" ]]; then
	probe "${2:-/}"
	exit 0
fi

printf 'url\tqueries\ttime_ms\tpeak_mb\n'
for u in "${URLS[@]}"; do
	probe "$u" >/dev/null # warm opcache and object lookups once
	best_q=0 best_t=999999 mb=0
	for _ in $(seq "$RUNS"); do
		line="$(probe "$u" | head -1)"
		q="$(sed -n 's/.*queries=\([0-9]*\).*/\1/p' <<<"$line")"
		t="$(sed -n 's/.*time_ms=\([0-9]*\).*/\1/p' <<<"$line")"
		mb="$(sed -n 's/.*peak_mb=\([0-9.]*\).*/\1/p' <<<"$line")"
		[[ -z "$q" ]] && { q='?'; t=0; }
		best_q="$q"
		(( t < best_t )) && best_t="$t"
	done
	printf '%s\t%s\t%s\t%s\n' "$u" "$best_q" "$best_t" "$mb"
done
