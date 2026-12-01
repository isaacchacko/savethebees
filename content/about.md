# About

I'm an engineer from Texas A&M interested in making diegetic software experiences[^diegetic] for both devs and users.

[^diegetic]: The way I use "diegetic" here is a bit unorthodox. I hear "diegetic experiences" most from videogames, where it's common for developers to use too much "yellow paint" to explicitly indicate to the player what to do, rather than having the game explain itself naturally. In the same vein, I like writing experiences that are intuitive to use, and systems that are intuitive to develop next to and on top of: self-commenting code, self-healing user experiences, breadcrumbing, etc. For example, a simple, concise feature vocabulary tends to lead to simple, concise features.

::choose I care about

## Software

My not-so-unique take: CS is the study of solving problems. SWE is the process of solving problems. Similar yet different.

In CS, when you can't solve a problem, you reduce it to one you can, and prove the reduction holds. In SWE, real-life reductions like these are inevitably lossy, meaning that there are always tradeoffs to your abstraction, no matter how you slice or reduce your problem. That's why choosing your abstraction is the most pivotal moment in a problem/problem solver's relationship, and where I derive the most joy.

::details I want an example

Say you're building a shop. An order is either paid or it isn't, so the orders table gets an **is_paid** column, and checkout flips it to true. Simple, and it works for months.

Then the business changes. Customers want to pay in installments. Support needs to refund half an order. Finance wants to know when money actually moved.

**is_paid** can't say any of that, so it grows friends: **amount_paid**, **is_partially_paid**, **refunded_amount**, **refunded_at**. Every new case is another column, and every query has to remember how they combine. Bugs live in the gaps, like an order that's somehow both refunded and paid.

The columns weren't the problem; the abstraction was. "Paid or not" reduced payments to a yes or no, and that reduction threw away the part that mattered: money moves in pieces, over time. A **payments** table, one row per movement of money (positive for a charge, negative for a refund), models that directly. Whether an order is paid becomes something you ask (do its payments add up to its total?) instead of something you store.

The tradeoff: "is it paid?" is now a sum instead of a single read. That's the lossy part, and here it's worth it.

::end

To me, striving for the perfect abstraction is striving for elegant design, where succeeding is evidence that you understood the whole problem, from the minutiae to the big picture. Experience in trying and failing to achieve elegant design is taste.

AI writes a lot of my code now, and eventually it'll be able to do just about anything without me holding its hand. But IMO taste is still on the developer. While a model will reach for the average of good, the average of good will never beat the taste of great.

I could be wrong, we'll see lol.

## Goals

Rant coming soon.

## Trains

Rant coming soon.
