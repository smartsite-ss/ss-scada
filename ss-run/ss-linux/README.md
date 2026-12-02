# Smart Site V7 - Linux Guide

This directory is the Linux staging area.

- `docker-compose.dev.yml` starts the development infrastructure (Redis, InfluxDB 2, and NanoMQ) on Linux.
- `node/` is the output directory of the Linux single-package publisher. It is generated at build time; do not edit it by hand.

The published package is self-contained when built with `--standalone`. It serves both the API and the web UI from one process, so Nginx is not required.

## 1. Prerequisites

For development from source:

- Linux with Docker Engine and the Compose plugin.
- Node.js 18 or newer (Node 20 LTS is recommended).
- pnpm, using the version pinned in the repository root `package.json`. pnpm is the only supported package manager.

For a published package:

- A Linux host with Node.js 20+, unless the package was built with `--with-node`.
- `tar` and `gzip` if you distribute the archive produced by `--zip`.
- `sudo` is only needed when installing the optional systemd service.

## 2. Development from source

All commands in this section are run from the repository root.

### 2.1 Start the development infrastructure

The Windows release bundles native executables under `ss-run/ss/base_services/`; those executables cannot run on Linux. Use the Compose file in this directory instead:

```bash
docker compose -f ss-run/ss-linux/docker-compose.dev.yml up -d
docker compose -f ss-run/ss-linux/docker-compose.dev.yml ps
```

You can also run Compose from this directory:

```bash
cd ss-run/ss-linux
docker compose -f docker-compose.dev.yml up -d
```

Services exposed to the host:

| Service | Address | Development credentials |
| --- | --- | --- |
| Redis | `localhost:6379` | No password (development only) |
| InfluxDB 2 | `http://localhost:8086` | Token `fresh-token-abc`, org `ss-org`, bucket `ss_node_data`; UI user `admin`, password `admin123` on first setup |
| NanoMQ MQTT | `mqtt://localhost:1883` | No authentication |
| NanoMQ WebSocket | `localhost:8883` | No authentication |

These values match `ss-services/ss-node/.env.dev`. They are development defaults and must not be used in production.

Useful commands:

```bash
# Follow logs
docker compose -f ss-run/ss-linux/docker-compose.dev.yml logs -f

# Stop services but keep named volumes
docker compose -f ss-run/ss-linux/docker-compose.dev.yml down

# Stop services and delete all development data in the named volumes
docker compose -f ss-run/ss-linux/docker-compose.dev.yml down -v
```

### 2.2 Start backend and frontend

```bash
bash bin/start.sh
```

The launcher starts both services in the background and stops them on `Ctrl-C`. Logs are written to:

- `bin/logs/backend.log`
- `bin/logs/frontend.log`

To start only one side:

```bash
bash bin/start-backend.sh
bash bin/start-frontend.sh
```

Development URLs:

| Page | URL |
| --- | --- |
| Frontend | `http://localhost:5173` |
| Editor | `http://localhost:5173/editor` |
| System management | `http://localhost:5173/system` |
| Backend API | `http://localhost:4000` |
| Swagger | `http://localhost:4000/api/docs` |
| Health check | `http://localhost:4000/api/v1/system/health` |

## 3. Build a Linux release

Publishing is a manual step. Run the publisher from the repository root on a Linux host:

```bash
bash bin/publish-smart-site.sh --platform=linux --standalone --port=4200
```

A typical deliverable with a bundled Node runtime, systemd unit, and archive is:

```bash
bash bin/publish-smart-site.sh --platform=linux --standalone --with-node --service --zip
```

The default output is:

```text
ss-run/ss-linux/node/
```

With `--zip`, a `tar.gz` archive and a `.sha256` checksum file are written next to that directory. Linux archives use `tar.gz` so that executable bits are preserved.

Common options:

| Option | Meaning |
| --- | --- |
| `--platform=linux` | Select the Linux output layout. |
| `--port=<n>` | Runtime HTTP port; the default is `4200`. |
| `--standalone` | Shortcut for `--with-data --with-services`; the complete folder can be copied to the target machine. |
| `--with-node` | Bundle `node/bin/node` so the target does not need a separate Node installation. |
| `--service` | Generate `systemd/smart-site-<port>.service` plus `install-service.sh` and `uninstall-service.sh`. |
| `--zip` | Create a `tar.gz` archive and a SHA-256 checksum file. |
| `--no-user-data` | With `--with-data`, exclude user databases, projects, and plugin configuration for a first-install package. |
| `--no-build` | Reuse existing frontend/backend build artifacts. |
| `--no-deps` | Skip dependency copying; useful for a fast config-only repackage. |
| `--self-test` | Start the built package once, probe it, and record the result in `VERSION.json`. |

Important: a Linux package must be built on a Linux host when dependencies are copied, because native modules are OS- and architecture-specific. Cross-packaging from another host requires `--no-deps` and a prepared Linux `node_modules` baseline.

## 4. Run a published package

Enter the generated package directory:

```bash
cd ss-run/ss-linux/node
```

Optional pre-flight check:

```bash
./self-test.sh
```

Start in the foreground:

```bash
./start.sh
```

`start.sh` reads the package `.env`, calls `_start-services.sh` when bundled base services are present, and then starts the application. Default URLs are:

| Page | URL |
| --- | --- |
| Application | `http://localhost:4200/` |
| Swagger | `http://localhost:4200/api/docs` |
| Health check | `http://localhost:4200/api/v1/system/health` |

Other package scripts:

```bash
./status.sh    # Process, port, health, and version status
./stop.sh      # Stop only this package's processes
```

### systemd service

When the package was built with `--service`:

```bash
sudo ./install-service.sh
systemctl status smart-site-4200.service
sudo ./uninstall-service.sh
```

Replace `4200` with the port used at build time.

### Deploy an archive

```bash
sha256sum -c <archive>.tar.gz.sha256
tar -xzf <archive>.tar.gz
cd node
./start.sh
```

## 5. Configuration and data notes

- The generated `.env` in the package root is the runtime configuration file. Change `PORT`, Redis/InfluxDB/MQTT settings, or paths there and restart the package.
- In `--standalone` mode, `DATA_DIR=./data`, `RUN_DIR=.`, and `BASE_SERVICES_DIR=./base_services` are resolved from the package root. The folder can be moved as a whole.
- Without `--standalone`, the package reuses data and services outside the package directory. Moving the folder requires updating those paths in `.env`.
- Do not run two instances against the same `DATA_DIR`. Use a separate data directory and a different port for each instance.
- The Compose file is for Linux development infrastructure. A production single-package deployment does not require Docker or the Compose file.
- Keep shell scripts in LF format. Generated scripts are created executable; if files were copied in another format, run `chmod +x *.sh` before starting.
