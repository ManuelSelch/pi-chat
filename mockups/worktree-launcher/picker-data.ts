const groups = {
  'Pi Tools': ['pi-chat', 'pi-server', 'pi-sdk-typescript', 'pi-desktop', 'pi-extensions', 'pi-memory', 'pi-docparser', 'pi-workflow', 'pi-plugins', 'pi-examples', 'pi-agent', 'pi-cli'],
  'Product': ['web-app', 'admin-console', 'api-gateway', 'auth-service', 'billing-service', 'customer-portal', 'event-worker', 'notifications', 'reporting', 'search-service', 'design-system', 'mobile-app'],
  'Platform': ['infra', 'deploy', 'runner-images', 'shared-config', 'monitoring', 'data-migrations', 'docs-site', 'integration-tests', 'release-tools', 'internal-tools', 'status-page', 'developer-portal'],
};

export const repos = Object.entries(groups).flatMap(([group, names]) => names.map(name => ({ name, group, base: name === 'docs-site' ? 'trunk' : 'main' })));
export type Repo = (typeof repos)[number];
export const recentRepos = ['pi-chat', 'pi-server', 'docs-site'];

export function refsFor(repo: Repo) {
  return {
    local: [repo.base, 'develop', ...(repo.name === 'pi-chat' ? ['feat/quick-switcher', 'feat/session-layout'] : []), 'release/2026-03', 'release/2026-04', 'chore/update-tooling'],
    remote: [repo.base, ...Array.from({ length: 18 }, (_, i) => `release/${i < 9 ? '2026' : '2025'}-0${(i % 9) + 1}-patch`), ...['session-drafts', 'session-reconnect', 'session-index', 'quick-switcher', 'worktree-launcher', 'worktree-cleanup', 'worktree-branch-picker', 'mobile-navigation', 'mobile-composer', 'remote-session-list', 'remote-host-labels', 'keyboard-navigation'].map(name => `feat/${name}`)].map(name => `origin/${name}`),
  };
}
