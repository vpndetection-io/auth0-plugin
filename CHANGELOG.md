# Changelog

What each release changed for you, newest first. Each line is a commit's summary, linked to its full description and diff.

## 1.1.0 - 2026-12-24

### Features

- With `SAVE_TO_PROFILE` on, give a refreshed token the signals of the user's last login ([`df22100`](https://github.com/vpndetection-io/auth0-plugin/commit/df221002e4d689308f7777ccd9d6d48c4aba2c72))

### Fixes

- Read `deny` and `refuse` as the same in both Actions, in any letter case. Any other word leaves the setting's default and is named in the log, where it used to let everyone through ([`df22100`](https://github.com/vpndetection-io/auth0-plugin/commit/df221002e4d689308f7777ccd9d6d48c4aba2c72))
- Judge a privacy relay as a relay alone: people on iCloud Private Relay or behind a company gateway were refused as a proxy, or as hosting, though relays are allowed ([`df22100`](https://github.com/vpndetection-io/auth0-plugin/commit/df221002e4d689308f7777ccd9d6d48c4aba2c72))

## 1.0.0 - 2026-12-16

### Features

- Refuse sign-ups, and check logins, that come through a VPN, Tor or a proxy ([`d46bcbf`](https://github.com/vpndetection-io/auth0-plugin/commit/d46bcbf569d5d64a2538b91f274d7e75369d8e3b))
