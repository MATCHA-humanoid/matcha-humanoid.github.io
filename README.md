# Playing to Their Strengths: Matching Task Objectives to Humanoid Motion-Tracker Capabilities

Project page for the paper.

## Viewing

Open `index.html` in a browser. The page is static: it needs no build step and no server, and a local copy also works offline. Keep the folder structure (`index.html`, `assets/`, `media/`) together.

To publish with GitHub Pages, serve this folder from the root of the repository; the empty `.nojekyll` file makes Pages serve the files as they are.

## Contents

- `index.html`: the page.
- `assets/css/site.css`, `assets/js/site.js`: style and behaviour, without external libraries or network requests.
- `assets/css/motion.css`, `assets/js/motion-boot.js`, `assets/js/motion.js`: the motion layer (top navigation, reveals on scroll, the pinned hero on desktop, the flow line beside the method cards, and the illustrative "How MATCHA decides" card), also without external libraries or network requests. When reduced motion is requested, nothing is animated and the card is a static picture; without JavaScript, the page shows without the layer.
- `assets/css/capability.css`, `assets/js/capability.js`: the capability sketch at the start of section 01 (the hexagon of each tracker's strengths, told in four steps; the tracker cards beside it isolate one tracker on the chart), also without external libraries or network requests. On wide screens with a mouse the steps follow the scroll; elsewhere they play once in view, with step buttons and a pause button. When reduced motion is requested, or without JavaScript, the chart shows its final state and all four steps are listed.
- `assets/css/theme.css`, `assets/css/hero.css`, `assets/js/hero.js`, `assets/img/cover-1209b.jpg`, `assets/img/cover-1209b-lit.jpg`: the theme layer, loaded after every other stylesheet and script: system fonts, black and light grey bands, white boards, pill buttons, and the first screen, which replaces the motion layer's pinned hero (title, buttons, and authors over a still of the first video's run, the video itself right below, then the summary; on desktop the still lights up and shrinks into the video's place while scrolling). No external libraries or network requests; with reduced motion or without JavaScript, the same first screen is static.
- `assets/fig/`: figures from the paper.
- `assets/fonts/`: Fraunces and Inter, under the SIL Open Font License 1.1 (license texts included).
- `assets/favicon.png`: the page icon.
- `media/`: videos (H.264, no audio; up to 1280 px wide, except the 1920 × 1080 value animation) and, in `media/poster/`, their still frames.

## Editing

Authors, affiliations, link buttons, and the BibTeX entry are set in one JSON block, `<script type="application/json" id="paper-meta">`, in the head of `index.html`. An author's optional `url` links the name to a homepage, and `"newRow": true` starts a new line of names. A link button appears only when its `href` is set.

## Citation

See the BibTeX section of the page.
