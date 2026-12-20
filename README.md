# @nimply/n8n-nodes-nimply

This is an n8n community node package for [Nimply](https://nimply.io), the AI social media workforce. Hire and run AI agents, build automations, create designs, and schedule, approve, publish and measure posts across Facebook, Instagram, X/Twitter, LinkedIn, TikTok, YouTube, Pinterest, and more.

It contains two nodes:

- **Nimply** — run agents and automations, create designs and brand kits, create, approve, schedule and publish posts, set up comment-to-DM for a video, manage media, link pages and guide pages, read idea cards, and read analytics.
- **Nimply Trigger** — start workflows when events happen in your Nimply workspace (post published, post failed, approval requested, new lead, ...).

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation:

1. In n8n, go to **Settings → Community Nodes**.
2. Select **Install**.
3. Enter `@nimply/n8n-nodes-nimply` and confirm.

For a self-hosted manual install:

```bash
npm install @nimply/n8n-nodes-nimply
```

## Credentials

The nodes use the **Nimply API** credential type:

1. In the Nimply app, go to **Settings → Developers** and create an API key (`nim_live_...`).
   - Tick the scopes for what your workflows do:

     | Area | Scopes |
     | --- | --- |
     | Posts | `posts:read`; `posts:write` to create, update and approve; `posts:publish` to publish (`now`, `next_slot`, or a time) |
     | Channels, media, analytics, workspace | `channels:read`, `media:read` / `media:write`, `analytics:read`, `workspace:read` |
     | Link pages and guide pages | `links:read`, `links:write` |
     | Ideas | `ideas:read` |
     | Agents | `agents:read`, `agents:write` (hire, change, remove), `agents:run` (run, cancel) |
     | Automations and Comment-to-DM | `automations:read`, `automations:write` |
     | Designs and brand kits | `designs:read`, `designs:write` |
     | Trigger | `webhooks:manage` |
2. In n8n, create a new **Nimply API** credential and paste the key.
3. Leave **Base URL** at `https://api.nimply.io` unless you are testing against another environment.

The credential is verified against `GET /v1/workspace`.

## Operations

### Nimply node

| Resource | Operation | Description |
| --- | --- | --- |
| Post | Create | Create a post on one or more channels (`draft`, `next_slot`, `now`, or a specific datetime), with an optional first comment, "made with AI" label, Instagram trial reel, video thumbnail and client tag |
| Post | Create Bulk | Create up to 50 posts in one request |
| Post | Create YouTube Video | Upload a video or Short with full YouTube options — category, visibility, license, subscriber notification, embedding, made-for-kids, AI-made content label |
| Post | Create TikTok Post | Post a video or photos with comment/Duet/Stitch settings and commercial-content disclosure, or send it to the creator's TikTok drafts |
| Post | Create Pinterest Pin | Create a pin on a specific board (picked from a live dropdown) with a destination link and alt text |
| Post | Create LinkedIn Post | Post to a connected LinkedIn channel with visibility control (public or connections only) |
| Post | Request Approval | Send a draft for approval, optionally with a proposed publish time |
| Post | Approve | Approve a post waiting for approval, with an optional comment (and, if its time has passed, publish it now) |
| Post | Reject | Send a post back with feedback |
| Post | Get | Get a single post |
| Post | Get Many | List posts, filterable by status, channel, client tag and source (made in Nimply or posted outside it); cursor pagination handled for you |
| Post | Update | Change the text, title, first comment, video thumbnail, cover frame, YouTube tags or Instagram trial reel choice of a draft or scheduled post |
| Post | Delete | Delete a draft or scheduled post |
| Post | Schedule | Set or change when a post will publish |
| Post | Unschedule | Move a scheduled post back to draft and clear its publish time |
| Post | Publish | Queue a post for immediate publishing |
| Channel | Get | Get one connected channel |
| Channel | Get Many | List connected channels |
| Channel | Get Schedule | Get a channel's posting time slots per weekday |
| Channel | Get TikTok Creator Info | What a TikTok account allows before you post (who can see posts, comments/Duet/Stitch, longest video) |
| Media | Upload From URL | Import a file from a public URL into workspace storage |
| Media | Upload Binary | Upload binary data from a previous node (Drive, FTP, …) via a presigned URL |
| Media | Get | Get one media asset |
| Media | Get Many | List media assets, filterable by type |
| Media | Delete | Delete a media asset that no post or design uses |
| Analytics | Get Workspace Analytics | Aggregated metrics across all channels for a date range |
| Analytics | Get Channel Analytics | Daily profile metrics for one channel |
| Analytics | Get Post Analytics | Daily metric snapshots for one post |
| Link Page | Get Many | List the workspace's nimply.link pages |
| Link Page | Get | Get a page with its blocks |
| Link Page | Add Block | Add a link button, text, section, post card, product, coupon, countdown, notice bar, FAQ or testimonial block (optionally publish right after) |
| Link Page | Update Block | Replace a block's config, switch it on/off, or set its schedule window (optionally publish right after) |
| Link Page | Delete Block | Remove a block from a page |
| Link Page | Get Analytics | Views and clicks for the last 7 days, 28 days or 12 months |
| Link Page | Publish | Publish the page draft so changes go live at nimply.link |
| Guide Page | Get Many / Get | List the guides of a Nimply Page, or get one with its blocks |
| Guide Page | Create / Update | Write a guide (a recipe, checklist, the steps from a video, a free download) from blocks, with optional email gate, AI buttons, cover and address. Saved as a draft |
| Guide Page | Publish / Unpublish / Delete | Put a guide live at `nimply.link/<handle>/guides/<slug>`, take it offline, or delete it |
| Comment-to-DM | Get Many | Find comment-to-DM automations; with a video's post ID, the answer says what to do next |
| Comment-to-DM | Add Rule for a Video | People who comment a keyword on an Instagram or Facebook video get a DM with a message, link or guide page. Works on automations that are already on |
| Comment-to-DM | Create for a Video | Create a new comment-to-DM automation for a video, as a draft you switch on in the Nimply app |
| Comment-to-DM | Remove Rule | Remove a video's keyword rule |
| Idea | Get Many / Get | Read the cards on your Ideas boards, including the ones agents such as Trend Scout write |
| Agent | Get Templates / Get Template | List the agents you can hire, and the setup fields each one asks for |
| Agent | Hire | Hire an agent from a template on your channels |
| Agent | Get / Get Many | Get your agents, filterable by status and template |
| Agent | Update | Rename, pause or resume an agent, or change its settings and channels |
| Agent | Remove | Remove an agent |
| Agent | Run | Run an agent now and (optionally) wait for the result. Uses AI credits; output lands as posts awaiting approval |
| Agent | Get Run / Get Runs / Cancel Run | Check, list or stop runs. Get Runs can wait for the next run to start |
| Automation | Get Recipes / Get Step Types | List ready-made recipes and the triggers and actions you can use |
| Automation | Create From Recipe / Create | Create an automation as a draft, from a recipe or from a list of steps |
| Automation | Get / Get Many / Update / Delete | Manage automations |
| Automation | Test | Try an automation with sample data; nothing is posted or sent |
| Automation | Switch On / Pause / Run | Switch an automation on or off, or run it now |
| Automation | Get Run / Get Runs | See what each step did |
| Design | Create From Prompt | Design a post or carousel (up to 7 slides) from a short brief, in your brand kit's look, and (optionally) wait for it. Uses AI credits |
| Design | Create From Image | Turn an image into an editable design with separate layers. Uses AI credits |
| Design | Estimate Credits | See the most credits a run can use before starting it |
| Design | Get / Get Many / Get Job / Cancel Job / Get Sizes | Designs, job progress and the available sizes |
| Brand Kit | Get / Get Many / Create / Update | Colours, fonts, logo, voice and guidelines |
| Brand Kit | Import From Website / Import From Sources / Get Import / Save Import | Build a kit from a website, notes, a PDF brand book, a channel or images |
| Brand Kit | Add Look Examples / Learn Look / Get Look / Set Look Rules | Teach a kit your brand's look from your own images and posts |
| Workspace | Get | The workspace your API key belongs to |

#### Agents and designs run in the background

**Agent → Run**, **Design → Create From Prompt** and **Design → Create From Image** start a job that takes from a few seconds to a few minutes. With **Wait for Completion** on (the default), the node waits (up to **Max Wait**) and returns the finished run or job. Turn it off to return straight away, then check later with **Get Run** / **Get Job**.

Agents never publish on their own: what they make lands in Nimply as posts awaiting approval. Use **Post → Approve** when you are ready. Settings that skip a human check (auto-reply, agent auto-scheduling, comment-to-DM auto-send) can only be switched on in the Nimply app; the API refuses them with `SET_IN_APP`.

#### Platform-specific posting

The generic **Create** operation covers the fields every platform understands. For
platforms with their own options, use the dedicated operations instead — they expose the
full option set with dropdowns populated live from your account:

- **Create YouTube Video** — title (required), video or Short, category, tags, visibility (public/unlisted/private), license, notify subscribers, allow embedding, made for kids, contains AI-made content, custom thumbnail, first comment.
- **Create TikTok Post** — allow comments/Duet/Stitch, branded-content and your-brand disclosure, AI-generated label, cover image or frame, first comment, or **Send to TikTok Drafts** to finish the post in the TikTok app (the only option for private accounts). TikTok posts publish publicly; the old privacy-level setting is no longer used.
- **Create Pinterest Pin** — board (required; picked from the channel's boards), title, description, destination link, alt text, video pin cover.
- **Create LinkedIn Post** — content (required), media, visibility (public or connections only), video thumbnail, first comment (company pages).

Every create operation also takes a **Client Tag**, a short label for the workflow that made the post, which **Get Many** can filter by.

#### First comment

**First Comment** is a comment the account posts on its own post a few seconds after it goes live, for example a link or a guide address. It works on Instagram, Facebook Pages, YouTube, LinkedIn Pages, Threads, X and TikTok, but not on stories. Links show as plain text in YouTube Shorts and TikTok comments, so keep the address short. No network lets apps pin a comment, so pin it yourself in the app if you want it on top. Change it with **Post → Update** until the post is published; leave the field empty to remove it. Each post returns `firstComment.status` (`PENDING`, `POSTED`, `FAILED` or `SKIPPED`).

Facebook, Instagram, X/Twitter, and Threads have no extra options — use the generic **Create** operation for those.

### Nimply Trigger node

Subscribes a Nimply webhook to your workflow and fires on the selected events:

`post.created`, `post.updated`, `post.published`, `post.failed`, `post.deleted`, `post.approval_requested`, `post.approved`, `post.rejected`, `channel.connected`, `channel.disconnected`, `lead.created`, `lead.stage_changed`

The webhook is created when the workflow is activated and removed when it is deactivated. Every delivery is verified against the `X-Nimply-Signature` header (HMAC-SHA256) using the signing secret returned at webhook creation; deliveries with a missing or invalid signature are rejected with `401`.

## Example workflows

Ready-to-import workflows live in [`examples/`](examples). To use one, open the JSON file, copy all of it, click into an empty n8n canvas and paste (Ctrl/Cmd+V). Then attach your **Nimply API** credential to the Nimply nodes and pick your own sheet, Slack channel or CRM URL.

| File | What it does |
| --- | --- |
| [`agent-from-sheet-row.json`](examples/agent-from-sheet-row.json) | New Google Sheets row → **Agent → Run** with the row's `topic` → Slack message saying how many drafts are waiting for approval |
| [`lead-to-crm.json`](examples/lead-to-crm.json) | **Nimply Trigger: lead.created** → HTTP Request that sends the lead's name, email, phone and profile to your CRM |
| [`post-failed-alert.json`](examples/post-failed-alert.json) | **Nimply Trigger: post.failed** → **Post → Get** → Slack alert with the post text and the reason it failed |
| [`comment-dm-first-comment.json`](examples/comment-dm-first-comment.json) | Fill in a video's Instagram/Facebook post ID, keyword, DM text and guide → **Comment-to-DM → Get Many** → adds the rule to the automation that already watches the account (live ones first), or creates a draft one → the same video's YouTube / TikTok posts that aren't live yet get the guide link as their **first comment** |
| [`weekly-analytics-to-slack.json`](examples/weekly-analytics-to-slack.json) | Every Monday at 9:00 → **Analytics → Get Workspace Analytics** for the last 7 days → Slack summary of posts published, likes, comments, shares, engagement and followers |
| [`sheet-to-scheduled-posts.json`](examples/sheet-to-scheduled-posts.json) | New Google Sheets row (`channelIds`, `content`, `publishAt`, optional `firstComment`) → **Post → Create** scheduled at that time, with the first comment when the row has one |
| [`rss-to-draft-for-approval.json`](examples/rss-to-draft-for-approval.json) | New article in an RSS feed → **Post → Create** as a draft with the title and link → **Post → Request Approval**, so a person approves it before anything publishes |
| [`design-to-post.json`](examples/design-to-post.json) | Fill in a brief and caption → **Design → Create From Prompt** (waits for the design) → **Media → Upload From URL** saves the design's image → **Post → Create** as a draft with that image |
| [`form-to-guide-page.json`](examples/form-to-guide-page.json) | n8n form with a title and steps (one per line) → **Guide Page → Create** with one text section per step → **Guide Page → Publish** → the form's last page shows the guide's link |
| [`post-published-to-slack.json`](examples/post-published-to-slack.json) | **Nimply Trigger: post.published** → **Post → Get** → Slack message with the post text and the link to the live post |

### Run an agent and use its drafts

**Agent → Run** with **Wait for Completion** on returns the finished run:

```json
{
  "id": "5b1c…",
  "agentId": "a3f9…",
  "status": "COMPLETED",
  "creditsUsed": 12,
  "outputs": { "postIds": ["7a24…", "9c01…"], "designIds": [], "ideaIds": [] }
}
```

Pass input from earlier nodes with an expression in **Input (JSON)**:

```
{{ JSON.stringify({ topic: $json.topic, sourceUrl: $json.link }) }}
```

To approve the drafts from the workflow (for example after someone replies in Slack), add n8n's **Split Out** node on `outputs.postIds`, then **Post → Approve** with **Post ID** set to `{{ $json.postIds }}`.

### Comment-to-DM and a first comment for one video

Ready to import: [`examples/comment-dm-first-comment.json`](examples/comment-dm-first-comment.json) does steps 2–4 below.

Say a reel goes to Instagram and YouTube, and people who comment `GUIDE` should get your guide:

1. **Guide Page → Create** with your page, a title and the steps as blocks:
   ```json
   [
     { "type": "TEXT", "config": { "content": "## 1. Grind coarse\nAbout 80 g for 1 litre." } },
     { "type": "LINK", "config": { "title": "The grinder I use", "url": "https://example.com/grinder" } }
   ]
   ```
   Check it, then **Guide Page → Publish**. (No guide? Use **Send: A Link** in step 3 instead.)
2. **Comment-to-DM → Get Many** with **Post ID** set to the Instagram post and **Guide** set to your guide. The answer's `next` says what to do:
   - `add_rule`: pick one of the automations with `coversPost: true` and go to step 3.
   - `create_automation`: no automation watches that account yet; use **Create for a Video** in step 3. It is saved as a draft: switch it on in the Nimply app (`appUrl`).
3. **Comment-to-DM → Add Rule for a Video** with the post ID, **Keyword** `GUIDE`, a **DM Message** and **Send: A Guide Page**. The rule works as soon as the video is live.
4. YouTube and TikTok can't send DMs, so put the link in those posts' first comment instead. The answer from step 2 or 3 lists the same video's other posts in `otherPostsOfThisVideo`, each with a ready `suggestedText`. Add n8n's **Split Out** node on `otherPostsOfThisVideo`, keep the items with `canSet: true`, then run **Post → Update** with **Post ID** `{{ $json.postId }}` and **First Comment** `{{ $json.suggestedText }}`. Say "link in the first comment" in those captions. A post that is already live can't get one: `how` says what to do by hand.

### Create a carousel design

**Design → Create From Prompt** with **Format: Carousel** and **Wait for Completion** on returns the finished job. Each design has an edit link and preview images:

```json
{
  "id": "6a1f…",
  "status": "done",
  "creditsCharged": 140,
  "designs": [
    {
      "id": "d81e…",
      "name": "Autumn menu",
      "pageCount": 5,
      "editUrl": "https://app.nimply.io/…",
      "previewUrls": ["https://…/1.png", "…"]
    }
  ]
}
```

Use **Design → Estimate Credits** first, or set **Max Credits**, to cap what a run can spend.

### React to webhook events

Every **Nimply Trigger** delivery has the same envelope. Branch on `type` and read `data`:

```json
{
  "id": "evt_56e4…",
  "type": "lead.created",
  "createdAt": "2026-10-31T09:12:00.000Z",
  "workspaceId": "d838…",
  "data": {
    "lead": { "id": "…", "name": "Sara Malik", "platform": "INSTAGRAM", "stage": "NEW", "contact_email": "sara@example.com" }
  }
}
```

`post.*` events carry `data.postId`, `data.channelId`, `data.status` and, for `post.failed`, `data.error`.

## Upgrading from 0.4.x or earlier

- **Create TikTok Post** no longer has the required **Privacy Level** field. TikTok ignores it now; existing workflows keep working without changes.

## Compatibility

Requires n8n 1.x and Node.js >= 18.10.

## Resources

- [Nimply developer docs](https://developer.nimply.io/docs)
- [API reference](https://developer.nimply.io/docs/api-reference)
- [Comment-to-DM and first comment for a video](https://developer.nimply.io/docs/automations#the-same-video-on-networks-without-dms)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)

## License

[MIT](LICENSE.md)
