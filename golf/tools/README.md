# How the golf art was made

Nothing here runs in the browser. These scripts bake the pictures and models in `../assets`. They need Blender's Python (`pip install bpy`), numpy, scipy, OpenCV and Pillow, and they expect to live in `/home/claude/gfx/scripts` (change the paths at the top of a script to move them).

| Script | Makes |
| --- | --- |
| `tree2.py`, `spr2.py`, `run_trees.sh` | Grows the trees from photographed twigs and bark and path-traces them from three sides, lit by the same sun as the game |
| `tree.py`, `spr.py`, `bl_util.py` | The palms, shrubs, flowers, reeds and long grass, the same way |
| `pack5.py` | Packs those into `trees-*.webp` and `trees.json` |
| `sky.c`, `run_sky.sh`, `pack4.py` | Ray-marches the sky and mountains into `sky-*.webp`, and two strips of clouds on their own into `clouds-*.webp` so they can drift |
| `ceil.py` | The sheet of low grey cloud, `ceiling.webp` |
| `turf3.py`, `litter.py`, `pack3.py` | Path-traces millions of blades of grass, and the needles and leaves under the trees, into `turf-fair`, `turf-rough`, `turf-green`, `turf-litter` and the clumps in `turf-cards` |
| `turf.py` | Paints the sand and path tiles |
| `hair.py` | The longer hair in `hair.gz` |
| `mh.py`, `rig.py`, `bvh.py` | Shapes the two bodies and moves the motion capture onto their skeleton |
| `swing.py`, `clips.py` | Builds the four swings (wood, iron, wedge, putter), solves both hands onto the grip and writes `swing-*.gz` |
| `react.py` | The fist pump, the slump and standing about while someone else plays |
| `dress.py`, `wear.py`, `pbd.py`, `cloth.c`, `tailor.py` | Cuts the clothes, settles them on the body and simulates the shirt and trousers through every move |
| `head.py`, `face.py` | Cap, glasses, skin, expressions, and the fur patches and strand texture (`fur.webp`) that the game draws as hair and beard |
| `build.py`, `golfers.sh`, `dress.sh` | Puts a golfer together and writes `golfer-*.gz` and `golfer-*.webp` |
| `lm.py`, `marks.py` | Models the landmarks (clubhouse, castle, lighthouse and so on), bakes sun and sky into their corners and writes `mark-*.gz` |
| `crowd.py` | Dresses four more bodies for the gallery, poses them sitting, clapping, cheering and groaning, thins them to three levels of detail and writes `crowd.gz` |

## Sources

- Bodies: [MakeHuman](http://www.makehumancommunity.org) base mesh, targets and rig weights, released CC0. Only the base mesh is used (its own body suit is the cloth the gallery's clothes are cut from). The clothes, shoes, hair and skin are made here.
- Swings: the CMU Graphics Lab motion capture database, subject 64. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
- Leaves and bark on the trees: twig pictures from [ez-tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck (MIT). Oak and willow bark from [Poly Haven](https://polyhaven.com) (CC0), birch and pine bark from [Texture Can](https://www.texturecan.com) (CC0).
- Rock on the cliffs (`rock.webp`, `rock-n.webp`): Rock Face 03 from [Poly Haven](https://polyhaven.com), CC0.
- Everything else (trees, turf, skies, mountains, clubs, clothes, landmarks) is original.
