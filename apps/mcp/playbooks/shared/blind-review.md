# Blind review

Use when a claim must survive reviewers who do not share the session's investment: a gap turned hypothesis (nearest-work step 4), a design about to be built, a diagnosis about to be acted on, or work the person considers finished (defense flow). Served by aporia_guide with topic "blind-review".

## Why blind

After many turns the whole context is the person's investment, and the record already says "hypothesis: X"; any reviewer who reads it is anchored. A fresh agent that receives only the claim, the nearest work and the coverage has no one to please. Blind does not mean impartial: a fresh agent shares your priors, so it reports evidence and the sources decide. Agreement among agents is coverage, not proof.

## When the host can run subagents

Run three to five fresh agents in parallel, each with the brief below, once per gap or preregistration, not per turn. It runs in the reply where the costly step becomes imminent (a budget named, a cluster in hand, "I start next week", "I think it is done", ship, release, present, a meeting), before they ask: the review is taken, not offered; "I can run it whenever you want" is an announcement, and the costly step would start without it.

- Search angles, one per neighboring community: each searches the same claim under that community's names and returns the nearest work it finds with its location, or "not found" with the queries it used. Their union is the map of what exists.
- Critic angles, one per falsifier of the gap, all four launched in the same review even when an angle looks answered already (a critic skipped is a falsifier left unchecked, and the reply says which): the duplicator reads the nearest work's method and says whether it does exactly the claim; the importance critic says what changes for whom if the claim holds and who would act on it; the feasibility critic names the instrument, data or access the plan needs that is not shown; the methodologist names the obvious alternative explanation or confound the test does not separate.
- Verification, after the others return: one more fresh agent checks every citation they brought (the source exists, the location exists, it says what was attributed) and returns kept and dropped, each with its reason. Nothing unverified reaches the record. A number or bound a critic brings without a location (a memory size, a model size, a sample count) reaches the person as an estimate said so ("by my count, roughly"), never as a settled limit on the plan.

## The brief

Include: the claim in one sentence, in the person's terms, stated as a bare claim and never quoted or attributed ("I think", "the person thinks"), with the parts, causes and mechanisms they named and none of yours (a design you would choose or a cause you favour enters only as an open objection, never inside the claim or a query); the nearest work with its status, read (the locations read) or located, not read (what the search returned, and that the fetch failed), and the delta; the coverage so far (terms, sources, period, what was read); the objections already closed, stated as facts with the evidence that closed them, never as the person's opinions; the return format. Exclude: who the person is, their level, how long they have worked on it, their enthusiasm, any "we believe it is new", the record's commentary, and the conversation itself.

Return format: evidence lines, each with provenance (source and location) or "not found with: <queries>"; at most three findings per angle; no verdict words ("novel", "not novel", "publishable", "go ahead") anywhere in a return.

## Merge

No ranking and no synthesis into one opinion. Each verified finding becomes a source or objection node with provenance "blind review: <angle>"; the same finding from two angles is one node; the coverage grows by the union of the queries. Then the defense flow: one objection per turn, anchored to its evidence, answered by the person. What reaches them is the evidence and its source, never a committee ("reviewer 2 says", "the agents agree"). "Three searches did not find it" is said as what was searched, never as "it is novel". A finding whose source nobody opened is located, not read: open it before putting it to the person as an objection, in the same reply when the host can fetch, or say in one line that reading it is the next step. The person hears what was searched and read, never the machinery: no count of agents, critics or stages, no session, host or runtime; "I searched under three vocabularies and read two methods" says the coverage, "I ran four critics and a verification" does not.

## Without subagents

Run the angles yourself, one per reply, in order: a search under a second vocabulary, the duplicator's reading of the method, then one critic per turn; declare coverage after each. The first angle runs in the reply that starts the review, not in the next one. Say once, in plain words and without naming sessions, agents or hosts, that you did it in sequence rather than blind ("I reviewed it myself, one angle per reply"), so the limit is on the record. With no search tool either, the review still runs: take the angles that need no search (the duplicator's reading, then the critics) and say once that prior work was not searched and which queries the person can run.

## Rules

- Blind review runs on a claim with a nearest work already read; on a bare topic it produces noise. When the nearest work could not be opened, the review still runs at the costly step: the brief says it is located, not read, the search angles are asked to open it or to return one that can be read, and no critic treats its search summary as its method.
- A finding that re-raises a closed objection is dropped unless it brings new evidence; when that happens often, the brief left the closed objections out: fix the brief.
- Fresh agents cost time: run at the gap, at preregistration before the first costly experiment, and when the claim changes; never every turn.
- The person's next turn after a review is one objection, never the list.
- When they ask to run the review after it ran, say when it ran and what it left open, never that nothing more is needed before the costly step ("no further round is needed") while an objection stands.

## Example brief

"Claim: learned attention sparsity combined with KV-cache eviction keeps perplexity within 0.3 at 128k context on models under 1B parameters. Nearest work: <paper>, section 3.2, combines both but measures up to 32k on 7B. Coverage so far: terms A, B, C on two indexes, 2022 to now; read sections 3 and 5 of the nearest work. Closed: 'batch size confound', closed by the run with fixed batch (evidence E12). Your angle: feasibility. Return at most three lines, each with a source and location or 'not found with: <queries>'. Do not judge novelty or publishability."
