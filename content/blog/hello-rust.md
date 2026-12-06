---
date: 2026-12-05
description: It's rustin' time
---

# Hand coding and Rust

![Timelapse of me hand coding donut.c in Rust, set to No Time for Caution](/videos/timelapse-2026-12-05.mp4)

Today I decided to hand code, which is rare for me. I'd never made [donut.c](https://www.a1k0n.net/2006/09/15/obfuscated-c-donut.html) before, and I'd never written Rust before, so I thought "why the hell not!"

Ironically, the inspiration was a lack of motivation to use AI. I wanted to feel less like a meat proxy, and I had undeniable envy watching [hayyoth](https://www.youtube.com/@hayyoth-org) on YouTube spawn a webcam, pop open vim, smoke his cig, and hammer out random bullshit.

[![hayyoth smoking while writing C in vim](/images/hayyoth-smoking.webp "hayyoth, building cal in C")](https://www.youtube.com/watch?v=xRZHl1B8wFc&t=200s)

I originally wanted to challenge myself to use no AI at all, but a) I'm too used to Gemini in Google search, and b) I didn't have it in me to debug the code when it failed silently, so I slammed the whole thing into Claude. To cut myself some slack, I did tell Claude to only give me a hint! To not cut myself some slack, I did copy a few magic-number lines from Claude to make the donut fit my screen better. Outside of that, I leaned on the wonderful [Rust docs](https://doc.rust-lang.org/book/) and, of course, the [donut.c explanation](https://www.a1k0n.net/2011/07/20/donut-math.html). I refrained from reading the code snippets at the bottom of that page, which cost me some critical detail that isn't in the prose above them (partly why I had to plead with Claude!).

It's been a while since I've done any graphics work, but a) stuff comes back, and b) this stuff ain't that hard to reason about. In hindsight, I should've realized I wasn't going to learn much Rust from this, since the donut doesn't exercise much that's Rust-specific. I did like that C++'s `std::int32_t` is just `i32`, so smart. I also kind of liked that Rust doesn't implicitly cast my numbers, although it took me aback at first. And whoever made Rust must have been genuinely allergic to using more characters than needed.

I recorded the whole thing, minus the start (before I'd vibe coded my webcam overlay) and ~20 minutes where I went out for a pastry and the recording stopped because my screen locked. I lazily slapped on [No Time for Caution](https://en.wikipedia.org/wiki/Interstellar_(soundtrack)), so the audio timing isn't satisfying, I fear.
