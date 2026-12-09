# Saathi · साथी

An AI interpreter for routine calls between a newcomer and a BC clinic, landlord or city office.
The newcomer speaks Hindi or Punjabi (Punjabi replies are text only); the office chooses English or Canadian French.
Built for the AWS "Amplify Your Ideas" hackathon.

**Live demo:** https://preview-2cxd--saathi.amplify.app

Not a replacement for a certified medical or legal interpreter. Use made-up data only.

## Why I built Saathi

I came to Canada in 2018 and landed in Charlottetown, Prince Edward Island. After two years I moved to Laval, Quebec, for work. Quebec is a beautiful province, and I wanted to make it home.

But I didn't speak French, and that one barrier touched everything. I was raising a young child, so there was little time to learn a new language. Every routine call, whether to a doctor, a landlord or a city office, felt like a hurdle I wasn't ready for. Then Covid arrived. Between the pandemic and the language barrier, I had to move away.

I settled in British Columbia, close to my family, and it has been my home ever since. I love it here. But I have never stopped thinking about Quebec, and how differently it might have gone if I'd had a companion on those calls: someone to carry my words across and bring the answers back in a language I understood.

Saathi means "companion" in Hindi. It is the tool I wish I'd had. A newcomer speaks Hindi, the clinic or landlord hears English or French, and each side hears the other in their own language. It is built for the routine calls that decide whether a newcomer feels settled or shut out.

No one should have to leave a place they love because of a language barrier.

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

## Advanced: any language to any other

Turn on **Advanced** to pick any two of 51 languages. Every language has live speech recognition (Amazon
Transcribe streaming); 21 also have a spoken voice (Amazon Polly neural), and the rest show replies as text.
Each speech code and voice was checked against AWS on December 9, 2026. Translation quality varies by
language and has not been reviewed by speakers of each one. The simple view is unchanged: Hindi or Punjabi on
one side, English or Canadian French on the other.

## Accounts and saved calls

The interpreter needs no account. Signing in lets someone save a call's text and delete it later; audio is
never stored. Accounts and calls live in the app's Amplify backend (`migrations/`), where row level security
lets each person read and delete only their own. Email addresses are not verified, and there is no password
reset screen yet.

## Built with AWS Amplify

Saathi was built with Claude Code using the AWS Amplify agent skill (`aws-amplify`, from the AWS Agent
Toolkit), which guided the Gen 3 commands, the backend migration and the deployment. The CLI is
`aws amplifygen3`; the config is [amplify.jsonc](amplify.jsonc) and the schema is in [migrations/](migrations/).

| Service | Used for |
|---|---|
| Amplify hosting | Builds and serves the site and the two server routes |
| Amplify backend (Postgres, sign-in) | Optional accounts and saved calls, with row level security |
| Amazon Transcribe (streaming) | Live Hindi, Punjabi, English and Canadian French speech to text |
| Amazon Bedrock, Nova Lite | Glossary-aware translation |
| Amazon Polly (neural) | Spoken output |
| Amazon DynamoDB | Visitor limits and the spending stop |
| AWS IAM | A least-privilege role for the preview deployment |

A spoken turn costs about $0.003.

## Where requests come from

Each turn and each microphone session adds one to a daily count for the visitor's country and region
(for example Canada and British Columbia), taken from the headers CloudFront sets. No addresses, text,
audio or per-person data are stored, counts expire after 120 days, and a failure to count never blocks a call.
To read them: `aws dynamodb scan --table-name saathi-limits-preview --filter-expression "begins_with(pk, :g)" --expression-attribute-values '{":g":{"S":"geo#"}}'`.

## Observability

- **Structured logs:** each request to the two server routes writes one JSON line to CloudWatch
  (`saathi_request`: route, outcome, status, response time, languages, length). It never records what
  anyone said. See [src/lib/observe.ts](src/lib/observe.ts).
- **Access logs:** Amplify's access logs are on at 100% for the preview. They record each request's status,
  timing, country and the visitor's IP address, and are kept for 30 days.
- **Dashboard:** [infra/dashboard.json](infra/dashboard.json) is the CloudWatch dashboard `Saathi-preview`:
  requests by outcome, response times, language pairs, problems, site and server metrics, and requests by
  country. Install it with `aws cloudwatch put-dashboard --dashboard-name Saathi-preview --dashboard-body file://infra/dashboard.json`.
- **Spend and places:** estimated spend (`spend#total`, millionths of a dollar) and daily country counts are
  in the DynamoDB table `saathi-limits-preview`.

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
- [x] Optional sign-in and saved calls
- [ ] Read-back of dates, times, doses and amounts
- [x] Punjabi: live speech recognition, text-only replies (no Polly voice); needs native-speaker review
- [ ] Two-language call summary
- [ ] Accuracy comparison against a plain translation chain
- [x] OSI license (MIT)
- [ ] Cost write-up, demo video, article

## License

MIT. See [LICENSE](LICENSE).
