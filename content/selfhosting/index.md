# Selfhosting

## Setup

![Four devices on the mallory ZeroTier network: cleopatra, the server, with victoria, umbrella and the NAS](/selfhosting/setup.svg)

- **Network**: [ZeroTier](https://www.zerotier.com), mallory
- **Access**: mallory only, for most services
- **cleopatra**: ThinkPad T480s, [Arch Linux](https://archlinux.org), server
- **victoria**: MacBook
- **umbrella**: phone
- **NAS**: [UGREEN](https://nas.ugreen.com) 2-bay, 2 × 12 TB mirrored, coming soon
- **HTTPS**: [Caddy](https://caddyserver.com), certificates via [Porkbun](https://porkbun.com) DNS
- **Fallback**: [Tailscale](https://tailscale.com)
- **Containers**: [Docker](https://www.docker.com)
- **Reboots**: unattended, TPM disk unlock and hardware watchdog

## Services

- **Photos**: [Immich](https://immich.app)
- **DNS**: [AdGuard Home](https://adguard.com/en/adguard-home/overview.html) over [Unbound](https://nlnetlabs.nl/projects/unbound/about/)
- **Notifications**: [ntfy](https://ntfy.sh)
- **Notes sync**: [Obsidian](https://obsidian.md) LiveSync on [CouchDB](https://couchdb.apache.org)
- **Mail**: [Postfix](https://www.postfix.org), [Dovecot](https://www.dovecot.org), [Rspamd](https://rspamd.com), [ClamAV](https://www.clamav.net)
- **Remote desktop**: [FreeRDP](https://www.freerdp.com)
- **Network status**: mallory, homebrew
- **Voice agent**: Tibbers, homebrew, calls my phone via [Telnyx](https://telnyx.com)
