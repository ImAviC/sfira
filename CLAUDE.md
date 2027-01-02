# sfira

Offline-first phone web app (Hebrew, RTL) for counting the controlled drugs in a medical unit's kits, and for the daily and weekly checks of its ambulances. Reports go to a Google Sheet through an Apps Script web app. `docs/SPEC.md` is the source of truth for behaviour: read it before changing anything.

## This repository is public

- Kit data stays in the private `sfira-backend` repo. Never copy it here, including into tests, docs, commit messages or pull requests.
- Never add real names, personal numbers, unit numbers, places, access codes, catalogue numbers, batch numbers or real counts.
- Tests use the invented kits in `tests/support/kits.js`.
- `main` is live on GitHub Pages. Never push to it. Branch from `main` and open one draft pull request.

## Ask the owner first

- Any change to the behaviour of the receiver script (`Code.js`, called `Code.gs` in the Apps Script editor) or to the sheet's layout.
- Anything soldiers see: text, screens, required fields, the order of steps.
- If a file, a decision or access is missing, say exactly what and stop. Do not guess or mock it.

## Layout

- `index.html`: the whole app, markup, styles and code. No build step and no dependencies.
- `config.js`: the address of the receiver. `sw.js`: opens the app with no reception. `heebo-*.woff2`: the font, with its licence in `heebo-LICENSE.txt`. A file the app needs goes into `FILES` in `sw.js` too.
- `guides.js`: every text of the guides. `guide-pics.js`: their pictures, made from the app by `npm run guides`. Never edit it by hand.
- `officers.js`: the screens of the medical equipment officers, over the app, with all their texts. They reach the app only through the helpers that `openOfficers()` passes.
- `tests/`: Playwright tests. `tests/support/` has the invented kits, the stand-in receiver and the `phone` helper.
- `.claude/agents/reviewer.md`: checks a diff against the spec.

## Rules that are easy to break

- Save on the phone first, then send. Mark a report as sent only when its id comes back in `received`.
- Never show "נשמר" before a copy is confirmed, or "הגיע לגיליון" before the receiver confirms.
- Never write stored reports without combining them first (`mergeRecords`). The app may be open twice, and each copy rewrites the whole store. Find reports by id, not by position, because combining can reorder them.
- Keep the storage key `sfira.v3` and the shape of its data, or migrate them. Phones may hold unsent reports.
- Raise `VER` in `index.html` and `CACHE` in `sw.js` together whenever an app file changes.
- Escape anything from the user or the receiver with `esc()` before putting it in HTML.
- Every request goes through `post()`, which ends it after a time limit. A request that hangs would block the next ones. The receiver may have handled it anyway, so a resend must be harmless.
- Sending stays `text/plain`. Another content type triggers a preflight that Apps Script cannot answer.
- Admin powers are enforced by the receiver, never only hidden in the app. The admin code is never stored on the phone or written in either repository.
- The equipment lead's choices are checked by the receiver too. Closed counting only stops a new count: it never blocks a count under way, a saved report or a phone with no reception.
- The receiver decides which count is newest, by the time it was made. Never let arrival order decide.
- The same-day notices never block or delay a count or a report, and a failed request for them stays silent.
- An expiry is only warned about and never asks for a reason. What does ask is passed to `showFlag()` as `odd`, and read through `lacksReason()`.
- Every typed quantity goes through `isCount()` before it is saved.
- A button that fills in many answers touches only what is empty, and says so beside it (`FILLS`, `DT.fills`).
- היום (`vHome()`) only shows what other screens know and leads to them. It never keeps a state of its own, and what no known check covers is "not checked" only when `isTold()`. A line about a check under way goes by that check, never by `crewNow()`.
- Parts of הפלוגה are shown through `showPart()` (`companyPart`), and the tab חוסרים is one of them. They stay in one drawing of `vCompany()`.
- The fields of a batch stay in the order quantity, batch, expiry in the page, because a saved draft is read by position.
- The daily check is one screen (`vItems()`). What `isByHand()` names is never marked by "יש הכול בשאר הציוד". An optional item needs an answer in the daily check (`dailyOpen()`), and "אין" is never a shortage.
- Checks under way are listed only by `begunChecks()` and go on only through `goOn()`.
- A person's own platoon is suggested in the checks (`ownCrew()`, `nearCars()`). Choosing another ambulance never moves anyone without their answer (`asksMoved()`).
- Colors come from the variables, and the night ones from `html.dark`, which only `showLook()` sets. Never use `prefers-color-scheme` in the styles.
- A drug may have several batches (`lots`). `count` is always their total, and `exp` the earliest. Read quantities through `readLots()` or `lotsTotal()`, never from a single `.cnt` field.
- Batches and expiries are filled in from the last count (`S.last`), and the sheet's are newer unless a report waits on the phone. Never fill in a quantity, and never replace what a person typed.
- A closed box (`closed` in the lists) is never counted by its contents. The text of what to do after giving it away comes from the lists, never from this repository.
- A new activation never touches stored reports. What it clears on a phone goes through `chooseAgain()`, after the new lists and never during a count.
- Only a senior medic is ever written as responsible for an אר״ן bag. A count by the lead or the admin keeps the name, so every report takes its role from `roleFor()`.
- `S.mine` is whose drugs are on this medic, and `S.bag` whose bag and permanent equipment. Reach them through `owned(part)`, and never let one part move the other. A report with no `part` is about the drugs.
- A kit number has one holder, kept by the receiver (`מי מחזיק מה`). A new number is saved only after `askHold()` succeeded, never with no reception. A count is never refused because of its number.
- The number of the team or the ambulance is only filled in for the bags (`fillOwnNo()`), never forced. By teams this includes the exchange box.
- By platoons an exchange box belongs to an ambulance (`box` in the list of ambulances) and never to a person: ask `carBox()`. Its daily check says what became of it, and the receiver alone makes that a drug count, so never send a second report. Never show soldiers its number, and count in storage only what `looseNos()` gives. Every ambulance has one: the lead is offered a number for one that has none (`carsToEdit()`).
- An ambulance's box can be another closed kit from the lists (`boxKit`). Name it through `boxName()`, tell two boxes apart by kind and number, and use an answer about a box only when `isItsBox()`.
- By platoons without the full handover (`namesOnly()`) soldiers never see a kit number. Write it through `noText()` or `partName()`, and take texts that exist in both forms from `say()`. The number itself goes on in reports and to the receiver.
- The אר״ן bag belongs to the ambulance: by name, a person holds only its drugs (`refreshHolds()` gives up the rest). A vest is registered with its equipment.
- The lead counts the storage room by quantity (`byShelf()`, `vShelf()`). What should be there comes only from `shelfState()`, and a count there never uses a number that is registered to a person. The old screen by number is for a receiver without holders, and for the admin.
- Numbers in the storage room are chosen only inside the function given to `saveShelf()`, after `freshStock()`. A draft begun there has `shelf: true`. One without it was begun by number, and keeps its number and place.
- A count in the storage room of a number that a person holds is not that person's (`notTheirs()`), and a number that the sheet chose tells nothing until they counted (`isStrange()`).
- A card of the storage room opens empty (`blank`, `data-blank`), because its number says nothing about which kit it was. Never fill in its batches or expiries.
- `S.stock` is what the sheet last said about who holds and who counted, without names of holders. Only `keepStock()` replaces it.
- A number leaves a phone only through `letGo()`, never during a count (`mayLoseHolds()`), and never while its handover waits to be sent. What a person gives up goes to `S.free` through `setFree()` until the sheet has heard of it, and so does a number that was asked for, because its reply may be lost.
- What this person carries and the settings are combined between two open copies by `mergeHeld()`: the last change of each part wins, so change a part only through `takePart()`.
- Without `S.cfg.holds` the receiver is from before version 25, and everything about holders stays off.
- The unit's logo (`cfg.logo`) names the unit. It comes from the receiver after the access code. Never add it, or a picture of a screen that shows it, to this repository, and never show it before the code.
- The names of the equipment (`gear`, `daily` and `weekly`) are private kit data, like the drugs: they come from the receiver and never appear here.
- A check (`part: 'daily'` or `part: 'weekly'`) is not a drug count: read drug reports through `ofDrugs()`. It never blocks or is blocked by counting, and an optional item is never a shortage.
- The lead can look at yesterday's daily checks (`dayLook`). They never go into `sheetChecks`, because everything else is about today, and `dayTurned()` asks again when the day changed. A reply with no `day` is about today only.
- A screen can stay open overnight, so every change to a check asks `checkEnded()` or `weekEnded()` first.
- Expiries of the weekly check (`exps`, kept in `S.weekExps`) are filled in from the last check of that kit. Read them through `lineMarks()`: `''` means that none is written on the item, null that a person cleared it. Never fill in a quantity there either.
- Never write "חתום" about a closed kit or box where soldiers see it. The words are in `SEAL`: "בפלומבה או בשקית".
- The company's own equipment (`weekly.company`) is a weekly check with team 0. It belongs to the lead in הפלוגה, never to the checks of the ambulances, and is kept apart from the teams on the phone and in the receiver.
- A kit marked `personal` in the weekly list belongs to a person (`crewOf()`, `person: true`, team 0, its number in `copy`). It is in no ambulance's list and never in the lead's table of teams. Tell checks of soldiers from the lead's with `ofSoldiers()`, never by the team alone. `whose` is the owner and `by` who checked: read the owner through `ownerOf()`.
- A sent check is never changed. A correction is a new report with `fixes`, timed after the first one, and it needs the first one's `marks`. The receiver returns `marks` only to a phone that asks for that team or number. Write whose check it is through `kitName()` and the summary through `sumHtml()`.
- The storage room (`weekly.room`) has no fixed list: it is what the company has and nobody is known to hold (`S.room`). A number registered to nobody may still be with someone, so never count one as missing unless the lead chose "לא יודעים", and never fill in how many kits without numbers are there.
- Every list of what a check found missing starts closed in הפלוגה, except what expired, which is always shown. Make it with `foldCard()` or `foldHtml()`, which show how many entries it has, and never leave out that number.
- What is missing in the weekly check (`lacks`, "חוסרים ותקפים") is worked out by the receiver from all checks, and the app only shows it. A line leaves the list only when a newer check finds the item, never because the lead marked it as completed. A state is never saved on the phone to be sent later. The daily check has its own card and is never added in.
- A state names the check it was chosen on (`check`) and the line (`key`). The receiver skips it when a newer check came, so never send one without the other.
- Checks with team 0 are of the company's own equipment, of the storage room, or of a kit in it. Tell them apart with `inRoom()`. They never reach the teams.
- An item can stand in for another one (`or`). Decide what is missing through `isLow()`, never by comparing a quantity with `n`.
- An item of the daily check with `more` has only a least number. How many there are is typed each time (`isTyped()`), and no button fills it in.
- Soldiers belong to a platoon (`S.unit`), and two platoons take turns in each place (`sitesNow()`). The equipment stays in the place, so a replacement changes names and never numbers. An ambulance's number (`amb`) stays with it and sits in `team` too. Get the chosen one through `crewNow()`, never from `S.crew`, and name it only through `carName()`, `whose()` or `whereIs()`.
- A place has at most one BLS ambulance (B) and two ALS ones (A and C, `LETTERS`). The order of the list decides which is C, so whatever joins a place goes to the end. Name an ambulance that the lead is changing with the list being changed: `carName(a, unit, list)`.
- Teams are only for a company whose lead has not moved it to platoons (`byUnits()`), and a list with no platoons is from versions 27 to 35. Both have to go on working, and neither is offered.
- An event manager (`event`) is a medic in everything about kits. Ask `isMedic()`, never the role itself. In code this is not the admin, who is called "מנהל" on the screen.
- A platoon commander (`platoon`, `isCommander()`) carries no kit, never counts drugs, and checks only the ambulances in `ownCars()`. The code is checked by the receiver on every request.
- Whoever a commander lets in (`S.sees`) only looks. Only the receiver's answer starts or ends it, through `noteSees()`, and the person is told once that it ended. The state of a platoon is never kept on the phone, and is removed when a request fails.
- Never guess a person's platoon from their place. What they hold after a replacement stays registered to them until they answer (`unitNote()`), which never appears during a count.
- Which platoon made a check is decided by the receiver, by when it was made. The app only shows it (`fromUnit()`).
- A check made by teams belongs to a listed ambulance when team, type and vehicle number all fit (`isCarOf()`). The receiver also takes a vehicle number that no ambulance has as a replaced vehicle, when that place has one ambulance of its type (`carOf_`). Anything else is for the lead to choose, never for a guess.
- A check under way may have begun before the lead changed the way, and then its number means something else. Compare it with others through `teamNow()`. A correction always goes with the check it corrects.
- A person's own place never changes because an ambulance moved, only by their answer.
- The summary of the drug count (`tally`) adds up only kits counted since the chosen day (`isIn()`), and says when it is partial. Never show 0 for a kit that nobody counted, and never fill in who was present or a signature.
- The officers are never mentioned to soldiers, and not in the role list. Their screens never touch `S` or `sfira.v3`, and queue nothing. Every id in them starts with `of-`, because they lie over the app in one document.
- A signature never changes the lists of the line (the company of the first sheet). A later one is sent as `add` and keeps its id until something else is typed, so that it is never added twice.
- In the receiver, reach a sheet through `book_()` and properties through `props_()`, never directly: the access code decides the company.
- Permanent equipment never gets a button that marks it all as there. Whoever loses it pays for it.
- An item's standard (`n`) can be null, when it is optional. People change standards in the app, so never write one in the code.
- Handover photos live only in IndexedDB and are stored before their report. A signature must belong to the numbers shown with it, so any way back to the numbers clears it.
- Never switch to new kit lists during an open count: see "List updates" in the spec.
- When a screen that a guide shows changes, a test fails. Read the texts of those steps in `guides.js` again, correct them, and then run `npm run guides`. A step is named after its picture, and the scenes are in `tests/support/guide-pictures.js`.
- The guides lie over the screen (`openGuides()`) and never redraw it, so that nothing that was typed is lost. Never open one through `go()`, and never by itself except `welcome()`, which offers them over היום once on each phone (`sfira.guided`).
- A picture of a guide stays in its shadow root, because the app finds its buttons and fields in the whole document. Its icons are kept as `{icon:name}` and drawn by `icon()`.
- The texts of the guides need the owner's yes, like everything soldiers see. Each role's guide stands alone, and they leave out the full handover with signatures. A film (`films/`, only in the guides of the roles) shows real screens too: when its steps change it has to be made again or taken out. It is offered only when no step of its guide is hidden.
- If the request or reply changes, update the stand-in in `tests/support/servers.js` and section 7 of the spec.

## Tests

    npm install
    npm test                # everything
    npm run test:offline    # saving, reopening and resending with no reception
    npm run guides          # makes the pictures of the guides again

If the browser is missing, run `npx playwright install chromium` first. Check out `sfira-backend` beside this folder to also run the test that looks for private kit data in these files. Without it, that test is skipped.

## Code

- Comments explain why, not what. Every function gets a short JSDoc comment: what it does, inputs, outputs and side effects (phone storage, network, sheet writes). `index.html` predates this rule, so add the comments to functions you change.
- Code names are in English. Text soldiers see stays in Hebrew, kept together so it is easy to review.
- Small, single-purpose functions. No dead code or commented-out blocks.
- Every bug fix comes with a test that failed before the fix.

## Commits and pull requests

- Commit title: imperative, under 72 characters, with a prefix: `feat:`, `fix:`, `test:`, `docs:`, `refactor:` or `chore:`. Example: `fix: keep offline reports after the app is closed`.
- Commit body, after a blank line: why the change was needed, what changed (bullets), and how it was tested. Name the new app version when `VER` and `CACHE` change.
- One logical change per commit. Do not mix refactoring with behaviour changes.
- Pull request description: Before, After, How it was tested (commands and output), manual iPhone and Android steps, and risks.
- Update `CHANGELOG.md` for every change soldiers will notice, newest first, with the version number.

## Before calling work done

1. Run `npm test` and paste the summary lines.
2. For any change to saving or sending, list the manual phone steps from section 11 of the spec.
3. Have the `reviewer` agent check the diff, and fix what it reports that affects correctness.
4. When behaviour changes, update `docs/SPEC.md` and this file in the same pull request.
