#!/usr/bin/env bash
# The clone-and-draft pairs for eye checks: each client's draft on its own port, its clone on its scratch copy, and one
# landing page that links every page of every pair. The pairs (ports, folders, names) are sites/compare-pairs.json. The
# draft servers run inside WSL, which never idles out (C:\Users\Bean\.wslconfig), so they keep running when the Claude
# Code session that started them ends.
#
#   bash scripts/local-wp/compare-sites.sh start    start what is not running, rebuild the landing page, print the addresses
#   bash scripts/local-wp/compare-sites.sh status   say which addresses answer
#   bash scripts/local-wp/compare-sites.sh stop     stop the servers this script started (never the clones)
#
# After a PC restart nothing is running until `start` is run once (it also wakes WSL and the clone copies' Apache).
# The landing page is on port 5399; its folder is E:\sgs-tmp\compare-sites (written by compare-sites-index.py).
set -u
export MSYS_NO_PATHCONV=1
REPO="$( cd "$( dirname "${BASH_SOURCE[0]}" )/../.." && pwd -W )"   # Windows form (C:/Users/...): python and wslpath both read it
INDEX_DIR="E:/sgs-tmp/compare-sites"
# SERVERS: port|folder (Windows side, relative to the repo or absolute)|name. CLONES: port|name.
mapfile -t SERVERS < <( python "$REPO/scripts/local-wp/compare-sites-index.py" --servers | tr -d '\r' )
SERVERS+=( "5399|${INDEX_DIR}|landing page" )
mapfile -t CLONES < <( python "$REPO/scripts/local-wp/compare-sites-index.py" --clones | tr -d '\r' )
if [ "${#SERVERS[@]}" -lt 2 ] || [ "${#CLONES[@]}" -lt 1 ]; then
	echo "no pairs read from sites/compare-pairs.json"; exit 1
fi

wsl_path() { wsl -d Ubuntu -- wslpath -a "$1" | tr -d '\r'; }
answers() { [ "$(curl -s -o /dev/null -w '%{http_code}' -m 8 "http://localhost:$1/" 2>/dev/null)" = "200" ]; }

status() {
	local s port name bad=0
	for s in "${SERVERS[@]}"; do
		port="${s%%|*}"; name="${s##*|}"
		if answers "$port"; then echo "up    :$port  $name"; else echo "DOWN  :$port  $name"; bad=1; fi
	done
	for s in "${CLONES[@]}"; do
		port="${s%%|*}"; name="${s##*|}"
		if answers "$port"; then echo "up    :$port  $name"; else echo "DOWN  :$port  $name"; bad=1; fi
	done
	return $bad
}

start() {
	mkdir -p "$INDEX_DIR"
	python "$REPO/scripts/local-wp/compare-sites-index.py" "$INDEX_DIR/index.html" || echo "landing page not rebuilt (a clone did not answer)"
	local s port dir name wdir
	for s in "${SERVERS[@]}"; do
		IFS='|' read -r port dir name <<< "$s"
		if answers "$port"; then echo "already up :$port $name"; continue; fi
		case "$dir" in [A-Za-z]:*) wdir="$(wsl_path "$dir")" ;; *) wdir="$(wsl_path "$REPO/$dir")" ;; esac
		# a server that does not answer is cleared first, so a stale one cannot hold the port; 0.0.0.0 inside WSL is what Windows' localhost reaches
		wsl -d Ubuntu -- bash -c "pkill -f '[h]ttp.server $port ' || true" >/dev/null 2>&1
		# the server's request log goes to a file inside WSL: a log pipe that closed with this launcher made every file request fail
		wsl -d Ubuntu -- bash -c "setsid -f python3 -m http.server $port --bind 0.0.0.0 --directory '$wdir' > /tmp/sgs-compare-$port.log 2>&1 < /dev/null" >/dev/null 2>&1
		echo "started    :$port $name ($wdir)"
	done
	sleep 3
	status
	echo
	echo "Open http://localhost:5399/ for the page that links every pair."
}

stop() {
	local s port
	for s in "${SERVERS[@]}"; do
		port="${s%%|*}"
		wsl -d Ubuntu -- bash -c "pkill -f '[h]ttp.server $port ' || true"
		echo "stopped :$port"
	done
}

case "${1:-status}" in
	start) start ;;
	status) status ;;
	stop) stop ;;
	*) echo "usage: compare-sites.sh start|status|stop"; exit 2 ;;
esac
