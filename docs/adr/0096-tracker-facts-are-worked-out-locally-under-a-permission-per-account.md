# ADR 0096: Facts from the trackers are worked out locally, under a permission per tracker and account

- **Status:** Accepted
- **Date:** 2026-12-26
- **Source:** owner decision, 26 Dec 2026 (no permalink): the brief for the personal intelligence foundation, the first of several increments

## Context

The trackers answer one question each: what is due, how long was last night, what did this month cost. The useful question crosses them: what should today look like, given all of it. A Today briefing and a day planner are meant to answer that later, and either could one day use a model.

That would be a new use of private data. Until now a tracker's values go from its source to its own page, in memory, and nowhere else. [They are kept out of chat, search and the agent](../architecture/trackers.md), because those can send what they hold to a cloud model, index it, or follow instructions found in it. Connecting a tracker was consent to read it and show it, and nothing more. Four things make a careless next step dangerous:

- Accounts change. Another window can disconnect a tracker or connect someone else's account while an answer is on its way.
- Permission changes, and the install's sign-in can end.
- A day changes. "Today" is India's, and a read can cross midnight.
- Titles and labels come from outside, so any of them could contain an instruction aimed at a model.

## Decision

**A permission of its own.** Each use needs its own yes, and none implies another:

| Use | State |
|---|---|
| Connect an account | As before, on the tracker's page |
| Contact its host | As before, [Settings > Network](../architecture/egress.md) |
| Work out facts on this install | New. Off until the owner turns on the feature and then the tracker |
| Send a summary to a cloud model | Refused. No setting allows it |
| Work in the background or unprompted | Refused. No setting allows it |
| Write to a tracker or a calendar | Refused. A confirmed gym session stays the only write, from the Gym page |

**This decision does not authorize sending any tracker information to a cloud service.** That needs its own ADR, its own switch, a preview of the exact text, and the owner's approval. The same holds for a calendar and for any write.

**Permission is for one account.** A grant names the tracker's [connection](../architecture/trackers.md) and has a random revision of its own. An account connected later has another connection, so it starts without permission. The connection id is a name to compare, never a credential.

**The backend decides.** The interface asks and shows. Policy is checked before a source is contacted, so a refusal costs no request, and again after it answered. Facts are published only if the very same grant still stands, the account is still connected, its host is still allowed and the India day has not changed. A policy that is missing or cannot be read counts as off.

**Facts, not records.** A fact is a typed value with its unit, the days it is about, a quality (recorded, corrected, calculated, pending or missing) and, per read, where and when it came from and when it expires. The set is closed: a field nobody listed is an error, not a passenger. Notes, payees, account names, row ids and credentials have no field. Unknown is never zero. No score, forecast or medical statement is made.

**Nothing is kept.** Facts are worked out for one request from one read and returned. They are not stored, cached, logged or indexed, so ending a permission leaves nothing to find and delete. Only the switches are stored, encrypted beside the accounts.

**One way in.** The tracker pages and the facts share one read function with the same lock, credential refresh and host check. There is no second adapter, and no path that skips the account or network check. A test fails if chat, the agent, plugins, search, jobs or any other module imports the trackers or the facts.

**A model gets no authority.** If one is added, it receives an approved summary as data and returns a proposal. It is given no tool that reads a tracker, no credential and no way to write. Whatever a title says, it cannot cause an action, because the component reading it has none. Every write stays a separate, visible confirmation by the owner.

## Consequences

- A briefing and a planner can be built on `current_facts` without touching credentials or adapters, and without a model.
- Every look at facts costs one request per tracker, as storing them would need an encrypted store, a retention rule and a purge for every way a permission ends. Reconsider that only with a measured need.
- Reconnecting an account, even the same one, asks for permission again.
- An installation has one owner. Every workspace, and every person with its password, shares the connections and these switches. A workspace is not a person, and this adds no separation between people.
- A change of permission elsewhere reaches a window that is showing facts within ten seconds.
