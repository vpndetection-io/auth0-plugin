This Action refuses sign-ups that come through a VPN, Tor or a proxy. Before Auth0 creates a user in a database or passwordless connection, the Action looks up the address the sign-up comes from with the [VPNDetection](https://vpndetection.io) API, then lets the sign-up through or refuses it with a message the visitor sees.

## Prerequisites

1. An Auth0 account and tenant. [Sign up](https://auth0.com/signup).
2. A VPNDetection account. [Sign up](https://app.vpndetection.io).

## Set up VPNDetection

To give the Action access to the VPNDetection API, create a key for it:

1. Sign in to the [VPNDetection console](https://app.vpndetection.io/api/keys).
2. On the **API keys** page, create a key and copy it. You'll paste it into the Action's **API Key** field below.

## Add the Auth0 Action

**Note:** Once the Action is successfully deployed, all new user registrations for your tenant will be processed by this integration. Before activating the integration in production, [install and verify this Action on a test tenant](https://auth0.com/docs/get-started/auth0-overview/create-tenants/set-up-multiple-environments).

1. Select **Add Integration** (at the top of this page).
1. Read the necessary access requirements, and select **Continue**.
1. Configure the integration using the following fields:
   * **API Key**: your VPNDetection API key. Without it, every sign-up goes through unchecked.
   * **Sign-ups Through a VPN**, **Tor** and **a Proxy**: what happens to a sign-up that comes through each. They're refused unless you choose **Let it through**.
   * **Sign-ups Through a Proxy on a Phone Network**: a residential, mobile or public proxy there is let through unless you choose **Refuse it**. Thousands of people share an address on a phone network, and one phone with a proxy app, or one public proxy, marks it for all of them. A datacenter or ISP proxy there is judged by **Sign-ups Through a Proxy**, as anywhere.
   * **Sign-ups Through a Privacy Relay** and **a Hosting Network**: let through unless you choose **Refuse it**. A relay, such as iCloud Private Relay, is a privacy feature rather than a way around a ban, and offices and cloud desktops sign up from hosting networks.
   * **Addresses Never Checked**: IP addresses the Action never looks up, separated by commas, or `none`. Add your own servers' addresses if your backend signs users up through the Authentication API, since those sign-ups carry your server's address.
   * **Debug Logging**: **On** writes each decision to the Action's logs while you set it up. Turn it off once you're live.
1. Add the integration to your Library by selecting **Create**.
1. In the modal that appears, select the **Add to flow** link.
1. Drag the Action into the desired location in the flow.
1. Select **Apply Changes**.

## Results

A sign-up from an address that raises a signal you refuse is stopped before the user is created, and the visitor sees a message naming it, such as "Sign-ups through a VPN aren't accepted here. Try again without it." The tenant's logs record the reason, such as `vpndetection_vpn`. Every other sign-up goes through as before.

The Action never stops a sign-up because of a failure on its side. When the VPNDetection API doesn't answer within 3 seconds, or answers with an error, the sign-up goes through and the Action's logs say why. A private or reserved address is never refused, and a signal your key's answers don't cover refuses nothing.

## Troubleshooting

* **Nothing is refused**: check that **API Key** holds a working key. A missing or rejected key lets every sign-up through, and the Action's logs say so.
* **A signal never refuses anyone**: turn on **Debug Logging** and sign up once. The logs name any signal your key's answers don't cover.
* **Sign-ups from your own backend are refused**: add your servers' addresses to **Addresses Never Checked**.
* For anything else, write to [support@vpndetection.io](mailto:support@vpndetection.io).
