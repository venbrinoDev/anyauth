# AnyAuth Design Research

## Sources reviewed

- Dribbble search for minimal SaaS dashboards and auth flows: <https://dribbble.com/search/saas-dashboard>
- Dribbble search for login and authentication UI patterns: <https://dribbble.com/search/login-screen>
- Stripe product and dashboard design references: <https://stripe.com/>
- Linear product design references: <https://linear.app/>
- Clerk sign-in flow guidance: <https://clerk.com/docs/guides/development/custom-flows/authentication/sign-in-or-up>
- Auth0 consent and authorization guidance: <https://auth0.com/docs/get-started/applications/confidential-and-public-applications/user-consent-and-third-party-applications>
- Google Account third-party access management references: <https://support.google.com/accounts/answer/3466521>

## Patterns carried into the UI

### 1. Trust starts with visibility

Modern authentication products keep sign-in focused, sparse, and obvious. The user should always understand:

- which app they are connecting
- which business or agent is requesting access
- what happens next after login

### 2. Consent needs grouped risk, not flat scope dumps

OAuth and connected app experiences work better when permissions are grouped into understandable levels:

- read
- write
- sensitive or approval-gated

This reduces cognitive load and makes high-risk actions easier to spot.

### 3. Connected apps dashboards prioritize scanability

Modern SaaS dashboards typically use:

- clear card/list layouts
- compact status indicators
- restrained accent color
- strong typographic hierarchy
- actions kept close to the relevant object

### 4. Minimal systems feel more trustworthy

The most credible products in this space avoid noisy surfaces and visual gimmicks. The interface should rely on:

- whitespace
- subtle borders
- soft layering
- limited color
- clear labels and status language

## Resulting design system

- Typography: large editorial headings with compact labels and highly readable body copy
- Spacing: 4px/8px-derived system for rhythm and consistent breathing room
- Color: warm neutral background, dark ink text, blue primary accent, green success, red risk
- Surfaces: soft glass-like cards with thin borders and low shadow
- Actions: primary, secondary, and danger buttons with consistent sizing
- Status language: active, expired, revoked, approval required

## Product tone

AnyAuth should feel calm, controlled, and infrastructure-grade. The interface is designed to reassure users that the system protects them first and automates second.
