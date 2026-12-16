This Action checks every login for a VPN, Tor or a proxy. After a user logs in, the Action looks up the address the login comes from with the [VPNDetection](https://vpndetection.io) API, then lets the login through, requires multi-factor authentication (MFA) or denies it, signal by signal, and adds what it found to the user's tokens.

## Prerequisites

1. An Auth0 account and tenant. [Sign up](https://auth0.com/signup).
2. A VPNDetection account. [Sign up](https://app.vpndetection.io).
3. To require MFA for a signal, [MFA turned on](https://auth0.com/docs/secure/multi-factor-authentication/enable-mfa) for your tenant, with at least one factor.

## Set up VPNDetection

To give the Action access to the VPNDetection API, create a key for it:

1. Sign in to the [VPNDetection console](https://app.vpndetection.io/api/keys).
2. On the **API keys** page, create a key and copy it. You'll paste it into the Action's **API Key** field below.

## Add the Auth0 Action

**Note:** Once the Action is successfully deployed, all logins for your tenant will be processed by this integration. Before activating the integration in production, [install and verify this Action on a test tenant](https://auth0.com/docs/get-started/auth0-overview/create-tenants/set-up-multiple-environments).

1. Select **Add Integration** (at the top of this page).
1. Read the necessary access requirements, and select **Continue**.
1. Configure the integration using the following fields:
   * **API Key**: your VPNDetection API key. Without it, every login goes through unchecked.
   * **Logins Through a VPN**, **Tor**, **a Proxy**, **a Privacy Relay** and **a Hosting Network**: for each, **Let it through**, **Require MFA** or **Deny it**. A VPN or a proxy requires MFA and Tor is denied unless you choose otherwise; a relay, such as iCloud Private Relay, and a hosting network are let through.
   * **Add the Signals To**: the ID token (the default), the access token, both or neither. The claim is `https://vpndetection.io/signals`, holding `vpn`, `tor`, `proxy`, `relay` and `hosting` as `true` or `false`, and `vpn_provider` when the VPN is named.
   * **Save the Signals to app_metadata**: **On** also saves them, with when they were checked, to the user's `app_metadata` under `vpndetection` at every login.
   * **Addresses Never Checked**: IP addresses the Action never looks up, separated by commas. Add your own servers' addresses if your backend logs users in with the Resource Owner Password grant, since those logins carry your server's address.
   * **Debug Logging**: **On** writes each decision to the Action's logs while you set it up. Turn it off once you're live.
1. Add the integration to your Library by selecting **Create**.
1. In the modal that appears, select the **Add to flow** link.
1. Drag the Action into the desired location in the flow.
1. Select **Apply Changes**.

## Results

A login whose address raises a signal you deny stops with a message naming it, such as "Logins through Tor aren't allowed here. Try again without it." A signal set to **Require MFA** asks for the tenant's MFA, once per session. Every login the Action checks carries the claim you chose, so your application can act on it as well.

The Action never stops a login because of a failure on its side. When the VPNDetection API doesn't answer within 3 seconds, or answers with an error, the login goes through with no claim, and the Action's logs say why. A refresh token exchange isn't checked, since no one is there to complete MFA, and the login before it was. A private or reserved address raises no signal, and a signal your key's answers don't cover is left out of the claim and changes nothing.

## Troubleshooting

* **No claim appears**: check that **API Key** holds a working key and that **Add the Signals To** names the token you read. A missing or rejected key lets every login through without one, and the Action's logs say so.
* **Logins that should ask for MFA fail instead**: turn on MFA for your tenant with at least one factor, or set those signals to **Deny it** or **Let it through**.
* **A signal is never in the claim**: your key's answers don't cover it. Turn on **Debug Logging** and log in once; the logs name it.
* For anything else, write to [support@vpndetection.io](mailto:support@vpndetection.io).
