# Economy

Coins are the currency. A defeated enemy drops a pile of coins that flies out of it on an arc — up, then down — and lands on the platform beneath it, in an evenly spaced slot about where it fell; a pile is worth more on higher floors — its value follows the same exponential curve over the enemy's level as its HP — and each pile rolls 80–100% of that. It shows as one to three stacked coins by its value. Stand beside a pile and press **X** to pick it up (piles within about a body-width of you, at your feet). Elites and bosses leave several piles. Uncollected piles vanish after five minutes, breathing away with a slow fade over their last half-minute; leaving the floor leaves them behind. Coins and drops are local to each player, like enemies.

## Mob loot

A kill can also leave the game's three kinds of loot — a trophy, a piece of gear, or a potion — each rolled on its own, so one kill can drop several, and each rarer than the last: trophies are the common find, potions the uncommon one, gear a rare drop. Every mob leaves its own trophies; gear and potions come from the game's shared pools, and a piece of gear is made for the mob that drops it. An item's chance is its kind's rate divided by the item's own rarity, and a boss's kill — or an invasion's — multiplies every rate. A dropped potion's tier is aimed at your level, not the mob's.

Trophies are a second source of gold beside the pile: a mob's loot is priced off the coin pile a mob of its level drops, worth a few times that pile. Powders and scrolls have their own economy — see [scrolling](../scrolling/spec.md).

## Treasure chests

Now and then a hunting floor holds a chest, standing where a mob group could. Up beside it opens it: it spills a small pile of gear made for the floor's mobs, scrolls, or the floor's own mobs' loot, fanned out on the ground like a kill's drops. A floor that held a chest holds none for a while, so chests can't be farmed by walking in and out.

## Carrying

The bag holds thirty slots, one item each; the equipped weapon and armour live outside the grid. Stackable kinds — potions, trophies, pet food, powders and scrolls — fill one slot up to 99, and the overflow opens further stacks; the bag's slots are the hard cap. When the bag is full, floor drops stay where they lie. Coins and snowflakes go to your wallet, never the bag.

## Potions

- **Tiers:** HP and MP potions come in five tiers (tiny, small, medium, large, huge), one per job band. Each restores a flat amount whatever your level, about three times the tier below.
- **Drinking:** **A** drinks an HP potion and **S** an MP potion, when you carry one and aren't already full. The key drinks the biggest tier you carry whose heal fits the bar's missing amount without going over it; when every tier you carry would overshoot, it drinks the smallest you have. Each kind has its own short cooldown between drinks.
- **Carrying:** each tier of each kind stacks in the bag as described under Carrying. Every run begins with a small kit of both kinds.
- **Shop stock:** a shop stocks, in both kinds, the tier whose heal is closest to half your expected pool at your level, plus the tier above it — a cheaper top-up and a pricier fill-up to choose between.
- **Selling:** the shopkeeper buys potions back at half their price.

### Pricing

A potion's price is what it restores, at one rate per kind:

- **HP:** 1 gold = 2 HP, so price = restore / 2.
- **MP:** 1 gold = 1 MP, so price = restore.

A point of MP therefore costs twice a point of HP, at every tier.

## Shops

Every town has a shopkeeper on the plaza deck. Standing beside them shows "UP: SHOP"; pressing Up opens the shop window, which holds the world still while you browse. A BUY/SELL tab bar across the top picks which side of the counter you are on — it is clickable, and Left/Right switch it — and the list below shows the shop's stock or your bag accordingly. Up/Down pick a row and Z (or Enter) opens that row's how-many dialog, which Z confirms and Esc backs out of (prices in red when you can't afford them); Esc closes the window.

A shop's stock is the potion tiers aimed at your level plus pet food — gear is the blacksmith's trade (see [scrolling](../scrolling/spec.md)), and during the Christmas event Santa's shop carries the event's gear too (see below). The SELL side is your whole bag, in the grid's own order: the shopkeeper buys gear, potions and pet food back at half their value and a mob's trophies at their full value (see Mob loot); powders and scrolls are not for sale. With the cursor on a piece of gear, a compare panel shows the piece you wear beside the piece on offer, so the stat diff is plain before you buy or sell.

## The Christmas event

For the whole of December (your local clock) the game runs a Christmas event. While it runs every enemy can drop a snowflake, the event's currency — run-scoped like coins, kept in your wallet and counted beside your gold while the event runs or you still hold some. A portal in Mossgate Village leads to Jollyville, whose Santa keeps a regular shop that also sells the event's two weapons, a jolly hat and a jolly gift box, all priced in snowflakes; the gift box opens on the spot into a random scroll. The jolly hat, once bought, is worn for nothing all year.

## HUD and saving

The HUD shows your coins under your level and place, and the potion slots show the potion each key would drink and how many remain. Coins, snowflakes and potions are saved with your progress; an older save without them starts with none. On touch screens, X, A and S have their own buttons, and the potion slots can be tapped to drink.
