# Behind The AI Bill: new niche, world tech news in easy words

Owner order, 1 Jan 2027: the channel name can stay, the niche becomes the latest worldwide news about AI, cyber security and any
tech. Sources: his seven websites plus YouTube research. Status: **research done, tools built and switched off. Nothing live changes
before the owner says yes.**

## What the research says (1 Jan 2027)

**What gets watched.** Our own look at YouTube (GitHub run 53172370227, usual views per long video):

| Channel | Usual views | Long videos a week | What they do |
|---|---|---|---|
| Fireship | 1.97M | 2.7 | one story, 5.7 minutes |
| ColdFusion | 994k | | one story, deep |
| TechLinked | 540k | 3 | known hosts, news show |
| AI Search | 343k | | AI news |
| Matt Wolfe | 162k | | AI news, known face |
| AI Explained | 105k | 0.6 | one story, careful |
| Seytonic | 100k | 0.4 | hacking stories |
| AI Daily Brief | 8k (590k subscribers) | 5.8 | daily news reading |
| Cybernews | 5k | | company news |
| System Sync (our style model) | 1k long, 4.6k Shorts | | 3,410 subscribers since October |

1. The winners explain ONE story. Daily headline reading is the weakest kind, even with 590k subscribers.
2. Strong subjects: "what does this mean for me", scams and hacks that can hit anybody, a big AI release. Weak: company data leaks, chip
   export rules, law.
3. The top search results are mostly big broadcasters. No view number can be promised.

**Money.** One seller of YouTube data ([OutlierKit](https://outlierkit.com/resources/youtube-news-channel-rpm/), only 8 channels, so a
hint and not proof): news earns about $5 to $13 per 1,000 views from rich countries, $1 to $3 from a mixed audience, mostly in the first
week. Of 8 faceless AI news channels, 2 still earn. So a news video gets old quickly; the finished "how it works" videos do not.

**YouTube's rules.** [Not paid](https://support.google.com/youtube/answer/1311392): content that only reads out material somebody else
wrote, and videos made from one template with little difference. Drawings and AI help with the script do
[not need a label](https://support.google.com/youtube/answer/14328491); realistic fake scenes do, and we make none.

**The seven websites.**

| Site | How we read it | New stories | Use |
|---|---|---|---|
| aiexplorershub.com | RSS | daily | finder; names its original reports |
| cyberstack.org/dailystack | page | about 38 a day | finder for cyber; links to the original |
| openai.com/news | RSS | several a week | original |
| huggingface.co/blog | RSS | several a week | original, often for programmers |
| deepmind.google/blog | RSS | about weekly | original |
| anthropic.com/news | page | 2 to 4 a week | original |
| ai.meta.com/blog | page | newest 27 July 2026 | original, quiet now |

## How the channel will be

- **Promise to the viewer:** "Tech news in easy words." One story a video, our drawings, and always "what this means for you".
- **Subjects:** AI about 40%, cyber attacks and scams 30%, robots, chips and big tech 20%, tech rules and your rights 10%.
- **Long video:** Thursday, the biggest story of the week, 8 to 10 minutes.
- **Shorts:** first on the days the panel has now; four a week once ten have been checked. Made on the same day.
- **Look, voice, thumbnails:** unchanged (light drawings, Achird voice, no people or animals).
- **No good story that day:** a finished "how it works" script is used. Never a weak or doubtful news story.
- **Name:** fits AI news well, cyber news less. Kept, as the owner said.

## Rules (EARS)

- **NW1** When the finder runs, the system shall read the seven sites, and a site that does not answer shall not stop the others.
- **NW2** The system shall keep only stories of the last 72 hours for a Short and of the last 7 days for a long video. A story without a
  date is not used.
- **NW3** The system shall not use: deaths, war, crime victims, elections and politicians as the subject, share tips, private leaked data, how to attack
  something, rumours, adverts, job news and programmer release notes.
- **NW4** When several sites carry the same story, the system shall count it once and rank it higher.
- **NW5** The system shall take facts word for word from the original article, never from the headline alone. It shall read at least one
  article. With only one publisher, the script shall say who says it ("OpenAI says").
- **NW6** If a page's robots.txt forbids reading or the page does not answer, then the system shall leave that page out.
- **NW7** The script shall hold no number and no name that is not in the facts, and never more than 10 words in a row from a source. A second
  check shall compare every sentence with the facts; if it finds a wrong one or does not answer, the script is not used.
- **NW8** The script shall tell one story and say what it means for the viewer. It shall not say "today", "yesterday" or "breaking", because the video may be
  seen later.
- **NW9** The system shall never tell the same story twice.
- **NW10** If no story passes, then the system shall return nothing, and the channel uses a finished script.
- **NW11** The description shall name and link the sources.
- **NW12** While the owner has not said yes, nothing of this shall be connected to the daily job.

## Parts

`channels/yt-bot/news/` (this channel's own folder, no shared code): `sources.mjs` (read the sites), `pick.mjs` (leave out, join, rank),
`facts.mjs` (read the articles), `write.mjs` (the Short), `try.mjs` (run by hand, uploads nothing).
The long news video and the connection to the daily job come after the owner has seen the sample and said yes.

## Steps after the yes

1. New channel text and tagline. 2. Connect Shorts only, look at the first three before they go public. 3. Long news video as a private
test. 4. After four weeks compare the views of news with "how it works" videos and keep what wins.

## Risks, said plainly

News gets old in about a week. A wrong fact in the news hurts more than in an explainer, so many days will give no story. Big
channels are faster. Changing the niche can lower views for some weeks, because YouTube has to find a new audience.
