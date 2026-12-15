export function configWithDefaults(meta, overrides = {}) {
  const config = {};
  const properties = meta.channelConfig && meta.channelConfig.properties ? meta.channelConfig.properties : {};
  for (const [name, field] of Object.entries(properties)) {
    if (field && Object.prototype.hasOwnProperty.call(field, "default")) {
      config[name] = field.default;
    }
  }
  return Object.assign(config, overrides);
}
