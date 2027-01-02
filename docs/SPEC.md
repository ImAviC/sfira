# sfira: specification

What the app must do, taken from the code of version 49, the receiver script in `sfira-backend`, and the decisions made while building it. This repository is public, so this file describes kits only by structure. Names, quantities, catalogue numbers and places are in the sheet tabs `ערכות ותקנים` and `מיקומים`, which `setupAdmin()` fills from `CONFIG` in `sfira-backend/Code.js`. Until it has run, `CONFIG` itself is used.

Sections 1 to 8 are how the app behaves today and what a change must not break. Section 9 lists where it falls short, and section 10 what is planned but not built.

## 1. Purpose and limits

- Soldiers count the controlled drugs in their medical kits on their own phone, in Hebrew, right to left, check once a day that the equipment of each ambulance is there, and once a week what is in its kits.
- It works on iPhone (Safari) and Android (Chrome), installed to the home screen from a link. There is no app store.
- It costs nothing to run: GitHub Pages serves the app, and Google Apps Script receives the reports into a Google Sheet.
- Everything except the first entry works with no reception.

| Part | Where | Role |
|---|---|---|
| App | `index.html`, `config.js`, `guides.js` (texts of the guides), `guide-pics.js` (their pictures, generated), `officers.js` (screens of the medical equipment officers), `sw.js`, `manifest.webmanifest`, icons, two font files | The whole phone app, with no build step |
| Receiver | `sfira-backend/Code.js`, deployed as an Apps Script web app | Checks the code, hands out the kits, writes to the sheet |
| Sheet tab `ספירות` | Google Sheet | The full log: one line per item and batch per report, never overwritten |
| Sheet tab `סמים` | Google Sheet | The current state: one line per item per kit, or one for each of its batches, updated by each report |
| Sheet tab `סיכום סמים` | Google Sheet | Totals by kit, drug and place, rebuilt by the receiver from the lists |
| Sheet tabs `ערכות ותקנים`, `מיקומים` | Google Sheet | The kits, standards and places the phones use |
| Sheet tab `העברות` | Google Sheet | One line for the drugs of a bag, or for a bag with its permanent equipment, handed from one senior medic to another. `מה עבר` says which. With both signatures, and a link to the photos of drugs |
| Sheet tab `ציוד קבוע` | Google Sheet | Who has each bag now, since when, and what was missing in it |
| Sheet tab `מי מחזיק מה` | Google Sheet | One line for each part of a numbered kit that someone holds: who, since when and where. A line with no name is a number that was released. Created when the first phone registers |
| Sheet tab `בדיקה יומית` | Google Sheet | One line for each daily check of an ambulance: who, which, and what was missing or not in order. Created with the first check |
| Sheet tab `בדיקה שבועית` | Google Sheet | One line for each kit of an ambulance checked in the weekly check, with permanent equipment that is missing in a column of its own. Created with the first check |
| Sheet tab `טיפול בחוסרים` | Google Sheet | What the lead said about each thing that is missing, not in order or about to expire: where, the kit, the item, since when, its state, who said so and when. One line for each shortage, changed in place. Created with the first choice. The last column is for the app |
| Sheet tab `תקני בדיקות` | Google Sheet | The standards of the checks that people changed, one line for each item. Everything else is as in the script. Created with the first change |
| A Google Sheet for each added company | Google Sheet, private to the owner | The same tabs as above, for a company that the medical equipment officers called up. Created by the receiver |
| A Google Sheet of the officers | Google Sheet, private to the owner | Tab `חתימות מהימ״ח`: every signature, never overwritten. Tab `תמונת מצב`: what each company's store has and what it signed for |
| Private folder in the owner's Google Drive | Google Drive | The photos of each handover |
| Sheet tab `יומן שינויים` | Google Sheet | Every change to those lists, and every choice of the equipment lead: when, who, why, what |

## 2. Privacy

- The public files contain no unit identity, quantities, catalogue numbers, places or access code. The kits arrive from the receiver only after the right access code.
- The unit's logo names the unit, so it is private like the kits. It arrives with them and is never a file here, in the screen of the access code or in the icon of the app.
- The access code is created by `setup()` and stored in the script's properties. It is sent to soldiers privately, separately from the link.
- The admin code is separate, created by `setupAdmin()`, stored only in the script's properties and printed only to its run log. The app keeps it in memory, never on the phone. `resetAdminCode()` replaces it.
- The address in `config.js` is public by necessity. Without the code the receiver returns nothing and stores nothing.
- Handover photos go to a private Drive folder that only the owner can open unless they share it. The phone redraws each photo before saving it, which drops the location stored in it. Photos and signatures leave the phone once the sheet has them.
- Anyone with the access code can ask who received a bag and what its last count was. The answer includes batch numbers and expiries. The app asks only about kits the person carries, is receiving or has open on the screen.
- Each report carries the name typed in settings. Personal numbers are never asked for.
- The same-day notices show that name to other users of the app. Anyone with the access code can ask who counted a kit today.
- Each phone has a random id, stored under its own key `sfira.phone` and in the second copy (section 6), so that it is not told about its own count, and so that its numbers stay its own. The id is in a hidden column of `מי מחזיק מה`. It says nothing about the person.
- Anyone with the access code can ask who holds the medics' kits, because a medic chooses by name from whom a kit was received. The full list, with places and shortages, needs the lead's or the admin's code.

## 3. First entry and settings

1. With no kits on the phone, every screen leads to the access code screen. The code is trimmed and upper-cased.
2. A wrong code shows the receiver's error. No connection shows a message asking to check reception.
3. After the right code, the code and the kits are stored and are not asked for again.
4. When the receiver refuses the phone's code, a note above every screen says that the code was changed, and "הזנת קוד" asks for the new one. Settings, waiting reports and an unfinished count stay on the phone, and the reports go out after the right code. No connection never shows this note. If the app is open twice, the code entered last is kept, and the other copy takes it from the phone.
5. Settings require a name, a role and a main place. When the company goes by platoons, a soldier chooses a platoon and the place is filled in from it, see "Platoons and ambulances". The equipment lead belongs to no platoon and chooses a place. A phone set up without a name is sent to settings before the next count. Reports already waiting still go out. In admin mode a name is enough.
6. The logo that came with the lists is shown large above the settings and small in the top bar of every other screen. It is kept on the phone with the lists, so it also shows with no reception. Notes about something to do stay above it. With no logo in the lists nothing is shown in its place.

| Role | Key | Must choose | Sees |
|---|---|---|---|
| Senior medic, a doctor or a paramedic ("מט״ב (רופא/ה או פרמדיק/ית)") | `mtb` | At least one part of a vest or an אר״ן bag, or "לא בכוננות"; the exchange box is optional, and by platoons it is not asked for | Only the chosen kits. A bag without its drugs is listed and not counted |
| Medic | `medic` | How the kit was received, see below, or "לא בכוננות" | Only that kit |
| Event manager ("מנהל/ת אירוע"), a commanding medic | `event` | As a medic | As a medic, in everything about kits, numbers and counting |
| Platoon commander ("מפקד/ת לבנה") | `platoon` | The commanders' code, once, and a platoon | No kit and no count. See "The state of a platoon" |
| Company medical equipment lead | `q` | The lead's code, once | The storage room, by quantity (section 5) |

The event manager and the platoon commander are offered only when the receiver names them in `roles`, and the commander only in a company that goes by platoons. A commander on a phone whose company has none any more is told so on saving. An event manager is never required, and there may be several.

### The screens

The app opens on היום. It says what this person has to do today and leads to it. הגדרות is behind the gear at the top, and everything else is reached from the tabs at the bottom.

| Who | Tabs | On היום |
|---|---|---|
| Medic, senior medic, event manager | היום, שליחה, and "הלבנה שלי" when a commander let them in | The drug count, the daily and weekly check of their ambulance, and their own kit when the weekly list has one |
| Platoon commander | היום, "הלבנה שלי", שליחה | The ambulances of the platoon while it is on standby, each with its daily and weekly state and a button to the daily check, and the drug count of the platoon to look at |
| Equipment lead | היום, הפלוגה, חוסרים, שליחה | Opening and closing the drug count and how many were counted, the kits in the storage room, the company's own equipment, the ambulances not checked today, and "חוסרים ותקפים" |
| Admin | The lead's, and ניהול | The drug count and the daily check. Everything about the company is in הפלוגה |

- Each line says its state in words and with an icon, never by color alone. A state comes from what the sheet or this phone knows, as on the screen it leads to. With no reception, or before the sheet answered today, something that no known check covers is "לא ידוע", never "not checked".
- The drug count is "טיוטה" while one is under way, and done only when every kit whose drugs this person carries was counted today on this phone. A person with only a bag, or with nothing, is told so and is not asked to count.
- The last line says how many reports, or that photos of a handover, still wait on the phone. When nothing waits, the lead and the commander see that everything was sent.
- Every daily or weekly check that was begun and not sent has a card near the top, "בתהליך", with "להמשיך בדיקה". It opens where the check stopped, also after the app was closed and with no reception. The last one comes first. The time limits of section 4 hold, and a check that was opened with nothing answered is not one, nor is a correction that changes nothing. A commander goes on with a daily check from the card of its ambulance.
- The checks start with the ambulances of this person's own platoon while it is on standby, and "לבנה אחרת" shows the rest. Whoever goes on with an ambulance of another platoon is asked whether they moved there. "כן, עברתי" changes their platoon and place, and the sheet hears where their kits are, as when settings are saved. Their numbers stay theirs. "לא, רק עוזר/ת בבדיקה" changes nothing about them, is not asked again for that platoon until the app is opened again, and that ambulance is not suggested next time.
- A daily check goes by its own ambulance, and the top bar names the ambulance of the check itself. When another ambulance is pressed meanwhile, the choice opens and says whose check was begun. Nothing of it is removed before another ambulance is chosen there and begun.
- The numbers of a platoon or of the company are shown only from an answer of today, for the platoon that is chosen now, and since counting was last opened.
- Inside a count, a check or a form the tabs are hidden and the main button stays at the bottom. The arrow at the top goes back, one step at a time in a check. From inside a check the corner button leads straight to היום. What was filled in stays on the phone.
- The mark at the top says "מחובר" or "ללא קליטה".
- The colors follow the phone's light or dark mode. "תצוגה" in settings can hold them at "יום" or "לילה" instead. The choice works at once and is kept on this phone only, under its own key, `sfira.look`. The font is part of the app, so it is there with no reception.

The app looks up the kit keys `vest`, `aran`, `tisp` and `medic` by name, so the receiver must keep them.

### One holder for each number

A number of a vest, an אר״ן bag, an exchange box or a medic's kit belongs to one person at a time. The receiver keeps who, in `מי מחזיק מה`, and another person cannot choose it. It passes on in a handover, or becomes free when its holder gives it up in settings or the lead releases it. For a bag the drugs and the equipment are kept apart, as in a handover. Once the company goes by platoons an exchange box belongs to an ambulance and not to a person, see "The exchange box of an ambulance".

- **A senior medic** answers "באיזה צוות את/ה?", and the vest, the אר״ן bag and the exchange box get the number of the team. Each can still be changed, or left out with "—". A kind that has no such number stays empty. Choosing the same team again keeps an exchange box with another number that is already on this person.
- **A medic** does not know the number of a kit, so none is asked for. "ערכה בלי מספר" gets a free one from the receiver, and a screen shows it and says to write it on the drugs and on the paper count form. A number that nobody ever had comes before a released one, and one that was counted but is nobody's comes last. The last number that a medic counted in this activation is theirs until they are registered, because their phone may not be updated yet, so it is never given. Numbers they tried before it are free. A medic who changes to another kit with no number gets a new one. "קיבלתי ערכה מחובש/ת אחר/ת" opens the handover. "כבר רשום מספר" lets the medic pick the number that is written on the kit, if it is free.
- **A taken number** is not saved, and neither is anything else chosen with it. Settings say who holds it, and offer to receive it from that person.
- **The same name on another phone** may be the same person with a new phone, or someone else. The app asks "זה את/ה?". After "כן" the number moves to this phone. After "לא" it asks to add a family name.
- **With no reception** a new number cannot be saved, because nobody can tell whether it is free. Whoever has a number goes on counting, can change the name and the place, and can give the number up. The sheet hears of it later. A handover also works, as below.
- After a reply that was lost, the numbers may be taken without the phone knowing. What was asked for is written on the phone before asking, so the next try gets them, or they are given back, also after the app was closed.
- A number with an open count cannot be given up or changed before the count is sent or started over.
- When it opens, returns to the screen or regains reception, the phone compares its numbers with the sheet. One that is now written on someone else, or that the lead released, leaves the phone with a note. Never during a count or a handover, and never what was received and not sent yet.
- Phones from before version 25 keep their numbers. The first one to connect is registered, and a second one with the same number is told to whom it belongs.
- Counts by the lead and the admin work for every kit and never change a holder. In the storage room the lead counts only what is registered to nobody. A count is never refused because of its number.
- With a receiver from before version 25 none of this happens, and a medic picks a number as before.

**"מי מחזיק מה" in הפלוגה** shows the lead everyone who holds something. It needs reception.

| View | What it shows |
|---|---|
| "לפי שם" | Each person: the place, the kits, what is missing or expired by the last count, and when it was. A name can be searched |
| "לפי מיקום" | The same people under each place |
| "לפי מספר" | Every number and its holder, or "פנוי". "שחרור" frees a number after a question. Counts are not deleted, and it is logged in `יומן שינויים` |

"רק מי שיש אצלו בעיה" leaves only people with something missing, expired or about to expire. The place is the one of the kit's last count, or the one in settings when there was no count since the kit was taken.

### What people carry, by name

People do not know the numbers of their kits. So by platoons, while "קבלת תיק באפליקציה" is off, people see what they have by name and never by number. The receiver and the reports work as in "One holder for each number", and the numbers stay in the sheet. By teams, with the full handover, and for the admin, the numbers show as before.

1. **What belongs to whom.** A vest belongs to a person. So do the drugs of an אר״ן bag, which are always with the senior medic of the platoon. The bag itself, its equipment and the exchange box belong to the ambulance. Anyone may check those, and each check keeps the name of who made it.
2. **Settings** ask "מה עליך?". A medic answers "יש לי ווסט" or "קיבלתי ווסט ממישהו". A senior medic ticks the vest, the drugs of the bag or both, and says of which ambulance the bag is. The number of the bag comes from the list of ambulances. An ambulance with no number of a bag cannot be chosen, and the app says to ask the lead. A vest gets a free number from the receiver (`auto`), its drugs and equipment together. "לא בכוננות" means nothing.
3. **Who already has something** sees it there with ✓, and keeps the same number whatever else changes. A phone that held the equipment of an אר״ן bag gives it up when it next has reception, because it belongs to the ambulance. Its drugs stay.
4. **The count** has a card for each: "הווסט שלי" and "הסמים של תיק אר״ן".
5. **"החלפה בלבנה"**, under the count, moves things between people:
   - "קיבלתי ווסט ממישהו" or "קיבלתי ממט״ב אחר/ת" shows who has such equipment, by name. A senior medic ticks what passed. "קיבלתי" moves it to this phone, and it leaves the giver's phone by itself. People sign on paper. It needs reception.
   - A kind that this person already has is not received: one of each is enough, and two who exchanged one for one have nothing to do.
   - Someone who is not in the list had nothing registered, so the app leads to settings.
   - The card is also there while counting is closed.
   - "מסרתי" explains that the receiver does it, and can take it off at once. "החזרתי למחסן" takes it off after a question. Both can be done with no reception, and the sheet hears of it later. Neither during an unfinished count of it.
6. When the lead registers that something came back, its holder is told so, and to register it again if it is still with them.

### The equipment lead opens counting

Nobody can start a count until the equipment lead opens counting for the company. Picking the role asks for the lead's own code, which the receiver checks. The phone keeps it until another role is saved, and it opens היום of the lead, with the tabs הפלוגה and חוסרים. The admin has the same. A phone that had the role before version 13 can keep it without the code, but then it cannot change anything for the company.

The first two are on היום too, with the number of kits that were counted. "כמויות תקן", "ציוד שאין תמיד", "פתיחה אוטומטית של ספירת הסמים", "קבלת תיק באפליקציה" and a new activation are behind the line "הגדרות הפלוגה" at the bottom of הפלוגה, because they are rarely needed. The rest is in הפלוגה, and "חוסרים ותקפים" has a tab of its own.

| For the lead | What it does |
|---|---|
| "פתיחת ספירת הסמים לפלוגה" | Opens counting until the end of the day in Israel |
| "סגירת ספירת הסמים עכשיו" | Closes it now. Deletes nothing, and holds against a planned opening that already passed that day. It asks first, and closes only after "כן, לסגור" |
| "פתיחה אוטומטית של ספירת הסמים" | Opens counting on chosen days at a chosen hour, until the end of the day. Several hours can be set for different days |
| "קבלת תיק באפליקציה" | Turns the full handover on or off, see below. It starts as off |
| "ספירת הסמים" | Shows who counted and who did not, and makes the summary that is sent on, see below. Needs reception |
| "מי מחזיק מה" | Shows who holds each number, see above. Needs reception |
| "בדיקה יומית היום" | Shows which teams checked today and what has to be completed. "אתמול" shows the same of the day before. By platoons the ambulances stand in one grid like the teams, 1A, 1B, 2A and so on, with a line for each platoon when all have three, and by place each place has its own. A tap on a team or an ambulance opens its check: who and when, what is missing, what is not in order and the note. Everything else on the screen stays about today. When the day changes while the screen is open, it asks again. A check that the lead has not put under an ambulance yet is not shown under any. Needs reception |
| "בדיקה שבועית, השבוע" | Shows which kits each team checked this week and what has to be completed. Needs reception |
| "כמויות תקן" | Opens the standards of the daily and the weekly check, see below |
| "ציוד שאין תמיד" | A switch for each item the company does not always have. The daily check asks about it only while it is on. It starts as off |

- The lists of what has to be completed (missing, by team, to order, not in order, expiring, notes) start closed, for the teams, the vests, the company's own equipment and the storage room. The title of each says how many entries it has, and a tap opens or closes it. What is open stays open when the screen is drawn again, until the lead goes to another tab. Who has not checked yet, the tables and "אין מה להשלים" are always shown.
- Changes need reception and a name, are never queued, and are logged in `יומן שינויים`.
- The phone keeps the plan and works out by itself whether counting is open, so a planned opening also works with no reception.
- While counting is closed, the count screen says so. It asks the sheet every 60 seconds and opens by itself.
- When the phone cannot reach the sheet, the count screen offers "אמרו לי שנפתחה, להתחיל". It holds until the end of the day, or until the sheet answers. With no answer for 8 seconds the same choice appears.
- Closing never stops a count under way, a report waiting to be sent, or receiving a bag. The receiver accepts reports whether counting is open or not.
- An open screen that nobody touched moves to the closed one when the app next hears about it. A count under way in the storage room, and kits being marked by number, are left alone.
- With a receiver from before version 13 counting is always open, the full handover is on, and the lead needs no code.

### The summary of the drug count

"ספירת הסמים" in הפלוגה shows the lead and the admin how far the count is. It needs reception, and "רענון" asks again. While the sheet is asked the button says "מרענן…" and cannot be pressed, and after a tap "הסיכום מעודכן" says that the answer came, because the numbers may be the same. With no numbers on the screen yet the card says "בודק…" instead. When the screen is drawn again before the answer, it asks again and there is no such message. When a request fails the numbers are removed, so that old ones are not taken for new, and "רענון" stays. Only the newest request decides what is shown.

- At the top: how many of all the numbered kits were counted, then the same for each type, with the kits of the whole company as one line, and how many counted kits have a shortage, a surplus, a passed expiry or a drug that was not counted, against the standards of now.
- A kit is in when its newest count was made on or after the day in "נספר מיום". It starts as the day that counting was last opened, by hand or by plan, in this activation, or today. An earlier day can be chosen, for a count that was opened again to finish it.

| View | What it shows |
|---|---|
| "לא ספרו" | Under each place, who holds a kit that was not counted, and which. Then the kits that were not counted and nobody is registered for. They may be in storage or with someone who is not registered |
| "ספרו" | Who made each count, what, where and when, and what was wrong. The name is of whoever counted, also when someone else holds the kit |
| "לפי צוות" | The vest and the אר״ן bag of each number, which is usually the team's, with who counted or who holds it. Medics are under places, because they choose no team for the drug count |

When the checks go by ambulances, the third view is "לפי תיק", with the ambulance beside its bag number, such as 1A.

By platoons the exchange box of an ambulance is counted by its daily check. The card and the page say how many counts of boxes came from there and how many from the storage room. A box that was not checked is listed under its ambulance in "לא ספרו". One that is not there or was opened is in, with quantity 0, and its ambulance and state are in red.

**"דף מסכם להורדה ולשליחה"** makes one A4 page in the layout of the printed form: each kit with its parts and drugs, the standard for one and for the company, the counted quantity and remarks, then the total of each drug. "שליחה" opens the phone's own list of apps, where the phone can, and "הורדה" saves the PDF.

- Quantities are of the counted kits only. The remarks name the numbers that were not counted, and what was missing or over in the others. The page says when the count is partial. What nobody counted has an empty quantity, not 0, also in the totals.
- The date is of the counts. Who was present and the signature stay empty, to be filled in by hand. The app never fills them in.
- The page is made on the phone and is not kept there or in the sheet. Its title comes from the receiver.
- A receiver from before version 28 does not know the request, and then the card shows its error.

### Admin

The admin is above every role and is not in the role list, because anyone can pick a role. "כניסת מנהל" at the bottom of settings asks for the admin code, and the receiver checks it on every admin action. The ניהול tab then appears, and the count tab shows every kit. Closing the app signs out. Admin actions need reception and a name, and are never queued.

The admin sees every kit and carries none, so admin mode never asks for a role, a place or a kit. On a phone with no name, the sign-in screen asks for one. The name is kept, and admin mode opens, only once the receiver confirms the code. Settings then show only the name, and what was chosen before stays for after signing out. A check sent by an admin with no place in settings has an empty place. When a role is first chosen on a phone the admin used in an earlier activation, what the phone remembered from it is forgotten, except the reports and an unfinished count.

- **תיקון ספירה**: shows what `סמים` holds for one numbered kit and corrects one line, which is one batch when a drug has several: count, place, batch and expiry. A reason is required. The status is worked out again by the receiver.
- **ערכות ותקנים**: short name, number of kits (0 when the company has none, and then the count does not show it), packs per kit, standards, adding and removing drugs, adding and removing kits. The four kits above cannot be removed. The full name and catalogue number of an existing kit cannot change, because they identify its lines in `סמים`. Kits with no drugs are listed apart, by number only. They are not in the drug count or in `סמים`.
- **מיקומים**: adding and removing places. `מחסן פלוגתי` cannot be removed.
- List edits are saved together with one reason. The receiver then rebuilds `סיכום סמים`. If that fails, the lists are still saved and the app says so.

### Several companies at once

In a war several companies are called up in several sectors, each by whole platoons or by single teams. The company that the app was built for (the line) goes on exactly as before, with its own sheet and codes. Each other company gets a sheet and codes of its own, and the access code decides which one a phone belongs to.

**Who.** Medical equipment officers look after all of them. They are not in the role list and the app never mentions them. An officer types a personal code where any code is typed: at the first entry, at "the code was changed", or at the admin's sign-in. The first officer's code comes from `setupOfficers()`, which must run before a receiver with this is published. That officer adds the others by name in the app, gives each a code that is shown once, and can replace or remove it. A removed code stops working at the next request.

**Their screens** lie over the app and never change what is under them, so an officer's phone can also be a soldier's. They open by themselves until "יציאה", and "לאפליקציה הרגילה" leaves them open for later. They need reception, and nothing is queued: a signature must not land hours later. What was typed and not saved is kept on the phone (`sfira.signing`), and so is the personal code (`sfira.officer`), unlike the admin's, because it is personal and can be taken away.

- **הפלוגות**: every company with its sector, how many kits it signed for out of its emergency store (ימ״ח), and how far it is today.
- **הפעלת פלוגה**: name, sector, and platoons (which, and where if not with the rest) or a number of teams. Teams can be added later and never taken away.
- **ציוד מהימ״ח**: for each kit, how many the store has and how many are signed for altogether. This is also where numbers are corrected and kits given back. A number that was saved cannot be wiped, only changed. If another phone changed it meanwhile, nothing is written, the new numbers are shown, and a number that was typed is asked for again.
- **החתמה נוספת**: people are called up late and sign for more, so more can be added at any time and as often as needed. Only what was added is typed, and the receiver adds it to what is written by then. The same request again, after a lost reply or after the app was closed, never adds twice. Neither does a save that was corrected after a lost reply: it is refused when the first one was written, and the screen says so.
- **כל הציוד**: a table of all companies, and the log.

Signing for more than the store has is warned about and never blocked. Who signed is required, and the officer's own name comes from the code.

**What a signature does.** It never changes the lists of the line. For an added company, the numbers in its lists of the kits in that signature follow what it signed for, and other kits stay as its lead or the admin set them. A kind of kit that it does not know yet comes from the lists of the line. The first kit with drugs creates its sheet, with the kits and standards of the line and no counts, names or history, and its codes: for soldiers, for its equipment lead and, by platoons, for its commanders. If this stops halfway, "המשך פתיחת הגיליון" goes on with the same sheet. A kit that was already counted is not taken off the lists, and does not hold up the others. Then the signature stays, and the screen says that the numbers differ.

By platoons, a company starts with an ALS and a BLS ambulance in each. Their vehicle numbers are "לא הוזן" until the lead types them. Two platoons in one place get places of their own, because a place has one on standby. The logo belongs to the line alone.

Ending an activation only moves the company to the bottom. Nothing is deleted and its codes go on working, because phones may hold reports. The admin's code works in every company.

A phone that belongs to one company does not take the code of another as "the new code", because its waiting reports would go to the wrong sheet.

### A new activation

When forces are called up again, the equipment lead sets up the company from "הפעלה חדשה" in הפלוגה. It needs reception, and nothing changes for the company before the last step.

1. How many kits there are of each type, starting from the numbers of the last activation. 0 means that the company has none. Kits with no drugs are marked as outside the drug count.
2. Which places soldiers choose from. `מחסן פלוגתי` is always there. At least one more is needed. Here the lead also fills in the platoons and the ambulances of each place. It starts with those of the last activation. An activation can start with no ambulance, and then the checks go by teams until the lead adds them in הפלוגה.
3. Everything once more, and the lead's code again, because the phone remembers it. The admin is not asked for it.

Then counting is closed until the lead opens it, or until the next planned opening. New kit types and standards stay with the admin.

Every other phone learns of it at its next refresh with reception, together with the new lists. A medic keeps the name and role, and chooses the place and kits again. The last batch, expiry and place of each kit are forgotten, because a number can now be another kit. Waiting reports are never touched, and a count or handover under way is finished first. A phone set up for the first time during the activation is not asked again.

### List updates

With reception, the app checks for newer lists when it opens, when it comes back to the screen and when reception returns. It does not switch during an open count, or while kits are marked in storage mode, because fields could then belong to the wrong item. For the same reason the admin cannot save lists while the same phone has an open count, and an unfinished count is restored only with the lists it was made with. A phone whose main place was removed is sent to settings, and a chosen kit number that no longer exists is cleared. When settings are open, they show the new roles and places at once and keep the typed name, unless the saved place was removed or a new activation started. A platoon or place that was chosen and not saved has to be chosen again.

### Guides

- "?" in the top bar opens "מדריכים" from every screen, once the access code was right. The guide of the person's role comes first, and then the subjects that this role deals with. Before settings are saved only subjects for everyone are listed. The admin gets the lead's guides.
- The guide of the role is offered once on each phone, over היום: after the first settings ("ברוכים הבאים"), or at the first opening of version 50 or later on a phone that is already set up ("האפליקציה התחדשה"). A medic who just got a number sees the number first. One tap skips it. Until the person skips it or opens a guide it comes up again, because the app may have been closed on it. After that it never does, also after changing settings. That it was offered is kept under `sfira.guided`, apart from `sfira.v3`. The admin is not offered one.
- A guide covers the screen and changes nothing under it. An open count, check or handover is there as it was after closing. While a guide is open the tabs, the back arrow and the gear are hidden, so the way out is to close it. Short messages still show above it. The notes at the top of the screen, such as a changed access code, show again after closing.
- Each step has a picture, a sentence or a few, and "הקודם" and "הבא". The pictures are copies of the app's own screens with invented data, drawn with the app's own styles. They cannot be pressed.
- The guides describe a company that goes by platoons. They do not cover the full handover with photos and signatures, or the admin. While the lead has the full handover on, the steps about receiving are hidden, because they describe signing on paper.
- For a moment after a guide or the offer was closed, the screen under it cannot be pressed, so that one tap too many does not fill in a count.
- A guide may have a film. It needs reception, is never stored on the phone, and says so when it cannot play. A guide with no film does not mention one. Only the guide of the platoon commander has one now, with narration (`films/`). Those of the other roles showed kit numbers and were taken out in version 52. A film shows every step of its guide, so it is not offered while one of them is hidden, as receiving is while the full handover is on.
- The files of the guides load after the app. Without them the button is hidden and everything else works.

## 4. Counting a kit

**Open groups** (items counted one by one)
- "הכול לפי התקן" fills the standard in every quantity that is still empty. It never changes one that was typed, and a line under the button says so. The user then changes what differs.
- Each batch has three fields with their names above them: quantity, batch and expiry. Each item needs a quantity and an expiry month. Every quantity is a whole number from 0 up; anything else is refused with a message. The batch is optional.
- Batch and expiry are filled in from the last count, whoever made it, and stay until someone changes them. The quantity never is, because typing it, or pressing "הכול לפי התקן", is the count. See "Batches and expiries from the last count" below.
- A filled-in expiry is checked like a typed one. A past or near one is marked as soon as the card opens.

**Several batches of one item**
- "+ אצווה" adds a batch with its own quantity, number and expiry. "הסרה" removes one. With one batch left, the line looks as it always did.
- The total is shown and compared with the standard. Warnings, the status and the reason belong to the item as a whole, by its total and its earliest expiry.
- With several batches, each needs a quantity of at least 1 and an expiry. The number stays optional, but two batches with the same number and expiry are refused.
- The next count starts with the same batches, on any phone. "הכול לפי התקן" fills their quantities only when the last count had the same batches and added up to the standard. Otherwise they stay as they are, because the standard does not say how it is divided.

**Sealed groups** (boxes that must not be opened to count)
- Only the seal, the seal or batch number (optional) and the expiry are checked. The contents are reported at standard with the note "סגור בפלומבה או בשקית". Soldiers never see the word "חתום" for this, because it may not be understood: it is always "בפלומבה או בשקית".
- A group with several packs asks how many are intact, and the contents are calculated from that number. When some are not intact, it also asks what is left of each drug in the opened ones, with one button for "לא נשאר כלום". The answer is added to the count, and cannot be more than those packs hold.
- A group with several packs can have packs of several batches, each with its own number of intact packs, number and expiry. The contents are divided the same way. What is left in opened packs is then a batch with no number and the earliest expiry, because there is no telling which batch they were from.
- If a single box is marked as opened, a reason is required and the contents are counted item by item. An item with no expiry of its own gets the box's.
- A group with `kitDrug` is also reported as an item in its own right. That line is separate from its contents, so the drug totals are not counted twice.

**A closed box** (a sealed group with `closed` in the lists, given whole to another team and never opened)
- It is part of the drug count, but the app never asks for its contents, a seal or a batch. It asks "מה מצב הארגז?", with one answer out of three.

| Answer | Also asked | Reported for every drug in it |
|---|---|---|
| "נמצא וסגור" | The expiry written on the box. A past or near one is marked | The standard; `תקין`, or `פג תוקף` |
| "נמסר לצוות אחר" | Nothing. The app shows the text of `closed`, which says where to get a new box | 0, `חסר` |
| "נפתח או ניזוק" | Nothing | 0, `בבדיקה`, with a note that the contents were not counted |

- The expiry is filled in from the last count, unless the box was then gone or opened, because the next one is another box.
- Reporting several from storage mode means that all of them are there and closed.

**Batches and expiries from the last count**
- The phone remembers those of its own counts. With reception it also asks the sheet what `סמים` holds for the kits on the screen and those the medic carries, when it opens, returns to the screen or regains reception, and when a kit's card opens. What it hears is stored, so the next count starts with it also with no reception.
- The sheet wins over the phone's memory, because it has the newest count of any phone and the admin's corrections. The exception is a kit with a report waiting on this phone, or one counted after the question was sent.
- An answer that arrives during a count never replaces what was typed. When an item already has a quantity, only an empty batch and expiry are filled in, and only when the sheet has one batch.
- After a bag changes hands, the receiver starts from the giver's last count that reached the sheet. After a new activation everything starts empty.
- An open count that is restored gets a newer answer by the same rule, also when it arrived while another screen was open.
- The number and expiry of a seal are read from the lines of its contents. When they cannot be told, the phone keeps its own memory: a box was opened and its contents differ, or packs with no number may be intact ones or what was left in opened ones.
- Items of an opened box are not filled in from the sheet once the seal question was answered, because empty ones take the seal and expiry on the screen.
- Kits reported together in storage mode replace the batch and expiry of every drug in them, so the next count of such a kit starts from those.
- With no reception on a phone that never heard about a kit, the fields are empty and are typed once.
- Batches that are still as they were filled in say so: "האצווה והתוקף מולאו מהספירה הקודמת. לבדוק מול הקופסה, ולהזין כמות.", or only "התוקף מולא…" when there is no batch number. The line stands once in a card, above the first such drug or set of packs. Its text leaves when they are changed, not when a quantity is typed, and its place stays empty, so that nothing moves under the finger. It does not move on to another drug until the card is drawn again. A single seal and a closed box have no such line.

**Place**: starts as the last place reported for that kit on this phone if it is still in the list, otherwise the main place in settings. After the main place changes, it applies to every kit, including an unfinished count. Storage mode keeps each kit's own last place, unless another place was just chosen on that screen.

**Status of each line**

| Condition, first match wins | Status |
|---|---|
| Contents of an opened box | `בבדיקה` |
| Fewer intact sealed units than standard | `חסר` |
| Expiry before this month | `פג תוקף` |
| Below standard | `חסר` |
| Above standard | `עודף` |
| At standard, but part of it is in opened packs | `בבדיקה` |
| Otherwise | `תקין` |

**A reason is required** for a shortage, a surplus and a broken seal. A choice from the list, typed text, or both are accepted. Both are joined as `choice: text`. If the count is corrected and no reason is needed any more, the old one is not sent.

**An expiry never needs a reason**, because it is the reason. A past one is marked "פג תוקף", and one from this month to three months ahead "תוקף קרוב". Neither stops the count. A past one is reported in the status by the table above, so in an opened box, or with intact packs missing, only the expiry itself says it.

**Errors** stay beside the button until the next try, start with "לא נשמר", and mark the field that needs attention.

**Unfinished counts** are kept on every change and restored for 12 hours, with an option to start again.

### Receiving from another senior medic

A bag has two parts, and each changes hands and is signed for on its own: **the drugs**, and **the bag with its permanent equipment** (items that are not used up and are paid for when lost). So the drugs can be with one medic and the bag with another. Only the medic who has the drugs is asked to count them.

The count screen of a senior medic opens with "מה עליי": each bag, and which parts of it are on this medic. In settings each number has two ticks, one for each part, both ticked at first.

There are two ways to receive, and the lead chooses which one the company sees. Both start with "קבלה ממט״ב אחר" and work while counting is closed.

**Marking only**, when "קבלת תיק באפליקציה" is off. The receiver picks numbers, leaves a tick beside each part that was received, and presses "קיבלתי". There is no photo, count, list, name to type or signature in the app, and people sign on paper. `העברות` gets a line for each part with who gave it, taken from the sheet, who received it and when. For drugs, the name in `סמים` changes and the numbers do not. For a bag, the name in `ציוד קבוע` changes and what was missing stays.

**The full handover**, when it is on. One that was already started can be finished after it is turned off. Everything happens on the receiver's phone, with both present, and works with no reception. The receiver first chooses drugs, bag, or both. With both, the drugs come first and are saved with their own signatures before the bag starts.

The drugs:

1. The number of the vest, the אר״ן bag or both, and one to six photos.
2. The drugs are counted as in an ordinary count, with the same rules.
3. The next screen shows the numbers, which can no longer be changed there. A line that differs from the last count in `סמים` is marked, and one reason is required for all of them. The numbers are locked while the sheet is asked. With no answer within 5 seconds the screen says there is no comparison.
4. The giver's name is typed, and both sign.

The bag:

1. Every item of its permanent equipment is marked "יש" or "חסר". "✓ הכול נמצא" marks all. A missing item needs a few words on what happened. No photo.
2. The next screen shows how many were found and what is missing. The giver's name is filled in when the drugs were just signed for. Both sign once for the whole bag.

The list of equipment comes from the receiver with the kits. A phone that does not have it yet cannot sign for a bag, and says so. Drugs are not affected.

The giver's name cannot be the same as the receiver's. A dot is not a signature. Going back to correct something clears both signatures, so a signature always belongs to what is shown above it. There is no way to save without both signatures. If the giver is absent or refuses, the receiver can only make an ordinary count.

After saving, the part belongs to the receiver on that phone, and in the sheet once the report arrives.

The giver's phone asks the sheet about each part when it opens, comes back to the screen or regains reception, and when the same-day check shows that drugs were received. A part that someone received after this medic took it is removed, with a message. The count screen also names who took it until the end of the day. A senior medic left with nothing is shown as "לא בכוננות", and the exchange box is cleared too. An unfinished count of drugs that left is dropped, because sending it would make the giver responsible again.

The phone shows one of each type: one vest's drugs, one vest's equipment, and the same for the אר״ן bag. Receiving a second one replaces the first on the phone, with a warning that the sheet still names this medic for it, and that a count under way will be dropped. When the drugs are of one number and the equipment of another, settings say so, and saving without a change keeps both.

If the phone closes the app in the middle, what was chosen, the giver's name, the marks on the list and the count are restored for 12 hours. Once the drugs are saved, only the bag is left, also after going back. Photos and signatures are not restored.

A phone from before version 17 is taken to have both parts of whatever bag it had.

**Between medics** (`medic`) the kit passes in the same two ways, with "קבלת ערכה מחובש/ת אחר/ת". It has only drugs, so nothing asks which part. The receiver chooses from whom the kit came, by name, from the list of holders. With no reception, or for a kit that is not on the list, the number is chosen instead. With the full handover the photo, the count and both signatures follow. Otherwise "קיבלתי" is all, and people sign on paper. This needs a receiver that keeps the holders.

This does not replace a signature on the official forms.

### Someone else counted the same kit today

A notice only. It never blocks a count, and every count is still kept as in section 7.

| Who sees it | When | Where |
|---|---|---|
| The person counting | Someone else already counted this kit today | On the kit's card, or under the marked numbers in storage mode |
| The person counting | Someone else is counting it now | The same place |
| A person who already reported the kit | Someone else's count of it from today is found, made before or after theirs | Above every screen, until "הבנתי" is pressed |

- "Today" is the day in Israel by the time of the count, not of its arrival. An admin correction is not a count.
- "Counting now" starts with the first change in a kit's card. It ends when the count is reported, started over or cancelled, when the bag moves to someone else, or after 30 minutes with no change. Marking kits in storage mode does not start it.
- A notice that was on the card when the kit was reported does not come back above the screen. This is kept on the phone under its own key, `sfira.told`.
- The app asks when a kit is opened or marked, at the first change, after a report is sent, when it opens or returns to the screen, when reception returns, and every 60 seconds while open.
- **With no reception nothing can be known**, and others cannot see an unsent count. Once the report is sent and the app is open, both people get the notice, if it is still the same day.
- "Now" is shown only when the last answer is under 3 minutes old, and not for a name that is already shown as having counted.
- When the page is scrolled, the notice also appears at the top for 6 seconds.
- A received bag is a count too. Among senior medics, the one who gave it gets no notice about that count, and the one who received it gets none about the giver's earlier counts, because both signed.
- Nothing appears while the app is closed. There are no push notifications.
- With a receiver from before version 9 there are no notices, and everything else works. The app then asks only once each time it is opened, because such a receiver makes reports wait while it answers.

### The daily check of an ambulance

The checks are on היום when the receiver sends a list for them (`daily`). The names and standards of the equipment are private, so they come only from there. The check only sees that the equipment is there. It opens nothing and counts no drugs.

1. The first screen asks for the type, BLS or ALS, then the team and the vehicle number. All three are required, are remembered on the phone, and are chosen again at each check. Once the company goes by platoons, one tap on an ambulance from the list replaces all three, see "Platoons and ambulances". A new activation forgets them.
2. A note says when the team was already checked today, by whom and at what hour, as far as the sheet or this phone knows. It never blocks. The newest check counts.
3. A card says whether the drugs this person carries were counted today, with a button to the count when they were not. It never blocks.
4. The whole list is on one screen, in its parts. What "יש הכול בשאר הציוד" cannot answer comes first, under "לבדוק מקרוב": items whose number has to be written and items with questions, and optional items. The exchange box is the last of these. Items marked `als` appear only for an ALS ambulance, and items with `when` only while the lead's switch for them is on.
5. Every item needs "יש" or "חסר". For a missing item with a standard above 1, how many there are is required: a whole number from 0 to one less than the standard. It starts empty. A reason is optional.
   - An item with `more` in the lists has only a least number (`n`). Instead of "יש" and "חסר", how many there are is required: a whole number from 0 to 20, or to twice `n` when that is more. It starts empty each time and nothing fills it in. From `n` up all is well, and below it is a shortage, with an optional reason. The summary and the report say how many there are.
6. An item can have questions, asked when at least one is there. "לא" reports it as not in order.
7. "יש הכול בשאר הציוד" marks as there whatever was not marked yet, and a line beside it says so. An item already marked as missing stays missing. It does not touch what is under "לבדוק מקרוב", because that must be looked at.
8. An `optional` item has to be answered with "יש" or "אין" too, because one that was only left unmarked might not have been noticed. "אין" is never a shortage and is not reported, and the item is not in the number of items checked. When it is there the report says so. It can have no standard (`n` is null).
9. A button at the bottom leads to the next item with no answer and says how many are left. It is gone when none is left. The weekly check has it too.
10. A summary comes before sending. The report then goes the way of every other report, see sections 6 and 7.

- It is open to everyone, also while counting is closed and with no reception.
- A check that was begun before version 49, in steps, goes on with the same marks.
- An unfinished check is kept for 4 hours after its last change. After that it starts from nothing, because equipment moves, also when its screen stayed open. Changing the type, team or vehicle starts from nothing too.
- "יש" and "חסר" are about the standard they were marked with. When it changes during a check, the item has to be marked again. This holds for the weekly check too.
- A daily check does not count as a drug count anywhere: not in "כבר נספר", not in the notices, and not in what fills in batches.

### The exchange box of an ambulance

Every ambulance can have an exchange box: closed, handed over whole and never opened. A BLS ambulance has no senior medic, so once the company goes by platoons the box belongs to the ambulance, and whoever makes its daily check reports it. This needs lists where the box has the text `closed`. By teams, or with older lists, the box stays with the senior medic.

1. At the end of "לבדוק מקרוב" the daily check asks "מה מצב הארגז?", with one required answer: "נמצא וסגור", "נמסר לצוות אחר", "נפתח או ניזוק" or "לא נמצא באמבולנס". It is one of the items checked.
2. "נמצא וסגור" needs the expiry that is written on the box. It is filled in from the last check of that ambulance in this activation, also from an earlier day and with no reception, with a note to look at the box. An expiry is only warned about.
3. "נמסר" shows what to do, from the lists. Any answer but "נמצא וסגור" is something to complete.
4. An ambulance that the lead gave no box is not asked about one.

- **Another kind of box.** The lists can have more than one closed kit. Each ambulance has one box: the exchange box, or one of the other kind, when the lead chose it in the list of ambulances. `boxKit` is then its key in the lists, and its number is of that kit. A second ALS ambulance starts with a free box of the other kind, when there is one. The check, the lead and the commander see it by its name from the lists, and it is counted with its own contents. An answer names the kind (`kit` in `box`), so one that was given about another kind is not used for the box the ambulance has now. When the lead changes the kind during a check, the box is asked about again. The app sends `boxKit: ''` for an exchange box once the lists have another kind. An app before version 54 sends none, and then an ambulance whose box number did not change keeps its kind. The admin cannot remove a kit, or lower how many there are, while an ambulance has that box.
- **The count.** The receiver makes the answer the drug count of that box, with the time and the name of the check: the full contents when it is closed, otherwise 0. The status is `חסר` when it was given or not found, and `בבדיקה` when it was opened. The app sends one report, and a resend changes nothing.
- **The number.** The lead gives each ambulance the number of its box once, in the list of ambulances. At the move it is suggested from the boxes registered in that place, then from free ones, and only then from those counted in the storage room, because every ambulance has a box and the storage room has the others. An ambulance that has none is offered one again when the lead opens "שינוי לבנה, רכב או מספר תיק". The same box cannot be in two ambulances. A list from an app before version 41, which knows no boxes, leaves each box where it is. Soldiers never see the number.
- **The summary** goes by the ambulance and not by the number, because a box has no number written on it: what its last daily check said is the count of its box, also after the lead changed the number. A person's count of that number from before the first daily check is shown until then. A count of the storage room is not, because nobody saw the box in the ambulance: it is listed as not counted until its daily check. The number of a box in no ambulance counts only when the storage room counted it, never by what a person or a check said about it before, so that one box never enters the total twice.
- **A senior medic** no longer chooses or counts a box, and the count screen says where it is checked. A count that already includes one can be finished. The move to platoons takes the boxes off people in `מי מחזיק מה`, and an older app cannot register them again.
- **The lead** sees in הפלוגה a red note above everything for each box that is not in order, with who said so and when, and a card with the state, the expiry and the last check of each ambulance's box.
- **In storage mode** only boxes that are in no ambulance are shown.

### The weekly check of an ambulance

היום has a line for the weekly check when the receiver sends a list for it (`weekly`), and the screen of each check leads to the other. The weekly check counts what is in the kits, and each kit is its own report, so several people can share an ambulance. Drugs are not in its lists.

1. The ambulance is the one chosen for the daily check, with "החלפה" to choose another. All three choices are required.
2. A list shows the kits of that ambulance. Kits marked `als` appear only for an ALS one, and an `optional` kit says so. Each shows whether it was checked this week, and then how many things have to be completed, or when and by whom when there are none, as far as the sheet or this phone knows. The week runs from Sunday to Saturday in Israel, and a new activation starts it again. The newest check of each kit counts.
3. When an ambulance has several of a kit, the person chooses which one. Two people who take the same number would replace each other's check.
4. A kit already checked this week opens with the summary of that check, see "A check that was sent" below. From there it can be corrected or checked again from the start, after a note that never blocks.
5. Each part of a kit is a step:
   - **Sealed kits**: each one is "סגורה", "פתוחה" or "חסרה". What is inside a closed one is not counted, only its expiry is written. An open one adds a step that counts what should be in it, and is reported as not in order, because it has to be sealed again.
   - **Permanent equipment**: every item needs "יש" or "חסר", and there is no button that marks them all. A missing one needs a reason. Questions work as in the daily check.
   - **Counted items**: every item needs a whole number from 0. It starts empty. "✓ השאר לפי התקן" fills in the standard where nothing was typed, and says so beside it, except for permanent equipment inside an open kit, which has to be looked at. A number below the standard is red and is a shortage. More than the standard is not reported. When the lists say that another item can stand in for one (`or`), what there is of the other above its own standard counts for it, and the line says so.
   - **Devices**: every question needs "כן" or "לא". After "לא" the person can write what is wrong.
6. Every closed kit, and every item marked `exp` in the lists that is there, needs an expiry: the one that comes first when there are several. "לא כתוב" says that none is written on it. A date that passed or is within a month says so at once, and is reported as about to expire.
   - The dates are filled in from the newest check of that kit of that team since the activation started, made on any phone, and stay until someone changes them. A line above asks to check them. Quantities are never filled in.
   - The phone keeps them in `weekExps`, so they are there with no reception too. It asks for those of its last ambulance when it opens and when reception returns. Dates that arrive after a kit was opened replace the ones that were filled in on the screen, never one that a person wrote, and never in a step that was already passed.
   - An item that was not there in the newest check, or was inside a kit that is closed again, starts empty. A new activation starts all of them empty, except in a kit that was already open, which is finished first.
7. An `optional` item can be left empty and is never a shortage. An item with no standard (`n` is null) is always optional. An item marked `als` is asked about only in an ALS ambulance, and not in a kit in the storage room.
8. A summary comes before sending. The report then goes the way of every other report, see sections 6 and 7.

- It is open to everyone, also while counting is closed and with no reception.
- Several kits can be under way on one phone. Each is kept for 4 hours after its last change, also when its screen stayed open.
- A weekly check does not count as a drug count anywhere, and does not change `ציוד קבוע`, which only a handover writes.
- In הפלוגה the lead sees a table of what was checked this week in every team, with the notes below it. A tap on a team or an ambulance opens its results: the newest check of each of its kits, when and by whom, how many items were found, and what has to be completed. A kit that was not checked this week says so, and shows what the check before found.
- What has to be completed is in "חוסרים ותקפים", see below.

### Shortages and expiries

"חוסרים ותקפים", in the tab חוסרים, is what the newest weekly check of each kit found since the activation started, also in an earlier week, and what the lead does about each thing. It covers the kits of the ambulances and those that belong to people. Drugs, the daily check, the company's own equipment and the storage room have their own cards and are not in it. It needs reception.

1. The card shows how many things expired, how many are in each state, "לכל החוסרים והתקפים" and "דף לשליחה".
2. A line is a missing item, one that is not in order, or an expiry that passed or is near. It leaves the list only when a newer check of the same kit finds the item, never because the lead marked it and never because a week began. A numbered kit that nobody has now stays in the list too, as "לא רשום לאף אחד", until it is checked in the storage room, whose card then shows what it lacks. When someone takes a kit from there, what that check found moves to this list. A personal kit that was checked in an ambulance is the exception: it stays for its week, or until its owner checks it by its number.
3. "חסר מ-" is the day of the first check since which every check of that kit found it missing. A check that found it in between starts a new shortage. A correction takes the place of the check it corrects, so a check that was wrong for a moment changes nothing. An expiry goes by its month, so a new date is a new line. For one that came near only after the check, nothing says since when.
4. Each line has one state: "עוד לא טופל" (the one it starts with), "הוזמן", "מוכן לניפוק" or "הושלם". A tap on it opens the choice, which also says who chose the last one and when.
   - "הושלם" keeps the line until the next weekly check of that kit. When a check made after the choice still finds the shortage, the line is back at "עוד לא טופל" and says on what day it was marked as completed. The other states stay from one check to the next, and when the company moves from teams to ambulances.
   - What was said about a shortage does not pass to a later shortage of the same item.
   - A state is sent at once and never waits on the phone, because one that arrives later could be about another shortage. With no reception nothing changes and a message says so. When a newer check arrived meanwhile, that line is not changed, and the list is shown as it is now.
5. The list goes by platoon, ambulance or team, and then by person, or by item over all of them. Groups start closed, with how many lines they have. By item, a group also says how many are missing in all, and one button changes the state of all its lines that are shown.
6. A search finds an item by part of its name, and buttons show only what expired or one state.
7. What expired is above the list in red, also when its group is closed.
8. "דף לשליחה" makes A4 pages, with everything in the list whatever the search shows: what expired first, then what is about to, shortages, and what is not in order. Each line has the item, the platoon and the place, the kit, how much or until when, since when, and its state. The platoon and the place are those of the ambulance, or of whoever has a personal kit now, as in "מי מחזיק מה". A platoon that a person did not choose is left out and never guessed, and "—" means that nothing is known. The list says the same beside a personal kit. It appears only together with the answer about who has what, so that nothing moves later. By ambulance, the page says how many required kits were not checked this week. It is made on the phone and kept nowhere.
9. A receiver from before version 43 does not know the list, and the card says so.

### Platoons and ambulances

There are six platoons, 1 to 6. Two take turns in each place, and only one of them is on standby there. Each has an ALS ambulance, named A, and a BLS one, named B: 1A and 1B are of platoon 1. A place can have a second ALS ambulance, named C, when more people are called up. C is the ALS one that comes later in the list: one that is added or moved to a place goes to the end, so the ambulance that was there stays A. A change that the lead undoes before saving renames nobody. When A leaves, C becomes A. The ambulances and the equipment stay in their place when a platoon is replaced, so only their names change.

Soldiers tap an ambulance in a list that is grouped by platoon and place. They choose no type and type no number. Before version 41 checks went by teams, or by ambulances with no platoons. Each company moves once, when its lead presses "מעבר ללבנות", and until then nothing changes for its soldiers. The app offers no way back.

**An ambulance** has its vehicle number, BLS or ALS, the number of its bags, the number of its exchange box, and a place. The receiver also gives it a number that never changes and is never given to another one, also in later activations. An ambulance that was removed and added again gets its number back, and with it its checks. It goes in the field `team`, so expiries, older phones and the sheet keep working, and a check chosen from the list also carries it as `amb`. Checks, expiries and the bag number belong to the ambulance, and never to the place or to the platoon.

**Which ambulance a check belongs to**
- One with `amb` belongs to that ambulance.
- One made by teams belongs to an ambulance when team, type and vehicle number all fit it. Only the digits of the vehicle number are compared.
- Another vehicle number means that the vehicle was replaced, because a place usually has one ambulance of each type. So a check with a number that no ambulance has belongs to the only ambulance of its type in that place. With two ALS ambulances there it is unclear, and the lead chooses. The first list that the lead sees has the number of the newest checks.
- A number that belongs to another ambulance, or a team of another ambulance in that place together with a listed number, is left for the lead. So is a new number with a team that has an ambulance of that type in another place, because the place in a check is the person's own.
- Anything else is unclear. It is shown to nobody but the lead, who chooses. The app marks the likeliest one and says what does not fit, and the lead can leave it open. Of the daily checks, only those of today are asked about. A wrong guess would hide the check of another ambulance.

**The lead**, in הפלוגה, with reception:
1. "מעבר ללבנות" shows each place with its two platoons, and the lead taps the one on standby. The receiver knows which two take turns in a place, and otherwise the lead chooses them. The ambulances are filled in from the checks that were sent, with the team each one was, and their bags from who holds what. "שינוי רכב, סוג או מספר תיק" opens them for changes. The lead can also say on what day the platoon began, so that earlier checks show who made them. This assumes one replacement, so after more the day stays empty. The unclear checks come after it, when there are any. Nothing changes before the last step. It can be done in the middle of an activation: checks and expiries stay, under their ambulance. Drug counts are not touched, and neither is who holds what, except for the exchange boxes.
2. Every ambulance needs a vehicle number, a type and a place. A place has at most two ALS and one BLS. A vehicle number, a bag number, a box number or a platoon cannot appear twice. A bag or a box number can be empty, and so can the second platoon of a place.
3. "החלפה ל-" replaces the platoon on standby, after a screen that shows the new names. It also shows who of the platoon that leaves still has equipment, and who in that place has not chosen a platoon. That list needs an answer from the sheet, and the replacement does not wait for it. The equipment stays registered to these people until they pass it on or give it up, or the lead releases it.
4. "שינוי לבנה, רכב או מספר תיק" changes the list, also the place of an ambulance. "+ אמבולנס" adds one to a place that has fewer than three. It starts with the type that is missing there, and otherwise with ALS. A second ALS one starts with a free box of the other kind, when the lists have one. Any other box stays empty until the lead chooses one or is offered one the next time.
5. A note counts the unclear checks, also those that arrive later.
6. The table of the weekly check, and today's checks go by ambulance, grouped by platoon. What is missing ("חוסרים ותקפים") names the ambulance and its platoon.

When two leads change the list, the second is told that it changed, and nothing is saved.

**Soldiers**
- In settings, soldiers choose one of all the platoons, those on standby first. The others say "לא בכוננות", and so does a note after choosing one. The place is the one where the platoon serves. A kit chosen together with such a platoon, or taken after the replacement, stays with its holder, and the app does not ask about it before the next replacement.
- Someone who set up the app before the platoons is asked for theirs above the count, with one tap. The app never guesses it from the place, because the platoon may have been replaced since.
- After a replacement, whoever belongs to the platoon that left and still has equipment is asked about it above the count. "מסרתי" gives up its numbers, also with no reception, and then the sheet hears of it later. "נשאר אצלי" keeps them, and the app does not ask again before the next replacement. "עברתי ללבנה אחרת" opens settings. This never appears during a count or a handover.
- A check that another platoon made says so beside the name, such as "(לבנה 3)", when that is known. It still counts for this week.
- Someone who had chosen a team is asked for an ambulance, with a note that what was checked is kept.
- A check under way ends as it began. An unfinished one that waits goes on when the same ambulance is chosen, also when the company goes by teams again, as after an activation with no ambulances: number, type and vehicle number all have to fit. A correction goes on with the check it corrects, wherever the lead put that one, and is never compared with a check of another ambulance.
- When the chosen ambulance moved and this person's own place is the old one, the app asks "גם את/ה עברת?". A person's place never changes without the answer, and it is asked once.
- The report of a check from the list says where the ambulance is. By teams it says the person's own place.
- In settings a senior medic taps an ambulance instead of a team, first those of the chosen platoon, and the number of its bags is filled in.
- With no reception the last known list is used.

### The state of a platoon

A platoon commander has the tab "הלבנה שלי". It shows one platoon, with names, and changes nothing in it. The commander never counts drugs and carries no kit. One code serves all the commanders, so whoever has it can open any platoon. The receiver checks it on every request. When it was replaced, the phone forgets the old one and settings ask for the new one.

It needs reception. The state is asked for when the tab opens, when the app comes back to the screen, and with "רענון". When a request fails the numbers are removed, so that old ones are not taken for new. Nothing of it is kept on the phone. When counting was opened comes in the same reply as the counts, so that an old count is never shown as one of today.

- **The drug count**: how many of the kits registered to people of the platoon were counted since the day that counting was last opened, as in the lead's summary. Then who did not count, and closed, who did, what, when and what was wrong. When someone else counted a kit, it says who.
- The exchange box of each of its ambulances is one of the kits in the number. It is listed under the ambulance, and its count is what the daily check said. A box that is not there is also among what is missing, and one that was opened among what is not in order.
- People in the place who have not chosen a platoon, and bags of its ambulances that are registered to nobody or to people of another platoon, are listed apart and are not in the number.
- **The checks** of its ambulances: today's daily check, this week's weekly check, and closed, what is missing (weekly and daily apart), what is not in order, and what expired or is about to. The personal kits of its people are included.
- **Not on standby**: who replaced it, and which equipment is still registered to its people. Nothing about counts or checks is shown, because the ambulances belong to the other platoon now.

In the checks a commander chooses only among the ambulances of the platoon, while it is on standby, and does the daily and weekly checks as anyone else. A check that was begun before the commander moved or the platoon was replaced can be finished, under its own ambulance. Vests of people are not offered.

**Who else sees it.** At the bottom of the screen the commander has a switch for each senior medic with a vest or an אר״ן bag, and each event manager, of the platoon. It is off until the commander turns it on. It needs reception and is never queued, and it is logged in `יומן שינויים`.

- Whoever is let in gets the same tab, without the switches and with no code. The receiver knows them by their phone.
- It ends when the commander turns it off, when the person moves to another platoon or to a role that cannot be let in, or when a new activation starts. It stays when the platoon leaves standby.
- When it ended, the tab says so once, and goes away after "הבנתי". After a new activation it goes away without a word, together with the kits.
- When someone moves with no reception, or with no kit, the app tells the sheet as soon as it can, so that the permission does not come back by itself.
- The tab appears when the app next asks about the person's numbers, at the latest when it comes back to the screen.

### A check that was sent

"✓ נבדק" beside a kit in the weekly check opens a summary: when and by whom it was checked, how much was found, what is missing, not in order or about to expire, and the note. It works with no reception for what the phone knows.

- "תיקון הבדיקה" opens the check again with every answer as it was sent, also of a check from another phone. A line says whose check is corrected, each quantity shows what was written, and "המשך לסיכום" skips the steps with nothing to change.
- The summary before sending lists what changed, with the old and the new answer. A correction that changed nothing is not sent, and going back from it leaves the kit as checked.
- **The first report is never changed or removed.** A correction is a report of its own, with everything and not only the changes, and with `fixes`. The newest counts, so a correction is always timed after the check it corrects, also when the other phone's clock is ahead.
- The summary asks the sheet for the newest check, and so does the summary before sending. When someone sent a newer one meanwhile, the correction moves onto it: only what this person changed is kept, a line says so, and it is sent only after they saw it. With no reception the phone cannot know, and then the newest report counts.
- Only a check of this week and this activation can be corrected. A correction that was not sent by then ends, or it would make the kit look checked in the new week.
- It keeps the team, type and vehicle of the check it corrects, or its ambulance when the lead chose places. It is kept for 4 hours like every check. A vest that was checked in an ambulance cannot be corrected as a personal one, because that check does not count for a number.
- "בדיקה חדשה מההתחלה" starts with empty quantities, as before.
- A correction needs all the answers (`marks`). They are sent with each check from version 26, and come back only to a phone that asks for that team or that number, because they are long. A check from an older version is shown without the button to correct it. The phone forgets the answers of its sent checks after their week.
- The equipment lead's own checks, of the company's equipment and of the storage room, open as before and have no correction.

### Kits that belong to a person

A kit marked `personal` in the weekly list goes with a person and not with an ambulance. The lists mark the vests. A receiver from before version 26 does not send the mark, and then these kits stay in the list of the ambulance. Older phones ignore it and do the same.

1. "הציוד האישי שלי" is above the choice of an ambulance and above its list of kits. It shows the kit of a senior medic whose bag is on them, or of a medic, by its number, and whether it was checked this week, when, and by whom when that was someone else. Someone with no number is sent to settings. The kit is in no ambulance's list, and nobody has to choose an ambulance to check it.
2. "לבדוק ווסט של מישהו אחר" is open to everyone, also to the lead. It asks the sheet who has a kit, so it needs reception, and shows names, numbers and what was checked this week, never places. The name of the owner is on the screens of the check, and the report has both the owner and who checked. A check begun this way is also under "הציוד האישי שלי" on this phone until it is finished, so it goes on with no reception.
3. The check has the same steps, rules and 4 hours as one of an ambulance. It counts for the number, so it stays valid for the week when the kit passes to someone else.
4. Expiries are kept by number, and are the same ones that the storage room uses for it. Those of a check made in an ambulance are never used for a number, because it may have been another kit.
5. In הפלוגה "ווסטים השבוע" lists everyone who has such a kit, by who is registered for each number, as in the storage room: who has not checked (with their place), what has to be completed, and who is done. "חוסרים ותקפים" includes these checks, under the number and who has it now.

- A check of such a kit that was made in an ambulance, before the list changed or on an older phone, does not count for anyone's number: it does not say which one it was, and that kit may be with someone else by now. It stays in the sheet, and in the lead's cards for its week or until the one who made it checks a kit by its number. When one person checked several in ambulances, those stay, because some belong to others.
- In `בדיקה שבועית` the team is empty, the number is in the column of the copy, and the note says "שייך ל" when someone else checked.

### The company's own equipment

Some equipment belongs to the company and not to an ambulance. The receiver sends its lists in `weekly.company`, and only the equipment lead and the admin see it, in הפלוגה. It uses the screens of the weekly check.

1. **Full count** ("ספירה מלאה"): every item, in the steps of the list. It is due `days` days after the last one. Then a reminder says how many days passed. It never blocks anything.
2. **Weekly look** ("הארגזים כאן"): one screen that only asks whether the boxes are there, and is sent without a summary. A missing box needs a reason. A full count in the same week counts as a look too.

- An unfinished check is kept for 3 days after its last change, and goes on from הפלוגה. It never opens in the checks of the ambulances. Like every unfinished weekly check, it is combined with what another open copy of the app stored: the later change wins, the screen of the other copy is drawn again, and `weekly.done` keeps a finished one from coming back. New kit lists wait while it is on the screen.
- Expiries are filled in and near ones shown as in the weekly check. What was missing or not in order in the last full count stays on the card until the next one, and a missing box until someone sees it.
- The phone keeps the newest checks in `depot`, so the card works with no reception. A new activation starts it again.
- These checks have team 0 and an empty type and vehicle. In `בדיקה שבועית` their team is empty. They are not in the table of the teams or in "חוסרים ותקפים".
- Its standards are in "כמויות תקן" with the others.

### The storage room

What nobody carries is in the storage room of the company. No list says what should be there: it is what the company has and nobody is known to hold. The receiver sends `weekly.room`, and only the equipment lead and the admin see it, in הפלוגה. It needs a receiver that keeps who holds each number (`cfg.holds`).

1. **Weekly look** ("הציוד כאן"): one screen, sent without a summary.
   - Kits with numbers (`numbered`) show only the numbers that are registered to nobody. A number that was never registered counts as held when it is the last one that someone who is not registered counted, because that phone may not be updated yet. A bag is held by whoever has the bag itself, not only its drugs.
   - Kits without numbers (`loose`) are counted. The line says how many the company has (`of`, a key in `others`), how many teams checked one this week, and how many are left. When the company's number is not known, the line only asks how many are here.
   - Closed packages (`packs`) are counted without opening them.
   - One button marks all numbers and packages that were not marked. It never fills in a count of kits without numbers: before the teams check theirs, all of them look as if they were here.
   - For whatever is not here the lead chooses "אצל מישהו", with a name if wanted, or "לא יודעים". **Only "לא יודעים" is a shortage.** When several of a kit without numbers are not here, the lead writes how many of them nobody can find, and the rest count as with someone. An answer is about the number that was missing when it was given, so it is asked again when that number changes. A number registered to nobody may be with someone whose phone was not updated, so the app never decides that by itself.
   - When what is with others changed while the screen was open, the screen is drawn again, and nothing is sent before the lead sees it.
2. **Contents** ("בדיקת תכולה"): the kits that the newest look found, without those that someone took since. Each is checked with the screens of the weekly check, and is due `days` days after its last check there. Kits without numbers are called 1, 2 and so on. Their expiries are never filled in, because nothing says which one was checked last time.

- Both have team 0, `STORE` as their place, and are kept as the company's own equipment is: 3 days after the last change, and never in the checks of the ambulances or in the table of the teams.
- The card shows what nobody can find until it is registered to someone or the next look, and what was missing, not in order or about to expire in the kits there.
- A kit that was taken and came back keeps its last check there until it is due, and a kit without a number may be another one than the one checked under the same number. The lead can always check again.
- The phone keeps the last answer in `room`, so it all works with no reception after the card was once opened with it. A new activation forgets it.

### Standard quantities of the checks

The equipment lead and the admin open "כמויות תקן" from הפלוגה. For each item of the daily and the weekly check they set how many there should be, and whether it is required. A required item needs a standard from 1 to 9999, and an optional one can have none. The change is for all ambulances. An item inside a sealed kit has one standard, wherever that kit is.

- Nothing is sent before a second screen that shows each change beside what it was. "ביטול" forgets the changes. Saving needs reception.
- The phone that saved uses the new standards at once, and only the lists of the checks change on it. Other phones get them as they get new lists. A report is compared with the standard on the phone that made it, and carries that standard.
- The standards of the drugs are not here. They stay in the admin's screen.

## 5. Counting the storage room

The equipment lead counts how many there are, because nobody knows the numbers and only the total matters. It needs a receiver that keeps who holds each number (`cfg.holds`), and is the same by teams and by platoons.

1. **What should be there** is what the company has without what is registered to people. Of an אר״ן bag only the drugs count. By platoons, exchange boxes that are in ambulances are left out. "ספירת המחסן" has a card for each type with the three numbers, and היום shows how many were counted of all.
2. The list comes from `leadCount` and is kept in `stock`, without the names of holders, so the count works with no reception after it was once opened with it. When it is old the screen says from when. Before the first answer nothing can be counted there, because what people have is not known.
3. **An open kit** is counted by what is in it, one at a time, as "פתוח 1", "פתוח 2". The card opens empty, with no batches or expiries from before, because nothing says which kit it was last time.
4. **Closed kits** ("בפלומבה או בשקית") are counted together: how many, the earliest expiry, and a batch or seal number that is optional. Those with another expiry are saved separately. Each becomes its own report, all at standard, with "דיווח מרוכז" in the reason. A type that is always closed offers this first.
5. **The numbers.** Each kit that was counted gets a free number by itself, and it is not shown. A number registered to a person is never used, and one that someone is counting now, or that a person who is not registered counted, comes last. High numbers are used first, because the receiver gives people the lowest. Before saving, the phone asks the sheet again for up to 4 seconds, and uses another number if this one was taken, also in a correction. The place is always the storage room and is not asked.
6. What was counted since counting was opened is listed, with what is wrong in it and who counted it. "לספור שוב" opens one again. "תיקון" changes how many closed ones there are. What was counted by mistake is reported with quantity 0 and "תיקון: לא נמצא במחסן", and then counts as not counted. What another phone counted is listed as "נספר בטלפון אחר", because the sheet does not say whether it was open, and one in which everything is 0 is taken as such a mistake.
7. **More than expected.** Nobody can save more than what should be there. "יש כאן יותר ממה שרשום" lists who has such a kit, first those who have not counted it. "הוחזרה", after a question, releases it (`leadFree`), and then one more should be there. If it is nobody's, the company has more than the lists say, and only the admin can change that.
8. A type with a single kit opens its count directly, filled in from the last one, with its place, and counts as counted wherever it is.
9. A count begun by number, before version 52 or by the admin, goes on under its own number and place.
10. **A person who takes a kit later** may get a number that was counted in the storage room. That count is not theirs: they are among those who did not count until they do, and nothing is filled in from it on their phone. So a count that the admin makes of a person's kit has to name the place where it is, and not the storage room.

### By number

With a receiver that does not keep the holders, and for the admin under "לפי מספר ערכה (למנהל)":

- A kit type with a single kit opens the detailed count directly.
- For other types, the equipment lead marks any number of kits and reports them together as "all at standard, sealed kits intact".
- An expiry is required and applies to every marked kit. A past or near one is marked and needs no reason, as in section 4. The place starts as `מחסן פלוגתי`. A seal or batch number is optional.
- All batches of a drug are replaced by the one typed here. A kit with several is counted in the detailed count.
- Each marked kit becomes its own report, with "דיווח מרוכז" in the reason.
- Exceptions are entered through the detailed count of a single kit.
- By platoons, an exchange box that is in an ambulance is not in the list. Its daily check counts it.

## 6. Saving on the phone

This is the part that must never lose a report.

1. A report is saved on the phone before it is sent, also when a send of others is under way.
2. It is stored twice: in `localStorage` under `sfira.v3`, and in IndexedDB (database `sfira`, store `s`).
3. "נשמר ✓" appears only after at least one copy is confirmed. If neither is, the app says it was not saved, keeps the screen filled in, and allows another try without creating a duplicate.
4. On opening, unsent reports found only in the second copy are restored. If the first copy is gone, everything up to the last full save is restored. An unfinished count has only the first copy.
5. A report is marked as sent only when the receiver returns its id.
6. Past 400 stored reports, only the oldest sent ones are removed. Unsent reports are never removed.
7. What the lead decided is kept apart, under `sfira.company`, so that hearing from the sheet never rewrites an unfinished count of another open copy. The second copy holds it too, as of the last full save.
8. The app may be open twice on one phone. Before every save and every send, and when the שליחה screen opens, the reports already stored are combined with those in memory, by id and in order of count time, so neither copy erases the other's. A report sent by either copy stays sent. Only a report whose save failed is taken back. What this person carries, and settings, are combined too: the last change of each wins. The rest is not, see gap 3 in section 9.
9. Handover photos are too big for the first copy. They are kept only in IndexedDB, each under `photo:` and its id, and stored before the handover's report. If they cannot be stored, the handover is not saved. A photo is removed when the receiver returns its id, or after a day if the sheet does not have its handover.
10. Signatures are part of the report until it is marked as sent, and are then removed from the phone. A handover is marked as sent only when the receiver returns its id in `hands` too.
11. The last list for counting the storage room is kept in `stock`, and replaced by each new answer. A new activation forgets it.
12. Changing the storage key or the shape of the data needs a migration, because phones may hold unsent reports.

## 7. Sending

The app tries to send after each report, when it opens, when reception returns, when it comes back to the screen, every 60 seconds while open, and on "שלח עכשיו". On iPhone nothing is sent while the app is closed.

- One send empties the queue: reports go in batches of up to 40, one after another, including any saved meanwhile. Each report is tried once per send, so one the receiver does not confirm holds up nothing.
- Every request has a time limit, so one that hangs cannot block the next: 60 seconds, 3 minutes for a photo or a report with signatures, 20 seconds for the same-day question. The receiver may still have handled a request that ran out of time, and the resend is harmless because ids are logged once.
- After a request with no answer, the next batch is a quarter of that size, down to one report. It doubles with each answer. What got no answer goes after everything else, so one report or photo that never gets through does not block the rest. Reports of the same numbered kit always keep their order, because the sheet compares a received bag with the count before it. One that never gets through therefore holds back later reports of that kit only.

**Request**: `POST` to `SYNC_URL` as `text/plain`, which avoids a CORS preflight that Apps Script cannot answer.

- Entry and list updates: `{code, action: "config"}` returns `{ok: true, config: {unit, locs, kits, others, gear, daily, weekly, holds, roles, logo}, version}`. `logo` is a picture as a `data:image/` address. Any other address is ignored. A receiver from before version 44 does not send it. `roles` are the roles that this receiver knows beside the first three: `event`, and `platoon` once there is a code for commanders. One from before version 42 does not send it, and then neither is offered. `holds` is true when the receiver keeps who holds each number. One from before version 25 does not send it. `daily` is the list of the daily check: `{teams, extras: [{key, label}], parts: [{title, note?, items: [{item, n, als?, when?, optional?, more?, asks?: [{q, bad}]}]}]}`. Item names are unique in the whole list. `more` says that `n` is only the least. Apps before version 26 ignore it and ask "יש" or "חסר". `when` is the key of one of the `extras`, and `bad` is what a "no" means. A receiver from before version 18 does not send it, and then the tab is hidden. `weekly` is the list of the weekly check: `{kits: [{key, label, short, n, als?, optional?, parts: [{kind, title, items?, asks?}]}], boxes: {key: {label, items}}}`. `n` of a kit is how many an ambulance has, and `short` names a column on the lead's screen. `kind` is `boxes` (items `{box, item, n, gear?}`, with `box` a key of `boxes`), `gear` (items as in `daily`), `stock` (items `{item, n, exp?, gear?}`) or `device` (only `asks`). Any item can be `optional`, and `n` is null only for such an item. Any item can be `als`, as in `daily`. Apps before version 33 ask about it in every ambulance. In `stock`, `or` names another item of the same part that can stand in for this one. Apps before version 26 ignore it. `room` is for the storage room: `{key, label, days, numbered: [key in kits], loose: [{key, of?}], packs: [{item, n}]}`, where `key` of `loose` is a kit of the weekly check and `of` a key of `others`. A receiver from before version 26 does not send it, and then the card is hidden. Labels, titles of the parts of a kit, and item names in a part are unique. A receiver from before version 19 does not send it, and then only the daily check is shown. `gear` is the permanent equipment: `{vest: [{item, n}], aran: [...]}`. Item names are unique in a bag. A receiver from before version 17 does not send it. `others` holds the kits with no drugs: `{key: {label, n}}`. A receiver from before version 14 does not send it. The version changes whenever the lists do. A reply without one is ignored for updates.
- Admin: `{code, adminCode, action, by, ...}` returns `{ok, error?, ...}`.
  - `adminLogin` returns the same as `config`.
  - `adminRows` takes `kit`, `no` and returns `rows`: `{sub, drug, tak, count, batch, exp (MM/YYYY), loc, status, total?}`, one for each batch. `total` is there when the drug has several.
  - `adminCorrect` takes `id`, `kit`, `no`, `sub`, `drug`, `count`, `batch`, `exp` (`YYYY-MM`), `loc`, `reason` and `seen` (the values on the admin's screen), and returns `rows`.
  - `adminConfig` takes `id`, `version`, `config`, `reason` and returns the new lists, and `summary: true` when `סיכום סמים` could not be rebuilt.
- Handover: `lastCounts` takes `kits: [{kit, no}]` and returns `kits: [{kit, no, rows: [{sub, drug, count, lots: [{count, batch, exp}]}]}]`, with every batch in `lots`, also a single one, and `exp` as `YYYY-MM` or empty. Lines never counted are left out. It also fills in the next count, see section 4. A receiver from before version 16 sends no `lots`, and then the phone uses its own memory. `bags` takes `kits: [{kit, no, part, since}]`, `since` in milliseconds and `part` `drugs` or `bag`, and returns `moved: [{kit, no, part, to}]`. Without `part` it is about the drugs. `photo` takes `id`, `ho` and `data` (JPEG data URL) and returns `{ok, received: [id], unknown?}`; `unknown` means its handover has not arrived. Photos are sent one by one, after the reports.
- Who holds a number. A held part is `{kit, no, part}`, with `part` `drugs` or `bag`. `phone` is the phone's random id, `loc` the main place, `unit` this person's platoon (missing when there is none, and then the receiver keeps the one it has), `role` this person's role, by which the receiver knows event managers and ends a permission, and `act` when the activation that the phone knows started.
  - `hold` takes `by`, `phone`, `loc`, `unit?`, `role`, `act`, `kits` (what to take), `free` (what is given up), `auto?` (the name of a kit that needs a number) and `me?` (the same name on another phone is this person). It takes all or nothing. Returns `{ok, held, no?}` with the number chosen for `auto`, or `{ok, taken: [{kit, no, part, by, same}]}`, where `same` means that the holder has the same name. Asking again changes nothing, and `auto` returns the number this phone already has, unless it is in `free`.
  - `holdCheck` can come with no kits, only to say this person's role and platoon. It takes the same `by`, `phone`, `loc`, `unit?`, `role`, `act` and `free`, and `kits` with `since` in milliseconds. It registers what nobody else holds and returns `{ok, lost: [{kit, no, part, to}], view?}`. `to` is empty when the lead released it. `view` is the platoon whose state this person was let in to see, and is missing when there is none.
  - In `free`, 0 as the number means any other number of that kit that this phone has. The phone sends it when a reply with a chosen number was lost.
  - Both return `{ok, again: true}` and change nothing when a newer activation started.
  - `holders` takes `kit` and returns `{ok, holders: [{no, by}]}`.
  - With the lead's or the admin's code, `leadCount` returns `{ok, title, lists, kits: [{kit, no, holder, place, unit, by, at, loc, lines: [{sub, drug, count, std, status}]}]}`: every numbered kit that the company has. `kit` is its key in the lists. `holder`, `place` and `unit` (the platoon, or 0) are of whoever is registered for its drugs, and `by`, `at` (ISO time) and `loc` of its newest count since the activation started. Each is empty when there is none, and then `lines` is too. `amb` is there only for an exchange box that is in an ambulance: its `n`, with the ambulance's place and platoon in `place` and `unit`. `box` is there when a daily check of that ambulance said what became of it, as `state` below, and then the count is what it said. `count` is the total of all batches, or empty. `place` is the one of the last count, unless the kit was taken after it. `lists` are the `kits` of the lists, because the phone may hold older ones. `title` is the title of the summary that is sent on.
  - With the lead's or the admin's code, `leadHolders` returns `{ok, holders: [{kit, no, part, by, loc, unit, counted, problems: [{sub, drug, status, count, std}]}]}`. `counted` is an ISO time or empty. `leadRoom` returns `{ok, held: [{kit, no, by}], teams: {kit: number of teams that checked it this week}, checks: [as `company` below]}` for the storage room. `kit` is a key there, and `checks` has the newest look at the room and the newest check of each kit and number in it since the activation started. `leadFree` takes `kit`, `no`, `parts` and `from`, the holder on the screen, and returns the same list. It is refused when someone else holds the number by now.
- The company: `{code, action: "company"}` returns `{ok, company: {opened, closed, auto: [{days, at}], handover, activation: {id, at}, daily?: {key: true or false}, cars: {on, rev, id, last, list: [{n, car, type, bag, box?, boxKit?, loc}], sites?: [{loc, pair, now}], turns?: [{loc, unit, at}]}}, now}`. `cars` are the ambulances: `on` when the checks go by them, `rev` a number that grows with every change, `n` the number that stays with an ambulance, and `box` the number of its exchange box. `sites` are the platoons of each place and the one on standby, and are missing until the lead moved the company to platoons. `turns` is which platoon was on standby from when (`at`, in milliseconds), with 0 when it is not known. Only the last 40 are kept. A receiver from before version 27 sends no `cars`, and then the app shows nothing about places of ambulances. `daily` says which extras the daily check asks about, and is missing until the lead chose. `opened` and `closed` are when each was last pressed, in milliseconds. `days` are 0 to 6 from Sunday, and `at` is `HH:MM` in Israel. `now` is the receiver's time, which the phone uses here when its own clock is more than a minute off. A reply without `company` comes from a receiver before version 13.
- The equipment lead: `{code, leadCode, action, by, ...}`, or with `adminCode`, returns `{ok, company, now}` or `{ok: false, error, wrongLead?}`. `leadLogin` changes nothing. `leadSet` takes any of `open` (true or false), `auto`, `handover` and `daily` (`{key: true or false}`), and changes only those. `leadActivate` takes `id`, `prev` (the activation the phone knew), `counts` (`{key: number}`), `locs` and `cars` (`{on: true, list, sites}`, or nothing when there is no ambulance yet), and returns also `config`, `version` and `summary` as `adminConfig`. Repeating an `id` is harmless. When another phone started one in the meantime it is refused. A receiver before version 14 sends no `activation`, and the app then does not offer a new one.
- The ambulances: `{code, leadCode or adminCode, action: "leadCars", by, list?}` returns `{ok, list, pairs, unclear: [{id, part, kit, copy, team, type, car, by, at, guess}]}` and changes nothing. Without `list` it returns the kept list, or one made from the checks, where `teams` says which teams reported each. `pairs` is the two platoons of each place, by its name. `unclear` are the checks that fit none of the list, and `guess` is the likeliest `n`, or 0. `leadCarsSet` takes `id`, `rev` (of the list the phone knew) and any of `on`, `list`, `sites` (`[{loc, pair, now, since?}]`, with `since` as `YYYY-MM-DD` only the first time) and `picks` (`{report id: n}`), and returns `{ok, company, now, unclear}`. A new ambulance is sent with -1 for the first of the list, -2 for the second and so on, also in `picks`. An older `rev` is refused. Repeating an `id` changes nothing.
- Shortages: `{code, leadCode or adminCode, action: "leadLacks", by}` returns `{ok, checks: [...]}` and changes nothing: the newest weekly check of each kit since the activation started, with `id`, `by`, `at` and the fields of `weekly` in a report except `expiring` and `marks`, and `holder` for a kit that belongs to a person. Each entry of `missing`, `faults` and `exps` also has `key`, `since` (ISO time or empty), `state` (`new`, `ordered`, `ready` or `done`), `stateBy` and `stateAt` when someone chose it, and `again` (ISO time) when it was marked as completed and a later check still found it. `exps` has only dates up to about two months ahead. `leadLackSet` takes `state` and `list: [{check, key}]`, at most 300, and returns the same with `skipped`: how many were not changed, because `check` is no longer the newest or no longer has `key`. Sending the same again only changes the time.
- The state of a platoon: `{code, action, by, unit, platoonCode, ...}`. A wrong `platoonCode` returns `{ok: false, error, wrongPlatoon: true}`.
  - `platoonLogin` changes nothing and returns `{ok}`.
  - `platoonView` takes `phone`, and `platoonCode` only from a commander. It returns `{ok, company, clock, unit, loc, now, lists, holders, kits, loose, daily, weekly, exps, own}`, or `{ok, ended: true}` to a phone without a code that is not let in. `company` is as in that request, and `clock` the receiver's time. `loc` is its place and `now` the platoon on standby there, or 0. `kits` and `lists` are as in `leadCount`, only of this platoon's people and the boxes (`amb`) of its ambulances, and `loose` the kits listed apart. `daily` can carry `box`. `daily`, `weekly` and `exps` are as in those requests, only of its ambulances, and `own` the checks of its people's personal kits. `loose`, `own`, the checks and their dates are empty when it is not on standby. `holders` is `[{by, event, kits: [{kit, no, part}], who?, view?}]`. `who` stands for a person who can be let in, and is not their phone's id, because that id is what lets them in. Only a commander gets `who` and `view`, and someone who is let in and has no kit any more.
  - `platoonShare` takes `who` and `on` and returns `{ok, holders}`. Sending it again changes nothing.
- The officers: `{code: "-", officerCode, action, ...}`. A wrong `officerCode` returns `{ok: false, error, wrongOfficer: true}`. An officer's code sent as `code` or `adminCode` is refused like any wrong one, with `officer: true`.
  - The lists of an added company have `book`, its key. The line's have none.
  - `officerHome` returns `{ok, me: {id, name, owner}, items: [{key, label, drugs, n}], companies: [{key, name, area, way, teams?, units?: [{n, loc}], at, by, ready?, ended?, code?, lead?, commander?, url?, line?}], signed: {company: {kit: {stock?, signed?}}}, log: [{id, at, key, company, what, kit, was, now, who, by}], book, team?}`. The line has `key: "line"`. `log` is the last 60 lines. `team` is only for the first officer. The next ones return the same.
  - `officerOpen` takes `id`, `name`, `area`, `way` (`units` or `teams`), `teams` or `units`, and adds `key`.
  - `officerSign` takes `id`, `key`, `who` and `list: [{kit, what: "stock" or "signed", was, now}]` or `[{kit, what: "signed", add}]`. `was` is the number on the screen, or null, and another one returns `stale: true`. An `id` that is in the log is not written again. `prev` are ids of tries that got no answer: when one of them is in the log, nothing is written and the reply has `written: true`. An empty list only finishes what stopped. `warn` says that the company's lists could not follow.
  - `officerEdit` takes `key` and any of `name`, `teams` and `ended`. `officerTeam` takes `do` (`add`, `renew` or `remove`), `id` and `name`, or `who`, and returns `given: {name, code}`.
  - `officerState` takes `key` and returns `{ok, key, kits, counted, people, daily, of, lists}` of today. It is asked for each company apart, because each has another sheet.
- Standards of the checks: `{code, leadCode or adminCode, action: "leadStandards", by, changes: [{check: "daily" or "weekly", kit, item, n, optional}]}`, at most 200 changes, returns `{ok, config, version}` or `{ok: false, error, wrongLead?}`. `kit` is the label of the kit or of the sealed kit, and empty for the daily check. `n` is null for no standard. One change that makes no sense refuses them all. Sending the same again changes nothing.
- Who else counted: `{code, action: "today", phone, by, kits: [{kit, no, ago?}]}`, at most 100 kits. `ago` is the milliseconds since the last change in an open count, and is missing when the phone is not counting that kit. Returns `{ok, counted: [{id, kit, no, by, at, hand?}], counting: [{kit, no, by}]}`, without the asking phone in `counting`. `hand` marks a received bag.
- The daily checks of one day: `{code, action: "daily", before?}` returns `{ok, day, checks: [...], boxes: [{n, state, exp, by, at}]}`. The day is today, or the day before with `before: true`, and `day` names it (`yyyy-MM-dd`, in Israel). A receiver from before version 40 always sends today's and no `day`, and then the app does not show them as yesterday's. `boxes` is the last thing known about the exchange box of each ambulance since the activation started, whichever day was asked for. `checks` are the newest of each team, by the time it was made: `id`, `by`, `at` and the fields of `daily` in a report. By place it is the newest of each ambulance, with its `n` in both `team` and `amb`, and unclear checks are left out. The same holds for the weekly checks and their `exps`.
- This week's weekly checks: `{code, action: "weekly"}` returns the same, the newest of each kit of each team since Sunday in Israel, with the fields of `weekly` in a report except `exps` and `marks`. With `team` in the request, that team's checks have both. Beside them it returns `exps: [{team, kit, copy, at, exps: [{item, box, exp}]}]`, the expiry dates of the newest check of each kit since the activation started. With `team` in the request, only that team's. A check from before version 21 names only what was about to expire, and is added to what was known, without the near dates it does not name. A receiver from before version 21 sends no `exps`, and then the phone knows only its own. `company` has the newest check of each part of the company's own equipment since the activation started, with its `exps`. Those are in neither `checks` nor `exps`, so that an older phone does not show them as a team's. A receiver from before version 23 sends no `company`. `mine: [{kit, no}]` in the request, with the key of each kit, returns in `mine` the newest check of each of them that was made as a person's own kit since the activation started, with its `exps`. These are in none of the other lists.
- Whose kits belong to a person: `{code, action: "vests"}` returns `{ok, held: [{kit, no, by}], checks: [...]}`: who has each kit marked `personal`, by its key, as in the storage room, and the newest check of each number as in `mine`, without `marks`. The lead's `{code, leadCode or adminCode, action: "leadPeople", by}` returns the same with `loc` in `held`.
- Reports: `{code, now, records: [...]}`, at most 40, with the phone's time in `now`, so that a handover from a phone whose clock is behind is not taken for an older one, returns `{ok, received: [ids], hands: [ids], missing: [{id, drugs}], error?}`. `hands` are the reports whose handover is in `העברות`, or whose check is in `בדיקה יומית` or `בדיקה שבועית`. `missing` names the items of a report that have no line in `סמים`. A receiver from before version 12 does not send it, and then nothing is said.

**Report**: `id`, `ts` (ISO time of the count), `by`, `role`, `kit`, `mkt`, `no`, `loc`, `rows`, and `ho` for what was received with signatures: `id` (shared by the drugs of two bags received together, and never by drugs and a bag), `from`, `signFrom` and `signTo` (PNG data URLs), `gapReason`, `photos` (ids). Both kinds of receiving carry `phone`, the phone's random id, and `unit`, the platoon, when there is one, so that the number is registered on it. What was only marked as received has `took: true` and no rows, and is marked as sent only when its id is in `hands` too. A bag with its permanent equipment has `part: "bag"` and no rows, and when signed also `gear: [{item, ok, why?}]`. Without `part`, `ho` and `took` are about the drugs. A daily check has `part: "daily"`, no rows, the team in `no`, and `daily: {team, type, car, amb?, of, missing: [{item, n, std, why}], faults: [{item, text}], also: [item], counted?: [{item, n}], box?: {state, exp, kit?}, note}`. `box` is about the box of the ambulance, and `kit` is the key of its kit when it is not the exchange box: `state` is `yes` (there and closed), `given`, `no` (opened or damaged) or `gone`, and `exp` is empty unless it is `yes`. `of` includes it. `counted` is how many there are of each item with `more`. The sheet shows it in `ציוד נוסף`, unless it is already in `מה חסר`. `of` is how many items had to be there, and `also` the optional ones that were. It is marked as sent only when its id is in `hands` too, so with an older receiver it waits on the phone. A weekly check has `part: "weekly"`, no rows, the team in `no`, and `weekly: {team, type, car, amb?, kit, copy, of, missing: [{item, box, n, std, why, gear}], faults: [{item, text}], expiring: [{item, box, exp}], exps: [{item, box, exp}], note}`. `kit` is its key, `copy` which one of it when an ambulance has several, `box` the sealed kit an item belongs to or empty, `gear` true for permanent equipment, and `exp` is `YYYY-MM`. A look at the storage room also has `here: [{kit, no} or {kit, n}]`, what is there by the kit's key, and `held: [{item, n, who}]`, what the lead said is with someone. A check of a kit that belongs to a person has `person: true`, team 0, the kit's number in `copy`, and `whose`, the name of its owner. `marks` is every answer of a check of the בדיקות tab as the phone keeps it, by step and then by item, and is left out by the receiver above 25,000 characters. A correction has `fixes: {id, by, at}` of the check that it corrects, and the note in `בדיקה שבועית` says so. By place it goes under the ambulance of the first check, and the lead is asked only about that one. `exps` has every expiry date of the check, with an empty `exp` when none is written on the item, and `expiring` those that passed or are within a month. Phones from before version 21 send no `exps`. `of` counts the required items of every step. It is marked as sent in the same way.
**Row**: `sub`, `drug`, `tak` (standard), `count`, `batch`, `exp` (`YYYY-MM`), `status`, `reason`, `seal` on a `kitDrug` line, and `lots` when there are several batches: `[{count, batch, exp}]`, at least two. `count` is then their total, `batch` all their numbers and `exp` the earliest expiry, so a receiver from before version 11 still records the right total.

**What the receiver does**
- It refuses a wrong code and stores nothing. The phone knows this by the exact text of the error, so the text cannot change on one side only.
- It takes a lock, so two phones cannot write at once.
- It logs each id once. An id it already has is returned as received and not written again, so a lost reply is safe to resend.
- It finds the line in `סמים` by kit, number, sub-kit and item, ignoring differences in quote marks and spaces.
- It updates place, name, count, batch, expiry, status and notes on that line. An item with no line is still logged, marked `לא נמצאה`, and named in the reply.
- A drug with several batches gets a line in `סמים` for each, with the same kit, place and person. Only the first has the standard and the gap, which is the standard minus all batches. The others leave them empty, so the sums in `סיכום סמים` stay right. A shortage or a surplus is marked on the first line, and a past expiry on the batch it belongs to.
- When the next count has fewer batches, the extra lines are removed, and text typed by hand in their notes moves to the first line. A batch keeps the line that already has its number and expiry, or else its number. Lines that have a standard of their own are never removed.
- New lines are added so that they fall inside the fixed range of the formulas in `סיכום סמים`, also for the first and last lines of that range.
- `ספירות` has a line for each batch, with the standard only on the first. A line that a later report of the same request removed is marked `הוסרה`.
- Going back to a receiver from before version 11 needs the extra lines to be merged by hand first. It would update only the last one, and the total would be wrong.
- When the batches do not add up to `count`, the report is logged and marked, and does not change `סמים`.
- A count made before the one `סמים` already holds for that line is logged and marked in `סוג`, and does not change `סמים`, except the name of an אר״ן bag's holder, as described below. This relies on the phones' clocks. A time in the future is replaced with the time of arrival.
- An empty batch keeps the one in `סמים` while the expiry is the same. With another expiry, or when the drug had several batches, the batch is emptied, and the note says "אצווה לא דווחה".
- Its part of the note starts with "אפליקציה:". Only that part is replaced, so text typed by hand stays.
- A report without a name, possible only from an older version, writes "לא צוין שם".
- If the sheet refuses a cell, for example a place missing from its dropdown, only that cell stays as it was. It is named in the note and in `סוג`, and all the reports are confirmed. If the sheet accepts nothing, nothing is confirmed and the phone tries again.
- A quantity that is not a whole number from 0 up, possible only from an older version, is logged and marked, and does not change `סמים`.

**Who is responsible for an אר״ן bag**
- Only the senior medic (a doctor or a paramedic) who has its drugs. So a count of it by the equipment lead or the admin updates the numbers and leaves the name in `סמים`. The note says "נספר ע״י" and who counted, and `ספירות` has the count as usual.
- This is so in the storage room too, because the lead's count starts on that place even when a medic has the bag. A medic who returned a bag stays named until another medic counts or receives it. If no medic counted or received it yet, the name stays empty.
- When the holder's own count arrives after a newer one by the lead or the admin, the newer numbers stay and the holder's name is written.
- This is only for the אר״ן bag. For other kits, whoever counted last is written.
- The app sends the role `admin` for a count made in admin mode, unless it is a bag this medic carries. Before version 15 it sent the role from settings, so an admin set up as a senior medic was written as the holder.

**What the receiver does with a handover**
- It handles the report as any other, and marks it `קבלת תיק` in `סוג`. `סמים` then shows the receiver as responsible.
- These are for the drugs. A bag is described below.
- It adds one line per bag to `העברות`: both names and signatures, what was received, the differences from `סמים` before it, the reason, and who was responsible before. A difference is marked in red, and `לא הושווה` means there was nothing to compare with. A resend adds nothing.
- A handover that cannot be written is not confirmed, and does not hold up the reports sent with it.
- If the sheet refuses the picture of a signature, its data is kept as text in the cell.
- A photo goes to a folder of its own for each handover, and the line gets a link and the number that arrived.
- `setupHandover()` must run, and Drive access be approved, before a version with this is published. Without it the script cannot answer any phone. The receiver goes live before the app: with an older receiver, handovers wait on the phone.

**What the receiver does with a bag and its permanent equipment**
- It adds a line to `העברות` with `תיק וציוד קבוע` in `מה עבר`, how many items were found, what is missing, in red, and the reasons. A marked one has `על הדף` in place of the signatures. Nothing changes in `סמים` or `ספירות`.
- It writes the new holder in `ציוד קבוע`, and what is missing when it was signed in the app. When a newer handover of that bag or a new activation is already there, only `העברות` gets a line.
- A resend adds nothing, and does not undo what people wrote in `ציוד קבוע` since.
- `ציוד קבוע` learns only from handovers. A holder chosen in settings is not sent, so a bag has no name there until its first handover.
- The list of equipment is in the script, `GEAR`. Changing it needs a new version of the script, and phones get it as they get new lists.
- An `העברות` tab from before version 17 gets the new column by itself, and its old lines count for both parts. `setupHandover()` must run again before this version is published.
- The receiver goes live before the app. One from before version 17 does not know the two parts: it sends no list, and then the app does not let a bag be signed for or marked. Going back to it needs the column `מה עבר` deleted first.

**What the receiver does with drugs that were only marked**
- It adds one line to `העברות`, with `על הדף` in place of the signatures. A resend adds nothing. Nothing is added to `ספירות`.
- The receiver's name goes to the lines of that kit in `סמים` that were not counted after the mark. A correction by the admin is not a count here. A check of an אר״ן bag by the lead or the admin is not one either. When a newer count or handover exists, the giver is left empty, because `סמים` no longer names that person. The same goes for who was responsible before a full handover.
- A count made before the mark that arrives after it updates the numbers, and the name stays the receiver's.

**What the receiver does for the equipment lead**
- The lead's code is created by `setupLead()` and kept in the script's properties, as are the lead's choices. The admin code works too. `resetLeadCode()` replaces the code, and a phone with the old one is asked for the new one at its next change.
- Until the lead opens counting it is closed. So `setupLead()` must run, and the lead must have the code, before a receiver and an app with this go live. Otherwise only the admin can open counting.
- It answers `company` without waiting for reports being written.

**What the receiver does with a check of an ambulance**
- It adds one line to `בדיקה יומית` or `בדיקה שבועית`, and creates the tab when it is missing. It changes nothing in `סמים`, `ספירות`, `ציוד קבוע` or `העברות`.
- Once the company goes by platoons, the last column `לבנה` has the ambulance's name when the check was made, such as 1A. It is empty when that is not known, as on the day of a replacement from before the move. Neither a replacement nor a move of the ambulance changes it. The check is returned with `unit`, that platoon. The tabs `אמבולנסים` and `מי מחזיק מה` have a last column `לבנה` too. `אמבולנסים` also has the number of the exchange box, after the one of the bags.
- What a daily check says about the exchange box is in its row: in `ציוד נוסף` when it is closed, with the expiry, in `מה חסר` when it was given or not found, and in `מה לא תקין` when it was opened. The same report adds the lines of that box to `ספירות` and `סמים`, as a drug count would.
- Every check stays. A resend adds nothing.
- A check that cannot be written is not confirmed, waits on the phone, and does not hold up the reports sent with it.
- The lists are in the script, `DAILY` and `WEEKLY`. Changing them needs a new version of the script, and phones get them as they get new lists.
- The standards are the exception. A change from the app is written to `תקני בדיקות`, with who and when, and to `יומן שינויים`, with what it was before. A row there that makes no sense, for example after an edit by hand, is ignored and the standard of the script is used. So is a row whose item no longer exists.
- The receiver goes live before the app. With one that sends no `pairs`, the app does not start the move to platoons. No setup function has to run.

**What the receiver does when asked who else counted**
- It reads today's reports from `ספירות`. It writes nothing to the sheet.
- Who is counting now is kept only in the script's cache, for 30 minutes.
- It answers without waiting for reports being written. It takes the lock, for a moment, only to note a count that started, continued or ended. If it cannot get it within 5 seconds, it answers anyway and notes the count at the phone's next request.

**What the receiver does with admin actions**
- A correction adds a line to `ספירות`, marked `תיקון מנהל`, with the old values in `לפני התיקון`. The original line is never changed. It then updates `סמים`, leaving the name of the person responsible.
- With several batches, a correction changes the one the admin chose, found by the values on the admin's screen. A new quantity also updates the status of the first line, by the total, unless it is `בבדיקה`. A new place moves all batches of the drug, because the place belongs to the drug in that kit. A correction cannot add or remove a batch.
- It refuses a correction if the line changed since the admin loaded it. Repeating one that went through is harmless, but the same id with other values is refused.
- A correction counts as the newest count of its line, so an older report arriving after it does not change `סמים`.
- A list change updates standards in `סמים` and adds lines for new kits and drugs, placed inside the existing block so the formulas in `סיכום סמים` include them.
- After every list change it rebuilds `סיכום סמים` from the lists, with formulas over `סמים`: for each kit and drug the standard and the count, and for each drug the standard and the count in each place, in any other place and what was not counted yet. The formulas need exact names, so names in `סמים` that differ only in quote marks or spaces are corrected to those in the lists. Text people typed in it is kept.
- It refuses to remove a kit or drug while `סמים` still shows a quantity for it. A removed line stays, with standard 0.
- The storage room was called `מחסן` before version 14. The receiver writes the new name also when an older phone sends the old one, and the app knows both, because a phone can still hold the old lists. The receiver sends this place first, because version 13 and earlier look for the old name and otherwise start from the first place in the list.
- A removed place is still accepted in reports, so a phone that was offline is not blocked.

**What the receiver does with a new activation**
- It copies `סמים`, `סיכום סמים`, `ציוד קבוע` and `מי מחזיק מה` to tabs named by the date, for example `סמים עד 31.12.2030`, and only then empties the counts in `סמים` and the holders in `ציוד קבוע` and `מי מחזיק מה`. The copied summary has numbers and no formulas. `ספירות` and `העברות` stay as they are.
- It gives every numbered kit its lines, removes the lines of kits the company no longer has, and saves the lists. A line of a kit that is in no list was added by hand, so it stays, without its count.
- A start that stopped halfway is finished by the next request from any phone, before that request is handled and without copying again. Until then reports are not confirmed and wait on the phones, so no count made since the start is emptied.
- Text typed in `סיכום סמים` stays, except the number of kits, which belongs to the last activation.
- A report counted before the start is logged, marked `נספר בהפעלה הקודמת`, and does not change `סמים`. A handover or a mark from before it is recorded in `העברות` without a comparison.
- `setupActivation()` must run right before a version with this is published. The script of version 13 does not accept the new lists, so new entries and admin actions fail in between, and going back to it needs the storage room renamed to `מחסן` and the rows of kits with no drugs removed from the list tabs. It keeps a copy of `סיכום סמים` in the tab `סיכום סמים לפני גרסה 14`, renames the storage room, extends the lists and rebuilds `סיכום סמים`. It is safe to run again, and starts no activation.

**What the user sees**: "הגיע לגיליון ✓" only after the receiver confirms. Otherwise the report is shown as waiting on the phone, and the tab shows how many are waiting. The שליחה screen updates by itself after every send. An item with no line in `סמים` is named under the confirmation after a count, and beside the report under "נשלחו לאחרונה".

## 8. Opening with no reception, and updates

- `sw.js` stores the app's files on the first visit. It asks the network first. If a file has not arrived in full within 4 seconds, it uses the stored copy. A download that stops halfway does not replace the stored copy. With no stored copy it waits for the network.
- It never touches the requests that send reports, or films of the guides (`films/`).
- On each release, a change to an app file raises both `VER` in `index.html` and `CACHE` in `sw.js`. The settings screen shows the version, which is how users confirm an update.

## 9. Known gaps

None is fixed here, because each changes what soldiers see or how the receiver behaves, and needs the owner's decision. The most serious come first.

**Can show a wrong number**

1. **A phone whose clock is wrong can lose its place in the order.** If it runs behind, its count can look older than one already in `סמים` and not update it. If it runs ahead, an old count sent late can replace a newer one. `ספירות` has both.

**Can mislead**

2. **Kit changes reach a phone only when the app is opened with reception.** Until then it counts against the old standards. The log shows which standard was used.
3. **Two open copies still do not share unfinished counts or checks, or the last batch, expiry and place of each kit, or the expiries of the weekly check.** The last copy to save wins, so an unfinished count in one can disappear, also when the other changes the number it is about, or one already reported can be offered again. A kit being counted in one can also stop showing to others as "counting now" for up to a minute. Saved reports are not affected. A copy still running version 6 can also erase reports, until it is closed.
4. **The same person can look like someone else.** An iPhone's Safari and the installed app do not share storage, so someone who counts in both sees a notice with their own name. The same happens after the app is deleted and installed again.
5. **A retry can be logged twice when the app is open twice.** This needs a save reported as failed that was in fact stored late, and another copy that saves before the retry.
6. **A handover identifies people only by typed names.** The signatures are not checked against anything.
7. **Until a handover made with no reception is sent, `סמים` and the giver's phone still show the giver.**
8. **A handover that arrives after a newer count of the same bag** is recorded in `העברות` without a comparison, and does not change `סמים`. For an אר״ן bag that only the lead or the admin counted since, the receiver's name is still written.
9. **A phone with no reception does not know that an activation started.** It can count a kit by its old number. A count sent after the start goes into the new activation, also when it was filled in before it.
10. **Clearing a wrong batch does not remove it.** The receiver takes an empty batch with the same expiry as "not reported" and keeps the old one, and the next count is filled in with it again. Typing the right number replaces it, and a correction by the admin can empty it.

11. **Someone who receives a second kit of the same type stays registered on the first one** until another person receives it or the lead releases it. It may really still be with them.
12. **With the full handover off, "קיבלתי" moves a number without the giver confirming it.** The giver's phone says so, and people sign on paper.

13. **A place has one platoon on standby at a time.** Two that stand in one place together cannot be listed.
14. **Only the admin can add a place in the middle of an activation**, so an ambulance that went to a new place cannot be moved there before that.
15. **During the first minutes after a replacement, checks can carry the wrong platoon.** The receiver goes by when the lead pressed the button, not by when people changed over.
16. **An activation started from a phone with version 26 goes by teams**, because that version cannot send the ambulances. The lead can move to platoons afterwards. One started from versions 27 to 35 has ambulances with no platoons.
17. **Unclear checks are not counted in the storage room.** Until the lead chooses their ambulance, a kit without a number that they name is among those that nobody is known to have.
18. **A phone that already has the expiries of a check keeps them** when someone gives the check to another ambulance by hand in the sheet.
19. **A count that is opened again on another day seems to start over in the summary**, until the lead chooses the first day in "נספר מיום". A plan that was just saved also counts as if it had opened on its last day.
20. **After the lead changes the number of a box, `סמים` and `סיכום סמים` keep the old number's quantity** until the next daily check and the next count of the storage room. The summary in הפלוגה is right at once.
21. **A count of the storage room with no reception can use a number that was given elsewhere since the phone last heard from the sheet**, to a person or by another lead. Then only the newer count of that number stays in `סמים`. Until the person counts, they are shown as not counted, and one kit is missing from the storage room and has to be counted again. With reception the phone asks before it saves.
22. **Some screens of the lead still show numbers**: "לפי מספר" in "מי מחזיק מה", the page that sums up the count, and the check of the storage room.
23. **A phone that is set up with one company has no button for moving to another.** Its soldier needs the app's data cleared, after everything was sent.
24. **The codes of an added company cannot be replaced in the app.** That needs the script's properties, by hand.

## 10. Planned, not built

Requested or proposed for the system, and absent from version 32. Each needs its own agreed spec before work starts.

- **More kits in the weekly check**, as their lists arrive.
- **Controlled-drug log**: beyond the bag handovers of section 4, each receipt, use, transfer, breakage and expiry as its own entry, ideally confirmed by two people, with the balance calculated from the entries. The official forms remain the formal record.
- **Blood products**: off until needed.

An early prototype had versions of some of these. It is not in this repository.

**Open question**: early on, role codes were proposed instead of names. Version 20 sends the typed name.

## 11. Checking a change

`npm test` runs the app in Chromium at iPhone size against an invented set of kits and a stand-in receiver. It cannot reach the real sheet. It is not Safari, and it does not run the real `Code.js`.

Any change to saving or sending also needs these steps on a real iPhone (Safari, installed) and a real Android phone (Chrome, installed), with a test name and a kit agreed with the owner, and the test lines cleared from the sheet afterwards:

1. With reception, close the app fully and open it from the icon. Check the version at the bottom of הגדרות.
2. Turn on airplane mode and make sure Wi-Fi is off.
3. Fill in a count with one shortage and a typed reason, and press שליחת ספירה. Expect "נשמר ✓" and "שמור בטלפון".
4. Close the app fully and open it from the icon, still in airplane mode. Expect it to open, with one report waiting under שליחה.
5. Start another count, change one quantity, close the app fully and open it. Expect the count to be restored.
6. Turn airplane mode off with the app open. Within a minute the number on the שליחה tab should clear. Tap שליחה again and expect the report under "נשלחו לאחרונה".
7. In the sheet, check that `ספירות` has the report once and that the right line in `סמים` changed.
8. Repeat steps 2 to 4, but turn reception back on while the app is closed, then open it. Expect the report to be sent.
9. Open the app twice on the same phone, both on the new version. On Android use the icon and a Chrome tab. On iPhone use two Safari tabs, because the installed app and Safari do not share storage. In airplane mode, save a report in the second copy and close it, then save one in the first. Close the first and open it again. Expect 2 reports waiting under שליחה, and both in the sheet once reception returns.
10. In airplane mode, count a kit on one phone. Then count the same kit with other numbers on a second phone with reception. Turn reception back on for the first phone and open the app. Expect both counts in `ספירות`, the first marked in `סוג`, and the second one's numbers in `סמים`.
11. As the equipment lead, open a kit with several packs, mark one pack as not intact, and enter what is left in it. Expect the total in `סמים` to include it.
12. As a senior medic with no bag, press "קבלה ממט״ב אחר" and "סמים", pick a bag, take a photo with the camera and count. Expect the camera to open, and the app to return to the same screen afterwards with the photo shown.
13. Sign for both with a finger. Expect the page not to scroll while signing. Save, and in the sheet expect one line in `העברות` with two visible signatures and a link that opens the photo.
14. Repeat steps 12 and 13 in airplane mode, close the app before turning reception back on, then open it. Expect the handover and the photo to arrive once.
15. On a second phone set up with the same bag, open the app after the handover arrived. Expect the bag to disappear with a message, and "לא בכוננות".
16. With reception on two phones with different names, change one field of the same kit on the first. Open the kit on the second and expect "סופר/ת את הערכה הזאת עכשיו". Report it from the first, and within a minute expect "כבר ספר/ה" on the second. Report it from the second too, and within a minute expect "אחריך" at the top of the first.
17. In airplane mode, press "+ אצווה" on one drug and enter two batches with different expiries. Close the app and open it, and expect both batches. Send, and turn reception back on. In `סמים` expect a line for each batch, the standard and the gap only on the first, the gap equal to the standard minus both, and the right total in `סיכום סמים`. Do this also for the first and the last drug in the tab.
18. Count the same drug again with one batch. Expect the second line in `סמים` to be gone, and the gap and `סיכום סמים` still right.
19. On a real phone with weak reception, or with a hotspot whose internet is cut while Wi-Fi stays connected, save a report. Expect "שמור בטלפון" within about a minute, not an endless "שולח לגיליון…". Restore the internet and press "שלח עכשיו". Expect the report to arrive once.
20. In the same state, close the app and open it. Expect it to open within about 5 seconds.
21. As the equipment lead, in airplane mode, report more than 40 kits together. Turn reception back on, and expect the number on the שליחה tab to reach zero without pressing anything, and each kit once in `ספירות`.
22. Only on a test copy of the sheet: save a report in airplane mode, change `ACCESS_CODE` in the script's properties, and turn reception on. Expect the yellow note. Press "הזנת קוד", enter a wrong code and then the new one. Expect the settings to stay and the report to arrive once.
23. Only on a test copy of the sheet: change the name of one drug in `סמים`, and count that kit. Expect "הגיע לגיליון ✓" and under it a yellow note that names the drug. Then restore the name, count again and expect no note.
24. As the equipment lead, enter the lead's code in הגדרות and open הפלוגה. On a second phone set up as a medic, expect "ספירת הסמים עוד לא נפתחה". Press "פתיחת ספירת הסמים לפלוגה" on the first, and within a minute expect the count on the second.
25. Close counting. Put the second phone in airplane mode, open the app and expect "אין קליטה". Press "אמרו לי שנפתחה, להתחיל", count and send. Turn reception on and expect the report in the sheet, although counting is closed.
26. Set an automatic opening for today, a few minutes ahead. Open the app on the second phone with reception, then put it in airplane mode. Expect the count to appear within a minute of that hour.
27. With "קבלת תיק באפליקציה" off, press "קבלה ממט״ב אחר" on a senior medic's phone and pick the bag of another one, with both ticks. In the sheet expect two lines in `העברות`, the new name in `סמים` and in `ציוד קבוע`, and the same quantities. On the other medic's phone expect the bag to disappear, with a note that names who took it.
28. On a phone that has version 6 with one report waiting and a count half filled in, move to this version. Expect the count to be restored and the report to be sent.
29. On a copy of the sheet, as the lead, press "התחלת הפעלה חדשה" in הפלוגה, change one number and one place, and enter the code. Expect two new dated tabs with the old counts, an empty `סמים` with a line for every kit, and counting closed.
30. On a medic's phone that was set up before, with one report waiting in airplane mode, turn reception on. Expect the report in `ספירות` marked `נספר בהפעלה הקודמת`, no change in `סמים`, and the app asking to choose the kit again.
31. Open the count of a closed box, press each of the three answers, and send "נמסר לצוות אחר". Expect 0 and `חסר` in `סמים`.
32. Count an אר״ן bag on a senior medic's phone, then count the same bag on the equipment lead's phone with another quantity. In `סמים` expect the new quantity, the medic's name, and a note with "נספר ע״י" and the lead's name. Repeat the lead's count in airplane mode, turn it off, and expect the same.
33. Count a kit with a batch and an expiry on one phone, and wait for "הגיע לגיליון ✓". On a second phone set up with the same kit, open the app with reception. Expect the same batch and expiry, empty quantities, and a line that says they came from the last count. Close it, turn on airplane mode and open it. Expect the same.
34. On the second phone change the expiry of one drug and send. Open the first phone with reception, and expect the new expiry there.
35. As a senior medic, press "קבלה ממט״ב אחר" and "גם סמים וגם תיק" in airplane mode. Sign for the drugs, mark one item of the bag as missing, and close the app. Open it, press "המשך הקבלה", and expect the bag with that mark and the giver's name. Sign, and turn reception on. In `העברות` expect two lines, each with its own two signatures. In `ציוד קבוע` expect the receiver's name and the missing item.
36. On a third phone, receive only the bag. On the second phone expect a message that it left, the drugs still there, and the count still asked for. On the third expect no count.
37. On a phone that has version 16 with a bag, move to this version. Expect both parts in "מה עליי".
38. In airplane mode, open the daily check on היום, choose BLS, a team and a vehicle number. Press "יש הכול בשאר הציוד", answer the questions, and close the app fully. Open it and expect the same marks. Mark one item as missing, finish and send. Expect "שמור בטלפון", and one line in `בדיקה יומית` once reception returns.
39. On the equipment lead's phone open הפלוגה. Expect the team in red, and "מה צריך להשלים" closed, with a number. Tap it, and expect the missing item. Tap the team, and expect who checked, when, the missing item and the note. Tap "אתמול", and expect the checks of the day before, with its date. Turn on the switch under "ציוד שאין תמיד", and on another phone expect that item in a new check of an ALS ambulance. Turn it off again.
40. On a phone that has version 17 with one report waiting and a count half filled in, move to this version. Expect the count to be restored, the report to be sent, and the checks to appear on היום.
41. In airplane mode, open the weekly check on היום and choose an ALS ambulance. Open a kit with sealed kits, mark one of them "פתוחה", and expect a step with its items. Close the app fully, open it, and expect the same step and marks. Finish with one quantity below the standard and one item about to expire, and write an expiry or "לא כתוב" for the others. Send. Expect "שמור בטלפון". Turn reception on, and expect one line in `בדיקה שבועית`.
42. On a second phone choose the same team in the weekly check. Expect that kit as checked, with the number of things to complete. A kit with nothing to complete shows the hour and the name instead. Check another kit, and expect both on the first phone after opening the tab again.
43. On the equipment lead's phone open הפלוגה. Expect the kit in red in the table. Tap the team, and expect the item under its kit. Open the tab חוסרים, and expect the item there with today's date. Tap its state and choose "הוזמן". Expect one line in `טיפול בחוסרים`. In airplane mode choose another state, and expect a message and no change. Check that kit again with the item in place, and expect the line to leave the list. Press "שינוי כמויות תקן", raise one standard, and save. Expect a line in `תקני בדיקות` and in `יומן שינויים`. On another phone open the app with reception, and expect the new standard in the check. Change it back.
44. Check the same kit of the same team again, once on the phone that checked it and once on another. Expect every expiry filled in and every quantity empty. Repeat in airplane mode on the first phone, after closing the app fully. Change one expiry, send, and expect the new date on the other phone.
45. As the equipment lead open הפלוגה and start the full count of the company's equipment. Mark a few items, go back, close the app fully, and open it in airplane mode. Expect "המשך", and the same marks. Finish and send. Turn reception on, and expect one line in `בדיקה שבועית` with no team, and the next date on the card. Then press "לבדיקה" or "✓ נבדק" beside the boxes, and expect one screen.
46. With reception, set up a phone as a medic and choose "ערכה בלי מספר". Expect a big number. Set up a second phone the same way, with another name, and expect another number. In `מי מחזיק מה` expect a line for each.
47. As a senior medic on the first phone choose a team and save. On the second phone, as a senior medic with another name, choose the same team. Expect a red message with the first name, and nothing saved. Turn on airplane mode, choose a free team, and expect "אין קליטה".
48. On the second phone, as a medic, press "קבלת ערכה מחובש/ת אחר/ת" and choose the name of a medic on a third phone. Finish, once with "קבלת תיק באפליקציה" on and once with it off. Expect the new name in `מי מחזיק מה`, and on the third phone a message that the kit left.
49. As the equipment lead open "מי מחזיק מה" in הפלוגה. Look for a name, change to "לפי מיקום", and in "לפי מספר" release a number. Open the app on its holder's phone, and expect a message to choose again.
50. On a phone that has version 24 with a kit, one report waiting and a count half filled in, move to this version. Expect the count to be restored, the report to be sent, and the kit to stay. After the count is sent, expect its line in `מי מחזיק מה` the next time the app opens.
51. As the equipment lead open הפלוגה with reception, turn on airplane mode, and under "מחסן פלוגתי" press "לבדיקה". Mark one number as "לא כאן", go back, close the app fully and open it. Expect "המשך" and the same marks. Choose "לא יודעים", finish and send. Turn reception on, and expect one line in `בדיקה שבועית` with the number under what is missing, and it on the card.
52. Press "לערכות" and check the contents of one kit. Expect it as checked in the list, one line in `בדיקה שבועית` with an empty team, and nothing new in the table of the teams. On another phone register that number, open הפלוגה again on the first, and expect the kit to leave the list.
53. In airplane mode open the daily check of a team up to an item that says "צריך לפחות". Write a number above the least, close the app fully and open it. Expect the number to be there. Finish and send, turn reception on, and expect one line in `בדיקה יומית` with the number in `ציוד נוסף`.
54. As a medic with a number, open בדיקות and שבועית in airplane mode, and start the check under "הציוד האישי שלי" without choosing an ambulance. Close the app fully, open it, and expect the same marks. Finish and send, turn reception on, and expect one line in `בדיקה שבועית` with no team and the kit's number.
55. On another phone press "לבדוק ווסט של מישהו אחר", choose a name and send the check. Expect "שייך ל" and that name in the note of its line. As the equipment lead open הפלוגה, and expect the owner under "ווסטים השבוע" with who checked.
56. Send the check of a kit, and press "✓ נבדק" beside it. Expect its summary. Turn on airplane mode, press "תיקון הבדיקה", change one quantity, close the app fully and open it. Expect the correction with the change. Finish, and expect the old and the new quantity under "מה השתנה". Send, turn reception on, and expect both lines in `בדיקה שבועית`, the second with "תיקון של הבדיקה של" in its note.
57. On another phone, as someone else, choose the same team and press "✓ נבדק" beside that kit. Expect the corrected quantity, and that it can be corrected again.
58. On a test copy of the sheet, send the weekly check of one kit by teams, and a second one with the same team and another vehicle number. As the lead, press "מעבר ללבנות" in הפלוגה and tap the platoon on standby in each place. Expect the ambulances filled in, then the second check, and after the last step both checks under their ambulances, with names such as 2A. In the sheet expect the tab `אמבולנסים`, two new last columns in `בדיקה שבועית`, and nothing else changed there.
59. On a medic's phone that had chosen a team, open the app. Expect the note about choosing an ambulance. Choose one in airplane mode, check a kit, close the app, open it and turn reception on. Expect the check to arrive once, with the ambulance's place in `מיקום`.
60. As the lead, press "שינוי לבנה, רכב או מספר תיק" and move that ambulance to another place with room for it. Open the medic's phone and expect "גם את/ה עברת?". Press "כן, לעדכן גם אותי", and expect the new place in הגדרות and the kit still marked as checked.
61. On a phone that still has version 26, check the same ambulance by its old team, type and vehicle number. Expect it under the same ambulance in הפלוגה.
62. On a medic's phone with a kit, open ספירה after the move. Expect "באיזו לבנה את/ה?", choose the platoon, and expect it beside the name in the last column of `מי מחזיק מה`. As the lead, press "החלפה ל-" for that place. Expect the medic's name on the screen, and confirm. On the medic's phone expect the note that the platoon was replaced. Turn on airplane mode, press "מסרתי את הערכה", close the app fully and open it, and expect no kit. Turn reception on, and expect the number free in "מי מחזיק מה", and the last count unchanged in `סמים`.
63. As the equipment lead, open הפלוגה after a few kits were counted. Expect the right number of counted kits, and the right names under each of the three views. Press "דף מסכם להורדה ולשליחה" and then "שליחה", and send the page to yourself. Expect a PDF of one page that opens, with readable Hebrew. Go back, press "הורדה", and expect the file to be saved or shown with a way back to the app. Then press "רענון": expect "מרענן…" at once, and "הסיכום מעודכן" within a few seconds.
64. On a test copy of the sheet, as the lead, open "שינוי לבנה, רכב או מספר תיק" after the move. Expect a box number beside each bag number. On a medic's phone, in airplane mode, make the daily check of a BLS ambulance up to "ארגז תספוקת". Press "נמצא וסגור", type an expiry, close the app fully and open it, and expect both. Send, turn reception on, and expect one line in `בדיקה יומית`, the full contents of that box in `סמים` under the medic's name, and the box in "ארגזי תספוקת" in הפלוגה.
65. Check the same ambulance again. Expect the expiry filled in, with a note. Press "נפתח או ניזוק" and send. Expect a red note at the top of הפלוגה, and in `סמים` 0 and `בבדיקה`. On a senior medic's phone expect no box in הגדרות and in ספירה.
66. On a test copy of the sheet, after `setupPlatoon`, choose "מפקד/ת לבנה" in הגדרות, enter a wrong code and then the right one, and choose a platoon. Expect "הלבנה שלי" with the right people, counts and checks, and nothing to count on היום. Turn on airplane mode and press "רענון". Expect no numbers and a message about reception.
67. Still in airplane mode, open היום. Expect only the ambulances of the platoon. Do a daily check, close the app fully, open it and turn reception on. Expect one line in `בדיקה יומית`, and the ambulance as checked in "הלבנה שלי".
68. On a second phone choose "מנהל/ת אירוע", the same platoon and a kit. Count it in airplane mode, close the app, open it and turn reception on. Expect the count once in `ספירות`. On the first phone turn on that person's switch. Open the app again on the second and expect "הלבנה שלי" with no switches. Turn the switch off, press "רענון" on the second phone, and expect the message that the permission ended.
69. On a phone that has version 41 with one report waiting and a count half filled in, move to this version. Expect the count to be restored and the report to be sent.
70. On an iPhone and on an Android phone, as the equipment lead press "דף לשליחה" on the card "חוסרים ותקפים", and then "שליחה". Expect a PDF with what expired in red at the top, and the platoon and the place in each line, also for a personal vest. With many shortages expect more than one page, and no row cut in two.
71. On a phone that has version 48 with one report waiting, a drug count half filled in and a daily check under way, move to this version. Expect היום to open with "טיוטה", "בתהליך" and the waiting report, the same quantities and marks inside, and the report to be sent.
72. In airplane mode, close the app fully and open it. Expect the same letters and icons as with reception. Type one quantity, press "הכול לפי התקן", and expect that quantity unchanged and the others filled in. Press the corner button from inside a daily check, and expect היום and then the same marks when it is opened again.
73. Turn on the phone's dark mode, and on an iPhone also larger text. Expect every state, number and button to be readable on היום, in the count and in the daily check, with the main button above the bottom bar of the phone.
74. In airplane mode begin a daily check and a weekly check of one kit, close the app fully and open it. Expect a card for each on היום, and the same answers after "להמשיך בדיקה".
75. As a medic open the daily check, press "לבנה אחרת", choose an ambulance there and go on. Press "כן, עברתי". In `מי מחזיק מה` expect the same number with the new place. In הגדרות choose "לילה", close the app and open it, and expect the dark colors also when the phone is in its light mode.
76. Go from version 51 to this version on the phone of a senior medic who has a vest and a bag, with one report waiting. Expect "הווסט שלי" and "הסמים של תיק אר״ן" in the count with no number, and the report sent with the same number as before.
77. On two phones set up two medics with "יש לי ווסט". On the first press "החזרתי את הווסט למחסן" and confirm. Then on the first press "קיבלתי ווסט ממישהו" and choose the second. Expect the second phone to have nothing when it is next opened, and only the first in `מי מחזיק מה`.
78. As the lead open "ספירת המחסן" with reception. Close the app, turn on airplane mode and open it again. Count one open vest and two closed ones, close the app fully, open it and turn reception on. Expect three counts in `ספירות`, no number of a person among them, and the same quantities on the screen.
79. Press "יש כאן יותר ממה שרשום", then "הוחזרה" for someone. Expect one more that should be there, and the message on that person's phone.
80. As the lead open "שינוי לבנה, רכב או מספר תיק", press "+ אמבולנס" in one place and type a vehicle number. Expect ALS, a name that ends with C, and the other names unchanged. Save. On a medic's phone open the app twice with reception, turn on airplane mode, and do the daily check of that ambulance. Close the app fully, open it and turn reception on. Expect one line in `בדיקה יומית`, with the name that ends with C in the last column. When the lists have another kind of closed kit, expect its name in the check, and its count in `ספירות` with its own drugs.
