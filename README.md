# dswho2.github.io

My portfolio. One cloud of about 280,000 points takes a different shape behind every section: a sea, a globe, a canyon
wall whose layers are jobs, galaxies whose stars are projects, and maps from League of Legends.

**[dswho2.github.io](https://dswho2.github.io/)**

Built with React, TypeScript, three.js and Vite. The previous version is in
[website_v2](https://github.com/dswho2/website_v2).

## Pages

![The title page: the name over a sea of red points, with a paper boat on the waves](docs/screenshots/title.webp)

![About: a globe made of points, with the button that opens the game](docs/screenshots/about.webp)

![Five Cities: a satellite globe with a pin on it, and the city to find](docs/screenshots/five-cities.webp)

![Work: a canyon wall with a timeline, where each layer is a job](docs/screenshots/work.webp)

![Projects: a spiral galaxy whose labeled stars are projects](docs/screenshots/projects.webp)

![Contact: a map of Summoner's Rift made of points](docs/screenshots/contact.webp)

## Editing the content

The easy way is the page at `/admin/`. It edits jobs, projects, the About text, the links and the resume, shows a
preview, and saves everything in one commit to `main`, which then goes live by itself.

It asks for a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for this repository
only, with read and write access to Contents and read access to Actions. The token is kept in the browser tab and
nowhere else. Anyone can open the page, but without a token it can't do anything.

### By hand

Everything the page says is in three files in `src/content/`:

| File | What it holds |
|---|---|
| `experience.json` | Jobs. Any order works, the page sorts them by date and sizes the canyon to fit. Leave out `end` for a current job. |
| `projects.json` | Projects, in the order they are shown. |
| `profile.json` | Name, role, location, the About text, the contact links and the file name of the resume. |

To add a job or a project, add an entry. To remove one, delete it. The layout follows by itself.

For a project image, put any PNG, JPEG or WebP in `src/images/projects/` and write its file name in `image`. The build
resizes and compresses it. `imageFocus` picks the part to keep when it is cropped to 16:9, for example `"50% 30%"`.

The fields are described in `src/content/types.ts`. A mistake, such as a misspelled field or a missing image, stops the
build with a message that says where it is.

The resume is a PDF in `public/`, named in `profile.json`. The build makes a picture of its first page for the paper
boat, so replacing the PDF is enough. Leave `resume` out and the boat still sails, but does not open.

Add `"hidden": true` to a job or a project to leave it off the site. It can still be read in this repository.

## Five Cities

The game on the globe. Each day has five cities, the same for everyone, and they change at midnight where the player is.
There is no server: the day's number picks the cities, and the score is kept in the browser.

The cities are in `src/game/cities.json`, in three groups by how hard they are to find. A day has one easy one, two
medium and two hard ones, all in different countries, and none comes back before its whole group has had its turn. To
move a city to another group, move its line. `local` and `lang` are its name in its own language, for cities where that
differs. After adding one on a small island, run `npm run data:world` so that the island is on the map.
`src/game/globe/shores.ts` says from which size on lakes and islands get a line, and how close the globe has to be. Any
change to the list also changes which cities come up on which day.

Once the five are done, free play gives random cities for as long as you like. It saves nothing, and leaves out the cities
of the next 60 daily games.

`/game/` is a short link that opens the game.

## Commands

Needs Node 22.18 or newer.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site locally. |
| `npm run check` | Lints, tests and builds. |
| `npm run preview` | Serves the finished build. |

Every push to `main` is checked and then published by `.github/workflows/site.yml`. In the repository's settings, the
source under Pages has to be "GitHub Actions".

## How it works

```
src/
  content/      what the page says, and the checks on it
  admin/        the page at /admin/
  components/   the sections of the page
  game/         the daily game on the globe
  lib/          dates, the timeline, small helpers
  scene/        everything behind the text
    Scene.ts          reads the scroll position, moves the camera, draws
    ParticleField.ts  the points, in one draw call
    sea/              the water, what floats on it and what lives in it
    cat/              the cat that sleeps on the globe
    hole/             what happens to a galaxy that is spun too hard
    workshop/         builds what the page rarely needs, in a worker, once someone is about to find it
    stages/           one file per section: shape, camera, color, interaction
    models/           the recipes for the globe, the galaxies and the maps
    shaders/          how points move between shapes
    data/             coastlines and map outlines, in compact binary files
```

- **Stages.** Each section names its background in `data-stage`. A stage says what to draw, and `Scene` blends from one
  to the next as you scroll. To add a section, write a stage and list it in `scene/stages/index.ts`.
- **Galaxies.** To add one, copy a file in `models/galaxies/`, change the recipe and list it in `index.ts`. It then
  shows up in the picker.
- **The canyon scrolls one pixel per pixel.** The section's height is computed from the years it covers, and every point
  is fixed to the rock. Breaking either of these makes the scroll stutter.
- **The boat floats on the same waves as the points.** The formulas are in `shaders/water.glsl` and again in
  `sea/water.ts`. A test runs both and compares them.

What keeps it fast:

- The text is in the HTML, and the scene's code loads after it.
- Models are built in a web worker, nearest section first.
- React does not render during scrolling. Moving labels are updated directly, from measurements taken in advance.
- When frames run late, the resolution goes down first and then the number of points.

Without WebGL 2 or JavaScript the site is a plain page with the same content. With reduced motion, the scene only
changes when you scroll or click.

## Data

Land, coastlines and borders come from [Natural Earth](https://www.naturalearthdata.com/) 1:50m, which is public domain.
`npm run data:earth` rebuilds
them for the page, and `npm run data:world` the countries, seas, islands and lakes of the game, which downloads finer maps
than the package has. The satellite picture in the game is NASA's [Blue Marble](https://visibleearth.nasa.gov/collection/1484/blue-marble),
also public domain. The cities come
from [GeoNames](https://www.geonames.org/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The galaxies are modeled on the shapes of the real ones, not on survey data.

The whale, the swipe of the cat and the black hole answer to a click or a throw, and also come by themselves. How often is
set by the `Recurring` in each of their stages, in seconds.

The black hole is drawn from a picture by NASA's Goddard Space Flight Center and Jeremy Schnittman. The gas of the
supernova is drawn from Hubble's picture of the Crab Nebula (NASA, ESA, J. Hester and A. Loll, Arizona State University).

The outlines of Summoner's Rift and the Twisted Treeline were traced from in-game minimaps. This site isn't endorsed by
Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing
Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games,
Inc.
