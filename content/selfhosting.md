# Selfhosting

## Setup

![Four devices on the mallory ZeroTier network: cleopatra, the server, with victoria, umbrella and the NAS](/selfhosting/setup.svg)

Every device is on one [ZeroTier](https://www.zerotier.com) network, mallory.

- **cleopatra**: ThinkPad T480s on [Arch Linux](https://archlinux.org). The server. Runs everything below.
- **victoria**: MacBook. Where I work.
- **umbrella**: My phone.
- **NAS**: Soon. A [UGREEN](https://nas.ugreen.com) 2-bay, 12 TB per bay, mirrored.

Most services only answer on mallory. [Caddy](https://caddyserver.com) serves them over HTTPS, with certificates through [Porkbun](https://porkbun.com) DNS. [Tailscale](https://tailscale.com) is the backup way in. Containers run in [Docker](https://www.docker.com).

cleopatra reboots on its own: TPM disk unlock, hardware watchdog.

## Services

- **Photos**: [Immich](https://immich.app)
- **DNS**: [AdGuard Home](https://adguard.com/en/adguard-home/overview.html) over [Unbound](https://nlnetlabs.nl/projects/unbound/about/)
- **Notifications**: [ntfy](https://ntfy.sh)
- **Notes sync**: [Obsidian](https://obsidian.md) LiveSync on [CouchDB](https://couchdb.apache.org)
- **Mail**: [Postfix](https://www.postfix.org), [Dovecot](https://www.dovecot.org), [Rspamd](https://rspamd.com), [ClamAV](https://www.clamav.net)
- **Remote desktop**: [FreeRDP](https://www.freerdp.com)
- **mallory**: Status page for the network. Mine.
- **Tibbers**: Voice agent that calls my phone, over [Telnyx](https://telnyx.com). Mine.
- **seats**: Watches TAMU class seats, registers when one opens. Mine.
- **im**: Private page for my goals and streaks. Mine.
- **Watchers**: Power, battery and WiFi events, sent to ntfy. Mine.
- **Agents**: Hosts for my coding agents.
