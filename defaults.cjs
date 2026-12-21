'use strict';
// No default package in the community build. Installing optional adapters
// never modifies the first-run choices, even on a subsequent startup.
const {preset}=require('./site-config.cjs');
const defaults=preset?[structuredClone(preset)]:[];
const samples=preset?{[new URL(preset.url).hostname]:'成龙'}:{};
module.exports={defaults,samples};
