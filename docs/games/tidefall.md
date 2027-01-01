# Forgotten Island

(It was called Tidefall until January 2027, and still is in the code: the folder, the id and saved settings.)

*Part of the [Harris Party Pack](../../README.md).*

A co-op board game on a sinking island. Everyone plays on the same side: claim the four treasures, gather on Cloudbreak Terrace and fly home before the sea takes the island. It's our own game, with its own name, adventurers, models, music and wording, in the spirit of the classic co-op island games. The tile pictures and the four treasure models are Nathan's.

**2 to 4 players**, at least one on a phone; CPUs fill the other seats. The lobby sets how high the sea starts: Calm, Choppy, Stormy or Hurricane.

## A turn

1. **Up to 3 actions:** move, shore up a flooded tile (yours or one beside it), give a treasure card to someone on your tile, or claim a treasure with 4 of its cards on one of its two tiles.
2. **Draw 2 cards**, one at a time. The hand limit is 5. **High Tide** raises the gauge and puts the places that flooded lately back on top.
3. **Turn over flood cards**, as many as the gauge says (2, 2, 3, 3, 3, 4, 4, 5, 5, then the island is lost). A dry tile floods, a flooded one sinks for good, and whoever is on it swims.

**Airlift** and **Seawall** can be played at any time, by anyone, for no action. The game is won with an Airlift from the helipad with everybody on it and all four treasures claimed. It is lost when the helipad sinks, both tiles of an unclaimed treasure sink, somebody has nowhere to swim to, or the gauge goes over the top.

| Adventurer | Starts at | Can |
| --- | --- | --- |
| Explorer | Bronze Gate | move and shore up diagonally |
| Pilot | Cloudbreak Terrace | fly to any tile, once a turn |
| Engineer | Copper Gate | shore up 2 tiles for 1 action |
| Messenger | Silver Gate | give cards to anyone, anywhere |
| Navigator | Gold Gate | guide another player up to 2 tiles for 1 action |
| Diver | Iron Gate | swim through flooded and sunken tiles for 1 action |

In the lobby each player can pick their adventurer on their phone, one each. Everybody else, CPUs included, gets one at random, and a pick is kept for the next game.

## The board and the phone

**The island** in the lobby (or on the first phone) picks one of 24 shapes, all 24 tiles. They are drawn as rows of `#` in `js/isles.js`, which also works out how big each can be and where its treasures stand so that it clears the name tags and the decks on any screen.

The whole board is always on the screen at one size, and nothing moves the view: it's always seen from straight above. (The camera is [Settlers](settlers.md)', with the rig's `still` option.) On a tablet the board faces whoever has something to do. On a TV (**Settings > Playing on**) phones steer the pieces.

On your turn everything in reach glows. Tap a tile to go there at once, or the seawall badge in a flooded tile's corner to shore it up. The Engineer's first tile costs an action and a second one is then free, as long as nothing else is done in between. The Navigator taps somebody's pawn, then a tile. **Undo** on the phone takes back moves, shoring up and giving, one at a time, until a card is turned over or a treasure is claimed.

The two decks lie on rafts beside the island with their discards. The one to draw from glows, and can be tapped there or on the phone. Cards turn over at their deck, come up to be read, and go to the player's name tag, the discards or the sea. The phone then shows them arrive in the hand.

The phone is laid out like Settlers' too: your treasure cards across the top, big picture buttons in the middle, End turn at the bottom. Hands are open, so name tags and the other phones show everybody's cards, with how many of each. A phone that drops gets its own seat back; after 12 seconds a CPU plays its turns until it does. An unfinished game is offered again when the page is reopened.

## Changing a tile's picture

Everything about a place is in one line of `web/games/tidefall/js/tiles.js`. Save the new square picture over `web/games/tidefall/art/<art>.jpg` (1024 px) and `art/small/<art>.jpg` (320 px). Nothing else has to change. A place with `art: null` shows a plain tile that says its picture is to come.

## Changing a treasure

Replace its `.glb` in `web/games/tidefall/models/` (still, no compression, best under about 35,000 triangles and with 1024 px pictures), then run `node tools/tidefall/pictures.js` for the cards and the phones. The harp and the torch were made lighter from Nathan's originals with gltf-transform.

## Files

- `js/rules.js` the rules, `js/cpu.js` the CPUs, `js/table.js` seats, phones and what each may do. None of them touch the page; tests are in `test/tidefall/`.
- `js/main.js` the big screen, `js/view/` the 3D island and models, `js/cards.js` the cards, `pad/` the phone.
- The sea, camera, name tags, sounds and steering are Settlers' own files, so a change to those reaches Forgotten Island.
- `tools/tidefall/pictures.js` makes `pad/pics/` from the 3D models. Run it again after changing one.
