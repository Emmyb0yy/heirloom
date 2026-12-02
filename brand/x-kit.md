# Heirloom: X (Twitter) brand kit

Everything you need to set up and run the Heirloom account on X.
Images are in [`brand/x/`](x/). Their editable sources are in [`brand/src/`](src/).

---

## 1. Profile setup

| Field | What to enter |
|---|---|
| **Display name** | `Heirloom` |
| **Handle** (pick the first one that's free) | `@heirloomfi`, `@getheirloom`, `@heirloom_xyz`, `@heirloomlabs` |
| **Profile photo** | [`x/heirloom-pfp.png`](x/heirloom-pfp.png) (800×800) |
| **Header / banner** | [`x/heirloom-banner.png`](x/heirloom-banner.png) (1500×500) |
| **Location** | `Robinhood Chain` |
| **Website** | your domain once it's live (e.g. `getheirloom.xyz`), or the GitHub repo until then: `github.com/Emmyb0yy/heirloom` |

### Bio (pick one, each is under 160 characters)

**A. Main (recommended)**
> Gift a share. Start an heirloom. 🎁
> Wrap Robinhood Stock Tokens into a gift link anyone can open.
> $HEIRLOOM · Robinhood Chain

**B. Story**
> The first stock your kid owns should come with a note from you.
> Stock Token gift links on Robinhood Chain. $HEIRLOOM

**C. Short**
> Gift links for Robinhood Stock Tokens. Sealed until the day you choose. $HEIRLOOM

---

## 2. Pinned thread (post this first, with `post-1-introducing.png`)

**1/**
Most of us got our first share of a company from nobody.

Heirloom changes that. Wrap a slice of NVIDIA, Tesla or Apple into a gift link, add a note, and send it to someone you love.

Built on Robinhood Chain. 🧵

**2/** *(attach `post-2-how-it-works.png`)*
How it works:

Wrap: pick an official Robinhood Stock Token and an amount
Send: share one link, add a message and an opening date
Claim: they open it, see their certificate, and claim it to their wallet

**3/**
You can seal a gift until a date you pick. An 18th birthday. A graduation. Christmas 2030.

Until that day, it waits in a public on-chain vault with their name on it.

**4/** *(attach `post-3-trust.png`)*
The rules we built in:

• Until it's claimed, only you can take a gift back
• Only official Robinhood Stock Tokens, look-alikes refused
• A copied claim can't be redirected to another wallet
• We can't move, freeze or take any gift. No pause button, no withdraw button.

**5/**
The code is open source, with 27 passing tests:
github.com/Emmyb0yy/heirloom

Read it, poke at it, tell us what's wrong with it.

**6/** *(attach `post-4-token.png`)*
$HEIRLOOM is coming.

There is no contract address yet. The only official one will be posted here and on our site. We will never DM you first.

Follow along. 🎁

---

## 3. Launch posts (one or two a day)

Write in your own voice. Short beats long. Reply to people who reply to you.

**Day 1: Hello**
> gm. we're building Heirloom.
>
> gift links for Robinhood Stock Tokens. send someone a piece of a real company, with a note from you.
>
> thread below 👇 *(quote the pinned thread)*

**Day 2: The feeling** *(image: post-1)*
> imagine opening a link on your 18th birthday and finding a piece of NVIDIA your grandpa bought you in 2026.
>
> that's the whole idea.

**Day 3: How it works** *(image: post-2)*
> wrap. send. claim.
>
> three steps. no app to download for the person you're gifting. just a link.

**Day 4: Trust** *(image: post-3)*
> we built Heirloom so we can't touch your gift.
>
> no pause. no withdraw. no admin key over your tokens. the code is public: github.com/Emmyb0yy/heirloom

**Day 5: Build in public**
> today: shipped the claim page. you open a gift link, a wax seal cracks, and your certificate slides out.
>
> small details matter when it's a gift. *(attach a screen recording of the claim page)*

**Day 6: Question to the timeline**
> who would you send your first heirloom to?
>
> 👶 your kid
> 🎓 a younger sibling
> 💍 your partner
> 🫶 a friend who needs a win *(use X's poll feature)*

**Day 7: Token** *(image: post-4)*
> $HEIRLOOM is coming soon.
>
> there is no CA yet. anyone posting one before us is lying.
> official address will only be posted here + on our site. we never DM first.

**Launch day (only when YOU have deployed the token)**
> $HEIRLOOM is live.
>
> CA: `0x...` (paste it, then double-check every character against your deploy)
>
> this is the only official address. it's also on our website and pinned here.
> not financial advice. never DM first.

---

## 4. Safety rules for every post

- **Never promise profits.** No "100x", "moon", "guaranteed". Talk about the product, not the price.
- **Never post a contract address until you have deployed it yourself**, and always copy it from your own deploy, not from a DM or a reply.
- **Pin the official CA** on launch day and add it to the website the same hour.
- **Stock Tokens aren't available everywhere.** Robinhood doesn't offer them to U.S. persons, and they're restricted in some other countries. Don't tell people they can buy them; say "if you hold Stock Tokens".
- **Scammers will copy you.** Expect fake Heirloom accounts and fake tokens. Repeat "we never DM first" often.
- Add *"not financial advice"* to anything that mentions $HEIRLOOM.

---

## 5. Brand basics

| | |
|---|---|
| **Colours** | Warm black `#090807`, gold `#f0c36a` / `#ffe2a3` / `#c18b34`, wax red `#b3262e`, cream `#f6efe2` |
| **Fonts** | Geist (headlines + body), Instrument Serif *italic* (accent words), Geist Mono (small labels) |
| **Voice** | Warm, simple, a little sentimental. Lowercase is fine in posts. No jargon unless you explain it. |
| **Emoji** | 🎁 (sparingly). Avoid 🚀💎🌕, they read as "just another token". |

### Remaking an image

Open the file in `brand/src/` in a browser to see it. Ask Claude to change text or colours and re-render the PNG.
`post.html#v=1` to `#v=4` switches between the four post designs.
