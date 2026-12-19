-- Friendly group conversation triggers.
-- Configuration is stored in ai_moderator_settings.settings_json; preserve existing owner settings.
UPDATE ai_moderator_settings
SET settings_json = json_set(
  settings_json,
  '$.friendly_reply_categories',
  CASE WHEN json_type(settings_json, '$.friendly_reply_categories') = 'object'
    THEN json_extract(settings_json, '$.friendly_reply_categories')
    ELSE json('{"compliments":true,"gratitude":true,"jokes":true,"short_replies":true,"emoji":true,"photo_feedback":true}') END,
  '$.friendly_reply_custom_phrases',
  CASE WHEN json_type(settings_json, '$.friendly_reply_custom_phrases') = 'array'
    THEN json_extract(settings_json, '$.friendly_reply_custom_phrases')
    ELSE json('[]') END,
  '$.friendly_reply_interval_seconds',
  COALESCE(json_extract(settings_json, '$.friendly_reply_interval_seconds'), 30)
)
WHERE id = 1 AND json_valid(settings_json);

INSERT OR IGNORE INTO schema_migrations(version) VALUES('0018_friendly_chat_triggers');
