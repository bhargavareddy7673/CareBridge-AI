#!/usr/bin/env bash
set -euo pipefail

# Securely prompt for Jooble regional API keys and persist to ~/.carebridge-cloud.env (chmod 600).
CLOUD_ENV_FILE="${HOME}/.carebridge-cloud.env"
touch "${CLOUD_ENV_FILE}"
chmod 600 "${CLOUD_ENV_FILE}"

read -rsp "Enter JOOBLE_API_KEY_UK (hidden): " UK_KEY; echo ""
read -rsp "Enter JOOBLE_API_KEY_DE (hidden): " DE_KEY; echo ""
read -rsp "Enter JOOBLE_API_KEY_AE (hidden): " AE_KEY; echo ""

for var in JOOBLE_API_KEY_UK JOOBLE_API_KEY_DE JOOBLE_API_KEY_AE; do
  if grep -q "^${var}=" "${CLOUD_ENV_FILE}"; then
    sed -i.bak "/^${var}=/d" "${CLOUD_ENV_FILE}" && rm -f "${CLOUD_ENV_FILE}.bak"
  fi
done

printf 'JOOBLE_API_KEY_UK=%s\nJOOBLE_API_KEY_DE=%s\nJOOBLE_API_KEY_AE=%s\n' "${UK_KEY}" "${DE_KEY}" "${AE_KEY}" >> "${CLOUD_ENV_FILE}"
chmod 600 "${CLOUD_ENV_FILE}"
unset UK_KEY DE_KEY AE_KEY
echo "Jooble API keys saved securely to ${CLOUD_ENV_FILE} (permissions 600)."
