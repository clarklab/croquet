# Player and court review

## How to repeat the comparisons

Use two builds with the same viewport, lawn, stroke, power and timing. Record a drive in each with `URL_TEST=<preview URL> CAPTURE=1 node tests/drive.js`. Move each set of frames out of `screens/drive` before capturing the next build. Encode the numbered JPEGs at 30 fps. This shows simulation timing on a fixed clock. Measure frame rate separately on a device.

Randomize the files under neutral names and keep the key outside the review folder. Give a fresh reviewer only the candidates, the reference clips and the criteria for that round. Ask for the best version, the evidence in specific frames, and the change that would make the biggest difference. Compare the playable builds on control readability as well as animation. Use live and commercial footage to judge stance, motion, lighting and staging. Differences in camera work, visible logos and subject matter mean a reviewer can recognize reference footage. Keep the selection and criticism separate for each category.

This process draws on the [Claude of Duty prompt](https://github.com/mshumer/Claude-of-Duty/blob/main/prompt.md) and the [gauntlet loop](https://somethingbig.ai/gauntlet-loop).

## December review

| Comparison | Findings and changes |
| --- | --- |
| Lawn and hoops | The preferred lawn had more legible mowing and better contrast. We softened the patchy shade. The new wickets won on readability, while the live footage had better proportions. Precision brings the uprights closer together. |
| Tom, first pass | The reviewer preferred the bent knees, shoulders and wrist connections. A hollow fist showed up during the cut to the player. We gave the free hand a closed pose and adjusted the sleeves, chin and grip. |
| Tom, second pass | A fresh reviewer ranked the revised movement above both earlier playable versions. We then lengthened the follow-through, adjusted the sleeve texture and moved the celebration camera to keep the flag clear of the fist. The PGA reference still leads on cloth and lighting. |
| Final swing | In a matched comparison a third reviewer chose the longer follow-through and the revised shoulder treatment. The same reviewer also preferred the new title pose and panoramic course selector. |
| Sound | The reviewer preferred the wood contact, ambience and scoring cues. We reduced the applause level and shortened the opening phrase. |

The comparisons are qualitative. The browser game uses a procedural rig, texture-based facial detail and static spectator artwork. The close lens can still reveal the join under the beard and stretching around the shoulders.

## References

- [Reigate finals](https://reigatecroquet.co.uk/hot-stuff-at-this-years-finals/) for stance, impact and applause.
- [Croquet Pro 2](https://store.steampowered.com/app/935940/Croquet_Pro_2/) for hoop visibility and camera distance.
- [PGA TOUR 2K25](https://store.steampowered.com/app/2385530/PGA_TOUR_2K25/) and [EA SPORTS PGA TOUR](https://store.steampowered.com/app/1677350/EA_SPORTS_PGA_TOUR/) for course depth, cloth, character framing and reactions.

Reference media stays outside the game and source distribution.
