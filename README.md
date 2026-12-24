# Pocket Desk Duo

Stanford CIPX 2026 Final Project (AI agent) completed using Python and Javascript.

Watch Pocket Desk Duo Demo Explainer: https://youtu.be/F89NOygabOg

Stanford CIPX 2026 certificate: https://codeinplace.stanford.edu/cipx/certificate/b2fbps

**[Launch on GitHub Pages](https://tanxye.github.io/pocket-desk-duo/)** · **[Launch on Vercel](https://pocket-desk-duo.vercel.app/)**

About: Plan your week, track spending and download planner and finance reports in pdf format for free.

![Pocket Desk Duo in a desktop browser with the starter guide, Planner and Pockie's task summary](screenshots/duo-overview.png)

**Switching sites?** Each address keeps separate browser data. Use **Back up (.json)** on the first site and **Restore from JSON** on the other to move your records. Restoring replaces the destination records.

Bring your own paid OpenAI API key if you want to chat with Pockie or ask for a spending forecast. These features need API credit and Responses write access. A ChatGPT subscription alone won't cover them.

## Planner

Set your time zone, add deadlines and rank your tasks. **Quick summary** gives you a free recap you can copy.

![Planner with three open tasks and a quick summary](screenshots/duo-planner.png)

Tell Pockie when you're free. Review the proposed times, then finalize your schedule to get a printable PDF and matching calendar file.

| Ask Pockie for a plan | Review and download |
| --- | --- |
| ![Example chat about preparing a class talk](screenshots/duo-chat.png) | ![Two evening sessions for slides and practice](screenshots/duo-times.png) |

## Finance tracker

Choose your currency and a monthly budget. Log purchases to see where your money went and how much you have left.

![Monthly budget, spending by category and remaining balance](screenshots/duo-finance.png)

The screenshots use fictional records and a simulated chat. Costs shown are examples.

## Sample reports

Both examples use fictional data and the same PDF exporters as the web app.

| [Schedule planner PDF](pocket-desk-planner-sample.pdf) | [Finance tracker PDF](pocket-desk-finance-sample.pdf) |
| --- | --- |
| A two-week Python project with daily milestones, time blocks and completion checkboxes. | Monthly expenses, budget pace, six months of spending and goals for the next review. |

## Use the web app

The dashboard and Pockie share one page. Choose **Planner** or **Finance tracker** to switch utilities and conversations. Each has its own chat history, unfinished entries and unsent message. On a phone, use the Pockie shortcut to jump to the chat below the dashboard. AI chat and Pockie forecasts require your OpenAI API key.

Open **In-depth step-by-step guide** at the bottom of the page for detailed instructions specific to that tool. Finish unsaved entries before refreshing.

1. Add a task with an optional deadline and estimated time in hours, days, weeks, months or years. Rank 1 is first. Move tasks with the arrows or edit the rank directly. Completion closes the gap. Reopening puts a task at the end of the active list. Older backups and saved lists load with high priority tasks first, preserving order within each group. Search or filter the list. Dashboard counts cover all tasks.
2. Pick your local currency and month in Finance tracker, then save a budget. Enter 12.50 for lunch and 4 for coffee. A budget of 25 leaves 8.50. Chart shares and balances cover the selected month regardless of search. Entering an expense dated in another month switches to that month.
3. Quick summary, forms, dashboard calculations, filters and downloads run locally. For AI chat, enter a key and ask what to do first, or ask the spending agent to log an expense in the selected month. Use the forms for editing and deletion.
4. Save on this device enables unencrypted local storage of records and budgets in this browser profile on this site. Use one tab for edits. Turning saving off removes the saved copy. Unsaved records disappear on refresh. Clearing browser data, changing site addresses or using a different device can lose access to records.
5. Choose Back up (.json) and find pocket-desk-duo-planner-and-finance-tracker-YYYY-MM-DD.json in Downloads or Files. Transfer that file privately to another device. Back up the destination records first, then choose Restore from JSON, select the file and check the counts. Confirm to replace tasks, expenses, saved rates, local currency and budgets. Restore clears the chats and key. Turn on Save on this device if you want to keep the restored records. CSV is for spreadsheets only. Erase data cannot remove downloaded files.

## Quick summary and currencies

Choose Quick summary in either chat, then Copy summary. Both work locally. Pockie is the assistant in both workspaces.

SGD is the initial local currency, including for older data that did not specify one. Select your currency before entering records. If you already have balances, switching prompts for one explicit conversion multiplier for all months. Back up first. Enter 1 to keep the same numeric values when assigning a currency to legacy records. Payments originally made in the new home currency use their original amounts.

Select Paid in on the expense form to record foreign purchases. The browser requests the currency pair and date from https://api.frankfurter.dev without the amount, category or OpenAI key. The result is a reference rate, not a bank quote. Enter a manual rate when offline, if a currency is unavailable, or to match a statement. Verify the preview before adding. The original amount, currency, rate and converted value stay with that expense. The date of an automatic quote is saved. Chat records expenses in the local currency only.

## Finalize a monthly finance PDF

1. In Finance tracker, choose a month and check the currency, expenses and budget. Search filters do not limit the PDF.
2. If you used chat, ask Pockie to recap the goals and next steps you agreed on. Choose **Add to report** under **Decisions and next steps** on an actionable reply, then check **Review finance PDF** below chat. Repeat for other replies. The **Finance PDF** shortcut on the dashboard takes you to the same section. You can write your own notes without an API key.
3. Edit the selected notes and check any numbers from chat. Optionally enter a spending target for next month. This compares the target with recorded spending without changing the saved budget. Drafts are separate by month and currency and last until refresh or Clear chat & key.
4. Choose the free average or enter upcoming changes and relevant chat decisions for Pockie. Read the estimated USD cost before checking **Include Pockie's forecast**. Checking immediately sends one paid request unless a matching forecast is available in this tab. OpenAI receives up to six monthly totals, the six largest categories per month with totals, the average, dates, currency, optional spending target and forecast context. The app does not automatically send raw transactions, report notes or chat history for forecasting.
5. Review the adjustment, scenario range, explanation and suggested action. Pocket Desk Duo checks the amounts and calculates the adjusted total locally. The range is illustrative and the model can be wrong. Input changes require a new selection. Matching results are reusable until refresh or Clear chat & key. An unsuccessful request can still incur token costs.
6. Choose **Finalize PDF**, then **Download PDF**. The browser draws the charts locally and includes only the notes you approved. The finance report module loads on demand. The PDF uses image-based A4 pages.

The report covers spending, budget use, the largest categories, cumulative spending versus an even budget pace and up to six months with expenses through the selected month. Select a month with spending to create a PDF. With at least two recorded months, you can include a forecast for the following calendar month. The free forecast averages the displayed monthly totals, skips empty months and runs locally. Partial months can lower the estimate. The historical calculation page shows each monthly total, its difference from the average, the calculation, limitations and an optional target comparison. Months may be incomplete. The report does not infer missing expenses or income. With no target, a current-month report can show the remaining budget split evenly over the days after today, rounded down to the local minor unit.

## Plan a week and export it

Choose Planner, then Plan with Pockie. Start with Quick summary to review open tasks, estimates and deadlines locally. Entering a key reveals a suggested prompt without sending a request. Suggestions sit above the message box, outside the scrolling transcript. On short screens tap the numbered arrow for the next suggestion. Tapping a suggestion sends a paid request with all open tasks (including filtered tasks) or the selected month's spending totals. Truncated suggestions show a confirmation first. Suggestions are read-only. Use the message field for your own questions or to add and complete tasks. Suggestions update from the latest exchange in each chat, with local alternatives if the model omits or repeats options. If the list exceeds 24,000 characters, suggested planning requests stop before contacting OpenAI.

For example, add a course with a two-week estimate and a deadline. Tell Planner chat how many lessons remain, how long they take and which evenings you have free. Choose a follow-up or type your own constraints. Ask for study blocks, review days and a catch-up session.

- Check the country and time zone in Planner. The initial selection uses the browser clock zone, without GPS. Choose a representative city with matching daylight saving rules. An optional city label customizes the PDF. The selected zone controls planner dates, deadlines, Pockie and calendar exports. Calendar apps display events in their own configured zone. Location choices are included in backups and saved locally when saving is enabled.
- Review proposed sessions and local times. Ask for changes before saving. Daily, weekday and weekly blocks expand locally. Each plan supports up to 366 sessions. The agent cannot see your existing calendar.
- Review the latest timed schedule below the message field. If changes are missing, ask the planner to return the complete revised schedule. Sessions must end by the end of their assigned task's due date in local time. Unassigned sessions are checked against the earliest open deadline. To approve a late proposal, choose **Fill in exception request** and send the exact message in chat. This local approval applies only to that proposal. Choose Finalize to prepare both downloads from the same sessions locally, at no extra API cost. A revised schedule replaces the previous draft.
- Download PDF saves a printable checklist with local times, dates, duration and activities. Pages render as images using the browser's fonts. Use Copy in chat for editable text.
- Download calendar (.ics) saves the matching events. Downloading does not automatically insert events. Save both files before clearing chat or refreshing.
- On iPhone, open the .ics attachment in Mail and add the events. On Android, use a compatible calendar importer or import in Google Calendar on a computer under Settings > Import & export, then sync the phone.
- A file is a snapshot of one chat plan. Import once to avoid duplicates. Downloaded files contain private session titles and times.

## Costs and privacy

The app estimates USD costs locally. A preview assumes one uncached request with roughly 3.5 UTF-8 bytes per input token and 250 output tokens. Actual length and tool calls vary. Completed replies use OpenAI's reported usage across requests, including cache reads and writes where available. Missing usage is marked unavailable or partial. Estimates use [GPT-6 Luna standard pricing](https://developers.openai.com/api/docs/pricing) checked on 2026-12-23. Update docs/openai-costs.js if rates or models change. Check your OpenAI billing dashboard for actual charges.

The app sends AI requests directly to https://api.openai.com/v1/responses. It never writes keys or chats to local storage or backups. Clear chat & key removes both conversations and the key while preserving records. Refresh also clears the key. Anyone using this profile can see saved records. Browser extensions, developer tools or a password manager can expose keys. Never put secrets in records, messages or Git.

Chat may send recent messages and tool results including open tasks or spending by category to OpenAI. Requests set store=false, which does not guarantee zero provider retention. The web app keeps up to three shortened prior exchanges in model context. Manual changes reset that context for the affected agent. Restate older details as needed. Each turn can make up to five requests capped at 800 output tokens each. Inputs are billed too. Large tool results are shortened and completion is blocked for a truncated task list. Check records before retrying if a turn stops midway. AI decisions can be wrong.

The separate Python CLI keeps its original session-only lists, full conversation and 1200-token output cap. It does not read browser data.

## Implementation and offline checks

openai_client.py implements call_gpt. pocket_desk_cli.py and docs/agent-runtime.js implement the final milestone loop using the shared personalities and JSON tool descriptions in docs/pockie-agents.json. The earlier text commands are superseded by JSON. The two runtimes validate parameters, allow only registered functions, return tool results, and require a fresh list before completion.

Run 'python -m unittest' and 'node test_pocket_desk_web.mjs' (Node 22.12+). Tests simulate API replies without spending credits.

The bundled Ultra typeface is distributed under the [Apache 2.0 license](docs/ultra-license.txt).
