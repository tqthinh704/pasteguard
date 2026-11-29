export const samples = {
  log: {
    paste: `2026-11-23T09:14:06Z ERROR upload-worker retry exhausted
request_id=demo-0942 source_ip=192.0.2.42
aws_access_key_id=AKIAEXAMPLE000000000
retry_token=F4kE-Example_8J0pTs4Rq6Bw
endpoint=https://demo:fake-password@storage.example.com/v1/upload
Owner Avery Example filed this under internal project Paper Comet.
Cause: service returned 503 after three attempts.`,
    question: 'What happened and what should the on-call engineer check next?',
  },
  email: {
    paste: `From: Mina Example <mina@example.com>
To: support@example.com
Subject: Replacement item arrived damaged

Hi, I’m writing on behalf of customer Example Lantern Co. Our replacement arrived damaged again.
Please call me at +1 202-555-0147 or ship to 123 Fictional Lane, Sample City.
The test file also lists CCCD: 000000000001.

Thanks,
Mina Example`,
    question: 'Draft a short reply that acknowledges the issue and offers a next step.',
  },
  contract: {
    paste: `DEMO AGREEMENT — Fictional text
Customer: Example Kiteworks Ltd.
Contact: Rowan Sample <rowan@example.com>
Registered office: 88 Imaginary Avenue, Model Town
Internal project: Velvet Orbit
Test IBAN: GB82 WEST 1234 5698 7654 32

The customer may terminate with 30 days’ written notice.
Fees are invoiced monthly and due within 15 calendar days.`,
    question: 'Summarize the notice and payment obligations in two bullets.',
  },
};
