// Entry point for resources/app/save-validators.cjs in the standalone edition.
//
// Save export and import validate each stored value with the game's own
// checkpoint, migration and record validators. This bundle is built from the
// same source modules as the browser game, so the offline edition has no second
// implementation of the save rules. `npm run build:desktop` writes it to
// dist-desktop/; desktop/scripts/build-linux.py packages it.
export { POT_SCHEMA_VERSION, migrateCheckpoint, validateCheckpoint } from '../src/core/checkpoint.js';
export {
  MODE_RECORDS_KEY, MODE_RECORD_SCHEMA_VERSION, POT_KEY, validateModeRecords,
} from '../src/storage/localProgress.js';
export { MODE_KEY, ONSCREEN_KEY, SETTINGS_KEY, SOUND_KEY } from '../src/input/settings.js';
