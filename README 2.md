# Saathi · साथी

An AI interpreter for routine calls between a newcomer and a BC clinic, landlord or city office.
The newcomer speaks Hindi; the office chooses English or Canadian French.
Built for the AWS "Amplify Your Ideas" hackathon.

Not a replacement for a certified medical or legal interpreter. Use made-up data only.

## How it works

1. The browser streams microphone audio to Amazon Transcribe over a 60-second signed URL.
2. `/api/interpret` translates with Amazon Bedrock, using a BC clinic and housing glossary (`src/lib/glossary.ts`).
3. Amazon Polly speaks the translation, and both languages appear in the transcript.

## Run locally

Needs Node 22.12+ and an AWS account.

```bash
npm install
aws login
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 in Chrome or Safari and allow the microphone.

Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Deploy (AWS Amplify Gen 3, preview)

The app calls Transcribe and Polly, which have no built-in Amplify integration, so it uses
its own IAM role. Replace `<account>` in `infra/*.json`, review both files, then:

```bash
aws iam create-role --role-name saathi-preview-amplify --assume-role-policy-document file://infra/trust.json
aws iam put-role-policy --role-name saathi-preview-amplify --policy-name saathi --policy-document file://infra/permissions.json
aws amplifygen3 create --name saathi --role-permissions-mode full --region us-east-1
aws amplifygen3 env edit --env preview --role-arn arn:aws:iam::<account>:role/saathi-preview-amplify --region us-east-1
aws amplifygen3 var set AI_MODEL_ID us.amazon.nova-lite-v1:0 -e preview --region us-east-1
aws amplifygen3 deploy --region us-east-1
```

Before deploying, also create the table that holds the usage counters:

```bash
aws dynamodb create-table --region us-east-1 --table-name saathi-limits-preview --billing-mode PAY_PER_REQUEST --attribute-definitions AttributeName=pk,AttributeType=S --key-schema AttributeName=pk,KeyType=HASH
aws dynamodb update-time-to-live --region us-east-1 --table-name saathi-limits-preview --time-to-live-specification Enabled=true,AttributeName=expires
aws amplifygen3 var set LIMITS_TABLE saathi-limits-preview -e preview --region us-east-1
```

## Usage limits

The deployed URL is public with no sign-in, so `src/lib/limits.ts` caps use. Days are UTC.

| | Per visitor per minute | Per visitor per day | Everyone per day |
| --- | --- | --- | --- |
| Translations | 15 | 100 | 1,000 |
| Microphone sessions | 10 | 60 | 200 |

**Spending stop:** every request also adds its estimated cost to a running total, and the app pauses for good
at `SPEND_CAP_USD` (default $40, under a $50 AWS credit). This is the app's own estimate, not your AWS bill,
and it does not count local development.

The app stops the microphone after 60 seconds. That is enforced in the browser only: someone writing their own
client could hold a Transcribe session open much longer, so the caps do not strictly bound speech cost.

## Status

- [x] Hindi ↔ English and Hindi ↔ French turn loop (code, unit tests, production build)
- [x] Transcribe, Bedrock and Polly verified live (synthetic speech; microphone not yet tried)
- [x] Preview deployed and tested (production not deployed; it needs its own limited role first)
- [ ] Sign-in
- [ ] Read-back of dates, times, doses and amounts
- [ ] Punjabi push-to-talk (text-only output first)
- [ ] Two-language call summary
- [ ] Accuracy comparison against a plain translation chain
- [ ] OSI license, cost write-up, demo video, article
