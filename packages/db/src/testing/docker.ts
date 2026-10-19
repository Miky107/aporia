import { spawnSync } from "node:child_process";

export const SKIP_REASON =
  "Docker is not available, so PostgreSQL integration tests are skipped. Start Docker and re-run the tests.";

export function isDockerAvailable(): boolean {
  const result = spawnSync("docker", ["info"], { stdio: "ignore", timeout: 15_000 });
  return result.status === 0;
}

function activeContextHost(): string | null {
  const result = spawnSync("docker", ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], {
    encoding: "utf8",
    timeout: 15_000,
  });
  const host = result.stdout.trim();
  return result.status === 0 && host.startsWith("unix://") ? host : null;
}

// Testcontainers only probes DOCKER_HOST and /var/run/docker.sock, not `docker context` endpoints.
// When DOCKER_HOST is unset and the active context uses another socket, adopt it. The Ryuk reaper
// bind-mounts the socket path, which fails for non-default sockets, so it is disabled here;
// the global teardown stops the container explicitly instead.
export function ensureDockerHost(env: NodeJS.ProcessEnv = process.env): void {
  if (env["DOCKER_HOST"] !== undefined) {
    return;
  }
  const host = activeContextHost();
  if (host !== null && host !== "unix:///var/run/docker.sock") {
    env["DOCKER_HOST"] = host;
    env["TESTCONTAINERS_RYUK_DISABLED"] ??= "true";
  }
}
