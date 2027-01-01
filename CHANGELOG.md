# Changelog

What each release changed for you, newest first. Each line is a commit's summary, linked to its full description and diff.

## 1.2.1 - 2027-01-01

### Fixes

- Let people on a phone network sign up where one public proxy marks the address they all share. `PROXY` no longer refuses a public proxy there, as it already let a residential or mobile one by. Datacenter and ISP proxies are still refused. With `DEBUG_LOGGING` on, the Action's log says when one went through, and setting `PHONE_PROXY` to `refuse` refuses them again ([`d583051`](https://github.com/vpndetection-io/auth0-plugin/commit/d583051bc0c9b9d83005af8bf3c6084047fb914e))

## 1.2.0 - 2026-12-26

### Features

- Let people on a phone network sign up where one phone with a proxy app marks the address they all share. A residential or mobile proxy there is no longer refused by `PROXY`, and that includes proxies that really run on somebody's phone. The new `PHONE_PROXY` setting, `allow` until you change it, refuses them again ([`a4c83ff`](https://github.com/vpndetection-io/auth0-plugin/commit/a4c83ffd84fdf381ff53b87990549257ef7f07f9)), ([`26dd884`](https://github.com/vpndetection-io/auth0-plugin/commit/26dd88478632d6c30e3223a22235c2a3217a6026))

## 1.1.0 - 2026-12-24

### Features

- With `SAVE_TO_PROFILE` on, give a refreshed token the signals of the user's last login ([`df22100`](https://github.com/vpndetection-io/auth0-plugin/commit/df221002e4d689308f7777ccd9d6d48c4aba2c72))

### Fixes

- Read `deny` and `refuse` as the same in both Actions, in any letter case. Any other word leaves the setting's default and is named in the log, where it used to let everyone through ([`df22100`](https://github.com/vpndetection-io/auth0-plugin/commit/df221002e4d689308f7777ccd9d6d48c4aba2c72))
- Judge a privacy relay as a relay alone: people on iCloud Private Relay or behind a company gateway were refused as a proxy, or as hosting, though relays are allowed ([`df22100`](https://github.com/vpndetection-io/auth0-plugin/commit/df221002e4d689308f7777ccd9d6d48c4aba2c72))

## 1.0.0 - 2026-12-16

### Features

- Refuse sign-ups, and check logins, that come through a VPN, Tor or a proxy ([`d46bcbf`](https://github.com/vpndetection-io/auth0-plugin/commit/d46bcbf569d5d64a2538b91f274d7e75369d8e3b))
