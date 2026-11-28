# Integrations and Real Data

## Open Government Data Platform India

The connector calls the data.gov.in resource API only when a verified resource ID and API key are configured. The current code targets the resource API format:

`https://api.data.gov.in/resource/{resource_id}?api-key=...&format=json&limit=...&offset=...`

The current public catalogue lists “Village-wise Self Help Group (SHG) and Members Count”, but the page reviewed did not publish a directly usable reference URL/resource ID. Confirm the live API metadata and schema before setting `NRLM_RESOURCE_ID`. Do not infer the ID from a catalogue slug.

The connector exposes records and metadata. It does not currently load private member identities, skills, orders or earnings. Public village-level counts must never be used as private SHG membership records.

## BHASHINI

The included adapter follows the official pipeline pattern and requires both:

- an inference key provided through approved BHASHINI onboarding; and
- the provider-issued pipeline compute configuration JSON.

The app currently exposes a text translation endpoint. It does not claim a production ASR/TTS pipeline has been provisioned. Configure language pairs and model services based on actual availability and test local accents, code-switching and number/date transcription with consented field audio.

Keep the inference key and configuration on the backend. Never put them in Vite environment variables.

## Groq order extraction

`GROQ_API_KEY` optionally enables structured extraction from buyer text using a configured model. It is used only for a draft; all extracted values require validation and leader review. If provider access fails or no key is configured, the LangGraph workflow uses a conservative local fallback. Provider data-retention and processing terms must be reviewed before using real buyer or member data.

## Existing SHG platforms

The repository does not claim live integrations with LokOS, SHE-LEAPS, eSaras, GoCoop, GeM, ONDC, Amazon or Flipkart. These can be useful upstream/downstream channels, but production connectors require official API documentation, partner approval, OAuth/client credentials, rate limits, data-sharing terms and field mapping.

For the first pilot, use controlled manual entry or a documented CSV import process approved by the SHG/federation. Maintain source and import timestamps.

## Payments

The API supports group approval and reconciliation of a payment reference. It does not initiate UPI, IMPS, NEFT or bank payouts. A future payment integration must use an authorised payment provider/acquiring relationship, transaction webhooks, signature verification, idempotency, beneficiary verification and a tested reconciliation process. Sangath must not claim a ledger entry is proof of transfer.

## Email

Member invitations require SMTP configuration in production. Invitation tokens are random, stored as hashes, single-use and expire after three days. Do not expose invitation tokens through production API responses.

## Integration acceptance checklist

- [ ] Legal/contractual approval and data-sharing agreement.
- [ ] Official API documentation and sandbox credentials.
- [ ] Data mapping and provenance.
- [ ] Least-privilege credentials and rotation.
- [ ] Rate limit and retry policy.
- [ ] Idempotency and reconciliation.
- [ ] Error monitoring and manual fallback.
- [ ] Consent and user notice updated.
