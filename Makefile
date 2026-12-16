# Auth0's own tooling for each Action, in the image their templates use, pinned. `make test` runs the specs
# and the configuration's schema check, `make zip` builds the two packages a Marketplace submission takes.
IMAGE := auth0/marketplace-integration-tools@sha256:afe79c7ebc1250f131bd4d147d5578d89de2cb63d445c94759a9185edcfcc719
FLOWS := pre-user-registration post-login

test:
	@for flow in $(FLOWS); do \
		docker run --rm -v "$(CURDIR)/$$flow/integration:/data/integration" $(IMAGE) npm run test:action || exit 1; \
	done

lint:
	@for flow in $(FLOWS); do \
		docker run --rm -v "$(CURDIR)/$$flow/integration:/data/integration" $(IMAGE) npm run integration:lint || exit 1; \
	done

zip:
	@for flow in $(FLOWS); do \
		rm -f $$flow.zip && (cd $$flow && zip -qr ../$$flow.zip integration media) || exit 1; \
	done

.PHONY: test lint zip
