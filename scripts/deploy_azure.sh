#!/usr/bin/env bash
set -euo pipefail

# CareBridge AI — Secure Azure Container Apps Deployment Script
# Target: Azure for Students (Consumption workload, japaneast, $0 idle)
# Security: Reads ~/.carebridge-cloud.env without printing secrets; prompts for Docker Hub token.

RESOURCE_GROUP="carebridge-rg"
LOCATION="eastasia"
ENVIRONMENT="carebridge-env"
APP_NAME="carebridge-ai"
IMAGE="docker.io/bhargava76/carebridge-ai:v1.0"
DOCKERHUB_USER="bhargava76"
CLOUD_ENV_FILE="${HOME}/.carebridge-cloud.env"

if [[ ! -f "${CLOUD_ENV_FILE}" ]]; then
  echo "ERROR: ${CLOUD_ENV_FILE} not found." >&2
  exit 1
fi

# 1. Verify Azure subscription & spending protection (SpendingLimit=On)
SUB_ID="$(az account show --query id -o tsv)"
SUB_NAME="$(az account show --query name -o tsv)"
SUB_STATE="$(az account show --query state -o tsv)"
SPENDING_LIMIT="$(az rest --method get --url "https://management.azure.com/subscriptions/${SUB_ID}?api-version=2022-12-01" --query "subscriptionPolicies.spendingLimit" -o tsv)"
if [[ "${SUB_STATE}" != "Enabled" || "${SPENDING_LIMIT}" != "On" ]]; then
  echo "ERROR: Azure subscription '${SUB_NAME}' must be Enabled with SpendingLimit=On (state=${SUB_STATE}, spendingLimit=${SPENDING_LIMIT})." >&2
  exit 1
fi
echo "Verified Azure subscription: ${SUB_NAME} (${SUB_STATE}, SpendingLimit=${SPENDING_LIMIT})"

# 2. Load required secrets from ~/.carebridge-cloud.env securely (without printing)
set -a
# shellcheck disable=SC1090
source "${CLOUD_ENV_FILE}"
set +a

: "${DATABASE_URL:?DATABASE_URL must be set in ~/.carebridge-cloud.env}"
: "${SUPABASE_URL:?SUPABASE_URL must be set in ~/.carebridge-cloud.env}"
: "${SUPABASE_SECRET_KEY:?SUPABASE_SECRET_KEY must be set in ~/.carebridge-cloud.env}"

if [[ -z "${SECRET_KEY:-}" ]]; then
  SECRET_KEY="$(openssl rand -hex 32)"
  printf '\nSECRET_KEY=%s\n' "${SECRET_KEY}" >> "${CLOUD_ENV_FILE}"
  chmod 600 "${CLOUD_ENV_FILE}"
fi
if [[ "${SECRET_KEY}" == "carebridge-local-dev-secret-key-change-in-production-64chars" ]]; then
  echo "ERROR: SECRET_KEY must not be the local development default." >&2
  exit 1
fi
JWT_SECRET_VALUE="${SECRET_KEY}"

if [[ -z "${ADMIN_INITIAL_PASSWORD:-}" ]]; then
  ADMIN_INITIAL_PASSWORD="$(openssl rand -base64 24 | tr -d '\n')"
  printf '\nADMIN_INITIAL_PASSWORD=%s\n' "${ADMIN_INITIAL_PASSWORD}" >> "${CLOUD_ENV_FILE}"
  chmod 600 "${CLOUD_ENV_FILE}"
fi
if [[ "${ADMIN_INITIAL_PASSWORD}" == "DemoAdmin2026!" || ${#ADMIN_INITIAL_PASSWORD} -lt 12 ]]; then
  echo "ERROR: ADMIN_INITIAL_PASSWORD must be at least 12 characters and not DemoAdmin2026!." >&2
  exit 1
fi

# 3. Prompt securely for Docker Hub read-only access token
read -rsp "Enter Docker Hub read-only access token for ${DOCKERHUB_USER}: " DOCKERHUB_TOKEN
echo ""
if [[ -z "${DOCKERHUB_TOKEN}" ]]; then
  echo "ERROR: Docker Hub token cannot be empty." >&2
  exit 1
fi

# 4. Reuse existing Resource Group or create in eastasia
if [[ "$(az group exists --name "${RESOURCE_GROUP}")" == "true" ]]; then
  echo "Reusing existing resource group ${RESOURCE_GROUP}..."
else
  echo "Creating resource group ${RESOURCE_GROUP} in ${LOCATION}..."
  az group create \
    --name "${RESOURCE_GROUP}" \
    --location "${LOCATION}" \
    --output none
fi

# 5. Create Container Apps Environment (Consumption, no Log Analytics)
echo "Ensuring Container Apps environment ${ENVIRONMENT}..."
az containerapp env create \
  --name "${ENVIRONMENT}" \
  --resource-group "${RESOURCE_GROUP}" \
  --location "${LOCATION}" \
  --logs-destination none \
  --output none

# 6. Deploy Container App with protected secrets, internal ingress, and 1 temporary replica
echo "Deploying ${APP_NAME} (1 vCPU, 2.0 GiB, internal ingress, 1 temporary replica)..."
az containerapp create \
  --name "${APP_NAME}" \
  --resource-group "${RESOURCE_GROUP}" \
  --environment "${ENVIRONMENT}" \
  --image "${IMAGE}" \
  --registry-server "docker.io" \
  --registry-username "${DOCKERHUB_USER}" \
  --registry-password "${DOCKERHUB_TOKEN}" \
  --cpu 1.0 \
  --memory 2.0Gi \
  --target-port 7860 \
  --ingress internal \
  --min-replicas 1 \
  --max-replicas 1 \
  --secrets \
    "database-url=${DATABASE_URL}" \
    "supabase-url=${SUPABASE_URL}" \
    "supabase-secret-key=${SUPABASE_SECRET_KEY}" \
    "jwt-secret-key=${JWT_SECRET_VALUE}" \
    "admin-initial-password=${ADMIN_INITIAL_PASSWORD}" \
    "jooble-key-uk=${JOOBLE_API_KEY_UK:-}" \
    "jooble-key-de=${JOOBLE_API_KEY_DE:-}" \
    "jooble-key-ae=${JOOBLE_API_KEY_AE:-}" \
  --env-vars \
    "APP_ENV=production" \
    "DEBUG=false" \
    "PORT=7860" \
    "STORAGE_BACKEND=supabase" \
    "SUPABASE_STORAGE_BUCKET=${SUPABASE_STORAGE_BUCKET:-carebridge-credentials}" \
    "ENABLE_PUBLIC_LIVE_FEED_REDISTRIBUTION=false" \
    "ENABLE_PUBLIC_DEMO_ACCOUNTS=true" \
    "DATABASE_URL=secretref:database-url" \
    "SUPABASE_URL=secretref:supabase-url" \
    "SUPABASE_SECRET_KEY=secretref:supabase-secret-key" \
    "SECRET_KEY=secretref:jwt-secret-key" \
    "ADMIN_INITIAL_PASSWORD=secretref:admin-initial-password" \
    "JOOBLE_API_KEY_UK=secretref:jooble-key-uk" \
    "JOOBLE_API_KEY_DE=secretref:jooble-key-de" \
    "JOOBLE_API_KEY_AE=secretref:jooble-key-ae" \
  --output none

unset DOCKERHUB_TOKEN DATABASE_URL SUPABASE_URL SUPABASE_SECRET_KEY JWT_SECRET_VALUE ADMIN_INITIAL_PASSWORD JOOBLE_API_KEY_UK JOOBLE_API_KEY_DE JOOBLE_API_KEY_AE

# 7. Verify startup and scale down to 0 replicas until restricted HTTPS ingress is configured
echo "Verifying startup status..."
az containerapp show \
  --name "${APP_NAME}" \
  --resource-group "${RESOURCE_GROUP}" \
  --query "{name:name,runningStatus:properties.runningStatus,provisioningState:properties.provisioningState}" \
  -o table

echo "Scaling ${APP_NAME} to min-replicas=0 (idle $0) until restricted HTTPS ingress is configured..."
az containerapp update \
  --name "${APP_NAME}" \
  --resource-group "${RESOURCE_GROUP}" \
  --min-replicas 0 \
  --max-replicas 1 \
  --output none

echo "Deployment preparation and verification complete."
