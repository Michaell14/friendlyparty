# Hosting Friendly Party

One small program serves the pages and runs the parties. There is no database, no account and no other service to pay for. Pick one:

| | Costs | Good for | Drawbacks |
|---|---|---|---|
| [At home](#at-home) | nothing | an evening with everyone in one room | your laptop has to be on, tilt controls fall back to a stick |
| [At home, with a public link](#at-home-with-a-public-link) | nothing | friends elsewhere, tilt controls | a new address every time |
| [Render, free](#online-for-free-render) | nothing | a permanent address, one or two parties at a time | first visit after a break takes about a minute |
| [Fly.io](#online-for-cents-flyio) | usually cents a month | a permanent address that is ready in seconds, many parties | needs a credit card and a command line |

Prices were read on the providers' own pages on 31 December 2026. They change: check the links before you decide.

## At home

You need a laptop and [Node.js](https://nodejs.org) 22.12 or newer (the "LTS" download).

1. Open a terminal in the game's folder. On Windows: open the folder, type `cmd` in the address bar, press Enter. On a Mac: right-click the folder, Services, New Terminal at Folder.
2. The first time only: `npm install`
3. Start it: `npm start`. The first start builds the game, which takes a moment.
4. The terminal shows two addresses. Open **On this computer** in a browser on the laptop, press **Start a party**, and connect the laptop to a big screen if you have one.
5. Phones join by scanning the code on the screen. They must be on the same Wi-Fi.

Stop with Ctrl+C. After downloading a newer version of the game: `npm install`, `npm run build`, `npm start`.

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
- 5 GB of traffic a month, roughly 80 hours of play. Without a payment method the service pauses until next month when that is used up. With one, extra traffic costs $0.15 per GB.
- A tenth of a processor. We tried four parties at once in a container with that limit: playable, with small hitches (one picture in a hundred came 70 ms late or worse, even with a game on only a third of the time). Two parties were no smoother, so expect a hitch now and then. For more than one or two parties take a paid plan.
- Render may restart a free service at any time. That ends the parties on it.

The same thing without sleep and with a bigger share of a processor starts at $7 a month ([prices](https://render.com/pricing)): change `plan` in `render.yaml`.

## Online for cents: Fly.io

`fly.toml` asks for the smallest machine there is and lets it sleep whenever nobody is connected. It wakes up on the next visit.

1. Create an account at [fly.io](https://fly.io) and add a card.
2. Install [flyctl](https://fly.io/docs/flyctl/install/), then run `fly auth login`
3. In the game's folder: `fly launch --copy-config --ha=false`. Choose a name and the [region](https://fly.io/docs/reference/regions/) closest to your players. Say no to databases and other extras.
4. Your address: `https://<name>.fly.dev`

To update: `fly deploy --ha=false`. Do it when nobody is playing, because it ends running parties. `--ha=false` matters: parties live in the memory of one machine, and a second machine would answer "room not found" to half of the phones. If there are two, `fly scale count 1` fixes it.

What it costs ([prices](https://docs.fly.io/about/pricing)): $0.0030 an hour while awake ($2.19 for a full month, in the cheapest US regions), $0.15 per GB a month for the stored program (about 0.2 GB, so 3 cents), $0.02 per GB of traffic to North America and Europe ($0.04 to Asia Pacific, Oceania and South America, $0.12 to Africa and India). An https address is included. With a card on file, the free plan covers the first $5 of usage each month.

| Per month | Awake | Traffic | Before the $5 allowance |
|---|---|---|---|
| A party every weekend, 3 hours each | 13 h | 0.8 GB | about $0.10 |
| 100 hours of parties | 100 h | 6 GB | about $0.45 |
| 1,000 hours of parties, awake all month | 730 h | 60 GB | about $3.50 |
| 3,000 hours of parties, awake all month | 730 h | 180 GB | about $6 |

This counts 60 MB per party-hour: 40 MB measured for playing, the rest for pages and music.

A shared processor on Fly is guaranteed 6.25 % of a core and saves up unused time for busy moments ([details](https://fly.io/docs/machines/cpu-performance/)). If its core is as fast as the one we measured on, that carries about nine full parties around the clock, and several dozen for the half hour that the savings last. We have not run it on Fly itself yet. When it falls behind, the server turns away new parties before the running ones suffer. The next step up is `size = "shared-cpu-2x"`.

## Any other server

Anything that runs Docker will do:

```
docker build -t friendlyparty .
docker run -d --restart unless-stopped -p 3000:3000 --name party friendlyparty
```

Put something in front that provides https, for example [Caddy](https://caddyserver.com) with `your.domain { reverse_proxy localhost:3000 }`, and add `-e FP_TRUST_PROXY=1` to the command above. Never run two copies behind one address.

## What we measured

`npm run load` connects a TV and eight phones per party to the real server with real sockets and lets them play. A shared four-core cloud machine, Node 22, a stand-in action game with eight players and 24 moving objects on screen 84 % of the time, 31 December 2026:

| 40 parties at once, 360 connections | |
|---|---|
| Processor | 27 % of one core, 0.7 % per party |
| Memory | 51 MB empty, 106 MB at most (114 MB in a second run with the memory limit from the Dockerfile) |
| Traffic | 27 MB per party-hour, about 40 with network overhead (the goal was 80) |
| Smoothness | 30 pictures a second; 99 % arrive within 57 ms of the one before |

Compression, compared with 10 parties (traffic without network overhead):

| | Game on screen | Processor per party | Traffic per party-hour | Peak memory |
|---|---|---|---|---|
| none | 81 % | 0.78 % | 210 MB | 95 MB |
| the usual WebSocket compression | 82 % | 1.84 % | 41 MB | 106 MB |
| ours (`server/deflate.ts`) | 61 % | 0.88 % | 21 MB | 93 MB |

The last run spent less time in games, which flatters its traffic; the first table is the fairer figure. The finished games will differ from the stand-in, so run the test again with them. A TV downloads about 2 MB for its first lobby and up to 19 MB of music and voices over a long party, a phone 0.2 MB; later visits use the browser's cache. With nobody connected the server does next to nothing: about 0.1 % of a core.

To test your own server: `npm run load -- --url http://localhost:3000 --rooms 5 --secs 90`. Only do this to a server that is yours.

## Settings

All optional, as environment variables.

| | Default | |
|---|---|---|
| `PORT` | 3000 | without it, the next free port up to 3010 is used |
| `FP_MAX_ROOMS` | 300 | parties at once; new ones are refused politely beyond that |
| `FP_MAX_PER_IP` | 120 | connections from one internet address, 0 for no limit; home networks are never limited |
| `FP_TRUST_PROXY` | none | where the visitor's address is found behind a proxy: a header name (`fly-client-ip`, `cf-connecting-ip`) or the number of proxies in front (`1`). Without it, forwarded addresses are ignored |
| `FP_ORIGINS` | none | other web addresses allowed to connect, separated by commas; only needed when the pages are served from elsewhere |
| `FP_EMPTY_MINUTES` | 10 | how long a party waits after everyone has left |
| `FP_IDLE_MINUTES` | 25 | how long a party stays open when nobody touches anything |
| `FP_DEFLATE` | on | `off` sends everything uncompressed: slightly less processor, about seven times the traffic |

`/healthz` answers with the number of parties, memory use and whether the server keeps up.
