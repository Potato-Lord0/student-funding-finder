# Student Funding Finder

A website that matches students with scholarships, fellowships, grants and paid research, plus a weekly check that keeps the list current. Neither part uses AI, API keys or a paid service.

## Set it up

1. Create a **public** repository on GitHub and push these files to its `main` branch. (Free GitHub accounts can only publish a website from a public repository.)
2. In **Settings > Pages**, set Source to **GitHub Actions**.
3. In the **Actions** tab, open **Weekly check** and choose **Run workflow**.

Your site appears at `https://<your name>.github.io/<repository>/`. The first check is a trial: read its summary before you rely on it, because some sites may block automatic checks.

## What happens every Saturday evening

The check reads each official page and applies fixed rules:

| What the page shows | What happens |
|---|---|
| The saved deadline, with its year | Confirmed |
| One new future deadline, with its year | Award opens, and you are asked to glance at it |
| Several new deadlines, or a weekday that does not match its date | Goes to your review list |
| The saved deadline is missing | Review list. Hidden if still missing the next week |
| The page is gone (404) | Hidden |
| The deadline has passed | Closed |
| The site blocks automatic checks | Review list. Hidden 35 days after its last confirmation |

Your review list is a GitHub issue called **Awards to review**, updated each week and closed when it is empty.

## Settle a review item

Open the page yourself. Then go to **Actions > Confirm an award > Run workflow** and enter the award's code, whether it is open, and the deadline.

## When something breaks

A failed check opens an issue called **Checker problem** with the error. `npm run diagnose -- <award code>` shows what the checker saw. `CLAUDE.md` tells an AI assistant how to fix bugs here, and that is the only place AI is involved.

## Privacy

Profiles, resumes and drafts stay in each visitor's browser. The website has no server or accounts, and this repository holds only award listings. Each person should use **Profile > Download backup** now and then.

## Run it on your computer

Install Node 22 or later, then use `npm test`, `npm run check` or `npm start`.
