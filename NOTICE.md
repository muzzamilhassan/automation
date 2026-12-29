# Third-party notices

## CEFR-J Wordlist Version 1.6

`lib/data/cefrj-wordlist-1.6.json` is derived from:

> The CEFR-J Wordlist Version 1.6. Compiled by Yukio Tono, Tokyo University of Foreign Studies.
> Retrieved from https://www.cefr-j.org/download.html on 20/12/26.

The copyright of the wordlist belongs to Tono Laboratory at TUFS. Per the download page, "the list can be used for
both research and commercial purposes with a proper acknowledgement of the source", and derived word lists are
allowed when the original is cited. Our file keeps only the lowest CEFR level (A1–B2) for each lower-cased headword.
It is rebuilt with `scripts/build-cefrj-data.mjs`.

A few everyday words the list does not have (`app`, `smartphone`, `subscribe`) are added by us in
`lib/plain-english.mjs` (`EVERYDAY_EXTRAS`), each with its reason. They are not part of CEFR-J, and they never change
the level of a word that is on it.


## Fonts of the simple explainer template

EB Garamond, Inter and JetBrains Mono (`explainer/public/fonts/`) are used under the SIL Open Font License 1.1.

## Fonts of the Urdu psychology template

Noto Nastaliq Urdu, Atkinson Hyperlegible Next, Barlow Condensed and IBM Plex Mono (`explainer/public/fonts/urdu/`) are
used under the SIL Open Font License 1.1.

## Compass Drawings template

The drawings are made with Manim Community (https://www.manim.community), used under the MIT License. It is installed on the machine that
makes the video and is not part of this repository. Its two fonts, `manim/compass/fonts/CompassBold.ttf` and `CompassText.ttf`, are used under
the SIL Open Font License 1.1 (`manim/compass/fonts/OFL.txt`).

## Fonts of the Money Page template

Montserrat and Caveat (`explainer/public/fonts/`) are used under the SIL Open Font License 1.1. Film clips come from Pexels and
Pixabay under their own licences.
