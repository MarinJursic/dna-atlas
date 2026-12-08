# Comparative Chromosome Atlas

Start with npm start on Node 22+, or open outputs/Comparative-Chromosome-Atlas.html. Rebuild the dataset with python3 scripts/prepare.py and the metrics with python3 scripts/evaluate.py. Run npm run export after changing data, code or fonts.

Install browser test dependencies with npm ci. Run npm test and npm run browser-test. Add -- --capture to the latter for release screenshots. Use installed Chrome or set BROWSER_PATH.

Preserve the paper palette, serif headings, rust selection and independent megabase axes. Keep units, assemblies, strand and the human anchor explicit. Preserve keyboard traversal, native selectors, print and reduced motion.

Keep downloads in ignored work/. Ingest only public coordinate metadata. Hold out entire chromosomes, build candidates before scoring and keep pairing IDs, strand and alignment scores out of features. Update measured claims together with the pipeline.
