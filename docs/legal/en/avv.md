# Data processing agreement (DPA)

Version: {{effectiveDate}}

## Parties
This agreement pursuant to Art. 28 (3) GDPR applies between the customer using {{product}} ("Controller") and {{name}}, {{address}} ("Processor"). It is agreed upon conclusion of the user agreement under the GTC ({{domain}}/agb) and applies for its duration and until the data has been completely deleted.

## 1. Subject matter, nature and purpose
The Processor makes the software {{product}} available to the Controller and processes personal data exclusively in order to operate the software: storing, displaying, transmitting to authorised users, backing up, sending notifications, creating exports and deleting. If the Controller has activated the optional AI assistant, this also includes creating suggestions (summaries and suggested replies to check-ins), which the Controller reviews before any use. If the Controller has activated the optional AI plan draft, this also includes creating suggested training and nutrition plans from the health questionnaire, which the Controller likewise reviews and edits before any use. If the Controller has activated the optional check-in by voice, this also includes pre-filling check-in answers from the text the client has spoken or typed and creating a short summary; the client reviews the answers before submitting.

## 2. Types of data
- Master data of end users (name, email address, phone number, date of birth, address)
- Coaching data (goals, training and nutrition plans, training and nutrition entries, habits, tasks, check-ins, notes, reports)
- Health data under Art. 9 GDPR, insofar as the Controller collects it (e.g. body measurements, complaints, allergies, injuries, progress photos, videos)
- Communication data (messages, group and community posts, files)
- Contract and billing data between the Controller and end users (contracts, invoices, payment status)
- Appointment, course and check-in data
- Usage and log data (sign-in times, technical logs without content)

## 3. Data subjects
- Clients and leads of the Controller
- Team members of the Controller
- Visitors to the Controller's website and forms

## 4. Instructions
The Processor processes the data only on documented instructions from the Controller, including with regard to transfers to third countries, unless it is legally obliged to carry out other processing; in that case it informs the Controller of the legal requirement before processing, unless the law prohibits this. Instructions are this agreement, the settings and functions of the software and instructions in text form to {{email}}. If the Processor considers an instruction to be unlawful, it informs the Controller immediately.

## 5. Confidentiality
The Processor only uses persons who are bound to confidentiality or are subject to a statutory obligation of secrecy. Platform administrators have no access to message content; customer data is only accessed insofar as this is necessary for troubleshooting or on instruction.

## 6. Technical and organisational measures (Art. 32 GDPR)
- Encrypted transmission (TLS) and encrypted storage at the sub-processors
- Strict tenant separation at database level (row level security) and role-based permission concept
- Holiday cover: access by a team member of the same organisation designated by the controller only for a fixed period (at most 92 days) and only to name, direct chat and check-ins of the clients concerned; starts and ends automatically; creating and ending cover is logged without content
- Two-factor sign-in, minimum password length, limitation of sign-in attempts
- Private file storage, access only via short-lived signed links after a permission check; removal of image metadata
- Logging of security-relevant events without content; no sensitive data in logs, URLs or notification texts
- Regular data backups by the database provider
- Automatic deletion periods for operational data; export and deletion functions for data subject rights
- Hosting exclusively in data centres in the EU (Frankfurt am Main); excepted is the creation of suggestions by the optional AI assistant, the optional AI plan draft and the optional check-in by voice (see Sections 7 and 8)
- AI assistant: switched off by default; use only after activation by the Controller and explicit consent of the respective client; names, email addresses, phone numbers and links are replaced with placeholders before transmission; photos, videos and files are not transmitted; no automatic sending of content; monthly usage quota. AI reply suggestions in chat: likewise switched off by default, only after activation and consent of the respective client; only text messages (at most the latest 20) and style examples from chats with clients who have also consented, pseudonymised; suggestions are not stored and are only sent by the coach themselves. Check-in by voice: likewise switched off by default, only after activation and consent of the respective client; speech recognition takes place in the client's browser, audio recordings are neither received nor stored; only the text and the check-in questions are transmitted, pseudonymised and without sentences about medication, substances, diagnoses or therapies
The Processor may develop the measures further, provided that the level of protection is not reduced.

## 7. Sub-processors
The Controller approves the following sub-processors:
- Supabase Inc., USA – database, sign-in, file storage; storage location Frankfurt am Main (EU)
- Vercel Inc., USA – hosting of the application; server functions in Frankfurt am Main (EU)
- Stripe Payments Europe Ltd., Ireland – payment processing, insofar as the Controller uses payment functions
- Alfahosting GmbH, Halle (Saale), Germany – sending emails
- Anthropic Ireland, Limited, Dublin, Ireland, with Anthropic PBC, USA – creation of suggestions by the AI assistant for check-ins and of AI reply suggestions in chat (language model Claude), in each case only insofar as the Controller has activated the feature and the respective client has consented, and creation of training and nutrition plan drafts from the health questionnaire and pre-filling and summarising check-ins by voice, in each case only insofar as the Controller has activated this feature and the respective client has consented; processing also in the USA; no use of the data for training; deletion of inputs and outputs at the provider generally within 30 days
For push notifications, encrypted, content-neutral messages are delivered via the push service of the respective browser manufacturer.
The Processor informs the Controller in text form at least four weeks in advance of the engagement or replacement of a sub-processor. The Controller may object for an important reason under data protection law; if no agreement is reached, the Controller may terminate the contract as of the time of the change. The Processor contractually obliges sub-processors to an equivalent level of data protection.

## 8. Transfers to third countries
The data is stored in the EU. When the optional AI assistant is used, the check-in and history data or chat texts required for a suggestion, cleaned of names and contact details, or, when the optional AI plan draft is used, the cleaned questionnaire and body data, or, when the optional check-in by voice is used, the cleaned check-in text with the questions, are transmitted to Anthropic for processing; processing may take place in the USA because the provider does not offer processing exclusively in the EU. Insofar as sub-processors based in the USA can access data, this takes place on the basis of the EU-US Data Privacy Framework, insofar as the provider is certified, and otherwise on the basis of the European Commission's standard contractual clauses.

## 9. Support of the Controller
The Processor supports the Controller with appropriate measures in fulfilling data subject rights (in particular through the software's export and deletion functions), in the security of processing, in notifications of personal data breaches, in data protection impact assessments and in prior consultations (Art. 32 to 36 GDPR). If data subjects contact the Processor directly, it forwards the request to the Controller.

## 10. Personal data breaches
The Processor notifies the Controller of a personal data breach without undue delay after becoming aware of it, if possible within 24 hours, in text form with the information under Art. 33 (3) GDPR, insofar as available.

## 11. Deletion and return
The Controller can retrieve its data via the export functions during the term of the contract and up to 30 days after the end of the contract. The Processor then deletes the data within a further 60 days, unless there is a statutory obligation to retain it. Backups are overwritten as part of the regular rotation.

## 12. Evidence and audits
On request, the Processor provides the Controller with the information necessary to demonstrate compliance with its obligations, in particular this agreement, a description of the measures and evidence regarding the sub-processors. On-site audits are possible after timely notice (usually four weeks), during business hours and without disrupting operations; the Controller bears its own costs.

## 13. Final provisions
In the event of contradictions, this agreement takes precedence over the GTC insofar as the protection of personal data is concerned. Art. 82 GDPR applies to liability; otherwise, the liability rules of the GTC apply. German law applies.
