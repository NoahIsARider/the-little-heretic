# The Little Heretic

<img width="2172" height="724" alt="The Little Heretic_ Moonlit Village Lasanble" src="https://github.com/user-attachments/assets/b7911017-82a7-4c15-a183-226f85cc53e7" />

A hand-painted 2D dark-fairytale cult builder. You are a small witch with a red hat, a talking book and thirty days to turn a village into your congregation.

Built as a vertical slice: canvas engine, no framework, no build step. All art generated with Codex image generation and composited into a flat, thick-outline storybook style.

![Title screen](docs/screenshots/01-title.jpg)

## Play it

```bash
cd the-little-heretic
python -m http.server 8782
# open http://127.0.0.1:8782
```

Progress saves to `localStorage`. Reload and the title screen offers **Continue**.

## Controls

| Key | Action |
| --- | --- |
| `A` / `D` or `←` / `→` | walk |
| `E` | gather, brew, speak, hold a rite |
| `Esc` | close a panel |

Walk to the edge of a scene and the screen cuts to black, then to the next one.

## The loop

1. **Gather.** Five ingredients grow across four scenes. A node is spent for the day.
2. **Brew.** Four recipes at the hut, each costing witchlight.
3. **Give.** A gift is not a kindness, it is leverage. It is the only thing that makes your words land.
4. **Whisper.** Without leverage this barely moves anyone and raises suspicion.
5. **Rite.** At the altar, anyone whose doubt is high enough kneels. Every conversion feeds dread, and dread brings the priest.
6. **Sleep.** Dawn advances the day, refreshes nodes and runs the consequences.

### Numbers

| Resource | Rule |
| --- | --- |
| Witchlight | cap 9, +1 at dusk, +3 at dawn, 2 per rite |
| Whisper, no leverage | doubt +7, suspicion +7, village suspicion +2 |
| Whisper, same day again | doubt +2, suspicion +9 (they notice) |
| Whisper, with leverage | doubt +24, suspicion +2 |
| Gift | leverage, doubt +14, plus the recipe's own effects |
| Rite | needs doubt ≥ 55, costs 2 witchlight, loyalty +26, dread +1 per convert, village suspicion +6 |
| Denunciation | personal suspicion ≥ 60 and loyalty < 50, they talk, village suspicion +8 |
| Priest, dread ≥ 3 | village suspicion +14, everyone's doubt −8 |
| Priest, dread ≥ 6 | village suspicion +18 |
| Witch hunt, village suspicion ≥ 90 | first time it is a warning, the second time it ends the run |

![A villager](docs/screenshots/08-villager.jpg)

## Scenes

| | |
| --- | --- |
| ![Village street](docs/screenshots/02-street.jpg) | ![The church](docs/screenshots/03-church.jpg) |
| ![The graveyard](docs/screenshots/04-graveyard.jpg) | ![The wood](docs/screenshots/05-forest.jpg) |

Night swaps the witch for a sprite that actually holds a burning torch. Sun and moon are drawn in code, placed by scanning each background for a patch of clear sky.

![Night](docs/screenshots/06-night.jpg)

## Crafting and rituals

| | |
| --- | --- |
| ![Brewing](docs/screenshots/07-craft.jpg) | ![Rite](docs/screenshots/09-ritual.jpg) |

## Endings

Four of them. One success path is to turn every villager into a heretic. The other is to survive thirty days and let the numbers decide.

| | |
| --- | --- |
| ![The village is yours](docs/screenshots/10-ending-crown.jpg) | ![A quiet congregation](docs/screenshots/11-ending-quiet.jpg) |

![They came with torches](docs/screenshots/12-ending-burned.jpg)

## Structure

```
index.html          page shell, HUD, panels, title and ending screens
src/data.js         ingredients, recipes, villagers, dialogue
src/game.js         engine, world, camera, day cycle, rules, save system
art/scenes2/        four long painted backgrounds (4096x1200)
art/chars/          villager sprites
art/witch/          day idle and walk frames
art/witch_torch/    night idle and walk frames
art/props/ art/ui/  props and wooden UI
docs/screenshots/   captures used above
tools/              asset prep and screenshot scripts
```

## Status

This is a slice, not the full game. Shipped: four scenes, seven villagers, five ingredients, four recipes, the whisper and ritual loop, the priest reaction chain, save and load, four endings. Not yet: twelve villagers, thirty ingredients, forty recipes, the three-act story and the old-god bargains.

---

Made by Noah Zhou. Art generated with Codex, engine hand-written.
