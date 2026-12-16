# PhoneBook

> I am new to programming, but love using Technology in daily life and work! Through this
> project, I am sharing a useful utility that has been created under my direction with the help
> of AI. Do bear in mind that this is a work in progress, and will continue to improve. I hope
> it can help you make the most of your phonebook, as it does for me.
>
> This repository is being made available in the spirit of open source. Readers are advised to
> use the commands and instructions here with care. The creator accepts no responsibility for
> system damage, data loss or other consequences resulting from their use.
>
> For more advanced ideas, decisions and lessons from building with AI:
> Project KnowHow @ <https://naveen.bachwani.com/knowhow/>

Clean up and enrich a Google Contacts export on your own computer - free, private, no sign-up.

PhoneBook reads the `.vcf` or `.csv` file you export from
[contacts.google.com](https://contacts.google.com), fixes messy names, suggests categories
(family / friend / work / medical / …), tidies duplicate junk in notes, and gives you a clean
file to import back. A free no-AI path merges duplicates and applies optional text rules; if you
want context-aware cleanup, bring your own free or paid AI key (Gemini, Groq, OpenRouter, or a
custom OpenAI-compatible endpoint).

**New here? Read the [Getting started guide](docs/GETTING_STARTED.md)** - exactly what cleaning
changes, what it never touches, and how to undo things.

## Privacy, in plain words

- Your contact file **never leaves your device**. There is no server, no account, no tracking.
- When you choose "Clean with AI", **names, emails, notes, organization and job title** are sent
  directly from your browser to the AI provider you picked. **Phones, addresses, birthdays and
  photos are not sent.**
- **Custom AI endpoints:** if you choose the Custom provider, the address you enter receives the
  names, emails, notes, organization and job title you choose to clean. Only use a provider you
  trust, ideally one you already have a business relationship with. Plain `http://` is blocked.
  There are no third-party scripts or analytics, your key and endpoint stay in this tab's memory,
  and the network-activity panel shows every outgoing request.
- **Why the custom option needs a broader allowlist:** to reach an endpoint we cannot know in
  advance, the hosted site now permits calls to any secure `https://` address, not just the three
  named providers. That is a deliberate tradeoff: the browser's extra block on unknown
  destinations is relaxed, while the no-third-party-script and no-analytics rules stay. Treat the
  address you enter as a trust decision.
- Your API key stays in this browser tab's memory and is forgotten when you close the tab.
- Every request is logged in an "Egress" panel you can open at any time - nothing hidden.
- Your existing notes and tags are **kept by default**. A tidier AI version of a note applies
  only when you click to accept it (and you can revert until download); anything new the AI adds
  is placed under a dated "Added by PhoneBook" marker; and you review every change before
  downloading.

## Clean without AI vs AI

**Clean without AI** is free, offline and private. It merges exact duplicate contacts and can
optionally title-case names (`RAM K SHARMA` -> `Ram K Sharma`) and remove a leading `+1` from
phone numbers. It follows exact text rules, so it cannot understand context: duplicate matching
is exact phone/email only, unusual capitalisation may still be wrong, job titles / emoji /
trailing "work"/"mobile"/"old" words stay, and it cannot suggest categories, tidy notes or fill
in an organization.

**Clean with AI** uses a free or paid key to add what the rules cannot: context-aware name fixes,
one suggested category per contact, tidier note suggestions you approve case by case, and an
organization filled in from an email domain. Phones, addresses, birthdays and photos are still
never sent.

## How to use it

1. Open the app in your browser.
2. Export contacts from [contacts.google.com](https://contacts.google.com) - click the **Export**
   button (the upward-arrow icon at the top of your contacts list; older layouts have it in the
   left sidebar) and choose **vCard (.vcf)** or **Google CSV**.
3. Drop the file into PhoneBook and preview what was found.
4. **No AI key?** On the preview screen, open **Clean without AI**, tick any optional rules, then
   click **Clean & review**. Duplicates are already merged when the file is read.
5. **Want context-aware cleanup?** Get a key (Gemini is the easiest - the app links you to it),
   or choose **Custom** and enter an OpenAI-compatible base URL, model and key. Then click
   **Clean with AI**.
6. Review the results, undo anything you disagree with, download the cleaned `.vcf`, and import
   it back at contacts.google.com. The app walks you through it - including how to keep a backup
   first and how to undo.

## CSV formats accepted

Google Contacts CSV exports work as-is. A simple CSV with a header row and **Name**, **Phone**
and **Email** columns also works, including `First Name` / `Last Name` instead of `Name`. Extra
columns are kept where possible.

```csv
Name,Phone,Email
Asha Rao,+1 415 555 0100,asha@example.com
```

## Custom AI endpoints

Choose **Custom** on the key screen to use any OpenAI-compatible endpoint, such as Fireworks.
Enter the base URL (for example `https://api.fireworks.ai/inference/v1`) and the exact model name
from that provider. If the provider does not offer a `/models` check, choose **Save without
testing** - the first cleaning run is the real test.

The warning shown in the app applies: the address you enter receives the names, emails, notes,
organization and job title you choose to clean. Only use a provider you trust. Plain `http://`
is blocked, and the app still runs entirely in your browser with no server of ours in the path.

## For developers

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run lint     # eslint
npm run build    # production build into dist/
```

- 100% static: no backend, no database, no environment secrets.
- Stack: Vite + React + TypeScript, hand-rolled vCard and CSV parsers (see
  `docs/ARCHITECTURE.md`).

## License

[AGPL-3.0](LICENSE) - free to use and modify; modifications offered as a network service must
share their source. The author retains the right to license the code on other terms.
