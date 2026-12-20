#!/usr/bin/env bash
set -euo pipefail

case "$MIN_SCORE" in
  ''|*[!0-9]*)
    echo "::error::min-score must be an integer from 0 to 100"
    exit 2
    ;;
esac

# Normalize leading zeros before comparing, without passing unbounded input to test.
MIN_SCORE=$(printf '%s' "$MIN_SCORE" | sed 's/^0*//')
MIN_SCORE=${MIN_SCORE:-0}
if [ "${#MIN_SCORE}" -gt 3 ] || { [ "${#MIN_SCORE}" -eq 3 ] && [ "$MIN_SCORE" -gt 100 ]; }; then
  echo "::error::min-score must be an integer from 0 to 100"
  exit 2
fi

case "$FAIL_ON_LOW_SCORE" in
  true|false) ;;
  *)
    echo "::error::fail-on-low-score must be true or false"
    exit 2
    ;;
esac

run_geoptimize() {
  if [ -n "${GEOPTIMIZE_CLI_PATH:-}" ]; then
    node "$GEOPTIMIZE_CLI_PATH" "$@"
  else
    geoptimize "$@"
  fi
}

# Escape data for a workflow command so scan output cannot start a new command.
escape_workflow_data() {
  node -e 'process.stdout.write(process.argv[1].replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A"))' "$1"
}

SCAN_STDERR=$(mktemp "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/geoptimize-scan.XXXXXX")
trap 'rm -f "$SCAN_STDERR"' EXIT
SCAN_STATUS=0
REPORT=$(run_geoptimize scan "$INPUT_PATH" --dir --json 2>"$SCAN_STDERR") || SCAN_STATUS=$?
if [ "$SCAN_STATUS" -ne 0 ]; then
  SCAN_ERROR=$(head -n 5 "$SCAN_STDERR")
  echo "::error::geoptimize scan exited $SCAN_STATUS: $(escape_workflow_data "${SCAN_ERROR:-no error output}")"
  exit 1
fi
if ! SCORE=$(printf '%s' "$REPORT" | node -e "const fs=require('node:fs');const r=JSON.parse(fs.readFileSync(0,'utf8'));const s=r?.overall?.total;if(!Number.isInteger(s)||s<0||s>100)process.exit(2);console.log(s)" 2>/dev/null); then
  echo "::error::geoptimize scan did not return a valid overall score"
  exit 1
fi

echo "score=$SCORE" >> "$GITHUB_OUTPUT"
{
  echo 'report<<GEOPTIMIZE_REPORT'
  echo "$REPORT"
  echo 'GEOPTIMIZE_REPORT'
} >> "$GITHUB_OUTPUT"

if [ "$FAIL_ON_LOW_SCORE" = 'true' ]; then
  echo "::notice::geoptimize blocking mode: score $SCORE/100 (project threshold: $MIN_SCORE)"
  if [ "$SCORE" -lt "$MIN_SCORE" ]; then
    echo "::error::Readiness score $SCORE is below the project threshold $MIN_SCORE"
    exit 1
  fi
else
  echo "::notice::geoptimize advisory mode: score $SCORE/100 (no blocking threshold applied)"
fi
