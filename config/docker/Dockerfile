# Reproducible test runner: same browsers and OS as CI. Also the place to create visual baselines.
# Build from the repository root (the build context):
#   docker build -f config/docker/Dockerfile -t e2e .
#   docker run --rm -e TEST_ENV=dev -e HEALTH_WEALTH_MEMBER_PASSWORD -e HEALTH_WEALTH_ADMIN_PASSWORD ... -v "$PWD/results:/e2e/results" e2e
FROM mcr.microsoft.com/playwright:v1.66.1-noble

WORKDIR /e2e
ENV CI=true \
    NODE_ENV=test \
    npm_config_update_notifier=false

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force

COPY --chown=pwuser:pwuser . .
RUN mkdir -p results && chown -R pwuser:pwuser results

# Browsers in the base image run as the unprivileged pwuser.
USER pwuser

# The config lives in config/; extra arguments (docker run ... <args>) are appended after it.
ENTRYPOINT ["npx", "playwright", "test", "--config=config/playwright.config.ts"]
CMD ["--project=*-chromium", "--project=*-api"]
