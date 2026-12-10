#!/usr/bin/env bash
# Push an image CI built to a registry without changing its digest, and print that digest (#45).
#
#   scripts/deploy/push-image.sh <oci-archive> <registry/name:tag>
#
# CI pushes the archive to a throwaway registry and smoke-tests it there; CD pushes the same archive to
# GHCR. Both get the same digest, or --preserve-digests fails the copy. Only the digest goes to stdout.
# PUSH_TLS_VERIFY=false allows a plain-HTTP registry (CI's throwaway one).
set -euo pipefail

archive="$1"
destination="$2"

digest_file="$(mktemp)"
trap 'rm -f "$digest_file"' EXIT

# --all: the archive holds an index (the image and its provenance), and the digest is the index's.
skopeo copy --all --preserve-digests --retry-times 3 --digestfile "$digest_file" \
  --dest-tls-verify="${PUSH_TLS_VERIFY:-true}" \
  "oci-archive:$archive" "docker://$destination" >&2

digest="$(<"$digest_file")"
if [[ ! "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "::error::No digest for $destination (got \"$digest\")." >&2
  exit 1
fi
echo "$digest"
