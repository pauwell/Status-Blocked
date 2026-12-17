# Status: Blocked — Game Design Document

**Document status:** Canonical future-reference specification  
**Document version:** 2.6
**Game version:** 0.1.0  
**Last updated:** 2026-12-17  
**Primary platform:** Desktop and laptop browsers  
**Engine:** Phaser 3 + TypeScript + Vite

> **Change-control rule:** This document is the canonical design authority for Status: Blocked. No gameplay, content, art, audio, UI, balance, save, accessibility, or scope change should be implemented unless this document is first or simultaneously updated to describe it. Record all post-release design decisions in the [Changelog](#changelog-and-update-process).

## 1. Executive summary

**Status: Blocked** is a single-player, browser-first pixel-art office-management puzzle. The player has five working days to unblock a team and launch a deliberately tiny laptop-request feature. The feature itself is simple, but the surrounding organizational systems—requirements, workflow permissions, shared documents, ownership, service desk queues, automation, and AI answers—create the real challenge.

The game combines light office exploration, task-board management, dialogue-based delegation, time progression, and configuration puzzles. It uses workplace satire rather than corporate cruelty: every joke should clarify a systems problem or expose a familiar process trap.

### One-sentence pitch

*One employee, five working days, and six tickets stand between a laptop-request portal and the latest branch of organizational reality.*

### Player promise

The player should feel like a capable but fallible delivery lead who must:

1. Investigate where work is blocked.
2. Discover the right source and current policy.
3. Give each person the access, dependencies, and ownership they need.
4. Advance time, inspect results, and make responsible tradeoffs.
5. Finish the week with a usable, tested, well-documented portal—or explain the consequences of shortcuts.

---

## 2. Goals and pillars

### 2.1 Player goal

Ship or significantly progress the **laptop portal** during a five-day campaign. The strongest ending requires every required work item in `Done`, verified documentation, and healthy final metrics.

Required work items:

| ID | Task | Owner | Core outcome |
|---|---|---|---|
| LP-1 | Define request requirements | Lead / player | Four usable request fields and current-source provenance |
| LP-2 | Build request form | Jules | Captures valid fields and handles invalid input |
| LP-3 | Implement request routing | Mina | Routes employee requests to the correct queue |
| LP-4 | Configure approval workflow | Ash | Records approval without redundant bureaucracy |
| LP-5 | QA request lifecycle | Ash | Normal and rejected/invalid paths pass |
| LP-6 | Create confirmation automation | Ash / systems | Confirms once safely; does not loop |

The campaign is complete only after the end-of-day report confirms the result. The game must not imply that implementation is complete merely because a developer's hours reach zero.

### 2.2 Design pillars

1. **Blockers are the content.** Tasks do not disappear on a timer; the player removes dependencies and process obstacles.
2. **Sources matter.** Search ranking, page freshness, ownership, audience, and access determine whether information is trustworthy.
3. **Work reflects humans and capacity.** Skills, focus, stress, workload, access, trust, and clarity affect progress.
4. **Shortcuts have consequences.** Every fast workaround is visible in process debt, quality, morale, or future maintenance risk.
5. **Time is shared.** Work, developer progress, service timers, and automation can all advance when actions consume hours.
6. **Bureaucracy is readable.** A joke can be satirical, but the underlying state and next action must remain clear.

### 2.3 Success metrics

The core campaign state tracks:

| Metric | Meaning | Good default behavior |
|---|---|---|
| Delivery | Accepted work delivered | Finish and review work items |
| Quality | Defect and evidence quality | Use current sources, test paths, avoid unsupported assumptions |
| Morale | Team and requester trust | Respond to incidents, avoid overload and premature closure |
| Process debt | Bureaucratic and maintenance risk | Prefer isolated, durable fixes over filler fields and manual handoffs |

The positive ending requires:

- LP-1 through LP-6 are `Done`.
- The routing work cites `DOC-CURRENT`.
- Quality is at least 65.
- Morale is at least 50.
- Process debt is no greater than 45.

Result variants are defined by the end-of-day report:

- **Actually Shipped:** all required work is done and all quality thresholds pass.
- **Heroic Burnout:** all work is done, but quality, morale, or process debt is unhealthy.
- **Perfect Process, No Product:** delivery work advanced but required acceptance remains incomplete.
- **Dashboard Shipped:** delivery exists, but acceptance or QA is incomplete.
- **Recovery Plan:** little or no accepted work moved.

---

## 3. Player experience

### 3.1 Core loop

```mermaid
flowchart LR
    A[Discover task or blocker] --> B[Inspect source, owner, and dependencies]
    B --> C[Choose a durable fix or visible shortcut]
    C --> D[Assign/start/review work]
    D --> E[Advance time]
    E --> F[Observe work and service clocks]
    F --> G[Update board and quest log]
    G --> A
```

### 3.2 Session structure

A normal workday lasts from **09:00 to 17:00**, represented by 480 minutes and eight hourly ticks. 15-minute changes consume work time; inspections are free. Crossing an hour advances assigned work and service request clocks.

The player may:

- Advance exactly to the next hour.
- Advance through the remaining day.
- Resume the office between actions.
- Open a day report and continue to the next of five campaign days.
- Open the in-game work portal with **P** to reach project, knowledge, service, automation and assistant systems without walking to their office terminals.
- Jirrational’s portal project board and issue views are the canonical task-board UI. The older standalone Phaser board overlay and its **B BOARD** button/hotkey are retired; open Jirrational from the portal instead.
- At 13:00 each workday, a soft lunch bell sends the three coworkers to the furnished upper-right lunch nook. They return to their desks when the campaign clock reaches 13:30. This is a visual staff routine; it does not add a player action or bypass existing hourly simulation rules.
- The whole upper-right terminal/board cluster, including its printer and shelf, is removed and replaced by a single connected lunch nook with multiple small tables and benches. Project tools remain reachable through the portal; no duplicate project terminals remain beside the nook.
- The lunch tables have small readable meal details (such as trays, cups, napkins, and salt/pepper), with a nearby waste bin. More potted greenery accents the room perimeter without narrowing the central or lunch aisles.
- Furniture collision bodies match the visible floor-contact footprint, not the full decorative silhouette. The central exit is drawn as an integrated framed door and threshold; its opening aligns with the coworker route while the player can still interact at the door.
- Interacting with the **Meet**, **Coffee** or **Recharge** areas plays a brief character animation and visual cue. These are free, cosmetic interactions and do not change campaign metrics or time.

Configuration and work-in-progress persist across days. Time is not reset to undo a player choice.

### 3.3 Exploration and navigation

The office is a 384 × 216 logical world rendered to a 1536 × 864 canvas, with 4× pixels and a 16:9 window. Movement is slow enough for the room to read as an office, fast enough for a compact puzzle not to feel tedious.

**Movement:** WASD or arrow keys  
**Interact:** E or Space  
**Desktop interaction:** cursor proximity/click  
**Pause:** Escape  
**Quest log:** Q  
**Tutorial hint:** T

Characters and props use y-sorted depth. The office has clear walkable aisles and collision bodies around desks and furniture. Hidden partitions must not block movement contrary to visual presentation.

#### Office map

```text
┌──────────────────────── THE STUDIO / BACK WALL ───────────────────────┐
│ [MINA DESK]                          [LUNCH NOOK]                      │
│ [JULES DESK]                         [TABLES + BENCHES]                │
│                                                                        │
│ [ASH DESK]                       [ROVOLUTION]                          │
│                                                                        │
│             [COLLABORATION TABLE]          [LOUNGE]  [PLANTER]         │
│ [COFFEE]                                                              │
└────────────────────────────────────────────────────────────────────────┘
```

Wayfinding should use:

- A gold objective marker at the suggested destination.
- A text label near the objective destination.
- `NEXT` guidance in the quest log and portal’s Jirrational board.
- Direct interactions and the tutorial hint as fallbacks.

The player must never need to memorize a room position; gold markers are guidance, not the only discoverability path.

---

## 4. Complete task catalogue

This section is the canonical list of player actions. Updating a task requires a corresponding system, UI, test, and GDD change.

### 4.1 Main quest tasks

#### M1 — Meet the team and inspect Mina’s blocker

- **Location:** Mina’s upper-left desk.
- **Player action:** Open Mina’s conversation and inspect LP-3 or current advice.
- **Outcome:** Activates tutorial state and establishes that requirements are unclear.
- **System effect:** Adds `asked-mina-for-help` to campaign milestones.
- **Do not imply:** This completes a work item; it only starts investigation.

#### M2 — Find the current employee equipment guide

- **Location:** ConFlooence in the work portal (P).
- **Player action:** Search plausible documents and compare owner, date, audience, claims, and supersession.
- **Required source:** `DOC-CURRENT`, “Employee Equipment Requests”.
- **Reject:** `DOC-OLD` and `DOC-CONTRACT` for employee routing purposes.
- **Effect:** Provides authoritative fields and category-to-queue mapping.

#### M3 — Link the guide and confirm requirements

- **Location:** ConFlooence.
- **Player action:** Link `DOC-CURRENT` to LP-1 and select the four required fields:
  - employee
  - department
  - laptop type
  - business justification
- **Cost:** 15 minutes.
- **Outcome:** LP-1 may become `Done` if the link and acceptance criteria are both complete.
- **Rules:** A page cannot be linked if it is superseded, is for contractors, is inaccessible, or is not the current source.

#### M4 — Repair the Jirrational workflow

- **Location:** Work portal (P) → Jirrational → Workflow.
- **Required choices:**
  1. Clone the shared workflow for the Laptop Project, or deliberately accept its impact.
  2. Add developer role permission to the `Ready → In Progress` transition.
  3. Remove unused `Business Value` from the laptop approval transition; retain test-plan and approval requirements.
- **Cost:** 15 minutes per applied change.
- **Durable outcome:** Local workflow copy, developer permission, reduced process debt.
- **Shortcut:** Ask the Project Administrator to transition LP-2 manually. It adds 3 process debt and a manual handoff.

#### M5 — Assign and start the request form

- **Location:** Jules’s middle-left desk.
- **Requirements:** LP-1 complete, LP-2 permission fixed, matching project access and dependencies complete.
- **Player action:** Assign LP-2 and use the valid start transition.
- **Cost:** 15 minutes to assign.
- **Progress:** Jules frontend skill and clarity determine hourly progress.
- **Outcome:** LP-2 reaches `Review` after implementation.

#### M6 — Link routing source and grant Mina access

- **Location:** ConFlooence and Mina’s desk.
- **Requirements:** `DOC-CURRENT` is the source linked to LP-3.
- **Player action:** Grant Mina read access to the source, if necessary, then assign and start LP-3.
- **Outcome:** Mina can route requests to the employee equipment queue.
- **Do not replace:** document access is separate from project access.

#### M7 — Configure the approval workflow

- **Location:** Ash’s lower-left desk and Jirrational.
- **Requirements:** LP-1 complete and redundant field removed.
- **Player action:** Assign LP-4 to Ash, start it, and let time progress.
- **Outcome:** LP-4 reaches `Review`, then Ash or an assigned QA role can record the final approval evidence.

#### M8 — Create and verify the confirmation automation

- **Location:** AutoMAYhem.
- **Safe sequence:**
  1. Identify that the starter rule watches a status field it changes.
  2. Add an awaiting/status guard.
  3. Run a dry-run on a small sample.
  4. Inspect the audit for `Succeeded`, `No action`, `Loop prevented`, and budget results.
  5. Enable the rule only after the sample has passed.
- **Cost:** 15 minutes per configuration change.
- **Safe outcome:** LP-6 becomes `Done` and sends one confirmation without a retrigger.
- **Unsafe outcome:** Enabling without an evidence pass may lower quality and raise process debt.

#### M9 — Review and accept implementation

- **Location:** Owner desk for LP-2, LP-3, LP-4 and relevant acceptance review.
- **Player action:** Record every acceptance criterion after implementation reaches `Review`.
- **Required evidence:**
  - LP-2: required fields captured; invalid path handled.
  - LP-3: employee equipment queue routing is verified.
  - LP-4: approval is recorded where required.
- **Rules:** Implementation effort must reach zero before criteria can be accepted.

#### M10 — QA the full request lifecycle

- **Location:** Ash’s desk.
- **Requirements:** LP-2, LP-3, and LP-4 are `Done`.
- **Player action:** Assign LP-5 to Ash, start it, advance time, and record the QA result.
- **QA passes when:**
  - Normal request path passes.
  - Rejected/invalid request path passes.
  - Test result is linked.
- **Failure behavior:** QA returns the task to `Reopened`, reduces quality, and requires additional implementation effort.

#### M11 — Verify RovoLution against source

- **Location:** RovoLution terminal.
- **Requirements:** Current guide should be linked to LP-3, when relevant.
- **Player action:** Ask for the summary, inspect source IDs, and verify against `DOC-CURRENT`.
- **Do not accept:** confident claims unsupported by the current page.
- **Penalty:** accepting an unverified delivery-location claim lowers quality and raises process debt, but remains recoverable.

#### M12 — File the day report and continue

- **Location:** Pause / Escape menu.
- **Player action:** End the workday and review metrics and unresolved items.
- **Behavior:** Days 1–4 continue to the next workday. Day 5 produces the final route to title.
- **Persistence:** Work, tickets, configuration, developer state, and metrics carry forward.

### 4.2 Optional and recurring tasks

#### O1 — Triage duplicate service requests

- **Location:** HELP.ME Desk.
- **Initial incidents:** HD-421, HD-422, HD-423.
- **Goal:** Link matching hardware-outage duplicates to parent HD-421.
- **Outcome:** Requesters receive an update, requester history remains traceable, and morale increases.
- **Cost:** 15 minutes.
- **Do not use:** “Close without resolution” as a shortcut.

#### O2 — Distinguish response from resolution

- **Location:** HELP.ME Desk → timer inspector.
- **Required knowledge:** Response and resolution are separate SLA clocks.
- **Rules:**
  - A response can prevent a response breach but does not resolve the incident.
  - Resolution requires linked underlying work in `Done`.
  - Closing without resolution reduces quality and morale.

#### O3 — Inspect and map hidden board statuses

- **Location:** Work portal (P) → Jirrational → board columns and status settings.
- **Player action:** Map Backlog, Needs Information, Blocked, Reopened, Cancelled or other statuses to visible columns.
- **Cost:** 15 minutes.
- **Rule:** Mapping changes visibility, not ticket status or workflow semantics.

#### O4 — Ask a teammate for advice

- **Location:** Mina, Jules, or Ash.
- **Behavior:** Advice is deterministic and based on:
  - unmet dependencies;
  - hard blockers;
  - review state;
  - assignee;
  - access;
  - developer specialty.
- **Cost:** Free.
- **Use:** advice is a clue, never an automatic solution.

#### O5 — Reassign and balance work

- **Location:** Employee dialogue.
- **Rules:** Reassignment can consume focus and add stress to prior owners.
- **Do not permit:** assigning completed work, ignoring access, ignoring dependencies, or assigning to a developer with no relevant strength when clarity is available.
- **Consequence:** Over-capacity assignments lower morale and focus.

#### O6 — Inspect team and task state

- **Location:** Employee dialogue.
- **Free inspection includes:**
  - skills;
  - capacity;
  - focus;
  - stress;
  - trust;
  - access;
  - assigned work;
  - remaining estimate;
  - blockers;
  - review state.

#### O7 — Visit the office flavor stations

- **Location:** Meet, Coffee, Recharge, or the lunch nook.
- **Purpose:** Adds office character and occasional humor.
- **Rule:** Flavor interactions must not silently alter campaign state.

---

## 5. Systems specification

### 5.1 Work item state machine

```mermaid
stateDiagram-v2
    [*] --> Backlog
    Backlog --> Ready: dependencies complete
    Ready --> InProgress: valid transition
    InProgress --> Review: implementation effort reaches zero
    Review --> Done: evidence and role gates pass
    Review --> Reopened: QA failure
    Reopened --> InProgress: valid reopen transition
    Backlog --> Blocked: hard blocker
    Blocked --> Ready: blocker resolved
    Ready --> Cancelled: exceptional cancellation
```

Canonical statuses:

- Backlog
- Ready
- In Progress
- Review
- Done
- Blocked
- Needs Information
- Reopened
- Cancelled

Status changes must use explicit simulation methods or equivalent future APIs. UI code must not modify campaign state directly.

### 5.2 Progress calculation

A developer’s hourly work contribution uses:

- required-skill fit;
- focus;
- stress;
- load/capacity;
- task clarity.

The current implementation’s modifiers are:

- Strong skill level 3: 1.25×.
- Skill level 2: 1×.
- Skill level 1: 0.75×.
- Clarity 2: 1×.
- Clarity 1: 0.75×.
- Clarity 0: 0.5×.
- Focus modifier: 0.5 + focus / 200.
- Stress modifier: 1 − stress / 250.
- Over-capacity load: 0.75× or 0.5×.

The minimum hourly contribution is 0.25 effort. All estimates are abstract hours, not the real time needed to visibly animate one screen.

### 5.3 Developer profiles

| Developer | Strengths | Base capacity | Starting focus | Starting stress | Starting trust | Access |
|---|---|---:|---:|---:|---:|---|
| Mina | Backend 3, Integrations 3, Documentation 1 | 3 | 82 | 34 | 62 | laptop project, service desk |
| Jules | Frontend 3, Documentation 1 | 3 | 76 | 29 | 65 | laptop project, service desk |
| Ash | QA 3, DevOps 2, Systems 2 | 2 | 91 | 21 | 70 | laptop project, service desk |

Profiles can extend, but additions must preserve clear specialization and predictable advice.

### 5.4 Workflow rules

The start transition is initially restricted to `Project Administrator`. Its shared impact includes `Payroll Operations`.

Required laptop workflow behavior:

- Clone the shared scheme before local edits, if the player wants to avoid impact elsewhere.
- Add developer role to `Ready → In Progress`.
- Remove `Business Value` from the laptop approval transition.
- Retain component, risk class, test plan, and actual approval information as appropriate.

Fallback paths must remain visible but costly:

- Project Administrator one-off transition.
- Filler `Business Value` text.
- Hidden status mapping that does not resolve a blocker.

### 5.5 Document and source system

Document checks use every relevant field:

- owner;
- update day;
- employee or contractor audience;
- supersession state;
- linked work items;
- readable audiences;
- source claims.

A current, employee-facing, owner-verified document may be linked and used as evidence. The system must prevent contractor-only and stale sources from satisfying employee routing requirements.

Reader access is independent of source linking. An assignee cannot be assigned to work that links an inaccessible source.

### 5.6 Service desk and SLA system

The initial campaign contains three hardware-outage requests.

Rules:

- Each request has separate response and resolution clocks.
- A response update can reduce a response breach.
- Resolution requires underlying work to be `Done`.
- Duplicates are linked to a parent incident.
- Closing early is a visible poor choice.
- SLA effects should alter morale and quality rather than simply disappearing.

### 5.7 Automation system

Starter rule:

```text
TRIGGER: request status changes
CONDITION: category = hardware
ACTION: set status = Awaiting Approval
GUARD: status is not already Awaiting Approval
```

Safety sequence:

1. Dry-run a 1–3 item sample.
2. Show loop/no-action/action counts.
3. Commit guard configuration.
4. Enable only after testing.
5. Record live and test runs in the audit log.

A rule has a 24-run daily budget. Live execution must be guarded against repeated rule/item pairs and exhausted budgets.

### 5.8 AI/RovoLution rules

RovoLution may answer with any display confidence, but it is never a substitute for source verification. The terminal must show:

- the answer;
- cited sources;
- access status;
- confidence;
- verified/unverified status.

RovoLution must prefer:

- `DOC-CURRENT` when linked and accessible;
- `DOC-OLD` only as an outdated answer before authoritative routing is established;
- an access error if the reader cannot open a source.

The player verifies source IDs explicitly. A confident unsupported claim may be accepted as a risky shortcut.

### 5.9 Save system

Campaign state saves locally in browser storage. A save must preserve:

- day and phase;
- tick and work clock;
- metrics;
- developers and assignments;
- work items and blockers;
- documents and access;
- service requests;
- workflow and fields;
- board mapping;
- automation state and audit;
- accepted requirements;
- Rovo verification;
- milestones and event history.

The save format must remain backward-tolerant to old values when practical, especially `minutesRemaining`, workflow fields, and Rovo verification. A corrupt save must fail safely to a new campaign rather than blocking the title screen.

### 5.10 Tutorial and guidance

The first visit to a new campaign may show an optional guided tutorial. Guided steps should lead in this order:

1. Speak to Mina.
2. Find the current guide.
3. Inspect workflow permissions.
4. Assign Jules the form.
5. Verify RovoLution’s source.

The tutorial is skippable and never creates state, except by normal player actions. Brovo’s `T` hint derives from live campaign state. The quest log and portal NEXT guidance also derive live state and must not hardcode a solution sequence beyond the current state.

---

## 6. Art direction

### 6.1 Visual identity

Status: Blocked uses a warm, compact, original pixel-art style.

**Primary palette:**

- Deep office ink: `#172D28` to `#26332C`
- Green-teal carpet and props: `#527D68`, `#74CDB1`
- Warm cream interface: `#F8F2DF`, `#FFF4D3`
- Wood and paper: `#D3A05F`, `#F1C58F`
- Orange/red warning: `#C84D38`, `#A64C38`
- Gold objective: `#F2BE56`

**Use of color:**

- Green = progress, success, safe state.
- Gold = next objective or attention.
- Red = blocker, warning, poor shortcut, or SLA risk.
- Cream = primary text surfaces.
- Muted charcoal = borders and readable UI structure.

### 6.2 Environment

The office must feel slightly too orderly: simple warm-oak plank flooring, muted green carpet runners and area rugs, warm desk lamps, plants, meeting tables, coffee steam, active monitors, and restrained architectural borders. The lunch nook should read as a shared, used space through a few tiny table items (meal tray/plate, cup, napkins, salt and pepper) and a discreet waste bin. Add perimeter plants as accents, not aisle obstacles. The central exit must read immediately as a framed, warm-wood office door with a visible handle, threshold, and EXIT sign, integrated into the bottom wall. The floor is a quiet base layer, not a second visual focal point. It is not a sterile SaaS illustration and not a gritty corporate building. Props are small, legible, and original.

Collision bodies are placed only beneath visible solid furniture footprints (table legs/bases, bench seats, planter pots, machine bases, and the closed exit door); leaves, labels, rugs, tabletop details, and empty decorative space do not block movement. Keep at least one clearly navigable approach around each furnishing group and preserve the central cross-aisle.

Requirements:

- logical 384 × 216 world;
- 16 × 16 floor tiles;
- 24 × 32 character sprites;
- 32 × 24 furniture sprites;
- 64 × 72 portrait and tutorial frames;
- nearest-neighbor pixel textures;
- high-resolution antialiased UI text.

### 6.3 Characters

| Character | Visual cue | Role |
|---|---|---|
| Mina | dark hair, green shirt | Backend / integrations |
| Jules | lighter hair, blue shirt | Frontend |
| Ash | warm cap/hair, ochre shirt | QA / DevOps |
| Brovo | broad-shouldered office coordinator portrait | Tutorial and guidance |

Character portraits should match office sprite colors and facial silhouettes. Idle and walk loops must remain readable at scaled resolutions.

### 6.4 Interface style

The UI combines compact application chrome with warm notebook/office surfaces:

- Jirrational: navy application header, light navigation and cards, blue focus/selection, and strong status labels.
- Main menu, options, pause/day reports, quest log and dialogue panels share the portal's navy, blue, white and neutral-gray application palette. Green is reserved for success semantics and the office environment, not general menu chrome.
- Quest log: light card surface, navy text, blue objective/action treatment, ruled checklist, and a compact Q-key journal toggle.
- Puzzle panels: navy-tinted overlay, white dialogue sheet, clear eyebrow and blue primary action.
- Day report: metric summary, unresolved items, and ending headline.
- Pause: a calm translucent system panel rather than a loud red menu.
- Work portal: a restrained Atlassian-inspired application shell with an app switcher, project navigation, searchable issue/document views, and compact app-specific tools. Use original fictional branding, names, icons and copy; do not reproduce external logos or assets.

UI text uses Segoe UI / Arial with resolution 4 in the Phaser canvas. Portal content uses fluid typography that grows on wide displays. All menus must remain readable at 75–200% window scaling and in fullscreen.

### 6.5 Jirrational project view

The responsive project board, issue register, issue details, and workflow settings inside the work portal are the canonical Jirrational views. Do not add a separate Phaser board overlay or a duplicate office HUD button; the portal’s Jirrational navigation is the single entry point.

### 6.6 Visual sketch — office status HUD

```text
┌───────────────┐                                      P PORTAL
│ DAY 1 / 5     │  09:00   DELIVERY  0                 Q JOURNAL
│ DEL  0  QLT 78│  480 MIN  QUALITY 78  MORAL 72       [GOLD NEXT]
│ MOR 72  DEBT18│  PROCESS DEBT 18
└───────────────┘
```

---

## 7. Humor and writing

### 7.1 Type of humor

Humor is dry, specific, and consequence-aware. It should feel like a coworker quietly pointing out that the process is repeating itself.

Approved humor themes:

- Mandatory fields that do not contain mandatory information.
- Shared workflows affecting teams that should not share one.
- Duplicates created as separate incidents without losing their human requesters.
- Search results that look credible without being authoritative.
- Automation rules that endlessly congratulate themselves.
- AI confidence that is not evidence.
- A small project carrying a large number of meetings and labels.

### 7.2 Writing rules

- Be concise: one panel should communicate one choice or state.
- Be specific: use IDs, names, clocks, and source labels.
- Never punish the player for a joke; always explain the system consequence.
- Keep fictional system names readable when satirizing real productivity software.
- Avoid targeting protected classes or real colleagues.
- Never turn human stress or burnout into slapstick.
- Every bad outcome must offer a recoverable lesson.

### 7.3 Tone sample

**Good:** “The old page is ranked above the current one. Search rank is not provenance.”  
**Good:** “The automation has a budget now. It can loop safely, but it cannot loop affordably.”  
**Avoid:** “You are bad at your job.”  
**Avoid:** “Employees are stupid for creating duplicates.”

### 7.4 Voice by character

- **Brovo:** calm, practical, lightly wry office coordinator.
- **Mina:** engineering-oriented, precise, concerned with source and integration risk.
- **Jules:** frontend-focused, direct, eager for dependencies and acceptance criteria.
- **Ash:** evidence-focused, tests every happy and unhappy path.
- **Systems:** labels, banners and warnings are neutral but specific.

---

## 8. Sound design

Audio should make the office feel lived-in, not turn it into an arcade. Keep every cue short, soft-edged, and lower in priority than dialogue. The soundtrack and effects are synthesized locally with Web Audio; there are no streamed tracks, downloaded audio files, or third-party music dependencies.

### 8.1 Music — “The Lobby Loop”

The music is elevator music remembered imperfectly: familiar enough to be polite, softened and slightly abstract so it feels like it is leaking from the office ceiling rather than performing for the player.

- **Tempo:** slow 66 BPM, with a steady four-beat pulse and no urgency ramps.
- **Form:** a repeating 16-beat, four-voicing phrase; the chords change every four beats.
- **Sound:** warm sine/triangle electric-piano-like tones, rounded bass notes, and a sparse high melody that leaves space between phrases.
- **Treatment:** a low-pass filter and short, soft room reverb blur the edges. The result should feel calm, gently off-center, and a little mundane—not bright chiptune, comedy music, or dramatic jazz.
- **Behavior:** one continuous loop across menu, office, and options. It does not react to deadlines, blockers, or success; the player should never feel rushed by music.
- **Implementation:** `AudioManager` schedules the loop after creating the Web Audio context. If autoplay policy suspends that context, the beat clock waits instead of stacking notes; playback resumes on an allowed user gesture.

### 8.2 Sound effects

Effects use the same local synthesizer and mix bus. Noise is filtered and brief; tones favor sine/triangle waves over harsh square-wave alerts.

| Cue (`SfxCue`) | Player-facing sound | Trigger |
|---|---|---|
| `uiClick` | Quiet wooden/plastic tick | Ordinary choice, portal navigation, or unmuting |
| `panelOpen` | Soft paper swish with two rising notes | Opening a neutral information panel |
| `panelClose` | Short downward note and muted swish | Closing a panel or skipping a dialogue |
| `confirm` | Small, warm three-note chord | Confirmed menu/dialogue action or a positively completed result |
| `blocked` | Low paired notes with a soft thud | A rejected, unsafe, or blocked result |
| `footstep` | Muted heel-and-floor tap | Walking, paced to avoid rapid machine-gun steps |
| `terminal` | Two restrained glassy beeps | Interacting with a desk, terminal, or office station |
| `clock` | Gentle two-note chime | Advancing the workday by one hour |
| `dayReport` | Slow resolving chord | Opening a day report or morning triage summary |
| `pageTurn` | Filtered paper rustle | Turning tutorial pages or opening/closing the quest journal |

Generic panel feedback uses `panelOpen`; result panels use the appropriate `confirm` or `blocked` cue. Sound must never be the only indication of task success, failure, time advancement, or available interaction.

### 8.3 Mix, controls, and browser behavior

- Music and effects have separate gain buses feeding one master gain; the music bus also feeds a quiet generated room-reverb return.
- The master defaults to a restrained level. Do not normalize individual cues until they overpower dialogue or one another.
- Display / Options exposes separate Music and Sound Effects sliders plus a master mute; all three preferences persist locally. The default lobby music is slightly above the initial mix while effects remain individually adjustable.
- Scene setup may create and schedule the audio graph before playback is permitted. Browsers can keep it suspended; resume attempts happen on player interaction.
- Avoid looping alert sounds, abrupt stingers, harsh distortion, or sound-based hints that inaccessible players cannot receive visually.
- Keep the controls understandable at a glance and avoid abrupt level jumps when the player drags a slider.

---

## 9. Accessibility and usability

### 9.1 Controls

Required support:

- keyboard and mouse for all primary actions;
- visible focus and hover feedback;
- Escape to close or back out;
- click the shaded area outside a primary dialog to dismiss it;
- no action that requires precise character movement alone;
- station click targets for all major office destinations;
- a keyboard-accessible portal app switcher and direct app navigation, opened with **P** and closed with **Escape**;
- clear proximity text before interaction;
- no required timed choice.

### 9.2 Display

- Preserve 16:9 logical layout.
- Default to Auto scaling that fits the available viewport; a saved manual scale selection takes precedence.
- Support Auto plus 75%, 100%, 125%, 150%, and 200% window presets.
- Treat the previous implicit 100% default as Auto; preserve explicit manual choices across visits.
- Constrain window size to available viewport.
- Support fullscreen.
- Keep UI text antialiased and 4× resolution while pixel sprites stay nearest-neighbor.

### 9.3 Future requirements

Before post-vertical-slice release:

- full-screen contrast check;
- reduced motion toggle for steam and screen tweens;
- non-color-dependent blocker labels;
- ARIA names for HTML quest log controls;
- keyboard focus management for HTML panels;
- scalable UI text if more languages are added;
- color-safe palette validation;
- optional closed captions for all future spoken content.

---

## 10. Technical architecture

### 10.1 Runtime layout

- `src/main.ts`: Phaser configuration and display scaling.
- `src/scenes/BootScene.ts`: initial boot and shell setup.
- `src/scenes/PreloadScene.ts`: asset loading.
- `src/scenes/MainMenuScene.ts`: title and continue flow.
- `src/scenes/OfficeScene.ts`: exploration, stations, tutorial, panels and HUD.
- `src/scenes/OptionsScene.ts`: display, fullscreen, master mute, and independent music/effects volume controls.
- `src/systems/GameplaySimulation.ts`: presentation-independent campaign rules.
- `src/systems/CampaignState.ts`: shared campaign instance export.
- `src/systems/Guidance.ts`: live next-action guidance.
- `src/systems/SaveSystem.ts`: local save and tutorial persistence.
- `src/systems/WorkerAdvice.ts`: deterministic worker clues.
- `src/ui/`: portal, dialogue, portraits, quest log and tutorial UI.
- `src/ui/AtlassianPortal.ts`: responsive in-game app hub. It presents only the project-specific Jirrational, ConFlooence, HELP.ME, AutoMAYhem and RovoLution workflows; simulation methods remain authoritative for all state changes.
- `src/ui/UiTheme.ts`: shared navy/blue/neutral palette for Phaser menus and dialogs.
- `public/assets/`: generated original PNG content.
- `scripts/generate-assets.mjs`: sprite and tileset generation.

### 10.2 Separation of concerns

- UI scenes read and call simulation methods.
- Simulation methods validate state and consume time.
- Guidance never mutates campaign state.
- WorkerAdvice never mutates campaign state.
- SaveSystem serializes/restores simulation state.
- Asset generation must remain deterministic and run locally.

### 10.3 Time and clock invariants

- 15-minute actions consume minutes.
- Advancing an hour advances developer and service clocks.
- The clock never reverses during normal play.
- `End of Day` stops normal work progress.
- Work/configuration carries into the next day.
- Finishing day 5 does not reset by itself; the player returns to title.
- At 17:00, a soft bell cues the team to walk out through the normal-width central exit before the day report appears. Coworkers follow the same route with a short stagger; slight sprite overlap is acceptable. Morning arrival mirrors this route. The report remains available for review; choosing to review the office brings the team back without advancing the day.
- The player can interact with the central exit at any time to choose whether to file the day report and leave. Confirming uses the existing `finishDay()` lifecycle, which simulates any remaining work ticks; declining returns to the office without changing campaign state.
- When the player commits to the next day, fade to a black interstitial with a clear `DAY X` title, then fade back as the team walks in and returns to their desks. The morning-triage choices appear after the transition. This presentation never advances simulation time or changes campaign state beyond the existing `startNextDay()` call.

### 10.4 State invariants

Updates must preserve:

- work items remain in one canonical status;
- done/cancelled work cannot be reassigned;
- linked sources are validated against access and provenance;
- hard dependencies block assignment and In Progress transitions;
- acceptance criteria require implementation effort to reach zero;
- QA requires Review state and records pass/fail;
- automation only enables after explicit test or unsafe override;
- the day report is derived from campaign state, not a UI-only boolean.

---

## 11. Acceptance criteria for future updates

Before a gameplay update can be considered complete:

1. This GDD identifies the update and scope.
2. Existing task IDs and names remain traceable unless a migration is documented.
3. Campaign invariants remain true after every action.
4. New time-consuming actions consume 15 minutes or use a documented cost.
5. New work or service clocks are visible and persisted.
6. The quest log and NEXT guidance agree with live state.
7. The portal’s Jirrational board displays each item, owner, estimate, and blocker; no duplicate legacy board overlay or B BOARD button is exposed.
8. Worker advice remains true for the affected state.
9. Save data loads, corruptly or old saves fail safely, and no state disappears unexpectedly.
10. Keyboard and mouse paths both function.
11. Documentation includes new assets, labels, and accessibility behavior.
12. A production build passes TypeScript and Vite compilation.
13. The portal exposes the existing six work items, source provenance and access, workflow repair, service request clocks, guarded automation and Rovo source verification without bypassing simulation rules.
14. Colleague dialogue remains available as the human interaction path; portal access must not silently assign, start, accept or complete developer-owned work.
15. Main menu, options, pause/day reports, quest log and dialogue panels share the portal-style neutral/blue application palette; green is not used as generic menu chrome.
16. Portal text scales with the game shell and remains readable at default and 200% display scales.
17. A first visit opens at an automatic viewport-fit size; selecting a manual scale in Options persists and overrides Auto on later visits.
18. The 17:00 bell, worker departure, report review, next-day title/fade, and worker return are presented once per transition; existing report choices and the simulation's day/tick lifecycle remain authoritative.
19. The central exit is reachable by keyboard and mouse; confirming departure files the report through the normal simulation lifecycle, while cancelling leaves the day unchanged.
20. Coworkers depart and arrive with a short stagger through the normal-width exit; minor sprite overlap is acceptable and movement does not alter campaign state or consume time.
21. The 13:00 bell and lunch walk occur once per campaign day; coworkers remain at the lunch nook until 13:30, then return to their desks. Saving/loading or advancing to another day must not replay the same day's lunch twice.
22. The entire upper-right terminal/board cluster is replaced by one walkable lunch nook with tables and benches; project-app access remains available through the portal and no former terminal remains adjacent to the nook.
23. Meet, Coffee and Recharge interactions animate the player briefly without consuming campaign time or changing simulation state; keyboard and mouse interaction both work.
24. Lunch tables have small pixel-scale dining details and a nearby bin; additional plants stay at room edges and do not obstruct the aisles.
25. The central exit reads as a door integrated into the wall, with a matching doorway in the wall collision layout and an interaction point reachable from inside.
26. Desk, planter, machine, table, bench, lounge and door colliders match their solid floor-contact footprints; visually clear routes remain traversable.

### 11.1 Testing scenarios

Future updates must test at least:

- fresh campaign;
- Continue save;
- corrupt save;
- all workflow fixes;
- filler-field shortcut;
- Project Administrator workaround;
- stale/current/wrong-audience documents;
- inaccessible source then access grant;
- developer overload;
- QA pass;
- QA fail and reopen;
- safe automation test and enable;
- unsafe automation enable;
- automation budget exhaustion;
- duplicate triage;
- premature incident close;
- Rovo verified and unverified routes;
- day end and day 1→5 progression;
- final endings and metric thresholds;
- 75–200% display scaling.
- Portal open/close and app-switcher navigation by mouse and keyboard; Jira issue detail and workflow; ConFlooence stale/current/wrong-audience and access cases; service desk clocks and duplicate triage; automation dry-run/enable; Rovo verification; portal actions at 75–200% display scaling.
- Confirm the office HUD has only the portal and quest-log buttons; open the Jirrational board, issues and workflow through the portal, including keyboard navigation, with no B BOARD overlay remaining.
- Visual coherence and text legibility for title/options/pause/dialogue/quest menus and portal at 75%, 100%, and 200% display scales.
- Automatic initial viewport fit and persistent manual scale override, including recalculation after window resize.
- 17:00 worker departure and report; report review returns workers without changing the day; starting days 2–5 presents the `DAY X` interstitial and returns workers before morning triage; day 5 still routes to the ending without starting another day.
- Use the central exit by walking up and pressing E/Space and by clicking; confirm report filing with remaining work time, then cancel and verify campaign state stays unchanged.
- Observe the 17:00 departure and morning return through the normal-width exit with a short stagger; verify movement does not alter campaign state.
- Reach 13:00 through hourly advancement and 15-minute actions; verify one bell, a lunch walk, a return at 13:30, and no duplicate on save/resume or next-day reset.
- Inspect the lunch nook visually and confirm the player cannot become blocked by its benches/tables.
- Walk around both sides of the lunch tables, past the waste bin and new perimeter planters, and up to the exit; confirm no invisible collision blocks clear floor or lets the player cross solid furniture.
- Confirm the central exit has a framed door, handle, threshold and sign, and that the doorway matches the coworker route.
- Confirm the former upper-right board and terminal area contains only the connected lunch nook, with the project apps still accessible from the portal.
- Trigger Meet, Coffee and Recharge through keyboard and mouse; verify each animation ends, movement resumes and no minutes/metrics change.

---

## 12. Focused work portal

The in-game Atlazian-inspired portal, opened with **P** or the portal control, provides access to the project systems; the office remains the place for human conversations and social areas. The portal reduces navigation friction without changing campaign rules.

### Apps and responsibilities

- **Jirrational (Jira-like):** project dashboard, status-grouped board, searchable issue list and issue details for LP-1 through LP-6; blocker/dependency/source/acceptance/history visibility; workflow clone, transition permission, approval-field repair, visible status mapping and documented shortcuts. Assigning, starting and reviewing teammate work still routes to that teammate's conversation.
- **ConFlooence (Confluence-like):** searchable document library, provenance/audience/access metadata, current-page detail, links to LP-1/LP-3, requirement confirmation, Mina access grant and stale-page supersession. Invalid sources remain inspectable but cannot satisfy routing requirements.
- **HELP.ME Desk:** all HD-421–HD-423 requests, independent response and resolution clocks, parent/duplicate history, requester updates, work links and resolution gates, plus the explicit poor premature-close action.
- **AutoMAYhem:** starter rule, loop guard, bounded dry-run, enable gating, daily budget and audit history.
- **RovoLution:** source-aware answer, confidence/access/citation status, explicit verification and recoverable unsupported-claim shortcut.
- **People:** Mina, Jules and Ash remain reachable through their existing dialogue; the portal offers direct conversation links rather than replacing those conversations.

The portal is a project-specific interface, not a general-purpose tracker or knowledge platform. It uses original Status: Blocked app names and artwork with a familiar, restrained application-shell layout. Every state-changing action calls `GameplaySimulation`; time costs, dependencies, permissions, acceptance evidence, source validation, service timers, automation safety, metrics and save behavior remain unchanged. The portal refreshes from the shared campaign after actions and persists the campaign using the existing save path.

## 13. Scope boundaries

### 12.1 Included in the vertical slice

- one compact office;
- one five-day campaign;
- three teammates;
- six project work items;
- four visible external systems;
- quest and next-action guidance;
- save and continue;
- display options;
- tutorial;
- service desk side quest;
- multiple ending variants;
- deterministic work and metric simulation.

### 12.2 Explicitly excluded for now

- real-time multiplayer;
- external server or account system;
- inventory or character leveling;
- combat or abstract puzzle mechanics unrelated to work;
- procedural full campaigns;
- a general-purpose Jira/Confluence clone beyond the project-specific portal apps listed above;
- real corporate branding;
- voice acting;
- monetization;
- localization;
- achievement system unless designed and documented later.

New scope outside this list is allowed only after a GDD update and acceptance criteria are added.

---

## 14. Changelog and update process

### Update workflow

Every AI or human update must:

1. Update this GDD first or in the same change set.
2. Add or revise a versioned section and changelog entry.
3. Explain changed task flows, state fields, metrics, art, controls, or scope.
4. Add or revise acceptance tests.
5. Update `README.md` if player-facing run/build information changes.
6. Run `npm run build` and report any remaining risk.

### Changelog

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-17 | Initial canonical GDD written from the implemented vertical slice, including tasks, systems, art, humor, UI sketches, accessibility, architecture, ending rules, and change control. |
| 1.1 | 2026-12-17 | Added the procedural abstract elevator-style soundtrack, restrained interaction effects, persistent mute control, and outside-click close behavior for primary dialogs. |
| 1.2 | 2026-12-17 | Restyled the quest log to match the game’s parchment, green-and-gold interface; corrected audio initialization/effect status notes and documented dialog backdrop dismissal. |
| 1.3 | 2026-12-17 | Replaced the initial sound pass with a named cue API, a slower arranged and reverberant lobby loop, complete interface/world feedback coverage, and a quieter oak-floor/carpet tileset; rewrote the audio and floor art direction. |
| 1.4 | 2026-12-17 | Added persistent separate music/effects volume controls, slightly raised default music level, and improved options, tutorial, modal and title-screen spacing. |
| 1.5 | 2026-12-17 | Added a focused Atlazian-inspired in-game portal app shell to reach the six-ticket Jira-like project, ConFlooence source workflow, HELP.ME service desk, AutoMAYhem, and RovoLution without office-terminal travel. Existing simulation gates and colleague conversations remain authoritative; added portal accessibility and coverage criteria. |
| 1.6 | 2026-12-17 | Unified game menus, board and dialogue panels with the portal's navy/blue/neutral UI palette; removed green as generic menu chrome and introduced fluid, larger portal typography for wide displays. |
| 1.7 | 2026-12-17 | Made Auto viewport-fit the default display scale for new players while preserving saved manual scale presets and resize behavior. |
| 1.8 | 2026-12-17 | Added the 17:00 bell and worker clock-out, a `DAY X` fade interstitial with worker return when starting the next day, and acceptance coverage while preserving report review and simulation state ownership. |
| 1.9 | 2026-12-18 | Slowed the clock-out walk and staggered coworker departures through the central exit to prevent sprite overlap. |
| 2.0 | 2026-12-18 | Made the central office exit interactive, with a confirmation to file the day report using the existing simulation lifecycle. |
| 2.1 | 2026-12-18 | Changed clock-out and morning return to coordinated, concurrent movement on separate lanes through a widened exit. |
| 2.2 | 2026-12-18 | Restored the normal-width doorway and used a short stagger on the shared coworker exit and arrival route. |
| 2.3 | 2026-12-18 | Replaced the upper-right printer/shelf corner with a lunch nook; added the daily 13:00–13:30 coworker lunch routine and brief cosmetic Meet, Coffee and Recharge animations. |
| 2.4 | 2026-12-18 | Expanded the lunch nook over the full upper-right terminal/board cluster and removed those duplicated world terminals; project apps remain in the portal. |
| 2.5 | 2026-12-18 | Specified lunch-table details and additional perimeter plants, aligned furniture collisions to visible footprints, and redesigned the central exit as an integrated door and doorway. |
| 2.6 | 2026-12-18 | Retired the legacy standalone Jirrational board overlay and B BOARD control; the portal’s updated Jirrational board, issues and workflow are the canonical views. |
