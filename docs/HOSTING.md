# Hosting Friendly Party

One small program serves the pages and runs the parties. There is no database, no account and no other service to pay for. Pick one:

| | Costs | Good for | Drawbacks |
|---|---|---|---|
| [At home](#at-home) | nothing | an evening with everyone in one room | your laptop has to be on, tilt controls fall back to a stick |
| [At home, with a public link](#at-home-with-a-public-link) | nothing | friends elsewhere, tilt controls | a new address every time |
| [Render, free](#online-for-free-render) | nothing | a permanent address, up to eight parties at a time | first visit after a break takes about a minute |
| [Fly.io](#online-for-cents-flyio) | usually cents a month | a permanent address that is ready in seconds, up to thirty parties at a time | needs a credit card and a command line |

Prices were read on the providers' own pages on 1 January 2027. They change: check the links before you decide.

### What it costs in numbers

One party here is two hours with a screen and eight phones. That is 30 MB of traffic for playing, and up to 25 MB more if neither the screen nor the phones have ever opened the game. The table counts 55 MB for every party.

| Per month | 1 party | 100 parties | 1,000 parties |
|---|---|---|---|
| At home, also with a public link | nothing | nothing | not meant for this |
| Render | nothing | $0.08: the free plan and 5.5 GB of traffic, of which 5 are free | about $15: the $7 plan and 55 GB of traffic |
| Fly.io | nothing ($0.04) | nothing ($0.90) | nothing ($3.30) if they are spread over the week, about $10 with a rush on Saturdays |
| A server of your own | its rent | its rent | its rent, from about 6 € ([for example](https://www.hetzner.com/cloud/)) |

These are sums from the price lists and our measurements below, not bills. In brackets is what Fly would charge without its free $5 a month. A rush means that half of a week's parties run on Saturday evening, some 45 at once.

## At home

You need a laptop and [Node.js](https://nodejs.org) 22.12 or newer (the "LTS" download). We have tried 22 and 24.

1. Open a terminal in the game's folder. On Windows: open the folder, type `cmd` in the address bar, press Enter. On a Mac: right-click the folder, Services, New Terminal at Folder.
2. The first time only: `npm install`
3. Start it: `npm start`. The first start builds the game, which takes a moment.
4. The terminal shows two addresses. Open **On this computer** in a browser on the laptop, press **Start a party**, and connect the laptop to a big screen if you have one.
5. Phones join by scanning the code on the screen. They must be on the same Wi-Fi.

Stop with Ctrl+C. After downloading a newer version of the game: `npm install`, `npm run build`, `npm start`.

`npm install` may speak of vulnerabilities. They are in a tool that helps to build the game; nothing of it ends up in the game itself (`npm audit --omit=dev` finds none).

If phones cannot connect:

- **The firewall asks.** Allow Node.js on private networks. On Windows, check that the Wi-Fi is set to "Private network".
- **Guest Wi-Fi** in hotels, offices and some homes keeps devices apart. Use a phone's hotspot for everyone, or a public link (below).
- **A VPN** on the laptop or the phone gets in the way. Turn it off.

Browsers allow motion sensors and keeping the screen awake only on secure (https) pages. On a home address, tilt games show a stick instead and phones may dim. Nothing else is missing.

## At home, with a public link

Cloudflare's free quick tunnel gives your laptop a temporary https address. No account needed.

1. Start the game as above.
2. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/), open a second terminal and run `cloudflared tunnel --url http://localhost:3000`
3. It prints an address ending in `trycloudflare.com`. Open that address on the laptop too, not `localhost`, so the code on the screen leads there.

Cloudflare offers this for testing, without any promise that it stays up, and allows 200 open requests at once ([terms](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/)). A party of eight holds about ten. We have not tried this route ourselves yet, so try it before the guests arrive.

## Online for free: Render

1. Put the game's folder in a GitHub repository (private is fine).
2. Sign up at [render.com](https://render.com) and connect GitHub.
3. Choose New, Blueprint, pick the repository and confirm. Render reads `render.yaml` and builds the game.
4. After a few minutes your address is ready: `https://<name>.onrender.com`. Every push to the repository updates it.

What free means ([terms](https://render.com/docs/free), [traffic](https://render.com/docs/outbound-bandwidth)):

- It falls asleep after 15 minutes without players and takes about a minute to wake up. Open the page before the guests arrive. A running party keeps it awake.
- 750 hours a month, enough for one game server running all month.
- 5 GB of traffic a month, enough for about 90 parties of two hours with new guests every time, 160 with the same ones. Without a payment method the service pauses until next month when that is used up. With one, extra traffic costs $0.15 per GB.
- A tenth of a processor. We tried that limit on our own machine: with four and with eight parties at once 99 of 100 pictures were less than 17 ms late, which nobody sees. With twelve, one in a hundred came 110 ms late, and that is a visible hitch. So `render.yaml` allows ten. We have not run it on Render itself yet.
- Render may restart a free service at any time. That ends the parties on it.

The same thing without sleep and with half a processor costs $7 a month ([prices](https://render.com/pricing)): in `render.yaml` change `plan` to `0.5c-512mb` and `FP_MAX_ROOMS` to 60.

## Online for cents: Fly.io

`fly.toml` asks for the smallest machine there is and lets it sleep whenever nobody is connected. It wakes up on the next visit.

1. Create an account at [fly.io](https://fly.io) and add a card.
2. Install [flyctl](https://fly.io/docs/flyctl/install/), then run `fly auth login`
3. In the game's folder: `fly launch --copy-config --ha=false`. Choose a name and the [region](https://fly.io/docs/reference/regions/) closest to your players. Say no to databases and other extras.
4. Your address: `https://<name>.fly.dev`

To update: `fly deploy --ha=false`. Do it when nobody is playing, because it ends running parties. `--ha=false` matters: parties live in the memory of one machine, and a second machine would answer "room not found" to half of the phones. If there are two, `fly scale count 1` fixes it.

What it costs ([prices](https://docs.fly.io/about/pricing)): $0.0030 an hour while awake ($2.19 for a full month, in the cheapest US regions), $0.15 per GB a month for the stored program (about 0.2 GB, so 3 cents), $0.02 per GB of traffic to North America and Europe ($0.04 to Asia Pacific, Oceania and South America, $0.12 to Africa and India). An https address is included. With a card on file, a month that stays under $5 is free; one that goes over is [charged in full](https://docs.fly.io/about/cost-management).

How much it carries: a shared processor on Fly is guaranteed 6.25 % of a core. Unused time is saved up, 500 seconds at most, and a machine that has just woken up has 5 seconds ([details](https://docs.fly.io/machines/cpu-performance)). If its core is as fast as the one we measured on:

| Machine | Price, awake all month | Full parties with no savings left | With full savings |
|---|---|---|---|
| `shared-cpu-1x`, 256 MB (`fly.toml` as it is) | $2.19 | about 8 | 30 for an hour and a half |
| `shared-cpu-2x`, 512 MB | about $4.40 | about 16 | 50 for an hour |
| `shared-cpu-4x`, 1 GB | about $8.80 | about 32 | 75 for an hour |

We tried the smallest one's limit on our own machine, with no savings at all: with five and with eight parties 95 of 100 pictures were less than 14 ms late and one in a hundred came 75 ms late, a small hitch now and then. Thirteen were too many. The two larger ones are worked out from that, and so are their prices. Few parties save up time for many later on, so an evening that fills up slowly is no problem. Thirty parties that all start on a machine that has just woken up are one: after a minute, pictures come late. For a big event open the page a good two hours before and leave it open, or take the next size (`size` and `memory` in `fly.toml`, and `FP_MAX_ROOMS` to match). When the server falls behind, it turns away new parties, not the running ones. We have not run it on Fly itself yet.

## Any other server

Anything that runs Docker will do:

```
docker build -t friendlyparty .
docker run -d --restart unless-stopped -p 3000:3000 --name party friendlyparty
```

At home without an address of its own, open `http://<Wi-Fi address of this computer>:3000` on the big screen, not `localhost`: from inside its container the game cannot see that address and would show the phones a wrong one.

On the internet, put something in front that provides https, for example [Caddy](https://caddyserver.com) with `your.domain { reverse_proxy localhost:3000 }`, and add `-e FP_TRUST_PROXY=1` to the command above. Never run two copies behind one address.

## What we measured

`npm run load` connects a screen and eight phones per party to the real server with real sockets and lets them play. A shared four-core cloud machine at 2.1 GHz, Node 22, the finished 94 games, a game on for two thirds of the time, 1 January 2027:

| | 30 parties, ten minutes | As many as it takes |
|---|---|---|
| Parties at once | 30, with 270 connections | 366, with about 3,300 connections; the next one was turned away |
| Processor | 15 % of one core, 0.5 % per party | all of one core, 0.3 % per party |
| Memory | 61 MB empty, 146 MB at most | 411 MB |
| Traffic | 15 MB per party-hour (the goal was 80) | 13 MB |
| Smoothness: 99 % of the pictures come | less than 5 ms late | less than 19 ms late |

Of the 15 MB, 4.5 are the pictures of the games, 1.8 what happens in them, 1.6 everything for the eight phones together, and 7 the envelopes around 27 packets a second.

Since practice runs beside the rules of every game, one is on for four fifths of the time instead of two thirds. Count on a fifth more than in the table: a second measurement gave 18 MB per party-hour.

- **Over time:** two and a half hours of parties at ten times the speed, ten that stay and one new one every minute. Memory in use grows for about an hour and a half, while games are loaded for the first time, and then stays at 50 MB (213 MB taken from the system at most). Another hour and a half on the same server added nothing.
- **Full house:** whoever wants to open one more party reads "The studio is fully booked. Try again in a minute." Running parties notice nothing. The place of a party that everybody has left is free again after a minute.
- **Trouble:** phones that never read what they are sent are hung up on once 2 MB are waiting for them. 200 connections that say nothing are closed after 15 to 20 seconds, half-finished requests after a minute and a half. Parties next to them stay smooth.
- **Restart:** the picture stays, with "Lost the signal. Retuning, hang on…", until the server is back. Then the party is gone: the screen offers a new one, and phones ask for its code.
- **Idle:** with nobody connected the server does next to nothing, about 0.1 % of a core.

Compression, compared with 20 parties and a made-up game that sends more than three times as much as the real ones do on average (traffic without envelopes):

| | Processor per party | Traffic per party-hour | Peak memory |
|---|---|---|---|
| none | 0.5 % | 178 MB | 96 MB |
| the usual WebSocket compression | 0.7 % | 29 MB | 138 MB |
| ours (`server/deflate.ts`) | 0.7 % | 24 MB | 101 MB |

What a visitor downloads, measured with real pages that had nothing stored:

| | Before anything shows | Settled in the lobby | After a party of 8 games | Next visit |
|---|---|---|---|---|
| Phone | 74 KB (limit 85) | 0.3 MB | 0.3 MB | under 1 KB |
| Big screen | 180 KB (limit 200) | 2.0 MB, most of it sounds and music | 8.7 MB, 6.3 of it music | under 1 KB |
| Front page | 123 KB (limit 130) | 0.15 MB | | |

Everything there is, all music, voices and games, comes to 21 MB, so that is the most a screen can ever load.

To repeat this: `npm run load -- --rooms 30 --secs 600`, and `npm run load -- --full --rooms 400 --secs 120` for as many as it takes (about eight minutes, and the computer should have nothing else to do). To test your own server: `npm run load -- --url http://localhost:3000 --rooms 5 --secs 90`. Only do this to a server that is yours.

## Settings

All optional, as environment variables.

| | Default | |
|---|---|---|
| `PORT` | 3000 | without it, the next free port up to 3010 is used |
| `FP_MAX_ROOMS` | 300 | parties at once; new ones are refused politely beyond that |
| `FP_MAX_PER_IP` | 120 | connections from one internet address, 0 for no limit; home networks are never limited |
| `FP_TRUST_PROXY` | none | where the visitor's address is found behind a proxy: a header name (`fly-client-ip`, `cf-connecting-ip`) or the number of proxies in front (`1`). Without it, forwarded addresses are ignored |
| `FP_ORIGINS` | none | other web addresses allowed to connect, separated by commas; only needed when the pages are served from elsewhere |
| `FP_EMPTY_MINUTES` | 10 | how long a party waits after everyone has left; one minute when all places are taken |
| `FP_IDLE_MINUTES` | 25 | how long a party stays open when nobody touches anything |
| `FP_DEFLATE` | on | `off` sends everything uncompressed: slightly less processor, about seven times the traffic |

`/healthz` answers with the number of parties, memory use and whether the server keeps up.
