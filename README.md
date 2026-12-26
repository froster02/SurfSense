# SurfSense · Personal workspace

This is [froster02’s independent project](https://github.com/froster02/SurfSense). It preserves the original repository history and uses its own main branch, code review and release destinations. All personal changes belong here. The workspace combines local research with a private tracker dashboard under development.

## Run your own build

Build from the repository root on a machine with Docker. The first build downloads application dependencies and model assets. Run these commands on the branch you want to test.

```sh
docker build -f docker/surfsense/Dockerfile -t froster02/surfsense:local .
docker compose -f docker/surfsense/docker-compose.yml up -d --pull never
```

Open [the local workspace](http://127.0.0.1:4929) and set a password before connecting accounts. Compose uses a separate project name and volume. Existing installations and their data remain separate. Keep the loopback binding and authentication enabled. Stop with `docker compose -f docker/surfsense/docker-compose.yml down`. Do not remove the volume.

The original installers do not contain this project's features. No signed personal release is published. Use a source build until the owner configures release signing. The archived packaging recipes and public website reference the original distribution.

## Development

Follow [project instructions](AGENTS.md), [contribution rules](CONTRIBUTING.md) and [security guidance](SECURITY.md). Open pull requests only against **froster02/SurfSense** on **main**. The [tracker implementation PR](https://github.com/froster02/SurfSense/pull/2) includes the integration guide, handoff instructions and progress log.

## Attribution

Derived from [SurfSense by MODSetter and contributors](https://github.com/MODSetter/SurfSense) under [Apache-2.0](LICENSE). The [original README](UPSTREAM.md) and its translated editions are preserved as historical documentation. This independently modified version changes project routing, local build defaults and personal workflows.
