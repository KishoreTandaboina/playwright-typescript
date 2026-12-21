#!/usr/bin/env sh
# Creates ~/.pw-secrets/<namespace>.<env>.secrets.env with owner-only access (Linux/macOS).
# Usage: ./scripts/new-secrets-file.sh <env> [NAME ...]
# Names default to "requiredSecrets" in config/environments/<env>.json. Never overwrites; appends missing names.
set -eu

env_name="${1:-}"
case "$env_name" in
  '' | *[!a-z0-9-]*) echo "Usage: $0 <env> [NAME ...]  (env: lowercase letters, digits, -)" >&2; exit 2 ;;
esac
shift
namespace="${PW_SECRETS_NAMESPACE:-e2e}"
dir="${PW_SECRETS_DIR:-$HOME/.pw-secrets}"
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

if [ "$#" -eq 0 ]; then
  settings="$script_dir/config/environments/$env_name.json"
  [ -f "$settings" ] || { echo "No settings file $settings. Pass the names as arguments." >&2; exit 1; }
  set -- $(node -e "console.log((JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).requiredSecrets||[]).join(' '))" "$settings")
fi
for name in "$@"; do
  case "$name" in [A-Z]*) ;; *) echo "Invalid name: $name (use UPPER_SNAKE_CASE)" >&2; exit 2 ;; esac
done

case "$(cd "$(dirname "$dir")" 2>/dev/null && pwd)/$(basename "$dir")" in
  "$script_dir"/*) echo "The secrets folder must be outside the repository." >&2; exit 1 ;;
esac

umask 077
mkdir -p "$dir"
chmod 700 "$dir"
file="$dir/$namespace.$env_name.secrets.env"
if [ ! -f "$file" ]; then
  {
    echo "# Secrets for the '$env_name' test environment. Keep this file outside the repository; never commit or share it."
    echo "# Format: NAME=value, one per line. Tests read them with secrets.get('NAME'). Environment variables take precedence."
    for name in "$@"; do echo "$name=REPLACE_ME"; done
  } > "$file"
  echo "Created: $file"
else
  for name in "$@"; do
    grep -q "^[[:space:]]*$name[[:space:]]*=" "$file" || { echo "$name=REPLACE_ME" >> "$file"; echo "Added $name to $file"; }
  done
fi
chmod 600 "$file"
echo "Edit the file to replace each REPLACE_ME with the real value. Access is limited to $(id -un)."
