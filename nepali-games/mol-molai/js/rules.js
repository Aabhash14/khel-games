// The haggling rules: prices, offers, lies, walking away and the clock. No drawing and no text: each move changes
// the day's world and returns what happened, and main.js turns that into lines, sounds and screens.
(() => {
  'use strict';
  window.MM = window.MM || {};
  const { rand, clamp, pick, niceUp } = MM.Util;
  const { KEEPERS, KIND } = MM.Data;
  const { walkFrom } = MM.AsanMap;

  let G = null; // the day being played, made by genWorld
  const begin = (world) => { G = world; };

  const needed = () => G.list.filter((it) => !G.bought[it]);
  const earn = (id) => G.earned.add(id);

  function openListing(shop, it) {
    const ls = shop.listings[it];
    if (!ls.open) {
      const K = KEEPERS[shop.id], f = G.items[it].fair, st = G.items[it].step;
      ls.open = ls.ask = niceUp(f * ls.openK * (1 - 0.05 * G.rep), st);
      ls.pmax = ls.patience = Math.max(2, K.patience + (G.rep >= 2 ? 1 : 0) - (G.rep <= -2 ? 1 : 0));
    }
    return ls;
  }

  // The shopkeeper's real lowest price right now. Never shown to the player.
  function floorOf(shop, ls) {
    const K = KEEPERS[shop.id], fair = G.items[ls.item].fair;
    let k = ls.floorK - 0.015 * G.rep;
    if (G.minutes < shop.bohaniAt) k -= 0.07; // no first sale yet: keen to make one
    if (shop.chatted) k -= K.kind === 'chatty' ? 0.08 : 0.02;
    if (shop.mood) k -= 0.04;
    if (shop.regular) k -= 0.03;
    if (K.lateDrop) k -= K.lateDrop * clamp((G.minutes - 300) / 150, 0, 1);
    if (shop.bossCalled) k = Math.max(k, 0.95);
    return fair * Math.max(k, 0.55);
  }

  // How close this shopkeeper is to giving up on you (low) and to their real limit (band): the tells and the face show this.
  function readKeeper(shop, ls) {
    const gap = (ls.ask - floorOf(shop, ls)) / ls.ask;
    return { low: ls.patience <= Math.max(1, Math.round(ls.pmax * 0.34)), band: gap < 0.06 ? 'near' : gap < 0.16 ? 'mid' : 'far' };
  }

  function advance(m) {
    G.minutes = Math.min(G.day, G.minutes + m);
    for (const s of G.shops) {
      while (s.sales.length && s.sales[0] <= G.minutes) {
        s.sales.shift();
        if (s.stock > 0) { s.stock--; G.news.push(s); }
      }
    }
  }

  function note(shop, it, price, kind = 'quote') {
    const e = G.notes.find((n) => n.item === it && n.shop === shop.id && n.kind === kind);
    if (e) e.price = Math.min(e.price, price);
    else G.notes.push({ item: it, shop: shop.id, price, kind });
  }

  function deal(shop, ls, p) {
    const K = KEEPERS[shop.id], fair = G.items[ls.item].fair, f = floorOf(shop, ls);
    const first = G.minutes < shop.bohaniAt;
    G.money -= p;
    if (first) { shop.bohaniAt = G.minutes; earn('bohani'); }
    shop.regular++;
    if (K.stock) shop.stock = Math.max(0, shop.stock - 1);
    G.bought[ls.item] = { shop: shop.id, price: p, open: ls.open };
    if (p <= ls.open * 0.55) earn('half');
    if (K.kind === 'cunning' && p <= f * 1.03) earn('sahu');
    if (ls.item === 'goat') earn('goat');
    let kindNote = null;
    if (K.kind === 'kind') {
      if (p >= fair && !G.kindDone) { G.kindDone = true; G.rep = Math.min(3, G.rep + 1); earn('kind'); kindNote = 'full'; }
      else if (p < fair * 0.9) { G.rep = Math.max(-3, G.rep - 1); kindNote = 'low'; }
    }
    return { t: 'deal', p, first, kindNote, firstPrice: ls.rounds === 0 && p >= ls.open };
  }

  function coreQuote(shop, it) {
    const ls = openListing(shop, it), first = !ls.seen;
    ls.seen = true;
    advance(first ? 2 : 1);
    if (ls.returning) { ls.returning = false; ls.ask = Math.min(ls.open, niceUp(ls.ask * 1.05, G.items[it].step)); }
    note(shop, it, ls.ask);
    if (!ls.hist.length || ls.hist[ls.hist.length - 1].p !== ls.ask) ls.hist.push({ me: false, p: ls.ask });
    return { first, p: ls.ask };
  }

  function coreOffer(shop, ls, o) {
    const K = KEEPERS[shop.id], k = KIND[K.kind], it = G.items[ls.item], st = it.step;
    advance(4);
    G.stats.offers++;
    if (o >= ls.ask) return deal(shop, ls, ls.ask);
    const prev = ls.lastOffer, lowered = prev > 0 && o < prev;
    if (lowered) ls.patience -= 1;
    ls.lastOffer = o;
    if (K.kind === 'naive' && !shop.bossCalled && o < it.fair * 0.78) {
      shop.bossCalled = true;
      ls.patience -= 1;
      const f2 = floorOf(shop, ls);
      ls.ask = Math.max(niceUp(f2, st), Math.min(ls.ask, niceUp(it.fair * 1.1, st)));
      ls.rounds++;
      note(shop, ls.item, ls.ask);
      return { t: 'boss', p: ls.ask, lowered, prev };
    }
    const f = floorOf(shop, ls);
    if (o >= f) {
      let ch = k.acc + 0.1 * ls.rounds + (o >= f * 1.06 ? 0.25 : 0) + (o >= (ls.ask + f) / 2 ? 0.2 : 0);
      if (lowered) ch -= 0.2;
      if (Math.random() < ch) return deal(shop, ls, o);
      let na = niceUp(o + (ls.ask - o) * 0.45, st);
      if (na >= ls.ask) na = ls.ask - st;
      if (na <= o) return deal(shop, ls, o);
      ls.ask = na; ls.rounds++;
      note(shop, ls.item, na);
      return { t: 'counter', p: na, lowered, prev, final: false, fake: K.kind === 'cunning' && Math.random() < 0.3 };
    }
    const insult = o < f * 0.7;
    ls.patience -= insult ? 2 : 1;
    if (ls.patience <= 0) return kick(shop, ls);
    const c = k.conc * (insult ? 0.4 : 1) * (1 + 0.1 * Math.min(ls.rounds, 4));
    const target = niceUp(f, st);
    let na = Math.max(target, niceUp(ls.ask - (ls.ask - f) * c, st));
    const stuck = na >= ls.ask;
    if (stuck) na = ls.ask;
    ls.ask = na; ls.rounds++;
    note(shop, ls.item, na);
    const atFloor = na - f < st;
    let final = false, fake = false;
    if (atFloor) final = K.kind === 'poker' ? Math.random() < 0.5 : true;
    else if (K.kind === 'cunning') fake = Math.random() < 0.3;
    return { t: insult ? 'insult' : 'counter', p: na, o, lowered, prev, final, fake, stuck };
  }

  function kick(shop, ls) {
    shop.kickedUntil = G.minutes + 60;
    ls.ask = ls.open; ls.patience = Math.ceil(ls.pmax / 2); ls.lastOffer = 0;
    return { t: 'kick' };
  }

  // Who would you name as having quoted lower? A real quote if you have one, otherwise someone else who sells it.
  function pickCite(shop, it, n) {
    const real = G.notes.filter((q) => q.item === it && q.shop !== shop.id && q.kind !== 'tip' && q.price <= n).sort((a, b) => a.price - b.price);
    if (real.length) return { other: G.shops.find((s) => s.id === real[0].shop), truth: true };
    const quoted = G.notes.filter((q) => q.item === it && q.shop !== shop.id && q.kind !== 'tip').sort((a, b) => a.price - b.price);
    if (quoted.length) return { other: G.shops.find((s) => s.id === quoted[0].shop), truth: false, known: true };
    const others = G.shops.filter((s) => s !== shop && s.sells.includes(it));
    return { other: others.length ? pick(others) : null, truth: false, known: false };
  }

  function coreBluff(shop, ls, n, cite) {
    const K = KEEPERS[shop.id], it = G.items[ls.item], st = it.step;
    advance(4);
    shop.bluffs++;
    if (!cite.truth) {
      const p = K.susp * 0.8 + Math.max(0, (0.9 * it.fair - n) / it.fair) * 1.5 + (cite.known ? 0 : 0.12) + 0.12 * (shop.bluffs - 1) - 0.04 * G.rep;
      if (Math.random() < clamp(p, 0.05, 0.95)) {
        G.stats.caught++;
        earn('caught');
        ls.patience -= 1;
        ls.ask = Math.min(ls.open, niceUp(ls.ask * 1.06, st));
        const loss = K.gossip ? 2 : 1;
        G.rep = Math.max(-3, G.rep - loss);
        if (ls.patience <= 0) { kick(shop, ls); return { t: 'caught', kick: true, loss }; }
        note(shop, ls.item, ls.ask);
        return { t: 'caught', loss };
      }
      G.stats.lies++;
      if (G.stats.lies >= 3 && !G.stats.caught) earn('liar');
    }
    const f = floorOf(shop, ls);
    ls.rounds++;
    if (n >= f) {
      ls.ask = Math.min(ls.ask, niceUp(K.kind === 'cunning' ? n + st : n, st));
      note(shop, ls.item, ls.ask);
      return { t: 'match', p: ls.ask, n };
    }
    ls.ask = Math.max(niceUp(f, st), Math.min(ls.ask, niceUp(f + (ls.ask - f) * 0.2, st)));
    note(shop, ls.item, ls.ask);
    return { t: 'no', p: ls.ask, n };
  }

  function coreWalk(shop, ls) {
    const K = KEEPERS[shop.id], st = G.items[ls.item].step, f = floorOf(shop, ls);
    advance(1);
    const can = ls.ask - f >= st * 2 && !ls.calledBack;
    const p = K.callback + (G.minutes < shop.bohaniAt ? 0.2 : 0) + (G.minutes > 390 ? 0.15 : 0) - (ls.rounds === 0 ? 0.3 : 0);
    if (can && Math.random() < p) {
      ls.calledBack = true;
      ls.ask = niceUp(f + (ls.ask - f) * rand(0.3, 0.6), st);
      note(shop, ls.item, ls.ask);
      earn('callback');
      return { t: 'callback', p: ls.ask };
    }
    // Nobody called you back. Come back later and they know you want it.
    ls.returning = true;
    ls.floorK = Math.min(1.02, ls.floorK + 0.03);
    return { t: 'leave' };
  }

  function coreChat(shop) {
    advance(12);
    shop.chatted = true;
    for (const ls of Object.values(shop.listings)) if (ls.open) ls.patience = Math.min(ls.pmax + 1, ls.patience + 1);
    return { noBohani: G.minutes < shop.bohaniAt };
  }

  function coreAccept(shop, ls) {
    advance(2);
    if (ls.ask > G.money) return { t: 'poor' };
    return deal(shop, ls, ls.ask);
  }

  const walkMin = (shop) => walkFrom(G.tole, G.pos, shop);
  function routeMinutes(list) {
    let tole = G.tole, pos = G.pos, m = 0;
    for (const s of list) { m += walkFrom(tole, pos, s); tole = s.tole; pos = s.pos; }
    return m;
  }
  const soldOut = (s) => !!KEEPERS[s.id].stock && !s.stock;
  const useful = (s) => s.sells.some((it) => needed().includes(it)) && !soldOut(s);

  MM.Rules = {
    begin, needed, earn, openListing, floorOf, readKeeper, advance, note, pickCite,
    coreQuote, coreOffer, coreBluff, coreWalk, coreChat, coreAccept, walkMin, routeMinutes, soldOut, useful,
  };
})();
