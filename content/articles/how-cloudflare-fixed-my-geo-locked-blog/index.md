---
title: "How Cloudflare Fixed My “Geo-Locked” Blog"
date: 2025-11-25
tags: [cloudflare, dns, networking]
summary: "I could barely open my own Hashnode blog from Nigeria without a VPN. Moving DNS to Cloudflare got me back in, though the original failure was harder to pin down."
draft: false
---

Back when I hosted my blog on Hashnode, I could barely visit my own page from Nigeria without a VPN. This started after I connected my own domain. I’d followed the setup instructions, so for a while I figured Hashnode was down or something. Except that when I switched on the VPN, there was my blog.

![A spinner above the message “We’re verifying your browser”](./figure-1.png)

I’d been learning about DNS at work, mostly because things kept breaking and I had to figure out why. When AWS and Cloudflare had outages, I could actually follow the explanations. I’d especially enjoyed reading [Cloudflare’s account of its November 18, 2025 outage](https://blog.cloudflare.com/18-november-2025-outage/). I didn’t expect to be looking them up again over my own blog.

Hashnode appeared to be serving the blog from Vercel. From my connection, even `curl https://blog.theolujay.dev` would just sit there. With the VPN on, my traffic usually came out in the US and the page loaded. That’s why it *felt* geo-locked. It didn’t tell me anyone was blocking Nigeria, just that the same URL worked over a different connection.

I wasn’t about to ask Hashnode or my ISP to move the world for me just because I was starting to write again. What I *could* change was the DNS for my domain. Down the rabbit hole I went, reading about Cloudflare and this whole [“Connectivity Cloud” concept](https://blog.cloudflare.com/welcome-to-connectivity-cloud/).

Namecheap was both my registrar and my DNS provider. I kept the domain there, added it to Cloudflare, then replaced the nameservers in Namecheap’s domain settings with the ones Cloudflare gave me. Once the change took effect, I tried the blog again from Nigeria, this time with the VPN off. It loaded.

![Cloudflare’s dashboard showing theolujay.dev marked Active](./figure-2.png)

One distinction I wish I’d understood sooner: changing nameservers changes who answers DNS queries. It doesn’t, by itself, put Cloudflare between my browser and Hashnode. That depends on the blog record’s [proxy status](https://developers.cloudflare.com/dns/proxy-status/). With a DNS-only record, my browser still connects directly to the host. With a proxied record, it connects to Cloudflare instead, and Cloudflare can fetch the page from the host.

So was it my ISP, DNS, or the route to Vercel? A stalled `curl` request wasn’t enough to say. What I do know is that after the switch, I could finally read my own blog without first pretending to be in the US.
